"""Comprehensive integration tests for all PDFHub FastAPI endpoints."""

from __future__ import annotations

import io
import zipfile

import fitz
import pytest
from fastapi.testclient import TestClient
from PIL import Image
from pypdf import PdfReader

from app.main import app

client = TestClient(app)


def make_sample_pdf(num_pages: int = 3, with_image: bool = False) -> bytes:
    """Create a real multi-page PDF in memory."""
    doc = fitz.open()
    for i in range(1, num_pages + 1):
        page = doc.new_page(width=400, height=600)
        page.insert_text((50, 80), f"Sample Page {i}", fontsize=20)
        if with_image:
            # Create a large uncompressed image to test compression realistically
            img = Image.new("RGB", (1600, 1600), color=(40 * i % 255, 110, 220))
            buf = io.BytesIO()
            img.save(buf, format="PNG")
            page.insert_image(fitz.Rect(40, 120, 360, 440), stream=buf.getvalue())
    out = doc.tobytes()
    doc.close()
    return out


def make_sample_image(fmt: str = "JPEG", color: tuple[int, int, int] = (37, 99, 235)) -> bytes:
    """Create a real JPEG or PNG image in memory."""
    img = Image.new("RGB", (300, 200), color=color)
    buf = io.BytesIO()
    img.save(buf, format=fmt)
    return buf.getvalue()


