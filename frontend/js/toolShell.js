import { escapeHtml, recordRecentTool, setPageMeta, triggerBlobDownload } from './api.js'
import { ICONS } from './icons.js'

function splitFilename(filename) {
  const safeName = String(filename || 'document.pdf')
  const dotIdx = safeName.lastIndexOf('.')
  if (dotIdx <= 0) {
    return { stem: safeName, ext: '' }
  }
  return {
    stem: safeName.slice(0, dotIdx),
    ext: safeName.slice(dotIdx),
  }
}

function buildDownloadFilename(rawStem, defaultStem, ext) {
  let cleaned = String(rawStem || '')
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/^\.+|\.+$/g, '')
  if (ext && cleaned.toLowerCase().endsWith(ext.toLowerCase())) {
    cleaned = cleaned.slice(0, -ext.length).trim()
  }
  return `${cleaned || defaultStem}${ext}`
}

/**
 * Reusable shell for every tool page providing consistent upload, validation,
 * progress, error, success, and download UX.
 */
export function createToolWorkspace(container, tool) {
  setPageMeta(tool.seoTitle, tool.seoDescription)
  recordRecentTool(tool.id)

  container.innerHTML = `
    <div class="tool-page">
      <div class="tool-container">
        <div class="tool-top-bar">
          <a href="/tools" class="link-arrow" style="color:var(--text-muted);" data-link>
            ${ICONS.arrowLeft}
            <span>Back to All Tools</span>
          </a>
          <span class="privacy-badge">
            <span style="color:var(--blue);display:inline-flex;">${ICONS.shield}</span>
            <span>Temporary files auto-deleted</span>
          </span>
        </div>

        <div class="tool-card-shell">
          <div class="tool-header">
            <div class="tool-header-left">
              <span class="tool-icon-box ${tool.accent}">${ICONS[tool.id]}</span>
              <div>
                <h1 class="tool-header-title">${escapeHtml(tool.name)}</h1>
                <p class="tool-header-desc">${escapeHtml(tool.longDesc)}</p>
              </div>
            </div>
            <button type="button" id="tool-clear-btn" class="btn btn-danger-outline hidden">
              ${ICONS.trash}
              <span>Clear all files</span>
            </button>
          </div>

          <div id="tool-body" class="tool-body"></div>

          <div id="tool-error" class="alert alert-error hidden" role="alert"></div>

          <div id="tool-progress" class="progress-box hidden">
            <div class="progress-header">
              <span style="display:inline-flex;align-items:center;gap:0.5rem;">
                ${ICONS.loader}
                <span>Processing your document securely...</span>
              </span>
              <span id="tool-progress-pct">Working</span>
            </div>
            <div class="progress-track">
              <div id="tool-progress-fill" class="progress-fill" style="width:25%;"></div>
            </div>
          </div>

          <div id="tool-success" class="alert alert-success hidden"></div>

          <div id="tool-footer" class="tool-footer-action hidden">
            <button type="button" id="tool-process-btn" class="btn btn-gradient"></button>
          </div>
        </div>
      </div>
    </div>
  `

  const clearBtn = container.querySelector('#tool-clear-btn')
  const bodyEl = container.querySelector('#tool-body')
  const errorEl = container.querySelector('#tool-error')
  const progressEl = container.querySelector('#tool-progress')
  const progressPct = container.querySelector('#tool-progress-pct')
  const progressFill = container.querySelector('#tool-progress-fill')
  const successEl = container.querySelector('#tool-success')
  const footerEl = container.querySelector('#tool-footer')
  const processBtn = container.querySelector('#tool-process-btn')

  let lastResult = null

  return {
    bodyEl,
    clearBtn,
    processBtn,
    setHasFiles(hasFiles) {
      clearBtn.classList.toggle('hidden', !hasFiles)
      footerEl.classList.toggle('hidden', !hasFiles)
    },
    setProcessLabel(label, disabled = false) {
      processBtn.textContent = label
      processBtn.disabled = disabled
    },
    setError(message) {
      if (!message) {
        errorEl.classList.add('hidden')
        errorEl.innerHTML = ''
      } else {
        errorEl.classList.remove('hidden')
        errorEl.innerHTML = `<span style="color:var(--rose);display:inline-flex;flex-shrink:0;">${ICONS.alert}</span><span>${escapeHtml(message)}</span>`
      }
    },
    setProcessing(active, pct = 25) {
      progressEl.classList.toggle('hidden', !active)
      clearBtn.disabled = active
      if (active) {
        processBtn.disabled = true
        processBtn.innerHTML = `${ICONS.loader}<span>Processing...</span>`
        progressPct.textContent = pct > 0 && pct < 100 ? `${pct}%` : 'Working'
        progressFill.style.width = `${Math.max(pct, 25)}%`
      }
    },
    updateProgress(pct) {
      progressPct.textContent = pct > 0 && pct < 100 ? `${pct}%` : 'Working'
      progressFill.style.width = `${Math.max(pct, 25)}%`
    },
    setResult(message, resultObj) {
      lastResult = resultObj
      if (!resultObj) {
        successEl.classList.add('hidden')
        successEl.innerHTML = ''
        return
      }
      const { stem: defaultStem, ext } = splitFilename(resultObj.filename)
      successEl.classList.remove('hidden')
      successEl.innerHTML = `
        <div class="success-main">
          <div style="display:flex;align-items:flex-start;gap:0.75rem;">
            <span style="color:var(--emerald);display:inline-flex;margin-top:2px;">${ICONS.check}</span>
            <div>
              <div style="font-weight:600;">${escapeHtml(message)}</div>
              <div style="font-size:0.75rem;margin-top:2px;">You can rename your file before downloading:</div>
            </div>
          </div>
          <div class="filename-editor-row">
            <label for="tool-filename-input" class="filename-editor-label">File name</label>
            <div class="filename-input-group">
              <input
                type="text"
                id="tool-filename-input"
                class="filename-input"
                value="${escapeHtml(defaultStem)}"
                placeholder="${escapeHtml(defaultStem)}"
                aria-label="Output file name"
              />
              ${ext ? `<span class="filename-ext-badge">${escapeHtml(ext)}</span>` : ''}
            </div>
          </div>
        </div>
        <button type="button" id="tool-download-btn" class="btn btn-success">
          ${ICONS.download}
          <span>Download File</span>
        </button>
      `
      const filenameInput = successEl.querySelector('#tool-filename-input')
      const downloadBtn = successEl.querySelector('#tool-download-btn')
      const triggerDownload = () => {
        if (!lastResult) return
        const chosenName = buildDownloadFilename(filenameInput?.value, defaultStem, ext)
        triggerBlobDownload(lastResult.blob, chosenName)
      }
      downloadBtn.addEventListener('click', triggerDownload)
      filenameInput?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          triggerDownload()
        }
      })
    },
  }
}

