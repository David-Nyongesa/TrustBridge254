from marshmallow import Schema, fields, validate

from app.models.listings import LISTING_STATUSES
from app.models.user import ROLES
from app.schemas.common import PageArgsSchema, page_schema
from app.schemas.identity import IdentityCheckSchema
from app.schemas.listings import ListingSchema
from app.schemas.properties import UnitSchema
from app.schemas.users import UserSchema
from app.schemas.vehicles import VehicleDetailsSchema
from app.services.listings import review_checks


class AdminUserSchema(UserSchema):
    is_active = fields.Bool()


class UserSummarySchema(Schema):
    id = fields.Int()
    full_name = fields.Str()
    email = fields.Str()
    phone = fields.Str()
    role = fields.Str()
    kyc_status = fields.Str()


class UserFilterSchema(PageArgsSchema):
    q = fields.Str(load_default=None, validate=validate.Length(max=100))
    role = fields.Str(load_default=None, validate=validate.OneOf(ROLES))
    status = fields.Str(load_default=None, validate=validate.OneOf(("active", "suspended")))


class IdentityReviewSchema(IdentityCheckSchema):
    id_front_url = fields.Str()
    id_back_url = fields.Str()
    selfie_url = fields.Str()
    user = fields.Nested(UserSummarySchema)


class IdentityFilterSchema(Schema):
    status = fields.Str(
        load_default="pending", validate=validate.OneOf(("pending", "verified", "rejected"))
    )


class ListingFilterSchema(Schema):
    status = fields.Str(load_default="pending_review", validate=validate.OneOf(LISTING_STATUSES))


class CheckSchema(Schema):
    label = fields.Str()
    passed = fields.Bool()


class ListingReviewSchema(ListingSchema):
    owner = fields.Nested(UserSummarySchema)
    property_use = fields.Str()
    units = fields.List(fields.Nested(UnitSchema))
    vehicle = fields.Nested(VehicleDetailsSchema, allow_none=True)
    checks = fields.Function(lambda listing: CheckSchema(many=True).dump(review_checks(listing)))


UserPageSchema = page_schema(AdminUserSchema, "UserPage")
