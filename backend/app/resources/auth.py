from datetime import UTC, datetime

from flask import current_app
from flask_smorest import Blueprint, abort
from sqlalchemy import or_, select

from app.extensions import db
from app.models import ROLE_CLASSES, User
from app.schemas.auth import (
    RegisteredSchema,
    RegisterSchema,
    ResendSchema,
    VerifyEmailSchema,
    VerifyPhoneSchema,
)
from app.schemas.users import MessageSchema
from app.services import accounts, codes

blp = Blueprint("auth", __name__, url_prefix="/api/auth", description="Accounts and sign-in")

RESEND_MESSAGE = "If that account exists and still needs verifying, we have sent a new message."


def _user_by_email(email: str) -> User | None:
    return db.session.scalar(select(User).where(User.email == email))


@blp.route("/register", methods=["POST"])
@blp.arguments(RegisterSchema)
@blp.response(201, RegisteredSchema)
def register(data):
    # Create a Renter, Landlord, Vehicle owner or Agent account.
    taken = db.session.scalar(
        select(User.id).where(or_(User.email == data["email"], User.phone == data["phone"]))
    )
    if taken:
        abort(409, message="An account with this email or phone already exists.")

    user = ROLE_CLASSES[data["role"]](
        full_name=data["full_name"].strip(),
        email=data["email"],
        phone=data["phone"],
        marketing_opt_in=data["marketing_opt_in"],
        privacy_version=current_app.config["PRIVACY_POLICY_VERSION"],
        privacy_accepted_at=datetime.now(UTC),
    )
    user.set_password(data["password"])
    db.session.add(user)
    db.session.flush()
    accounts.send_email_verification(user)
    accounts.send_phone_code(user)
    db.session.commit()
    return {
        "message": "Account created. Confirm your email and enter the code we sent by SMS.",
        "user": user,
    }


@blp.route("/verify-email", methods=["POST"])
@blp.arguments(VerifyEmailSchema)
@blp.response(200, MessageSchema)
def verify_email(data):
    # Confirm an email address with the link token.
    try:
        payload = codes.read_link_token("verify-email", data["token"], accounts.EMAIL_LINK_LIFETIME)
    except codes.CodeError as exc:
        abort(400, message=str(exc))
    user = db.session.get(User, payload["uid"])
    if user is None or user.email != payload["email"]:
        abort(400, message="This link is invalid or has expired.")
    if user.email_verified_at is None:
        user.email_verified_at = datetime.now(UTC)
        db.session.commit()
    return {"message": "Email confirmed."}


@blp.route("/verify-phone", methods=["POST"])
@blp.arguments(VerifyPhoneSchema)
@blp.response(200, MessageSchema)
def verify_phone(data):
    # Confirm a phone number with the SMS code.
    user = _user_by_email(data["email"])
    if user is None:
        abort(400, message="That code has expired. Ask for a new one.")
    try:
        codes.verify_code(user, "verify_phone", data["code"])
    except codes.CodeError as exc:
        db.session.commit()
        abort(400, message=str(exc))
    user.phone_verified_at = datetime.now(UTC)
    db.session.commit()
    return {"message": "Phone number confirmed."}


@blp.route("/verify/resend", methods=["POST"])
@blp.arguments(ResendSchema)
@blp.response(202, MessageSchema)
def resend_verification(data):
    # Send a new email link or SMS code. The reply never reveals whether the account exists.
    user = _user_by_email(data["email"])
    if user is None:
        return {"message": RESEND_MESSAGE}
    if data["channel"] == "email" and user.email_verified_at is None:
        accounts.send_email_verification(user)
    elif data["channel"] == "sms" and user.phone_verified_at is None:
        wait = codes.seconds_until_resend(user)
        if wait:
            abort(429, message=f"Wait {wait} seconds before asking for a new code.")
        accounts.send_phone_code(user)
        db.session.commit()
    return {"message": RESEND_MESSAGE}
