import {
  compressPdf,
  escapeHtml,
  formatBytes,
  inspectPdf,
  jpgToPdf,
  mergePdfs,
  organizePdf,
  pdfToJpg,
  protectPdf,
  rotatePdf,
  splitPdf,
  validateFiles,
} from './api.js'
import { getToolById } from './data.js'
import { ICONS } from './icons.js'
import { attachDropzone, createToolWorkspace } from './toolShell.js'

function renderFileHeader(name, metaText, loadingText = '') {
  return `
    <div class="file-summary-bar">
      <div class="file-summary-info">
        <span style="color:var(--blue);display:inline-flex;">${ICONS.file}</span>
        <div>
          <p class="file-summary-name">${escapeHtml(name)}</p>
          <p class="file-summary-meta">${escapeHtml(metaText)}</p>
        </div>
      </div>
      ${
        loadingText
          ? `<span style="display:inline-flex;align-items:center;gap:0.45rem;font-size:0.75rem;font-weight:600;color:var(--blue);">${ICONS.loader}<span>${escapeHtml(loadingText)}</span></span>`
          : ''
      }
    </div>
  `
}

// 1. MERGE PDF
export function mountMergeTool(container) {
  const ws = createToolWorkspace(container, getToolById('merge'))
  ws.bodyEl.innerHTML = `<div id="merge-dz"></div><div id="merge-list-wrap"></div>`
  const dzTarget = ws.bodyEl.querySelector('#merge-dz')
  const listWrap = ws.bodyEl.querySelector('#merge-list-wrap')

  let items = []
  let dragIdx = null
  let pageSize = 'match_first'

  const PAGE_SIZE_OPTIONS = [
    { id: 'match_first', label: 'Match First Page (Same Size)' },
    { id: 'a4', label: 'Uniform A4' },
    { id: 'letter', label: 'Uniform US Letter' },
    { id: 'original', label: 'Keep Original Sizes' },
  ]

  const sync = () => {
    ws.setHasFiles(items.length > 0)
    ws.setProcessLabel(`Merge ${items.length || ''} PDFs`, items.length < 2)
    attachDropzone({
      target: dzTarget,
      accept: '.pdf',
      multiple: true,
      title: items.length ? 'Add more PDF files to merge' : 'Drag and drop PDF files here',
      subtitle: 'Select 2 or more PDF files (up to 50 MB each)',
      onFiles: handleAdd,
    })

    if (!items.length) {
      listWrap.innerHTML = ''
      return
    }

    listWrap.innerHTML = `
      <div class="toolbar-box" style="margin-bottom:0.85rem;">
        <span style="font-size:0.8125rem;font-weight:600;color:var(--text);">Page Size Alignment:</span>
        <select id="merge-page-size" class="form-select" style="width:auto;min-width:220px;padding:0.45rem 0.75rem;font-size:0.8125rem;">
          ${PAGE_SIZE_OPTIONS.map(
            (opt) => `<option value="${opt.id}" ${pageSize === opt.id ? 'selected' : ''}>${escapeHtml(opt.label)}</option>`,
          ).join('')}
        </select>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.65rem;">
        <strong style="font-size:0.875rem;">Files to Merge (${items.length}) — drag or use arrows to reorder</strong>
        ${
          items.length === 1
            ? `<span style="font-size:0.75rem;font-weight:600;color:var(--amber-text);background:var(--amber-soft);padding:0.25rem 0.6rem;border-radius:0.5rem;">Add at least 1 more PDF</span>`
            : ''
        }
      </div>
      <ul class="file-list">
        ${items
          .map(
            (item, idx) => `
          <li class="file-list-item" draggable="true" data-idx="${idx}">
            <div class="file-item-left">
              <span style="color:#94a3b8;display:inline-flex;">${ICONS.grip}</span>
              <span class="index-badge">${idx + 1}</span>
              <span style="color:#94a3b8;display:inline-flex;">${ICONS.file}</span>
              <div style="min-width:0;">
                <div style="font-size:0.875rem;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(item.file.name)}</div>
                <div style="font-size:0.75rem;color:var(--text-subtle);">${formatBytes(item.file.size)}</div>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:0.2rem;">
              <button type="button" class="icon-btn" data-move="${idx}:-1" ${idx === 0 ? 'disabled' : ''} aria-label="Move up">${ICONS.arrowUp}</button>
              <button type="button" class="icon-btn" data-move="${idx}:1" ${idx === items.length - 1 ? 'disabled' : ''} aria-label="Move down">${ICONS.arrowDown}</button>
              <button type="button" class="icon-btn danger" data-remove="${item.id}" aria-label="Remove">${ICONS.close}</button>
            </div>
          </li>
        `,
          )
          .join('')}
      </ul>
    `

    listWrap.querySelector('#merge-page-size')?.addEventListener('change', (e) => {
      pageSize = e.target.value
      ws.setResult('', null)
    })

    listWrap.querySelectorAll('.file-list-item').forEach((row) => {
      const idx = Number(row.dataset.idx)
      row.addEventListener('dragstart', () => {
        dragIdx = idx
        row.classList.add('dragging')
      })
      row.addEventListener('dragover', (e) => e.preventDefault())
      row.addEventListener('drop', () => {
        if (dragIdx !== null && dragIdx !== idx) moveItem(dragIdx, idx)
        dragIdx = null
      })
      row.addEventListener('dragend', () => {
        dragIdx = null
        row.classList.remove('dragging')
      })
    })
  }

  const moveItem = (from, to) => {
    if (to < 0 || to >= items.length) return
    const [m] = items.splice(from, 1)
    items.splice(to, 0, m)
    ws.setResult('', null)
    sync()
  }

  const handleAdd = (fileList) => {
    ws.setError('')
    ws.setResult('', null)
    const { valid, error } = validateFiles(fileList, {
      allowedExtensions: ['.pdf'],
      maxFileSizeMB: 50,
      maxFiles: 25,
    })
    if (error) return ws.setError(error)
    if (items.length + valid.length > 25) {
      return ws.setError('You can merge up to 25 PDF files at once.')
    }
    items = items.concat(valid.map((file) => ({ id: crypto.randomUUID(), file })))
    sync()
  }

  listWrap.addEventListener('click', (e) => {
    const moveBtn = e.target.closest('[data-move]')
    if (moveBtn) {
      const [idxStr, deltaStr] = moveBtn.dataset.move.split(':')
      moveItem(Number(idxStr), Number(idxStr) + Number(deltaStr))
      return
    }
    const remBtn = e.target.closest('[data-remove]')
    if (remBtn) {
      items = items.filter((i) => i.id !== remBtn.dataset.remove)
      ws.setResult('', null)
      sync()
    }
  })

  ws.clearBtn.addEventListener('click', () => {
    items = []
    ws.setError('')
    ws.setResult('', null)
    sync()
  })

  ws.processBtn.addEventListener('click', async () => {
    if (items.length < 2) return ws.setError('Please add at least 2 PDF files to merge.')
    ws.setError('')
    ws.setResult('', null)
    ws.setProcessing(true, 15)
    try {
      const res = await mergePdfs(
        items.map((i) => i.file),
        pageSize,
        (pct) => ws.updateProgress(pct),
      )
      ws.setResult(
        `Merged ${items.length} files (${res.headers.totalPages || 'multiple'} pages total).`,
        res,
      )
    } catch (err) {
      ws.setError(err.message)
    } finally {
      ws.setProcessing(false)
      ws.setProcessLabel(`Merge ${items.length || ''} PDFs`, items.length < 2)
    }
  })

  sync()
}

