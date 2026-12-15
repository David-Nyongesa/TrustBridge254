from marshmallow import Schema, fields, validate

from app.models.rentals import HANDOVER_STAGES
from app.schemas.agreements import AgreementSchema
from app.schemas.listings import money
from app.services.lifecycle import MAX_PHOTOS


class HandoverInputSchema(Schema):
    stage = fields.Str(required=True, validate=validate.OneOf(HANDOVER_STAGES))
    odometer_km = fields.Int(load_default=None, validate=validate.Range(min=0, max=2_000_000))
    fuel_level_pct = fields.Int(load_default=None, validate=validate.Range(min=0, max=100))
    notes = fields.Str(load_default=None, validate=validate.Length(max=2000))
    photo_urls = fields.List(
        fields.Str(validate=validate.Length(max=500)),
        load_default=list,
        validate=validate.Length(max=MAX_PHOTOS),
    )
    deductions = fields.Decimal(load_default=0, places=2, validate=validate.Range(min=0))


class HandoverSchema(Schema):
    id = fields.Int()
    stage = fields.Str()
    odometer_km = fields.Int(allow_none=True)
    fuel_level_pct = fields.Int(allow_none=True)
    notes = fields.Str(allow_none=True)
    photo_urls = fields.List(fields.Str())
    deductions = money()
    renter_confirmed_at = fields.DateTime(allow_none=True)
    created_at = fields.DateTime()


class NoticeSchema(Schema):
    move_out_date = fields.Date(required=True)
    reason = fields.Str(load_default=None, validate=validate.Length(max=500))


class CancellationSchema(Schema):
    policy = fields.Str()
    policy_text = fields.Str()
    cancelled_by = fields.Str()
    hours_before_start = fields.Float()
    first_payment = money()
    refund_percent = fields.Int()
    refund_amount = money()
    retained_amount = money()
    deposit_returned = money()


class CancelResultSchema(Schema):
    agreement = fields.Nested(AgreementSchema)
    cancellation = fields.Nested(CancellationSchema)
