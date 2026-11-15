import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { LOGO_DATA } from './logoData'

/*
  SETUP
  1. Put Roboto-Regular.ttf and Roboto-Bold.ttf in  public/fonts/
     (needed for the ₹ symbol; without them the PDF falls back to "Rs.")
  2. Create src/utils/logoData.js:   export const LOGO_DATA = 'data:image/png;base64,....'
  3. downloadInvoicePdf() is async -> use `await` in the page handlers.
*/

// true  = detention amount is shown under "Other Charges" (as in the target PDF)
// false = detention amount is shown in its own "Detention" column
const DETENTION_AS_OTHER_CHARGES = true

const COMPANY = {
  name: 'JRC GLOBAL LOGISTICS',
  address: '162, Dariba, Rajsamand RJ-313211, Teh. Railmagra, Distt. Rajsamand, Rajasthan - 313211',
  phone: '9896393477',
  email: 'jrcgloballogistics@gmail.com',
  gstin: '08EVLPA0794M1Z3',
  pan: 'EVLPA0794M',
  sac: '9965',
  accountName: 'JRC GLOBAL LOGISTICS',
  bank: 'AU SMALL FINANCE BANK',
  branch: 'FATEHNAGAR',
  account: '2602224025316901',
  ifsc: 'AUBL0002240',
}

const DARK = [25, 35, 50]
const GRAY = [105, 115, 130]
const LINE = [60, 75, 100]
const NAVY = [16, 43, 80]
const PALE = [230, 236, 245]

/* ---------- helpers ---------- */

const fmt = (v) =>
  (Number(v) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const pad = (n) => String(n).padStart(2, '0')

const parseDate = (v) => {
  if (!v) return null
  const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/)
  if (!m) return null
  return {
    y: +m[1], mo: +m[2], d: +m[3],
    h: m[4] !== undefined ? +m[4] : null,
    mi: m[5] !== undefined ? +m[5] : null,
  }
}

const dateFmt = (v) => {
  const p = parseDate(v)
  return p ? `${pad(p.d)}-${pad(p.mo)}-${p.y}` : '—'
}

const dateTimeFmt = (v) => {
  const p = parseDate(v)
  if (!p) return '—'
  const base = `${pad(p.d)}-${pad(p.mo)}-${p.y}`
  return p.h !== null ? `${base} ${pad(p.h)}:${pad(p.mi)}` : base
}

