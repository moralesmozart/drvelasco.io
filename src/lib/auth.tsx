import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { supabase, isSupabaseConfigured } from './supabase'
import type { AvatarChoice } from '../components/Avatar'

interface AuthUser {
  id: string
  email: string
  name: string
  avatar?: AvatarChoice
}

interface AuthState {
  user: AuthUser | null
  loading: boolean
  /** Redirects to Google; access is decided on the server (no rules in the browser) */
  signInWithGoogle(): Promise<void>
  enterDemo(): void
  updateName(name: string): Promise<void>
  updateAvatar(avatar: AvatarChoice): Promise<void>
  signOut(): Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)
const demoUser = (): AuthUser => {
  let name = 'Demo'
  let avatar: AvatarChoice | undefined
  try {
    name = localStorage.getItem('demo-name') || 'Demo'
    avatar = JSON.parse(localStorage.getItem('demo-avatar') || 'null') ?? undefined
  } catch { /* ignore */ }
  return { id: 'demo', email: 'demo@example.com', name, avatar }
}

function nameFromEmail(email: string) {
  const base = email.split('@')[0].replace(/[._-]+/g, ' ')
  return base.replace(/\b\w/g, (c) => c.toUpperCase())
}

async function checkAdmin() {
  const { data, error } = await supabase!.rpc('is_admin')
  return !error && data === true
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!isSupabaseConfigured) {
      try { if (sessionStorage.getItem('demo-session')) setUser(demoUser()) } catch { /* ignore */ }
      setLoading(false)
      return
    }
    const apply = async (incoming: { user: { id: string; email?: string; user_metadata?: { name?: string; avatar?: AvatarChoice } } } | null) => {
      let session = incoming
      if (session && !(await checkAdmin())) {
        // signed in with Google but not allowed: leave immediately, show a generic message
        try { sessionStorage.setItem('login-error', 'denied') } catch { /* ignore */ }
        await supabase!.auth.signOut()
        session = null
      }
      if (session) {
        const email = session.user.email ?? ''
        setUser({ id: session.user.id, email, name: session.user.user_metadata?.name ?? nameFromEmail(email), avatar: session.user.user_metadata?.avatar })
      } else {
        setUser(null)
      }
      setLoading(false)
    }
    supabase!.auth.getSession().then(({ data }) => {
      void apply(data.session)
      // tidy the address bar after coming back from Google (?code=…&login=1)
      const q = new URLSearchParams(location.search)
      if (q.has('code') || q.has('login') || q.has('error')) history.replaceState(null, '', location.pathname + (location.hash || '#/login'))
    })
    const { data: sub } = supabase!.auth.onAuthStateChange((_e, session) => { void apply(session) })
    return () => sub.subscription.unsubscribe()
  }, [])

  // "Last activity" for the team list: ping while the app is open (the server keeps at most one write per 2 min)
  const signedIn = !!user && isSupabaseConfigured
  useEffect(() => {
    if (!signedIn) return
    const ping = () => { if (document.visibilityState === 'visible') void supabase!.rpc('touch_presence') }
    ping()
    const id = setInterval(ping, 3 * 60_000)
    document.addEventListener('visibilitychange', ping)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', ping) }
  }, [signedIn])

  const value: AuthState = {
    user,
    loading,
    async signInWithGoogle() {
      if (!supabase) return
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${location.origin}${location.pathname}?login=1`, queryParams: { prompt: 'select_account' } },
      })
      if (error) throw error
    },
    enterDemo() {
      try { sessionStorage.setItem('demo-session', '1') } catch { /* ignore */ }
      setUser(demoUser())
    },
    async updateName(name) {
      const clean = name.trim()
      if (!clean || !user) return
      if (supabase) {
        const { error } = await supabase.auth.updateUser({ data: { name: clean } })
        if (error) throw error
      } else {
        try { localStorage.setItem('demo-name', clean) } catch { /* ignore */ }
      }
      setUser({ ...user, name: clean })
    },
    async updateAvatar(avatar) {
      if (!user) return
      if (supabase) {
        const { error } = await supabase.auth.updateUser({ data: { avatar } })
        if (error) throw error
      } else {
        try { localStorage.setItem('demo-avatar', JSON.stringify(avatar)) } catch { /* ignore */ }
      }
      setUser({ ...user, avatar })
    },
    async signOut() {
      if (supabase) await supabase.auth.signOut()
      try { sessionStorage.removeItem('demo-session') } catch { /* ignore */ }
      setUser(null)
    },
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth outside AuthProvider')
  return ctx
}
