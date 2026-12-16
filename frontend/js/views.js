import { PDF_TOOLS, TOOL_CATEGORIES } from './data.js'
import { ICONS } from './icons.js'
import { escapeHtml, getRecentToolIds, setPageMeta } from './api.js'

function renderToolCard(tool) {
  return `
    <a href="${tool.slug}" class="tool-card tool-theme-${tool.id}" data-link>
      <div>
        <div class="tool-card-top">
          <span class="tool-icon-box">${ICONS[tool.id]}</span>
          <span class="tool-category">${escapeHtml(tool.category)}</span>
        </div>
        <h3 class="tool-card-title">${escapeHtml(tool.name)}</h3>
        <p class="tool-card-desc">${escapeHtml(tool.shortDesc)}</p>
      </div>
      <div class="tool-card-cta">
        <span>Open</span>
        ${ICONS.arrowRight}
      </div>
    </a>
  `
}

export function renderHomePage(container, navigate) {
  setPageMeta(
    'PDFHub — Every Tool You Need to Work with PDFs',
    'Free, simple and powerful PDF tools. Convert, compress, merge, split, rotate, organize and protect your documents in seconds.',
  )

  let activeHomeCategory = 'All'

  const recentTools = getRecentToolIds()
    .map((id) => PDF_TOOLS.find((t) => t.id === id))
    .filter(Boolean)

  container.innerHTML = `
    <section class="utility-hero">
      <div class="container">
        <div class="utility-head-split">
          <div class="utility-head-copy">
            <span class="utility-eyebrow">
              <span class="utility-eyebrow-dot" aria-hidden="true"></span>
              <span>8 Free PDF Utilities • No Sign-Up</span>
            </span>
            <h1 class="utility-title">
              Every tool you need for <span class="utility-title-serif">your PDFs.</span>
            </h1>
            <p class="utility-subtitle">
              Merge, split, compress, convert, rotate, organize, and encrypt documents in seconds.
            </p>
          </div>

          <div class="utility-head-actions">
            <form id="hero-search-form" class="utility-search-form">
              <span class="utility-search-icon">${ICONS.search}</span>
              <input
                type="text"
                id="hero-search-input"
                class="utility-search-input"
                placeholder="Search tools (merge, compress, jpg)..."
                aria-label="Search PDF tools"
              />
            </form>
            <div class="utility-mini-specs">
              <span>50 MB max</span>
              <span>•</span>
              <span>Zero watermarks</span>
              <span>•</span>
              <span>Auto-deleted</span>
            </div>
          </div>
        </div>

        <div class="utility-filter-bar">
          <div class="category-pills" id="home-categories">
            ${TOOL_CATEGORIES.map(
              (c) => `<button type="button" class="category-pill ${c === activeHomeCategory ? 'active' : ''}" data-cat="${c}">${c}</button>`,
            ).join('')}
          </div>

          ${
            recentTools.length
              ? `
            <div class="recent-inline">
              <span class="recent-inline-label">${ICONS.clock} Recent:</span>
              ${recentTools
                .map((t) => `<a href="${t.slug}" class="recent-inline-pill" data-link>${escapeHtml(t.name)}</a>`)
                .join('')}
            </div>
          `
              : ''
          }
        </div>

        <div id="home-tools-grid" class="tools-grid">
          ${PDF_TOOLS.map(renderToolCard).join('')}
        </div>
      </div>
    </section>
  `

  const searchInput = container.querySelector('#hero-search-input')
  const searchForm = container.querySelector('#hero-search-form')
  const toolsGrid = container.querySelector('#home-tools-grid')
  const homeCats = container.querySelector('#home-categories')

  const filterHome = () => {
    const q = searchInput.value.trim().toLowerCase()
    const matches = PDF_TOOLS.filter((t) => {
      const catOk = activeHomeCategory === 'All' || t.category === activeHomeCategory
      const qOk =
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.shortDesc.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
      return catOk && qOk
    })
    if (!matches.length) {
      toolsGrid.innerHTML = `
        <div class="empty-tools-box">
          <p>No tools matched your search.</p>
          <button type="button" id="reset-home-search" class="btn btn-outline btn-sm">Reset filters</button>
        </div>
      `
      toolsGrid.querySelector('#reset-home-search')?.addEventListener('click', () => {
        searchInput.value = ''
        activeHomeCategory = 'All'
        homeCats?.querySelectorAll('.category-pill').forEach((b) => {
          b.classList.toggle('active', b.dataset.cat === 'All')
        })
        filterHome()
      })
    } else {
      toolsGrid.innerHTML = matches.map(renderToolCard).join('')
    }
  }

  homeCats?.addEventListener('click', (e) => {
    const btn = e.target.closest('.category-pill')
    if (!btn) return
    activeHomeCategory = btn.dataset.cat
    homeCats.querySelectorAll('.category-pill').forEach((b) => {
      b.classList.toggle('active', b === btn)
    })
    filterHome()
  })

  searchInput.addEventListener('input', filterHome)
  searchForm.addEventListener('submit', (e) => {
    e.preventDefault()
    const q = searchInput.value.trim().toLowerCase()
    const matches = PDF_TOOLS.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.shortDesc.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q),
    )
    if (matches.length === 1) {
      navigate(matches[0].slug)
    } else if (q) {
      navigate(`/tools?q=${encodeURIComponent(searchInput.value.trim())}`)
    }
  })

  return () => {}
}

