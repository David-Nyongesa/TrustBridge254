from flask_jwt_extended import current_user
from flask_smorest import Blueprint

from app.permissions import permission_required
from app.schemas.uploads import DocumentUploadSchema, PhotoUploadSchema, UploadedSchema
from app.services import storage

blp = Blueprint("uploads", __name__, url_prefix="/api/uploads", description="Document uploads")


@blp.route("/insurance", methods=["POST"])
@permission_required("can_list_vehicles")
@blp.arguments(DocumentUploadSchema, location="files")
@blp.response(201, UploadedSchema)
def upload_insurance(files):
    """Upload an insurance certificate (PDF or image, 5 MB max) before saving the vehicle."""
    return storage.upload(
        files["file"], f"insurance/{current_user.id}", allowed=storage.DOCUMENT_TYPES
    )


@blp.route("/licence", methods=["POST"])
@permission_required("can_rent")
@blp.arguments(DocumentUploadSchema, location="files")
@blp.response(201, UploadedSchema)
def upload_licence(files):
    """Upload a driving licence (PDF or image, 5 MB max) for a self-drive hire.

    The file is stored privately and is never shown to the vehicle owner.
    """
    return storage.upload(
        files["file"],
        f"licences/{current_user.id}",
        allowed=storage.DOCUMENT_TYPES,
        private=True,
    )


@blp.route("/handover-photo", methods=["POST"])
@permission_required("can_list_properties", "can_list_vehicles", "can_manage_for_landlords")
@blp.arguments(PhotoUploadSchema, location="files")
@blp.response(201, UploadedSchema)
def upload_handover_photo(files):
    """Upload a photo (JPEG, PNG or WebP, 5 MB max) for a move-in, move-out, pick-up or return
    record. Use the returned `url` in the handover's `photo_urls`."""
    return storage.upload(
        files["photo"], f"handovers/{current_user.id}", allowed=storage.IMAGE_TYPES
    )
