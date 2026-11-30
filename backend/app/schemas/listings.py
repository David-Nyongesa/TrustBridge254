from marshmallow import Schema, fields, validate


def money(**kwargs):
    return fields.Decimal(places=2, as_string=True, **kwargs)


class CountySchema(Schema):
    id = fields.Int()
    name = fields.Str()


class PhotoSchema(Schema):
    id = fields.Int()
    url = fields.Str()
    is_cover = fields.Bool()
    sort_order = fields.Int()


class ListingInputSchema(Schema):
    title = fields.Str(required=True, validate=validate.Length(min=5, max=140))
    description = fields.Str(load_default=None, validate=validate.Length(max=5000))
    county_id = fields.Int(required=True)
    town = fields.Str(required=True, validate=validate.Length(min=2, max=80))
    neighbourhood = fields.Str(load_default=None, validate=validate.Length(max=80))


class ListingSchema(Schema):
    id = fields.Int()
    category = fields.Str()
    title = fields.Str()
    description = fields.Str()
    county = fields.Nested(CountySchema)
    town = fields.Str()
    neighbourhood = fields.Str()
    status = fields.Str()
    review_note = fields.Str()
    published_at = fields.DateTime()
    created_at = fields.DateTime()
    updated_at = fields.DateTime()
    photos = fields.List(fields.Nested(PhotoSchema))
