from marshmallow import Schema, fields, post_load, validate

from app.models.listings import UNIT_TYPES
from app.schemas.listings import ListingInputSchema, ListingSchema, money

PROPERTY_USES = ("residential", "commercial")
OWNER_SET_UNIT_STATUSES = ("vacant", "unavailable")


class UnitInputSchema(Schema):
    code = fields.Str(required=True, validate=validate.Length(min=1, max=20))
    unit_type = fields.Str(required=True, validate=validate.OneOf(UNIT_TYPES))
    bedrooms = fields.Int(load_default=None, validate=validate.Range(min=0, max=20))
    bathrooms = fields.Int(load_default=None, validate=validate.Range(min=0, max=20))
    monthly_rent = fields.Decimal(
        required=True, places=2, validate=validate.Range(min=0, min_inclusive=False)
    )
    deposit = fields.Decimal(load_default=0, places=2, validate=validate.Range(min=0))
    service_charge = fields.Decimal(load_default=0, places=2, validate=validate.Range(min=0))

    @post_load
    def tidy_code(self, data, **kwargs):
        if "code" in data:
            data["code"] = data["code"].strip().upper()
        return data


class UnitUpdateSchema(UnitInputSchema):
    status = fields.Str(validate=validate.OneOf(OWNER_SET_UNIT_STATUSES))


class UnitSchema(Schema):
    id = fields.Int()
    code = fields.Str()
    unit_type = fields.Str()
    bedrooms = fields.Int()
    bathrooms = fields.Int()
    monthly_rent = money()
    deposit = money()
    service_charge = money()
    status = fields.Str()
    paybill_ref = fields.Str()


class PropertyInputSchema(ListingInputSchema):
    property_use = fields.Str(required=True, validate=validate.OneOf(PROPERTY_USES))
    units = fields.List(fields.Nested(UnitInputSchema), load_default=list)


class PropertyUpdateSchema(ListingInputSchema):
    property_use = fields.Str(validate=validate.OneOf(PROPERTY_USES))


class PropertySchema(ListingSchema):
    property_use = fields.Str()
    agent_id = fields.Int()
    units = fields.List(fields.Nested(UnitSchema))
