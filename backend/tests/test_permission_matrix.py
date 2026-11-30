import re
from pathlib import Path

import pytest

from app.extensions import db
from app.models import IdentityCheck, ListingPhoto
from tests.conftest import bearer

DOC = Path(__file__).resolve().parents[2] / "docs" / "permissions.md"
ROLES = ("admin", "landlord", "vehicle_owner", "agent", "renter")
ROW = re.compile(r"^\| (GET|POST|PATCH|DELETE) \| `([^`]+)` \|(.+)\|$")


def documented_rows():
    rows = []
    for line in DOC.read_text().splitlines():
        match = ROW.match(line.strip())
        if match:
            method, endpoint, cells = match.groups()
            marks = [cell.strip() for cell in cells.split("|")]
            rows.append((method, endpoint, dict(zip(ROLES, marks, strict=True))))
    return rows


ROWS = documented_rows()


@pytest.fixture()
def world(
    admin, landlord, vehicle_owner, agent, renter, property_listing, car_listing, cloudinary_calls
):
    property_listing.agent_id = agent.id
    for listing in (property_listing, car_listing):
        listing.photos.append(ListingPhoto(url="https://img/x.jpg", public_id="x", is_cover=True))
    check = IdentityCheck(
        user_id=renter.id, id_front_url="https://f", id_back_url="https://b", selfie_url="https://s"
    )
    db.session.add(check)
    db.session.commit()
    return {
        "users": dict(
            admin=admin, landlord=landlord, vehicle_owner=vehicle_owner, agent=agent, renter=renter
        ),
        "property": property_listing,
        "car": car_listing,
        "check": check,
        "unit_id": property_listing.units[0].id,
        "photo_ids": {"property": property_listing.photos[0].id, "car": car_listing.photos[0].id},
    }


def url_for(endpoint, role, world):
    if endpoint.startswith("/api/admin/users/"):
        ids = {"id": world["users"]["renter"].id}
    elif endpoint.startswith("/api/admin/identity-checks/"):
        ids = {"id": world["check"].id}
    elif endpoint.startswith(("/api/vehicles/", "/api/admin/listings/")):
        ids = {"id": world["car"].id}
    else:
        on_vehicle = role == "vehicle_owner" and not endpoint.startswith("/api/properties")
        kind = "car" if on_vehicle else "property"
        ids = {
            "id": world[kind].id,
            "photo_id": world["photo_ids"][kind],
            "unit_id": world["unit_id"],
        }
    return re.sub(r"\{(\w+)\}", lambda m: str(ids[m.group(1)]), endpoint)


def test_the_table_lists_every_protected_route(app):
    documented = {(method, endpoint) for method, endpoint, _ in ROWS}
    public = ("/api/auth", "/api/health", "/api/counties", "/api/docs", "/api/openapi")
    routes = set()
    for rule in app.url_map.iter_rules():
        path = re.sub(r"<(?:\w+:)?(\w+)>", r"{\1}", rule.rule).replace("{listing_id}", "{id}")
        path = re.sub(r"\{(user_id|check_id)\}", "{id}", path)
        if not path.startswith("/api/") or path.startswith(public):
            continue
        for method in rule.methods - {"HEAD", "OPTIONS"}:
            routes.add((method, path))
    public_listing_reads = {
        ("GET", "/api/listings"),
        ("GET", "/api/listings/{id}"),
        ("GET", "/api/listings/{id}/availability"),
    }
    assert routes - public_listing_reads == documented


@pytest.mark.parametrize(
    ("method", "endpoint", "marks"), ROWS, ids=[f"{m} {e}" for m, e, _ in ROWS]
)
def test_each_role_gets_what_the_table_says(client, world, method, endpoint, marks):
    for role, mark in marks.items():
        user = world["users"][role]
        response = client.open(
            url_for(endpoint, role, world),
            method=method,
            headers=bearer(user),
            json={} if method in ("POST", "PATCH") else None,
        )
        if mark == "—":
            assert response.status_code == 403, f"{role} should be refused"
        else:
            assert response.status_code < 500, response.json
            assert response.status_code not in (401, 403), f"{role} should be allowed"
