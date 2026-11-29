import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** When env vars are missing the app runs in demo mode (data lives in this browser only). */
export const isSupabaseConfigured = Boolean(url && anonKey)

// PKCE: the Google sign-in comes back with ?code=… (keeps the #/route part of the URL free for the app)
export const supabase = isSupabaseConfigured ? createClient(url!, anonKey!, { auth: { flowType: 'pkce', detectSessionInUrl: true } }) : null
