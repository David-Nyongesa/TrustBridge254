from datetime import date, timedelta

import pytest

from tests.conftest import bearer

NEXT_YEAR = (date.today() + timedelta(days=365)).isoformat()
NEW_VEHICLE = {
    "category": "car",
    "title": "Toyota Axio 2016, self-drive",
    "county_id": 1,
    "town": "Mombasa",
    "vehicle": {
        "registration_no": "kcz 456b",
        "make": "Toyota",
        "model": "Axio",
        "year": 2016,
        "transmission": "automatic",
        "seats": 5,
        "daily_rate": "3500",
        "weekly_rate": "21000",
        "deposit": "10000",
        "insurance_type": "comprehensive",
        "insurance_policy_no": "APA-778812",
        "insurance_expires_on": NEXT_YEAR,
        "insurance_doc_url": "https://res.cloudinary.com/demo/raw/upload/axio-cert.pdf",
    },
}


def create(client, user, vehicle=None, **changes):
    body = {**NEW_VEHICLE, **changes, "vehicle": {**NEW_VEHICLE["vehicle"], **(vehicle or {})}}
    return client.post("/api/vehicles", json=body, headers=bearer(user))


def test_vehicle_owner_creates_a_draft_car(client, vehicle_owner):
    response = create(client, vehicle_owner)

    assert response.status_code == 201
    assert response.json["status"] == "draft"
    assert response.json["vehicle"]["registration_no"] == "KCZ 456B"
    assert response.json["vehicle"]["daily_rate"] == "3500.00"


def test_motorcycle_registration_is_accepted(client, vehicle_owner):
    response = create(
        client, vehicle_owner, category="motorcycle", vehicle={"registration_no": "KMDA123A"}
    )

    assert response.json["vehicle"]["registration_no"] == "KMDA 123A"


def test_duplicate_registration_is_a_conflict(client, vehicle_owner, car_listing):
    response = create(client, vehicle_owner, vehicle={"registration_no": "KDK123A"})

    assert response.status_code == 409
    assert response.json["error"]["message"] == (
        "A vehicle with registration KDK 123A is already listed."
    )


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("registration_no", "123"),
        ("daily_rate", "0"),
        ("insurance_type", "none"),
        ("insurance_expires_on", date.today().isoformat()),
        ("insurance_doc_url", "https://example.com/cert.pdf"),
        ("year", 1975),
    ],
)
def test_vehicle_fields_are_validated(client, vehicle_owner, field, value):
    response = create(client, vehicle_owner, vehicle={field: value})

    assert response.status_code == 422
    assert field in response.json["error"]["details"]["vehicle"]


@pytest.mark.parametrize(
    "field", ["insurance_policy_no", "insurance_expires_on", "insurance_doc_url"]
)
def test_insurance_details_are_required(client, vehicle_owner, field):
    body = {**NEW_VEHICLE, "vehicle": dict(NEW_VEHICLE["vehicle"])}
    del body["vehicle"][field]

    response = client.post("/api/vehicles", json=body, headers=bearer(vehicle_owner))

    assert response.status_code == 422


def test_driver_option_needs_a_driver_rate(client, vehicle_owner):
    response = create(client, vehicle_owner, vehicle={"with_driver": True})

    assert response.status_code == 422
    assert "driver_daily_rate" in response.json["error"]["details"]["vehicle"]


def test_landlord_cannot_list_a_vehicle(client, landlord):
    assert create(client, landlord).status_code == 403


def test_owner_lists_and_updates_own_vehicles(client, vehicle_owner, car_listing):
    headers = bearer(vehicle_owner)

    listed = client.get("/api/vehicles", headers=headers).json
    updated = client.patch(
        f"/api/vehicles/{car_listing.id}",
        json={"vehicle": {"daily_rate": "13000", "registration_no": "kdk 123a"}},
        headers=headers,
    )

    assert [v["id"] for v in listed] == [car_listing.id]
    assert updated.status_code == 200
    assert updated.json["vehicle"]["daily_rate"] == "13000.00"


def test_update_cannot_take_another_registration(client, vehicle_owner, car_listing):
    other = create(client, vehicle_owner).json

    response = client.patch(
        f"/api/vehicles/{other['id']}",
        json={"vehicle": {"registration_no": "KDK 123A"}},
        headers=bearer(vehicle_owner),
    )

    assert response.status_code == 409


def test_update_must_keep_a_way_to_hire(client, vehicle_owner, car_listing):
    response = client.patch(
        f"/api/vehicles/{car_listing.id}",
        json={"vehicle": {"self_drive": False}},
        headers=bearer(vehicle_owner),
    )

    assert response.status_code == 422


def test_property_is_not_found_through_vehicles_api(client, vehicle_owner, property_listing):
    response = client.get(f"/api/vehicles/{property_listing.id}", headers=bearer(vehicle_owner))

    assert response.status_code == 404


def test_expired_insurance_blocks_submission(client, vehicle_owner, car_listing):
    from app.extensions import db
    from app.models import ListingPhoto

    vehicle_owner.kyc_status = "verified"
    car_listing.status = "draft"
    car_listing.photos.append(ListingPhoto(url="https://img/c.jpg", public_id="c1"))
    car_listing.vehicle.insurance_expires_on = date.today()
    db.session.commit()

    response = client.post(f"/api/listings/{car_listing.id}/submit", headers=bearer(vehicle_owner))

    assert response.status_code == 409
    assert response.json["error"]["message"] == "The vehicle's insurance has expired."
