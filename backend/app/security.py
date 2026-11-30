from datetime import UTC, datetime

from flask import jsonify
from flask_jwt_extended import create_access_token, create_refresh_token
from sqlalchemy import delete, select

from app.extensions import db
from app.models import RevokedToken, User


def _error(status: int, message: str):
    return jsonify(error={"code": status, "message": message}), status


def register_jwt_handlers(jwt) -> None:
    @jwt.user_lookup_loader
    def load_user(_header, payload):
        user = db.session.get(User, int(payload["sub"]))
        return user if user is not None and user.is_active else None

    @jwt.token_in_blocklist_loader
    def is_revoked(_header, payload) -> bool:
        if db.session.scalar(select(RevokedToken.id).where(RevokedToken.jti == payload["jti"])):
            return True
        version = db.session.scalar(
            select(User.session_version).where(User.id == int(payload["sub"]))
        )
        return payload.get("sv") != version

    @jwt.user_lookup_error_loader
    def user_not_found(_header, _payload):
        return _error(401, "Your session has ended. Sign in again.")

    @jwt.revoked_token_loader
    def revoked_token(_header, _payload):
        return _error(401, "Your session has ended. Sign in again.")

    @jwt.unauthorized_loader
    def missing_token(_reason):
        return _error(401, "Sign in to continue.")

    @jwt.invalid_token_loader
    def invalid_token(_reason):
        return _error(401, "Your session is not valid. Sign in again.")

    @jwt.expired_token_loader
    def expired_token(_header, _payload):
        return _error(401, "Your session has expired. Sign in again.")


def issue_tokens(user: User) -> dict:
    claims = {"role": user.role, "sv": user.session_version}
    identity = str(user.id)
    return {
        "access_token": create_access_token(identity=identity, additional_claims=claims),
        "refresh_token": create_refresh_token(identity=identity, additional_claims=claims),
    }


def revoke(payload: dict) -> None:
    now = datetime.now(UTC)
    db.session.execute(delete(RevokedToken).where(RevokedToken.expires_at < now))
    db.session.add(
        RevokedToken(
            jti=payload["jti"],
            user_id=int(payload["sub"]),
            expires_at=datetime.fromtimestamp(payload["exp"], UTC),
        )
    )


def end_all_sessions(user: User) -> None:
    """Invalidate every token issued to the user so far."""
    user.session_version += 1
