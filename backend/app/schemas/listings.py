from marshmallow import Schema, ValidationError, fields, validate, validates_schema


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
    # Kenya lies between about 4.7°S–5.1°N and 33.9°E–41.9°E.
    latitude = fields.Float(load_default=None, validate=validate.Range(min=-5, max=5.5))
    longitude = fields.Float(load_default=None, validate=validate.Range(min=33.5, max=42.5))

    @validates_schema
    def both_coordinates(self, data, **kwargs):
        if ("latitude" in data) != ("longitude" in data) or (
            (data.get("latitude") is None) != (data.get("longitude") is None)
        ):
            raise ValidationError("Send both latitude and longitude, or neither.", "latitude")


class ListingSchema(Schema):
    id = fields.Int()
    category = fields.Str()
    title = fields.Str()
    description = fields.Str()
    county = fields.Nested(CountySchema)
    town = fields.Str()
    neighbourhood = fields.Str()
    latitude = fields.Float(allow_none=True)
    longitude = fields.Float(allow_none=True)
    status = fields.Str()
    review_note = fields.Str()
    published_at = fields.DateTime()
    created_at = fields.DateTime()
    updated_at = fields.DateTime()
    photos = fields.List(fields.Nested(PhotoSchema))
