# PDFHub — All-in-One PDF Utility Website

PDFHub is a modern, privacy-focused online PDF toolkit built with **pure HTML, CSS, and vanilla JavaScript** on the frontend and **Python FastAPI + PyMuPDF + pypdf + Pillow** on the backend. Running the backend directly serves the frontend `index.html` and all static assets.

## Features

- **Merge PDF** — Upload multiple PDFs, reorder via drag-and-drop or buttons, remove files, and combine into one PDF with optional uniform page-size alignment.
- **Split PDF** — Inspect total pages and thumbnails, enter custom ranges (e.g. `1-3, 5`), and extract into a single PDF or separate PDFs (ZIP).
- **Compress PDF** — Optimize with Low, Medium, or High settings and inspect real before-and-after byte sizes (never inflates or fakes savings).
- **PDF to JPG** — Preview every page, choose specific pages or all pages, pick DPI quality, and download a JPG or ZIP archive.
- **JPG to PDF** — Upload JPG/PNG images, preview and reorder pages, and export a single multi-page PDF.
- **Rotate PDF** — Preview page thumbnails with live rotation preview, rotate selected or all pages by 90°, 180°, or 270°, and download.
- **Organize PDF** — Visually drag-and-drop page thumbnails to reorder or delete pages and save the reorganized PDF.
- **Protect PDF** — Encrypt PDFs with AES-256 password protection without logging or storing passwords.

## Project Structure

```text
backend/
  app/
    main.py
    routes/pdf_routes.py
    services/pdf_service.py
    utils/file_security.py
  tests/test_api.py
  run.py
  requirements.txt
frontend/
  index.html
  vercel.json
  css/styles.css
  js/
    api.js
    data.js
    icons.js
    toolShell.js
    tools.js
    views.js
    app.js
  assets/pdfhub-logo.svg
vercel.json
.gitignore
README.md
```

## Deploying to Vercel (Services Mode)

1. Push this project folder to GitHub/GitLab/Bitbucket.
2. In the Vercel dashboard, click **Add New... → Project** and import your repository.
3. Keep Root Directory as `./` and click **Deploy**.
   - `vercel.json` defines two services: `frontend` (`root: "frontend"`, `outputDirectory: "."`) and `backend` (`root: "backend"`, `framework: "fastapi"`, `entrypoint: "app.main:app"`).
   - Top-level `rewrites` route `/api/(.*)` to `backend` and `/(.*)` to `frontend` (with `frontend/vercel.json` providing SPA fallback to `/index.html`).
   - To test both services together locally with Vercel CLI, run `vercel dev` from the repository root.
   - Note: Vercel Serverless Functions enforce a **4.5 MB** request/response payload limit; for larger PDFs (up to 50 MB), run locally or deploy on a container/VM host.

## Installation & Running Locally

### 1. Install Backend Dependencies

```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
```

### 2. Run PDFHub (Backend + Frontend Together)

Option A — Start the backend and automatically open `index.html` in your default browser:

```bash
cd backend
python run.py
```

Option B — Start Uvicorn directly and visit `http://127.0.0.1:8000/`:

```bash
cd backend
uvicorn app.main:app --reload --port 8000
```

FastAPI serves `frontend/index.html` at `/` (and all client-side routes) along with `/css`, `/js`, `/assets`, and `/api/*`.

### 3. Run Tests

```bash
cd backend
pytest -v
```
