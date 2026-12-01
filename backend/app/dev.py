from flask import current_app
from flask_smorest import Blueprint
from marshmallow import Schema, fields

blp = Blueprint("dev", __name__, url_prefix="/api/dev", description="Development helpers")


class OutboxArgsSchema(Schema):
    to = fields.Str(required=True)


class MessageOutSchema(Schema):
    channel = fields.Str()
    to = fields.Str()
    subject = fields.Str(allow_none=True)
    body = fields.Str()


@blp.route("/outbox", methods=["GET"])
@blp.arguments(OutboxArgsSchema, location="query")
@blp.response(200, MessageOutSchema(many=True))
def outbox(args):
    # Messages sent to an email address or phone number, newest first.
    messages = current_app.extensions.get("outbox", [])
    return [m for m in reversed(messages) if m["to"] == args["to"]][:10]
