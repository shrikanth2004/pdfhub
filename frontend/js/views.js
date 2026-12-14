import { FAQS, PDF_TOOLS, TOOL_CATEGORIES } from './data.js'
import { ICONS } from './icons.js'
import { escapeHtml, getRecentToolIds, setPageMeta } from './api.js'

function renderToolCard(tool) {
  return `
    <a href="${tool.slug}" class="tool-card" data-link>
      <div>
        <div class="tool-card-top">
          <span class="tool-icon-box ${tool.accent}">${ICONS[tool.id]}</span>
          <span class="tool-category">${escapeHtml(tool.category)}</span>
        </div>
        <h3 class="tool-card-title">${escapeHtml(tool.name)}</h3>
        <p class="tool-card-desc">${escapeHtml(tool.shortDesc)}</p>
      </div>
      <div class="tool-card-cta">
        <span>Open tool</span>
        ${ICONS.arrowRight}
      </div>
    </a>
  `
}

const SHOWCASE_HIGHLIGHTS = {
  merge: ['Multiple PDFs', 'Drag & Drop Order', 'Uniform Page Size'],
  split: ['Live Page Count', 'Custom Ranges', 'Single PDF or ZIP'],
  compress: ['Low / Medium / High', 'Honest Byte Stats', 'Keeps Text Crisp'],
  'pdf-to-jpg': ['Page Previews', '100–200 DPI', 'JPG or ZIP Export'],
  'jpg-to-pdf': ['JPG & PNG Support', 'Reorder Pages', 'Clean Multi-Page PDF'],
  rotate: ['Live Rotation Preview', '90° / 180° / 270°', 'Selected or All Pages'],
  organize: ['Page Thumbnails', 'Drag-and-Drop Sort', 'Delete Pages'],
  protect: ['AES-256 Encryption', 'Strength Meter', 'Zero Password Logs'],
}

function renderHeroShowcaseShell() {
  return `
    <div class="hero-showcase-wrap">
      <div class="hero-showcase-glow" aria-hidden="true"></div>
      <div class="hero-showcase-card" id="hero-showcase-card">
        <div class="showcase-topbar">
          <div class="showcase-dots-mac" aria-hidden="true"><span></span><span></span><span></span></div>
          <span class="showcase-counter-pill" id="showcase-counter">1 / ${PDF_TOOLS.length} • Tool Preview</span>
        </div>
        <div id="showcase-slide-host"></div>
        <div class="showcase-footer">
          <div class="showcase-indicators" id="showcase-indicators">
            ${PDF_TOOLS.map(
              (t, idx) =>
                `<button type="button" class="showcase-dot ${idx === 0 ? 'active' : ''}" data-slide="${idx}" aria-label="Show ${escapeHtml(t.name)}"></button>`,
            ).join('')}
          </div>
          <div class="showcase-nav-btns">
            <button type="button" class="icon-btn" id="showcase-prev" aria-label="Previous tool">${ICONS.arrowLeft}</button>
            <button type="button" class="icon-btn" id="showcase-next" aria-label="Next tool">${ICONS.arrowRight}</button>
          </div>
        </div>
      </div>
    </div>
  `
}