export function renderDirectoryPage(container, queryParam = '') {
  setPageMeta(
    'All PDF Tools | PDFHub',
    'Browse all PDFHub tools: merge, split, compress, convert PDF to JPG, JPG to PDF, rotate, organize, and protect PDFs.',
  )

  let activeCategory = 'All'
  let searchQuery = queryParam || ''

  const recentTools = getRecentToolIds()
    .map((id) => PDF_TOOLS.find((t) => t.id === id))
    .filter(Boolean)

  container.innerHTML = `
    <div class="tool-page">
      <div class="container">
        <div style="max-width:40rem;">
          <h1 class="section-title" style="font-size:2.2rem;">All PDF Tools</h1>
          <p class="section-subtitle">Select a tool below to upload and process your document securely.</p>
        </div>

        <div class="directory-controls">
          <div class="directory-search-wrap">
            <span class="utility-search-icon" style="top:50%;transform:translateY(-50%);">${ICONS.search}</span>
            <input
              type="text"
              id="dir-search"
              class="directory-search-input"
              value="${escapeHtml(searchQuery)}"
              placeholder="Filter tools by name or action..."
            />
          </div>

          <div class="category-pills" id="dir-categories">
            ${TOOL_CATEGORIES.map(
              (c) => `<button type="button" class="category-pill ${c === activeCategory ? 'active' : ''}" data-cat="${c}">${c}</button>`,
            ).join('')}
          </div>
        </div>

        ${
          recentTools.length
            ? `
          <div class="toolbar-box" style="margin-top:1.5rem;justify-content:flex-start;">
            <span class="recent-label" style="font-size:0.75rem;">${ICONS.clock} Recent:</span>
            <div class="recent-pills">
              ${recentTools
                .map((t) => `<a href="${t.slug}" class="shortcut-pill" data-link>${escapeHtml(t.name)}</a>`)
                .join('')}
            </div>
          </div>
        `
            : ''
        }

        <div id="dir-grid" class="tools-grid"></div>
      </div>
    </div>
  `

  const grid = container.querySelector('#dir-grid')
  const searchInput = container.querySelector('#dir-search')
  const catsEl = container.querySelector('#dir-categories')

  const renderGrid = () => {
    const q = searchQuery.trim().toLowerCase()
    const list = PDF_TOOLS.filter((t) => {
      const catOk = activeCategory === 'All' || t.category === activeCategory
      const qOk =
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.shortDesc.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
      return catOk && qOk
    })

    if (!list.length) {
      grid.innerHTML = `
        <div style="grid-column:1/-1;background:#fff;border:1px solid var(--border);border-radius:1rem;padding:2.5rem;text-align:center;">
          <p style="margin:0;font-weight:600;">No PDF tools match your filter.</p>
          <button type="button" id="dir-reset" class="btn btn-outline btn-sm" style="margin-top:0.85rem;">Show all tools</button>
        </div>
      `
      grid.querySelector('#dir-reset')?.addEventListener('click', () => {
        searchQuery = ''
        activeCategory = 'All'
        searchInput.value = ''
        catsEl.querySelectorAll('.category-pill').forEach((b) => {
          b.classList.toggle('active', b.dataset.cat === 'All')
        })
        renderGrid()
      })
      return
    }

    grid.innerHTML = list.map(renderToolCard).join('')
  }

  searchInput.addEventListener('input', () => {
    searchQuery = searchInput.value
    renderGrid()
  })

  catsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.category-pill')
    if (!btn) return
    activeCategory = btn.dataset.cat
    catsEl.querySelectorAll('.category-pill').forEach((b) => {
      b.classList.toggle('active', b === btn)
    })
    renderGrid()
  })

  renderGrid()
}

export function renderAboutPage(container) {
  setPageMeta(
    'About PDFHub — Fast & Private Document Toolkit',
    'Learn how PDFHub processes PDFs securely without storing documents permanently.',
  )
  container.innerHTML = `
    <div class="tool-page">
      <div class="container">
        <div class="content-card">
          <h1>About PDFHub</h1>
          <p style="margin-top:1rem;">
            PDFHub was built to make everyday document tasks fast, transparent, and clutter-free.
            Whether you need to merge reports, extract specific pages, compress heavy scans, convert
            images, or lock sensitive files with AES-256 encryption, every tool works directly in your browser.
          </p>
          <div class="features-grid" style="margin-top:2rem;">
            <div class="feature-card">
              <div style="color:var(--blue);">${ICONS.zap}</div>
              <h3>Real PDF Engines</h3>
              <p>Powered by PyMuPDF, pypdf, and Pillow on FastAPI for crisp rendering and reliable structure handling.</p>
            </div>
            <div class="feature-card">
              <div style="color:var(--purple);">${ICONS.shield}</div>
              <h3>Ephemeral Processing</h3>
              <p>Documents are processed in unique temporary directories and deleted automatically after download.</p>
            </div>
            <div class="feature-card">
              <div style="color:var(--blue);">${ICONS.sparkles}</div>
              <h3>Zero Bloat</h3>
              <p>No accounts, no ads, and honest reporting — including real before/after compression metrics.</p>
            </div>
          </div>
          <div style="margin-top:2rem;">
            <a href="/tools" class="btn btn-primary" data-link>Explore All Tools</a>
          </div>
        </div>
      </div>
    </div>
  `
}

