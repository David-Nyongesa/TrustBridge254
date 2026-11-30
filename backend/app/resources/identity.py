from flask_jwt_extended import current_user
from flask_smorest import Blueprint, abort
from sqlalchemy import select

from app.extensions import db
from app.models import IdentityCheck
from app.permissions import permission_required
from app.schemas.identity import IdentityCheckSchema, IdentityStatusSchema, IdentityUploadSchema
from app.services import storage

blp = Blueprint(
    "identity", __name__, url_prefix="/api/me/identity", description="Identity verification"
)


def _latest_check():
    return db.session.scalar(
        select(IdentityCheck)
        .where(IdentityCheck.user_id == current_user.id)
        .order_by(IdentityCheck.created_at.desc(), IdentityCheck.id.desc())
    )


@blp.route("", methods=["GET"])
@permission_required("can_submit_identity")
@blp.response(200, IdentityStatusSchema)
def identity_status():
    """The user's verification status and most recent check."""
    return {"kyc_status": current_user.kyc_status, "latest": _latest_check()}


@blp.route("", methods=["POST"])
@permission_required("can_submit_identity")
@blp.arguments(IdentityUploadSchema, location="files")
@blp.response(201, IdentityCheckSchema)
def submit_identity(files):
    """Upload the front and back of a national ID or passport and a selfie (5 MB each)."""
    if current_user.kyc_status in ("pending", "verified"):
        abort(409, message=f"Your identity check is already {current_user.kyc_status}.")
    folder = f"identity/{current_user.id}"
    urls = {
        f"{name}_url": storage.upload(
            files[name], folder, allowed=storage.IMAGE_TYPES, private=True
        )["url"]
        for name in ("id_front", "id_back", "selfie")
    }
    check = IdentityCheck(user_id=current_user.id, **urls)
    current_user.kyc_status = "pending"
    db.session.add(check)
    db.session.commit()
    return check
