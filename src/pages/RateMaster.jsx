
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  RefreshCw,
  Calculator,
  IndianRupee,
} from 'lucide-react'
import toast from 'react-hot-toast'

import PageHeader from '../components/common/PageHeader'
import { supabase, isSupabaseConfigured } from '../services/supabase'

const emptyForm = {
  party_id: '',
  material: '',
  loading_location: '',
  destination: '',
  freight_rate: '',
}

function formatCurrency(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(value || 0))
}

function RateMaster() {
  const [rates, setRates] = useState([])
  const [parties, setParties] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyForm)

  const partyMap = useMemo(
    () => Object.fromEntries(parties.map((party) => [party.id, party])),
    [parties]
  )

  const fetchData = useCallback(async () => {
    if (!isSupabaseConfigured) {
      toast.error('Supabase is not configured.')
      setLoading(false)
      return
    }

    setLoading(true)

    try {
      const [rateResult, partyResult] = await Promise.all([
        supabase
          .from('rate_master')
          .select('*')
          .order('created_at', { ascending: false }),

        supabase
          .from('parties')
          .select('id, party_name')
          .order('party_name', { ascending: true }),
      ])

      if (rateResult.error) throw rateResult.error
      if (partyResult.error) throw partyResult.error

      setRates(rateResult.data || [])
      setParties(partyResult.data || [])
    } catch (error) {
      console.error('Rate master loading error:', error)
      toast.error(error.message || 'Unable to load freight rates.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const filteredRates = rates.filter((rate) => {
    const query = search.trim().toLowerCase()

    if (!query) return true

    return (
      partyMap[rate.party_id]?.party_name?.toLowerCase().includes(query) ||
      rate.material?.toLowerCase().includes(query) ||
      rate.loading_location?.toLowerCase().includes(query) ||
      rate.destination?.toLowerCase().includes(query)
    )
  })

  function openAddModal() {
    setEditingId(null)
    setForm(emptyForm)
    setModalOpen(true)
  }

  function openEditModal(rate) {
    setEditingId(rate.id)

    setForm({
      party_id: rate.party_id || '',
      material: rate.material || '',
      loading_location: rate.loading_location || '',
      destination: rate.destination || '',
      freight_rate: String(rate.freight_rate ?? ''),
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

    if (!form.party_id) {
      toast.error('Please select a party.')
      return
    }

    if (!form.material.trim()) {
      toast.error('Material is required.')
      return
    }

    if (!form.loading_location.trim() || !form.destination.trim()) {
      toast.error('Loading location and destination are required.')
      return
    }

    const freightRate = Number(form.freight_rate)

    if (!Number.isFinite(freightRate) || freightRate <= 0) {
      toast.error('Freight rate must be greater than zero.')
      return
    }

    const payload = {
      party_id: form.party_id,
      material: form.material.trim(),
      loading_location: form.loading_location.trim(),
      destination: form.destination.trim(),
      freight_rate: freightRate,
    }

    setSubmitting(true)

    try {
      let error

      if (editingId) {
        const result = await supabase
          .from('rate_master')
          .update(payload)
          .eq('id', editingId)

        error = result.error
      } else {
        const result = await supabase
          .from('rate_master')
          .insert(payload)

        error = result.error
      }

      if (error) {
        if (error.code === '23505') {
          throw new Error(
            'A rate already exists for this party, material and route.'
          )
        }

        throw error
      }

      toast.success(
        editingId
          ? 'Freight rate updated successfully.'
          : 'Freight rate added successfully.'
      )

      closeModal()
      await fetchData()
    } catch (error) {
      console.error('Rate save error:', error)
      toast.error(error.message || 'Unable to save freight rate.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete(rate) {
    const partyName = partyMap[rate.party_id]?.party_name || 'this party'

    const confirmed = window.confirm(
      `Delete the freight rate for ${partyName}?\n\n${rate.material}: ${rate.loading_location} to ${rate.destination}`
    )

    if (!confirmed) return

    try {
      const { error } = await supabase
        .from('rate_master')
        .delete()
        .eq('id', rate.id)

      if (error) throw error

      toast.success('Freight rate deleted successfully.')
      await fetchData()
    } catch (error) {
      console.error('Rate deletion error:', error)
      toast.error(error.message || 'Unable to delete freight rate.')
    }
  }

  return (
    <div>
      <PageHeader
        title="Party & Rate Master"
        description="Manage party-wise and destination-specific freight rates."
        action={
          <button
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#102b50] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#183d6c]"
          >
            <Plus size={18} />
            Add Freight Rate
          </button>
        }
      />

      {/* Summary cards */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Total Rate Entries</p>
            <Calculator size={20} className="text-blue-700" />
          </div>
          <h2 className="mt-3 text-2xl font-bold text-slate-900">
            {rates.length}
          </h2>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Parties Covered</p>
            <Calculator size={20} className="text-green-700" />
          </div>
          <h2 className="mt-3 text-2xl font-bold text-slate-900">
            {new Set(rates.map((rate) => rate.party_id)).size}
          </h2>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Average Freight Rate</p>
            <IndianRupee size={20} className="text-amber-700" />
          </div>
          <h2 className="mt-3 text-2xl font-bold text-slate-900">
            {formatCurrency(
              rates.length
                ? rates.reduce(
                    (sum, rate) => sum + Number(rate.freight_rate || 0),
                    0
                  ) / rates.length
                : 0
            )}
          </h2>
        </div>
      </div>

      {/* Rate table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-semibold text-slate-900">
              Saved Freight Rates
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Freight rate applicable per vehicle.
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
                placeholder="Search party, material, route..."
                className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-[#102b50] sm:w-72"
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
                <th className="px-5 py-4 font-semibold">Party</th>
                <th className="px-5 py-4 font-semibold">Material</th>
                <th className="px-5 py-4 font-semibold">Loading</th>
                <th className="px-5 py-4 font-semibold">Destination</th>
                <th className="px-5 py-4 font-semibold">Rate / Vehicle</th>
                <th className="px-5 py-4 text-right font-semibold">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan="6" className="px-5 py-12 text-center text-slate-500">
                    Loading freight rates...
                  </td>
                </tr>
              ) : filteredRates.length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-5 py-12 text-center text-slate-500">
                    {search
                      ? 'No matching rates found.'
                      : 'No freight rates added yet. Click Add Freight Rate to get started.'}
                  </td>
                </tr>
              ) : (
                filteredRates.map((rate) => (
                  <tr key={rate.id} className="hover:bg-slate-50">
                    <td className="min-w-40 px-5 py-4 font-semibold text-[#102b50]">
                      {partyMap[rate.party_id]?.party_name || '—'}
                    </td>

                    <td className="px-5 py-4 text-slate-600">
                      {rate.material}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                      {rate.loading_location}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                      {rate.destination}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 font-semibold text-slate-900">
                      {formatCurrency(rate.freight_rate)}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => openEditModal(rate)}
                          title="Edit rate"
                          className="rounded-lg border border-slate-200 p-2 text-blue-700 hover:bg-blue-50"
                        >
                          <Pencil size={16} />
                        </button>

                        <button
                          onClick={() => handleDelete(rate)}
                          title="Delete rate"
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
          Showing {filteredRates.length} of {rates.length} rate entries
        </div>
      </div>

      {/* Add / Edit modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-100 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4">
          <div className="my-auto w-full max-w-xl rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editingId ? 'Edit Freight Rate' : 'Add Freight Rate'}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Configure a party-specific transportation rate.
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

            <form onSubmit={handleSubmit} className="space-y-5 p-5">
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Select Party *
                </label>

                <select
                  name="party_id"
                  value={form.party_id}
                  onChange={handleChange}
                  required
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                >
                  <option value="">Choose party</option>
                  {parties.map((party) => (
                    <option key={party.id} value={party.id}>
                      {party.party_name}
                    </option>
                  ))}
                </select>

                {parties.length === 0 && (
                  <p className="mt-2 text-xs text-amber-700">
                    Add a party in Party Management first.
                  </p>
                )}
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Material *
                </label>
                <input
                  name="material"
                  value={form.material}
                  onChange={handleChange}
                  required
                  placeholder="e.g. Cement, Steel, Grains"
                  className="w-full rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Loading Location *
                  </label>
                  <input
                    name="loading_location"
                    value={form.loading_location}
                    onChange={handleChange}
                    required
                    placeholder="e.g. Jaipur"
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
                    placeholder="e.g. Delhi"
                    className="w-full rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Freight Rate per Vehicle (₹) *
                </label>
                <input
                  type="number"
                  name="freight_rate"
                  value={form.freight_rate}
                  onChange={handleChange}
                  min="0.01"
                  step="0.01"
                  required
                  placeholder="Enter freight rate"
                  className="w-full rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                />
                <p className="mt-2 text-xs text-slate-500">
                  This rate will be used when matching the party, material and route during invoice creation.
                </p>
              </div>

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
                      ? 'Update Rate'
                      : 'Save Rate'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default RateMaster
