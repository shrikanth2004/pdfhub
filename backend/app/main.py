"""FastAPI application entrypoint for PDFHub."""

from __future__ import annotations

import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.routes.pdf_routes import router as pdf_router
from app.utils.file_security import cleanup_stale_workspaces

# Avoid logging sensitive request bodies or passwords
logging.getLogger("uvicorn.access").setLevel(logging.WARNING)

FRONTEND_DIR = Path(__file__).resolve().parents[2] / "frontend"


@asynccontextmanager
async def lifespan(_: FastAPI):
    cleanup_stale_workspaces()
    yield
    cleanup_stale_workspaces()


app = FastAPI(
    title="PDFHub API",
    description="Fast, secure, temporary PDF processing backend and static frontend server for PDFHub.",
    version="1.0.0",
    lifespan=lifespan,
)

allowed_origins = [
    origin.strip()
    for origin in os.getenv(
        "PDFHUB_ALLOWED_ORIGINS",
        "http://localhost:8000,http://127.0.0.1:8000",
    ).split(",")
    if origin.strip()
]
vercel_url = os.getenv("VERCEL_URL")
if vercel_url:
    allowed_origins.append(f"https://{vercel_url}")

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
    expose_headers=[
        "Content-Disposition",
        "X-Original-Size",
        "X-Compressed-Size",
        "X-Size-Reduced",
        "X-Total-Pages",
        "X-Rotated-Pages",
    ],
)

app.include_router(pdf_router)

if (FRONTEND_DIR / "css").is_dir():
    app.mount("/css", StaticFiles(directory=str(FRONTEND_DIR / "css")), name="css")
if (FRONTEND_DIR / "js").is_dir():
    app.mount("/js", StaticFiles(directory=str(FRONTEND_DIR / "js")), name="js")
if (FRONTEND_DIR / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIR / "assets")), name="assets")


@app.get("/", include_in_schema=False)
async def serve_frontend_root() -> FileResponse:
    """Serve the frontend index.html at the root URL."""
    index_path = FRONTEND_DIR / "index.html"
    if not index_path.is_file():
        raise HTTPException(status_code=404, detail="Frontend index.html not found.")
    return FileResponse(str(index_path), media_type="text/html")


@app.get("/{full_path:path}", include_in_schema=False)
async def serve_frontend_spa(full_path: str) -> FileResponse:
    """Serve frontend index.html for client-side routes while keeping /api/* strict."""
    if full_path.startswith("api/") or full_path == "api":
        raise HTTPException(status_code=404, detail="API endpoint not found.")
    index_path = FRONTEND_DIR / "index.html"
    if not index_path.is_file():
        raise HTTPException(status_code=404, detail="Frontend index.html not found.")
    return FileResponse(str(index_path), media_type="text/html")


@app.exception_handler(Exception)
async def safe_global_exception_handler(_: Request, __: Exception) -> JSONResponse:
    """Never leak internal tracebacks or filesystem paths to clients."""
    return JSONResponse(
        status_code=500,
        content={"detail": "An unexpected error occurred while processing your document."},
    )
