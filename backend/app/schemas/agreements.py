from marshmallow import Schema, fields, validate

from app.schemas.common import PageArgsSchema, page_schema
from app.schemas.listings import money
from app.schemas.rentals import RequestListingSchema, RequestUnitSchema
from app.services.policies import POLICIES

AGREEMENT_STATUSES = (
    "awaiting_signature",
    "awaiting_payment",
    "active",
    "notice_given",
    "ended",
    "cancelled",
    "expired",
)


class AgreementDraftSchema(Schema):
    due_day = fields.Int(load_default=None, validate=validate.Range(min=1, max=28))
    grace_days = fields.Int(load_default=5, validate=validate.Range(min=0, max=30))
    late_fee = fields.Decimal(load_default=0, places=2, validate=validate.Range(min=0))
    notice_days = fields.Int(load_default=30, validate=validate.Range(min=7, max=90))
    cancellation_policy = fields.Str(load_default=None, validate=validate.OneOf(tuple(POLICIES)))
    billing_cycle = fields.Str(load_default="daily", validate=validate.OneOf(("daily", "weekly")))


class SignSchema(Schema):
    typed_name = fields.Str(required=True, validate=validate.Length(min=2, max=120))


class AgreementListQuerySchema(PageArgsSchema):
    status = fields.Str(validate=validate.OneOf(AGREEMENT_STATUSES))


class PartySchema(Schema):
    id = fields.Int()
    label = fields.Str()
    full_name = fields.Str()
    signed_name = fields.Str(allow_none=True)
    signed_at = fields.DateTime(allow_none=True)


class CounterpartSchema(Schema):
    full_name = fields.Str()
    phone = fields.Str()
    email = fields.Str()


class SectionSchema(Schema):
    heading = fields.Str()
    clauses = fields.List(fields.Str())


class TermsSchema(Schema):
    title = fields.Str()
    figures = fields.List(fields.List(fields.Str()))
    sections = fields.List(fields.Nested(SectionSchema))


class AgreementSchema(Schema):
    id = fields.Int()
    number = fields.Str()
    kind = fields.Str()
    status = fields.Str()
    request_id = fields.Int(allow_none=True)
    listing = fields.Nested(RequestListingSchema)
    unit = fields.Nested(RequestUnitSchema, allow_none=True)
    start_date = fields.Date()
    end_date = fields.Date(allow_none=True)
    billing_cycle = fields.Str()
    rate = money()
    deposit = money()
    due_day = fields.Int(allow_none=True)
    grace_days = fields.Int()
    late_fee = money()
    notice_days = fields.Int()
    cancellation_policy = fields.Str(allow_none=True)
    policy_text = fields.Str()
    terms = fields.Nested(TermsSchema)
    owner = fields.Nested(PartySchema)
    renter = fields.Nested(PartySchema)
    counterpart = fields.Nested(CounterpartSchema)
    my_side = fields.Str(allow_none=True)
    can_sign = fields.Bool()
    sign_by = fields.DateTime()
    fully_signed = fields.Bool()
    has_pdf = fields.Bool()
    created_at = fields.DateTime()


AgreementPageSchema = page_schema(AgreementSchema, "AgreementPage")


class QuoteArgsSchema(Schema):
    unit_id = fields.Int(load_default=None)
    start_date = fields.Date(load_default=None)
    end_date = fields.Date(load_default=None)
    with_driver = fields.Bool(load_default=False)


class QuoteLineSchema(Schema):
    label = fields.Str()
    amount = money()


class QuoteSchema(Schema):
    category = fields.Str()
    days = fields.Int(allow_none=True)
    lines = fields.List(fields.Nested(QuoteLineSchema))
    deposit = money()
    total = money()
    available = fields.Bool()
