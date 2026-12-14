export const PDF_TOOLS = [
  {
    id: 'merge',
    slug: '/tools/merge-pdf',
    name: 'Merge PDF',
    shortDesc: 'Combine multiple PDF documents into a single, neatly ordered file.',
    longDesc:
      'Upload two or more PDF files, drag or move them into the exact order you want, and merge them into one seamless document.',
    category: 'Organize',
    accent: 'blue',
    seoTitle: 'Merge PDF Online — Combine PDF Files | PDFHub',
    seoDescription:
      'Combine multiple PDF files into one document in your preferred order quickly and securely with PDFHub.',
  },
  {
    id: 'split',
    slug: '/tools/split-pdf',
    name: 'Split PDF',
    shortDesc: 'Extract specific pages or split custom page ranges into separate PDFs.',
    longDesc:
      'Inspect your document page count, enter custom page ranges like 1-3, 5, and extract them into one PDF or separate files.',
    category: 'Organize',
    accent: 'purple',
    seoTitle: 'Split PDF — Extract Pages & Ranges | PDFHub',
    seoDescription:
      'Extract pages or split a PDF into separate documents using custom page ranges on PDFHub.',
  },
  {
    id: 'compress',
    slug: '/tools/compress-pdf',
    name: 'Compress PDF',
    shortDesc: 'Reduce PDF file size with Low, Medium, or High optimization levels.',
    longDesc:
      'Optimize your PDF for sharing and uploads while keeping text crisp. View exact before-and-after file sizes.',
    category: 'Optimize',
    accent: 'blue',
    seoTitle: 'Compress PDF — Reduce PDF File Size | PDFHub',
    seoDescription:
      'Compress PDF documents online with selectable optimization levels and transparent size reporting.',
  },
  {
    id: 'pdf-to-jpg',
    slug: '/tools/pdf-to-jpg',
    name: 'PDF to JPG',
    shortDesc: 'Preview PDF pages and convert selected or all pages into crisp JPGs.',
    longDesc:
      'Preview every page of your PDF, select specific pages or all pages, and export high-quality JPG images or a ZIP archive.',
    category: 'Convert',
    accent: 'purple',
    seoTitle: 'PDF to JPG Converter — Extract Page Images | PDFHub',
    seoDescription:
      'Convert PDF pages into high-resolution JPG images individually or as a ZIP archive.',
  },
  {
    id: 'jpg-to-pdf',
    slug: '/tools/jpg-to-pdf',
    name: 'JPG to PDF',
    shortDesc: 'Turn JPG and PNG images into a clean, multi-page PDF document.',
    longDesc:
      'Upload multiple JPG or PNG images, preview and arrange their sequence, and convert them into one shareable PDF.',
    category: 'Convert',
    accent: 'blue',
    seoTitle: 'JPG & PNG to PDF Converter | PDFHub',
    seoDescription:
      'Convert JPG and PNG images into a single ordered PDF document in seconds.',
  },
  {
    id: 'rotate',
    slug: '/tools/rotate-pdf',
    name: 'Rotate PDF',
    shortDesc: 'Fix sideways or upside-down pages by 90, 180, or 270 degrees.',
    longDesc:
      'Preview page orientations, pick individual pages or the whole document, and rotate cleanly clockwise.',
    category: 'Edit',
    accent: 'purple',
    seoTitle: 'Rotate PDF Pages Online | PDFHub',
    seoDescription:
      'Rotate all or selected PDF pages by 90, 180, or 270 degrees effortlessly.',
  },
  {
    id: 'organize',
    slug: '/tools/organize-pdf',
    name: 'Organize PDF',
    shortDesc: 'Drag and drop page thumbnails to reorder or remove unwanted pages.',
    longDesc:
      'Visually rearrange pages with drag-and-drop thumbnails, delete pages you do not need, and export your updated PDF.',
    category: 'Organize',
    accent: 'blue',
    seoTitle: 'Organize PDF — Reorder & Delete Pages | PDFHub',
    seoDescription:
      'Reorder PDF pages visually via drag-and-drop and delete unwanted pages on PDFHub.',
  },
  {
    id: 'protect',
    slug: '/tools/protect-pdf',
    name: 'Protect PDF',
    shortDesc: 'Secure sensitive PDFs with AES-256 password encryption.',
    longDesc:
      'Add a strong password to lock your PDF before sharing. Passwords are never stored or logged.',
    category: 'Security',
    accent: 'purple',
    seoTitle: 'Protect PDF with Password Encryption | PDFHub',
    seoDescription:
      'Encrypt and password-protect PDF documents securely using AES-256 encryption.',
  },
]

export const TOOL_CATEGORIES = ['All', 'Organize', 'Optimize', 'Convert', 'Edit', 'Security']

export const FAQS = [
  {
    q: 'Is PDFHub free to use without creating an account?',
    a: 'Yes. All 8 tools on PDFHub work immediately in your browser without registration, subscriptions, or watermarks.',
  },
  {
    q: 'Are my uploaded PDF files stored on your servers?',
    a: 'No. Uploaded and processed files are stored only in isolated temporary directories during processing and are automatically deleted immediately after your download completes.',
  },
  {
    q: 'What file size and page limits apply?',
    a: 'Each uploaded file can be up to 50 MB (100 MB combined per request) and PDFs up to 200 pages are supported for fast, reliable processing.',
  },
  {
    q: 'How does Compress PDF report file size reductions?',
    a: 'PDFHub measures the exact byte size before and after optimization. If your PDF is already maximally compressed, we tell you honestly instead of inflating the file or showing fake numbers.',
  },
  {
    q: 'How secure is the Protect PDF tool?',
    a: 'Protect PDF encrypts your document using AES-256 encryption. Your password is never logged or stored anywhere on the server.',
  },
]

export function getToolById(id) {
  return PDF_TOOLS.find((t) => t.id === id)
}

export function getToolBySlug(slug) {
  return PDF_TOOLS.find((t) => t.slug === slug)
}
