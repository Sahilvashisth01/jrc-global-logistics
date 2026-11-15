
import { useCallback, useEffect, useState } from 'react'
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  Users,
  RefreshCw,
  Mail,
  Phone,
} from 'lucide-react'
import toast from 'react-hot-toast'

import PageHeader from '../components/common/PageHeader'
import { supabase, isSupabaseConfigured } from '../services/supabase'

const emptyForm = {
  party_name: '',
  billing_address: '',
  gstin: '',
  state: '',
  state_code: '',
  contact_person: '',
  phone: '',
  email: '',
}

function Parties() {
  const [parties, setParties] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyForm)

  const fetchParties = useCallback(async () => {
    if (!isSupabaseConfigured) {
      toast.error('Supabase is not configured.')
      setLoading(false)
      return
    }

    setLoading(true)

    try {
      const { data, error } = await supabase
        .from('parties')
        .select('*')
        .order('party_name', { ascending: true })

      if (error) throw error

      setParties(data || [])
    } catch (error) {
      console.error('Party loading error:', error)
      toast.error(error.message || 'Unable to load parties.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchParties()
  }, [fetchParties])

  const filteredParties = parties.filter((party) => {
    const query = search.trim().toLowerCase()

    if (!query) return true

    return (
      party.party_name?.toLowerCase().includes(query) ||
      party.gstin?.toLowerCase().includes(query) ||
      party.contact_person?.toLowerCase().includes(query) ||
      party.phone?.toLowerCase().includes(query)
    )
  })

  function openAddModal() {
    setEditingId(null)
    setForm(emptyForm)
    setModalOpen(true)
  }

  function openEditModal(party) {
    setEditingId(party.id)

    setForm({
      party_name: party.party_name || '',
      billing_address: party.billing_address || '',
      gstin: party.gstin || '',
      state: party.state || '',
      state_code: party.state_code || '',
      contact_person: party.contact_person || '',
      phone: party.phone || '',
      email: party.email || '',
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

    const partyName = form.party_name.trim()
    const gstin = form.gstin.trim().toUpperCase()
    const stateCode = form.state_code.trim()

    if (!partyName) {
      toast.error('Party name is required.')
      return
    }

    // Basic GSTIN format validation.
    // This does not verify GST registration with the GST portal.
    if (
      gstin &&
      !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)
    ) {
      toast.error('Please enter a valid GSTIN format.')
      return
    }

    if (stateCode && !/^[0-9]{2}$/.test(stateCode)) {
      toast.error('State code must contain exactly two digits.')
      return
    }

    if (gstin && stateCode && gstin.slice(0, 2) !== stateCode) {
      toast.error('GSTIN state code does not match the entered state code.')
      return
    }

    const payload = {
      party_name: partyName,
      billing_address: form.billing_address.trim() || null,
      gstin: gstin || null,
      state: form.state.trim() || null,
      state_code: stateCode || null,
      contact_person: form.contact_person.trim() || null,
      phone: form.phone.trim() || null,
      email: form.email.trim() || null,
    }

    setSubmitting(true)

    try {
      let error

      if (editingId) {
        const result = await supabase
          .from('parties')
          .update(payload)
          .eq('id', editingId)

        error = result.error
      } else {
        const result = await supabase
          .from('parties')
          .insert(payload)

        error = result.error
      }

      if (error) throw error

      toast.success(
        editingId
          ? 'Party updated successfully.'
          : 'Party added successfully.'
      )

      closeModal()
      await fetchParties()
    } catch (error) {
      console.error('Party save error:', error)
      toast.error(error.message || 'Unable to save party.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete(party) {
    const confirmed = window.confirm(
      `Delete "${party.party_name}"?\n\nA party linked to an LR or invoice cannot be deleted.`
    )

    if (!confirmed) return

    try {
      // Check existing LR and invoice references.
      const [lrResult, invoiceResult] = await Promise.all([
        supabase
          .from('lr_records')
          .select('id', { count: 'exact', head: true })
          .eq('party_id', party.id),

        supabase
          .from('invoices')
          .select('id', { count: 'exact', head: true })
          .eq('party_id', party.id),
      ])

      if (lrResult.error) throw lrResult.error
      if (invoiceResult.error) throw invoiceResult.error

      if ((lrResult.count || 0) > 0 || (invoiceResult.count || 0) > 0) {
        toast.error(
          'This party has linked LRs or invoices and cannot be deleted.'
        )
        return
      }

      const { error } = await supabase
        .from('parties')
        .delete()
        .eq('id', party.id)

      if (error) throw error

      toast.success('Party deleted successfully.')
      await fetchParties()
    } catch (error) {
      console.error('Party deletion error:', error)
      toast.error(
        error.message || 'Unable to delete this party.'
      )
    }
  }

  return (
    <div>
      <PageHeader
        title="Party Management"
        description="Manage customer details, GSTIN and billing information."
        action={
          <button
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#102b50] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#183d6c]"
          >
            <Plus size={18} />
            Add Party
          </button>
        }
      />

      {/* Summary */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Total Parties</p>
            <div className="rounded-lg bg-blue-50 p-2 text-blue-700">
              <Users size={20} />
            </div>
          </div>

          <h2 className="mt-3 text-2xl font-bold text-slate-900">
            {parties.length}
          </h2>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Registered GSTINs</p>
            <div className="rounded-lg bg-green-50 p-2 text-green-700">
              <Users size={20} />
            </div>
          </div>

          <h2 className="mt-3 text-2xl font-bold text-slate-900">
            {parties.filter((party) => party.gstin).length}
          </h2>
        </div>
      </div>

      {/* Party Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">

        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-semibold text-slate-900">
              Saved Parties
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Customer and billing records.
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
                placeholder="Search parties..."
                className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-[#102b50] sm:w-64"
              />
            </div>

            <button
              onClick={fetchParties}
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
                <th className="px-5 py-4 font-semibold">Party Name</th>
                <th className="px-5 py-4 font-semibold">GSTIN</th>
                <th className="px-5 py-4 font-semibold">State</th>
                <th className="px-5 py-4 font-semibold">Contact</th>
                <th className="px-5 py-4 font-semibold">Phone / Email</th>
                <th className="px-5 py-4 text-right font-semibold">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan="6" className="px-5 py-12 text-center text-slate-500">
                    Loading parties...
                  </td>
                </tr>
              ) : filteredParties.length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-5 py-12 text-center text-slate-500">
                    {search
                      ? 'No matching parties found.'
                      : 'No parties added yet. Click Add Party to get started.'}
                  </td>
                </tr>
              ) : (
                filteredParties.map((party) => (
                  <tr key={party.id} className="hover:bg-slate-50">
                    <td className="min-w-48 px-5 py-4">
                      <p className="font-semibold text-[#102b50]">
                        {party.party_name}
                      </p>
                      <p className="mt-1 max-w-xs truncate text-xs text-slate-500">
                        {party.billing_address || 'No billing address'}
                      </p>
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                      {party.gstin || 'Unregistered / Not provided'}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                      {party.state
                        ? `${party.state} (${party.state_code || '—'})`
                        : '—'}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                      {party.contact_person || '—'}
                    </td>

                    <td className="min-w-44 px-5 py-4">
                      {party.phone && (
                        <p className="flex items-center gap-2 text-slate-600">
                          <Phone size={14} />
                          {party.phone}
                        </p>
                      )}

                      {party.email && (
                        <p className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                          <Mail size={14} />
                          {party.email}
                        </p>
                      )}

                      {!party.phone && !party.email && '—'}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => openEditModal(party)}
                          title="Edit party"
                          className="rounded-lg border border-slate-200 p-2 text-blue-700 hover:bg-blue-50"
                        >
                          <Pencil size={16} />
                        </button>

                        <button
                          onClick={() => handleDelete(party)}
                          title="Delete party"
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
          Showing {filteredParties.length} of {parties.length} parties
        </div>
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-100 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4">
          <div className="my-auto w-full max-w-2xl rounded-2xl bg-white shadow-xl">

            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editingId ? 'Edit Party' : 'Add New Party'}
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Enter customer and billing details.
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
                  Party Name *
                </label>

                <input
                  name="party_name"
                  value={form.party_name}
                  onChange={handleChange}
                  required
                  maxLength={150}
                  placeholder="Enter party / company name"
                  className="w-full rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Billing Address
                </label>

                <textarea
                  name="billing_address"
                  value={form.billing_address}
                  onChange={handleChange}
                  rows="2"
                  placeholder="Enter complete billing address"
                  className="w-full resize-none rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    GSTIN
                  </label>

                  <input
                    name="gstin"
                    value={form.gstin}
                    onChange={handleChange}
                    maxLength={15}
                    placeholder="15-character GSTIN"
                    className="w-full rounded-lg border border-slate-300 px-3 py-3 text-sm uppercase outline-none focus:border-[#102b50]"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    State
                  </label>

                  <input
                    name="state"
                    value={form.state}
                    onChange={handleChange}
                    placeholder="e.g. Rajasthan"
                    className="w-full rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    State Code
                  </label>

                  <input
                    name="state_code"
                    value={form.state_code}
                    onChange={handleChange}
                    maxLength={2}
                    inputMode="numeric"
                    placeholder="e.g. 08"
                    className="w-full rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                  />
                </div>
              </div>

              <div className="border-t border-slate-100 pt-4">
                <h3 className="mb-4 text-sm font-semibold text-slate-800">
                  Contact Information
                </h3>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Contact Person
                    </label>

                    <input
                      name="contact_person"
                      value={form.contact_person}
                      onChange={handleChange}
                      placeholder="Contact person's name"
                      className="w-full rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Phone
                    </label>

                    <input
                      type="tel"
                      name="phone"
                      value={form.phone}
                      onChange={handleChange}
                      placeholder="Phone number"
                      className="w-full rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Email
                    </label>

                    <input
                      type="email"
                      name="email"
                      value={form.email}
                      onChange={handleChange}
                      placeholder="billing@example.com"
                      className="w-full rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#102b50]"
                    />
                  </div>
                </div>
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
                  disabled={submitting}
                  className="rounded-lg bg-[#102b50] px-5 py-3 text-sm font-semibold text-white hover:bg-[#183d6c] disabled:opacity-60"
                >
                  {submitting
                    ? 'Saving...'
                    : editingId
                      ? 'Update Party'
                      : 'Save Party'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default Parties