export function attachDropzone({
  target,
  accept = '.pdf',
  multiple = false,
  title = 'Drag and drop your PDF here',
  subtitle = 'Supports PDF files up to 50 MB',
  onFiles,
}) {
  target.innerHTML = `
    <div class="dropzone" id="dz-box">
      <input type="file" id="dz-input" accept="${accept}" ${multiple ? 'multiple' : ''} class="hidden" />
      <div class="dropzone-icon">${ICONS.upload}</div>
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(subtitle)}</p>
      <button type="button" id="dz-browse" class="btn btn-primary">
        ${ICONS.folder}
        <span>Browse Files</span>
      </button>
    </div>
  `
  const box = target.querySelector('#dz-box')
  const input = target.querySelector('#dz-input')
  const browse = target.querySelector('#dz-browse')

  browse.addEventListener('click', () => input.click())
  input.addEventListener('change', () => {
    if (input.files?.length) {
      onFiles(input.files)
      input.value = ''
    }
  })

  box.addEventListener('dragover', (e) => {
    e.preventDefault()
    box.classList.add('drag-active')
  })
  box.addEventListener('dragleave', (e) => {
    e.preventDefault()
    box.classList.remove('drag-active')
  })
  box.addEventListener('drop', (e) => {
    e.preventDefault()
    box.classList.remove('drag-active')
    if (e.dataTransfer?.files?.length) {
      onFiles(e.dataTransfer.files)
    }
  })
}
