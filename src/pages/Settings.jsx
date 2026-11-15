
import { useEffect, useState } from 'react'
import { Save, RefreshCw, Settings as SettingsIcon } from 'lucide-react'
import toast from 'react-hot-toast'

import PageHeader from '../components/common/PageHeader'
import { supabase, isSupabaseConfigured } from '../services/supabase'

const initialForm = {
  company_name: 'JRC Global Logistics',
  address:
    '162, Dariba, Rajsamand RJ-313211, Teh. Railmagra, Distt. Rajsamand, Rajasthan - 313211',
  gstin: '08EVLPA0794M1Z3',
  state: 'Rajasthan',
  state_code: '08',
  phone: '9896393477',
  email: 'jrcgloballogistics@gmail.com',
  pan: 'EVLPA0794M',
  sac: '9965',
  bank_account_name: 'JRC GLOBAL LOGISTICS',
  bank_name: 'AU SMALL FINANCE BANK',
  bank_branch: 'FATEHNAGAR',
  bank_account_number: '2602224025316901',
  bank_ifsc: 'AUBL0002240',
}

const sections = [
  {
    title: 'Company Information',
    fields: [
      { name: 'company_name', label: 'Company Name', required: true },
      { name: 'phone', label: 'Contact Number' },
      { name: 'email', label: 'Email Address', type: 'email' },
      { name: 'address', label: 'Registered Address', full: true },
    ],
  },
  {
    title: 'Tax Information',
    fields: [
      { name: 'gstin', label: 'GSTIN' },
      { name: 'pan', label: 'PAN' },
      { name: 'state', label: 'State' },
      { name: 'state_code', label: 'State Code' },
      { name: 'sac', label: 'SAC Code' },
    ],
  },
  {
    title: 'Bank Details',
    fields: [
      { name: 'bank_account_name', label: 'Account Holder Name' },
      { name: 'bank_name', label: 'Bank Name' },
      { name: 'bank_branch', label: 'Branch' },
      { name: 'bank_account_number', label: 'Account Number' },
      { name: 'bank_ifsc', label: 'IFSC Code' },
    ],
  },
]


function Settings() {
  const [form, setForm] = useState(initialForm)
  const [recordId, setRecordId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    async function fetchSettings() {
      if (!isSupabaseConfigured) {
        toast.error('Supabase is not configured.')
        setLoading(false)
        return
      }

      try {
        const { data, error } = await supabase
          .from('company_settings')
          .select('*')
          .limit(1)
          .maybeSingle()

        if (error) throw error

        if (!data) {
          toast.error('Company settings record not found.')
          return
        }

        setRecordId(data.id)

        setForm({
          ...initialForm,
          ...data,
          company_name: data.company_name ?? initialForm.company_name,
          address: data.address ?? initialForm.address,
          gstin: data.gstin ?? initialForm.gstin,
          state: data.state ?? initialForm.state,
          state_code: data.state_code ?? initialForm.state_code,
          phone: data.phone ?? initialForm.phone,
          email: data.email ?? initialForm.email,
          pan: data.pan ?? initialForm.pan,
          sac: data.sac ?? initialForm.sac,
          bank_account_name:
            data.bank_account_name ?? initialForm.bank_account_name,
          bank_name: data.bank_name ?? initialForm.bank_name,
          bank_branch: data.bank_branch ?? initialForm.bank_branch,
          bank_account_number:
            data.bank_account_number ?? initialForm.bank_account_number,
          bank_ifsc: data.bank_ifsc ?? initialForm.bank_ifsc,
        })
      } catch (error) {
        console.error('Settings loading error:', error)
        toast.error(error.message || 'Unable to load company settings.')
      } finally {
        setLoading(false)
      }
    }

    fetchSettings()
  }, [])

  function handleChange(event) {
    const { name, value } = event.target

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }))
  }

  async function handleSubmit(event) {
    event.preventDefault()

    if (!recordId) {
      toast.error('Company settings record is not available.')
      return
    }

    if (!form.company_name.trim()) {
      toast.error('Company name is required.')
      return
    }

    setSaving(true)

    try {
      const payload = {
        company_name: form.company_name.trim(),
        address: form.address.trim() || null,
        gstin: form.gstin.trim() || null,
        state: form.state.trim() || null,
        state_code: form.state_code.trim() || null,
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        pan: form.pan.trim() || null,
        sac: form.sac.trim() || null,
        bank_account_name: form.bank_account_name.trim() || null,
        bank_name: form.bank_name.trim() || null,
        bank_branch: form.bank_branch.trim() || null,
        bank_account_number: form.bank_account_number.trim() || null,
        bank_ifsc: form.bank_ifsc.trim() || null,
        updated_at: new Date().toISOString(),
      }

      const { error } = await supabase
        .from('company_settings')
        .update(payload)
        .eq('id', recordId)

      if (error) throw error

      toast.success('Company settings saved successfully.')
    } catch (error) {
      console.error('Settings saving error:', error)
      toast.error(error.message || 'Unable to save company settings.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <PageHeader
        title="Settings"
        description="Manage company information, tax details and bank information."
      />

      <form onSubmit={handleSubmit} className="space-y-6">
        {sections.map((section) => (
          <section
            key={section.title}
            className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="flex items-center gap-3 border-b border-slate-100 p-5">
              <SettingsIcon size={19} className="text-[#102b50]" />
              <h2 className="font-semibold text-slate-900">
                {section.title}
              </h2>
            </div>
            

            <div className="grid grid-cols-1 gap-5 p-5 sm:grid-cols-2">
              {section.fields.map((field) => (
                <div
                  key={field.name}
                  className={field.full ? 'sm:col-span-2' : ''}
                >
                  <label
                    htmlFor={field.name}
                    className="mb-2 block text-sm font-medium text-slate-700"
                  >
                    {field.label}
                    {field.required && ' *'}
                  </label>

                  {field.name === 'address' ? (
                    <textarea
                      id={field.name}
                      name={field.name}
                      value={form[field.name] || ''}
                      onChange={handleChange}
                      rows={3}
                      className="w-full rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#102b50] focus:ring-1 focus:ring-[#102b50]"
                    />
                  ) : (
                    <input
                      id={field.name}
                      name={field.name}
                      type={field.type || 'text'}
                      value={form[field.name] || ''}
                      onChange={handleChange}
                      required={field.required || false}
                      className="w-full rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#102b50] focus:ring-1 focus:ring-[#102b50]"
                    />
                  )}
                </div>
              ))}
            </div>
          </section>
        ))}

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => window.location.reload()}
            disabled={loading || saving}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw size={16} />
            Reload
          </button>

          <button
            type="submit"
            disabled={loading || saving || !recordId}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#102b50] px-5 py-3 text-sm font-semibold text-white hover:bg-[#183d6c] disabled:opacity-60"
          >
            <Save size={17} />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  )
}

export default Settings
