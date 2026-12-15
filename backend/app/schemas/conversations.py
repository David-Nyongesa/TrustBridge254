from marshmallow import Schema, fields, validate

from app.schemas.common import page_schema
from app.schemas.rentals import RequestListingSchema

MAX_LENGTH = 2000


class StartConversationSchema(Schema):
    listing_id = fields.Int(required=True)
    body = fields.Str(required=True, validate=validate.Length(min=1, max=MAX_LENGTH))


class SendMessageSchema(Schema):
    body = fields.Str(required=True, validate=validate.Length(min=1, max=MAX_LENGTH))


class ChatMessageSchema(Schema):
    id = fields.Int()
    body = fields.Str()
    masked = fields.Bool()
    mine = fields.Bool()
    sender_name = fields.Str()
    read = fields.Bool()
    created_at = fields.DateTime()


class OtherPartySchema(Schema):
    full_name = fields.Str()
    is_verified = fields.Bool()


class ConversationSchema(Schema):
    id = fields.Int()
    listing = fields.Nested(RequestListingSchema)
    other = fields.Nested(OtherPartySchema)
    my_side = fields.Str()
    contacts_unlocked = fields.Bool()
    unread = fields.Int()
    last_message = fields.Nested(ChatMessageSchema, allow_none=True)
    created_at = fields.DateTime()
    last_message_at = fields.DateTime()


ConversationPageSchema = page_schema(ConversationSchema, "ConversationPage")


class ThreadSchema(Schema):
    conversation = fields.Nested(ConversationSchema)
    items = fields.List(fields.Nested(ChatMessageSchema))
    page = fields.Int()
    pages = fields.Int()
    total = fields.Int()


class UnreadSchema(Schema):
    unread = fields.Int()
