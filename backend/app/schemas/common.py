from marshmallow import Schema, fields, validate


class PageArgsSchema(Schema):
    page = fields.Int(load_default=1, validate=validate.Range(min=1))


class ReasonSchema(Schema):
    reason = fields.Str(required=True, validate=validate.Length(min=5, max=1000))


def page_schema(item_schema, name: str):
    return Schema.from_dict(
        {
            "items": fields.List(fields.Nested(item_schema)),
            "page": fields.Int(),
            "pages": fields.Int(),
            "total": fields.Int(),
        },
        name=name,
    )
