"""Core PDF processing operations built on PyMuPDF, pypdf, and Pillow."""

from __future__ import annotations

import base64
import io
import shutil
import zipfile
from pathlib import Path

import fitz  # PyMuPDF
from fastapi import HTTPException
from PIL import Image, ImageOps
from pypdf import PdfReader, PdfWriter
from pypdf.errors import PdfReadError

from app.utils.file_security import (
    MAX_PDF_PAGES,
    parse_page_selection,
    parse_range_groups,
)


def _open_fitz_pdf(pdf_path: Path) -> fitz.Document:
    """Open and validate a PDF with PyMuPDF, rejecting encrypted or corrupted files."""
    try:
        doc = fitz.open(str(pdf_path))
    except Exception as exc:
        raise HTTPException(
            status_code=400,
            detail="Unable to read PDF. The file may be corrupted or invalid.",
        ) from exc

    if doc.needs_pass:
        doc.close()
        raise HTTPException(
            status_code=400,
            detail="This PDF is password-protected. Please unlock it before processing.",
        )

    if doc.page_count < 1:
        doc.close()
        raise HTTPException(status_code=400, detail="The PDF contains no pages.")

    if doc.page_count > MAX_PDF_PAGES:
        count = doc.page_count
        doc.close()
        raise HTTPException(
            status_code=400,
            detail=f"PDF has {count} pages, exceeding the limit of {MAX_PDF_PAGES} pages.",
        )
    return doc


def _open_pypdf_reader(pdf_path: Path) -> PdfReader:
    """Open and validate a PDF with pypdf, rejecting encrypted or corrupted files."""
    try:
        reader = PdfReader(str(pdf_path))
    except (PdfReadError, Exception) as exc:
        raise HTTPException(
            status_code=400,
            detail="Unable to parse PDF structure. The file may be corrupted.",
        ) from exc

    if reader.is_encrypted:
        raise HTTPException(
            status_code=400,
            detail="This PDF is already password-protected. Please unlock it first.",
        )

    total = len(reader.pages)
    if total < 1:
        raise HTTPException(status_code=400, detail="The PDF contains no pages.")
    if total > MAX_PDF_PAGES:
        raise HTTPException(
            status_code=400,
            detail=f"PDF has {total} pages, exceeding the limit of {MAX_PDF_PAGES} pages.",
        )
    return reader


def inspect_pdf(
    pdf_path: Path,
    include_thumbnails: bool = True,
    max_thumbnails: int = 40,
) -> dict:
    """Return page count and optional JPEG base64 thumbnails for PDF previews."""
    doc = _open_fitz_pdf(pdf_path)
    try:
        page_count = doc.page_count
        thumbnails: list[dict] = []
        if include_thumbnails:
            limit = min(page_count, max_thumbnails)
            for idx in range(limit):
                page = doc.load_page(idx)
                rect = page.rect
                scale = min(220.0 / max(rect.width, 1.0), 1.5)
                pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale), alpha=False)
                img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
                buf = io.BytesIO()
                img.save(buf, format="JPEG", quality=72, optimize=True)
                encoded = base64.b64encode(buf.getvalue()).decode("ascii")
                thumbnails.append(
                    {
                        "page": idx + 1,
                        "width": round(rect.width),
                        "height": round(rect.height),
                        "thumbnail": f"data:image/jpeg;base64,{encoded}",
                    }
                )
        return {
            "page_count": page_count,
            "thumbnails_generated": len(thumbnails),
            "thumbnails": thumbnails,
        }
    finally:
        doc.close()