// 2. SPLIT PDF
export function mountSplitTool(container) {
  const ws = createToolWorkspace(container, getToolById('split'))
  let file = null
  let pdfInfo = null
  let inspecting = false
  let ranges = '1'
  let mode = 'single'

  const render = () => {
    ws.setHasFiles(Boolean(file))
    ws.setProcessLabel('Split PDF', !file || inspecting || !ranges.trim())

    if (!file) {
      ws.bodyEl.innerHTML = `<div id="split-dz"></div>`
      attachDropzone({
        target: ws.bodyEl.querySelector('#split-dz'),
        accept: '.pdf',
        title: 'Drag and drop a PDF to split',
        subtitle: 'We will inspect total pages and preview thumbnails automatically',
        onFiles: handleSelect,
      })
      return
    }

    ws.bodyEl.innerHTML = `
      ${renderFileHeader(
        file.name,
        `${formatBytes(file.size)}${pdfInfo ? ` • ${pdfInfo.page_count} total pages` : ''}`,
        inspecting ? 'Inspecting pages...' : '',
      )}
      ${
        pdfInfo
          ? `
        <div class="controls-grid-2">
          <div>
            <label class="form-label" for="split-ranges">Custom Page Ranges</label>
            <input id="split-ranges" type="text" class="form-input" value="${escapeHtml(ranges)}" placeholder="e.g. 1-${pdfInfo.page_count} or 1-2, 4" />
            <div style="display:flex;flex-wrap:wrap;gap:0.4rem;margin-top:0.55rem;">
              <button type="button" class="category-pill" data-preset="all">All (1-${pdfInfo.page_count})</button>
              ${pdfInfo.page_count > 1 ? `<button type="button" class="category-pill" data-preset="half">First half</button>` : ''}
              <button type="button" class="category-pill" data-preset="odd">Odd pages</button>
            </div>
          </div>
          <div>
            <span class="form-label">Output Mode</span>
            <div style="display:flex;flex-direction:column;gap:0.5rem;">
              <label class="choice-card ${mode === 'single' ? 'active' : ''}" style="display:flex;gap:0.6rem;align-items:flex-start;padding:0.75rem;">
                <input type="radio" name="split-mode" value="single" ${mode === 'single' ? 'checked' : ''} />
                <span>
                  <div class="choice-card-title">Extract into one PDF</div>
                  <div class="choice-card-desc">Combine selected pages into one document</div>
                </span>
              </label>
              <label class="choice-card ${mode === 'separate' ? 'active' : ''}" style="display:flex;gap:0.6rem;align-items:flex-start;padding:0.75rem;">
                <input type="radio" name="split-mode" value="separate" ${mode === 'separate' ? 'checked' : ''} />
                <span>
                  <div class="choice-card-title">Separate PDF per range (ZIP)</div>
                  <div class="choice-card-desc">Each comma-separated range becomes its own PDF</div>
                </span>
              </label>
            </div>
          </div>
        </div>
        ${
          pdfInfo.thumbnails?.length
            ? `
          <div>
            <div style="font-size:0.75rem;font-weight:700;text-transform:uppercase;color:var(--text-subtle);margin-bottom:0.65rem;">
              Document Preview (${pdfInfo.thumbnails.length} of ${pdfInfo.page_count} pages shown — click a page to add)
            </div>
            <div class="thumb-grid">
              ${pdfInfo.thumbnails
                .map(
                  (p) => `
                <button type="button" class="thumb-card clickable" data-add-page="${p.page}">
                  <div class="thumb-img-box"><img src="${p.thumbnail}" alt="Page ${p.page}" /></div>
                  <span class="thumb-label">Page ${p.page}</span>
                </button>
              `,
                )
                .join('')}
            </div>
          </div>
        `
            : ''
        }
      `
          : ''
      }
    `

    const inputEl = ws.bodyEl.querySelector('#split-ranges')
    inputEl?.addEventListener('input', () => {
      ranges = inputEl.value
      ws.setResult('', null)
      ws.setProcessLabel('Split PDF', !ranges.trim())
    })

    ws.bodyEl.querySelectorAll('input[name="split-mode"]').forEach((radio) => {
      radio.addEventListener('change', () => {
        mode = radio.value
        ws.setResult('', null)
        render()
      })
    })

    ws.bodyEl.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = btn.dataset.preset
        if (p === 'all') ranges = `1-${pdfInfo.page_count}`
        if (p === 'half') ranges = `1-${Math.ceil(pdfInfo.page_count / 2)}`
        if (p === 'odd') {
          ranges = Array.from({ length: pdfInfo.page_count }, (_, i) => i + 1)
            .filter((n) => n % 2 === 1)
            .join(', ')
        }
        ws.setResult('', null)
        render()
      })
    })

    ws.bodyEl.querySelectorAll('[data-add-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = btn.dataset.addPage
        ranges = ranges.trim() ? `${ranges.trim()}, ${p}` : p
        ws.setResult('', null)
        render()
      })
    })
  }

  const handleSelect = async (fileList) => {
    ws.setError('')
    ws.setResult('', null)
    const { valid, error } = validateFiles(fileList, {
      allowedExtensions: ['.pdf'],
      maxFileSizeMB: 50,
      maxFiles: 1,
    })
    if (error) return ws.setError(error)
    file = valid[0]
    pdfInfo = null
    inspecting = true
    render()
    try {
      pdfInfo = await inspectPdf(file, true)
      ranges = pdfInfo.page_count > 1 ? `1-${Math.min(2, pdfInfo.page_count)}` : '1'
    } catch (err) {
      ws.setError(err.message)
      file = null
    } finally {
      inspecting = false
      render()
    }
  }

  ws.clearBtn.addEventListener('click', () => {
    file = null
    pdfInfo = null
    ranges = '1'
    ws.setError('')
    ws.setResult('', null)
    render()
  })

  ws.processBtn.addEventListener('click', async () => {
    if (!file || !ranges.trim()) return ws.setError('Please enter valid page ranges.')
    ws.setError('')
    ws.setResult('', null)
    ws.setProcessing(true, 15)
    try {
      const res = await splitPdf(file, ranges.trim(), mode, (pct) => ws.updateProgress(pct))
      ws.setResult(
        mode === 'separate'
          ? 'Your selected page ranges were split into separate PDFs.'
          : 'Your selected pages were extracted into a new PDF.',
        res,
      )
    } catch (err) {
      ws.setError(err.message)
    } finally {
      ws.setProcessing(false)
      ws.setProcessLabel('Split PDF', !file || inspecting || !ranges.trim())
    }
  })

  render()
}

