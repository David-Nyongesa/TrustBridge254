from marshmallow import Schema, fields


class NotificationSchema(Schema):
    id = fields.Int()
    kind = fields.Str()
    title = fields.Str()
    body = fields.Str()
    link = fields.Str(allow_none=True)
    is_read = fields.Bool()
    created_at = fields.DateTime()


class NotificationListSchema(Schema):
    unread = fields.Int()
    items = fields.List(fields.Nested(NotificationSchema))


class MarkReadSchema(Schema):
    ids = fields.List(fields.Int(), load_default=None)