def merge_pdfs(
    pdf_paths: list[Path],
    output_path: Path,
    page_size: str = "match_first",
) -> int:
    """Merge multiple validated PDFs in order, optionally normalizing all page sizes."""
    if page_size == "original":
        writer = PdfWriter()
        total_pages = 0
        for path in pdf_paths:
            reader = _open_pypdf_reader(path)
            total_pages += len(reader.pages)
            if total_pages > MAX_PDF_PAGES:
                raise HTTPException(
                    status_code=400,
                    detail=f"Combined page count exceeds the limit of {MAX_PDF_PAGES} pages.",
                )
            writer.append(reader)

        with output_path.open("wb") as handle:
            writer.write(handle)
        return total_pages

    preset_dims = {
        "a4": (595.0, 842.0),
        "letter": (612.0, 792.0),
    }

    out_doc = fitz.open()
    opened_docs: list[fitz.Document] = []
    total_pages = 0
    target_w: float | None = None
    target_h: float | None = None

    try:
        for path in pdf_paths:
            src_doc = _open_fitz_pdf(path)
            opened_docs.append(src_doc)
            total_pages += src_doc.page_count
            if total_pages > MAX_PDF_PAGES:
                raise HTTPException(
                    status_code=400,
                    detail=f"Combined page count exceeds the limit of {MAX_PDF_PAGES} pages.",
                )

            if target_w is None or target_h is None:
                if page_size in preset_dims:
                    target_w, target_h = preset_dims[page_size]
                else:
                    first_rect = src_doc.load_page(0).rect
                    target_w, target_h = float(first_rect.width), float(first_rect.height)

            for page_idx in range(src_doc.page_count):
                src_page = src_doc.load_page(page_idx)
                src_rect = src_page.rect

                if (
                    abs(src_rect.width - target_w) < 1.0
                    and abs(src_rect.height - target_h) < 1.0
                ):
                    out_doc.insert_pdf(src_doc, from_page=page_idx, to_page=page_idx)
                    continue

                dest_page = out_doc.new_page(width=target_w, height=target_h)
                if src_page.get_contents():
                    scale = min(
                        target_w / max(src_rect.width, 1.0),
                        target_h / max(src_rect.height, 1.0),
                    )
                    new_w = src_rect.width * scale
                    new_h = src_rect.height * scale
                    x0 = (target_w - new_w) / 2.0
                    y0 = (target_h - new_h) / 2.0
                    fit_rect = fitz.Rect(x0, y0, x0 + new_w, y0 + new_h)
                    dest_page.show_pdf_page(fit_rect, src_doc, page_idx, keep_proportion=True)

        out_doc.save(str(output_path), deflate=True)
        return total_pages
    finally:
        out_doc.close()
        for doc in opened_docs:
            doc.close()


def split_pdf(
    pdf_path: Path,
    ranges_str: str,
    mode: str,
    output_dir: Path,
) -> tuple[Path, str, str]:
    """Extract pages into a single PDF or split each range into separate PDFs (ZIP)."""
    reader = _open_pypdf_reader(pdf_path)
    total_pages = len(reader.pages)

    if mode == "separate":
        groups = parse_range_groups(ranges_str, total_pages)
        if len(groups) == 1:
            label, pages = groups[0]
            writer = PdfWriter()
            for page_num in pages:
                writer.add_page(reader.pages[page_num - 1])
            out_file = output_dir / f"split_pages_{label}.pdf"
            with out_file.open("wb") as handle:
                writer.write(handle)
            return out_file, "application/pdf", out_file.name

        zip_path = output_dir / "split_pdfs.zip"
        with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            for idx, (label, pages) in enumerate(groups, start=1):
                writer = PdfWriter()
                for page_num in pages:
                    writer.add_page(reader.pages[page_num - 1])
                part_path = output_dir / f"part_{idx}_pages_{label}.pdf"
                with part_path.open("wb") as handle:
                    writer.write(handle)
                zf.write(part_path, arcname=part_path.name)
        return zip_path, "application/zip", "split_pdfs.zip"

    # Default mode: "single" — extract all selected pages into one PDF
    selected_pages = parse_page_selection(ranges_str, total_pages)
    writer = PdfWriter()
    for page_num in selected_pages:
        writer.add_page(reader.pages[page_num - 1])
    out_file = output_dir / "extracted_pages.pdf"
    with out_file.open("wb") as handle:
        writer.write(handle)
    return out_file, "application/pdf", "extracted_pages.pdf"


