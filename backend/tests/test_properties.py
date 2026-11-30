import pytest

from app.extensions import db
from app.models import Agreement, Listing, ListingPhoto
from tests.conftest import bearer

NEW_PROPERTY = {
    "title": "Riverside Court, Westlands",
    "county_id": 47,
    "town": "Nairobi",
    "neighbourhood": "Westlands",
    "property_use": "residential",
    "units": [
        {
            "code": "b1",
            "unit_type": "2br",
            "bedrooms": 2,
            "monthly_rent": "55000",
            "deposit": "55000",
        },
        {"code": "B2", "unit_type": "studio", "monthly_rent": "25000", "service_charge": "3000"},
    ],
}


def create(client, user, **changes):
    return client.post("/api/properties", json={**NEW_PROPERTY, **changes}, headers=bearer(user))


def ready_to_submit(listing):
    listing.owner.kyc_status = "verified"
    listing.photos.append(ListingPhoto(url="https://img/1.jpg", public_id="p1", is_cover=True))
    listing.status = "draft"
    db.session.commit()


def test_landlord_creates_a_draft_property_with_units(client, landlord):
    response = create(client, landlord)

    assert response.status_code == 201
    body = response.json
    assert body["status"] == "draft"
    assert body["county"] == {"id": 47, "name": "Nairobi"}
    assert [u["code"] for u in body["units"]] == ["B1", "B2"]
    assert body["units"][0]["monthly_rent"] == "55000.00"
    assert all(u["paybill_ref"].startswith("U") for u in body["units"])


@pytest.mark.parametrize(
    ("field", "value"),
    [("county_id", 48), ("title", "Hi"), ("property_use", "farm"), ("town", "")],
)
def test_property_fields_are_validated(client, landlord, field, value):
    response = create(client, landlord, **{field: value})

    assert response.status_code == 422
    assert field in response.json["error"]["details"]


def test_unit_rent_must_be_positive(client, landlord):
    units = [{"code": "A1", "unit_type": "1br", "monthly_rent": "0"}]

    response = create(client, landlord, units=units)

    assert response.status_code == 422


def test_duplicate_unit_codes_in_one_request_are_refused(client, landlord):
    units = [{"code": "A1", "unit_type": "1br", "monthly_rent": "100"}] * 2

    assert create(client, landlord, units=units).status_code == 409


def test_counties_list_has_all_47(client):
    counties = client.get("/api/counties").json

    assert len(counties) == 47
    assert counties[0]["name"] == "Baringo"


def test_landlord_lists_only_own_properties(client, landlord, property_listing):
    from tests.conftest import make_user

    other = make_user(type(landlord), "Other Landlord", "other@test.com", "254711999999")
    create(client, other)

    mine = client.get("/api/properties", headers=bearer(landlord)).json

    assert [p["id"] for p in mine] == [property_listing.id]


def test_assigned_agent_sees_and_edits_the_property(client, agent, property_listing):
    property_listing.agent_id = agent.id
    db.session.commit()

    listed = client.get("/api/properties", headers=bearer(agent)).json
    edited = client.patch(
        f"/api/properties/{property_listing.id}",
        json={"title": "Sunrise Apartments, Kilimani (renovated)"},
        headers=bearer(agent),
    )

    assert [p["id"] for p in listed] == [property_listing.id]
    assert edited.status_code == 200
    assert edited.json["title"].endswith("(renovated)")


def test_other_users_cannot_touch_a_property(client, property_listing, agent, renter):
    url = f"/api/properties/{property_listing.id}"

    assert client.get(url, headers=bearer(agent)).status_code == 403
    assert client.get(url, headers=bearer(renter)).status_code == 403


def test_add_update_and_delete_a_unit(client, landlord, property_listing):
    base = f"/api/properties/{property_listing.id}/units"
    headers = bearer(landlord)

    added = client.post(
        base,
        json={"code": "a6", "unit_type": "bedsitter", "monthly_rent": "12000"},
        headers=headers,
    )
    unit_id = added.json["id"]
    updated = client.patch(
        f"{base}/{unit_id}",
        json={"monthly_rent": "13000", "status": "unavailable"},
        headers=headers,
    )
    deleted = client.delete(f"{base}/{unit_id}", headers=headers)

    assert added.status_code == 201 and added.json["code"] == "A6"
    assert updated.json["monthly_rent"] == "13000.00" and updated.json["status"] == "unavailable"
    assert deleted.status_code == 204
    assert len(db.session.get(Listing, property_listing.id).units) == 2


def test_unit_code_must_be_unique_in_property(client, landlord, property_listing):
    response = client.post(
        f"/api/properties/{property_listing.id}/units",
        json={"code": "a4", "unit_type": "1br", "monthly_rent": "1000"},
        headers=bearer(landlord),
    )

    assert response.status_code == 409
    assert response.json["error"]["message"] == "Unit A4 already exists in this property."


def test_unit_of_another_property_is_not_found(client, landlord, property_listing):
    other = create(client, landlord).json
    foreign_unit = other["units"][0]["id"]

    response = client.patch(
        f"/api/properties/{property_listing.id}/units/{foreign_unit}",
        json={"monthly_rent": "1"},
        headers=bearer(landlord),
    )

    assert response.status_code == 404


def test_submit_needs_verified_identity_and_a_photo(client, landlord):
    listing_id = create(client, landlord).json["id"]

    response = client.post(f"/api/listings/{listing_id}/submit", headers=bearer(landlord))

    assert response.status_code == 409
    message = response.json["error"]["message"]
    assert "identity must be verified" in message and "at least one photo" in message


def test_listing_lifecycle(client, landlord, property_listing):
    ready_to_submit(property_listing)
    headers = bearer(landlord)
    url = f"/api/listings/{property_listing.id}"

    assert client.post(f"{url}/submit", headers=headers).json["status"] == "pending_review"
    assert client.post(f"{url}/pause", headers=headers).status_code == 409

    property_listing.status = "active"
    db.session.commit()
    assert client.post(f"{url}/pause", headers=headers).json["status"] == "paused"
    assert client.post(f"{url}/resume", headers=headers).json["status"] == "active"
    assert client.post(f"{url}/archive", headers=headers).json["status"] == "archived"

    edit = client.patch(
        f"/api/properties/{property_listing.id}", json={"town": "Thika"}, headers=headers
    )
    assert edit.status_code == 409


def test_wrong_transition_explains_itself(client, landlord, property_listing):
    response = client.post(f"/api/listings/{property_listing.id}/submit", headers=bearer(landlord))

    assert response.json["error"]["message"] == "A listing that is active cannot be submitted."


def test_cannot_archive_with_an_active_agreement(client, landlord, renter, property_listing):
    from datetime import UTC, datetime

    db.session.add(
        Agreement(
            number="AG-0001",
            kind="tenancy",
            listing_id=property_listing.id,
            unit_id=property_listing.units[0].id,
            owner_id=landlord.id,
            renter_id=renter.id,
            start_at=datetime(2026, 12, 1, tzinfo=UTC),
            billing_cycle="monthly",
            rate=45000,
            deposit=45000,
            status="awaiting_payment",
            owner_signed_name="Wanjiku Mwangi",
            owner_signed_at=datetime(2026, 11, 20, tzinfo=UTC),
            renter_signed_name="Otieno Ouma",
            renter_signed_at=datetime(2026, 11, 21, tzinfo=UTC),
        )
    )
    db.session.commit()

    response = client.post(f"/api/listings/{property_listing.id}/archive", headers=bearer(landlord))

    assert response.status_code == 409
