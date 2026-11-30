from flask_jwt_extended import current_user, jwt_required
from flask_smorest import Blueprint

from app.schemas.users import UserSchema

blp = Blueprint("me", __name__, url_prefix="/api/me", description="The signed-in user")


@blp.route("", methods=["GET"])
@jwt_required()
@blp.response(200, UserSchema)
def get_me():
    return current_user