def _recompress_doc_images(doc: fitz.Document, max_dim: int, jpeg_quality: int) -> None:
    """Downsample large embedded images inside a PDF document to reduce file size."""
    seen_xrefs: set[int] = set()
    for page_index in range(doc.page_count):
        page = doc.load_page(page_index)
        for img_info in page.get_images(full=True):
            xref = img_info[0]
            if xref in seen_xrefs:
                continue
            seen_xrefs.add(xref)

            try:
                base_img = doc.extract_image(xref)
                if not base_img or not base_img.get("image"):
                    continue
                if base_img.get("smask", 0) != 0:
                    # Skip images with separate soft masks to preserve transparency cleanly
                    continue
                raw_bytes = base_img["image"]
                with Image.open(io.BytesIO(raw_bytes)) as pil_img:
                    if pil_img.mode not in ("RGB", "L"):
                        pil_img = pil_img.convert("RGB")
                    if max(pil_img.size) > max_dim:
                        pil_img.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
                    out_buf = io.BytesIO()
                    pil_img.save(out_buf, format="JPEG", quality=jpeg_quality, optimize=True)
                    new_bytes = out_buf.getvalue()
                    if len(new_bytes) < len(raw_bytes):
                        doc.update_stream(xref, new_bytes)
                        doc.xref_set_key(xref, "Filter", "/DCTDecode")
                        doc.xref_set_key(xref, "ColorSpace", "/DeviceRGB" if pil_img.mode == "RGB" else "/DeviceGray")
                        doc.xref_set_key(xref, "Width", str(pil_img.width))
                        doc.xref_set_key(xref, "Height", str(pil_img.height))
                        doc.xref_set_key(xref, "BitsPerComponent", "8")
                        doc.xref_set_key(xref, "Length", str(len(new_bytes)))
            except Exception:
                # Skip any image stream that cannot be safely re-encoded
                continue


def compress_pdf(
    pdf_path: Path,
    level: str,
    output_path: Path,
) -> tuple[int, int, bool]:
    """Compress a PDF at low/medium/high level and return (original_size, final_size, reduced)."""
    original_size = pdf_path.stat().st_size
    doc = _open_fitz_pdf(pdf_path)

    candidate_a = output_path.with_suffix(".a.pdf")
    candidate_b = output_path.with_suffix(".b.pdf")

    try:
        if level == "medium":
            _recompress_doc_images(doc, max_dim=1400, jpeg_quality=72)
        elif level == "high":
            _recompress_doc_images(doc, max_dim=1000, jpeg_quality=48)

        doc.save(
            str(candidate_a),
            garbage=4,
            deflate=True,
            deflate_images=True,
            deflate_fonts=True,
            clean=True,
        )
    finally:
        doc.close()

    # Also test pypdf stream compression for lossless-heavy documents
    best_path = candidate_a
    best_size = candidate_a.stat().st_size

    try:
        reader = PdfReader(str(pdf_path))
        writer = PdfWriter()
        for page in reader.pages:
            writer.add_page(page)
        for page in writer.pages:
            page.compress_content_streams()
        with candidate_b.open("wb") as handle:
            writer.write(handle)
        size_b = candidate_b.stat().st_size
        if size_b < best_size:
            best_path = candidate_b
            best_size = size_b
    except Exception:
        pass

    if best_size < original_size:
        shutil.move(str(best_path), str(output_path))
        candidate_a.unlink(missing_ok=True)
        candidate_b.unlink(missing_ok=True)
        return original_size, best_size, True

    # Never return an inflated file; keep the original bytes honestly
    shutil.copyfile(str(pdf_path), str(output_path))
    candidate_a.unlink(missing_ok=True)
    candidate_b.unlink(missing_ok=True)
    return original_size, original_size, False


def pdf_to_jpg(
    pdf_path: Path,
    pages_str: str,
    output_dir: Path,
    dpi: int = 150,
    force_zip: bool = False,
) -> tuple[Path, str, str]:
    """Render selected PDF pages to JPG images (single JPG or ZIP archive)."""
    doc = _open_fitz_pdf(pdf_path)
    try:
        selected_pages = parse_page_selection(pages_str or "all", doc.page_count)
        scale = dpi / 72.0
        matrix = fitz.Matrix(scale, scale)

        image_files: list[Path] = []
        for page_num in selected_pages:
            page = doc.load_page(page_num - 1)
            pix = page.get_pixmap(matrix=matrix, alpha=False)
            img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
            img_path = output_dir / f"page_{page_num}.jpg"
            img.save(img_path, format="JPEG", quality=90, optimize=True)
            image_files.append(img_path)

        if len(image_files) == 1 and not force_zip:
            single = image_files[0]
            return single, "image/jpeg", single.name

        zip_path = output_dir / "pdf_images.zip"
        with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            for img_path in image_files:
                zf.write(img_path, arcname=img_path.name)
        return zip_path, "application/zip", "pdf_images.zip"
    finally:
        doc.close()


