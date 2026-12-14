import {
  renderAboutPage,
  renderContactPage,
  renderDirectoryPage,
  renderHomePage,
  renderPrivacyPage,
  renderTermsPage,
} from './views.js'
import {
  mountCompressTool,
  mountJpgToPdfTool,
  mountMergeTool,
  mountOrganizeTool,
  mountPdfToJpgTool,
  mountProtectTool,
  mountRotateTool,
  mountSplitTool,
} from './tools.js'

const TOOL_MOUNTERS = {
  '/tools/merge-pdf': mountMergeTool,
  '/tools/split-pdf': mountSplitTool,
  '/tools/compress-pdf': mountCompressTool,
  '/tools/pdf-to-jpg': mountPdfToJpgTool,
  '/tools/jpg-to-pdf': mountJpgToPdfTool,
  '/tools/rotate-pdf': mountRotateTool,
  '/tools/organize-pdf': mountOrganizeTool,
  '/tools/protect-pdf': mountProtectTool,
}

const mainEl = document.getElementById('app-main')
const mobileBtn = document.getElementById('mobile-menu-btn')
const mobileDrawer = document.getElementById('mobile-drawer')
const iconOpen = document.getElementById('mobile-icon-open')
const iconClose = document.getElementById('mobile-icon-close')

document.getElementById('footer-year').textContent = String(new Date().getFullYear())

let currentCleanup = null

function closeMobileMenu() {
  mobileDrawer.classList.add('hidden')
  iconOpen.classList.remove('hidden')
  iconClose.classList.add('hidden')
  mobileBtn.setAttribute('aria-expanded', 'false')
}

mobileBtn.addEventListener('click', () => {
  const isHidden = mobileDrawer.classList.contains('hidden')
  mobileDrawer.classList.toggle('hidden', !isHidden)
  iconOpen.classList.toggle('hidden', isHidden)
  iconClose.classList.toggle('hidden', !isHidden)
  mobileBtn.setAttribute('aria-expanded', String(isHidden))
})

function updateActiveNav(pathname) {
  document.querySelectorAll('.nav-link').forEach((link) => {
    const href = link.getAttribute('href')
    const active =
      href === '/'
        ? pathname === '/'
        : pathname === href || pathname.startsWith(`${href}/`)
    link.classList.toggle('active', active)
  })
}

function renderRoute() {
  if (typeof currentCleanup === 'function') {
    currentCleanup()
    currentCleanup = null
  }

  const url = new URL(window.location.href)
  const path = url.pathname.replace(/\/+$/, '') || '/'
  updateActiveNav(path)

  if (TOOL_MOUNTERS[path]) {
    const cleanup = TOOL_MOUNTERS[path](mainEl)
    if (typeof cleanup === 'function') currentCleanup = cleanup
    window.scrollTo({ top: 0, behavior: 'instant' })
    return
  }

  switch (path) {
    case '/':
      currentCleanup = renderHomePage(mainEl, navigate)
      break
    case '/tools':
      renderDirectoryPage(mainEl, url.searchParams.get('q') || '')
      break
    case '/about':
      renderAboutPage(mainEl)
      break
    case '/contact':
      renderContactPage(mainEl)
      break
    case '/privacy':
      renderPrivacyPage(mainEl)
      break
    case '/terms':
      renderTermsPage(mainEl)
      break
    default:
      currentCleanup = renderHomePage(mainEl, navigate)
      break
  }

  window.scrollTo({ top: 0, behavior: 'instant' })
}

export function navigate(to) {
  closeMobileMenu()
  const targetUrl = new URL(to, window.location.origin)
  if (targetUrl.pathname + targetUrl.search !== window.location.pathname + window.location.search) {
    window.history.pushState({}, '', targetUrl.pathname + targetUrl.search)
  }
  renderRoute()
}

document.addEventListener('click', (e) => {
  const link = e.target.closest('a[data-link]')
  if (!link) return
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  e.preventDefault()
  navigate(link.getAttribute('href'))
})

window.addEventListener('popstate', renderRoute)

renderRoute()
