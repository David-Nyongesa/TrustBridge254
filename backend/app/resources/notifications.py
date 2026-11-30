from flask_jwt_extended import current_user, jwt_required
from flask_smorest import Blueprint
from sqlalchemy import func, select, update

from app.extensions import db
from app.models import Notification
from app.schemas.notifications import MarkReadSchema, NotificationListSchema

blp = Blueprint(
    "notifications", __name__, url_prefix="/api/me/notifications", description="In-app notices"
)

LATEST = 20


def _unread_count() -> int:
    return db.session.scalar(
        select(func.count())
        .select_from(Notification)
        .where(Notification.user_id == current_user.id, Notification.is_read.is_(False))
    )


def _latest() -> dict:
    items = db.session.scalars(
        select(Notification)
        .where(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc(), Notification.id.desc())
        .limit(LATEST)
    ).all()
    return {"unread": _unread_count(), "items": items}


@blp.route("", methods=["GET"])
@jwt_required()
@blp.response(200, NotificationListSchema)
def list_notifications():
    return _latest()


@blp.route("/read", methods=["POST"])
@jwt_required()
@blp.arguments(MarkReadSchema)
@blp.response(200, NotificationListSchema)
def mark_read(data):
    query = update(Notification).where(Notification.user_id == current_user.id)
    if data["ids"] is not None:
        query = query.where(Notification.id.in_(data["ids"]))
    db.session.execute(query.values(is_read=True))
    db.session.commit()
    return _latest()
