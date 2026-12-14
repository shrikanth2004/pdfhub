const RECENT_TOOLS_KEY = 'pdfhub_recent_tools'
const MAX_RECENT_TOOLS = 4

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  return `${(bytes / Math.pow(1024, exp)).toFixed(exp === 0 ? 0 : 2)} ${units[exp]}`
}

export function validateFiles(fileList, { allowedExtensions, maxFileSizeMB = 50, maxFiles = 25 }) {
  const files = Array.from(fileList || [])
  if (!files.length) return { valid: [], error: null }
  if (files.length > maxFiles) {
    return { valid: [], error: `Please select up to ${maxFiles} files at a time.` }
  }
  const maxBytes = maxFileSizeMB * 1024 * 1024
  for (const file of files) {
    const ext = `.${file.name.split('.').pop()?.toLowerCase() || ''}`
    if (!allowedExtensions.includes(ext)) {
      return {
        valid: [],
        error: `"${file.name}" is not a supported file type. Allowed: ${allowedExtensions.join(', ')}`,
      }
    }
    if (file.size === 0) {
      return { valid: [], error: `"${file.name}" appears to be empty.` }
    }
    if (file.size > maxBytes) {
      return {
        valid: [],
        error: `"${file.name}" exceeds the ${maxFileSizeMB} MB per-file limit.`,
      }
    }
  }
  return { valid: files, error: null }
}

export function getRecentToolIds() {
  try {
    const raw = localStorage.getItem(RECENT_TOOLS_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function recordRecentTool(toolId) {
  try {
    const existing = getRecentToolIds().filter((id) => id !== toolId)
    localStorage.setItem(RECENT_TOOLS_KEY, JSON.stringify([toolId, ...existing].slice(0, MAX_RECENT_TOOLS)))
  } catch {
    // Ignore storage errors
  }
}

export function setPageMeta(title, description) {
  if (title) document.title = title
  if (description) {
    let meta = document.querySelector('meta[name="description"]')
    if (!meta) {
      meta = document.createElement('meta')
      meta.name = 'description'
      document.head.appendChild(meta)
    }
    meta.setAttribute('content', description)
  }
}

export function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function extractFilename(headerVal, fallback) {
  if (!headerVal) return fallback
  const match = headerVal.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i)
  return match && match[1] ? decodeURIComponent(match[1]) : fallback
}

function sendMultipartBlob(url, formData, fallbackFilename, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', url, true)
    xhr.responseType = 'blob'

    if (onProgress) {
      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable) {
          onProgress(Math.round((evt.loaded / evt.total) * 90))
        }
      }
    }

    xhr.onload = async () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        const disposition = xhr.getResponseHeader('Content-Disposition')
        resolve({
          blob: xhr.response,
          filename: extractFilename(disposition, fallbackFilename),
          headers: {
            originalSize: Number(xhr.getResponseHeader('X-Original-Size') || 0),
            compressedSize: Number(xhr.getResponseHeader('X-Compressed-Size') || 0),
            reduced: xhr.getResponseHeader('X-Size-Reduced') === 'true',
            totalPages: Number(xhr.getResponseHeader('X-Total-Pages') || 0),
            rotatedPages: Number(xhr.getResponseHeader('X-Rotated-Pages') || 0),
          },
        })
      } else {
        try {
          const text = await xhr.response.text()
          const parsed = JSON.parse(text)
          reject(new Error(parsed?.detail || `Processing failed (HTTP ${xhr.status}).`))
        } catch {
          reject(new Error(`Processing failed (HTTP ${xhr.status}).`))
        }
      }
    }

    xhr.onerror = () => {
      reject(new Error('Unable to reach the PDFHub server. Please make sure the backend is running.'))
    }

    xhr.send(formData)
  })
}

export async function inspectPdf(file, includeThumbnails = true) {
  const fd = new FormData()
  fd.append('file', file)
  fd.append('include_thumbnails', String(includeThumbnails))
  const res = await fetch('/api/inspect', { method: 'POST', body: fd })
  if (!res.ok) {
    let msg = `Unable to inspect PDF (HTTP ${res.status}).`
    try {
      const data = await res.json()
      if (data?.detail) msg = data.detail
    } catch {
      // ignore
    }
    throw new Error(msg)
  }
  return res.json()
}

export function mergePdfs(files, pageSize = 'match_first', onProgress) {
  const fd = new FormData()
  files.forEach((f) => fd.append('files', f))
  fd.append('page_size', pageSize)
  return sendMultipartBlob('/api/merge', fd, 'pdfhub-merged.pdf', onProgress)
}

export function splitPdf(file, ranges, mode, onProgress) {
  const fd = new FormData()
  fd.append('file', file)
  fd.append('ranges', ranges)
  fd.append('mode', mode)
  return sendMultipartBlob(
    '/api/split',
    fd,
    mode === 'separate' ? 'split_pdfs.zip' : 'extracted_pages.pdf',
    onProgress,
  )
}

export function compressPdf(file, level, onProgress) {
  const fd = new FormData()
  fd.append('file', file)
  fd.append('level', level)
  return sendMultipartBlob('/api/compress', fd, 'compressed.pdf', onProgress)
}

export function pdfToJpg(file, pages, dpi, asZip, onProgress) {
  const fd = new FormData()
  fd.append('file', file)
  fd.append('pages', pages || 'all')
  fd.append('dpi', String(dpi))
  fd.append('as_zip', String(asZip))
  return sendMultipartBlob('/api/pdf-to-jpg', fd, 'pdf_images.zip', onProgress)
}

export function jpgToPdf(files, onProgress) {
  const fd = new FormData()
  files.forEach((f) => fd.append('files', f))
  return sendMultipartBlob('/api/jpg-to-pdf', fd, 'pdfhub-images.pdf', onProgress)
}

export function rotatePdf(file, angle, pages, onProgress) {
  const fd = new FormData()
  fd.append('file', file)
  fd.append('angle', String(angle))
  fd.append('pages', pages || 'all')
  return sendMultipartBlob('/api/rotate', fd, 'rotated.pdf', onProgress)
}

export function organizePdf(file, pageOrder, onProgress) {
  const fd = new FormData()
  fd.append('file', file)
  fd.append('page_order', JSON.stringify(pageOrder))
  return sendMultipartBlob('/api/organize', fd, 'organized.pdf', onProgress)
}

export function protectPdf(file, password, onProgress) {
  const fd = new FormData()
  fd.append('file', file)
  fd.append('password', password)
  return sendMultipartBlob('/api/protect', fd, 'protected.pdf', onProgress)
}