def jpg_to_pdf(image_paths: list[Path], output_path: Path) -> int:
    """Convert ordered JPG/PNG images into a multi-page PDF."""
    if not image_paths:
        raise HTTPException(status_code=400, detail="Please upload at least one image.")

    doc = fitz.open()
    try:
        for img_path in image_paths:
            with Image.open(img_path) as raw_img:
                img = ImageOps.exif_transpose(raw_img)
                if img.mode in ("RGBA", "LA", "P"):
                    background = Image.new("RGB", img.size, (255, 255, 255))
                    if img.mode == "P":
                        img = img.convert("RGBA")
                    background.paste(img, mask=img.split()[-1] if "A" in img.mode else None)
                    img = background
                elif img.mode != "RGB":
                    img = img.convert("RGB")

                width_pt = img.width * 72.0 / 150.0
                height_pt = img.height * 72.0 / 150.0
                # Ensure reasonable minimum/maximum PDF page dimensions
                if max(width_pt, height_pt) > 1440:
                    factor = 1440.0 / max(width_pt, height_pt)
                    width_pt *= factor
                    height_pt *= factor

                buf = io.BytesIO()
                img.save(buf, format="JPEG", quality=92, optimize=True)
                page = doc.new_page(width=width_pt, height=height_pt)
                page.insert_image(fitz.Rect(0, 0, width_pt, height_pt), stream=buf.getvalue())

        doc.save(str(output_path), deflate=True)
        return len(image_paths)
    finally:
        doc.close()


def rotate_pdf(
    pdf_path: Path,
    angle: int,
    pages_str: str,
    output_path: Path,
) -> int:
    """Rotate selected pages (or all pages) clockwise by 90, 180, or 270 degrees."""
    if angle not in (90, 180, 270):
        raise HTTPException(
            status_code=400,
            detail="Rotation angle must be 90, 180, or 270 degrees.",
        )

    reader = _open_pypdf_reader(pdf_path)
    total_pages = len(reader.pages)
    target_pages = set(parse_page_selection(pages_str or "all", total_pages))

    writer = PdfWriter()
    for idx, page in enumerate(reader.pages, start=1):
        if idx in target_pages:
            page.rotate(angle)
        writer.add_page(page)

    with output_path.open("wb") as handle:
        writer.write(handle)
    return len(target_pages)


def organize_pdf(
    pdf_path: Path,
    page_order: list[int],
    output_path: Path,
) -> int:
    """Reorder and/or delete pages according to a 1-based list of page numbers."""
    reader = _open_pypdf_reader(pdf_path)
    total_pages = len(reader.pages)

    if not page_order:
        raise HTTPException(
            status_code=400,
            detail="At least one page must remain in the organized PDF.",
        )

    for page_num in page_order:
        if page_num < 1 or page_num > total_pages:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid page number {page_num} for a {total_pages}-page PDF.",
            )

    writer = PdfWriter()
    for page_num in page_order:
        writer.add_page(reader.pages[page_num - 1])

    with output_path.open("wb") as handle:
        writer.write(handle)
    return len(page_order)


def protect_pdf(
    pdf_path: Path,
    password: str,
    output_path: Path,
) -> None:
    """Encrypt a PDF with a user password using AES-256."""
    if not password or len(password) < 1:
        raise HTTPException(status_code=400, detail="Please enter a password.")
    if len(password) > 128:
        raise HTTPException(status_code=400, detail="Password must be 128 characters or fewer.")

    reader = _open_pypdf_reader(pdf_path)
    writer = PdfWriter()
    writer.append(reader)
    writer.encrypt(user_password=password, algorithm="AES-256")

    with output_path.open("wb") as handle:
        writer.write(handle)
