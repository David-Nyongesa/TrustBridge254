from flask_jwt_extended import current_user
from flask_smorest import Blueprint
from sqlalchemy import select

from app.extensions import limiter
from app.models import Conversation, Message
from app.permissions import permission_required
from app.schemas.common import PageArgsSchema
from app.schemas.conversations import (
    ChatMessageSchema,
    ConversationPageSchema,
    ConversationSchema,
    SendMessageSchema,
    StartConversationSchema,
    ThreadSchema,
    UnreadSchema,
)
from app.services import conversations
from app.services.pagination import paginate

blp = Blueprint(
    "conversations",
    __name__,
    url_prefix="/api/conversations",
    description="Messages between renters and owners",
)

LIST_PER_PAGE = 12
THREAD_PER_PAGE = 30
TOO_MANY = "You are sending messages too quickly. Wait a minute and try again."
PARTICIPANTS = ("can_rent", "can_list_properties", "can_list_vehicles", "can_manage_for_landlords")


@blp.route("", methods=["POST"])
@permission_required("can_rent")
@limiter.limit("20 per minute", error_message=TOO_MANY)
@blp.arguments(StartConversationSchema)
@blp.response(201, ConversationSchema)
def start_conversation(data):
    """Write to the owner of a listing.

    There is one conversation per listing and enquirer: writing again adds to the same thread.
    Phone numbers and email addresses typed in a message stay hidden until the two of you have
    an agreement for the listing.
    """
    conversation = conversations.start(current_user, data["listing_id"], data["body"])
    return conversations.view(conversation, current_user)


@blp.route("", methods=["GET"])
@permission_required(*PARTICIPANTS)
@blp.arguments(PageArgsSchema, location="query")
@blp.response(200, ConversationPageSchema)
def list_conversations(args):
    """Your conversations, most recently active first, with unread counts."""
    query = conversations.visible_to(current_user).order_by(Conversation.last_message_at.desc())
    result = paginate(query, args["page"], LIST_PER_PAGE)
    result["items"] = [conversations.view(item, current_user) for item in result["items"]]
    return result


@blp.route("/unread-count", methods=["GET"])
@permission_required(*PARTICIPANTS)
@blp.response(200, UnreadSchema)
def unread_count():
    """How many messages are waiting for you across all conversations."""
    return {"unread": conversations.unread_total(current_user)}


@blp.route("/<int:conversation_id>", methods=["GET"])
@permission_required(*PARTICIPANTS)
@blp.arguments(PageArgsSchema, location="query")
@blp.response(200, ThreadSchema)
def get_conversation(args, conversation_id):
    """A conversation. Page 1 holds the latest 30 messages, oldest first; higher pages go back
    in time."""
    conversation = conversations.load(conversation_id, current_user)
    unlocked = conversations.contacts_unlocked(conversation)
    query = (
        select(Message)
        .where(Message.conversation_id == conversation.id)
        .order_by(Message.id.desc())
    )
    result = paginate(query, args["page"], THREAD_PER_PAGE)
    items = [
        conversations.message_view(m, current_user, unlocked) for m in reversed(result["items"])
    ]
    return {
        "conversation": conversations.view(conversation, current_user),
        "items": items,
        "page": result["page"],
        "pages": result["pages"],
        "total": result["total"],
    }


@blp.route("/<int:conversation_id>/messages", methods=["POST"])
@permission_required(*PARTICIPANTS)
@limiter.limit("30 per minute", error_message=TOO_MANY)
@blp.arguments(SendMessageSchema)
@blp.response(201, ChatMessageSchema)
def send_message(data, conversation_id):
    """Reply in a conversation you are part of."""
    conversation = conversations.load(conversation_id, current_user)
    message = conversations.send(conversation, current_user, data["body"])
    return conversations.message_view(
        message, current_user, conversations.contacts_unlocked(conversation)
    )


@blp.route("/<int:conversation_id>/read", methods=["POST"])
@permission_required(*PARTICIPANTS)
@blp.response(200, ConversationSchema)
def mark_conversation_read(conversation_id):
    """Mark the messages written to you as read."""
    conversation = conversations.load(conversation_id, current_user)
    conversations.mark_read(conversation, current_user)
    return conversations.view(conversation, current_user)
