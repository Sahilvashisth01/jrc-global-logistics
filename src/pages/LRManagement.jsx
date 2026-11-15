import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  RefreshCw,
  ReceiptText,
  Download,
  Printer,
  Eye,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { jsPDF } from 'jspdf'
import { LOGO_DATA } from '../utils/logoData'

import PageHeader from '../components/common/PageHeader'
import { supabase, isSupabaseConfigured } from '../services/supabase'

const emptyForm = {
  lr_date: new Date().toLocaleDateString('en-CA'),
  party_id: '',
  consignor_name: '',
  consignor_address: '',
  consignee_name: '',
  consignee_address: '',
  material: '',
  vehicle_number: '',
  loading_location: '',
  destination: '',
  quantity_mt: '',
  goods_value: '',
  remarks: '',
  driver_name: '',
  driver_mobile: '',
  eway_bill_number: '',
  invoice_number: '',
  invoice_date: '',
  reference_number: '',
  pickup_type: '',
  delivery_type: '',
  load_type: '',
  payment_status: '',
  distance_km: '',
  transit_days: '',
  consignor_gstin: '',
  consignor_state: '',
  consignor_state_code: '',
  consignee_gstin: '',
  consignee_state: '',
  consignee_state_code: '',
  billing_party_name: '',
  billing_party_address: '',
  billing_party_gstin: '',
  hsn_code: '',
  package_count: '',
  packing_method: '',
  charged_weight_mt: '',
  freight_paid_by: '',
  gst_paid_by: '',
  gst_gta: '',
  transit_insurance: '',
  booked_by: '',
  octroi_paid_by: '',
}



const additionalFieldGroups = [
  {
    title: 'Driver & Shipment References',
    fields: [
      { name: 'driver_name', label: 'Driver Name' },
      { name: 'driver_mobile', label: 'Driver Mobile' },
      { name: 'eway_bill_number', label: 'E-Way Bill Number' },
      { name: 'invoice_number', label: 'Invoice Number' },
      { name: 'invoice_date', label: 'Invoice Date', type: 'date' },
      { name: 'reference_number', label: 'Reference Number' },
    ],
  },
  {
    title: 'Transport Details',
    fields: [
      { name: 'pickup_type', label: 'Pickup Type' },
      { name: 'delivery_type', label: 'Delivery Type' },
      { name: 'load_type', label: 'Load Type' },
      { name: 'payment_status', label: 'Payment Status', required: true },
      { name: 'distance_km', label: 'Distance (KM)', type: 'number', step: '0.01' },
      { name: 'transit_days', label: 'Transit Days', type: 'number', step: '1' },
    ],
  },
  {
    title: 'Consignor & Consignee GST Details',
    fields: [
      { name: 'consignor_gstin', label: 'Consignor GSTIN' },
      { name: 'consignor_state', label: 'Consignor State' },
      { name: 'consignor_state_code', label: 'Consignor State Code' },
      { name: 'consignee_gstin', label: 'Consignee GSTIN' },
      { name: 'consignee_state', label: 'Consignee State' },
      { name: 'consignee_state_code', label: 'Consignee State Code' },
    ],
  },
  {
    title: 'Billing Party',
    fields: [
      { name: 'billing_party_name', label: 'Billing Party Name' },
      { name: 'billing_party_gstin', label: 'Billing Party GSTIN' },
      { name: 'billing_party_address', label: 'Billing Party Address', full: true },
    ],
  },
  {
    title: 'Goods & Weight Details',
    fields: [
      { name: 'hsn_code', label: 'HSN Code' },
      { name: 'package_count', label: 'Packages', type: 'number', step: '1' },
      { name: 'packing_method', label: 'Method of Packing' },
      { name: 'charged_weight_mt', label: 'Charged Weight (MT)', type: 'number', step: '0.001' },
    ],
  },
  {
    title: 'Freight & Responsibility',
    fields: [
      { name: 'freight_paid_by', label: 'Freight Paid By' },
      { name: 'gst_paid_by', label: 'GST Paid By' },
      { name: 'gst_gta', label: 'GST / GTA' },
      { name: 'transit_insurance', label: 'Transit Insurance' },
      { name: 'booked_by', label: 'Booked By' },
      { name: 'octroi_paid_by', label: 'Octroi Paid By' },
    ],
  },
]

const additionalTextFields = [
  'driver_name', 'driver_mobile', 'eway_bill_number', 'invoice_number',
  'reference_number', 'pickup_type', 'delivery_type', 'load_type',
  'payment_status', 'consignor_gstin', 'consignor_state', 'consignor_state_code',
  'consignee_gstin', 'consignee_state', 'consignee_state_code',
  'billing_party_name', 'billing_party_address', 'billing_party_gstin',
  'hsn_code', 'packing_method', 'freight_paid_by', 'gst_paid_by',
  'gst_gta', 'transit_insurance', 'booked_by', 'octroi_paid_by',
]
const additionalNumericFields = [
  'distance_km', 'transit_days', 'package_count', 'charged_weight_mt',
]

function formatDate(value) {
  if (!value) return '—'

  // Database timestamp fields are displayed as calendar dates in the LR form/PDF.
  const dateOnly = String(value).slice(0, 10)
  return new Date(`${dateOnly}T00:00:00`).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function formatCurrency(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(value || 0))
}

function toLocalInputDateTime(value) {
  return value ? String(value).slice(0, 10) : ''
}

// ---------------------------------------------------------------------------
// LR / Consignment Note PDF
// Layout measured from the reference PDF (A4 landscape, all units in points).
// Needs these static files in the /public folder of the project:
//   public/fonts/Roboto-Regular.ttf
//   public/fonts/Roboto-Medium.ttf
//   public/fonts/Roboto-Italic.ttf
//   public/jrc-logo.png
// If they are missing the PDF still works, but falls back to Helvetica ("Rs." instead of the rupee sign).
// ---------------------------------------------------------------------------

const JRC_COMPANY = {
  name: 'JRC GLOBAL LOGISTICS',
  address: '162, Dariba, Rajsamand RJ-313211, Teh. Railmagra, Distt. Rajsamand, Rajasthan - 313211',
  contact: 'State: Rajasthan (Code 08)   ·   Phone: 9896393477   ·   Email: jrcgloballogistics@gmail.com',
  gstin: '08EVLPA0794M1Z3',
  pan: 'EVLPA0794M',
}

const PDF_COLORS = {
  navy: [20, 39, 81],
  text: [30, 41, 59],
  label: [91, 100, 120],
  footer: [122, 130, 150],
  line: [59, 74, 102],
  fill: [238, 243, 251],
  signLine: [148, 163, 184],
  white: [255, 255, 255],
}