function mountHeroShowcase(container) {
  const cardEl = container.querySelector('#hero-showcase-card')
  const slideHost = container.querySelector('#showcase-slide-host')
  const counterEl = container.querySelector('#showcase-counter')
  const indicatorsEl = container.querySelector('#showcase-indicators')
  const prevBtn = container.querySelector('#showcase-prev')
  const nextBtn = container.querySelector('#showcase-next')

  if (!cardEl || !slideHost) return () => {}

  let activeIdx = 0
  let paused = false

  const renderSlide = (idx) => {
    activeIdx = (idx + PDF_TOOLS.length) % PDF_TOOLS.length
    const tool = PDF_TOOLS[activeIdx]
    const tags = SHOWCASE_HIGHLIGHTS[tool.id] || []

    counterEl.textContent = `${activeIdx + 1} / ${PDF_TOOLS.length} • ${tool.category}`
    slideHost.innerHTML = `
      <div class="showcase-slide">
        <div class="showcase-slide-head">
          <span class="tool-icon-box ${tool.accent}">${ICONS[tool.id]}</span>
          <span class="tool-category">${escapeHtml(tool.category)}</span>
        </div>
        <h3 class="showcase-title">${escapeHtml(tool.name)}</h3>
        <p class="showcase-desc">${escapeHtml(tool.shortDesc)}</p>
        <div class="showcase-highlights">
          ${tags
            .map(
              (tag) =>
                `<span class="showcase-chip"><span class="showcase-chip-dot" style="background:${
                  tool.accent === 'purple' ? 'var(--purple)' : 'var(--blue)'
                };"></span>${escapeHtml(tag)}</span>`,
            )
            .join('')}
        </div>
        <div class="showcase-action-row">
          <a href="${tool.slug}" class="btn btn-gradient btn-sm" data-link>
            <span>Try ${escapeHtml(tool.name)}</span>
            ${ICONS.arrowRight}
          </a>
          <span style="font-size:0.72rem;color:var(--text-subtle);font-weight:500;">
            ${paused ? 'Paused' : 'Auto-rotating • 2s'}
          </span>
        </div>
      </div>
    `

    indicatorsEl.querySelectorAll('.showcase-dot').forEach((dot, i) => {
      dot.classList.toggle('active', i === activeIdx)
    })
  }

  indicatorsEl.addEventListener('click', (e) => {
    const dot = e.target.closest('[data-slide]')
    if (!dot) return
    renderSlide(Number(dot.dataset.slide))
  })

  prevBtn.addEventListener('click', () => renderSlide(activeIdx - 1))
  nextBtn.addEventListener('click', () => renderSlide(activeIdx + 1))

  cardEl.addEventListener('mouseenter', () => {
    paused = true
    cardEl.classList.add('paused')
    const statusText = slideHost.querySelector('.showcase-action-row span:last-child')
    if (statusText) statusText.textContent = 'Paused'
  })

  cardEl.addEventListener('mouseleave', () => {
    paused = false
    cardEl.classList.remove('paused')
    const statusText = slideHost.querySelector('.showcase-action-row span:last-child')
    if (statusText) statusText.textContent = 'Auto-rotating • 2s'
  })

  renderSlide(0)

  let timerId = null
  const startTimer = () => {
    if (timerId !== null) window.clearInterval(timerId)
    timerId = window.setInterval(() => {
      if (!paused) {
        renderSlide(activeIdx + 1)
      }
    }, 2000)
  }

  indicatorsEl.addEventListener('click', () => startTimer())
  prevBtn.addEventListener('click', () => startTimer())
  nextBtn.addEventListener('click', () => startTimer())

  startTimer()

  return () => {
    if (timerId !== null) window.clearInterval(timerId)
  }
}

export function renderHomePage(container, navigate) {
  setPageMeta(
    'PDFHub — Everything You Need to Work with PDFs',
    'Free, simple and powerful PDF tools. Convert, compress, merge, split, rotate, organize and protect your documents in seconds.',
  )

  let activeHomeCategory = 'All'

  const recentTools = getRecentToolIds()
    .map((id) => PDF_TOOLS.find((t) => t.id === id))
    .filter(Boolean)

  container.innerHTML = `
    <section class="hero">
      <div class="container hero-grid">
        <div>
          <span class="hero-badge">
            <span class="hero-badge-dot" aria-hidden="true"></span>
            <span>All-in-One Online PDF Toolkit</span>
          </span>
          <h1 class="hero-title">
            Everything You Need to Work with <span class="text-gradient">PDFs</span>
          </h1>
          <p class="hero-subtitle">
            Free, simple and powerful PDF tools. Convert, compress, merge and manage your documents in seconds.
          </p>

          <form id="hero-search-form" class="hero-search-form">
            <span class="hero-search-icon">${ICONS.search}</span>
            <input
              type="text"
              id="hero-search-input"
              class="hero-search-input"
              placeholder="Search PDF tools (e.g. merge, compress, protect)..."
              aria-label="Search PDF tools"
            />
            <button type="submit" class="btn btn-primary hero-search-btn">Find Tool</button>
          </form>

          <div class="hero-shortcuts">
            <span class="shortcut-label">Popular:</span>
            ${PDF_TOOLS.slice(0, 5)
              .map((t) => `<a href="${t.slug}" class="shortcut-pill" data-link>${escapeHtml(t.name)}</a>`)
              .join('')}
          </div>

          <div class="hero-trust-strip">
            <span class="hero-trust-item"><span class="hero-trust-dot"></span>No Sign-Up Needed</span>
            <span class="hero-trust-item"><span class="hero-trust-dot" style="background:var(--purple);"></span>Zero Watermarks</span>
            <span class="hero-trust-item"><span class="hero-trust-dot" style="background:var(--emerald);"></span>Auto-Deleted Files</span>
          </div>
        </div>

        <div>${renderHeroShowcaseShell()}</div>
      </div>
    </section>

    ${
      recentTools.length
        ? `
      <section class="recent-bar" id="recent-bar">
        <div class="container recent-bar-inner">
          <div class="recent-label">${ICONS.clock}<span>Recently Used Tools</span></div>
          <div class="recent-pills">
            ${recentTools
              .map(
                (t) =>
                  `<a href="${t.slug}" class="recent-pill" data-link><span style="color:#2563eb;display:inline-flex;">${ICONS[t.id]}</span><span>${escapeHtml(t.name)}</span></a>`,
              )
              .join('')}
          </div>
        </div>
      </section>
    `
        : ''
    }

    <section class="section section-soft" id="popular-tools">
      <div class="container">
        <div class="section-header-row">
          <div>
            <h2 class="section-title">Popular PDF Tools</h2>
            <p class="section-subtitle">Everything you need to organize, optimize, convert, and protect your documents.</p>
          </div>
          <a href="/tools" class="link-arrow" data-link>
            <span>View all tools</span>
            ${ICONS.arrowRight}
          </a>
        </div>

        <div class="category-pills" id="home-categories" style="margin-top:1.5rem;">
          ${TOOL_CATEGORIES.map(
            (c) => `<button type="button" class="category-pill ${c === activeHomeCategory ? 'active' : ''}" data-cat="${c}">${c}</button>`,
          ).join('')}
        </div>

        <div id="home-tools-grid" class="tools-grid">
          ${PDF_TOOLS.map(renderToolCard).join('')}
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-center">
          <h2 class="section-title">Why Choose PDFHub?</h2>
          <p class="section-subtitle">Designed like a modern workspace so everyday document tasks feel effortless.</p>
        </div>
        <div class="features-grid">
          <div class="feature-card">
            <div class="feature-icon">${ICONS.zap}</div>
            <h3>Fast &amp; Reliable Processing</h3>
            <p>Powered by high-performance Python PDF engines so merges, splits, and conversions finish in seconds.</p>
          </div>
          <div class="feature-card">
            <div class="feature-icon">${ICONS.protect}</div>
            <h3>Privacy-First Architecture</h3>
            <p>Every upload runs in an isolated temporary directory and is automatically deleted right after download.</p>
          </div>
          <div class="feature-card">
            <div class="feature-icon">${ICONS.sparkles}</div>
            <h3>Clean, No-Signup Workflow</h3>
            <p>Start working immediately with zero accounts, zero watermarks, and zero software installation.</p>
          </div>
        </div>
      </div>
    </section>

    <section class="section section-soft section-bordered">
      <div class="container">
        <div class="section-center">
          <h2 class="section-title">How It Works</h2>
          <p class="section-subtitle">Complete any PDF task in three straightforward steps.</p>
        </div>
        <div class="features-grid">
          <div class="feature-card white">
            <span class="step-badge">Step 01</span>
            <h3>Choose Your PDF Tool</h3>
            <p>Select Merge, Split, Compress, Convert, Rotate, Organize, or Protect from our toolkit.</p>
          </div>
          <div class="feature-card white">
            <span class="step-badge">Step 02</span>
            <h3>Upload &amp; Customize</h3>
            <p>Drag and drop your files, preview pages, reorder thumbnails, or pick your settings.</p>
          </div>
          <div class="feature-card white">
            <span class="step-badge">Step 03</span>
            <h3>Process &amp; Download</h3>
            <p>Click the action button and download your ready-to-share PDF or JPG archive in seconds.</p>
          </div>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-center">
          <h2 class="section-title">Frequently Asked Questions</h2>
          <p class="section-subtitle">Quick answers about privacy, limits, and how PDFHub processes your documents.</p>
        </div>
        <div class="faq-list" id="faq-list">
          ${FAQS.map(
            (item, idx) => `
            <div class="faq-item ${idx === 0 ? 'open' : ''}">
              <button type="button" class="faq-trigger" data-faq-index="${idx}" aria-expanded="${idx === 0}">
                <span>${escapeHtml(item.q)}</span>
                <span class="faq-chevron">${ICONS.chevronDown}</span>
              </button>
              <div class="faq-answer ${idx === 0 ? '' : 'hidden'}">${escapeHtml(item.a)}</div>
            </div>
          `,
          ).join('')}
        </div>
      </div>
    </section>

    <section class="section section-soft" style="padding:3.5rem 0;">
      <div class="container">
        <div class="cta-banner">
          <div>
            <h2>Ready to simplify your PDF workflow?</h2>
            <p>Merge, split, compress, convert, and encrypt documents in seconds — right in your browser.</p>
          </div>
          <div class="cta-actions">
            <a href="/tools/merge-pdf" class="btn btn-gradient" data-link>Merge PDFs Now</a>
            <a href="/tools" class="btn btn-outline" data-link>Explore All Tools</a>
          </div>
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
        <div style="grid-column:1/-1;background:#fff;border:1px solid var(--border);border-radius:1rem;padding:2.5rem;text-align:center;">
          <p style="margin:0;font-weight:600;">No tools matched your filter.</p>
          <button type="button" id="reset-home-search" class="btn btn-outline btn-sm" style="margin-top:0.85rem;">Reset filters</button>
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

  container.querySelector('#faq-list').addEventListener('click', (e) => {
    const trigger = e.target.closest('.faq-trigger')
    if (!trigger) return
    const item = trigger.closest('.faq-item')
    const answer = item.querySelector('.faq-answer')
    const isOpen = item.classList.contains('open')
    container.querySelectorAll('.faq-item').forEach((el) => {
      el.classList.remove('open')
      el.querySelector('.faq-answer').classList.add('hidden')
      el.querySelector('.faq-trigger').setAttribute('aria-expanded', 'false')
    })
    if (!isOpen) {
      item.classList.add('open')
      answer.classList.remove('hidden')
      trigger.setAttribute('aria-expanded', 'true')
    }
  })

  return mountHeroShowcase(container)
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
            <span class="hero-search-icon" style="top:50%;transform:translateY(-50%);">${ICONS.search}</span>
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
