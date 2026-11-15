
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  FileText,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Calculator,
  Save,
  ArrowLeft,
  Eye,
  Pencil,
   Printer,
   Download,
  List,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { downloadInvoicePdf } from '../utils/invoicePdf'
import PageHeader from '../components/common/PageHeader'
import { supabase } from '../services/supabase'
import { fetchCompanySettings } from '../services/companySettings'

const COMPANY_STATE_CODE = '08'
const GST_RATE = 18

const today = () => new Date().toISOString().slice(0, 10)

const formatCurrency = (value) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(value) || 0)

const normalize = (value) =>
  String(value || '').trim().toLowerCase()

const formatDate = (value) => {
  if (!value) return '—'
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
  })
}

const getDateDifference = (start, end) => {
  if (!start || !end) return 0

  const startDate = new Date(`${start}T00:00:00Z`)
  const endDate = new Date(`${end}T00:00:00Z`)

  return Math.round(
    (endDate.getTime() - startDate.getTime()) / 86400000
  )
}

function InvoiceManagement() {
  const [parties, setParties] = useState([])
  const [availableLRs, setAvailableLRs] = useState([])
  const [rateMaster, setRateMaster] = useState([])
  const [selectedParty, setSelectedParty] = useState('')
  const [selectedLRs, setSelectedLRs] = useState([])
  const [invoiceDate, setInvoiceDate] = useState(today())
  const [notes, setNotes] = useState('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [view, setView] = useState('create')
  const [drafts, setDrafts] = useState([])
  const [draftDetails, setDraftDetails] = useState(null)
  const [draftLoading, setDraftLoading] = useState(false)
  const [draftSearch, setDraftSearch] = useState('')
  const [editingInvoiceId, setEditingInvoiceId] = useState(null)

  const loadInitialData = useCallback(async () => {
    if (!supabase) {
      toast.error('Supabase is not configured.')
      setLoading(false)
      return
    }

    setLoading(true)

    try {
      const [
        partyResult,
        lrResult,
        rateResult,
        itemResult,
      ] = await Promise.all([
        supabase
          .from('parties')
          .select('*')
          .order('party_name'),

        supabase
          .from('lr_records')
          .select('*')
          .order('lr_date', { ascending: false }),

        supabase
          .from('rate_master')
          .select('*'),

        supabase
          .from('invoice_items')
          .select('lr_id'),
      ])

      if (partyResult.error) throw partyResult.error
      if (lrResult.error) throw lrResult.error
      if (rateResult.error) throw rateResult.error
      if (itemResult.error) throw itemResult.error

      const billedLRIds = new Set(
        itemResult.data.map((item) => item.lr_id)
      )

      setParties(partyResult.data || [])
      setAvailableLRs(
        (lrResult.data || []).filter(
          (lr) => !billedLRIds.has(lr.id)
        )
      )
      setRateMaster(rateResult.data || [])
    } catch (error) {
      console.error('Invoice data loading error:', error)
      toast.error(error.message || 'Unable to load invoice data.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadInitialData()
  }, [loadInitialData])

  const loadDrafts = useCallback(async () => {
    if (!supabase) return
    setDraftLoading(true)
    try {
      const { data, error } = await supabase
        .from('invoices')
        .select('*')
        .order('created_at', { ascending: false })
      if (error) throw error

      const rows = data || []
      const partyIds = [...new Set(rows.map((row) => row.party_id).filter(Boolean))]
      let partyMap = {}
      if (partyIds.length) {
        const { data: partyRows, error: partyError } = await supabase
          .from('parties')
          .select('id, party_name')
          .in('id', partyIds)
        if (partyError) throw partyError
        partyMap = Object.fromEntries((partyRows || []).map((row) => [row.id, row.party_name]))
      }

      const invoiceIds = rows.map((row) => row.id)
      let counts = {}
      if (invoiceIds.length) {
        const { data: itemRows, error: itemError } = await supabase
          .from('invoice_items')
          .select('invoice_id')
          .in('invoice_id', invoiceIds)
        if (itemError) throw itemError
        counts = (itemRows || []).reduce((acc, row) => {
          acc[row.invoice_id] = (acc[row.invoice_id] || 0) + 1
          return acc
        }, {})
      }

      setDrafts(rows.map((row) => ({
        ...row,
        party_name: partyMap[row.party_id] || 'Unknown party',
        lr_count: counts[row.id] || 0,
      })))
    } catch (error) {
      console.error('Draft list loading error:', error)
      toast.error(error.message || 'Unable to load draft invoices.')
    } finally {
      setDraftLoading(false)
    }
  }, [])

  const loadDraftDetails = useCallback(async (invoiceId) => {
    if (!supabase || !invoiceId) return
    setDraftLoading(true)
    try {
      const { data: invoice, error: invoiceError } = await supabase
        .from('invoices')
        .select('*')
        .eq('id', invoiceId)
        .single()
      if (invoiceError) throw invoiceError

      const [
  { data: partyData, error: partyError },
  { data: items, error: itemsError },
  companySettings,
] = await Promise.all([
  supabase
    .from('parties')
    .select('*')
    .eq('id', invoice.party_id)
    .single(),

  supabase
    .from('invoice_items')
    .select('*, lr_records(id, lr_number, lr_date, vehicle_number, material, loading_location, destination, quantity_mt)')
    .eq('invoice_id', invoiceId),

  fetchCompanySettings(),
])
      if (partyError) throw partyError
      if (itemsError) throw itemsError

      setDraftDetails({
  invoice,
  party: partyData,
  items: items || [],
  companySettings,
})
      setView('details')
    } catch (error) {
      console.error('Draft detail loading error:', error)
      toast.error(error.message || 'Unable to open draft invoice.')
    } finally {
      setDraftLoading(false)
    }
  }, [])

  const openDraftList = async () => {
    setView('list')
    await loadDrafts()
  }

  const backToCreate = () => {
    setView('create')
    setDraftDetails(null)
  }

  const party = useMemo(
    () => parties.find((item) => item.id === selectedParty),
    [parties, selectedParty]
  )

  const gstType =
    party?.state_code === COMPANY_STATE_CODE
      ? 'CGST_SGST'
      : 'IGST'

  const filteredLRs = useMemo(() => {
    const query = normalize(search)

    return availableLRs.filter((lr) => {
      if (selectedParty && lr.party_id !== selectedParty) {
        return false
      }

      if (!query) return true

      return [
        lr.lr_number,
        lr.vehicle_number,
        lr.material,
        lr.loading_location,
        lr.destination,
      ].some((value) => normalize(value).includes(query))
    })
  }, [availableLRs, selectedParty, search])

  const findFreightRate = useCallback(
    (lr) => {
      const matchingRate = rateMaster.find(
        (rate) =>
          rate.party_id === lr.party_id &&
          normalize(rate.material) === normalize(lr.material) &&
          normalize(rate.loading_location) ===
            normalize(lr.loading_location) &&
          normalize(rate.destination) === normalize(lr.destination)
      )

      return matchingRate
        ? Number(matchingRate.freight_rate)
        : null
    },
    [rateMaster]
  )

  const addLR = (lr) => {
    if (selectedLRs.some((item) => item.id === lr.id)) {
      return
    }

    const freightRate = findFreightRate(lr)

    setSelectedLRs((current) => [
      ...current,
      {
        ...lr,
        reportingDate: '',
        unloadingDate: '',
        freightRate: freightRate ?? '',
        detentionRate: 0,
        rateOverridden: false,
        rateMissing: freightRate === null,
      },
    ])
  }

  const removeLR = (lrId) => {
    setSelectedLRs((current) =>
      current.filter((item) => item.id !== lrId)
    )
  }

  const updateLR = (lrId, field, value) => {
    setSelectedLRs((current) =>
      current.map((item) => {
        if (item.id !== lrId) return item

        const updated = { ...item, [field]: value }

        if (field === 'freightRate') {
          updated.rateOverridden = true
          updated.rateMissing = false
        }

        return updated
      })
    )
  }

  const getLRAmounts = (lr) => {
    const days = getDateDifference(
      lr.reportingDate,
      lr.unloadingDate
    )

    const detentionRate = Number(lr.detentionRate) || 0
    const freight = Number(lr.freightRate) || 0
    const detention = days >= 0 ? days * detentionRate : 0

    return {
      days,
      freight,
      detention,
      total: freight + detention,
    }
  }

  const totals = useMemo(() => {
    const freight = selectedLRs.reduce(
      (sum, lr) => sum + getLRAmounts(lr).freight,
      0
    )

    const detention = selectedLRs.reduce(
      (sum, lr) => sum + getLRAmounts(lr).detention,
      0
    )

    const taxable = freight + detention
    const tax = taxable * (GST_RATE / 100)

    const cgst = gstType === 'CGST_SGST' ? tax / 2 : 0
    const sgst = gstType === 'CGST_SGST' ? tax / 2 : 0
    const igst = gstType === 'IGST' ? tax : 0

    return {
      freight,
      detention,
      taxable,
      cgst,
      sgst,
      igst,
      grandTotal: taxable + tax,
    }
  }, [selectedLRs, gstType])

  const validateDraft = () => {
    if (!selectedParty) {
      toast.error('Please select a party.')
      return false
    }

    if (!party?.state_code) {
      toast.error('Please add the party state code before invoicing.')
      return false
    }

    if (!invoiceDate) {
      toast.error('Please select an invoice date.')
      return false
    }

    if (selectedLRs.length === 0) {
      toast.error('Please select at least one LR.')
      return false
    }

    for (const lr of selectedLRs) {
      if (!lr.reportingDate || !lr.unloadingDate) {
        toast.error(`Enter both dates for ${lr.lr_number}.`)
        return false
      }

      if (
        getDateDifference(lr.reportingDate, lr.unloadingDate) < 0
      ) {
        toast.error(
          `Unloading date cannot be earlier than reporting date for ${lr.lr_number}.`
        )
        return false
      }

      if (
        lr.freightRate === '' ||
        !Number.isFinite(Number(lr.freightRate)) ||
        Number(lr.freightRate) < 0
      ) {
        toast.error(`Enter a valid freight rate for ${lr.lr_number}.`)
        return false
      }

      if (
        !Number.isFinite(Number(lr.detentionRate)) ||
        Number(lr.detentionRate) < 0
      ) {
        toast.error(`Enter a valid detention rate for ${lr.lr_number}.`)
        return false
      }

      if (lr.rateMissing && !lr.rateOverridden) {
        toast.error(`Freight rate is missing for ${lr.lr_number}.`)
        return false
      }
    }

    return true
  }

  const saveDraft = async () => {
    if (!validateDraft()) return

    setSaving(true)
    try {
      if (editingInvoiceId) {
        const payload = {
          p_invoice_id: editingInvoiceId,
          p_invoice_date: invoiceDate,
          p_notes: notes.trim() || null,
          p_items: selectedLRs.map((lr) => ({
            lr_id: lr.id,
            freight_rate: Number(lr.freightRate),
            detention_rate: Number(lr.detentionRate),
            is_rate_overridden: Boolean(lr.rateOverridden),
            reporting_date_snapshot: lr.reportingDate,
            unloading_date_snapshot: lr.unloadingDate,
          })),
        }

        const { error } = await supabase.rpc('update_draft_invoice', payload)
        if (error) throw error

        toast.success('Draft invoice updated successfully.')
        setEditingInvoiceId(null)
        await loadInitialData()
        await loadDraftDetails(editingInvoiceId)
        return
      }

      const invoicePayload = {
        invoice_date: invoiceDate,
        party_id: selectedParty,
        gst_type: gstType,
        gst_rate: GST_RATE,
        tax_treatment: 'freight_and_detention',
        status: 'draft',
        notes: notes.trim() || null,
        place_of_supply_state: party.state,
        place_of_supply_state_code: party.state_code,
      }

      const { data: invoice, error: invoiceError } = await supabase
        .from('invoices')
        .insert(invoicePayload)
        .select('id, invoice_number')
        .single()

      if (invoiceError) throw invoiceError

      const itemPayload = selectedLRs.map((lr) => ({
        invoice_id: invoice.id,
        lr_id: lr.id,
        freight_rate: Number(lr.freightRate),
        detention_rate: Number(lr.detentionRate),
        is_rate_overridden: lr.rateOverridden,
        reporting_date_snapshot: lr.reportingDate,
        unloading_date_snapshot: lr.unloadingDate,
      }))

      const { error: itemError } = await supabase
        .from('invoice_items')
        .insert(itemPayload)

      if (itemError) {
        throw new Error(
          `Invoice ${invoice.invoice_number} was created, but its LR rows could not be saved: ${itemError.message}. It remains a draft and needs review.`
        )
      }

      toast.success(`Draft ${invoice.invoice_number} saved successfully.`)
      await loadInitialData()
      await loadDraftDetails(invoice.id)
    } catch (error) {
      console.error('Invoice draft save error:', error)
      toast.error(error.message || 'Unable to save draft. Please check the invoice data.')
    } finally {
      setSaving(false)
    }
  }

  const startEditDraft = () => {
    if (!draftDetails || draftDetails.invoice.status !== 'draft') {
      toast.error('Only draft invoices can be edited.')
      return
    }

    const { invoice, items } = draftDetails
    setEditingInvoiceId(invoice.id)
    setSelectedParty(invoice.party_id)
    setInvoiceDate(invoice.invoice_date)
    setNotes(invoice.notes || '')
    setSearch('')
    setSelectedLRs(items.map((item) => {
      const lr = item.lr_records || {}
      return {
        ...lr,
        id: item.lr_id,
        party_id: invoice.party_id,
        reportingDate: item.reporting_date_snapshot || '',
        unloadingDate: item.unloading_date_snapshot || '',
        freightRate: String(item.freight_rate ?? ''),
        detentionRate: String(item.detention_rate ?? 0),
        rateOverridden: Boolean(item.is_rate_overridden),
        rateMissing: false,
      }
    }))
    setView('create')
  }

  const cancelEditDraft = () => {
    setEditingInvoiceId(null)
    setSelectedParty('')
    setSelectedLRs([])
    setInvoiceDate(today())
    setNotes('')
    setSearch('')
    setView('details')
  }

  const issueInvoice = async () => {
    if (!draftDetails?.invoice?.id || draftDetails.invoice.status !== 'draft') {
      toast.error('This invoice is not an editable draft.')
      return
    }

    const confirmed = window.confirm(
      `Issue invoice ${draftDetails.invoice.invoice_number}? Once issued, it will be locked and cannot be edited.`
    )
    if (!confirmed) return

    setSaving(true)
    try {
      const { error: rpcError } = await supabase.rpc('issue_invoice', {
        p_invoice_id: draftDetails.invoice.id,
      })
      if (rpcError) throw rpcError

      const { data: issuedInvoice, error: verifyError } = await supabase
        .from('invoices')
        .select('status, invoice_number')
        .eq('id', draftDetails.invoice.id)
        .single()
      if (verifyError) throw verifyError
      if (issuedInvoice.status !== 'issued') {
        throw new Error('The database did not confirm that this invoice was issued.')
      }

      toast.success(`${issuedInvoice.invoice_number} issued successfully.`)
      await loadInitialData()
      await loadDraftDetails(draftDetails.invoice.id)
    } catch (error) {
      console.error('Invoice issue error:', error)
      toast.error(error.message || 'Unable to issue invoice.')
    } finally {
      setSaving(false)
    }
  }

  const handleDownloadInvoice = () => {
    try {
      if (!draftDetails?.invoice || !draftDetails?.party) throw new Error('Invoice details are not loaded.')
      downloadInvoicePdf(draftDetails, 'download')
    } catch (error) {
      console.error('Invoice PDF download error:', error)
      toast.error(error.message || 'Unable to download invoice PDF.')
    }
  }

  const handlePrintInvoice = () => {
    try {
      if (!draftDetails?.invoice || !draftDetails?.party) throw new Error('Invoice details are not loaded.')
      downloadInvoicePdf(draftDetails, 'print')
    } catch (error) {
      console.error('Invoice print error:', error)
      toast.error(error.message || 'Unable to print invoice.')
    }
  }

  const filteredDrafts = drafts.filter((draft) => {
    const q = normalize(draftSearch)
    return !q || [draft.invoice_number, draft.party_name, draft.status]
      .some((value) => normalize(value).includes(q))
  })

  if (view === 'details' && draftDetails) {
    const { invoice, party: draftParty, items } = draftDetails
    const freight = Number(invoice.freight_total || 0)
    const detention = Number(invoice.detention_total || 0)
    const taxable = Number(invoice.taxable_amount || 0)
    const cgst = Number(invoice.cgst_amount || 0)
    const sgst = Number(invoice.sgst_amount || 0)
    const igst = Number(invoice.igst_amount || 0)
    const grandTotal = Number(invoice.grand_total || 0)

    return (
      <div className="space-y-6">
        <PageHeader title={invoice.status === 'issued' ? 'Issued Invoice Details' : 'Draft Invoice Details'} description="Review, download or print this invoice." />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={openDraftList} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            <ArrowLeft size={16} /> Back to Invoices
          </button>
          <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${invoice.status === 'issued' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{invoice.status === 'issued' ? 'ISSUED' : 'DRAFT · NOT ISSUED'}</span>
        </div>
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm text-slate-500">Invoice Number</p>
              <h2 className="mt-1 text-xl font-bold text-[#102b50]">{invoice.invoice_number}</h2>
              <p className="mt-2 text-sm text-slate-500">Invoice Date: {formatDate(invoice.invoice_date)}</p>
            </div>
            <div className="text-sm sm:text-right">
              <p className="font-semibold text-slate-800">{draftParty?.party_name || '—'}</p>
              <p className="mt-1 text-slate-500">{draftParty?.billing_address || '—'}</p>
              <p className="mt-1 text-slate-500">GSTIN: {draftParty?.gstin || 'Not provided'}</p>
              <p className="mt-1 text-slate-500">Place of Supply: {invoice.place_of_supply_state || '—'} ({invoice.place_of_supply_state_code || '—'})</p>
            </div>
          </div>
        </section>
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 p-5"><h3 className="font-semibold text-slate-800">LR-wise Details ({items.length})</h3></div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>
                <th className="px-4 py-3">LR / Vehicle</th><th className="px-4 py-3">Material / Route</th><th className="px-4 py-3">Reporting</th><th className="px-4 py-3">Unloading</th><th className="px-4 py-3">Days</th><th className="px-4 py-3">Freight</th><th className="px-4 py-3">Detention</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100">{items.map((item) => {
                const lr = item.lr_records || {}
                return <tr key={item.id}>
                  <td className="px-4 py-3"><p className="font-semibold text-slate-800">{lr.lr_number || '—'}</p><p className="text-xs text-slate-500">{lr.vehicle_number || '—'}</p></td>
                  <td className="px-4 py-3"><p>{lr.material || '—'}</p><p className="text-xs text-slate-500">{lr.loading_location || '—'} → {lr.destination || '—'}</p></td>
                  <td className="px-4 py-3">{formatDate(item.reporting_date_snapshot)}</td><td className="px-4 py-3">{formatDate(item.unloading_date_snapshot)}</td>
                  <td className="px-4 py-3">{item.detention_days}</td><td className="px-4 py-3">{formatCurrency(item.freight_rate)}</td><td className="px-4 py-3">{formatCurrency(item.detention_amount)}</td>
                </tr>
              })}</tbody>
            </table>
          </div>
        </section>
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="ml-auto max-w-sm space-y-3 text-sm">
            <div className="flex justify-between"><span className="text-slate-500">Freight Total</span><b>{formatCurrency(freight)}</b></div>
            <div className="flex justify-between"><span className="text-slate-500">Detention Total</span><b>{formatCurrency(detention)}</b></div>
            <div className="flex justify-between border-t pt-3"><span className="font-semibold">Taxable Amount</span><b>{formatCurrency(taxable)}</b></div>
            {invoice.gst_type === 'CGST_SGST' ? <><div className="flex justify-between"><span>CGST</span><b>{formatCurrency(cgst)}</b></div><div className="flex justify-between"><span>SGST</span><b>{formatCurrency(sgst)}</b></div></> : <div className="flex justify-between"><span>IGST</span><b>{formatCurrency(igst)}</b></div>}
            <div className="flex justify-between rounded-lg bg-[#102b50] p-4 text-base text-white"><b>Grand Total</b><b>{formatCurrency(grandTotal)}</b></div>
          </div>
          {invoice.notes && <p className="mt-5 border-t pt-4 text-sm text-slate-600">Notes: {invoice.notes}</p>}
        </section>
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" onClick={handleDownloadInvoice} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Download size={16} /> Download PDF</button>
          <button type="button" onClick={handlePrintInvoice} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Printer size={16} /> Print Invoice</button>
          {invoice.status === 'draft' && <>
            <button type="button" onClick={startEditDraft} disabled={saving} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><Pencil size={16} /> Edit Draft</button>
            <button type="button" onClick={issueInvoice} disabled={saving || items.length === 0} className="inline-flex items-center gap-2 rounded-lg bg-[#102b50] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#183d6b] disabled:opacity-50"><FileText size={16} /> {saving ? 'Processing...' : 'Issue Invoice'}</button>
          </>}
        </div>
      </div>
    )
  }

  if (view === 'list') {
    return (
      <div className="space-y-6">
        <PageHeader title="Invoices" description="View, download and print saved invoices." />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={backToCreate} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700"><ArrowLeft size={16} /> Back to Create Invoice</button>
          <button type="button" onClick={loadDrafts} disabled={draftLoading} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700"><RefreshCw size={16} className={draftLoading ? 'animate-spin' : ''} /> Refresh</button>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5"><div><h2 className="font-semibold text-slate-800">All Invoices</h2><p className="mt-1 text-sm text-slate-500">Open an invoice to review, download or print it.</p></div><input value={draftSearch} onChange={(e) => setDraftSearch(e.target.value)} placeholder="Search invoice or party..." className="rounded-lg border border-slate-300 px-3 py-2 text-sm" /></div>
          <div className="overflow-x-auto"><table className="w-full min-w-[750px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-5 py-3">Invoice Number</th><th className="px-5 py-3">Date</th><th className="px-5 py-3">Party</th><th className="px-5 py-3">LRs</th><th className="px-5 py-3">Amount</th><th className="px-5 py-3">Status</th><th className="px-5 py-3 text-right">Action</th></tr></thead><tbody className="divide-y divide-slate-100">
            {draftLoading ? <tr><td colSpan="7" className="p-10 text-center text-slate-500">Loading invoices...</td></tr> : filteredDrafts.length === 0 ? <tr><td colSpan="7" className="p-10 text-center text-slate-500">No invoices found.</td></tr> : filteredDrafts.map((draft) => <tr key={draft.id}><td className="px-5 py-4 font-semibold text-[#102b50]">{draft.invoice_number}</td><td className="px-5 py-4">{formatDate(draft.invoice_date)}</td><td className="px-5 py-4">{draft.party_name}</td><td className="px-5 py-4">{draft.lr_count}</td><td className="px-5 py-4 font-medium">{formatCurrency(draft.grand_total)}</td><td className="px-5 py-4"><span className={`rounded-full px-3 py-1 text-xs font-semibold ${draft.status === 'issued' ? 'bg-emerald-50 text-emerald-700' : draft.status === 'cancelled' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'}`}>{String(draft.status || 'draft').toUpperCase()}</span></td><td className="px-5 py-4 text-right"><button type="button" onClick={() => loadDraftDetails(draft.id)} className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"><Eye size={14} /> View</button></td></tr>)}
          </tbody></table></div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="GST Invoice Management"
        description="Create consolidated GST invoices from saved LRs."
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-800">
            {editingInvoiceId ? 'Edit Draft Invoice' : 'Create New Invoice'}
          </h2>
          <p className="text-sm text-slate-500">
            Select a party and add its unbilled LRs.
          </p>
        </div>

        <button
          type="button"
          onClick={loadInitialData}
          disabled={loading || saving}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw size={16} />
          Refresh
        </button>
        <button
          type="button"
          onClick={openDraftList}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-100"
        >
          <List size={16} /> Draft Invoices
        </button>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-slate-500">
          <RefreshCw className="mx-auto mb-3 animate-spin" size={24} />
          Loading invoice data...
        </div>
      ) : (
        <>
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-4 flex items-center gap-2 font-semibold text-slate-800">
              <FileText size={19} className="text-[#102b50]" />
              Invoice Details
            </h3>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Select Party *
                </label>
                <select
                  value={selectedParty}
                  disabled={Boolean(editingInvoiceId)}
                  onChange={(event) => {
                    setSelectedParty(event.target.value)
                    setSelectedLRs([])
                    setSearch('')
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                >
                  <option value="">Choose party</option>
                  {parties.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.party_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Invoice Date *
                </label>
                <input
                  type="date"
                  value={invoiceDate}
                  onChange={(event) =>
                    setInvoiceDate(event.target.value)
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  GST Type
                </label>
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-700">
                  {selectedParty
                    ? gstType === 'CGST_SGST'
                      ? 'CGST 9% + SGST 9%'
                      : 'IGST 18%'
                    : 'Select a party first'}
                </div>
              </div>
            </div>

            {party && (
              <div className="mt-4 rounded-lg bg-blue-50 p-4 text-sm">
                <p className="font-semibold text-slate-800">
                  {party.party_name}
                </p>
                <p className="mt-1 text-slate-600">
                  {party.billing_address || 'No billing address'}
                </p>
                <p className="mt-1 text-slate-600">
                  GSTIN: {party.gstin || 'Unregistered / Not provided'}
                </p>
                <p className="mt-1 text-slate-600">
                  State: {party.state || 'Not provided'} (
                  {party.state_code || 'No code'})
                </p>
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-slate-800">
                  Select LRs
                </h3>
                <p className="text-sm text-slate-500">
                  Only LRs not already linked to an invoice are shown.
                </p>
              </div>

              <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                {filteredLRs.length} available
              </span>
            </div>

            <div className="relative mb-4">
              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search LR number, vehicle, material or destination..."
                className="w-full rounded-lg border border-slate-300 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500"
              />
            </div>

            {!selectedParty ? (
              <p className="rounded-lg bg-slate-50 p-5 text-center text-sm text-slate-500">
                Select a party to view its available LRs.
              </p>
            ) : filteredLRs.length === 0 ? (
              <p className="rounded-lg bg-slate-50 p-5 text-center text-sm text-slate-500">
                No unbilled LRs found for this party.
              </p>
            ) : (
              <div className="max-h-80 overflow-auto rounded-lg border border-slate-200">
                <table className="w-full min-w-[750px] text-left text-sm">
                  <thead className="sticky top-0 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">LR Number</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Vehicle</th>
                      <th className="px-4 py-3">Material</th>
                      <th className="px-4 py-3">Destination</th>
                      <th className="px-4 py-3">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredLRs.map((lr) => {
                      const alreadySelected = selectedLRs.some(
                        (item) => item.id === lr.id
                      )

                      return (
                        <tr key={lr.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-medium text-slate-800">
                            {lr.lr_number}
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {lr.lr_date}
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {lr.vehicle_number}
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {lr.material}
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {lr.destination}
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => addLR(lr)}
                              disabled={alreadySelected}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#102b50] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#183d6b] disabled:bg-slate-300"
                            >
                              <Plus size={14} />
                              {alreadySelected ? 'Added' : 'Add LR'}
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {selectedLRs.length > 0 && (
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-slate-800">
                    Selected LR Details
                  </h3>
                  <p className="text-sm text-slate-500">
                    Enter dates and review freight and detention rates.
                  </p>
                </div>

                <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                  {selectedLRs.length} selected
                </span>
              </div>

              <div className="space-y-5">
                {selectedLRs.map((lr) => {
                  const amounts = getLRAmounts(lr)

                  return (
                    <div
                      key={lr.id}
                      className="rounded-xl border border-slate-200 p-4"
                    >
                      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold text-slate-800">
                            {lr.lr_number}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {lr.vehicle_number} · {lr.material} ·{' '}
                            {lr.loading_location} → {lr.destination}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            Quantity: {lr.quantity_mt} MT
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeLR(lr.id)}
                          className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                        >
                          <Trash2 size={14} />
                          Remove
                        </button>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <div>
                          <label className="mb-1.5 block text-xs font-medium text-slate-600">
                            Reporting Date *
                          </label>
                          <input
                            type="date"
                            value={lr.reportingDate}
                            onChange={(event) =>
                              updateLR(
                                lr.id,
                                'reportingDate',
                                event.target.value
                              )
                            }
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                          />
                        </div>

                        <div>
                          <label className="mb-1.5 block text-xs font-medium text-slate-600">
                            Unloading Date *
                          </label>
                          <input
                            type="date"
                            min={lr.reportingDate || undefined}
                            value={lr.unloadingDate}
                            onChange={(event) =>
                              updateLR(
                                lr.id,
                                'unloadingDate',
                                event.target.value
                              )
                            }
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                          />
                        </div>

                        <div>
                          <label className="mb-1.5 block text-xs font-medium text-slate-600">
                            Freight Rate (₹) *
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={lr.freightRate}
                            onChange={(event) =>
                              updateLR(
                                lr.id,
                                'freightRate',
                                event.target.value
                              )
                            }
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                          />
                          <p className="mt-1 text-xs text-slate-400">
                            {lr.rateOverridden
                              ? 'Manual rate'
                              : lr.rateMissing
                                ? 'Rate not found'
                                : 'Rate Master rate'}
                          </p>
                        </div>

                        <div>
                          <label className="mb-1.5 block text-xs font-medium text-slate-600">
                            Detention Rate (₹/day) *
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={lr.detentionRate}
                            onChange={(event) =>
                              updateLR(
                                lr.id,
                                'detentionRate',
                                event.target.value
                              )
                            }
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                          />
                        </div>
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-4">
                        <div>
                          <p className="text-xs text-slate-500">
                            Detention Days
                          </p>
                          <p className="mt-1 font-semibold text-slate-800">
                            {amounts.days >= 0 ? amounts.days : '—'}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-slate-500">
                            Freight
                          </p>
                          <p className="mt-1 font-semibold text-slate-800">
                            {formatCurrency(amounts.freight)}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-slate-500">
                            Detention Amount
                          </p>
                          <p className="mt-1 font-semibold text-slate-800">
                            {formatCurrency(amounts.detention)}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-slate-500">
                            LR Total
                          </p>
                          <p className="mt-1 font-semibold text-[#102b50]">
                            {formatCurrency(amounts.total)}
                          </p>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-4 font-semibold text-slate-800">
              Invoice Notes
            </h3>

            <textarea
              rows={3}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Optional invoice notes..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
            />
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-4 flex items-center gap-2 font-semibold text-slate-800">
              <Calculator size={19} className="text-[#102b50]" />
              Invoice Calculation
            </h3>

            <div className="ml-auto max-w-md space-y-3">
              <div className="flex justify-between text-sm text-slate-600">
                <span>Total Freight</span>
                <span>{formatCurrency(totals.freight)}</span>
              </div>
              <div className="flex justify-between text-sm text-slate-600">
                <span>Total Detention</span>
                <span>{formatCurrency(totals.detention)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-3 text-sm font-semibold text-slate-800">
                <span>Taxable Amount</span>
                <span>{formatCurrency(totals.taxable)}</span>
              </div>

              {gstType === 'CGST_SGST' ? (
                <>
                  <div className="flex justify-between text-sm text-slate-600">
                    <span>CGST @ 9%</span>
                    <span>{formatCurrency(totals.cgst)}</span>
                  </div>
                  <div className="flex justify-between text-sm text-slate-600">
                    <span>SGST @ 9%</span>
                    <span>{formatCurrency(totals.sgst)}</span>
                  </div>
                </>
              ) : (
                <div className="flex justify-between text-sm text-slate-600">
                  <span>IGST @ 18%</span>
                  <span>{formatCurrency(totals.igst)}</span>
                </div>
              )}

              <div className="flex justify-between rounded-lg bg-[#102b50] px-4 py-4 text-white">
                <span className="font-semibold">Grand Total</span>
                <span className="text-lg font-bold">
                  {formatCurrency(totals.grandTotal)}
                </span>
              </div>

              <p className="text-xs text-slate-400">
                Preview only. Final totals are recalculated by the database.
              </p>
            </div>
          </section>

          <div className="flex flex-wrap items-center justify-end gap-3 pb-6">
            {editingInvoiceId && (
              <button
                type="button"
                onClick={cancelEditDraft}
                disabled={saving}
                className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel Edit
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (editingInvoiceId) return
                setSelectedParty('')
                setSelectedLRs([])
                setInvoiceDate(today())
                setNotes('')
                setSearch('')
              }}
              disabled={saving || Boolean(editingInvoiceId)}
              className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Reset
            </button>

            <button
              type="button"
              onClick={saveDraft}
              disabled={saving || selectedLRs.length === 0}
              className="inline-flex items-center gap-2 rounded-lg bg-[#102b50] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#183d6b] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save size={17} />
              {saving ? (editingInvoiceId ? 'Updating Draft...' : 'Saving Draft...') : (editingInvoiceId ? 'Update Draft' : 'Save Draft')}
            </button>
          </div>
        </>
      )}
    </div>
  )
}

export default InvoiceManagement
