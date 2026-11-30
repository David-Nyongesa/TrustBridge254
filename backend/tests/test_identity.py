from io import BytesIO

from app.models import IdentityCheck
from tests.conftest import bearer

JPEG = b"\xff\xd8\xff\xe0" + b"0" * 100


def documents():
    return {name: (BytesIO(JPEG), f"{name}.jpg") for name in ("id_front", "id_back", "selfie")}


def submit(client, user):
    return client.post(
        "/api/me/identity",
        data=documents(),
        headers=bearer(user),
        content_type="multipart/form-data",
    )


def test_user_submits_identity_documents_privately(client, landlord, cloudinary_calls):
    response = submit(client, landlord)

    assert response.status_code == 201
    assert response.json["status"] == "pending"
    assert landlord.kyc_status == "pending"
    assert all(call["type"] == "authenticated" for call in cloudinary_calls["upload"])
    assert len(cloudinary_calls["upload"]) == 3


def test_identity_status_shows_latest_check(client, renter, cloudinary_calls):
    before = client.get("/api/me/identity", headers=bearer(renter)).json
    submit(client, renter)
    after = client.get("/api/me/identity", headers=bearer(renter)).json

    assert before == {"kyc_status": "not_started", "latest": None}
    assert after["kyc_status"] == "pending"
    assert after["latest"]["status"] == "pending"


def test_second_submission_waits_for_the_first(client, landlord, cloudinary_calls):
    submit(client, landlord)

    assert submit(client, landlord).status_code == 409


def test_all_three_documents_are_required(client, landlord, cloudinary_calls):
    files = documents()
    del files["selfie"]

    response = client.post(
        "/api/me/identity", data=files, headers=bearer(landlord), content_type="multipart/form-data"
    )

    assert response.status_code == 422
    assert IdentityCheck.query.count() == 0


def test_admins_do_not_submit_identity(client, admin):
    assert client.get("/api/me/identity", headers=bearer(admin)).status_code == 403
