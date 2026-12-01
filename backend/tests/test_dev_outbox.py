import pytest

from app import create_app
from app.config import TestConfig


class OutboxConfig(TestConfig):
    MESSAGING_BACKEND = "console"
    DEV_OUTBOX = True


@pytest.fixture()
def dev_client(app):
    return create_app(OutboxConfig).test_client()


def test_outbox_is_off_by_default(client):
    assert client.get("/api/dev/outbox?to=x").status_code == 404


def test_outbox_shows_codes_sent_to_an_address(dev_client, capsys):
    body = {
        "full_name": "Amina Hassan",
        "email": "amina@example.com",
        "phone": "0712345678",
        "password": "Nairobi2026",
        "role": "renter",
        "accept_privacy": True,
    }
    dev_client.post("/api/auth/register", json=body)

    sms = dev_client.get("/api/dev/outbox?to=254712345678").json
    email = dev_client.get("/api/dev/outbox?to=amina@example.com").json

    assert [m["channel"] for m in sms] == ["sms"]
    assert "verification code" in sms[0]["body"]
    assert "/verify-email?token=" in email[0]["body"]
    assert "--- sms to 254712345678" in capsys.readouterr().out