// "27-10-2026" style date used on the printed LR.
function formatDMY(value) {
  if (!value) return '—'
  const match = String(value).slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/)
  return match ? `${match[3]}-${match[2]}-${match[1]}` : String(value)
}

// "RJ22GB3376" -> "RJ 22 GB 3376"; anything unusual is printed as typed.
function formatVehicleNumber(value) {
  if (!value) return '—'
  const raw = String(value).toUpperCase().replace(/[\s-]+/g, '')
  const match = raw.match(/^([A-Z]{2})(\d{1,2})([A-Z]{1,3})(\d{1,4})$/)
  return match ? `${match[1]} ${match[2]} ${match[3]} ${match[4]}` : String(value).toUpperCase()
}

let pdfAssetsPromise = null

function bufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer)
  const chunkSize = 0x8000
  let binary = ''
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

async function fetchAsBase64(url) {
  const response = await fetch(url)
  const type = response.headers.get('content-type') || ''
  // A dev server returns index.html (status 200) for files that do not exist.
  if (!response.ok || type.includes('text/html')) throw new Error(`Cannot load ${url}`)
  return bufferToBase64(await response.arrayBuffer())
}

// Loads fonts + logo once and keeps them in memory.
function loadPdfAssets() {
  if (!pdfAssetsPromise) {
    const base = import.meta.env.BASE_URL || '/'
    pdfAssetsPromise = (async () => {
      const assets = { fonts: null, logo: null }

      try {
        const [regular, medium, italic] = await Promise.all([
          fetchAsBase64(`${base}fonts/Roboto-Regular.ttf`),
          fetchAsBase64(`${base}fonts/Roboto-Medium.ttf`),
          fetchAsBase64(`${base}fonts/Roboto-Italic.ttf`),
        ])
        assets.fonts = { regular, medium, italic }
      } catch (error) {
        console.warn('LR PDF: Roboto fonts not found in /public/fonts, using Helvetica.', error)
      }

      assets.logo = LOGO_DATA

      // Do not cache a partial result, so adding the files later works without a reload.
      if (!assets.fonts || !assets.logo) pdfAssetsPromise = null
      return assets
    })()
  }
  return pdfAssetsPromise
}

function registerPdfFonts(doc, fonts) {
  if (!fonts) return false
  try {
    doc.addFileToVFS('Roboto-Regular.ttf', fonts.regular)
    doc.addFont('Roboto-Regular.ttf', 'Roboto', 'normal')
    doc.addFileToVFS('Roboto-Medium.ttf', fonts.medium)
    doc.addFont('Roboto-Medium.ttf', 'Roboto', 'bold') // "bold" slot = Roboto Medium
    doc.addFileToVFS('Roboto-Italic.ttf', fonts.italic)
    doc.addFont('Roboto-Italic.ttf', 'Roboto', 'italic')
    return true
  } catch (error) {
    console.warn('LR PDF: could not register Roboto, using Helvetica.', error)
    return false
  }
}

