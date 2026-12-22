"""On-demand cached WebP thumbnail generation for raster image attachments."""

from io import BytesIO
import os
from pathlib import Path
from uuid import uuid4

from PIL import Image, ImageOps, UnidentifiedImageError

THUMBNAIL_MIMES = {
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/bmp',
    'image/tiff',
}
THUMBNAIL_EXTS = {'.jpg', '.jpeg', '.png', '.webp', '.bmp', '.tiff'}
WIDTH_BUCKETS = (320, 640, 960, 1200)
MAX_SOURCE_PIXELS = 40_000_000  # guard against decompression bombs


def snap_width(requested: int) -> int:
    for bucket in WIDTH_BUCKETS:
        if requested <= bucket:
            return bucket
    return WIDTH_BUCKETS[-1]


def supports_thumbnail(mime_type: str | None, filename: str | None) -> bool:
    mime = (mime_type or '').split(';', 1)[0].strip().lower()
    if mime in THUMBNAIL_MIMES:
        return True
    if not mime or mime == 'application/octet-stream':
        return Path(filename or '').suffix.lower() in THUMBNAIL_EXTS
    return False


def thumbnail_dir(media_root: Path) -> Path:
    return media_root / '.thumbnails'


def thumbnail_path(media_root: Path, pk: str, width: int) -> Path:
    return thumbnail_dir(media_root) / f'{pk}_{snap_width(width)}.webp'


def ensure_thumbnail(media_root: Path, pk: str, raw_bytes: bytes, width: int) -> Path | None:
    bucket = snap_width(width)
    target = thumbnail_path(media_root, pk, bucket)
    if target.is_file():
        return target

    previous_max = Image.MAX_IMAGE_PIXELS
    Image.MAX_IMAGE_PIXELS = MAX_SOURCE_PIXELS
    try:
        with Image.open(BytesIO(raw_bytes)) as img:
            # Skip multi-frame animated images (e.g., animated WebP)
            if getattr(img, 'is_animated', False):
                return None
            img = ImageOps.exif_transpose(img)
            if img.mode not in ('RGB', 'RGBA'):
                img = img.convert('RGBA' if 'A' in img.getbands() else 'RGB')
            img.thumbnail((bucket, bucket), Image.Resampling.LANCZOS)

            target.parent.mkdir(parents=True, exist_ok=True)
            tmp_path = target.parent / f'.{pk}_{bucket}_{uuid4().hex}.tmp'
            try:
                img.save(tmp_path, format='WEBP', quality=80, method=4)
                os.replace(tmp_path, target)
            except Exception:
                tmp_path.unlink(missing_ok=True)
                raise
            return target
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, ValueError):
        return None
    finally:
        Image.MAX_IMAGE_PIXELS = previous_max


def cleanup_thumbnails(media_root: Path, pk: str) -> None:
    root = thumbnail_dir(media_root)
    if not root.is_dir():
        return
    for candidate in root.glob(f'{pk}_*.webp'):
        candidate.unlink(missing_ok=True)
