from flask_smorest import Blueprint, abort

from app.extensions import db
from app.models import ListingPhoto
from app.permissions import managed_listing, permission_required
from app.schemas.listings import PhotoSchema
from app.schemas.uploads import PhotoUpdateSchema, PhotoUploadSchema
from app.services import storage
from app.services.listings import ensure_editable

blp = Blueprint(
    "listing-photos", __name__, url_prefix="/api/listings", description="Listing photos"
)

OWNERS = ("can_list_properties", "can_list_vehicles", "can_manage_for_landlords")
MAX_PHOTOS = 12


def _managed_photo(listing_id: int, photo_id: int) -> ListingPhoto:
    listing = managed_listing(listing_id)
    ensure_editable(listing)
    photo = db.session.get(ListingPhoto, photo_id)
    if photo is None or photo.listing_id != listing.id:
        abort(404, message="Photo not found.")
    return photo


def _make_cover(photo: ListingPhoto) -> None:
    for other in photo.listing.photos:
        other.is_cover = False
    db.session.flush()
    photo.is_cover = True


@blp.route("/<int:listing_id>/photos", methods=["POST"])
@permission_required(*OWNERS)
@blp.arguments(PhotoUploadSchema, location="files")
@blp.response(201, PhotoSchema)
def add_photo(files, listing_id):
    """Upload a JPEG, PNG or WebP photo (5 MB max). The first photo becomes the cover."""
    listing = managed_listing(listing_id)
    ensure_editable(listing)
    if len(listing.photos) >= MAX_PHOTOS:
        abort(409, message=f"A listing can have up to {MAX_PHOTOS} photos.")
    uploaded = storage.upload(files["photo"], f"listings/{listing.id}", allowed=storage.IMAGE_TYPES)
    photo = ListingPhoto(
        **uploaded,
        is_cover=not listing.photos,
        sort_order=max((p.sort_order for p in listing.photos), default=-1) + 1,
    )
    listing.photos.append(photo)
    db.session.commit()
    return photo


@blp.route("/<int:listing_id>/photos/<int:photo_id>", methods=["PATCH"])
@permission_required(*OWNERS)
@blp.arguments(PhotoUpdateSchema)
@blp.response(200, PhotoSchema)
def update_photo(data, listing_id, photo_id):
    """Make a photo the cover or change its position."""
    photo = _managed_photo(listing_id, photo_id)
    if data.get("is_cover"):
        _make_cover(photo)
    if "sort_order" in data:
        photo.sort_order = data["sort_order"]
    db.session.commit()
    return photo


@blp.route("/<int:listing_id>/photos/<int:photo_id>", methods=["DELETE"])
@permission_required(*OWNERS)
@blp.response(204)
def delete_photo(listing_id, photo_id):
    """Delete a photo here and on Cloudinary. The next photo becomes the cover if needed."""
    photo = _managed_photo(listing_id, photo_id)
    listing = photo.listing
    storage.delete(photo.public_id)
    was_cover = photo.is_cover
    listing.photos.remove(photo)
    db.session.flush()
    if was_cover and listing.photos:
        listing.photos[0].is_cover = True
    db.session.commit()