// UTC maths so the date never shifts by a day (timezone bug in the old code)
const addDays = (v, n) => {
  const p = parseDate(v)
  if (!p) return null
  return new Date(Date.UTC(p.y, p.mo - 1, p.d + n)).toISOString().slice(0, 10)
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

const waitingInfo = (item) => {
  const r = parseDate(item.reporting_date_snapshot)
  const u = parseDate(item.unloading_date_snapshot)
  if (!r || !u) return null

  let waiting
  if (r.h !== null && u.h !== null) {
    const ms = Date.UTC(u.y, u.mo - 1, u.d, u.h, u.mi) - Date.UTC(r.y, r.mo - 1, r.d, r.h, r.mi)
    const hours = Math.max(0, Math.round(ms / 3600000))
    waiting = `${hours} h (${plural(Math.floor(hours / 24), 'day')} ${hours % 24} h)`
  } else {
    const days = Number.isFinite(Number(item.detention_days))
      ? Number(item.detention_days)
      : Math.max(0, Math.round((Date.UTC(u.y, u.mo - 1, u.d) - Date.UTC(r.y, r.mo - 1, r.d)) / 86400000))
    waiting = plural(days, 'day')
  }
  return {
    reporting: dateTimeFmt(item.reporting_date_snapshot),
    unloading: dateTimeFmt(item.unloading_date_snapshot),
    waiting,
  }
}

const words = (num) => {
  const one = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen']
  const ten = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']
  const part = (n) => {
    let s = ''
    if (n >= 100) { s += `${one[Math.floor(n / 100)]} Hundred `; n %= 100 }
    if (n >= 20) { s += `${ten[Math.floor(n / 10)]} `; n %= 10 }
    if (n > 0) s += `${one[n]} `
    return s.trim()
  }
  let n = Math.round(Number(num) || 0)
  if (!n) return 'Zero Rupees Only'
  const chunks = []
  const crore = Math.floor(n / 10000000); n %= 10000000
  const lakh = Math.floor(n / 100000); n %= 100000
  const thousand = Math.floor(n / 1000); n %= 1000
  if (crore) chunks.push(`${part(crore)} Crore`)
  if (lakh) chunks.push(`${part(lakh)} Lakh`)
  if (thousand) chunks.push(`${part(thousand)} Thousand`)
  if (n) chunks.push(part(n))
  return `${chunks.join(' ')} Rupees Only`
}

/* ---------- font loading (needed for the ₹ glyph) ---------- */

let fontCache = null

const bufferToBase64 = (buffer) => {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

const fetchFont = async (url) => {
  const res = await fetch(url)
  const type = res.headers.get('content-type') || ''
  if (!res.ok || type.includes('text/html')) throw new Error(`Font not found: ${url}`)
  return bufferToBase64(await res.arrayBuffer())
}

const loadFonts = async () => {
  if (fontCache) return fontCache
  try {
    const [regular, bold] = await Promise.all([
      fetchFont('/fonts/Roboto-Regular.ttf'),
      fetchFont('/fonts/Roboto-Bold.ttf'),
    ])
    fontCache = { regular, bold }
  } catch (error) {
    console.warn('Roboto fonts could not be loaded, falling back to Helvetica (no ₹ symbol).', error)
    fontCache = {}
  }
  return fontCache
}

/* ---------- main ---------- */

const buildPdf = async (details) => {
  const { invoice, party, items } = details
    const settings = details.companySettings

const company = invoice.status === 'issued'
  ? {
      name: invoice.company_name_snapshot || COMPANY.name,
      address: invoice.company_address_snapshot || COMPANY.address,
      state: invoice.company_state_snapshot || 'Rajasthan',
      state_code: invoice.company_state_code_snapshot || '08',
      phone: invoice.company_phone_snapshot || COMPANY.phone,
      email: invoice.company_email_snapshot || COMPANY.email,
      gstin: invoice.company_gstin_snapshot || COMPANY.gstin,
      pan: invoice.company_pan_snapshot || COMPANY.pan,
      sac: invoice.company_sac_snapshot || COMPANY.sac,
      accountName: invoice.company_bank_account_name_snapshot || COMPANY.accountName,
      bank: invoice.company_bank_name_snapshot || COMPANY.bank,
      branch: invoice.company_bank_branch_snapshot || COMPANY.branch,
      account: invoice.company_bank_account_number_snapshot || COMPANY.account,
      ifsc: invoice.company_bank_ifsc_snapshot || COMPANY.ifsc,
    }
  : {
      name: settings?.company_name ?? COMPANY.name,
      address: settings?.address ?? COMPANY.address,
      state: settings?.state ?? 'Rajasthan',
      state_code: settings?.state_code ?? '08',
      phone: settings?.phone ?? COMPANY.phone,
      email: settings?.email ?? COMPANY.email,
      gstin: settings?.gstin ?? COMPANY.gstin,
      pan: settings?.pan ?? COMPANY.pan,
      sac: settings?.sac ?? COMPANY.sac,
      accountName: settings?.bank_account_name ?? COMPANY.accountName,
      bank: settings?.bank_name ?? COMPANY.bank,
      branch: settings?.bank_branch ?? COMPANY.branch,
      account: settings?.bank_account_number ?? COMPANY.account,
      ifsc: settings?.bank_ifsc ?? COMPANY.ifsc,
    }
  const fonts = await loadFonts()

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  let FONT = 'helvetica'
  let RS = 'Rs.'
  if (fonts.regular && fonts.bold) {
    doc.addFileToVFS('Roboto-Regular.ttf', fonts.regular)
    doc.addFont('Roboto-Regular.ttf', 'Roboto', 'normal')
    doc.addFileToVFS('Roboto-Bold.ttf', fonts.bold)
    doc.addFont('Roboto-Bold.ttf', 'Roboto', 'bold')
    FONT = 'Roboto'
    RS = '₹'
  }

  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const M = 5
  const FRAME_TOP = 5
  const FRAME_H = H - 15
  const BOTTOM_LIMIT = FRAME_TOP + FRAME_H

  const freight = Number(invoice.freight_total || 0)
  const detention = Number(invoice.detention_total || 0)
  const taxable = Number(invoice.taxable_amount || 0)
  const cgst = Number(invoice.cgst_amount || 0)
  const sgst = Number(invoice.sgst_amount || 0)
  const igst = Number(invoice.igst_amount || 0)
  const grand = Number(invoice.grand_total || 0)
  const rounded = Math.round(grand)
  const roundOff = rounded - grand
  const dueDateValue = invoice.due_date || addDays(invoice.invoice_date, 30)

  const setFont = (style = 'normal', size = 8, color = DARK) => {
    doc.setFont(FONT, style)
    doc.setFontSize(size)
    doc.setTextColor(...color)
  }

  // draws [text, bold] segments one after another on one line
  const drawSegments = (x, y, segments, size = 6.5) => {
    let cx = x
    segments.forEach(([text, bold]) => {
      setFont(bold ? 'bold' : 'normal', size, bold ? DARK : GRAY)
      doc.text(text, cx, y)
      cx += doc.getTextWidth(text)
    })
  }

  /* ----- page 1 header ----- */
  const drawHeader = () => {
    // logo (keeps its own aspect ratio so it is never squashed or cropped)
    try {
      const props = doc.getImageProperties(LOGO_DATA)
      const ratio = props.width / props.height
      let lw = 40
      let lh = lw / ratio
      if (lh > 21) { lh = 21; lw = lh * ratio }
      doc.addImage(LOGO_DATA, 'PNG', M + 3, 7.5, lw, lh)
    } catch (error) {
      console.warn('Logo could not be drawn', error)
    }

    setFont('normal', 16, NAVY)
    doc.text(company.name, W / 2, 14, { align: 'center' })
    setFont('normal', 6.8, DARK)
    doc.text(company.address, W / 2, 19.5, { align: 'center' })
    doc.text(
     `State: ${company.state} (Code ${company.state_code})  ·  Phone: ${company.phone}  ·  Email: ${company.email}`,
      W / 2, 23.5, { align: 'center' },
    )
    setFont('bold', 7.5, DARK)
    doc.text(`GSTIN: ${company.gstin}      PAN: ${company.pan}`, W / 2, 28.3, { align: 'center' })

    // invoice strip
    doc.setDrawColor(...LINE)
    doc.setLineWidth(0.2)
    doc.setFillColor(...PALE)
    doc.rect(M, 32, W - 2 * M, 8, 'FD')
    drawSegments(M + 3, 37, [['Invoice No. ', false], [String(invoice.invoice_number || '—'), true]], 7)
    setFont('normal', 13, NAVY)
    doc.text('TAX INVOICE', W / 2, 37.4, { align: 'center' })
    setFont('normal', 7, GRAY)
    doc.text(
      invoice.status === 'issued' ? 'Original for recipient' : 'DRAFT — NOT VALID AS TAX INVOICE',
      W - M - 3, 37, { align: 'right' },
    )

    // field boxes
    const fields = [
      ['INVOICE DATE', dateFmt(invoice.invoice_date), 36],
      ['DUE DATE', dateFmt(dueDateValue), 36],
      ['PLACE OF SUPPLY', `${invoice.place_of_supply_state || party?.state || '—'} (${invoice.place_of_supply_state_code || party?.state_code || '—'})`, 40],
      ['REVERSE CHARGE', 'No', 36],
      ['VENDOR CODE', '—', 28],
      ['SAC', company.sac, 24],
    ]
    let fx = M
    fields.forEach(([label, value, w]) => {
      doc.rect(fx, 40, w, 11)
      setFont('bold', 5.8, GRAY)
      doc.text(label, fx + 2, 44.2)
      setFont('normal', 8.5, DARK)
      doc.text(String(value), fx + 2, 49)
      fx += w
    })

    // bill to
    setFont('bold', 6.5, GRAY)
    doc.text('BILL TO', M + 3, 55.5)
    setFont('normal', 10.5, DARK)
    doc.text(party?.party_name || '—', M + 3, 61)
    setFont('normal', 7, DARK)
    const addr = doc.splitTextToSize(party?.billing_address || '—', W - 2 * M - 8).slice(0, 2)
    doc.text(addr, M + 3, 65.5)
    const gy = 65.5 + addr.length * 3.2 + 0.8
    drawSegments(M + 3, gy, [['GSTIN: ', true], [party?.gstin || 'Unregistered / Not provided', false]], 7)
    drawSegments(M + 3, gy + 3.5, [['State: ', true], [`${party?.state || '—'} (Code ${party?.state_code || '—'})`, false]], 7)
    return gy + 7
  }

  /* ----- table data ----- */
  const COLS = 15
  const columnWidths = [6, 14, 17, 17, 15, 22, 7, 12, 12, 15, 10, 12, 12, 12, 17]
  const rightCols = new Set([7, 8, 9, 10, 11, 12, 13, 14])

  const head = [[
    'Sr.\nNo.', 'Date', 'LR No.', 'Vehicle No.', 'Material', 'Route', 'SAC', 'Weight',
    `Rate\n(${RS})`, `Freight\n(${RS})`, `Loading\n(${RS})`, `Unloading\n(${RS})`,
    `Other\nCharges\n(${RS})`, `Detention\n(${RS})`, `Total\nAmount (${RS})`,
  ]]

  const body = []
  ;(items || []).forEach((item, i) => {
    const lr = item.lr_records || {}
    const f = Number(item.freight_rate || 0)
    const d = Number(item.detention_amount || 0)
    const qty = Number(lr.quantity_mt || 0)
    const other = DETENTION_AS_OTHER_CHARGES ? d : 0
    const det = DETENTION_AS_OTHER_CHARGES ? 0 : d

    body.push([
      String(i + 1),
      dateFmt(lr.lr_date),
      { content: lr.lr_number || '—', styles: { fontStyle: 'bold' } },
      lr.vehicle_number || '—',
      lr.material || '—',
      `${lr.loading_location || '—'} to ${lr.destination || '—'}`,
      company.sac,
      `${qty.toLocaleString('en-IN')} MT`,
      fmt(qty ? f / qty : 0),
      fmt(f),
      '—',
      '—',
      other ? fmt(other) : '—',
      det ? fmt(det) : '—',
      { content: fmt(f + d), styles: { fontStyle: 'bold' } },
    ])

    const info = waitingInfo(item)
    if (info) {
      const infoRow = [{ content: '', colSpan: COLS, styles: { minCellHeight: 9 } }]
      infoRow.info = info
      body.push(infoRow)
    }
  })

  const foot = [[
    { content: 'Total', colSpan: 9, styles: { halign: 'left' } },
    fmt(freight),
    '—',
    '—',
    DETENTION_AS_OTHER_CHARGES && detention ? fmt(detention) : '—',
    !DETENTION_AS_OTHER_CHARGES && detention ? fmt(detention) : '—',
    fmt(freight + detention),
  ]]

  const columnStyles = {}
  columnWidths.forEach((w, i) => {
    columnStyles[i] = {
      cellWidth: w,
      halign: i === 0 || i === 6 ? 'center' : rightCols.has(i) ? 'right' : 'left',
    }
  })

  const startY = drawHeader()

  autoTable(doc, {
    startY,
    head,
    body,
    foot,
    theme: 'grid',
    showHead: 'everyPage',
    showFoot: 'lastPage',
    rowPageBreak: 'avoid',
    margin: { left: M, right: M, top: FRAME_TOP + 3, bottom: 15 },
    styles: {
      font: FONT,
      fontSize: 5.8,
      cellPadding: { top: 1.2, bottom: 1.2, left: 0.9, right: 0.9 },
      lineWidth: 0.12,
      lineColor: [90, 105, 125],
      textColor: DARK,
      valign: 'top',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: PALE, textColor: DARK, fontStyle: 'bold', fontSize: 5.4,
      valign: 'middle', lineColor: [90, 105, 125],
    },
    footStyles: {
      fillColor: [245, 247, 250], textColor: DARK, fontStyle: 'bold', fontSize: 6.3,
      halign: 'right', valign: 'middle',
    },
    columnStyles,
    didParseCell: (data) => {
      if (data.section === 'head') {
        data.cell.styles.halign = rightCols.has(data.column.index) ? 'right' : 'center'
      }
    },
    didDrawCell: (data) => {
      if (data.section !== 'body') return
      const info = data.row.raw && data.row.raw.info
      if (!info || data.column.index !== 0) return
      const x = data.cell.x + 2
      const y = data.cell.y + 3.2
      drawSegments(x, y, [
        ['Reporting: ', false], [info.reporting, true],
        ['      Unloading Completed: ', false], [info.unloading, true],
      ], 6.2)
      drawSegments(x, y + 3.2, [['Waiting: ', false], [info.waiting, true]], 6.2)
    },
  })

  /* ----- totals / bank / declaration ----- */
  let y = doc.lastAutoTable.finalY
  const NEEDED = 96
  if (y + NEEDED > BOTTOM_LIMIT) {
    doc.addPage('a4', 'portrait')
    y = FRAME_TOP + 3
  }
  y += 4

  const labelX = W - 83
  const rightX = W - M - 3

  setFont('bold', 6.8, GRAY)
  doc.text('CHARGES', M + 3, y + 3)
  setFont('normal', 7.5, GRAY)
  doc.text('Freight charges', M + 3, y + 9)
  doc.text(fmt(freight), M + 62, y + 9, { align: 'right' })
  if (detention) {
    doc.text(DETENTION_AS_OTHER_CHARGES ? 'Other charges' : 'Detention charges', M + 3, y + 14)
    doc.text(fmt(detention), M + 62, y + 14, { align: 'right' })
  }

  setFont('bold', 7.5, GRAY)
  doc.text('Taxable amount', labelX, y + 3)
  doc.text(fmt(taxable), rightX, y + 3, { align: 'right' })
  setFont('normal', 7.5, GRAY)
  let ty = y + 8.5
  if (invoice.gst_type === 'CGST_SGST') {
    doc.text('CGST @ 9%', labelX, ty); doc.text(fmt(cgst), rightX, ty, { align: 'right' })
    ty += 4.6
    doc.text('SGST @ 9%', labelX, ty); doc.text(fmt(sgst), rightX, ty, { align: 'right' })
  } else {
    doc.text('IGST @ 18%', labelX, ty); doc.text(fmt(igst), rightX, ty, { align: 'right' })
  }
  ty += 4.6
  const roundText = roundOff < 0 ? `-${fmt(-roundOff)}` : fmt(roundOff)
  doc.text('Round off', labelX, ty); doc.text(roundText, rightX, ty, { align: 'right' })

  ty += 4
  doc.setFillColor(...NAVY)
  doc.rect(labelX - 3, ty, W - M - labelX + 3, 8.5, 'F')
  setFont('bold', 8, [255, 255, 255])
  doc.text(`G R A N D   T O T A L  (${RS})`, labelX, ty + 5.6)
  doc.text(fmt(rounded), rightX, ty + 5.6, { align: 'right' })

  setFont('bold', 7, DARK)
  doc.text(`Amount in words: ${words(rounded)}`, M + 3, ty + 5.6, { maxWidth: labelX - M - 10 })

  // bank + payment
  const by = ty + 13
  const half = 100
  doc.setDrawColor(...LINE)
  doc.setLineWidth(0.2)
  doc.rect(M, by, half, 30)
  doc.rect(M + half, by, W - 2 * M - half, 30)
  setFont('bold', 7, DARK)
  doc.text('BANK DETAILS', M + 3, by + 5)
  doc.text('PAYMENT', M + half + 3, by + 5)
  const bankRows = [
    ['Account name', company.accountName], ['Bank', company.bank], ['Branch', company.branch],
    ['Account no.', company.account], ['IFSC', company.ifsc],
  ]
  bankRows.forEach(([label, value], i) => {
    setFont('normal', 6.8, GRAY)
    doc.text(label, M + 3, by + 10 + i * 4.2)
    setFont('normal', 6.8, DARK)
    doc.text(value, M + 30, by + 10 + i * 4.2)
  })
  setFont('bold', 6.8, DARK)
  doc.text('Due date', M + half + 3, by + 11)
  setFont('normal', 6.8, DARK)
  doc.text(dateFmt(dueDateValue), M + half + 28, by + 11)

  // declaration + signatory
  const dy = by + 30
  doc.rect(M, dy, half, 26)
  doc.rect(M + half, dy, W - 2 * M - half, 26)
  setFont('bold', 7, DARK)
  doc.text('DECLARATION', M + 3, dy + 5)
  setFont('normal', 6, DARK)
  doc.text(
    'We declare that this invoice shows the actual price of the transport services described and that all particulars are true and correct.',
    M + 3, dy + 9, { maxWidth: half - 6 },
  )
  setFont('bold', 6.3, DARK)
  doc.text('Terms & conditions', M + 3, dy + 15.5)
  setFont('normal', 6, DARK)
  doc.text(
    ['(1) Goods once sold will not be taken back or exchanged.',
      '(2) Interest @18% p.a. will be charged for payment after due date.',
      '(3) Subject to Railmagra jurisdiction only.'],
    M + 3, dy + 19,
  )
  setFont('bold', 8, DARK)
  doc.text(`For ${company.name}`, M + half + 4, dy + 7)
  setFont('normal', 7, DARK)
  doc.text('Authorised Signatory', W - M - 4, dy + 22, { align: 'right' })

  /* ----- frame + footer on every page ----- */
  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i += 1) {
    doc.setPage(i)
    doc.setDrawColor(...LINE)
    doc.setLineWidth(0.3)
    doc.rect(M, FRAME_TOP, W - 2 * M, FRAME_H)
    setFont('normal', 6.3, GRAY)
    doc.text(
      `Invoice ${invoice.invoice_number} · ${company.name} · This is a computer generated invoice`,
      M, H - 6,
    )
    doc.text(`Page ${i} of ${pages}`, W - M, H - 6, { align: 'right' })
  }

  return doc
}

export async function downloadInvoicePdf(details, mode = 'download') {
  const { invoice } = details

  // open the tab immediately (inside the click) so pop-up blockers allow it
  const printWindow = mode === 'print' ? window.open('', '_blank') : null
  if (mode === 'print' && !printWindow) throw new Error('Allow pop-ups to print the invoice.')

  try {
    const doc = await buildPdf(details)
    const filename = `${String(invoice.invoice_number || 'JRC-Invoice').replace(/[^a-zA-Z0-9-_]/g, '_')}.pdf`

    if (mode === 'print') {
      const url = URL.createObjectURL(doc.output('blob'))
      printWindow.location.href = url
      printWindow.addEventListener('load', () => printWindow.print(), { once: true })
    } else {
      doc.save(filename)
    }
  } catch (error) {
    if (printWindow) printWindow.close()
    throw error
  }
}