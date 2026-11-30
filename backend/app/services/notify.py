from app.extensions import db
from app.models import Notification
from app.services import messaging


def notify(user, kind: str, title: str, body: str, link: str | None = None) -> None:
    """Save an in-app notification and send the same message by email."""
    db.session.add(Notification(user_id=user.id, kind=kind, title=title, body=body, link=link))
    messaging.send_email(user.email, title, body)
