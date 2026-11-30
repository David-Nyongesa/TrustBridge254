from marshmallow import Schema, fields, validate

from app.schemas.fields import KenyanPhone, Password

PERMISSION_FLAGS = (
    "can_manage_users",
    "can_review_listings",
    "can_list_properties",
    "can_list_vehicles",
    "can_manage_for_landlords",
    "can_rent",
    "can_submit_identity",
)


class UserSchema(Schema):
    id = fields.Int()
    full_name = fields.Str()
    email = fields.Str()
    phone = fields.Str()
    role = fields.Str()
    kyc_status = fields.Str()
    email_verified = fields.Function(lambda user: user.email_verified_at is not None)
    phone_verified = fields.Function(lambda user: user.phone_verified_at is not None)
    payout_phone = fields.Str(allow_none=True)
    marketing_opt_in = fields.Bool()
    permissions = fields.Function(
        lambda user: [flag for flag in PERMISSION_FLAGS if getattr(user, flag)]
    )
    created_at = fields.DateTime()


class MessageSchema(Schema):
    message = fields.Str()


class ProfileUpdateSchema(Schema):
    full_name = fields.Str(validate=validate.Length(min=2, max=120))
    phone = KenyanPhone()
    payout_phone = KenyanPhone(allow_none=True)
    marketing_opt_in = fields.Bool()


class PasswordChangeSchema(Schema):
    current_password = fields.Str(required=True, load_only=True)
    new_password = Password(required=True, load_only=True)
