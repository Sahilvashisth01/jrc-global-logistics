
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Wallet,
  IndianRupee,
  Clock,
  Search,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react'
import toast from 'react-hot-toast'

import PageHeader from '../components/common/PageHeader'
import { supabase, isSupabaseConfigured } from '../services/supabase'

const paymentModes = [
  'Cash',
  'Bank Transfer',
  'UPI',
  'Cheque',
  'Other',
]

function formatCurrency(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(value || 0))
}

function formatDate(value) {
  if (!value) return '—'

  return new Date(`${value}T00:00:00`).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function statusStyle(status) {
  if (status === 'Paid') {
    return 'bg-green-50 text-green-700'
  }

  if (status === 'Partially Paid') {
    return 'bg-amber-50 text-amber-700'
  }

  if (status === 'Pending') {
    return 'bg-red-50 text-red-700'
  }

  return 'bg-slate-100 text-slate-600'
}

function Payments() {
  const [invoices, setInvoices] = useState([])
  const [payments, setPayments] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const [form, setForm] = useState({
    invoice_id: '',
    amount: '',
    payment_date: new Date().toLocaleDateString('en-CA'),
    payment_mode: 'Bank Transfer',
    reference_number: '',
    remarks: '',
  })

  const fetchData = useCallback(async () => {
    if (!isSupabaseConfigured) {
      toast.error('Supabase is not configured.')
      setLoading(false)
      return
    }

    setLoading(true)

    try {
      const [invoiceResult, paymentResult] = await Promise.all([
        supabase
          .from('invoice_payment_summary')
          .select('*')
          .order('invoice_date', { ascending: false }),

        supabase
          .from('payments')
          .select(
            'id, invoice_id, payment_date, amount, payment_mode, reference_number, remarks, created_at'
          )
          .order('payment_date', { ascending: false }),
      ])

      if (invoiceResult.error) throw invoiceResult.error
      if (paymentResult.error) throw paymentResult.error

      // Only issued invoices should appear in Payment Management.
const issuedInvoices = (invoiceResult.data || []).filter(
  (invoice) => invoice.invoice_status === 'issued'
)

setInvoices(issuedInvoices)
setPayments(paymentResult.data || [])
    } catch (error) {
      console.error('Payment data loading error:', error)
      toast.error(error.message || 'Unable to load payment records.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const invoiceMap = useMemo(() => {
    return Object.fromEntries(
      invoices.map((invoice) => [
        invoice.invoice_id,
        invoice,
      ])
    )
  }, [invoices])

  const selectedInvoice = invoices.find(
    (invoice) => invoice.invoice_id === form.invoice_id
  )

  const totalReceived = invoices.reduce(
    (sum, invoice) => sum + Number(invoice.total_paid || 0),
    0
  )

  const totalOutstanding = invoices.reduce(
    (sum, invoice) => sum + Number(invoice.outstanding_amount || 0),
    0
  )

  const pendingCount = invoices.filter(
    (invoice) =>
      invoice.payment_status === 'Pending' ||
      invoice.payment_status === 'Partially Paid'
  ).length

  const filteredInvoices = invoices.filter((invoice) => {
    const searchText = search.toLowerCase()

    return (
      invoice.invoice_number?.toLowerCase().includes(searchText) ||
      invoice.payment_status?.toLowerCase().includes(searchText)
    )
  })

  function openPaymentModal(invoice = null) {
    setForm({
      invoice_id: invoice?.invoice_id || '',
      amount: '',
      payment_date: new Date().toLocaleDateString('en-CA'),
      payment_mode: 'Bank Transfer',
      reference_number: '',
      remarks: '',
    })

    setModalOpen(true)
  }

  function closePaymentModal() {
    if (submitting) return
    setModalOpen(false)
  }

  function updateForm(event) {
    const { name, value } = event.target

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }))
  }

  async function handleSubmit(event) {
    event.preventDefault()

    if (!form.invoice_id) {
      toast.error('Please select an invoice.')
      return
    }

    const amount = Number(form.amount)

    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error('Enter a valid payment amount.')
      return
    }

    if (
      selectedInvoice &&
      amount > Number(selectedInvoice.outstanding_amount)
    ) {
      toast.error('Payment cannot exceed the outstanding balance.')
      return
    }

    setSubmitting(true)

    try {
      const { error } = await supabase
        .from('payments')
        .insert({
          invoice_id: form.invoice_id,
          amount: form.amount,
          payment_date: form.payment_date,
          payment_mode: form.payment_mode,
          reference_number: form.reference_number.trim() || null,
          remarks: form.remarks.trim() || null,
        })

      if (error) throw error

      toast.success('Payment recorded successfully.')
      setModalOpen(false)

      await fetchData()
    } catch (error) {
      console.error('Payment submission error:', error)
      toast.error(error.message || 'Unable to record payment.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div>
      <PageHeader
        title="Payment Management"
        description="Record payments, track collections and monitor outstanding balances."
        action={
          <button
            onClick={() => openPaymentModal()}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#102b50] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#183d6c]"
          >
            <Plus size={18} />
            Record Payment
          </button>
        }
      />

      {/* Summary Cards */}
      <div className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-500">
              Total Received
            </p>
            <div className="rounded-lg bg-green-50 p-2 text-green-700">
              <Wallet size={20} />
            </div>
          </div>

          <h2 className="mt-3 text-2xl font-bold text-slate-900">
            {formatCurrency(totalReceived)}
          </h2>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-500">
              Total Outstanding
            </p>
            <div className="rounded-lg bg-amber-50 p-2 text-amber-700">
              <IndianRupee size={20} />
            </div>
          </div>

          <h2 className="mt-3 text-2xl font-bold text-slate-900">
            {formatCurrency(totalOutstanding)}
          </h2>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-500">
              Unsettled Invoices
            </p>
            <div className="rounded-lg bg-blue-50 p-2 text-blue-700">
              <Clock size={20} />
            </div>
          </div>

          <h2 className="mt-3 text-2xl font-bold text-slate-900">
            {pendingCount}
          </h2>
        </div>

      </div>

      {/* Invoice Payment Status */}
      <div className="mb-7 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">

        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-semibold text-slate-900">
              Invoice Payment Status
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Outstanding balances for issued invoices.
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
                placeholder="Search invoice..."
                className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-[#102b50] sm:w-56"
              />
            </div>

            <button
              onClick={fetchData}
              disabled={loading}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
              title="Refresh"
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
                <th className="px-5 py-4 font-semibold">Invoice Number</th>
                <th className="px-5 py-4 font-semibold">Invoice Date</th>
                <th className="px-5 py-4 font-semibold">Invoice Amount</th>
                <th className="px-5 py-4 font-semibold">Received</th>
                <th className="px-5 py-4 font-semibold">Outstanding</th>
                <th className="px-5 py-4 font-semibold">Status</th>
                <th className="px-5 py-4 text-right font-semibold">Action</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan="7" className="px-5 py-12 text-center text-slate-500">
                    Loading payment records...
                  </td>
                </tr>
              ) : filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan="7" className="px-5 py-12 text-center text-slate-500">
                    No invoice records found.
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((invoice) => (
                  <tr key={invoice.invoice_id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-5 py-4 font-semibold text-[#102b50]">
                      {invoice.invoice_number}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                      {formatDate(invoice.invoice_date)}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 font-medium text-slate-800">
                      {formatCurrency(invoice.invoice_amount)}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-green-700">
                      {formatCurrency(invoice.total_paid)}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 font-semibold text-slate-800">
                      {formatCurrency(invoice.outstanding_amount)}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4">
                      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusStyle(invoice.payment_status)}`}>
                        {invoice.payment_status}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-right">
                      {invoice.invoice_status === 'issued' &&
                      Number(invoice.outstanding_amount) > 0 ? (
                        <button
                          onClick={() => openPaymentModal(invoice)}
                          className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          Add Payment
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">
                          {invoice.payment_status === 'Paid'
                            ? 'Completed'
                            : 'Not available'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payment History */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 p-5">
          <h2 className="font-semibold text-slate-900">
            Recent Payment History
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Recorded payment transactions.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-4 font-semibold">Date</th>
                <th className="px-5 py-4 font-semibold">Invoice</th>
                <th className="px-5 py-4 font-semibold">Mode</th>
                <th className="px-5 py-4 font-semibold">Reference</th>
                <th className="px-5 py-4 text-right font-semibold">Amount</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan="5" className="px-5 py-10 text-center text-slate-500">
                    Loading payment history...
                  </td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan="5" className="px-5 py-10 text-center text-slate-500">
                    No payments recorded yet.
                  </td>
                </tr>
              ) : (
                payments.map((payment) => (
                  <tr key={payment.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                      {formatDate(payment.payment_date)}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 font-semibold text-[#102b50]">
                      {invoiceMap[payment.invoice_id]?.invoice_number || '—'}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                      {payment.payment_mode || '—'}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-slate-500">
                      {payment.reference_number || '—'}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-right font-semibold text-green-700">
                      {formatCurrency(payment.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Payment Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-100 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4">
          <div className="my-auto w-full max-w-lg rounded-2xl bg-white shadow-xl">

            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Record Payment
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Enter the payment transaction details.
                </p>
              </div>

              <button
                onClick={closePaymentModal}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                aria-label="Close payment form"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-5">

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Select Issued Invoice *
                </label>

                <select
                  name="invoice_id"
                  value={form.invoice_id}
                  onChange={updateForm}
                  required
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                >
                  <option value="">Choose invoice</option>

                  {invoices
                    .filter(
                      (invoice) =>
                        invoice.invoice_status === 'issued' &&
                        Number(invoice.outstanding_amount) > 0
                    )
                    .map((invoice) => (
                      <option
                        key={invoice.invoice_id}
                        value={invoice.invoice_id}
                      >
                        {invoice.invoice_number} — Outstanding: {formatCurrency(invoice.outstanding_amount)}
                      </option>
                    ))}
                </select>
              </div>

              {selectedInvoice && (
                <div className="rounded-lg bg-slate-50 p-4">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-500">Invoice amount</span>
                    <span className="font-semibold text-slate-800">
                      {formatCurrency(selectedInvoice.invoice_amount)}
                    </span>
                  </div>

                  <div className="mt-2 flex justify-between text-sm">
                    <span className="text-slate-500">Already received</span>
                    <span className="font-semibold text-green-700">
                      {formatCurrency(selectedInvoice.total_paid)}
                    </span>
                  </div>

                  <div className="mt-2 flex justify-between border-t border-slate-200 pt-3 text-sm">
                    <span className="font-semibold text-slate-700">
                      Outstanding
                    </span>
                    <span className="font-bold text-[#102b50]">
                      {formatCurrency(selectedInvoice.outstanding_amount)}
                    </span>
                  </div>
                </div>
              )}

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Payment Amount (₹) *
                </label>

                <input
                  type="number"
                  name="amount"
                  value={form.amount}
                  onChange={updateForm}
                  min="0.01"
                  step="0.01"
                  max={selectedInvoice?.outstanding_amount || undefined}
                  placeholder="Enter amount"
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Payment Date *
                  </label>

                  <input
                    type="date"
                    name="payment_date"
                    value={form.payment_date}
                    onChange={updateForm}
                    required
                    className="w-full rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Payment Mode *
                  </label>

                  <select
                    name="payment_mode"
                    value={form.payment_mode}
                    onChange={updateForm}
                    required
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                  >
                    {paymentModes.map((mode) => (
                      <option key={mode} value={mode}>
                        {mode}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Transaction Reference
                </label>

                <input
                  type="text"
                  name="reference_number"
                  value={form.reference_number}
                  onChange={updateForm}
                  placeholder="UTR / Cheque number / Transaction ID"
                  className="w-full rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Remarks
                </label>

                <textarea
                  name="remarks"
                  value={form.remarks}
                  onChange={updateForm}
                  rows="2"
                  placeholder="Optional payment remarks"
                  className="w-full resize-none rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                />
              </div>

              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closePaymentModal}
                  disabled={submitting}
                  className="rounded-lg border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-[#102b50] px-5 py-3 text-sm font-semibold text-white hover:bg-[#183d6c] disabled:opacity-60"
                >
                  {submitting ? 'Saving...' : 'Save Payment'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default Payments
