"""Security, validation, and temporary workspace helpers for PDFHub."""

from __future__ import annotations

import os
import re
import shutil
import tempfile
import time
import uuid
from pathlib import Path

from fastapi import HTTPException, UploadFile
from PIL import Image, UnidentifiedImageError

MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024  # 50 MB per file
MAX_TOTAL_UPLOAD_BYTES = 100 * 1024 * 1024  # 100 MB per request
MAX_PDF_PAGES = 200
MAX_PDF_FILES = 25
MAX_IMAGE_FILES = 50
TEMP_PREFIX = "pdfhub_"
ORPHAN_MAX_AGE_SECONDS = 900  # 15 minutes

ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png"}


def create_temp_workspace() -> Path:
    """Create an isolated temporary directory for a single request."""
    cleanup_stale_workspaces()
    return Path(tempfile.mkdtemp(prefix=TEMP_PREFIX))


def cleanup_workspace(workspace: Path | None) -> None:
    """Safely remove a temporary workspace directory."""
    if workspace and workspace.exists():
        shutil.rmtree(workspace, ignore_errors=True)


def cleanup_stale_workspaces() -> None:
    """Remove leftover temporary directories older than the retention window."""
    tmp_root = Path(tempfile.gettempdir())
    now = time.time()
    try:
        for entry in tmp_root.iterdir():
            if entry.is_dir() and entry.name.startswith(TEMP_PREFIX):
                try:
                    age = now - entry.stat().st_mtime
                    if age > ORPHAN_MAX_AGE_SECONDS:
                        shutil.rmtree(entry, ignore_errors=True)
                except OSError:
                    continue
    except OSError:
        pass


def sanitize_filename(filename: str | None, fallback: str = "document") -> str:
    """Strip directory parts and unsafe characters from an uploaded filename."""
    base = Path(filename or fallback).name
    stem = re.sub(r"[^A-Za-z0-9._-]", "_", base).strip("._")
    return stem[:80] or fallback


async def read_upload_bounded(
    upload: UploadFile,
    max_bytes: int = MAX_FILE_SIZE_BYTES,
) -> bytes:
    """Read an uploaded file incrementally while enforcing a strict byte limit."""
    chunks: list[bytes] = []
    total = 0
    chunk_size = 1024 * 1024  # 1 MB
    while True:
        chunk = await upload.read(chunk_size)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise HTTPException(
                status_code=413,
                detail=f"File exceeds the maximum allowed size of {max_bytes // (1024 * 1024)} MB.",
            )
        chunks.append(chunk)
    data = b"".join(chunks)
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    return data


async def save_validated_pdf(
    upload: UploadFile,
    workspace: Path,
    max_bytes: int = MAX_FILE_SIZE_BYTES,
) -> tuple[Path, int]:
    """Validate extension and PDF header magic bytes, then save to a unique temp path."""
    filename = upload.filename or "file.pdf"
    if Path(filename).suffix.lower() != ".pdf":
        raise HTTPException(
            status_code=400,
            detail="Invalid file extension. Please upload a valid .pdf file.",
        )

    data = await read_upload_bounded(upload, max_bytes=max_bytes)

    # Standard PDFs contain '%PDF-' within the first 1024 bytes.
    if b"%PDF-" not in data[:1024]:
        raise HTTPException(
            status_code=400,
            detail="Invalid PDF format. The uploaded file does not appear to be a real PDF.",
        )

    dest = workspace / f"{uuid.uuid4().hex}.pdf"
    dest.write_bytes(data)
    return dest, len(data)


async def save_validated_image(
    upload: UploadFile,
    workspace: Path,
    max_bytes: int = MAX_FILE_SIZE_BYTES,
) -> tuple[Path, int]:
    """Validate extension and actual image contents using Pillow, then save safely."""
    filename = upload.filename or "image.jpg"
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Invalid image format. Only JPG, JPEG, and PNG files are supported.",
        )

    data = await read_upload_bounded(upload, max_bytes=max_bytes)
    dest = workspace / f"{uuid.uuid4().hex}{ext}"
    dest.write_bytes(data)

    try:
        with Image.open(dest) as img:
            img.verify()
            if img.format not in {"JPEG", "PNG"}:
                raise HTTPException(
                    status_code=400,
                    detail="Unsupported image encoding. Please upload a valid JPG or PNG image.",
                )
    except HTTPException:
        dest.unlink(missing_ok=True)
        raise
    except (UnidentifiedImageError, OSError):
        dest.unlink(missing_ok=True)
        raise HTTPException(
            status_code=400,
            detail="Corrupted or unreadable image file.",
        )

    return dest, len(data)


def parse_page_selection(
    selection: str,
    total_pages: int,
    allow_duplicates: bool = False,
) -> list[int]:
    """Parse a 1-based page selection like '1-3, 5, 7-9' into validated page numbers."""
    raw = (selection or "").strip()
    if not raw:
        raise HTTPException(status_code=400, detail="Please specify at least one page or range.")

    if raw.lower() == "all":
        return list(range(1, total_pages + 1))

    pages: list[int] = []
    seen: set[int] = set()
    parts = [p.strip() for p in raw.split(",") if p.strip()]
    if not parts:
        raise HTTPException(status_code=400, detail="Invalid page range format.")

    for part in parts:
        if "-" in part:
            bounds = part.split("-")
            if len(bounds) != 2 or not bounds[0].strip().isdigit() or not bounds[1].strip().isdigit():
                raise HTTPException(
                    status_code=400,
                    detail=f"Invalid page range '{part}'. Use formats like 1-3 or 2,5.",
                )
            start, end = int(bounds[0].strip()), int(bounds[1].strip())
            if start < 1 or end > total_pages or start > end:
                raise HTTPException(
                    status_code=400,
                    detail=f"Page range '{part}' is out of bounds (document has {total_pages} pages).",
                )
            for page_num in range(start, end + 1):
                if allow_duplicates or page_num not in seen:
                    pages.append(page_num)
                    seen.add(page_num)
        else:
            if not part.isdigit():
                raise HTTPException(
                    status_code=400,
                    detail=f"Invalid page number '{part}'.",
                )
            page_num = int(part)
            if page_num < 1 or page_num > total_pages:
                raise HTTPException(
                    status_code=400,
                    detail=f"Page {page_num} is out of bounds (document has {total_pages} pages).",
                )
            if allow_duplicates or page_num not in seen:
                pages.append(page_num)
                seen.add(page_num)

    if not pages:
        raise HTTPException(status_code=400, detail="No valid pages selected.")
    return pages


def parse_range_groups(selection: str, total_pages: int) -> list[tuple[str, list[int]]]:
    """Parse comma-separated ranges into labeled groups for multi-PDF splitting."""
    raw = (selection or "").strip()
    if not raw:
        raise HTTPException(status_code=400, detail="Please enter page ranges to split.")

    groups: list[tuple[str, list[int]]] = []
    for part in [p.strip() for p in raw.split(",") if p.strip()]:
        pages = parse_page_selection(part, total_pages)
        safe_label = re.sub(r"[^0-9-]", "", part) or str(pages[0])
        groups.append((safe_label, pages))

    if not groups:
        raise HTTPException(status_code=400, detail="No valid page ranges provided.")
    return groups