// Draws the four copies into an existing jsPDF document (unit: 'pt', A4 landscape).
function drawLRCopies(doc, assets, lr, party) {
  const fontsReady = registerPdfFonts(doc, assets?.fonts)
  const FONT = fontsReady ? 'Roboto' : 'helvetica'
  const RUPEE = fontsReady ? '₹' : 'Rs.'
  const C = PDF_COLORS

  const pageWidth = doc.internal.pageSize.getWidth()
  const L = 20.35 // left edge of the table grid
  const R = 821.54 // right edge of the table grid
  const W = R - L
  const PAD = 4.35 // inner cell padding
  const LH = 1.2656 // line-height factor measured from the reference

  const copies = ['CONSIGNOR COPY', 'CONSIGNEE COPY', 'DRIVER COPY', 'OFFICE COPY']

  // ---------- value helpers ----------
  const v = (item) => (item === null || item === undefined || String(item).trim() === '' ? '—' : String(item).trim())
  const num = (item, digits = 3) => Number(item).toLocaleString('en-IN', { maximumFractionDigits: digits })
  const numOrDash = (item, digits = 3) => (item === null || item === undefined || item === '' || Number(item) === 0 ? '—' : num(item, digits))
  const inr = (item) => new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(item || 0))

  // ---------- drawing helpers ----------
  const setFont = (style, size, color) => {
    doc.setFont(FONT, style)
    doc.setFontSize(size)
    doc.setTextColor(...color)
  }
  const textWidth = (str, style, size) => {
    doc.setFont(FONT, style)
    doc.setFontSize(size)
    return doc.getTextWidth(String(str))
  }
  const wrap = (str, style, size, width) => {
    doc.setFont(FONT, style)
    doc.setFontSize(size)
    return doc.splitTextToSize(String(str), width)
  }
  const text = (str, x, y, style, size, color, align = 'left', charSpace = 0) => {
    setFont(style, size, color)
    if (!charSpace) {
      doc.text(String(str), x, y, { align })
      return
    }
    // Letter-spaced text: align by hand so the spacing is part of the width.
    const width = doc.getTextWidth(String(str)) + charSpace * String(str).length
    const left = align === 'center' ? x - width / 2 : align === 'right' ? x - width : x
    doc.text(String(str), left, y, { charSpace })
  }
  // Draws pieces of different weight on one baseline.
  const textRuns = (runs, x, y) => {
    let cursor = x
    runs.forEach(({ str, style, size, color }) => {
      text(str, cursor, y, style, size, color)
      cursor += textWidth(str, style, size)
    })
  }
  const hline = (y) => {
    doc.setDrawColor(...C.line)
    doc.setLineWidth(0.7)
    doc.line(20.0, y, 821.2, y)
  }
  const vline = (x, y1, y2) => {
    doc.setDrawColor(...C.line)
    doc.setLineWidth(0.7)
    doc.line(x, y1 - 0.35, x, y2 + 0.35)
  }
  const grid = (xs, y1, y2) => xs.forEach((x) => vline(x, y1, y2))
  const evenCols = (count) => Array.from({ length: count + 1 }, (_, i) => L + (W / count) * i)

  // baseline of the first value line under a small label
  const valueBase = (top, size) => top + 11.44 + 0.9277 * size
  const labelValueHeight = (size, lines) => 11.44 + 0.9277 * size + (lines - 1) * size * LH + 5.52

  // ---------- column grids ----------
  const cols8 = evenCols(8)
  const cols6 = evenCols(6)
  const cols4 = evenCols(4)
  const cols3 = evenCols(3)
  const goodsCols = [20.35, 53.05, 319.34, 380.04, 444.74, 545.44, 650.14, 728.84, 821.54]

  // ---------- content ----------
  const driverText = lr.driver_name
    ? (lr.driver_mobile ? `${String(lr.driver_name).trim()} · ${String(lr.driver_mobile).trim()}` : String(lr.driver_name).trim())
    : v(lr.driver_mobile)
  const invoiceText = lr.invoice_number
    ? (lr.invoice_date ? `${lr.invoice_number} / ${formatDMY(lr.invoice_date)}` : String(lr.invoice_number))
    : (lr.invoice_date ? formatDMY(lr.invoice_date) : '—')

  const row1 = [
    { label: 'GR / LR NO.', value: v(lr.lr_number), style: 'bold', size: 12, color: C.navy, fit: true },
    { label: 'LR DATE', value: formatDMY(lr.lr_date), style: 'bold', size: 8.8 },
    { label: 'VEHICLE NO.', value: formatVehicleNumber(lr.vehicle_number), style: 'bold', size: 8.8 },
    { label: 'DRIVER', value: driverText, style: 'normal', size: 8.8 },
    { label: 'FROM (LOADING)', value: v(lr.loading_location), style: 'bold', size: 8.8 },
    { label: 'TO (UNLOADING)', value: v(lr.destination), style: 'bold', size: 8.8 },
    { label: 'E-WAY BILL', value: v(lr.eway_bill_number), style: 'normal', size: 8.8 },
    { label: 'INVOICE NO. / DATE', value: invoiceText, style: 'normal', size: 8.8 },
  ]
  const row2 = [
    { label: 'PICK UP', value: v(lr.pickup_type), style: 'normal', size: 8.8 },
    { label: 'DELIVERY', value: v(lr.delivery_type), style: 'normal', size: 8.8 },
    { label: 'LOAD TYPE', value: v(lr.load_type), style: 'normal', size: 8.8 },
    { label: 'PAYMENT STATUS', value: v(lr.payment_status), style: 'bold', size: 8.8 },
    { label: 'DISTANCE', value: lr.distance_km ? `${num(lr.distance_km, 2)} KM` : '—', style: 'normal', size: 8.8 },
    { label: 'TRANSIT DAYS', value: v(lr.transit_days), style: 'normal', size: 8.8 },
    { label: 'C.N. NO.', value: v(lr.lr_number), style: 'normal', size: 8.8 },
    { label: 'REFERENCE NO.', value: v(lr.reference_number), style: 'normal', size: 8.8 },
  ]

  const gstinLine = (gstin, state, code) => {
    const stateText = state
      ? `State: ${String(state).trim()}${code ? ` (${String(code).trim()})` : ''}`
      : (code ? `State Code: ${String(code).trim()}` : '')
    return `${v(gstin)}${stateText ? `   ${stateText}` : ''}`
  }
  const panels = [
    {
      label: 'CONSIGNOR (SENDER)',
      name: v(lr.consignor_name),
      address: v(lr.consignor_address),
      gstin: gstinLine(lr.consignor_gstin, lr.consignor_state, lr.consignor_state_code),
    },
    {
      label: 'CONSIGNEE (RECEIVER)',
      name: v(lr.consignee_name),
      address: v(lr.consignee_address),
      gstin: gstinLine(lr.consignee_gstin, lr.consignee_state, lr.consignee_state_code),
    },
    {
      label: 'BILLING PARTY',
      name: v(lr.billing_party_name || party?.party_name),
      address: v(lr.billing_party_address || party?.billing_address),
      gstin: v(lr.billing_party_gstin || party?.gstin),
    },
  ]

  const remarksLabel = 'Remarks / special instructions: '
  const remarksValue = v(lr.remarks).replace(/\s*\n\s*/g, ' ')
  const remarksFirstWidth = W - PAD * 2 - textWidth(remarksLabel, 'bold', 8)
  const remarksFirst = wrap(remarksValue, 'normal', 8, remarksFirstWidth)
  const remarksRest = remarksFirst.length > 1
    ? wrap(remarksValue.slice(remarksFirst[0].length).trim(), 'normal', 8, W - PAD * 2).slice(0, 2)
    : []

  const declaration = '"Received above shipment along with all the documents in order and in good condition. I/We hereby agree to pay all the charges including octroi & taxes as applicable."'

  // ---------- vertical layout (dynamic row heights) ----------
  const measureRow = (cells, cols, minHeight) => {
    let height = minHeight
    let maxLines = 1
    cells.forEach((cell, index) => {
      const maxWidth = cols[index + 1] - cols[index] - PAD * 2
      if (cell.fit) {
        // Long values such as "JRC/LR/2026-27/0002" shrink (down to 8pt) instead of wrapping.
        const naturalWidth = textWidth(cell.value, cell.style, cell.size)
        if (naturalWidth > maxWidth) cell.size = Math.max(8, (cell.size * maxWidth) / naturalWidth)
      }
      const lines = wrap(cell.value, cell.style, cell.size, maxWidth)
      cell.lines = lines
      maxLines = Math.max(maxLines, lines.length)
      height = Math.max(height, labelValueHeight(cell.size, lines.length))
    })
    return height
  }

  const hdrTop = 16.35
  const hdrBot = 97.26
  const row1H = measureRow(row1, cols8, 36.27)
  const row2H = measureRow(row2, cols8, 25.14)

  const panelWidth = cols3[1] - cols3[0] - PAD * 2
  let partiesH = 61.76
  panels.forEach((panel) => {
    panel.nameLines = wrap(panel.name, 'bold', 9.6, panelWidth)
    panel.addressLines = wrap(panel.address, 'normal', 8, panelWidth).slice(0, 4)
    panel.gstinOffset = 21.57 + (panel.nameLines.length - 1) * 12.15 + 11.66
      + (panel.addressLines.length - 1) * 10.13 + 11.13
    partiesH = Math.max(partiesH, panel.gstinOffset + 5.25)
  })

  const ghH = 16.03
  const totH = 16.79
  const gap = 0.7
  const wtH = 36.46
  const respH = 25.14
  const remH = 15.22 + remarksRest.length * 10.13
  const decH = 14.47
  const sigH = 60.57
  const sigBottomTarget = 566.34

  const yRow1 = hdrBot + row1H
  const yRow2 = yRow1 + row2H
  const yParties = yRow2 + partiesH
  const yGoodsHead = yParties + ghH
  const belowBody = totH + gap + wtH + respH + remH + decH + sigH
  const bodyH = Math.max(60, sigBottomTarget - yGoodsHead - belowBody)
  const yBody = yGoodsHead + bodyH
  const yTotal = yBody + totH
  const yWeightTop = yTotal + gap
  const yWeight = yWeightTop + wtH
  const yResp = yWeight + respH
  const yRemarks = yResp + remH
  const yDecl = yRemarks + decH
  const ySign = yDecl + sigH

  const responsibility = [
    ['FREIGHT PAID BY', lr.freight_paid_by],
    ['GST PAID BY', lr.gst_paid_by],
    ['GST / GTA', lr.gst_gta],
    ['TRANSIT INSURANCE', lr.transit_insurance],
    ['BOOKED BY', lr.booked_by],
    ['OCTROI PAID BY', lr.octroi_paid_by],
  ]
  const signLabels = [
    ['CONSIGNOR / REPRESENTATIVE', 'Name & signature'],
    ['CONSIGNEE', 'Name / signature / rubber stamp'],
    ['DRIVER', 'Name & signature'],
    ['FOR JRC GLOBAL LOGISTICS', 'Name & signature'],
  ]

  const qtyText = `${num(lr.quantity_mt || 0)} MT`
  const packagesText = numOrDash(lr.package_count, 0)
  const valueText = inr(lr.goods_value)

  // ---------- one page ----------
  const drawCopy = (copyName, pageNumber) => {
    if (pageNumber > 1) doc.addPage('a4', 'landscape')

    // fills
    doc.setFillColor(...C.fill)
    doc.rect(610.84, hdrTop, R - 610.84, hdrBot - hdrTop, 'F')
    doc.rect(20.7, yParties + 0.35, R - 20.7, ghH, 'F')
    doc.setFillColor(...C.navy)
    doc.rect(622.19, 57.04, 188, 15.39, 'F')

    // horizontal rules
    ;[hdrTop, hdrBot, yRow1, yRow2, yParties, yGoodsHead, yBody, yTotal, yWeightTop, yWeight, yResp, yRemarks, yDecl, ySign]
      .forEach(hline)

    // vertical rules
    grid([L, 610.84, R], hdrTop, hdrBot)
    grid(cols8, hdrBot, yRow1)
    grid(cols8, yRow1, yRow2)
    grid(cols3, yRow2, yParties)
    grid(goodsCols, yParties, yGoodsHead)
    grid(goodsCols, yGoodsHead, yBody)
    grid([L, 380.04, 444.74, 545.44, 650.14, 728.84, R], yBody, yTotal)
    grid([L, 289.05, R], yWeightTop, yWeight)
    grid(cols6, yWeight, yResp)
    grid([L, R], yResp, yRemarks)
    grid([L, R], yRemarks, yDecl)
    grid(cols4, yDecl, ySign)

    // ----- header -----
    if (assets?.logo) {
      doc.addImage(assets.logo, 'PNG', 29.7, 23.2, 66, 33, 'jrc-logo', 'FAST')
    } else {
      doc.setDrawColor(...C.navy)
      doc.setLineWidth(1.5)
      doc.ellipse(62.7, 39.7, 33, 16.5)
      text('JRC', 62.7, 44.5, 'bold', 15, C.navy, 'center')
    }

    const centerX = 357.6
    text(JRC_COMPANY.name, centerX, 39.97, 'bold', 17, C.navy, 'center', 0.3)
    text(JRC_COMPANY.address, centerX, 56.88, 'normal', 8.8, C.text, 'center')
    text(JRC_COMPANY.contact, centerX, 69.05, 'normal', 8.3, C.text, 'center')

    const idRuns = [
      { str: 'GSTIN: ', style: 'bold', size: 9.5, color: C.navy },
      { str: JRC_COMPANY.gstin, style: 'bold', size: 9.5, color: C.text },
      { str: '      PAN: ', style: 'bold', size: 9.5, color: C.navy },
      { str: JRC_COMPANY.pan, style: 'bold', size: 9.5, color: C.text },
    ]
    const idWidth = idRuns.reduce((sum, run) => sum + textWidth(run.str, run.style, run.size), 0)
    textRuns(idRuns, centerX - idWidth / 2, 83.67)

    const panelCenter = (610.84 + R) / 2
    text('CONSIGNMENT NOTE / NON', panelCenter, 36.41, 'bold', 11, C.navy, 'center')
    text('NEGOTIABLE WAY BILL', panelCenter, 50.33, 'bold', 11, C.navy, 'center')
    text(copyName, panelCenter, 67.39, 'bold', 9, C.white, 'center')
    text('Lorry Receipt / Goods Consignment Note', panelCenter, 81.3, 'normal', 7.4, C.label, 'center')
    text("GOODS ARE CARRIED AT OWNER'S RISK ONLY", panelCenter, 91.11, 'italic', 6.8, C.label, 'center')

    // ----- label-over-value rows -----
    const drawLabelRow = (cells, top) => {
      cells.forEach((cell, index) => {
        const x = cols8[index] + PAD
        text(cell.label, x, top + 8.48, 'bold', 6.4, C.label, 'left', 0.22)
        const base = valueBase(top, cell.size)
        cell.lines.forEach((line, lineIndex) => {
          text(line, x, base + lineIndex * cell.size * LH, cell.style, cell.size, cell.color || C.text)
        })
      })
    }
    drawLabelRow(row1, hdrBot)
    drawLabelRow(row2, yRow1)

    // ----- consignor / consignee / billing -----
    panels.forEach((panel, index) => {
      const x = cols3[index] + PAD
      let base = yRow2 + 9.23
      text(panel.label, x, base, 'bold', 7.2, C.navy, 'left', 0.35)
      base = yRow2 + 21.57
      panel.nameLines.forEach((line, i) => text(line, x, base + i * 12.15, 'bold', 9.6, C.text))
      base += (panel.nameLines.length - 1) * 12.15 + 11.66
      panel.addressLines.forEach((line, i) => text(line, x, base + i * 10.13, 'normal', 8, C.text))
      base += (panel.addressLines.length - 1) * 10.13 + 11.13
      textRuns([
        { str: 'GSTIN: ', style: 'bold', size: 8, color: C.text },
        { str: panel.gstin, style: 'normal', size: 8, color: C.text },
      ], x, base)
    })

    // ----- goods table -----
    const headBase = yParties + 10.37
    const headCells = [
      ['Sr.', 0, 'center'],
      ['Description of goods (said to contain)', 1, 'left'],
      ['HSN', 2, 'left'],
      ['Packages', 3, 'right'],
      ['Method of packing', 4, 'left'],
      ['Invoice no.', 5, 'left'],
      ['Quantity', 6, 'right'],
      [`Value (${RUPEE})`, 7, 'right'],
    ]
    const cellX = (col, align) => {
      const left = goodsCols[col]
      const right = goodsCols[col + 1]
      if (align === 'center') return (left + right) / 2
      return align === 'right' ? right - PAD : left + PAD
    }
    headCells.forEach(([label, col, align]) => {
      text(label, cellX(col, align), headBase, 'bold', 8, C.navy, align)
    })

    const bodyBase = yGoodsHead + 10.92
    const descriptionLines = wrap(v(lr.material), 'normal', 8.6, goodsCols[2] - goodsCols[1] - PAD * 2)
      .slice(0, Math.max(1, Math.floor((bodyH - 6) / (8.6 * LH))))
    const bodyCells = [
      ['1', 0, 'center'],
      [v(lr.hsn_code), 2, 'left'],
      [packagesText, 3, 'right'],
      [v(lr.packing_method), 4, 'left'],
      [v(lr.invoice_number), 5, 'left'],
      [qtyText, 6, 'right'],
      [valueText, 7, 'right'],
    ]
    descriptionLines.forEach((line, i) => text(line, cellX(1, 'left'), bodyBase + i * 8.6 * LH, 'normal', 8.6, C.text))
    bodyCells.forEach(([str, col, align]) => text(str, cellX(col, align), bodyBase, 'normal', 8.6, C.text, align))

    const totalBase = yBody + 10.93
    text('Total', 380.04 - PAD, totalBase, 'bold', 8.6, C.text, 'right')
    text(packagesText, cellX(3, 'right'), totalBase, 'bold', 8.6, C.text, 'right')
    text(valueText, cellX(7, 'right'), totalBase, 'bold', 8.6, C.text, 'right')

    // ----- weight and documents -----
    text('WEIGHT DETAILS', L + PAD, yWeightTop + 9.23, 'bold', 7.2, C.navy, 'left', 0.35)
    text('Charged weight', L + PAD, yWeightTop + 20.68, 'normal', 8, C.label)
    text(
      lr.charged_weight_mt ? `${num(lr.charged_weight_mt)} MT` : '—',
      289.05 - PAD, yWeightTop + 21.05, 'bold', 8.4, C.text, 'right',
    )
    text('DOCUMENTS & UNLOADING', 289.05 + PAD, yWeightTop + 9.23, 'bold', 7.2, C.navy, 'left', 0.35)
    textRuns([
      { str: 'E-Way Bill: ', style: 'bold', size: 8, color: C.text },
      { str: v(lr.eway_bill_number), style: 'normal', size: 8, color: C.text },
    ], 289.05 + PAD, yWeightTop + 20.08)
    textRuns([
      { str: 'Invoice: ', style: 'bold', size: 8, color: C.text },
      { str: v(lr.invoice_number), style: 'normal', size: 8, color: C.text },
    ], 289.05 + PAD, yWeightTop + 31.21)

    // ----- responsibility strip -----
    responsibility.forEach(([label, value], index) => {
      const x = cols6[index] + PAD
      text(label, x, yWeight + 8.49, 'bold', 6.4, C.label, 'left', 0.22)
      text(v(value), x, yWeight + 19.61, 'normal', 8.8, C.text)
    })

    // ----- remarks and declaration -----
    textRuns([
      { str: remarksLabel, style: 'bold', size: 8, color: C.text },
      { str: remarksFirst[0] ?? '—', style: 'normal', size: 8, color: C.text },
    ], L + PAD, yResp + 9.97)
    remarksRest.forEach((line, i) => text(line, L + PAD, yResp + 9.97 + (i + 1) * 10.13, 'normal', 8, C.text))
    text(declaration, L + PAD, yRemarks + 9.42, 'italic', 7.4, C.text)

    // ----- signatures -----
    signLabels.forEach(([label, caption], index) => {
      const x = cols4[index] + PAD
      text(label, x, yDecl + 9.6, 'bold', 7.6, C.navy)
      doc.setDrawColor(...C.signLine)
      doc.setLineWidth(0.5)
      doc.line(x, ySign - 10.9, x + 175, ySign - 10.9)
      text(caption, x, ySign - 4.78, 'normal', 6.6, C.label)
    })

    // ----- footer -----
    text(
      `GR No. ${v(lr.lr_number)} · JRC GLOBAL LOGISTICS · Computer generated consignment note`,
      20, 589.77, 'normal', 7, C.footer,
    )
    text(`Page ${pageNumber} of ${copies.length}`, pageWidth - 20, 589.77, 'normal', 7, C.footer, 'right')
  }

  doc.setProperties({
    title: `LR ${v(lr.lr_number)}`,
    subject: 'Consignment Note',
    author: JRC_COMPANY.name,
  })
  copies.forEach((copy, index) => drawCopy(copy, index + 1))
}

