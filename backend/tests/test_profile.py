import re

from app.security import issue_tokens
from tests.conftest import PASSWORD, bearer


def test_update_name_payout_number_and_marketing(client, landlord):
    response = client.patch(
        "/api/me",
        json={
            "full_name": "Wanjiku M. Mwangi",
            "payout_phone": "0722 111 222",
            "marketing_opt_in": True,
        },
        headers=bearer(landlord),
    )

    assert response.status_code == 200
    assert response.json["full_name"] == "Wanjiku M. Mwangi"
    assert response.json["payout_phone"] == "254722111222"
    assert response.json["marketing_opt_in"] is True


def test_payout_number_must_be_kenyan(client, landlord):
    response = client.patch("/api/me", json={"payout_phone": "12345"}, headers=bearer(landlord))

    assert response.status_code == 422


def test_new_phone_needs_confirming(client, landlord, outbox):
    response = client.patch("/api/me", json={"phone": "0799 123 456"}, headers=bearer(landlord))

    assert response.json["phone"] == "254799123456"
    assert response.json["phone_verified"] is False
    assert outbox[-1]["to"] == "254799123456"
    code = re.search(r"\b(\d{6})\b", outbox[-1]["body"])[1]
    confirmed = client.post(
        "/api/auth/verify-phone", json={"email": "wanjiku@test.com", "code": code}
    )
    assert confirmed.status_code == 200


def test_phone_of_another_account_is_refused(client, landlord, renter):
    response = client.patch("/api/me", json={"phone": renter.phone}, headers=bearer(landlord))

    assert response.status_code == 409


def test_role_and_email_cannot_be_changed_here(client, landlord):
    response = client.patch(
        "/api/me", json={"role": "admin", "email": "x@test.com"}, headers=bearer(landlord)
    )

    assert response.status_code == 422


def test_change_password_keeps_this_device_signed_in(client, landlord):
    old = issue_tokens(landlord)

    response = client.post(
        "/api/me/password",
        json={"current_password": PASSWORD, "new_password": "Changed2026"},
        headers={"Authorization": f"Bearer {old['access_token']}"},
    )

    assert response.status_code == 200
    new_headers = {"Authorization": f"Bearer {response.json['access_token']}"}
    assert client.get("/api/me", headers=new_headers).status_code == 200
    old_headers = {"Authorization": f"Bearer {old['access_token']}"}
    assert client.get("/api/me", headers=old_headers).status_code == 401


def test_change_password_checks_the_current_one(client, landlord):
    response = client.post(
        "/api/me/password",
        json={"current_password": "Wrong123!", "new_password": "Changed2026"},
        headers=bearer(landlord),
    )

    assert response.status_code == 400
