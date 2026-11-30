from io import BytesIO

from app.extensions import db
from tests.conftest import bearer

JPEG = b"\xff\xd8\xff\xe0" + b"0" * 100
PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 100
PDF = b"%PDF-1.7" + b"0" * 100


def post_photo(client, user, listing, content=JPEG, name="room.jpg"):
    return client.post(
        f"/api/listings/{listing.id}/photos",
        data={"photo": (BytesIO(content), name)},
        headers=bearer(user),
        content_type="multipart/form-data",
    )


def test_first_photo_becomes_the_cover(client, landlord, property_listing, cloudinary_calls):
    first = post_photo(client, landlord, property_listing)
    second = post_photo(client, landlord, property_listing, PNG, "room.png")

    assert first.status_code == 201
    assert first.json["is_cover"] is True and second.json["is_cover"] is False
    assert [first.json["sort_order"], second.json["sort_order"]] == [0, 1]
    options = cloudinary_calls["upload"][0]
    assert options["folder"] == f"trustbridge254/listings/{property_listing.id}"
    assert options["transformation"][0]["width"] == 1600


def test_photo_type_is_checked_by_content(client, landlord, property_listing, cloudinary_calls):
    response = post_photo(client, landlord, property_listing, b"GIF89a" + b"0" * 50, "fake.jpg")

    assert response.status_code == 415
    assert cloudinary_calls["upload"] == []


def test_photo_over_5_mb_is_refused(client, landlord, property_listing, cloudinary_calls):
    big = JPEG + b"0" * (5 * 1024 * 1024)

    assert post_photo(client, landlord, property_listing, big).status_code == 413


def test_photo_upload_needs_a_file(client, landlord, property_listing):
    response = client.post(
        f"/api/listings/{property_listing.id}/photos",
        data={},
        headers=bearer(landlord),
        content_type="multipart/form-data",
    )

    assert response.status_code == 422


def test_only_the_owner_adds_photos(client, renter, vehicle_owner, property_listing):
    assert post_photo(client, renter, property_listing).status_code == 403
    assert post_photo(client, vehicle_owner, property_listing).status_code == 403


def test_change_cover(client, landlord, property_listing, cloudinary_calls):
    post_photo(client, landlord, property_listing)
    second = post_photo(client, landlord, property_listing).json

    response = client.patch(
        f"/api/listings/{property_listing.id}/photos/{second['id']}",
        json={"is_cover": True},
        headers=bearer(landlord),
    )

    assert response.json["is_cover"] is True
    covers = [p for p in property_listing.photos if p.is_cover]
    assert [p.id for p in covers] == [second["id"]]


def test_deleting_the_cover_promotes_the_next_photo(
    client, landlord, property_listing, cloudinary_calls
):
    cover = post_photo(client, landlord, property_listing).json
    second = post_photo(client, landlord, property_listing).json

    response = client.delete(
        f"/api/listings/{property_listing.id}/photos/{cover['id']}", headers=bearer(landlord)
    )

    assert response.status_code == 204
    assert cloudinary_calls["destroy"] == [cover["url"].split("test-cloud/")[1]]
    db.session.expire_all()
    assert [(p.id, p.is_cover) for p in property_listing.photos] == [(second["id"], True)]


def test_photo_of_another_listing_is_not_found(
    client, landlord, property_listing, car_listing, vehicle_owner, cloudinary_calls
):
    car_photo = post_photo(client, vehicle_owner, car_listing).json

    response = client.delete(
        f"/api/listings/{property_listing.id}/photos/{car_photo['id']}", headers=bearer(landlord)
    )

    assert response.status_code == 404


def test_twelve_photos_at_most(client, landlord, property_listing, cloudinary_calls):
    for _ in range(12):
        post_photo(client, landlord, property_listing)

    assert post_photo(client, landlord, property_listing).status_code == 409


def test_uploads_need_cloudinary_settings(app, client, landlord, property_listing):
    app.config["CLOUDINARY_URL"] = ""

    response = post_photo(client, landlord, property_listing)

    assert response.status_code == 503


def test_insurance_certificate_upload_accepts_pdf(client, vehicle_owner, cloudinary_calls):
    response = client.post(
        "/api/uploads/insurance",
        data={"file": (BytesIO(PDF), "cert.pdf")},
        headers=bearer(vehicle_owner),
        content_type="multipart/form-data",
    )

    assert response.status_code == 201
    assert response.json["url"].startswith("https://res.cloudinary.com/")
    assert cloudinary_calls["upload"][0]["resource_type"] == "raw"


def test_only_vehicle_owners_upload_insurance(client, landlord):
    response = client.post(
        "/api/uploads/insurance",
        data={"file": (BytesIO(PDF), "cert.pdf")},
        headers=bearer(landlord),
        content_type="multipart/form-data",
    )

    assert response.status_code == 403
