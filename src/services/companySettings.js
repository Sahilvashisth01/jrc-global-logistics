
import { supabase, isSupabaseConfigured } from './supabase'

export async function fetchCompanySettings() {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured.')
  }

  const { data, error } = await supabase
    .from('company_settings')
    .select('*')
    .limit(1)
    .maybeSingle()

  if (error) {
    throw error
  }

  if (!data) {
    throw new Error('Company settings record not found.')
  }

  return data
}