// 3. COMPRESS PDF
export function mountCompressTool(container) {
  const ws = createToolWorkspace(container, getToolById('compress'))
  const LEVELS = [
    { id: 'low', title: 'Low Compression', desc: 'Lossless structural cleanup. Keeps original image quality.' },
    { id: 'medium', title: 'Medium Compression', desc: 'Balanced optimization for everyday sharing and email.' },
    { id: 'high', title: 'High Compression', desc: 'Strongest image downsampling for minimal file size.' },
  ]

  let file = null
  let pageCount = null
  let inspecting = false
  let level = 'medium'
  let metrics = null

  const render = () => {
    ws.setHasFiles(Boolean(file))
    ws.setProcessLabel('Compress PDF', !file || inspecting)

    if (!file) {
      ws.bodyEl.innerHTML = `<div id="comp-dz"></div>`
      attachDropzone({
        target: ws.bodyEl.querySelector('#comp-dz'),
        accept: '.pdf',
        title: 'Drag and drop a PDF to compress',
        subtitle: 'Supports PDFs up to 50 MB',
        onFiles: handleSelect,
      })
      return
    }

    ws.bodyEl.innerHTML = `
      ${renderFileHeader(
        file.name,
        `Original size: ${formatBytes(file.size)}${pageCount ? ` • ${pageCount} pages` : ''}`,
        inspecting ? 'Validating PDF...' : '',
      )}
      <div>
        <span class="form-label">Choose Compression Level</span>
        <div class="controls-grid-3">
          ${LEVELS.map(
            (opt) => `
            <button type="button" class="choice-card ${level === opt.id ? 'active' : ''}" data-level="${opt.id}">
              <p class="choice-card-title">${escapeHtml(opt.title)}</p>
              <p class="choice-card-desc">${escapeHtml(opt.desc)}</p>
            </button>
          `,
          ).join('')}
        </div>
      </div>
      ${
        metrics
          ? `
        <div class="controls-grid-3" style="border:1px solid var(--border);background:var(--surface-soft);border-radius:1rem;padding:1rem;">
          <div>
            <div style="font-size:0.75rem;color:var(--text-subtle);">Original Size</div>
            <div style="font-size:1.125rem;font-weight:700;margin-top:0.2rem;">${formatBytes(metrics.originalSize)}</div>
          </div>
          <div>
            <div style="font-size:0.75rem;color:var(--text-subtle);">Output Size</div>
            <div style="font-size:1.125rem;font-weight:700;color:var(--blue-dark);margin-top:0.2rem;">${formatBytes(metrics.compressedSize)}</div>
          </div>
          <div style="font-size:0.75rem;color:var(--text-muted);display:flex;align-items:center;">
            ${
              metrics.reduced
                ? 'Actual measured reduction verified.'
                : 'No further lossless/image reduction was possible.'
            }
          </div>
        </div>
      `
          : ''
      }
    `

    ws.bodyEl.querySelectorAll('[data-level]').forEach((btn) => {
      btn.addEventListener('click', () => {
        level = btn.dataset.level
        metrics = null
        ws.setResult('', null)
        render()
      })
    })
  }

  const handleSelect = async (fileList) => {
    ws.setError('')
    ws.setResult('', null)
    metrics = null
    const { valid, error } = validateFiles(fileList, {
      allowedExtensions: ['.pdf'],
      maxFileSizeMB: 50,
      maxFiles: 1,
    })
    if (error) return ws.setError(error)
    file = valid[0]
    pageCount = null
    inspecting = true
    render()
    try {
      const info = await inspectPdf(file, false)
      pageCount = info.page_count
    } catch (err) {
      ws.setError(err.message)
      file = null
    } finally {
      inspecting = false
      render()
    }
  }

  ws.clearBtn.addEventListener('click', () => {
    file = null
    pageCount = null
    metrics = null
    ws.setError('')
    ws.setResult('', null)
    render()
  })

  ws.processBtn.addEventListener('click', async () => {
    if (!file) return
    ws.setError('')
    ws.setResult('', null)
    ws.setProcessing(true, 15)
    try {
      const res = await compressPdf(file, level, (pct) => ws.updateProgress(pct))
      const originalSize = res.headers.originalSize || file.size
      const compressedSize = res.headers.compressedSize || res.blob.size
      const reduced = res.headers.reduced && compressedSize < originalSize
      metrics = { originalSize, compressedSize, reduced }
      render()

      if (reduced) {
        const pct = (((originalSize - compressedSize) / originalSize) * 100).toFixed(1)
        ws.setResult(
          `Reduced file size by ${pct}% (${formatBytes(originalSize)} → ${formatBytes(compressedSize)}).`,
          res,
        )
      } else {
        ws.setResult(
          `This PDF is already optimized (${formatBytes(originalSize)}). Kept original size to avoid inflation.`,
          res,
        )
      }
    } catch (err) {
      ws.setError(err.message)
    } finally {
      ws.setProcessing(false)
      ws.setProcessLabel('Compress PDF', !file || inspecting)
    }
  })

  render()
}

