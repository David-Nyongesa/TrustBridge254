from flask import current_app


def send_sms(phone: str, body: str) -> None:
    _deliver({"channel": "sms", "to": phone, "subject": None, "body": body})


def send_email(to: str, subject: str, body: str) -> None:
    _deliver({"channel": "email", "to": to, "subject": subject, "body": body})


def _deliver(message: dict) -> None:
    backend = current_app.config["MESSAGING_BACKEND"]
    if backend == "memory":
        current_app.extensions.setdefault("outbox", []).append(message)
    elif backend == "console":
        heading = message["subject"] or "SMS"
        print(f"\n--- {message['channel']} to {message['to']}: {heading}\n{message['body']}\n")
    else:
        raise RuntimeError(f"Unknown MESSAGING_BACKEND: {backend}")
