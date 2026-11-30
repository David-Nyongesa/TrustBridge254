import re
from urllib.parse import parse_qs, urlparse

from app.security import issue_tokens


def auth(token):
    return {"Authorization": f"Bearer {token}"}


def reset_token(outbox):
    link = re.search(r"https?://\S+", outbox[-1]["body"])[0]
    return parse_qs(urlparse(link).query)["token"][0]


def test_refresh_rotates_tokens(client, landlord):
    tokens = issue_tokens(landlord)

    response = client.post("/api/auth/refresh", headers=auth(tokens["refresh_token"]))

    assert response.status_code == 200
    assert client.get("/api/me", headers=auth(response.json["access_token"])).status_code == 200
    reused = client.post("/api/auth/refresh", headers=auth(tokens["refresh_token"]))
    assert reused.status_code == 401
    assert reused.json["error"]["message"] == "Your session has ended. Sign in again."


def test_access_token_cannot_refresh(client, landlord):
    tokens = issue_tokens(landlord)

    response = client.post("/api/auth/refresh", headers=auth(tokens["access_token"]))

    assert response.status_code == 401


def test_logout_revokes_access_and_refresh_tokens(client, landlord):
    tokens = issue_tokens(landlord)

    response = client.post(
        "/api/auth/logout",
        headers=auth(tokens["access_token"]),
        json={"refresh_token": tokens["refresh_token"]},
    )

    assert response.status_code == 200
    assert client.get("/api/me", headers=auth(tokens["access_token"])).status_code == 401
    assert (
        client.post("/api/auth/refresh", headers=auth(tokens["refresh_token"])).status_code == 401
    )


def test_logout_ignores_someone_elses_refresh_token(client, landlord, renter):
    mine = issue_tokens(landlord)
    theirs = issue_tokens(renter)

    client.post(
        "/api/auth/logout",
        headers=auth(mine["access_token"]),
        json={"refresh_token": theirs["refresh_token"]},
    )

    assert (
        client.post("/api/auth/refresh", headers=auth(theirs["refresh_token"])).status_code == 200
    )


def test_password_reset_changes_password_and_signs_out_everywhere(client, landlord, outbox):
    old = issue_tokens(landlord)
    client.post("/api/auth/password/forgot", json={"email": "wanjiku@test.com"})

    response = client.post(
        "/api/auth/password/reset", json={"token": reset_token(outbox), "password": "NewPass2026"}
    )

    assert response.status_code == 200
    assert landlord.check_password("NewPass2026")
    assert client.get("/api/me", headers=auth(old["access_token"])).status_code == 401
    assert client.post("/api/auth/refresh", headers=auth(old["refresh_token"])).status_code == 401
    assert (
        client.get("/api/me", headers=auth(issue_tokens(landlord)["access_token"])).status_code
        == 200
    )


def test_reset_link_works_once(client, landlord, outbox):
    client.post("/api/auth/password/forgot", json={"email": "wanjiku@test.com"})
    token = reset_token(outbox)
    client.post("/api/auth/password/reset", json={"token": token, "password": "NewPass2026"})

    again = client.post("/api/auth/password/reset", json={"token": token, "password": "Other2026x"})

    assert again.status_code == 400


def test_reset_link_can_go_by_sms(client, landlord, outbox):
    client.post("/api/auth/password/forgot", json={"email": "wanjiku@test.com", "channel": "sms"})

    assert outbox[-1]["channel"] == "sms"
    assert "/reset-password?token=" in outbox[-1]["body"]


def test_forgot_password_does_not_reveal_unknown_emails(client, outbox):
    response = client.post("/api/auth/password/forgot", json={"email": "nobody@test.com"})

    assert response.status_code == 202
    assert outbox == []


def test_reset_needs_a_strong_password(client, landlord, outbox):
    client.post("/api/auth/password/forgot", json={"email": "wanjiku@test.com"})

    response = client.post(
        "/api/auth/password/reset", json={"token": reset_token(outbox), "password": "weak"}
    )

    assert response.status_code == 422


def test_login_is_rate_limited(client, landlord):
    body = {"email": "wanjiku@test.com", "password": "Wrong123!"}

    statuses = [client.post("/api/auth/login", json=body).status_code for _ in range(6)]

    assert statuses == [401] * 5 + [429]
    blocked = client.post("/api/auth/login", json=body)
    assert blocked.json["error"]["message"] == "Too many attempts. Wait a minute and try again."