// 4. PDF TO JPG
export function mountPdfToJpgTool(container) {
  const ws = createToolWorkspace(container, getToolById('pdf-to-jpg'))
  let file = null
  let pdfInfo = null
  let inspecting = false
  let selected = []
  let dpi = 150
  let asZip = false

  const render = () => {
    ws.setHasFiles(Boolean(file))
    ws.setProcessLabel(
      `Convert ${selected.length || ''} Page${selected.length === 1 ? '' : 's'} to JPG`,
      !file || inspecting || selected.length === 0,
    )

    if (!file) {
      ws.bodyEl.innerHTML = `<div id="p2j-dz"></div>`
      attachDropzone({
        target: ws.bodyEl.querySelector('#p2j-dz'),
        accept: '.pdf',
        title: 'Drag and drop a PDF to convert to JPG',
        subtitle: 'Preview pages and export individual JPGs or a ZIP archive',
        onFiles: handleSelect,
      })
      return
    }

    ws.bodyEl.innerHTML = `
      ${renderFileHeader(
        file.name,
        `${formatBytes(file.size)}${pdfInfo ? ` • ${pdfInfo.page_count} pages` : ''}`,
        inspecting ? 'Generating page previews...' : '',
      )}
      ${
        pdfInfo
          ? `
        <div class="toolbar-box">
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.5rem;">
            <button type="button" id="p2j-all" class="btn btn-outline btn-sm">Select All (${pdfInfo.page_count})</button>
            <button type="button" id="p2j-none" class="btn btn-outline btn-sm">Deselect All</button>
            <span style="font-size:0.75rem;color:var(--text-subtle);margin-left:0.25rem;">${selected.length} selected</span>
          </div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:1rem;">
            <label style="font-size:0.75rem;font-weight:600;display:flex;align-items:center;gap:0.45rem;">
              Quality:
              <select id="p2j-dpi" class="form-select" style="width:auto;padding:0.35rem 0.65rem;font-size:0.75rem;">
                <option value="100" ${dpi === 100 ? 'selected' : ''}>Standard (100 DPI)</option>
                <option value="150" ${dpi === 150 ? 'selected' : ''}>High (150 DPI)</option>
                <option value="200" ${dpi === 200 ? 'selected' : ''}>Print (200 DPI)</option>
              </select>
            </label>
            ${
              selected.length === 1
                ? `<label style="font-size:0.75rem;font-weight:600;display:flex;align-items:center;gap:0.4rem;cursor:pointer;">
                    <input type="checkbox" id="p2j-zip" ${asZip ? 'checked' : ''} /> Download as ZIP
                  </label>`
                : ''
            }
          </div>
        </div>
        <div class="thumb-grid">
          ${pdfInfo.thumbnails
            .map((p) => {
              const isSel = selected.includes(p.page)
              return `
              <button type="button" class="thumb-card clickable ${isSel ? 'selected' : ''}" data-page="${p.page}">
                <span class="thumb-check">${isSel ? ICONS.check : ''}</span>
                <div class="thumb-img-box"><img src="${p.thumbnail}" alt="Page ${p.page}" /></div>
                <span class="thumb-label">Page ${p.page}</span>
              </button>
            `
            })
            .join('')}
        </div>
      `
          : ''
      }
    `

    ws.bodyEl.querySelector('#p2j-all')?.addEventListener('click', () => {
      selected = Array.from({ length: pdfInfo.page_count }, (_, i) => i + 1)
      ws.setResult('', null)
      render()
    })
    ws.bodyEl.querySelector('#p2j-none')?.addEventListener('click', () => {
      selected = []
      ws.setResult('', null)
      render()
    })
    ws.bodyEl.querySelector('#p2j-dpi')?.addEventListener('change', (e) => {
      dpi = Number(e.target.value)
      ws.setResult('', null)
    })
    ws.bodyEl.querySelector('#p2j-zip')?.addEventListener('change', (e) => {
      asZip = e.target.checked
      ws.setResult('', null)
    })
    ws.bodyEl.querySelectorAll('[data-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const num = Number(btn.dataset.page)
        selected = selected.includes(num)
          ? selected.filter((p) => p !== num)
          : [...selected, num].sort((a, b) => a - b)
        ws.setResult('', null)
        render()
      })
    })
  }

  const handleSelect = async (fileList) => {
    ws.setError('')
    ws.setResult('', null)
    const { valid, error } = validateFiles(fileList, {
      allowedExtensions: ['.pdf'],
      maxFileSizeMB: 50,
      maxFiles: 1,
    })
    if (error) return ws.setError(error)
    file = valid[0]
    pdfInfo = null
    inspecting = true
    render()
    try {
      pdfInfo = await inspectPdf(file, true)
      selected = Array.from({ length: pdfInfo.page_count }, (_, i) => i + 1)
    } catch (err) {
      ws.setError(err.message)
      file = null
    } finally {
      inspecting = false
      render()
    }
  }

  ws.clearBtn.addEventListener('click', () => {
    file = null
    pdfInfo = null
    selected = []
    ws.setError('')
    ws.setResult('', null)
    render()
  })

  ws.processBtn.addEventListener('click', async () => {
    if (!file || !selected.length) return ws.setError('Please select at least one page.')
    ws.setError('')
    ws.setResult('', null)
    ws.setProcessing(true, 15)
    try {
      const pagesParam =
        pdfInfo && selected.length === pdfInfo.page_count ? 'all' : selected.join(',')
      const res = await pdfToJpg(file, pagesParam, dpi, asZip, (pct) => ws.updateProgress(pct))
      ws.setResult(
        selected.length === 1 && !asZip
          ? `Converted page ${selected[0]} into a JPG image at ${dpi} DPI.`
          : `Converted ${selected.length} pages into a ZIP archive of JPG images.`,
        res,
      )
    } catch (err) {
      ws.setError(err.message)
    } finally {
      ws.setProcessing(false)
      ws.setProcessLabel(
        `Convert ${selected.length || ''} Page${selected.length === 1 ? '' : 's'} to JPG`,
        !file || inspecting || selected.length === 0,
      )
    }
  })

  render()
}

