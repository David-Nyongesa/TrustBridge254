from flask import request
from flask_jwt_extended import current_user

from app.extensions import db
from app.models import AuditLog


def record(action: str, entity: str, entity_id: int, before=None, after=None) -> None:
    """Add an audit entry to the current transaction; it is saved with the change it describes."""
    db.session.add(
        AuditLog(
            actor_id=current_user.id,
            action=action,
            entity=entity,
            entity_id=entity_id,
            before=before,
            after=after,
            ip_address=request.remote_addr,
        )
    )
