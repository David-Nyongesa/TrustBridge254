import re
from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qs, urlparse

import pytest

from app.extensions import db
from app.models import User

NEW_USER = {
    "full_name": "Amina Hassan",
    "email": "Amina@Example.com",
    "phone": "0712 345 678",
    "password": "Nairobi2026",
    "role": "landlord",
    "accept_privacy": True,
}


def register(client, **changes):
    return client.post("/api/auth/register", json={**NEW_USER, **changes})


def sms_code(outbox):
    return re.search(r"\b(\d{6})\b", [m for m in outbox if m["channel"] == "sms"][-1]["body"])[1]


def email_token(outbox):
    link = re.search(r"https?://\S+", [m for m in outbox if m["channel"] == "email"][-1]["body"])[0]
    return parse_qs(urlparse(link).query)["token"][0]


def test_register_creates_unverified_landlord(client, outbox):
    response = register(client)

    assert response.status_code == 201
    user = response.json["user"]
    assert user["email"] == "amina@example.com"
    assert user["phone"] == "254712345678"
    assert user["role"] == "landlord"
    assert "can_list_properties" in user["permissions"]
    assert user["email_verified"] is False and user["phone_verified"] is False
    assert "password" not in user
    saved = db.session.get(User, user["id"])
    assert saved.privacy_version == "2026-11"
    assert saved.privacy_accepted_at is not None
    assert [m["channel"] for m in outbox] == ["email", "sms"]


@pytest.mark.parametrize("phone", ["+254712345678", "254712345678", "0112 345 678"])
def test_register_accepts_kenyan_phone_formats(client, phone):
    assert register(client, phone=phone).status_code == 201


def test_register_rejects_admin_role(client):
    response = register(client, role="admin")

    assert response.status_code == 422
    assert "role" in response.json["error"]["details"]


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("phone", "0812 345 678"),
        ("password", "short1"),
        ("password", "onlyletters"),
        ("email", "not-an-email"),
        ("accept_privacy", False),
    ],
)
def test_register_validates_fields(client, field, value):
    response = register(client, **{field: value})

    assert response.status_code == 422
    assert field in response.json["error"]["details"]


def test_register_refuses_duplicate_email_or_phone(client):
    register(client)

    by_email = register(client, phone="0799 000 111")
    by_phone = register(client, email="other@example.com")

    for response in (by_email, by_phone):
        assert response.status_code == 409
        assert response.json["error"]["message"] == (
            "An account with this email or phone already exists."
        )


def test_email_link_verifies_email(client, outbox):
    user_id = register(client).json["user"]["id"]

    response = client.post("/api/auth/verify-email", json={"token": email_token(outbox)})

    assert response.status_code == 200
    assert db.session.get(User, user_id).email_verified_at is not None


def test_tampered_email_link_is_refused(client, outbox):
    register(client)

    response = client.post("/api/auth/verify-email", json={"token": email_token(outbox) + "x"})

    assert response.status_code == 400


def test_sms_code_verifies_phone(client, outbox):
    user_id = register(client).json["user"]["id"]

    response = client.post(
        "/api/auth/verify-phone", json={"email": "amina@example.com", "code": sms_code(outbox)}
    )

    assert response.status_code == 200
    assert db.session.get(User, user_id).phone_verified_at is not None


def test_wrong_sms_code_counts_attempts(client, outbox):
    register(client)
    body = {"email": "amina@example.com", "code": "000000"}
    if sms_code(outbox) == "000000":
        body["code"] = "111111"

    messages = [client.post("/api/auth/verify-phone", json=body).json for _ in range(5)]

    assert messages[0]["error"]["message"] == "That code is not right. 4 attempts left."
    assert messages[4]["error"]["message"] == "Too many wrong codes. Ask for a new one."
    correct = {"email": "amina@example.com", "code": sms_code(outbox)}
    assert client.post("/api/auth/verify-phone", json=correct).status_code == 400


def test_expired_sms_code_is_refused(client, outbox):
    user_id = register(client).json["user"]["id"]
    user = db.session.get(User, user_id)
    user.otp_expires_at = datetime.now(UTC) - timedelta(seconds=1)
    db.session.commit()

    response = client.post(
        "/api/auth/verify-phone", json={"email": "amina@example.com", "code": sms_code(outbox)}
    )

    assert response.json["error"]["message"] == "That code has expired. Ask for a new one."


def test_resend_waits_60_seconds_between_sms_codes(client, outbox):
    user_id = register(client).json["user"]["id"]
    body = {"email": "amina@example.com", "channel": "sms"}

    assert client.post("/api/auth/verify/resend", json=body).status_code == 429

    user = db.session.get(User, user_id)
    user.otp_sent_at -= timedelta(seconds=61)
    db.session.commit()
    assert client.post("/api/auth/verify/resend", json=body).status_code == 202
    assert len([m for m in outbox if m["channel"] == "sms"]) == 2


def test_resend_does_not_reveal_unknown_accounts(client, outbox):
    response = client.post(
        "/api/auth/verify/resend", json={"email": "nobody@example.com", "channel": "email"}
    )

    assert response.status_code == 202
    assert outbox == []
