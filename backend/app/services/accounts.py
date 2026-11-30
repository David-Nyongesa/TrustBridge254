from datetime import timedelta

from flask import current_app

from app.services import codes, messaging

EMAIL_LINK_LIFETIME = timedelta(hours=24)
RESET_LINK_LIFETIME = timedelta(hours=1)


def send_email_verification(user) -> None:
    token = codes.make_link_token("verify-email", {"uid": user.id, "email": user.email})
    link = f"{current_app.config['FRONTEND_URL']}/verify-email?token={token}"
    messaging.send_email(
        user.email,
        "Confirm your email for TrustBridge254",
        f"Hello {user.full_name},\n\nConfirm your email address: {link}\n\n"
        "The link expires in 24 hours.",
    )


def send_phone_code(user) -> None:
    code = codes.issue_code(user, "verify_phone")
    messaging.send_sms(
        user.phone, f"Your TrustBridge254 verification code is {code}. It expires in 10 minutes."
    )


def mask_phone(phone: str) -> str:
    return f"0{phone[3:6]} *** {phone[-3:]}"


def send_sign_in_code(user, channel: str) -> str:
    code = codes.issue_code(user, "sign_in")
    text = f"Your TrustBridge254 sign-in code is {code}. It expires in 5 minutes."
    if channel == "email":
        messaging.send_email(user.email, "Your TrustBridge254 sign-in code", text)
        return user.email
    messaging.send_sms(user.phone, text)
    return mask_phone(user.phone)


def reset_fingerprint(user) -> str:
    # Changes whenever the password changes, so a reset link works only once.
    return user.password_hash[-16:]


def send_password_reset(user, channel: str) -> None:
    token = codes.make_link_token("reset-password", {"uid": user.id, "pw": reset_fingerprint(user)})
    link = f"{current_app.config['FRONTEND_URL']}/reset-password?token={token}"
    if channel == "sms":
        messaging.send_sms(user.phone, f"Reset your TrustBridge254 password: {link}")
        return
    messaging.send_email(
        user.email,
        "Reset your TrustBridge254 password",
        f"Hello {user.full_name},\n\nChoose a new password: {link}\n\n"
        "The link works once and expires in 1 hour. If you did not ask for this, ignore it.",
    )