// 5. JPG TO PDF
export function mountJpgToPdfTool(container) {
  const ws = createToolWorkspace(container, getToolById('jpg-to-pdf'))
  ws.bodyEl.innerHTML = `<div id="j2p-dz"></div><div id="j2p-grid-wrap"></div>`
  const dzTarget = ws.bodyEl.querySelector('#j2p-dz')
  const gridWrap = ws.bodyEl.querySelector('#j2p-grid-wrap')

  let items = []
  let dragIdx = null

  const revokeAll = () => items.forEach((i) => URL.revokeObjectURL(i.previewUrl))

  const sync = () => {
    ws.setHasFiles(items.length > 0)
    ws.setProcessLabel(
      `Convert ${items.length || ''} Image${items.length === 1 ? '' : 's'} to PDF`,
      items.length === 0,
    )
    attachDropzone({
      target: dzTarget,
      accept: '.jpg,.jpeg,.png',
      multiple: true,
      title: items.length ? 'Add more JPG or PNG images' : 'Drag and drop JPG or PNG images here',
      subtitle: 'Supports JPG, JPEG, and PNG files up to 50 MB each',
      onFiles: handleAdd,
    })

    if (!items.length) {
      gridWrap.innerHTML = ''
      return
    }

    gridWrap.innerHTML = `
      <div style="font-size:0.875rem;font-weight:600;margin-bottom:0.75rem;">
        Images (${items.length}) — drag or use arrows to reorder pages
      </div>
      <div class="thumb-grid" style="grid-template-columns:repeat(auto-fill,minmax(160px,1fr));">
        ${items
          .map(
            (item, idx) => `
          <div class="thumb-card" draggable="true" data-idx="${idx}" style="text-align:left;cursor:grab;">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.45rem;">
              <span class="index-badge" style="width:auto;padding:0 0.45rem;height:22px;font-size:0.6875rem;">Page ${idx + 1}</span>
              <button type="button" class="icon-btn danger" data-remove="${item.id}" aria-label="Remove">${ICONS.close}</button>
            </div>
            <div class="thumb-img-box"><img src="${item.previewUrl}" alt="${escapeHtml(item.file.name)}" /></div>
            <div style="margin-top:0.45rem;font-size:0.75rem;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(item.file.name)}</div>
            <div style="font-size:0.6875rem;color:var(--text-subtle);">${formatBytes(item.file.size)}</div>
            <div style="display:flex;justify-content:space-between;border-top:1px solid var(--surface-muted);margin-top:0.45rem;padding-top:0.35rem;">
              <button type="button" class="icon-btn" data-move="${idx}:-1" ${idx === 0 ? 'disabled' : ''} aria-label="Move left">${ICONS.arrowLeft}</button>
              <button type="button" class="icon-btn" data-move="${idx}:1" ${idx === items.length - 1 ? 'disabled' : ''} aria-label="Move right">${ICONS.arrowRight}</button>
            </div>
          </div>
        `,
          )
          .join('')}
      </div>
    `

    gridWrap.querySelectorAll('[data-idx]').forEach((card) => {
      const idx = Number(card.dataset.idx)
      card.addEventListener('dragstart', () => {
        dragIdx = idx
      })
      card.addEventListener('dragover', (e) => e.preventDefault())
      card.addEventListener('drop', () => {
        if (dragIdx !== null && dragIdx !== idx) moveItem(dragIdx, idx)
        dragIdx = null
      })
      card.addEventListener('dragend', () => {
        dragIdx = null
      })
    })
  }

  const moveItem = (from, to) => {
    if (to < 0 || to >= items.length) return
    const [m] = items.splice(from, 1)
    items.splice(to, 0, m)
    ws.setResult('', null)
    sync()
  }

  const handleAdd = (fileList) => {
    ws.setError('')
    ws.setResult('', null)
    const { valid, error } = validateFiles(fileList, {
      allowedExtensions: ['.jpg', '.jpeg', '.png'],
      maxFileSizeMB: 50,
      maxFiles: 50,
    })
    if (error) return ws.setError(error)
    if (items.length + valid.length > 50) return ws.setError('You can combine up to 50 images at once.')
    items = items.concat(
      valid.map((file) => ({
        id: crypto.randomUUID(),
        file,
        previewUrl: URL.createObjectURL(file),
      })),
    )
    sync()
  }

  gridWrap.addEventListener('click', (e) => {
    const moveBtn = e.target.closest('[data-move]')
    if (moveBtn) {
      const [i, d] = moveBtn.dataset.move.split(':')
      moveItem(Number(i), Number(i) + Number(d))
      return
    }
    const remBtn = e.target.closest('[data-remove]')
    if (remBtn) {
      const target = items.find((i) => i.id === remBtn.dataset.remove)
      if (target) URL.revokeObjectURL(target.previewUrl)
      items = items.filter((i) => i.id !== remBtn.dataset.remove)
      ws.setResult('', null)
      sync()
    }
  })

  ws.clearBtn.addEventListener('click', () => {
    revokeAll()
    items = []
    ws.setError('')
    ws.setResult('', null)
    sync()
  })

  ws.processBtn.addEventListener('click', async () => {
    if (!items.length) return ws.setError('Please upload at least one image.')
    ws.setError('')
    ws.setResult('', null)
    ws.setProcessing(true, 15)
    try {
      const res = await jpgToPdf(
        items.map((i) => i.file),
        (pct) => ws.updateProgress(pct),
      )
      ws.setResult(`Converted ${items.length} image${items.length === 1 ? '' : 's'} into a PDF.`, res)
    } catch (err) {
      ws.setError(err.message)
    } finally {
      ws.setProcessing(false)
      ws.setProcessLabel(
        `Convert ${items.length || ''} Image${items.length === 1 ? '' : 's'} to PDF`,
        items.length === 0,
      )
    }
  })

  sync()
  return () => revokeAll()
}