async function createLRPdf(lr, party, shouldPrint = false) {
  const assets = await loadPdfAssets()
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' })
  drawLRCopies(doc, assets, lr, party)

  const safeNumber = String(lr.lr_number || 'LR').replace(/[^a-zA-Z0-9-_]/g, '_')
  if (shouldPrint) {
    const blobUrl = URL.createObjectURL(doc.output('blob'))
    const printWindow = window.open(blobUrl, '_blank')
    if (printWindow) {
      printWindow.onload = () => {
        printWindow.focus()
        printWindow.print()
        setTimeout(() => URL.revokeObjectURL(blobUrl), 60000)
      }
    } else {
      URL.revokeObjectURL(blobUrl)
      toast.error('Please allow pop-ups to print the LR.')
    }
  } else {
    doc.save(`${safeNumber}_FOUR_COPIES.pdf`)
  }
}

function LRManagement() {
  const [records, setRecords] = useState([])
  const [parties, setParties] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [selectedLR, setSelectedLR] = useState(null)
  const [form, setForm] = useState(emptyForm)

  const partyMap = useMemo(() => {
    return Object.fromEntries(
      parties.map((party) => [party.id, party])
    )
  }, [parties])

  const fetchData = useCallback(async () => {
    if (!isSupabaseConfigured) {
      toast.error('Supabase is not configured.')
      setLoading(false)
      return
    }

    setLoading(true)

    try {
      const [lrResult, partyResult] = await Promise.all([
        supabase
          .from('lr_records')
          .select('*')
          .order('created_at', { ascending: false }),

        supabase
          .from('parties')
          .select('id, party_name, billing_address, gstin, state, state_code')
          .order('party_name', { ascending: true }),
      ])

      if (lrResult.error) throw lrResult.error
      if (partyResult.error) throw partyResult.error

      setRecords(lrResult.data || [])
      setParties(partyResult.data || [])
    } catch (error) {
      console.error('LR loading error:', error)
      toast.error(error.message || 'Unable to load LR records.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const filteredRecords = records.filter((lr) => {
    const query = search.trim().toLowerCase()

    if (!query) return true

    return (
      lr.lr_number?.toLowerCase().includes(query) ||
      lr.vehicle_number?.toLowerCase().includes(query) ||
      lr.material?.toLowerCase().includes(query) ||
      lr.destination?.toLowerCase().includes(query) ||
      partyMap[lr.party_id]?.party_name?.toLowerCase().includes(query)
    )
  })

  function openAddModal() {
    setEditingId(null)
    setForm(emptyForm)
    setModalOpen(true)
  }

  function openEditModal(lr) {
    setEditingId(lr.id)

    setForm({
      lr_date: toLocalInputDateTime(lr.lr_date) || '',
      party_id: lr.party_id || '',
      consignor_name: lr.consignor_name || '',
      consignor_address: lr.consignor_address || '',
      consignee_name: lr.consignee_name || '',
      consignee_address: lr.consignee_address || '',
      material: lr.material || '',
      vehicle_number: lr.vehicle_number || '',
      loading_location: lr.loading_location || '',
      destination: lr.destination || '',
      quantity_mt: String(lr.quantity_mt ?? ''),
      goods_value: String(lr.goods_value ?? ''),
      remarks: lr.remarks || '',
      driver_name: lr.driver_name ?? '',
      driver_mobile: lr.driver_mobile ?? '',
      eway_bill_number: lr.eway_bill_number ?? '',
      invoice_number: lr.invoice_number ?? '',
      invoice_date: toLocalInputDateTime(lr.invoice_date) ?? '',
      reference_number: lr.reference_number ?? '',
      pickup_type: lr.pickup_type ?? '',
      delivery_type: lr.delivery_type ?? '',
      load_type: lr.load_type ?? '',
      payment_status: lr.payment_status ?? '',
      distance_km: lr.distance_km ?? '',
      transit_days: lr.transit_days ?? '',
      consignor_gstin: lr.consignor_gstin ?? '',
      consignor_state: lr.consignor_state ?? '',
      consignor_state_code: lr.consignor_state_code ?? '',
      consignee_gstin: lr.consignee_gstin ?? '',
      consignee_state: lr.consignee_state ?? '',
      consignee_state_code: lr.consignee_state_code ?? '',
      billing_party_name: lr.billing_party_name ?? '',
      billing_party_address: lr.billing_party_address ?? '',
      billing_party_gstin: lr.billing_party_gstin ?? '',
      hsn_code: lr.hsn_code ?? '',
      package_count: lr.package_count ?? '',
      packing_method: lr.packing_method ?? '',
      charged_weight_mt: lr.charged_weight_mt ?? '',
      freight_paid_by: lr.freight_paid_by ?? '',
      gst_paid_by: lr.gst_paid_by ?? '',
      gst_gta: lr.gst_gta ?? '',
      transit_insurance: lr.transit_insurance ?? '',
      booked_by: lr.booked_by ?? '',
      octroi_paid_by: lr.octroi_paid_by ?? '',
    })

    setModalOpen(true)
  }

  function closeModal() {
    if (submitting) return

    setModalOpen(false)
    setEditingId(null)
    setForm(emptyForm)
  }

  function handleChange(event) {
    const { name, value } = event.target

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }))
  }

  async function handleSubmit(event) {
    event.preventDefault()

    if (!form.lr_date) { toast.error('LR date is required.'); return }
    if (!form.party_id) {
      toast.error('Please select a party.')
      return
    }

    if (!form.consignor_name.trim() || !form.consignee_name.trim()) {
      toast.error('Consignor and consignee names are required.')
      return
    }

    if (!form.material.trim() || !form.vehicle_number.trim()) {
      toast.error('Material and vehicle number are required.')
      return
    }

    if (!form.loading_location.trim() || !form.destination.trim()) {
      toast.error('Loading location and destination are required.')
      return
    }

    if (!form.payment_status.trim()) {
      toast.error('Payment status is required.')
      return
    }

    const quantity = Number(form.quantity_mt)
    const goodsValue = Number(form.goods_value || 0)

    if (!Number.isFinite(quantity) || quantity <= 0) {
      toast.error('Quantity must be greater than zero.')
      return
    }

    if (!Number.isFinite(goodsValue) || goodsValue < 0) {
      toast.error('Goods value cannot be negative.')
      return
    }

    const payload = {
      lr_date: form.lr_date,
      party_id: form.party_id,
      consignor_name: form.consignor_name.trim() || null,
      consignor_address: form.consignor_address.trim() || null,
      consignee_name: form.consignee_name.trim() || null,
      consignee_address: form.consignee_address.trim() || null,
      material: form.material.trim(),
      vehicle_number: form.vehicle_number.trim().toUpperCase(),
      loading_location: form.loading_location.trim(),
      destination: form.destination.trim(),
      quantity_mt: quantity,
      goods_value: goodsValue,
      remarks: form.remarks.trim() || null,
      driver_name: form.driver_name.trim() || null,
      driver_mobile: form.driver_mobile.trim() || null,
      eway_bill_number: form.eway_bill_number.trim() || null,
      invoice_number: form.invoice_number.trim() || null,
      invoice_date: form.invoice_date.trim() || null,
      reference_number: form.reference_number.trim() || null,
      pickup_type: form.pickup_type.trim() || null,
      delivery_type: form.delivery_type.trim() || null,
      load_type: form.load_type.trim() || null,
      payment_status: form.payment_status.trim() || null,
      distance_km: form.distance_km === '' ? null : Number(form.distance_km),
      transit_days: form.transit_days === '' ? null : Number(form.transit_days),
      consignor_gstin: form.consignor_gstin.trim() || null,
      consignor_state: form.consignor_state.trim() || null,
      consignor_state_code: form.consignor_state_code.trim() || null,
      consignee_gstin: form.consignee_gstin.trim() || null,
      consignee_state: form.consignee_state.trim() || null,
      consignee_state_code: form.consignee_state_code.trim() || null,
      billing_party_name: form.billing_party_name.trim() || null,
      billing_party_address: form.billing_party_address.trim() || null,
      billing_party_gstin: form.billing_party_gstin.trim() || null,
      hsn_code: form.hsn_code.trim() || null,
      package_count: form.package_count === '' ? null : Number(form.package_count),
      packing_method: form.packing_method.trim() || null,
      charged_weight_mt: form.charged_weight_mt === '' ? null : Number(form.charged_weight_mt),
      freight_paid_by: form.freight_paid_by.trim() || null,
      gst_paid_by: form.gst_paid_by.trim() || null,
      gst_gta: form.gst_gta.trim() || null,
      transit_insurance: form.transit_insurance.trim() || null,
      booked_by: form.booked_by.trim() || null,
      octroi_paid_by: form.octroi_paid_by.trim() || null,
    }

    setSubmitting(true)

    try {
      let error

      if (editingId) {
        // Do not update lr_number.
        const result = await supabase
          .from('lr_records')
          .update(payload)
          .eq('id', editingId)

        error = result.error
      } else {
        // LR number is generated by the database trigger.
        const result = await supabase
          .from('lr_records')
          .insert(payload)

        error = result.error
      }

      if (error) throw error

      toast.success(
        editingId
          ? 'LR updated successfully.'
          : 'LR created successfully.'
      )

      closeModal()
      await fetchData()
    } catch (error) {
      console.error('LR save error:', error)
      toast.error(error.message || 'Unable to save LR.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete(lr) {
    const confirmed = window.confirm(
      `Delete LR ${lr.lr_number}?\n\nAn LR linked to an invoice cannot be deleted.`
    )

    if (!confirmed) return

    try {
      // Check whether this LR is already linked to an invoice.
      const { count, error: checkError } = await supabase
        .from('invoice_items')
        .select('id', { count: 'exact', head: true })
        .eq('lr_id', lr.id)

      if (checkError) throw checkError

      if ((count || 0) > 0) {
        toast.error('This LR is linked to an invoice and cannot be deleted.')
        return
      }

      const { error } = await supabase
        .from('lr_records')
        .delete()
        .eq('id', lr.id)

      if (error) throw error

      toast.success('LR deleted successfully.')
      await fetchData()
    } catch (error) {
      console.error('LR deletion error:', error)
      toast.error(error.message || 'Unable to delete LR.')
    }
  }

  async function handleDownload(lr) {
    try {
      await createLRPdf(lr, partyMap[lr.party_id])
    } catch (error) {
      console.error('LR PDF error:', error)
      toast.error('Unable to create the LR PDF.')
    }
  }

  async function handlePrint(lr) {
    try {
      await createLRPdf(lr, partyMap[lr.party_id], true)
    } catch (error) {
      console.error('LR PDF error:', error)
      toast.error('Unable to create the LR PDF.')
    }
  }

  return (
    <div>
      <PageHeader
        title="LR Management"
        description="Create, view, edit and print Lorry Receipts."
        action={
          <button
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#102b50] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#183d6c]"
          >
            <Plus size={18} />
            Create New LR
          </button>
        }
      />

      {/* Summary cards */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Total LRs</p>
          <h2 className="mt-3 text-2xl font-bold text-slate-900">
            {records.length}
          </h2>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Today's LRs</p>
          <h2 className="mt-3 text-2xl font-bold text-slate-900">
            {records.filter(
              (lr) => lr.lr_date === new Date().toLocaleDateString('en-CA')
            ).length}
          </h2>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Total Quantity</p>
          <h2 className="mt-3 text-2xl font-bold text-slate-900">
            {records
              .reduce((sum, lr) => sum + Number(lr.quantity_mt || 0), 0)
              .toLocaleString('en-IN', { maximumFractionDigits: 3 })} MT
          </h2>
        </div>
      </div>

      {/* LR records */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-semibold text-slate-900">Saved LRs</h2>
            <p className="mt-1 text-sm text-slate-500">
              Search and manage your Lorry Receipts.
            </p>
          </div>

          <div className="flex gap-2">
            <div className="relative">
              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search LR, vehicle, party..."
                className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-[#102b50] sm:w-64"
              />
            </div>

            <button
              onClick={fetchData}
              disabled={loading}
              title="Refresh"
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
            >
              <RefreshCw
                size={18}
                className={loading ? 'animate-spin' : ''}
              />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-4 font-semibold">LR Number</th>
                <th className="px-5 py-4 font-semibold">Date</th>
                <th className="px-5 py-4 font-semibold">Party</th>
                <th className="px-5 py-4 font-semibold">Vehicle</th>
                <th className="px-5 py-4 font-semibold">Material</th>
                <th className="px-5 py-4 font-semibold">Destination</th>
                <th className="px-5 py-4 font-semibold">Quantity</th>
                <th className="px-5 py-4 text-right font-semibold">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan="8" className="px-5 py-12 text-center text-slate-500">
                    Loading LR records...
                  </td>
                </tr>
              ) : filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan="8" className="px-5 py-12 text-center text-slate-500">
                    {search
                      ? 'No matching LRs found.'
                      : 'No LRs created yet. Click Create New LR to get started.'}
                  </td>
                </tr>
              ) : (
                filteredRecords.map((lr) => (
                  <tr key={lr.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-5 py-4 font-semibold text-[#102b50]">
                      {lr.lr_number}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                      {formatDate(lr.lr_date)}
                    </td>

                    <td className="min-w-40 px-5 py-4 text-slate-700">
                      {partyMap[lr.party_id]?.party_name || '—'}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                      {lr.vehicle_number}
                    </td>

                    <td className="px-5 py-4 text-slate-600">
                      {lr.material}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                      {lr.destination}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                      {Number(lr.quantity_mt).toLocaleString('en-IN')} MT
                    </td>

                    <td className="whitespace-nowrap px-5 py-4">
                      <div className="flex justify-end gap-1">
                        <button
                          onClick={() => setSelectedLR(lr)}
                          title="View LR"
                          className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
                        >
                          <Eye size={16} />
                        </button>

                        <button
                          onClick={() => openEditModal(lr)}
                          title="Edit LR"
                          className="rounded-lg border border-slate-200 p-2 text-blue-700 hover:bg-blue-50"
                        >
                          <Pencil size={16} />
                        </button>

                        <button
                          onClick={() => handleDownload(lr)}
                          title="Download PDF"
                          className="rounded-lg border border-slate-200 p-2 text-green-700 hover:bg-green-50"
                        >
                          <Download size={16} />
                        </button>

                        <button
                          onClick={() => handlePrint(lr)}
                          title="Print LR"
                          className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100"
                        >
                          <Printer size={16} />
                        </button>

                        <button
                          onClick={() => handleDelete(lr)}
                          title="Delete LR"
                          className="rounded-lg border border-slate-200 p-2 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
          Showing {filteredRecords.length} of {records.length} LRs
        </div>
      </div>

      {/* Create / Edit modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-100 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4">
          <div className="my-auto w-full max-w-3xl rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editingId ? 'Edit Lorry Receipt' : 'Create New Lorry Receipt'}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Enter consignment details. Delivery dates will be recorded during invoice creation.
                </p>
              </div>

              <button
                onClick={closeModal}
                disabled={submitting}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                aria-label="Close form"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6 p-5">
              {/* LR basic details */}
              <section>
                <h3 className="mb-4 text-sm font-semibold text-[#102b50]">
                  LR Information
                </h3>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      LR Number
                    </label>
                    <input
                      value={editingId
                        ? records.find((item) => item.id === editingId)?.lr_number || ''
                        : 'Generated automatically on saving'}
                      readOnly
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-500"
                    />
                  </div>                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      LR Date *
                    </label>
                    <input
                      type="date"
                      name="lr_date"
                      value={form.lr_date}
                      onChange={handleChange}
                      required
                      className="w-full rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Party *
                    </label>
                    <select
                      name="party_id"
                      value={form.party_id}
                      onChange={handleChange}
                      required
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                    >
                      <option value="">Select party</option>
                      {parties.map((party) => (
                        <option key={party.id} value={party.id}>
                          {party.party_name}
                          {party.gstin ? ` — ${party.gstin}` : ''}
                        </option>
                      ))}
                    </select>

                    {parties.length === 0 && (
                      <p className="mt-2 text-xs text-amber-700">
                        Add a party in Party Management before creating an LR.
                      </p>
                    )}
                  </div>
                </div>
              </section>

              {/* Consignor and consignee */}
              <section className="border-t border-slate-100 pt-5">
                <h3 className="mb-4 text-sm font-semibold text-[#102b50]">
                  Consignor & Consignee
                </h3>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Consignor Name *
                    </label>
                    <input
                      name="consignor_name"
                      value={form.consignor_name}
                      onChange={handleChange}
                      required
                      placeholder="Consignor name"
                      className="w-full rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Consignee Name *
                    </label>
                    <input
                      name="consignee_name"
                      value={form.consignee_name}
                      onChange={handleChange}
                      required
                      placeholder="Consignee name"
                      className="w-full rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Consignor Address
                    </label>
                    <textarea
                      name="consignor_address"
                      value={form.consignor_address}
                      onChange={handleChange}
                      rows="3"
                      className="w-full resize-none rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Consignee Address
                    </label>
                    <textarea
                      name="consignee_address"
                      value={form.consignee_address}
                      onChange={handleChange}
                      rows="3"
                      className="w-full resize-none rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                    />
                  </div>
                </div>
              </section>

              {/* Goods and route */}
              <section className="border-t border-slate-100 pt-5">
                <h3 className="mb-4 text-sm font-semibold text-[#102b50]">
                  Goods & Transportation
                </h3>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Material *
                    </label>
                    <input
                      name="material"
                      value={form.material}
                      onChange={handleChange}
                      required
                      placeholder="Material / goods description"
                      className="w-full rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Vehicle Number *
                    </label>
                    <input
                      name="vehicle_number"
                      value={form.vehicle_number}
                      onChange={handleChange}
                      required
                      placeholder="e.g. RJ14AB1234"
                      className="w-full rounded-lg border border-slate-300 px-3 py-3 text-sm uppercase outline-none focus:border-[#102b50]"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Loading Location *
                    </label>
                    <input
                      name="loading_location"
                      value={form.loading_location}
                      onChange={handleChange}
                      required
                      placeholder="Loading city / location"
                      className="w-full rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Destination *
                    </label>
                    <input
                      name="destination"
                      value={form.destination}
                      onChange={handleChange}
                      required
                      placeholder="Destination city / location"
                      className="w-full rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Quantity (MT) *
                    </label>
                    <input
                      type="number"
                      name="quantity_mt"
                      value={form.quantity_mt}
                      onChange={handleChange}
                      min="0.001"
                      step="0.001"
                      required
                      placeholder="Enter quantity in MT"
                      className="w-full rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Goods Value (₹)
                    </label>
                    <input
                      type="number"
                      name="goods_value"
                      value={form.goods_value}
                      onChange={handleChange}
                      min="0"
                      step="0.01"
                      placeholder="Enter goods value"
                      className="w-full rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                    />
                  </div>
                </div>
              </section>

              {/* Additional fields required by the four-copy consignment note */}
              {additionalFieldGroups.map((group) => (
                <section key={group.title} className="border-t border-slate-100 pt-5">
                  <h3 className="mb-4 text-sm font-semibold text-[#102b50]">
                    {group.title}
                  </h3>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {group.fields.map((field) => (
                      <div key={field.name} className={field.full ? 'sm:col-span-2 lg:col-span-3' : ''}>
                        <label className="mb-2 block text-sm font-medium text-slate-700">
                          {field.label}{field.required ? ' *' : ''}
                        </label>
                        {field.name === 'billing_party_address' ? (
                          <textarea
                            name={field.name}
                            value={form[field.name] ?? ''}
                            onChange={handleChange}
                            rows="2"
                            className="w-full resize-none rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                          />
                        ) : field.name === 'payment_status' ? (
                          <select
                            name="payment_status"
                            value={form.payment_status}
                            onChange={handleChange}
                            required
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                          >
                            <option value="">Select payment status</option>
                            <option value="Paid">Paid</option>
                            <option value="To Pay">To Pay</option>
                            <option value="To Be Billed">To Be Billed</option>
                          </select>
                        ) : (
                          <input
                            type={field.type || 'text'}
                            name={field.name}
                            value={form[field.name] ?? ''}
                            onChange={handleChange}
                            required={Boolean(field.required)}
                            step={field.step}
                            min={field.type === 'number' ? '0' : undefined}
                            placeholder={field.label}
                            className="w-full rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              ))}

              {/* Remarks */}
              <section className="border-t border-slate-100 pt-5">
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Remarks
                </label>
                <textarea
                  name="remarks"
                  value={form.remarks}
                  onChange={handleChange}
                  rows="3"
                  placeholder="Additional instructions or remarks"
                  className="w-full resize-none rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                />
              </section>

              <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={submitting}
                  className="rounded-lg border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={submitting || parties.length === 0}
                  className="rounded-lg bg-[#102b50] px-5 py-3 text-sm font-semibold text-white hover:bg-[#183d6c] disabled:opacity-60"
                >
                  {submitting
                    ? 'Saving...'
                    : editingId
                      ? 'Update LR'
                      : 'Save LR'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* LR details modal */}
      {selectedLR && (
        <div className="fixed inset-0 z-100 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4">
          <div className="my-auto w-full max-w-2xl rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {selectedLR.lr_number}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Lorry Receipt Details
                </p>
              </div>

              <button
                onClick={() => setSelectedLR(null)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                aria-label="Close details"
              >
                <X size={20} />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
              {[
                ['Date', formatDate(selectedLR.lr_date)],
                ['Party', partyMap[selectedLR.party_id]?.party_name || '—'],
                ['Consignor', selectedLR.consignor_name || '—'],
                ['Consignee', selectedLR.consignee_name || '—'],
                ['Material', selectedLR.material],
                ['Vehicle', selectedLR.vehicle_number],
                ['Loading Location', selectedLR.loading_location],
                ['Destination', selectedLR.destination],
                ['Quantity', `${selectedLR.quantity_mt} MT`],
                ['Goods Value', formatCurrency(selectedLR.goods_value)],
                ...additionalFieldGroups.flatMap((group) =>
                  group.fields.map((field) => [
                    field.label,
                    field.name === 'invoice_date'
                      ? formatDate(selectedLR[field.name])
                      : selectedLR[field.name] ?? '—',
                  ])
                ),
                ['Remarks', selectedLR.remarks || '—'],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">{label}</p>
                  <p className="mt-1 wrap-break-word text-sm font-medium text-slate-800">
                    {value}
                  </p>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 p-5">
              <button
                onClick={() => handleDownload(selectedLR)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download size={16} />
                Download PDF
              </button>

              <button
                onClick={() => handlePrint(selectedLR)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#102b50] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#183d6c]"
              >
                <Printer size={16} />
                Print LR
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default LRManagement