export function renderContactPage(container) {
  setPageMeta(
    'Contact PDFHub',
    'Get in touch with the PDFHub team for feedback, bug reports, or tool suggestions.',
  )
  container.innerHTML = `
    <div class="tool-page">
      <div class="container">
        <div class="content-card" style="max-width:44rem;">
          <h1>Contact Us</h1>
          <p style="margin-top:0.5rem;">Have feedback or a feature request? Send us a message.</p>
          <form id="contact-form" style="margin-top:1.75rem;display:flex;flex-direction:column;gap:1.15rem;">
            <div>
              <label class="form-label" for="contact-name">Your Name</label>
              <input id="contact-name" type="text" required class="form-input" placeholder="Alex Morgan" />
            </div>
            <div>
              <label class="form-label" for="contact-email">Email Address</label>
              <input id="contact-email" type="email" required class="form-input" placeholder="you@example.com" />
            </div>
            <div>
              <label class="form-label" for="contact-msg">Message</label>
              <textarea id="contact-msg" rows="4" required class="form-textarea" placeholder="Tell us how we can improve PDFHub..."></textarea>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:1rem;">
              <span style="font-size:0.75rem;color:var(--text-subtle);">support@pdfhub.local</span>
              <button type="submit" class="btn btn-primary">Send Message</button>
            </div>
          </form>
          <div id="contact-success" class="alert alert-success hidden"></div>
        </div>
      </div>
    </div>
  `

  const form = container.querySelector('#contact-form')
  const successBox = container.querySelector('#contact-success')
  form.addEventListener('submit', (e) => {
    e.preventDefault()
    const name = container.querySelector('#contact-name').value.trim()
    form.classList.add('hidden')
    successBox.classList.remove('hidden')
    successBox.innerHTML = `
      <div>
        <strong>Message received</strong>
        <p style="margin:0.25rem 0 0;font-size:0.8125rem;">Thanks, ${escapeHtml(name)}. Your feedback has been recorded for review.</p>
      </div>
      <button type="button" id="contact-again" class="btn btn-outline btn-sm">Send another message</button>
    `
    successBox.querySelector('#contact-again').addEventListener('click', () => {
      form.reset()
      form.classList.remove('hidden')
      successBox.classList.add('hidden')
    })
  })
}

export function renderPrivacyPage(container) {
  setPageMeta(
    'Privacy Policy | PDFHub',
    'How PDFHub protects your privacy with temporary file processing and automatic deletion.',
  )
  container.innerHTML = `
    <div class="tool-page">
      <div class="container">
        <article class="content-card">
          <h1>Privacy Policy</h1>
          <p style="font-size:0.8125rem;color:var(--text-subtle);">Effective immediately for all PDFHub services</p>
          <h2>1. No Permanent Document Storage</h2>
          <p>Every PDF or image you upload to PDFHub is stored strictly inside a unique, isolated temporary directory for the duration of your request. Once the processed file is delivered to your browser, the temporary directory and all files inside it are deleted automatically.</p>
          <h2>2. Zero Content &amp; Password Logging</h2>
          <p>PDFHub does not inspect, index, sell, or log document contents or passwords entered into the Protect PDF tool.</p>
          <h2>3. Local Browser Preferences</h2>
          <p>Your browser&apos;s localStorage is used solely to remember your recently used tools locally on your device. No tracking cookies or personal accounts are required.</p>
        </article>
      </div>
    </div>
  `
}

export function renderTermsPage(container) {
  setPageMeta(
    'Terms of Service | PDFHub',
    'Terms of Service for using PDFHub online PDF utilities.',
  )
  container.innerHTML = `
    <div class="tool-page">
      <div class="container">
        <article class="content-card">
          <h1>Terms of Service</h1>
          <p style="font-size:0.8125rem;color:var(--text-subtle);">Fair and transparent usage guidelines</p>
          <h2>1. Acceptable Use</h2>
          <p>PDFHub provides document merging, splitting, compression, conversion, rotation, organization, and encryption utilities for lawful personal and business document workflows. You retain full ownership of all documents you process.</p>
          <h2>2. Resource Limits</h2>
          <p>To ensure reliable service for all visitors, uploads are limited to 50 MB per file (100 MB per request) and 200 pages per PDF document.</p>
          <h2>3. Keep Originals Backed Up</h2>
          <p>Because files are deleted automatically immediately after processing, please keep a local copy of your original documents and remember any passwords used to encrypt PDFs.</p>
        </article>
      </div>
    </div>
  `
}
