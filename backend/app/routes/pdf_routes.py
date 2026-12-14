"""FastAPI routes for all PDFHub document processing tools."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse

from app.services import pdf_service
from app.utils.file_security import (
    MAX_IMAGE_FILES,
    MAX_PDF_FILES,
    MAX_TOTAL_UPLOAD_BYTES,
    cleanup_workspace,
    create_temp_workspace,
    sanitize_filename,
    save_validated_image,
    save_validated_pdf,
)

router = APIRouter(prefix="/api", tags=["pdf-tools"])


@router.get("/health")
async def health_check() -> dict[str, str]:
    """Simple health probe for frontend/backend connectivity verification."""
    return {"status": "ok", "service": "PDFHub API"}


@router.post("/inspect")
async def inspect_pdf_endpoint(
    file: UploadFile = File(...),
    include_thumbnails: bool = Form(True),
    max_thumbnails: int = Form(40),
) -> dict:
    """Validate a PDF and return its page count and optional page thumbnails."""
    workspace = create_temp_workspace()
    try:
        pdf_path, file_size = await save_validated_pdf(file, workspace)
        info = pdf_service.inspect_pdf(
            pdf_path,
            include_thumbnails=include_thumbnails,
            max_thumbnails=min(max(max_thumbnails, 1), 60),
        )
        info["file_size"] = file_size
        info["filename"] = sanitize_filename(file.filename, "document.pdf")
        return info
    finally:
        cleanup_workspace(workspace)


@router.post("/merge")
async def merge_pdfs_endpoint(
    background_tasks: BackgroundTasks,
    files: list[UploadFile] = File(...),
    page_size: Literal["match_first", "a4", "letter", "original"] = Form("match_first"),
) -> FileResponse:
    """Merge multiple uploaded PDFs in the submitted order."""
    if len(files) < 2:
        raise HTTPException(
            status_code=400,
            detail="Please upload at least 2 PDF files to merge.",
        )
    if len(files) > MAX_PDF_FILES:
        raise HTTPException(
            status_code=400,
            detail=f"You can merge up to {MAX_PDF_FILES} PDF files at once.",
        )

    workspace = create_temp_workspace()
    try:
        saved_paths: list[Path] = []
        total_bytes = 0
        for upload in files:
            path, size = await save_validated_pdf(upload, workspace)
            total_bytes += size
            if total_bytes > MAX_TOTAL_UPLOAD_BYTES:
                raise HTTPException(
                    status_code=413,
                    detail="Combined upload size exceeds the 100 MB request limit.",
                )
            saved_paths.append(path)

        output_path = workspace / "merged.pdf"
        total_pages = pdf_service.merge_pdfs(saved_paths, output_path, page_size=page_size)
        background_tasks.add_task(cleanup_workspace, workspace)
        return FileResponse(
            path=str(output_path),
            media_type="application/pdf",
            filename="pdfhub-merged.pdf",
            headers={"X-Total-Pages": str(total_pages)},
        )
    except Exception:
        cleanup_workspace(workspace)
        raise


@router.post("/split")
async def split_pdf_endpoint(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    ranges: str = Form(...),
    mode: Literal["single", "separate"] = Form("single"),
) -> FileResponse:
    """Extract custom page ranges into a single PDF or separate PDFs in a ZIP."""
    workspace = create_temp_workspace()
    try:
        pdf_path, _ = await save_validated_pdf(file, workspace)
        out_path, media_type, download_name = pdf_service.split_pdf(
            pdf_path=pdf_path,
            ranges_str=ranges,
            mode=mode,
            output_dir=workspace,
        )
        background_tasks.add_task(cleanup_workspace, workspace)
        return FileResponse(
            path=str(out_path),
            media_type=media_type,
            filename=download_name,
        )
    except Exception:
        cleanup_workspace(workspace)
        raise


@router.post("/compress")
async def compress_pdf_endpoint(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    level: Literal["low", "medium", "high"] = Form("medium"),
) -> FileResponse:
    """Compress a PDF at low, medium, or high intensity and report honest byte sizes."""
    workspace = create_temp_workspace()
    try:
        pdf_path, _ = await save_validated_pdf(file, workspace)
        output_path = workspace / "compressed.pdf"
        original_size, compressed_size, reduced = pdf_service.compress_pdf(
            pdf_path=pdf_path,
            level=level,
            output_path=output_path,
        )
        base = sanitize_filename(Path(file.filename or "document").stem, "document")
        background_tasks.add_task(cleanup_workspace, workspace)
        return FileResponse(
            path=str(output_path),
            media_type="application/pdf",
            filename=f"{base}-compressed.pdf",
            headers={
                "X-Original-Size": str(original_size),
                "X-Compressed-Size": str(compressed_size),
                "X-Size-Reduced": "true" if reduced else "false",
            },
        )
    except Exception:
        cleanup_workspace(workspace)
        raise


@router.post("/pdf-to-jpg")
async def pdf_to_jpg_endpoint(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    pages: str = Form("all"),
    dpi: int = Form(150),
    as_zip: bool = Form(False),
) -> FileResponse:
    """Convert selected PDF pages to JPG images (single JPG or ZIP archive)."""
    if dpi not in (100, 150, 200, 300):
        dpi = 150

    workspace = create_temp_workspace()
    try:
        pdf_path, _ = await save_validated_pdf(file, workspace)
        out_path, media_type, download_name = pdf_service.pdf_to_jpg(
            pdf_path=pdf_path,
            pages_str=pages,
            output_dir=workspace,
            dpi=dpi,
            force_zip=as_zip,
        )
        background_tasks.add_task(cleanup_workspace, workspace)
        return FileResponse(
            path=str(out_path),
            media_type=media_type,
            filename=download_name,
        )
    except Exception:
        cleanup_workspace(workspace)
        raise


@router.post("/jpg-to-pdf")
async def jpg_to_pdf_endpoint(
    background_tasks: BackgroundTasks,
    files: list[UploadFile] = File(...),
) -> FileResponse:
    """Combine uploaded JPG/PNG images in order into one PDF."""
    if not files:
        raise HTTPException(status_code=400, detail="Please upload at least one JPG or PNG image.")
    if len(files) > MAX_IMAGE_FILES:
        raise HTTPException(
            status_code=400,
            detail=f"You can convert up to {MAX_IMAGE_FILES} images at once.",
        )

    workspace = create_temp_workspace()
    try:
        image_paths: list[Path] = []
        total_bytes = 0
        for upload in files:
            path, size = await save_validated_image(upload, workspace)
            total_bytes += size
            if total_bytes > MAX_TOTAL_UPLOAD_BYTES:
                raise HTTPException(
                    status_code=413,
                    detail="Combined image size exceeds the 100 MB request limit.",
                )
            image_paths.append(path)

        output_path = workspace / "images-to-pdf.pdf"
        page_count = pdf_service.jpg_to_pdf(image_paths, output_path)
        background_tasks.add_task(cleanup_workspace, workspace)
        return FileResponse(
            path=str(output_path),
            media_type="application/pdf",
            filename="pdfhub-images.pdf",
            headers={"X-Total-Pages": str(page_count)},
        )
    except Exception:
        cleanup_workspace(workspace)
        raise


@router.post("/rotate")
async def rotate_pdf_endpoint(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    angle: int = Form(...),
    pages: str = Form("all"),
) -> FileResponse:
    """Rotate selected pages (or all pages) by 90, 180, or 270 degrees."""
    workspace = create_temp_workspace()
    try:
        pdf_path, _ = await save_validated_pdf(file, workspace)
        output_path = workspace / "rotated.pdf"
        rotated_count = pdf_service.rotate_pdf(
            pdf_path=pdf_path,
            angle=angle,
            pages_str=pages,
            output_path=output_path,
        )
        base = sanitize_filename(Path(file.filename or "document").stem, "document")
        background_tasks.add_task(cleanup_workspace, workspace)
        return FileResponse(
            path=str(output_path),
            media_type="application/pdf",
            filename=f"{base}-rotated.pdf",
            headers={"X-Rotated-Pages": str(rotated_count)},
        )
    except Exception:
        cleanup_workspace(workspace)
        raise


@router.post("/organize")
async def organize_pdf_endpoint(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    page_order: str = Form(...),
) -> FileResponse:
    """Reorder and/or remove pages according to a JSON array of 1-based page numbers."""
    try:
        parsed = json.loads(page_order)
        if not isinstance(parsed, list) or not all(isinstance(x, int) for x in parsed):
            raise ValueError
    except (json.JSONDecodeError, ValueError):
        raise HTTPException(
            status_code=400,
            detail="page_order must be a JSON array of 1-based integer page numbers.",
        )

    workspace = create_temp_workspace()
    try:
        pdf_path, _ = await save_validated_pdf(file, workspace)
        output_path = workspace / "organized.pdf"
        final_pages = pdf_service.organize_pdf(
            pdf_path=pdf_path,
            page_order=parsed,
            output_path=output_path,
        )
        base = sanitize_filename(Path(file.filename or "document").stem, "document")
        background_tasks.add_task(cleanup_workspace, workspace)
        return FileResponse(
            path=str(output_path),
            media_type="application/pdf",
            filename=f"{base}-organized.pdf",
            headers={"X-Total-Pages": str(final_pages)},
        )
    except Exception:
        cleanup_workspace(workspace)
        raise


@router.post("/protect")
async def protect_pdf_endpoint(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    password: str = Form(...),
) -> FileResponse:
    """Encrypt a PDF using AES-256 encryption with the provided password."""
    workspace = create_temp_workspace()
    try:
        pdf_path, _ = await save_validated_pdf(file, workspace)
        output_path = workspace / "protected.pdf"
        pdf_service.protect_pdf(
            pdf_path=pdf_path,
            password=password,
            output_path=output_path,
        )
        base = sanitize_filename(Path(file.filename or "document").stem, "document")
        background_tasks.add_task(cleanup_workspace, workspace)
        return FileResponse(
            path=str(output_path),
            media_type="application/pdf",
            filename=f"{base}-protected.pdf",
        )
    except Exception:
        cleanup_workspace(workspace)
        raise
