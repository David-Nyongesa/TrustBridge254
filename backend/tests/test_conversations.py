import pytest
from sqlalchemy import select

from app.extensions import db
from app.models import Agreement, Conversation, Message
from app.services.conversations import MASK, mask_contacts
from tests.conftest import bearer
from tests.rentals_helpers import apply_for_unit, decide, notifications_for


def start(client, user, listing, body="Is the unit still available?"):
    return client.post(
        "/api/conversations", json={"listing_id": listing.id, "body": body}, headers=bearer(user)
    )


def reply(client, user, conversation_id, body):
    return client.post(
        f"/api/conversations/{conversation_id}/messages", json={"body": body}, headers=bearer(user)
    )


def thread(client, user, conversation_id, page=1):
    return client.get(f"/api/conversations/{conversation_id}?page={page}", headers=bearer(user))


@pytest.fixture()
def conversation(client, renter, property_listing):
    return start(client, renter, property_listing).json


# --- masking -------------------------------------------------------------------------------


@pytest.mark.parametrize(
    "text",
    [
        "Call me on 0712 345 678 please",
        "WhatsApp +254 712-345-678",
        "my number is 254712345678.",
        "reach me at 0112345678",
        "email jane.doe+rent@example.co.ke now",
        "07 12 34 56 78 works",
    ],
)
def test_phone_numbers_and_emails_are_hidden(text):
    masked = mask_contacts(text)

    assert MASK in masked
    for secret in ("0712", "712-345", "254712", "0112345678", "example.co.ke", "34 56 78"):
        assert secret not in masked


@pytest.mark.parametrize(
    "text",
    [
        "Rent is KES 45,000 and the deposit is KES 45,000.",
        "Unit A4 on the 3rd floor, view it on 14 December.",
        "Built in 2019, 120 square metres.",
    ],
)
def test_ordinary_numbers_are_left_alone(text):
    assert mask_contacts(text) == text


# --- starting a conversation ---------------------------------------------------------------


def test_a_renter_writes_to_the_owner_and_the_owner_is_told(
    client, renter, landlord, property_listing
):
    response = start(client, renter, property_listing)

    body = response.json
    assert response.status_code == 201
    assert body["listing"]["title"] == property_listing.title
    assert body["other"]["full_name"] == landlord.full_name
    assert body["my_side"] == "renter" and body["contacts_unlocked"] is False
    assert body["last_message"]["body"] == "Is the unit still available?"
    assert body["last_message"]["mine"] is True and body["unread"] == 0
    assert [n.kind for n in notifications_for(landlord)] == ["message"]


def test_writing_again_adds_to_the_same_thread(client, renter, property_listing):
    first = start(client, renter, property_listing, "Hello")
    second = start(client, renter, property_listing, "Hello again")

    assert first.json["id"] == second.json["id"]
    assert (
        db.session.scalar(select(Conversation.id).where(Conversation.id != first.json["id"]))
        is None
    )
    assert thread(client, renter, first.json["id"]).json["total"] == 2


def test_each_enquirer_gets_their_own_thread_per_listing(
    client, renter, renter2, property_listing, car_listing
):
    ids = {
        start(client, renter, property_listing).json["id"],
        start(client, renter2, property_listing).json["id"],
        start(client, renter, car_listing).json["id"],
    }

    assert len(ids) == 3


def test_you_cannot_message_yourself_or_a_listing_that_is_not_live(
    client, renter, landlord, property_listing
):
    assert start(client, landlord, property_listing).status_code == 403
    property_listing.status = "paused"
    db.session.commit()
    assert start(client, renter, property_listing).status_code == 404


@pytest.mark.parametrize("body", ["", "   ", "x" * 2001])
def test_a_message_needs_some_text_but_not_too_much(client, renter, property_listing, body):
    assert start(client, renter, property_listing, body).status_code == 422


def test_an_agent_cannot_start_a_conversation_and_visitors_must_sign_in(
    client, agent, property_listing
):
    assert start(client, agent, property_listing).status_code == 403
    assert client.post("/api/conversations", json={}).status_code == 401


# --- replying and reading ------------------------------------------------------------------


def test_the_owner_replies_and_unread_counts_follow_each_side(
    client, renter, landlord, conversation
):
    reply(client, landlord, conversation["id"], "Yes, come and view it.")
    reply(client, landlord, conversation["id"], "Saturday at 10?")

    mine = client.get("/api/conversations", headers=bearer(renter)).json["items"][0]
    theirs = client.get("/api/conversations", headers=bearer(landlord)).json["items"][0]
    total_renter = client.get("/api/conversations/unread-count", headers=bearer(renter)).json
    total_owner = client.get("/api/conversations/unread-count", headers=bearer(landlord)).json

    assert (mine["unread"], theirs["unread"]) == (2, 0)  # replying counts as having read
    assert (total_renter["unread"], total_owner["unread"]) == (2, 0)
    assert mine["last_message"]["body"] == "Saturday at 10?"
    assert theirs["other"]["full_name"] == renter.full_name

    read = client.post(f"/api/conversations/{conversation['id']}/read", headers=bearer(renter))

    assert read.json["unread"] == 0
    assert client.get("/api/conversations/unread-count", headers=bearer(renter)).json == {
        "unread": 0
    }
    assert client.get("/api/conversations/unread-count", headers=bearer(landlord)).json == {
        "unread": 0
    }


def test_a_thread_shows_who_wrote_what_oldest_first(client, renter, landlord, conversation):
    reply(client, landlord, conversation["id"], "Yes.")

    body = thread(client, renter, conversation["id"]).json

    assert [m["body"] for m in body["items"]] == ["Is the unit still available?", "Yes."]
    assert [m["mine"] for m in body["items"]] == [True, False]
    assert body["items"][1]["sender_name"] == landlord.full_name
    assert body["conversation"]["id"] == conversation["id"]


