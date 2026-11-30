from marshmallow import Schema, fields, validate

from app.models.user import SELF_SERVICE_ROLES
from app.schemas.fields import KenyanPhone, LowerEmail, Password
from app.schemas.users import UserSchema


def code_field():
    return fields.Str(
        required=True, validate=validate.Regexp(r"^\d{6}$", error="Enter the 6-digit code.")
    )


class RegisterSchema(Schema):
    full_name = fields.Str(required=True, validate=validate.Length(min=2, max=120))
    email = LowerEmail(required=True)
    phone = KenyanPhone(required=True)
    password = Password(required=True, load_only=True)
    role = fields.Str(required=True, validate=validate.OneOf(SELF_SERVICE_ROLES))
    accept_privacy = fields.Bool(
        required=True,
        validate=validate.Equal(True, error="Accept the privacy notice to create an account."),
    )
    marketing_opt_in = fields.Bool(load_default=False)


class RegisteredSchema(Schema):
    message = fields.Str()
    user = fields.Nested(UserSchema)


class VerifyEmailSchema(Schema):
    token = fields.Str(required=True)


class VerifyPhoneSchema(Schema):
    email = LowerEmail(required=True)
    code = code_field()


class ResendSchema(Schema):
    email = LowerEmail(required=True)
    channel = fields.Str(required=True, validate=validate.OneOf(("email", "sms")))


class LoginSchema(Schema):
    email = LowerEmail(required=True)
    password = fields.Str(required=True, load_only=True)
    channel = fields.Str(load_default="sms", validate=validate.OneOf(("sms", "email")))


class CodeSentSchema(Schema):
    message = fields.Str()
    channel = fields.Str()
    resend_in = fields.Int()


class LoginVerifySchema(Schema):
    email = LowerEmail(required=True)
    code = code_field()


class SessionSchema(Schema):
    access_token = fields.Str()
    refresh_token = fields.Str()
    user = fields.Nested(UserSchema)


class LogoutSchema(Schema):
    refresh_token = fields.Str(load_default=None)


class ForgotPasswordSchema(Schema):
    email = LowerEmail(required=True)
    channel = fields.Str(load_default="email", validate=validate.OneOf(("email", "sms")))


class ResetPasswordSchema(Schema):
    token = fields.Str(required=True)
    password = Password(required=True, load_only=True)
