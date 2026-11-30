import pytest

from tests.conftest import bearer
from tests.test_properties import NEW_PROPERTY


def create(client, user, **changes):
    return client.post("/api/properties", json={**NEW_PROPERTY, **changes}, headers=bearer(user))


def test_property_keeps_its_map_pin(client, landlord):
    response = create(client, landlord, latitude=-1.2676, longitude=36.8108)

    assert response.status_code == 201
    assert (response.json["latitude"], response.json["longitude"]) == (-1.2676, 36.8108)


def test_pin_is_optional(client, landlord):
    response = create(client, landlord)

    assert response.json["latitude"] is None


@pytest.mark.parametrize(
    "pin",
    [
        {"latitude": -1.2676},
        {"latitude": 51.5, "longitude": -0.12},
        {"latitude": -1.2, "longitude": None},
    ],
)
def test_pin_must_be_whole_and_in_kenya(client, landlord, pin):
    response = create(client, landlord, **pin)

    assert response.status_code == 422


def test_pin_can_be_moved_and_cleared(client, landlord, property_listing):
    url = f"/api/properties/{property_listing.id}"

    moved = client.patch(
        url, json={"latitude": -1.29, "longitude": 36.79}, headers=bearer(landlord)
    )
    cleared = client.patch(
        url, json={"latitude": None, "longitude": None}, headers=bearer(landlord)
    )

    assert moved.json["latitude"] == -1.29
    assert cleared.json["latitude"] is None