def test_long_threads_page_back_in_time(client, renter, landlord, conversation):
    db.session.add_all(
        Message(conversation_id=conversation["id"], sender_id=landlord.id, body=f"Message {n}")
        for n in range(34)
    )
    db.session.commit()

    latest = thread(client, renter, conversation["id"], page=1).json
    older = thread(client, renter, conversation["id"], page=2).json

    assert (latest["total"], latest["pages"]) == (35, 2)
    assert len(latest["items"]) == 30 and latest["items"][-1]["body"] == "Message 33"
    assert [m["body"] for m in older["items"]][0] == "Is the unit still available?"
    assert len(older["items"]) == 5


def test_a_reply_alerts_once_until_the_alert_is_read(client, renter, landlord, conversation):
    renter_alerts = lambda: [n for n in notifications_for(renter) if n.kind == "message"]  # noqa: E731

    reply(client, landlord, conversation["id"], "One")
    reply(client, landlord, conversation["id"], "Two")
    assert len(renter_alerts()) == 1

    renter_alerts()[0].is_read = True
    db.session.commit()
    reply(client, landlord, conversation["id"], "Three")
    assert len(renter_alerts()) == 2


def test_the_assigned_agent_sees_and_answers_the_thread(
    client, renter, landlord, agent, property_listing, conversation
):
    property_listing.agent_id = agent.id
    db.session.commit()

    listed = client.get("/api/conversations", headers=bearer(agent))
    sent = reply(client, agent, conversation["id"], "I manage this property.")
    total = client.get("/api/conversations/unread-count", headers=bearer(agent))

    assert listed.json["total"] == 1 and listed.json["items"][0]["my_side"] == "manager"
    assert listed.json["items"][0]["other"]["full_name"] == renter.full_name
    assert sent.status_code == 201
    assert total.json["unread"] == 0  # the agent wrote last
    assert "message" in [n.kind for n in notifications_for(renter)]


def test_strangers_cannot_read_or_write(client, vehicle_owner, agent, conversation):
    for user in (vehicle_owner, agent):  # the agent is not assigned to this property
        assert thread(client, user, conversation["id"]).status_code == 403
        assert reply(client, user, conversation["id"], "Hi").status_code == 403
        assert (
            client.post(
                f"/api/conversations/{conversation['id']}/read", headers=bearer(user)
            ).status_code
            == 403
        )
    assert thread(client, vehicle_owner, 99999).status_code == 404
    assert client.get("/api/conversations", headers=bearer(vehicle_owner)).json["total"] == 0


# --- contact details -----------------------------------------------------------------------


def test_contact_details_are_hidden_until_there_is_an_agreement(
    client, verified_renter, landlord, property_listing
):
    created = start(client, verified_renter, property_listing, "Call me on 0712 345 678").json
    reply(client, landlord, created["id"], "Mine is landlord@example.com")

    before = thread(client, landlord, created["id"]).json["items"]

    assert all(MASK in m["body"] and m["masked"] for m in before)
    assert "0712" not in str(before) and "example.com" not in str(before)
    assert created["last_message"]["masked"] is True

    request_id = apply_for_unit(client, verified_renter, property_listing).json["id"]
    decide(client, landlord, request_id, "approve")
    client.post(f"/api/rental-requests/{request_id}/agreement", json={}, headers=bearer(landlord))
    after = thread(client, landlord, created["id"]).json

    assert after["conversation"]["contacts_unlocked"] is True
    assert [m["body"] for m in after["items"]] == [
        "Call me on 0712 345 678",
        "Mine is landlord@example.com",
    ]
    assert not any(m["masked"] for m in after["items"])


def test_a_lapsed_agreement_hides_the_details_again(
    client, verified_renter, landlord, property_listing
):
    created = start(client, verified_renter, property_listing, "Call 0712 345 678").json
    request_id = apply_for_unit(client, verified_renter, property_listing).json["id"]
    decide(client, landlord, request_id, "approve")
    client.post(f"/api/rental-requests/{request_id}/agreement", json={}, headers=bearer(landlord))
    db.session.scalar(select(Agreement)).status = "cancelled"
    db.session.commit()

    body = thread(client, landlord, created["id"]).json

    assert body["conversation"]["contacts_unlocked"] is False
    assert MASK in body["items"][0]["body"]


def test_the_raw_text_is_kept_so_it_can_be_shown_later(client, renter, property_listing):
    start(client, renter, property_listing, "Call 0712 345 678")

    assert db.session.scalar(select(Message.body)) == "Call 0712 345 678"


def test_sending_is_rate_limited(client, renter, conversation):
    statuses = [reply(client, renter, conversation["id"], f"Hi {n}").status_code for n in range(32)]

    assert statuses.count(201) == 30 and statuses[-1] == 429


def test_a_conversation_list_pages(client, renter, property_listing, car_listing):
    start(client, renter, property_listing)
    start(client, renter, car_listing)

    page = client.get("/api/conversations?page=1", headers=bearer(renter)).json

    assert page["total"] == 2 and page["pages"] == 1
    assert page["items"][0]["listing"]["title"] == car_listing.title  # newest activity first


def test_a_new_message_is_unread_for_the_other_side_only(client, renter, landlord, conversation):
    owner_view = client.get("/api/conversations", headers=bearer(landlord)).json["items"][0]
    renter_view = client.get("/api/conversations", headers=bearer(renter)).json["items"][0]

    assert (owner_view["unread"], renter_view["unread"]) == (1, 0)
