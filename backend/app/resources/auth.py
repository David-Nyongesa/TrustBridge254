from datetime import UTC, datetime

from flask import current_app
from flask_jwt_extended import current_user, decode_token, get_jwt, jwt_required
from flask_jwt_extended.exceptions import JWTExtendedException
from flask_smorest import Blueprint, abort
from jwt import PyJWTError
from sqlalchemy import or_, select
from werkzeug.security import check_password_hash, generate_password_hash

from app.extensions import db, limiter
from app.models import ROLE_CLASSES, User
from app.schemas.auth import (
    CodeSentSchema,
    ForgotPasswordSchema,
    LoginSchema,
    LoginVerifySchema,
    LogoutSchema,
    RegisteredSchema,
    RegisterSchema,
    ResendSchema,
    ResetPasswordSchema,
    SessionSchema,
    VerifyEmailSchema,
    VerifyPhoneSchema,
)
from app.schemas.users import MessageSchema
from app.security import end_all_sessions, issue_tokens, revoke
from app.services import accounts, codes

blp = Blueprint("auth", __name__, url_prefix="/api/auth", description="Accounts and sign-in")

RESEND_MESSAGE = "If that account exists and still needs verifying, we have sent a new message."
WRONG_LOGIN = "Incorrect email or password."
FORGOT_MESSAGE = "If an account matches, we have sent a link to reset the password."
TOO_MANY = "Too many attempts. Wait a minute and try again."
# Checked against unknown emails so both failure paths take the same time.
DUMMY_HASH = generate_password_hash("not-a-real-password")


def _user_by_email(email: str) -> User | None:
    return db.session.scalar(select(User).where(User.email == email))


@blp.route("/register", methods=["POST"])
@blp.arguments(RegisterSchema)
@blp.response(201, RegisteredSchema)
def register(data):
    """Create a Renter, Landlord, Vehicle owner or Agent account."""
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
    """Confirm an email address with the link token."""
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
@limiter.limit("10 per minute", error_message=TOO_MANY)
@blp.arguments(VerifyPhoneSchema)
@blp.response(200, MessageSchema)
def verify_phone(data):
    """Confirm a phone number with the SMS code."""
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
@limiter.limit("5 per minute", error_message=TOO_MANY)
@blp.arguments(ResendSchema)
@blp.response(202, MessageSchema)
def resend_verification(data):
    """Send a new email link or SMS code. The reply never reveals whether the account exists."""
    user = _user_by_email(data["email"])
    if user is None:
        return {"message": RESEND_MESSAGE}
    if data["channel"] == "email" and user.email_verified_at is None:
        accounts.send_email_verification(user)
    elif data["channel"] == "sms" and user.phone_verified_at is None:
        wait = codes.seconds_until_resend(user, "verify_phone")
        if wait:
            abort(429, message=f"Wait {wait} seconds before asking for a new code.")
        accounts.send_phone_code(user)
        db.session.commit()
    return {"message": RESEND_MESSAGE}


@blp.route("/login", methods=["POST"])
@limiter.limit("5 per minute;20 per hour", error_message=TOO_MANY)
@blp.arguments(LoginSchema)
@blp.response(202, CodeSentSchema)
def login(data):
    """Check the password and send a 6-digit sign-in code by SMS or email."""
    user = _user_by_email(data["email"])
    if user is None:
        check_password_hash(DUMMY_HASH, data["password"])
        abort(401, message=WRONG_LOGIN)
    if not user.check_password(data["password"]):
        abort(401, message=WRONG_LOGIN)
    if not user.is_active:
        abort(403, message="This account is suspended. Contact support.")
    if not user.contacts_verified:
        abort(403, message="Confirm your email and phone number before signing in.")
    wait = codes.seconds_until_resend(user, "sign_in")
    if wait:
        abort(429, message=f"Wait {wait} seconds before asking for a new code.")
    destination = accounts.send_sign_in_code(user, data["channel"])
    db.session.commit()
    return {
        "message": f"We sent a 6-digit code to {destination}.",
        "channel": data["channel"],
        "resend_in": int(codes.RESEND_AFTER.total_seconds()),
    }


@blp.route("/login/verify", methods=["POST"])
@limiter.limit("10 per minute", error_message=TOO_MANY)
@blp.arguments(LoginVerifySchema)
@blp.response(200, SessionSchema)
def login_verify(data):
    """Exchange the sign-in code for an access token and a refresh token."""
    user = _user_by_email(data["email"])
    if user is None or not user.is_active:
        abort(400, message="That code has expired. Ask for a new one.")
    try:
        codes.verify_code(user, "sign_in", data["code"])
    except codes.CodeError as exc:
        db.session.commit()
        abort(400, message=str(exc))
    db.session.commit()
    return {**issue_tokens(user), "user": user}


@blp.route("/refresh", methods=["POST"])
@jwt_required(refresh=True)
@blp.response(200, SessionSchema)
def refresh():
    """Swap a refresh token for a new pair. The old refresh token stops working."""
    revoke(get_jwt())
    db.session.commit()
    return {**issue_tokens(current_user), "user": current_user}


@blp.route("/logout", methods=["POST"])
@jwt_required()
@blp.arguments(LogoutSchema)
@blp.response(200, MessageSchema)
def logout(data):
    """Revoke the access token and, if sent, the matching refresh token."""
    revoke(get_jwt())
    if data["refresh_token"]:
        try:
            payload = decode_token(data["refresh_token"], allow_expired=True)
        except (PyJWTError, JWTExtendedException):
            payload = None
        if payload and payload["type"] == "refresh" and payload["sub"] == str(current_user.id):
            revoke(payload)
    db.session.commit()
    return {"message": "Signed out."}


@blp.route("/password/forgot", methods=["POST"])
@limiter.limit("3 per minute;10 per hour", error_message=TOO_MANY)
@blp.arguments(ForgotPasswordSchema)
@blp.response(202, MessageSchema)
def forgot_password(data):
    """Send a one-time reset link by email or SMS."""
    user = _user_by_email(data["email"])
    if user is not None and user.is_active:
        accounts.send_password_reset(user, data["channel"])
    return {"message": FORGOT_MESSAGE}


@blp.route("/password/reset", methods=["POST"])
@limiter.limit("5 per minute", error_message=TOO_MANY)
@blp.arguments(ResetPasswordSchema)
@blp.response(200, MessageSchema)
def reset_password(data):
    """Set a new password and sign the account out everywhere."""
    try:
        payload = codes.read_link_token(
            "reset-password", data["token"], accounts.RESET_LINK_LIFETIME
        )
    except codes.CodeError as exc:
        abort(400, message=str(exc))
    user = db.session.get(User, payload["uid"])
    if user is None or payload["pw"] != accounts.reset_fingerprint(user):
        abort(400, message="This link is invalid or has expired.")
    user.set_password(data["password"])
    end_all_sessions(user)
    db.session.commit()
    return {"message": "Password changed. Sign in with your new password."}
