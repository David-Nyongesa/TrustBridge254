from datetime import timedelta

from flask import current_app

from app.services import codes, messaging

EMAIL_LINK_LIFETIME = timedelta(hours=24)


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
