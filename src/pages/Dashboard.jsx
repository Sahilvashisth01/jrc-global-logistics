
import { useCallback, useEffect, useState } from 'react'
import {
  ReceiptText,
  FileText,
  IndianRupee,
  Wallet,
  RefreshCw,
} from 'lucide-react'
import toast from 'react-hot-toast'

import PageHeader from '../components/common/PageHeader'
import StatCard from '../components/common/StatCard'
import { supabase, isSupabaseConfigured } from '../services/supabase'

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

function EmptyState({ message }) {
  return (
    <div className="flex min-h-36 items-center justify-center p-6 text-center text-sm text-slate-400">
      {message}
    </div>
  )
}

function Dashboard() {
  const [loading, setLoading] = useState(true)
  const [statistics, setStatistics] = useState({
    totalLRs: 0,
    totalInvoices: 0,
    totalBilled: 0,
    pendingPayments: 0,
  })
  const [recentLRs, setRecentLRs] = useState([])
  const [recentInvoices, setRecentInvoices] = useState([])

  const fetchDashboardData = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoading(false)
      toast.error('Supabase is not configured.')
      return
    }

    setLoading(true)

    try {
      const [lrCountResult, lrResult, invoiceResult] = await Promise.all([
        supabase
          .from('lr_records')
          .select('id', { count: 'exact', head: true }),

        supabase
          .from('lr_records')
          .select(
            'id, lr_number, lr_date, material, vehicle_number, destination, created_at'
          )
          .order('created_at', { ascending: false })
          .limit(5),

        supabase
          .from('invoice_payment_summary')
          .select(
            'invoice_id, invoice_number, invoice_date, invoice_amount, outstanding_amount, invoice_status, payment_status'
          )
          .order('invoice_date', { ascending: false }),
      ])

      if (lrCountResult.error) throw lrCountResult.error
      if (lrResult.error) throw lrResult.error
      if (invoiceResult.error) throw invoiceResult.error

      const issuedInvoices = (invoiceResult.data || []).filter(
        (invoice) => invoice.invoice_status === 'issued'
      )

      const totalBilled = issuedInvoices.reduce(
        (sum, invoice) => sum + Number(invoice.invoice_amount || 0),
        0
      )

      const pendingPayments = issuedInvoices.reduce(
        (sum, invoice) => sum + Number(invoice.outstanding_amount || 0),
        0
      )

      setStatistics({
        totalLRs: lrCountResult.count || 0,
        totalInvoices: issuedInvoices.length,
        totalBilled,
        pendingPayments,
      })

      setRecentLRs(lrResult.data || [])
      setRecentInvoices(issuedInvoices.slice(0, 5))
    } catch (error) {
      console.error('Dashboard loading error:', error)
      toast.error(error.message || 'Unable to load dashboard data.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchDashboardData()
  }, [fetchDashboardData])

  const statisticCards = [
    {
      title: 'Total LRs',
      value: statistics.totalLRs.toLocaleString('en-IN'),
      subtitle: 'All registered LR records',
      icon: ReceiptText,
      color: 'blue',
    },
    {
      title: 'Total Invoices',
      value: statistics.totalInvoices.toLocaleString('en-IN'),
      subtitle: 'Issued GST invoices',
      icon: FileText,
      color: 'green',
    },
    {
      title: 'Total Billed Amount',
      value: formatCurrency(statistics.totalBilled),
      subtitle: 'Total value of issued invoices',
      icon: IndianRupee,
      color: 'orange',
    },
    {
      title: 'Pending Payments',
      value: formatCurrency(statistics.pendingPayments),
      subtitle: 'Outstanding invoice balance',
      icon: Wallet,
      color: 'red',
    },
  ]

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="Overview of your logistics and billing operations."
        action={
          <button
            onClick={fetchDashboardData}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statisticCards.map((item) => (
          <StatCard key={item.title} {...item} />
        ))}
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Recent LRs */}
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 p-5">
            <div>
              <h2 className="font-semibold text-slate-900">
                Recent LR Records
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Latest lorry receipts
              </p>
            </div>

            <ReceiptText size={20} className="text-[#102b50]" />
          </div>

          {loading ? (
            <EmptyState message="Loading LR records..." />
          ) : recentLRs.length === 0 ? (
            <EmptyState message="No LR records found." />
          ) : (
            <div className="divide-y divide-slate-100">
              {recentLRs.map((lr) => (
                <div
                  key={lr.id}
                  className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#102b50]">
                      {lr.lr_number || '—'}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {lr.material || '—'} · {lr.vehicle_number || '—'}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {lr.destination || '—'}
                    </p>
                  </div>

                  <p className="text-xs text-slate-500">
                    {formatDate(lr.lr_date)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Invoices */}
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 p-5">
            <div>
              <h2 className="font-semibold text-slate-900">
                Recent Invoices
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Latest issued GST invoices
              </p>
            </div>

            <FileText size={20} className="text-[#102b50]" />
          </div>

          {loading ? (
            <EmptyState message="Loading invoices..." />
          ) : recentInvoices.length === 0 ? (
            <EmptyState message="No issued invoices found." />
          ) : (
            <div className="divide-y divide-slate-100">
              {recentInvoices.map((invoice) => (
                <div
                  key={invoice.invoice_id}
                  className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#102b50]">
                      {invoice.invoice_number}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {formatDate(invoice.invoice_date)}
                    </p>
                    <span className="mt-2 inline-block rounded-full bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700">
                      {invoice.payment_status || 'Pending'}
                    </span>
                  </div>

                  <p className="text-sm font-semibold text-slate-800">
                    {formatCurrency(invoice.invoice_amount)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="mt-6 rounded-xl border border-blue-100 bg-blue-50/60 p-5">
        <h3 className="text-sm font-semibold text-[#102b50]">
          Welcome to JRC Global Logistics
        </h3>

        <p className="mt-1 text-sm text-slate-600">
          Manage your Lorry Receipts, freight rates and GST invoices
          from one simple application.
        </p>
      </div>
    </div>
  )
}

export default Dashboard