// 6. ROTATE PDF
export function mountRotateTool(container) {
  const ws = createToolWorkspace(container, getToolById('rotate'))
  const ANGLES = [
    { value: 90, label: '90° Clockwise' },
    { value: 180, label: '180° Flip' },
    { value: 270, label: '270° (90° Counter-CW)' },
  ]
  let file = null
  let pdfInfo = null
  let inspecting = false
  let angle = 90
  let selected = []

  const render = () => {
    ws.setHasFiles(Boolean(file))
    ws.setProcessLabel('Apply Rotation', !file || inspecting || selected.length === 0)

    if (!file) {
      ws.bodyEl.innerHTML = `<div id="rot-dz"></div>`
      attachDropzone({
        target: ws.bodyEl.querySelector('#rot-dz'),
        accept: '.pdf',
        title: 'Drag and drop a PDF to rotate',
        subtitle: 'Select specific pages or the entire document',
        onFiles: handleSelect,
      })
      return
    }

    ws.bodyEl.innerHTML = `
      ${renderFileHeader(
        file.name,
        `${formatBytes(file.size)}${pdfInfo ? ` • ${pdfInfo.page_count} pages` : ''}`,
        inspecting ? 'Loading page thumbnails...' : '',
      )}
      ${
        pdfInfo
          ? `
        <div class="toolbar-box">
          <div style="display:flex;flex-wrap:wrap;gap:0.5rem;">
            ${ANGLES.map(
              (a) => `
              <button type="button" class="category-pill ${angle === a.value ? 'active' : ''}" style="${
                angle === a.value ? 'background:var(--purple);border-color:var(--purple);' : ''
              }" data-angle="${a.value}">${a.label}</button>
            `,
            ).join('')}
          </div>
          <div style="display:flex;gap:0.5rem;">
            <button type="button" id="rot-all" class="btn btn-outline btn-sm">All Pages</button>
            <button type="button" id="rot-none" class="btn btn-outline btn-sm">Clear</button>
          </div>
        </div>
        <div class="thumb-grid">
          ${pdfInfo.thumbnails
            .map((p) => {
              const active = selected.includes(p.page)
              return `
              <button type="button" class="thumb-card clickable ${active ? 'selected-purple' : ''}" data-page="${p.page}">
                <span class="thumb-check">${active ? ICONS.check : ''}</span>
                <div class="thumb-img-box">
                  <img src="${p.thumbnail}" alt="Page ${p.page}" style="transform:${active ? `rotate(${angle}deg)` : 'none'};" />
                </div>
                <span class="thumb-label">Page ${p.page}</span>
              </button>
            `
            })
            .join('')}
        </div>
      `
          : ''
      }
    `

    ws.bodyEl.querySelectorAll('[data-angle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        angle = Number(btn.dataset.angle)
        ws.setResult('', null)
        render()
      })
    })
    ws.bodyEl.querySelector('#rot-all')?.addEventListener('click', () => {
      selected = Array.from({ length: pdfInfo.page_count }, (_, i) => i + 1)
      render()
    })
    ws.bodyEl.querySelector('#rot-none')?.addEventListener('click', () => {
      selected = []
      render()
    })
    ws.bodyEl.querySelectorAll('[data-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const num = Number(btn.dataset.page)
        selected = selected.includes(num)
          ? selected.filter((p) => p !== num)
          : [...selected, num].sort((a, b) => a - b)
        ws.setResult('', null)
        render()
      })
    })
  }

  const handleSelect = async (fileList) => {
    ws.setError('')
    ws.setResult('', null)
    const { valid, error } = validateFiles(fileList, {
      allowedExtensions: ['.pdf'],
      maxFileSizeMB: 50,
      maxFiles: 1,
    })
    if (error) return ws.setError(error)
    file = valid[0]
    pdfInfo = null
    inspecting = true
    render()
    try {
      pdfInfo = await inspectPdf(file, true)
      selected = Array.from({ length: pdfInfo.page_count }, (_, i) => i + 1)
    } catch (err) {
      ws.setError(err.message)
      file = null
    } finally {
      inspecting = false
      render()
    }
  }

  ws.clearBtn.addEventListener('click', () => {
    file = null
    pdfInfo = null
    selected = []
    angle = 90
    ws.setError('')
    ws.setResult('', null)
    render()
  })

  ws.processBtn.addEventListener('click', async () => {
    if (!file || !selected.length) return ws.setError('Please select at least one page to rotate.')
    ws.setError('')
    ws.setResult('', null)
    ws.setProcessing(true, 15)
    try {
      const pagesParam =
        pdfInfo && selected.length === pdfInfo.page_count ? 'all' : selected.join(',')
      const res = await rotatePdf(file, angle, pagesParam, (pct) => ws.updateProgress(pct))
      ws.setResult(`Rotated ${res.headers.rotatedPages || selected.length} page(s) by ${angle}°.`, res)
    } catch (err) {
      ws.setError(err.message)
    } finally {
      ws.setProcessing(false)
      ws.setProcessLabel('Apply Rotation', !file || inspecting || selected.length === 0)
    }
  })

  render()
}