def test_health():
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_inspect_pdf():
    pdf = make_sample_pdf(3)
    res = client.post(
        "/api/inspect",
        files={"file": ("sample.pdf", pdf, "application/pdf")},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["page_count"] == 3
    assert len(body["thumbnails"]) == 3
    assert body["thumbnails"][0]["thumbnail"].startswith("data:image/jpeg;base64,")


def test_merge_pdfs():
    pdf_a = make_sample_pdf(2)
    pdf_b = make_sample_pdf(3)
    res = client.post(
        "/api/merge",
        files=[
            ("files", ("a.pdf", pdf_a, "application/pdf")),
            ("files", ("b.pdf", pdf_b, "application/pdf")),
        ],
    )
    assert res.status_code == 200
    assert res.headers["content-type"] == "application/pdf"
    reader = PdfReader(io.BytesIO(res.content))
    assert len(reader.pages) == 5


def test_merge_pdfs_uniform_page_sizes():
    doc_a = fitz.open()
    page_a = doc_a.new_page(width=595, height=842)
    page_a.insert_text((50, 80), "Resume Page", fontsize=16)
    pdf_a = doc_a.tobytes()
    doc_a.close()

    doc_b = fitz.open()
    page_b = doc_b.new_page(width=320, height=200)
    page_b.insert_text((20, 40), "ID Card", fontsize=12)
    doc_b.new_page(width=320, height=200)  # Also verify blank page handling
    pdf_b = doc_b.tobytes()
    doc_b.close()

    res_match = client.post(
        "/api/merge",
        files=[
            ("files", ("a.pdf", pdf_a, "application/pdf")),
            ("files", ("b.pdf", pdf_b, "application/pdf")),
        ],
        data={"page_size": "match_first"},
    )
    assert res_match.status_code == 200
    merged = fitz.open(stream=res_match.content, filetype="pdf")
    assert merged.page_count == 3
    for i in range(3):
        assert round(merged.load_page(i).rect.width) == 595
        assert round(merged.load_page(i).rect.height) == 842
    merged.close()

    res_letter = client.post(
        "/api/merge",
        files=[
            ("files", ("a.pdf", pdf_a, "application/pdf")),
            ("files", ("b.pdf", pdf_b, "application/pdf")),
        ],
        data={"page_size": "letter"},
    )
    assert res_letter.status_code == 200
    merged_letter = fitz.open(stream=res_letter.content, filetype="pdf")
    assert round(merged_letter.load_page(0).rect.width) == 612
    assert round(merged_letter.load_page(1).rect.width) == 612
    merged_letter.close()


def test_split_pdf_single_and_separate():
    pdf = make_sample_pdf(4)
    res_single = client.post(
        "/api/split",
        files={"file": ("doc.pdf", pdf, "application/pdf")},
        data={"ranges": "1, 3-4", "mode": "single"},
    )
    assert res_single.status_code == 200
    reader = PdfReader(io.BytesIO(res_single.content))
    assert len(reader.pages) == 3

    res_sep = client.post(
        "/api/split",
        files={"file": ("doc.pdf", pdf, "application/pdf")},
        data={"ranges": "1-2, 3-4", "mode": "separate"},
    )
    assert res_sep.status_code == 200
    assert res_sep.headers["content-type"] == "application/zip"
    with zipfile.ZipFile(io.BytesIO(res_sep.content)) as zf:
        names = zf.namelist()
        assert len(names) == 2


def test_compress_pdf():
    pdf = make_sample_pdf(2, with_image=True)
    res = client.post(
        "/api/compress",
        files={"file": ("heavy.pdf", pdf, "application/pdf")},
        data={"level": "high"},
    )
    assert res.status_code == 200
    orig = int(res.headers["x-original-size"])
    comp = int(res.headers["x-compressed-size"])
    assert orig == len(pdf)
    assert comp <= orig
    assert comp == len(res.content)
    reader = PdfReader(io.BytesIO(res.content))
    assert len(reader.pages) == 2


def test_pdf_to_jpg():
    pdf = make_sample_pdf(3)
    res_one = client.post(
        "/api/pdf-to-jpg",
        files={"file": ("doc.pdf", pdf, "application/pdf")},
        data={"pages": "2", "dpi": "150", "as_zip": "false"},
    )
    assert res_one.status_code == 200
    assert res_one.headers["content-type"] == "image/jpeg"
    with Image.open(io.BytesIO(res_one.content)) as img:
        assert img.format == "JPEG"

    res_multi = client.post(
        "/api/pdf-to-jpg",
        files={"file": ("doc.pdf", pdf, "application/pdf")},
        data={"pages": "1-3", "dpi": "100", "as_zip": "false"},
    )
    assert res_multi.status_code == 200
    assert res_multi.headers["content-type"] == "application/zip"
    with zipfile.ZipFile(io.BytesIO(res_multi.content)) as zf:
        assert len(zf.namelist()) == 3


def test_jpg_to_pdf():
    jpg = make_sample_image("JPEG")
    png = make_sample_image("PNG", color=(124, 58, 237))
    res = client.post(
        "/api/jpg-to-pdf",
        files=[
            ("files", ("first.jpg", jpg, "image/jpeg")),
            ("files", ("second.png", png, "image/png")),
        ],
    )
    assert res.status_code == 200
    reader = PdfReader(io.BytesIO(res.content))
    assert len(reader.pages) == 2


def test_rotate_pdf():
    pdf = make_sample_pdf(2)
    res = client.post(
        "/api/rotate",
        files={"file": ("doc.pdf", pdf, "application/pdf")},
        data={"angle": "90", "pages": "1"},
    )
    assert res.status_code == 200
    reader = PdfReader(io.BytesIO(res.content))
    assert reader.pages[0].get("/Rotate") == 90
    assert reader.pages[1].get("/Rotate") in (None, 0)


def test_organize_pdf():
    pdf = make_sample_pdf(3)
    res = client.post(
        "/api/organize",
        files={"file": ("doc.pdf", pdf, "application/pdf")},
        data={"page_order": "[3, 1]"},
    )
    assert res.status_code == 200
    doc = fitz.open(stream=res.content, filetype="pdf")
    assert doc.page_count == 2
    assert "Sample Page 3" in doc.load_page(0).get_text()
    assert "Sample Page 1" in doc.load_page(1).get_text()
    doc.close()


def test_protect_pdf():
    pdf = make_sample_pdf(2)
    res = client.post(
        "/api/protect",
        files={"file": ("secret.pdf", pdf, "application/pdf")},
        data={"password": "MyStrongPassword!"},
    )
    assert res.status_code == 200
    reader = PdfReader(io.BytesIO(res.content))
    assert reader.is_encrypted
    assert reader.decrypt("MyStrongPassword!") > 0
    assert len(reader.pages) == 2


def test_security_rejects_fake_pdf_and_bad_extensions():
    res_ext = client.post(
        "/api/inspect",
        files={"file": ("malware.exe", b"%PDF-1.4 fake", "application/octet-stream")},
    )
    assert res_ext.status_code == 400

    res_magic = client.post(
        "/api/inspect",
        files={"file": ("../../etc/passwd.pdf", b"not a pdf at all", "application/pdf")},
    )
    assert res_magic.status_code == 400

    pdf = make_sample_pdf(2)
    res_oob = client.post(
        "/api/split",
        files={"file": ("doc.pdf", pdf, "application/pdf")},
        data={"ranges": "5-6", "mode": "single"},
    )
    assert res_oob.status_code == 400


def test_frontend_serving_and_spa_routes():
    root = client.get("/")
    assert root.status_code == 200
    assert "text/html" in root.headers["content-type"]
    assert "PDFHub" in root.text

    spa = client.get("/tools/merge-pdf")
    assert spa.status_code == 200
    assert "text/html" in spa.headers["content-type"]

    css = client.get("/css/styles.css")
    assert css.status_code == 200
    assert ":root" in css.text

    js = client.get("/js/app.js")
    assert js.status_code == 200
    assert "mountMergeTool" in js.text

    missing_api = client.get("/api/does-not-exist")
    assert missing_api.status_code == 404
