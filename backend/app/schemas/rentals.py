from marshmallow import Schema, ValidationError, fields, validate, validates_schema

from app.models.rentals import REQUEST_STATUSES
from app.schemas.common import PageArgsSchema, page_schema
from app.schemas.listings import money


class RentalRequestInputSchema(Schema):
    listing_id = fields.Int(required=True)
    unit_id = fields.Int(load_default=None)
    start_date = fields.Date(required=True)
    end_date = fields.Date(load_default=None)
    occupants = fields.Int(load_default=None, validate=validate.Range(min=1, max=20))
    with_driver = fields.Bool(load_default=False)
    licence_url = fields.Str(load_default=None, validate=validate.Length(max=500))
    licence_expires_on = fields.Date(load_default=None)
    driver_birth_date = fields.Date(load_default=None)
    message = fields.Str(load_default=None, validate=validate.Length(max=1000))

    @validates_schema
    def dates_in_order(self, data, **kwargs):
        end = data.get("end_date")
        if end is not None and end <= data["start_date"]:
            raise ValidationError("The end date must be after the start date.", "end_date")


class RequestListQuerySchema(PageArgsSchema):
    status = fields.Str(validate=validate.OneOf(REQUEST_STATUSES))


class DecisionNoteSchema(Schema):
    note = fields.Str(load_default=None, validate=validate.Length(max=500))


class RequestListingSchema(Schema):
    id = fields.Int()
    category = fields.Str()
    title = fields.Str()
    town = fields.Str()
    cover_url = fields.Str(allow_none=True)


class RequestUnitSchema(Schema):
    id = fields.Int()
    code = fields.Str()
    unit_type = fields.Str()


class RequestPersonSchema(Schema):
    id = fields.Int()
    full_name = fields.Str()
    is_verified = fields.Bool()


class RentalRequestSchema(Schema):
    id = fields.Int()
    kind = fields.Str()
    status = fields.Str()
    agreement_id = fields.Int(allow_none=True)
    listing = fields.Nested(RequestListingSchema)
    unit = fields.Nested(RequestUnitSchema, allow_none=True)
    renter = fields.Nested(RequestPersonSchema)
    start_date = fields.Date()
    end_date = fields.Date(allow_none=True)
    days = fields.Int(allow_none=True)
    occupants = fields.Int(allow_none=True)
    with_driver = fields.Bool()
    message = fields.Str(allow_none=True)
    quoted_total = money()
    licence_on_file = fields.Bool()
    licence_expires_on = fields.Date(allow_none=True)
    driver_age = fields.Int(allow_none=True)
    decision_note = fields.Str(allow_none=True)
    decided_at = fields.DateTime(allow_none=True)
    expires_at = fields.DateTime(allow_none=True)
    created_at = fields.DateTime()


RentalRequestPageSchema = page_schema(RentalRequestSchema, "RentalRequestPage")
