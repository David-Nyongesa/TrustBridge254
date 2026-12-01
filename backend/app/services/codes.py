import hashlib
import hmac
import math
import secrets
from datetime import UTC, datetime, timedelta

from flask import current_app
from itsdangerous import BadSignature, URLSafeTimedSerializer

CODE_LIFETIMES = {
    "verify_phone": timedelta(minutes=10),
    "sign_in": timedelta(minutes=5),
}
MAX_ATTEMPTS = 5
RESEND_AFTER = timedelta(seconds=60)


class CodeError(Exception):
    pass


def _now() -> datetime:
    return datetime.now(UTC)


def _digest(code: str) -> str:
    key = current_app.config["SECRET_KEY"].encode()
    return hmac.new(key, code.encode(), hashlib.sha256).hexdigest()


def seconds_until_resend(user, purpose: str) -> int:
    # Seconds before another code of this kind may be sent; codes of other kinds don't count.
    if user.otp_sent_at is None or user.otp_purpose != purpose:
        return 0
    remaining = (user.otp_sent_at + RESEND_AFTER - _now()).total_seconds()
    return max(0, math.ceil(remaining))


def issue_code(user, purpose: str) -> str:
    code = f"{secrets.randbelow(1_000_000):06d}"
    now = _now()
    user.otp_hash = _digest(code)
    user.otp_purpose = purpose
    user.otp_sent_at = now
    user.otp_expires_at = now + CODE_LIFETIMES[purpose]
    user.otp_attempts = 0
    return code


def verify_code(user, purpose: str, code: str) -> None:
    # Consume a valid code or raise CodeError. Failed attempts are counted on the user.
    usable = (
        user.otp_hash is not None
        and user.otp_purpose == purpose
        and user.otp_expires_at > _now()
        and user.otp_attempts < MAX_ATTEMPTS
    )
    if not usable:
        raise CodeError("That code has expired. Ask for a new one.")
    if not hmac.compare_digest(user.otp_hash, _digest(code)):
        user.otp_attempts += 1
        left = MAX_ATTEMPTS - user.otp_attempts
        if left == 0:
            raise CodeError("Too many wrong codes. Ask for a new one.")
        raise CodeError(f"That code is not right. {left} attempts left.")
    user.otp_hash = None
    user.otp_purpose = None
    user.otp_expires_at = None
    user.otp_attempts = 0


def _serializer(purpose: str) -> URLSafeTimedSerializer:
    return URLSafeTimedSerializer(current_app.config["SECRET_KEY"], salt=purpose)


def make_link_token(purpose: str, payload: dict) -> str:
    return _serializer(purpose).dumps(payload)


def read_link_token(purpose: str, token: str, max_age: timedelta) -> dict:
    try:
        return _serializer(purpose).loads(token, max_age=int(max_age.total_seconds()))
    except BadSignature as exc:
        raise CodeError("This link is invalid or has expired.") from exc
