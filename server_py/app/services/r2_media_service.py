"""
Pure-PIL Product Image Validation + Cloudflare R2 Uploader (Zero AI).

Validates image format, resolution (>= 1000x1000 px), aspect ratio, file size,
and pure-white border pixels (using is_background_white from image_processing_service),
then uploads to Cloudflare R2 via AWS SigV4 + httpx (no boto3 required).
"""

import hashlib
import hmac
import io
import logging
import uuid
from datetime import datetime, timezone
from typing import Dict, Any

import httpx
from PIL import Image, UnidentifiedImageError

from app.core.config import settings
from app.services.image_processing_service import is_background_white

logger = logging.getLogger("R2MediaService")

MAX_FILE_BYTES = 10 * 1024 * 1024  # 10 MB Amazon limit
MIN_SIDE_PX = 1000
MAX_SIDE_PX = 10000


class MediaValidationError(Exception):
    def __init__(self, safe_message: str, status_code: int = 400):
        super().__init__(safe_message)
        self.safe_message = safe_message
        self.status_code = status_code


def validate_image_bytes(image_bytes: bytes, is_main_image: bool = True) -> Dict[str, Any]:
    """Run deterministic Amazon photo compliance checks with PIL (zero AI)."""
    if not image_bytes:
        raise MediaValidationError("Please choose a photo to upload.")
    if len(image_bytes) > MAX_FILE_BYTES:
        raise MediaValidationError("Photo file size must be under 10 MB.")

    try:
        img = Image.open(io.BytesIO(image_bytes))
        img.verify()
        img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    except (UnidentifiedImageError, Exception):
        raise MediaValidationError("Please upload a valid JPG, PNG, or WebP photo.")

    width, height = img.size
    longest = max(width, height)
    shortest = min(width, height)

    if longest < MIN_SIDE_PX:
        raise MediaValidationError(
            f"Photo is too small ({width}x{height} px). Amazon requires at least 1000 px on the longest side for zoom."
        )
    if longest > MAX_SIDE_PX:
        raise MediaValidationError(
            f"Photo is too large ({width}x{height} px). Maximum allowed size is 10000 px."
        )
    if shortest == 0 or (longest / shortest) > 5.0:
        raise MediaValidationError("Photo shape is too stretched. Please use a clearer square or standard product photo.")

    white_bg_ok = is_background_white(img, tolerance=225, edge_ratio=0.85)
    if is_main_image and not white_bg_ok:
        raise MediaValidationError(
            "Main photo edges do not look pure white. Amazon expects a clean pure-white background for the main product photo."
        )

    out_buf = io.BytesIO()
    img.save(out_buf, format="JPEG", quality=92, optimize=True)
    return {
        "jpeg_bytes": out_buf.getvalue(),
        "width": width,
        "height": height,
        "white_background_ok": white_bg_ok,
        "zoom_ready": longest >= MIN_SIDE_PX,
    }


def _sign_r2_put_headers(
    *,
    account_id: str,
    access_key: str,
    secret_key: str,
    bucket: str,
    object_key: str,
    payload: bytes,
    content_type: str = "image/jpeg",
) -> Dict[str, str]:
    host = f"{account_id}.r2.cloudflarestorage.com"
    now = datetime.now(timezone.utc)
    amz_date = now.strftime("%Y%m%dT%H%M%SZ")
    date_stamp = now.strftime("%Y%m%d")
    region = "auto"
    service = "s3"

    payload_hash = hashlib.sha256(payload).hexdigest()
    canonical_uri = f"/{bucket}/{object_key}"
    canonical_headers = (
        f"content-type:{content_type}\n"
        f"host:{host}\n"
        f"x-amz-content-sha256:{payload_hash}\n"
        f"x-amz-date:{amz_date}\n"
    )
    signed_headers = "content-type;host;x-amz-content-sha256;x-amz-date"
    canonical_request = "\n".join([
        "PUT",
        canonical_uri,
        "",
        canonical_headers,
        signed_headers,
        payload_hash,
    ])

    credential_scope = f"{date_stamp}/{region}/{service}/aws4_request"
    string_to_sign = "\n".join([
        "AWS4-HMAC-SHA256",
        amz_date,
        credential_scope,
        hashlib.sha256(canonical_request.encode("utf-8")).hexdigest(),
    ])

    def _hmac(key: bytes, msg: str) -> bytes:
        return hmac.new(key, msg.encode("utf-8"), hashlib.sha256).digest()

    k_date = _hmac(("AWS4" + secret_key).encode("utf-8"), date_stamp)
    k_region = _hmac(k_date, region)
    k_service = _hmac(k_region, service)
    k_signing = _hmac(k_service, "aws4_request")
    signature = hmac.new(k_signing, string_to_sign.encode("utf-8"), hashlib.sha256).hexdigest()

    authorization = (
        f"AWS4-HMAC-SHA256 Credential={access_key}/{credential_scope}, "
        f"SignedHeaders={signed_headers}, Signature={signature}"
    )
    return {
        "Content-Type": content_type,
        "x-amz-content-sha256": payload_hash,
        "x-amz-date": amz_date,
        "Authorization": authorization,
    }


async def validate_and_upload_to_r2(
    *,
    user_id: int,
    selling_partner_id: str,
    image_bytes: bytes,
    is_main_image: bool = True,
) -> Dict[str, Any]:
    """Validate product photo and upload to Cloudflare R2 if configured."""
    check = validate_image_bytes(image_bytes, is_main_image=is_main_image)

    account_id = settings.R2_ACCOUNT_ID.strip()
    access_key = settings.R2_ACCESS_KEY_ID.strip()
    secret_key = settings.R2_SECRET_ACCESS_KEY.strip()
    bucket = settings.R2_BUCKET_NAME.strip()
    public_base = settings.R2_PUBLIC_BASE_URL.strip().rstrip("/")

    if not all([account_id, access_key, secret_key, bucket, public_base]):
        logger.error("R2 media upload skipped: missing R2 configuration in environment variables.")
        raise MediaValidationError(
            "Photo upload is temporarily unavailable right now. Please try again shortly.",
            status_code=503,
        )

    safe_sp = "".join(ch for ch in selling_partner_id if ch.isalnum())[:24] or "store"
    object_key = f"sp-listings/u{int(user_id)}/{safe_sp}/{uuid.uuid4().hex}.jpg"
    upload_url = f"https://{account_id}.r2.cloudflarestorage.com/{bucket}/{object_key}"
    headers = _sign_r2_put_headers(
        account_id=account_id,
        access_key=access_key,
        secret_key=secret_key,
        bucket=bucket,
        object_key=object_key,
        payload=check["jpeg_bytes"],
    )

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.put(upload_url, content=check["jpeg_bytes"], headers=headers)
        if resp.status_code not in (200, 201):
            logger.error(f"R2 upload failed: {resp.status_code} {resp.text}")
            raise MediaValidationError("Could not upload your photo right now. Please try again.", 502)
    except MediaValidationError:
        raise
    except Exception as exc:
        logger.error(f"R2 upload network error: {exc}")
        raise MediaValidationError("Could not upload your photo right now. Please try again.", 502)

    return {
        "url": f"{public_base}/{object_key}",
        "width": check["width"],
        "height": check["height"],
        "white_background_ok": check["white_background_ok"],
        "zoom_ready": check["zoom_ready"],
    }
