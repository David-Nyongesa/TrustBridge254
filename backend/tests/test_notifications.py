from app.extensions import db
from app.models import Notification
from tests.conftest import bearer


def notice(user, title, read=False):
    item = Notification(user_id=user.id, kind="test", title=title, body="Body", is_read=read)
    db.session.add(item)
    db.session.commit()
    return item


def test_lists_own_notices_newest_first_with_unread_count(client, landlord, renter):
    notice(landlord, "First", read=True)
    notice(landlord, "Second")
    notice(renter, "Someone else's")

    response = client.get("/api/me/notifications", headers=bearer(landlord))

    assert response.status_code == 200
    assert response.json["unread"] == 1
    assert [n["title"] for n in response.json["items"]] == ["Second", "First"]


def test_mark_some_or_all_read(client, landlord, renter):
    first = notice(landlord, "First")
    notice(landlord, "Second")
    theirs = notice(renter, "Theirs")

    some = client.post(
        "/api/me/notifications/read", json={"ids": [first.id, theirs.id]}, headers=bearer(landlord)
    )
    everything = client.post("/api/me/notifications/read", json={}, headers=bearer(landlord))

    assert some.json["unread"] == 1
    assert everything.json["unread"] == 0
    db.session.refresh(theirs)
    assert theirs.is_read is False


def test_admin_decision_shows_up_as_a_notice(client, admin, landlord):
    from tests.test_admin import pending_check

    check = pending_check(landlord)
    client.post(f"/api/admin/identity-checks/{check.id}/approve", headers=bearer(admin))

    notices = client.get("/api/me/notifications", headers=bearer(landlord)).json

    assert notices["unread"] == 1
    assert notices["items"][0]["title"] == "Your identity is verified"
    assert notices["items"][0]["link"] == "/account"
