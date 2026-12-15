"""Conversations between a renter and a listing's owner."""

import re
from datetime import UTC, datetime

from flask_smorest import abort
from sqlalchemy import and_, func, or_, select
from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.models import Agreement, Conversation, Listing, Message, Notification
from app.services.notify import notify
from app.services.rentals import invalid

MASK = "[hidden until you have an agreement]"
EMAIL = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
KENYAN_PHONE = re.compile(r"(?<!\w)(?:\+?254|0)[\s.-]?[17]\d{2}[\s.-]?\d{3}[\s.-]?\d{3}(?!\d)")
LONG_NUMBER = re.compile(r"(?<!\w)\+?\d(?:[\s.-]?\d){8,}(?!\w)")
DEAD_AGREEMENTS = ("expired", "cancelled")


def mask_contacts(text: str) -> str:
    """Hide phone numbers and email addresses typed into a message."""
    for pattern in (EMAIL, KENYAN_PHONE, LONG_NUMBER):
        text = pattern.sub(MASK, text)
    return text


def contacts_unlocked(conversation: Conversation) -> bool:
    """Contact details are shared once the two people have an agreement for the listing."""
    return (
        db.session.scalar(
            select(Agreement.id)
            .where(
                Agreement.listing_id == conversation.listing_id,
                Agreement.renter_id == conversation.renter_id,
                Agreement.status.not_in(DEAD_AGREEMENTS),
            )
            .limit(1)
        )
        is not None
    )


def side_of(user, conversation: Conversation) -> str | None:
    if user.id == conversation.renter_id:
        return "renter"
    if user.id == conversation.owner_id:
        return "owner"
    return "manager" if conversation.listing.agent_id == user.id else None


def load(conversation_id: int, user) -> Conversation:
    conversation = db.session.get(Conversation, conversation_id)
    if conversation is None:
        abort(404, message="Conversation not found.")
    if side_of(user, conversation) is None:
        abort(403, message="This conversation is not yours.")
    return conversation


def _incoming(user, conversation: Conversation):
    """Messages the user has not written themselves, from the other side of the thread."""
    if user.id == conversation.renter_id:
        return Message.sender_id != conversation.renter_id
    return Message.sender_id == conversation.renter_id


def _incoming_for_any(user):
    return or_(
        and_(Conversation.renter_id == user.id, Message.sender_id != Conversation.renter_id),
        and_(Conversation.renter_id != user.id, Message.sender_id == Conversation.renter_id),
    )


def visible_to(user):
    return (
        select(Conversation)
        .join(Listing, Listing.id == Conversation.listing_id)
        .where(
            or_(
                Conversation.renter_id == user.id,
                Conversation.owner_id == user.id,
                Listing.agent_id == user.id,
            )
        )
    )


def unread_total(user) -> int:
    query = (
        select(func.count(Message.id))
        .join(Conversation, Conversation.id == Message.conversation_id)
        .join(Listing, Listing.id == Conversation.listing_id)
        .where(
            Message.read_at.is_(None),
            or_(
                Conversation.renter_id == user.id,
                Conversation.owner_id == user.id,
                Listing.agent_id == user.id,
            ),
            _incoming_for_any(user),
        )
    )
    return db.session.scalar(query) or 0


def unread_in(conversation: Conversation, user) -> int:
    return (
        db.session.scalar(
            select(func.count(Message.id)).where(
                Message.conversation_id == conversation.id,
                Message.read_at.is_(None),
                _incoming(user, conversation),
            )
        )
        or 0
    )


def _clean(body: str) -> str:
    body = body.strip()
    if not body:
        invalid("body", "Write a message first.")
    return body


def _notify_other_side(conversation: Conversation, sender, body: str) -> None:
    listing = conversation.listing
    if sender.id == conversation.renter_id:
        people = [conversation.owner]
        if listing.agent is not None and listing.agent_id != conversation.owner_id:
            people.append(listing.agent)
    else:
        people = [conversation.renter]
    link = f"/account/messages/{conversation.id}"
    for person in people:
        waiting = db.session.scalar(
            select(Notification.id)
            .where(
                Notification.user_id == person.id,
                Notification.kind == "message",
                Notification.link == link,
                Notification.is_read.is_(False),
            )
            .limit(1)
        )
        if waiting is None:  # one alert per unread thread, not one per message
            notify(
                person,
                "message",
                f"New message about {listing.title}",
                f"{sender.full_name} wrote to you. Open the conversation to read and reply.",
                link,
            )


def send(conversation: Conversation, sender, body: str) -> Message:
    body = _clean(body)
    if side_of(sender, conversation) is None:
        abort(403, message="This conversation is not yours.")
    message = Message(conversation_id=conversation.id, sender_id=sender.id, body=body)
    db.session.add(message)
    conversation.last_message_at = datetime.now(UTC)
    db.session.flush()
    _mark_incoming_read(conversation, sender)  # whoever replies has read the thread
    _notify_other_side(conversation, sender, body)
    db.session.commit()
    return message


def start(user, listing_id: int, body: str) -> Conversation:
    listing = db.session.get(Listing, listing_id)
    if listing is None or listing.status != "active":
        abort(404, message="Listing not found.")
    if listing.owner_id == user.id:
        abort(403, message="You cannot message yourself about your own listing.")
    body = _clean(body)

    def existing():
        return db.session.scalar(
            select(Conversation).where(
                Conversation.listing_id == listing.id, Conversation.renter_id == user.id
            )
        )

    conversation = existing()
    if conversation is None:
        conversation = Conversation(
            listing_id=listing.id, renter_id=user.id, owner_id=listing.owner_id
        )
        db.session.add(conversation)
        try:
            db.session.flush()
        except IntegrityError:  # two first messages arrived together: share the thread
            db.session.rollback()
            conversation = existing()
    send(conversation, user, body)
    return conversation


def _mark_incoming_read(conversation: Conversation, user) -> None:
    now = datetime.now(UTC)
    for message in db.session.scalars(
        select(Message).where(
            Message.conversation_id == conversation.id,
            Message.read_at.is_(None),
            _incoming(user, conversation),
        )
    ):
        message.read_at = now


def mark_read(conversation: Conversation, user) -> None:
    _mark_incoming_read(conversation, user)
    db.session.commit()


def message_view(message: Message, user, unlocked: bool) -> dict:
    shown = message.body if unlocked else mask_contacts(message.body)
    return {
        "id": message.id,
        "body": shown,
        "masked": shown != message.body,
        "mine": message.sender_id == user.id,
        "sender_name": message.sender.full_name,
        "read": message.read_at is not None,
        "created_at": message.created_at,
    }


def view(conversation: Conversation, user) -> dict:
    listing = conversation.listing
    cover = next((photo for photo in listing.photos if photo.is_cover), None)
    side = side_of(user, conversation)
    other = conversation.owner if side == "renter" else conversation.renter
    unlocked = contacts_unlocked(conversation)
    last = db.session.scalar(
        select(Message)
        .where(Message.conversation_id == conversation.id)
        .order_by(Message.id.desc())
        .limit(1)
    )
    return {
        "id": conversation.id,
        "listing": {
            "id": listing.id,
            "category": listing.category,
            "title": listing.title,
            "town": listing.town,
            "cover_url": cover.url if cover else None,
        },
        "other": {"full_name": other.full_name, "is_verified": other.is_verified},
        "my_side": side,
        "contacts_unlocked": unlocked,
        "unread": unread_in(conversation, user),
        "last_message": message_view(last, user, unlocked) if last else None,
        "created_at": conversation.created_at,
        "last_message_at": conversation.last_message_at,
    }