// 7. ORGANIZE PDF
export function mountOrganizeTool(container) {
  const ws = createToolWorkspace(container, getToolById('organize'))
  let file = null
  let totalPages = 0
  let originalPages = []
  let pages = []
  let inspecting = false
  let dragIdx = null

  const render = () => {
    ws.setHasFiles(Boolean(file))
    ws.setProcessLabel('Save Organized PDF', !file || inspecting || pages.length === 0)

    if (!file) {
      ws.bodyEl.innerHTML = `<div id="org-dz"></div>`
      attachDropzone({
        target: ws.bodyEl.querySelector('#org-dz'),
        accept: '.pdf',
        title: 'Drag and drop a PDF to organize',
        subtitle: 'Reorder pages by drag-and-drop and delete unwanted pages',
        onFiles: handleSelect,
      })
      return
    }

    ws.bodyEl.innerHTML = `
      <div class="file-summary-bar">
        <div class="file-summary-info">
          <span style="color:var(--blue);display:inline-flex;">${ICONS.file}</span>
          <div>
            <p class="file-summary-name">${escapeHtml(file.name)}</p>
            <p class="file-summary-meta">${formatBytes(file.size)} • Keeping ${pages.length} of ${totalPages} pages</p>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:0.75rem;">
          ${inspecting ? `<span style="font-size:0.75rem;color:var(--blue);display:inline-flex;align-items:center;gap:0.35rem;">${ICONS.loader} Rendering thumbnails...</span>` : ''}
          ${pages.length ? `<button type="button" id="org-reset" class="btn btn-outline btn-sm">${ICONS.reset}<span>Reset Pages</span></button>` : ''}
        </div>
      </div>
      ${
        pages.length
          ? `
        <div>
          <p style="margin:0 0 0.75rem;font-size:0.75rem;color:var(--text-subtle);">
            Drag and drop page cards (or use arrows) to reorder. Click the trash icon to remove a page.
          </p>
          <div class="thumb-grid">
            ${pages
              .map(
                (p, idx) => `
              <div class="thumb-card" draggable="true" data-idx="${idx}" style="cursor:grab;">
                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.4rem;">
                  <span style="background:var(--surface-muted);padding:0.15rem 0.45rem;border-radius:0.4rem;font-size:0.6875rem;font-weight:700;">
                    #${idx + 1} <span style="color:var(--text-subtle);font-weight:500;">(p.${p.page})</span>
                  </span>
                  <button type="button" class="icon-btn danger" data-del="${p.page}" aria-label="Delete page ${p.page}">${ICONS.trash}</button>
                </div>
                <div class="thumb-img-box"><img src="${p.thumbnail}" alt="Page ${p.page}" style="pointer-events:none;" /></div>
                <div style="display:flex;justify-content:space-between;border-top:1px solid var(--surface-muted);margin-top:0.45rem;padding-top:0.35rem;">
                  <button type="button" class="icon-btn" data-move="${idx}:-1" ${idx === 0 ? 'disabled' : ''} aria-label="Move left">${ICONS.arrowLeft}</button>
                  <button type="button" class="icon-btn" data-move="${idx}:1" ${idx === pages.length - 1 ? 'disabled' : ''} aria-label="Move right">${ICONS.arrowRight}</button>
                </div>
              </div>
            `,
              )
              .join('')}
          </div>
        </div>
      `
          : ''
      }
    `

    ws.bodyEl.querySelector('#org-reset')?.addEventListener('click', () => {
      pages = [...originalPages]
      ws.setError('')
      ws.setResult('', null)
      render()
    })

    ws.bodyEl.querySelectorAll('[data-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (pages.length <= 1) return ws.setError('At least one page must remain in the document.')
        const pNum = Number(btn.dataset.del)
        pages = pages.filter((p) => p.page !== pNum)
        ws.setError('')
        ws.setResult('', null)
        render()
      })
    })

    ws.bodyEl.querySelectorAll('[data-move]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [i, d] = btn.dataset.move.split(':')
        const from = Number(i)
        const to = from + Number(d)
        if (to < 0 || to >= pages.length) return
        const [m] = pages.splice(from, 1)
        pages.splice(to, 0, m)
        ws.setResult('', null)
        render()
      })
    })

    ws.bodyEl.querySelectorAll('[data-idx]').forEach((card) => {
      const idx = Number(card.dataset.idx)
      card.addEventListener('dragstart', () => {
        dragIdx = idx
      })
      card.addEventListener('dragover', (e) => e.preventDefault())
      card.addEventListener('drop', () => {
        if (dragIdx !== null && dragIdx !== idx) {
          const [m] = pages.splice(dragIdx, 1)
          pages.splice(idx, 0, m)
          ws.setResult('', null)
          render()
        }
        dragIdx = null
      })
      card.addEventListener('dragend', () => {
        dragIdx = null
      })
    })
  }

  const handleSelect = async (fileList) => {
    ws.setError('')
    ws.setResult('', null)
    const { valid, error } = validateFiles(fileList, {
      allowedExtensions: ['.pdf'],
      maxFileSizeMB: 50,
      maxFiles: 1,
    })
    if (error) return ws.setError(error)
    file = valid[0]
    inspecting = true
    render()
    try {
      const info = await inspectPdf(file, true)
      totalPages = info.page_count
      originalPages = info.thumbnails
      pages = [...info.thumbnails]
    } catch (err) {
      ws.setError(err.message)
      file = null
    } finally {
      inspecting = false
      render()
    }
  }

  ws.clearBtn.addEventListener('click', () => {
    file = null
    totalPages = 0
    originalPages = []
    pages = []
    ws.setError('')
    ws.setResult('', null)
    render()
  })

  ws.processBtn.addEventListener('click', async () => {
    if (!file || !pages.length) return
    ws.setError('')
    ws.setResult('', null)
    ws.setProcessing(true, 15)
    try {
      const order = pages.map((p) => p.page)
      const res = await organizePdf(file, order, (pct) => ws.updateProgress(pct))
      ws.setResult(`Saved reorganized PDF with ${res.headers.totalPages || order.length} pages.`, res)
    } catch (err) {
      ws.setError(err.message)
    } finally {
      ws.setProcessing(false)
      ws.setProcessLabel('Save Organized PDF', !file || inspecting || pages.length === 0)
    }
  })

  render()
}

