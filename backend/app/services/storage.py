from urllib.parse import urlparse

import cloudinary
import cloudinary.uploader
from flask import current_app
from flask_smorest import abort

MAX_BYTES = 5 * 1024 * 1024
IMAGE_TYPES = {"jpeg", "png", "webp"}
DOCUMENT_TYPES = IMAGE_TYPES | {"pdf"}
MAX_IMAGE_SIDE = 1600


def detect_type(data: bytes) -> str | None:
    """Identify a file by its first bytes; the browser-supplied content type is not trusted."""
    if data.startswith(b"\xff\xd8\xff"):
        return "jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    if data.startswith(b"%PDF-"):
        return "pdf"
    return None


def _read(file, allowed: set[str]) -> tuple[bytes, str]:
    data = file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        abort(413, message="Each file must be 5 MB or smaller.")
    kind = detect_type(data)
    if kind not in allowed:
        names = ", ".join(sorted(t.upper() for t in allowed))
        abort(415, message=f"Upload a {names} file.")
    return data, kind


def _configure() -> None:
    url = current_app.config.get("CLOUDINARY_URL")
    if not url:
        abort(503, message="File uploads are not set up on this server.")
    parsed = urlparse(url)
    cloudinary.config(
        cloud_name=parsed.hostname,
        api_key=parsed.username,
        api_secret=parsed.password,
        secure=True,
    )


def upload(file, folder: str, *, allowed: set[str], private: bool = False) -> dict:
    """Upload a validated file and return its `url` and `public_id`."""
    data, kind = _read(file, allowed)
    _configure()
    options = {
        "folder": f"trustbridge254/{folder}",
        "type": "authenticated" if private else "upload",
    }
    if kind == "pdf":
        options["resource_type"] = "raw"
    else:
        options["resource_type"] = "image"
        options["transformation"] = [
            {"width": MAX_IMAGE_SIDE, "height": MAX_IMAGE_SIDE, "crop": "limit", "quality": "auto"}
        ]
    result = cloudinary.uploader.upload(data, **options)
    return {"url": result["secure_url"], "public_id": result["public_id"]}


def delete(public_id: str, *, resource_type: str = "image") -> None:
    _configure()
    cloudinary.uploader.destroy(public_id, resource_type=resource_type, invalidate=True)
