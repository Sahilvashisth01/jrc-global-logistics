
import { createContext, useContext, useEffect, useState } from 'react'
import { supabase, isSupabaseConfigured } from '../services/supabase'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [authError, setAuthError] = useState('')

  useEffect(() => {
    let mounted = true

    async function syncSession(currentSession) {
      if (!mounted) return

      setSession(currentSession)
      setProfile(null)
      setAuthError('')

      if (!currentSession) {
        setLoading(false)
        return
      }

      setLoading(true)

      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, is_admin')
        .eq('id', currentSession.user.id)
        .single()

      if (!mounted) return

      if (error) {
        setAuthError(error.message)
        setLoading(false)
        return
      }

      if (!data || data.is_admin !== true) {
        setAuthError('This account is not authorized as an administrator.')
        setLoading(false)
        await supabase.auth.signOut()
        return
      }

      setProfile(data)
      setLoading(false)
    }

    if (!isSupabaseConfigured) {
      setAuthError('Supabase is not configured. Check your .env.local file.')
      setLoading(false)
      return
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      void syncSession(currentSession)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  async function login(email, password) {
    if (!isSupabaseConfigured) {
      return { error: new Error('Supabase is not configured.') }
    }

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })

    return { error }
  }

  async function logout() {
    if (!isSupabaseConfigured) return

    const { error } = await supabase.auth.signOut()

    if (error) {
      throw error
    }
  }

  const value = {
    session,
    user: session?.user ?? null,
    profile,
    loading,
    authError,
    isAdmin: profile?.is_admin === true,
    login,
    logout,
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider.')
  }

  return context
}
