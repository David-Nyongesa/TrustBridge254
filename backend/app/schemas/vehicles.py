import re
from datetime import date

from marshmallow import Schema, ValidationError, fields, validate, validates, validates_schema

from app.schemas.listings import ListingInputSchema, ListingSchema, money

REGISTRATION = re.compile(r"^([A-Z]{3,4})(\d{3})([A-Z]?)$")
VEHICLE_CATEGORIES = ("car", "motorcycle")
CLOUDINARY_PREFIX = "https://res.cloudinary.com/"


class Registration(fields.String):
    """Loads 'kdk123a' or 'KDK 123A' as 'KDK 123A'."""

    def _deserialize(self, value, attr, data, **kwargs):
        compact = re.sub(r"\s", "", super()._deserialize(value, attr, data, **kwargs)).upper()
        match = REGISTRATION.match(compact)
        if match is None:
            raise ValidationError("Enter a registration such as KDK 123A.")
        prefix, digits, suffix = match.groups()
        return f"{prefix} {digits}{suffix}"


def positive_money(**kwargs):
    return fields.Decimal(places=2, validate=validate.Range(min=0, min_inclusive=False), **kwargs)


class VehicleDetailsInputSchema(Schema):
    registration_no = Registration(required=True)
    make = fields.Str(required=True, validate=validate.Length(min=2, max=40))
    model = fields.Str(required=True, validate=validate.Length(min=1, max=60))
    year = fields.Int(required=True, validate=validate.Range(min=1980, max=date.today().year + 1))
    transmission = fields.Str(load_default=None, validate=validate.OneOf(("manual", "automatic")))
    fuel_type = fields.Str(
        load_default=None, validate=validate.OneOf(("petrol", "diesel", "hybrid", "electric"))
    )
    seats = fields.Int(load_default=None, validate=validate.Range(min=1, max=60))
    daily_rate = positive_money(required=True)
    weekly_rate = positive_money(load_default=None)
    deposit = fields.Decimal(load_default=0, places=2, validate=validate.Range(min=0))
    self_drive = fields.Bool(load_default=True)
    with_driver = fields.Bool(load_default=False)
    driver_daily_rate = positive_money(load_default=None)
    min_driver_age = fields.Int(load_default=23, validate=validate.Range(min=18, max=80))
    insurance_type = fields.Str(
        required=True, validate=validate.OneOf(("third_party", "comprehensive"))
    )
    insurance_policy_no = fields.Str(required=True, validate=validate.Length(min=3, max=60))
    insurance_expires_on = fields.Date(required=True)
    insurance_doc_url = fields.Url(required=True, schemes={"https"})

    @validates("insurance_expires_on")
    def insurance_in_force(self, value, **kwargs):
        if value <= date.today():
            raise ValidationError("The insurance must still be valid.")

    @validates("insurance_doc_url")
    def uploaded_certificate(self, value, **kwargs):
        if not value.startswith(CLOUDINARY_PREFIX):
            raise ValidationError("Upload the certificate through /api/uploads/insurance.")

    @validates_schema
    def hire_options(self, data, **kwargs):
        if data.get("self_drive") is False and data.get("with_driver") is False:
            raise ValidationError("Offer self-drive, a driver, or both.", "with_driver")
        if data.get("with_driver") and data.get("driver_daily_rate") is None:
            raise ValidationError("Set the driver's daily rate.", "driver_daily_rate")


class VehicleInputSchema(ListingInputSchema):
    category = fields.Str(required=True, validate=validate.OneOf(VEHICLE_CATEGORIES))
    vehicle = fields.Nested(VehicleDetailsInputSchema, required=True)


class VehicleUpdateSchema(ListingInputSchema):
    vehicle = fields.Nested(VehicleDetailsInputSchema)


class VehicleDetailsSchema(Schema):
    registration_no = fields.Str()
    make = fields.Str()
    model = fields.Str()
    year = fields.Int()
    transmission = fields.Str()
    fuel_type = fields.Str()
    seats = fields.Int()
    daily_rate = money()
    weekly_rate = money()
    deposit = money()
    self_drive = fields.Bool()
    with_driver = fields.Bool()
    driver_daily_rate = money()
    min_driver_age = fields.Int()
    insurance_type = fields.Str()
    insurance_policy_no = fields.Str()
    insurance_expires_on = fields.Date()
    insurance_doc_url = fields.Str()


class VehicleListingSchema(ListingSchema):
    vehicle = fields.Nested(VehicleDetailsSchema)