// 8. PROTECT PDF
export function mountProtectTool(container) {
  const ws = createToolWorkspace(container, getToolById('protect'))
  let file = null
  let pageCount = null
  let inspecting = false
  let password = ''
  let confirm = ''
  let showPw = false

  const updateButtonState = () => {
    ws.setProcessLabel(
      'Encrypt & Protect PDF',
      !file || inspecting || !password || password !== confirm,
    )
  }

  const render = () => {
    ws.setHasFiles(Boolean(file))
    updateButtonState()

    if (!file) {
      ws.bodyEl.innerHTML = `<div id="prot-dz"></div>`
      attachDropzone({
        target: ws.bodyEl.querySelector('#prot-dz'),
        accept: '.pdf',
        title: 'Drag and drop a PDF to protect',
        subtitle: 'Encrypted with AES-256. Passwords are never stored or logged.',
        onFiles: handleSelect,
      })
      return
    }

    const strength =
      !password
        ? ''
        : password.length < 6
          ? '<span style="color:var(--rose);">Weak</span>'
          : password.length < 10
            ? '<span style="color:var(--amber-text);">Moderate</span>'
            : '<span style="color:var(--emerald);">Strong</span>'

    ws.bodyEl.innerHTML = `
      ${renderFileHeader(
        file.name,
        `${formatBytes(file.size)}${pageCount ? ` • ${pageCount} pages` : ''}`,
        inspecting ? 'Checking PDF...' : '',
      )}
      <div class="controls-grid-2">
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <label class="form-label" for="prot-pw">Set Password</label>
            <span id="prot-strength" style="font-size:0.75rem;font-weight:600;">${strength}</span>
          </div>
          <div style="position:relative;">
            <input id="prot-pw" type="${showPw ? 'text' : 'password'}" class="form-input" style="padding-right:2.5rem;" value="${escapeHtml(password)}" placeholder="Enter a strong password" />
            <button type="button" id="prot-toggle" class="icon-btn" style="position:absolute;right:0.4rem;top:50%;transform:translateY(-50%);" aria-label="Toggle password visibility">
              ${showPw ? ICONS.eyeOff : ICONS.eye}
            </button>
          </div>
        </div>
        <div>
          <label class="form-label" for="prot-confirm">Confirm Password</label>
          <input id="prot-confirm" type="${showPw ? 'text' : 'password'}" class="form-input" value="${escapeHtml(confirm)}" placeholder="Re-enter password" />
          <div id="prot-mismatch" style="font-size:0.75rem;color:var(--rose);margin-top:0.3rem;${confirm && confirm !== password ? '' : 'display:none;'}">Passwords do not match.</div>
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:0.6rem;border:1px solid #ede9fe;background:var(--purple-soft);border-radius:0.85rem;padding:0.75rem 1rem;font-size:0.75rem;color:#4c1d95;">
        <span style="color:var(--purple);display:inline-flex;">${ICONS.shield}</span>
        <span>Anyone opening the downloaded PDF will need this password. Keep a safe copy of your password.</span>
      </div>
    `

    const pwEl = ws.bodyEl.querySelector('#prot-pw')
    const cfEl = ws.bodyEl.querySelector('#prot-confirm')
    const strEl = ws.bodyEl.querySelector('#prot-strength')
    const misEl = ws.bodyEl.querySelector('#prot-mismatch')

    const refreshPwFeedback = () => {
      strEl.innerHTML = !password
        ? ''
        : password.length < 6
          ? '<span style="color:var(--rose);">Weak</span>'
          : password.length < 10
            ? '<span style="color:var(--amber-text);">Moderate</span>'
            : '<span style="color:var(--emerald);">Strong</span>'
      misEl.style.display = confirm && confirm !== password ? 'block' : 'none'
      updateButtonState()
    }

    pwEl.addEventListener('input', () => {
      password = pwEl.value
      ws.setResult('', null)
      refreshPwFeedback()
    })
    cfEl.addEventListener('input', () => {
      confirm = cfEl.value
      ws.setResult('', null)
      refreshPwFeedback()
    })
    ws.bodyEl.querySelector('#prot-toggle').addEventListener('click', () => {
      showPw = !showPw
      render()
    })
  }

  const handleSelect = async (fileList) => {
    ws.setError('')
    ws.setResult('', null)
    const { valid, error } = validateFiles(fileList, {
      allowedExtensions: ['.pdf'],
      maxFileSizeMB: 50,
      maxFiles: 1,
    })
    if (error) return ws.setError(error)
    file = valid[0]
    pageCount = null
    inspecting = true
    render()
    try {
      const info = await inspectPdf(file, false)
      pageCount = info.page_count
    } catch (err) {
      ws.setError(err.message)
      file = null
    } finally {
      inspecting = false
      render()
    }
  }

  ws.clearBtn.addEventListener('click', () => {
    file = null
    pageCount = null
    password = ''
    confirm = ''
    ws.setError('')
    ws.setResult('', null)
    render()
  })

  ws.processBtn.addEventListener('click', async () => {
    if (!file) return
    if (!password) return ws.setError('Please enter a password to encrypt the PDF.')
    if (password !== confirm) return ws.setError('Passwords do not match.')
    ws.setError('')
    ws.setResult('', null)
    ws.setProcessing(true, 15)
    try {
      const res = await protectPdf(file, password, (pct) => ws.updateProgress(pct))
      ws.setResult('Your PDF is now encrypted with AES-256 password protection.', res)
    } catch (err) {
      ws.setError(err.message)
    } finally {
      ws.setProcessing(false)
      updateButtonState()
    }
  })

  render()
}
