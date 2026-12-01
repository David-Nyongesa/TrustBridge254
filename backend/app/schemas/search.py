from marshmallow import Schema, ValidationError, fields, validate, validates_schema

from app.models.listings import UNIT_TYPES
from app.schemas.common import PageArgsSchema, page_schema
from app.schemas.listings import CountySchema, PhotoSchema, money
from app.schemas.properties import UnitSchema

SEARCH_CATEGORIES = ("property", "vehicle", "car", "motorcycle")
SORTS = ("newest", "price_asc", "price_desc")


class SearchArgsSchema(PageArgsSchema):
    category = fields.Str(load_default="property", validate=validate.OneOf(SEARCH_CATEGORIES))
    q = fields.Str(load_default=None, validate=validate.Length(max=100))
    county_id = fields.Int(load_default=None)
    town = fields.Str(load_default=None, validate=validate.Length(max=80))
    min_price = fields.Decimal(load_default=None, validate=validate.Range(min=0))
    max_price = fields.Decimal(load_default=None, validate=validate.Range(min=0))
    bedrooms = fields.Int(load_default=None, validate=validate.Range(min=0, max=4))
    unit_type = fields.Str(load_default=None, validate=validate.OneOf(UNIT_TYPES))
    sort = fields.Str(load_default="newest", validate=validate.OneOf(SORTS))

    @validates_schema
    def price_range(self, data, **kwargs):
        low, high = data.get("min_price"), data.get("max_price")
        if low is not None and high is not None and low > high:
            raise ValidationError("Must be at least the minimum price.", "max_price")


class OwnerSchema(Schema):
    first_name = fields.Function(lambda user: user.full_name.split()[0])
    verified = fields.Function(lambda user: user.kyc_status == "verified")
    member_since = fields.DateTime(attribute="created_at")


class CardVehicleSchema(Schema):
    make = fields.Str()
    model = fields.Str()
    year = fields.Int()
    transmission = fields.Str()
    seats = fields.Int()
    self_drive = fields.Bool()
    with_driver = fields.Bool()


class ListingCardSchema(Schema):
    id = fields.Int()
    category = fields.Str()
    title = fields.Str()
    town = fields.Str()
    neighbourhood = fields.Str()
    county = fields.Nested(CountySchema)
    latitude = fields.Float(allow_none=True)
    longitude = fields.Float(allow_none=True)
    cover_url = fields.Str(allow_none=True)
    photo_count = fields.Int()
    price = money()
    price_period = fields.Str()
    available_units = fields.Int()
    owner = fields.Nested(OwnerSchema)
    vehicle = fields.Nested(CardVehicleSchema, allow_none=True)


class PublicUnitSchema(UnitSchema):
    class Meta:
        exclude = ("paybill_ref", "status")

    monthly_total = money()
    move_in_total = money()


class PublicVehicleSchema(CardVehicleSchema):
    registration_no = fields.Str()
    fuel_type = fields.Str()
    daily_rate = money()
    weekly_rate = money()
    deposit = money()
    driver_daily_rate = money()
    min_driver_age = fields.Int()
    insurance_type = fields.Str()
    insurance_expires_on = fields.Date()


class ListingDetailSchema(Schema):
    id = fields.Int()
    category = fields.Str()
    title = fields.Str()
    description = fields.Str()
    county = fields.Nested(CountySchema)
    town = fields.Str()
    neighbourhood = fields.Str()
    latitude = fields.Float(allow_none=True)
    longitude = fields.Float(allow_none=True)
    property_use = fields.Str()
    published_at = fields.DateTime()
    photos = fields.List(fields.Nested(PhotoSchema))
    owner = fields.Nested(OwnerSchema)
    units = fields.List(fields.Nested(PublicUnitSchema))
    vehicle = fields.Nested(PublicVehicleSchema, allow_none=True)


class AvailabilityArgsSchema(Schema):
    start = fields.Date(load_default=None)


class PeriodSchema(Schema):
    start = fields.Date()
    end = fields.Date()


class AvailabilitySchema(Schema):
    start = fields.Date()
    end = fields.Date()
    booked = fields.List(fields.Nested(PeriodSchema))


ListingPageSchema = page_schema(ListingCardSchema, "ListingPage")
