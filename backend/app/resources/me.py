from flask_jwt_extended import current_user, jwt_required
from flask_smorest import Blueprint, abort
from sqlalchemy import select

from app.extensions import db
from app.models import User
from app.schemas.auth import SessionSchema
from app.schemas.users import PasswordChangeSchema, ProfileUpdateSchema, UserSchema
from app.security import end_all_sessions, issue_tokens
from app.services import accounts

blp = Blueprint("me", __name__, url_prefix="/api/me", description="The signed-in user")


@blp.route("", methods=["GET"])
@jwt_required()
@blp.response(200, UserSchema)
def get_me():
    return current_user


@blp.route("", methods=["PATCH"])
@jwt_required()
@blp.arguments(ProfileUpdateSchema)
@blp.response(200, UserSchema)
def update_me(data):
    new_phone = data.pop("phone", None)
    if new_phone and new_phone != current_user.phone:
        taken = db.session.scalar(select(User.id).where(User.phone == new_phone))
        if taken:
            abort(409, message="An account with this phone number already exists.")
        current_user.phone = new_phone
        current_user.phone_verified_at = None
        accounts.send_phone_code(current_user)
    for field, value in data.items():
        setattr(current_user, field, value)
    db.session.commit()
    return current_user


@blp.route("/password", methods=["POST"])
@jwt_required()
@blp.arguments(PasswordChangeSchema)
@blp.response(200, SessionSchema)
def change_password(data):
    if not current_user.check_password(data["current_password"]):
        abort(400, message="Your current password is not right.")
    current_user.set_password(data["new_password"])
    end_all_sessions(current_user)
    db.session.commit()
    return {**issue_tokens(current_user), "user": current_user}
