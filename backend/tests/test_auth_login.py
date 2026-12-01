import re
from datetime import UTC, datetime, timedelta

from app.extensions import db
from tests.conftest import bearer

LOGIN = {"email": "wanjiku@test.com", "password": "Secret123!"}


def last_code(outbox):
    return re.search(r"\b(\d{6})\b", outbox[-1]["body"])[1]


def test_login_sends_code_by_sms(client, landlord, outbox):
    response = client.post("/api/auth/login", json=LOGIN)

    assert response.status_code == 202
    assert response.json == {
        "message": "We sent a 6-digit code to 0711 *** 001.",
        "channel": "sms",
        "resend_in": 60,
    }
    assert outbox[-1]["channel"] == "sms" and outbox[-1]["to"] == "254711000001"


def test_login_can_send_code_by_email(client, landlord, outbox):
    response = client.post("/api/auth/login", json={**LOGIN, "channel": "email"})

    assert response.status_code == 202
    assert outbox[-1]["to"] == "wanjiku@test.com"


def test_wrong_password_and_unknown_email_get_the_same_message(client, landlord):
    wrong_password = client.post("/api/auth/login", json={**LOGIN, "password": "Wrong123!"})
    unknown_email = client.post("/api/auth/login", json={**LOGIN, "email": "who@test.com"})

    assert wrong_password.status_code == unknown_email.status_code == 401
    assert wrong_password.json == unknown_email.json


def test_unverified_user_cannot_sign_in(client, landlord):
    landlord.phone_verified_at = None
    db.session.commit()

    response = client.post("/api/auth/login", json=LOGIN)

    assert response.status_code == 403
    assert "Confirm your email and phone" in response.json["error"]["message"]


def test_suspended_user_cannot_sign_in(client, landlord):
    landlord.is_active = False
    db.session.commit()

    assert client.post("/api/auth/login", json=LOGIN).status_code == 403


def test_new_code_needs_a_60_second_wait(client, landlord):
    client.post("/api/auth/login", json=LOGIN)

    response = client.post("/api/auth/login", json=LOGIN)

    assert response.status_code == 429
    assert response.json["error"]["message"].startswith("Wait ")


def test_code_gives_tokens_that_open_protected_routes(client, landlord, outbox):
    client.post("/api/auth/login", json=LOGIN)

    response = client.post(
        "/api/auth/login/verify", json={"email": LOGIN["email"], "code": last_code(outbox)}
    )

    assert response.status_code == 200
    assert response.json["user"]["role"] == "landlord"
    me = client.get("/api/me", headers={"Authorization": f"Bearer {response.json['access_token']}"})
    assert me.status_code == 200
    assert me.json["email"] == LOGIN["email"]


def test_sign_in_code_works_only_once(client, landlord, outbox):
    client.post("/api/auth/login", json=LOGIN)
    body = {"email": LOGIN["email"], "code": last_code(outbox)}

    assert client.post("/api/auth/login/verify", json=body).status_code == 200
    assert client.post("/api/auth/login/verify", json=body).status_code == 400


def test_phone_verification_code_cannot_be_used_to_sign_in(client, landlord, outbox):
    from app.services import accounts

    accounts.send_phone_code(landlord)
    db.session.commit()

    response = client.post(
        "/api/auth/login/verify", json={"email": LOGIN["email"], "code": last_code(outbox)}
    )

    assert response.status_code == 400


def test_expired_sign_in_code_is_refused(client, landlord, outbox):
    client.post("/api/auth/login", json=LOGIN)
    landlord.otp_expires_at = datetime.now(UTC) - timedelta(seconds=1)
    db.session.commit()

    response = client.post(
        "/api/auth/login/verify", json={"email": LOGIN["email"], "code": last_code(outbox)}
    )

    assert response.status_code == 400


def test_me_needs_a_token(client):
    response = client.get("/api/me")

    assert response.status_code == 401
    assert response.json["error"]["message"] == "Sign in to continue."


def test_me_rejects_a_garbage_token(client):
    response = client.get("/api/me", headers={"Authorization": "Bearer not.a.token"})

    assert response.status_code == 401


def test_suspended_users_token_stops_working(client, landlord):
    headers = bearer(landlord)
    landlord.is_active = False
    db.session.commit()

    assert client.get("/api/me", headers=headers).status_code == 401


def test_signing_in_right_after_confirming_the_phone_is_allowed(client, landlord, outbox):
    from app.services import accounts

    landlord.phone_verified_at = None
    accounts.send_phone_code(landlord)
    db.session.commit()
    code = last_code(outbox)
    client.post("/api/auth/verify-phone", json={"email": LOGIN["email"], "code": code})

    assert client.post("/api/auth/login", json=LOGIN).status_code == 202
