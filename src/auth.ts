import { initializeApp, getApps } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { createClient } from '@supabase/supabase-js'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
}

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim()
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()

export const authConfigurationError = [
  !firebaseConfig.apiKey || !firebaseConfig.authDomain || !firebaseConfig.projectId || !firebaseConfig.appId,
  !supabaseUrl || !supabaseAnonKey,
].some(Boolean)
  ? 'Firebase and Supabase client configuration is missing. Add the VITE_* values from .env.example.'
  : ''

export const firebaseApp = authConfigurationError ? null : getApps()[0] ?? initializeApp(firebaseConfig)
export const firebaseAuth = firebaseApp ? getAuth(firebaseApp) : null
export const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null

export type AuthUserInfo = {
  email: string
  displayName: string
}

export function getFirebaseAuth() {
  if (!firebaseAuth) throw new Error(authConfigurationError)
  return firebaseAuth
}

export async function syncSupabaseSession(idToken: string) {
  if (!supabase) throw new Error('Supabase is not configured.')
  const { error } = await supabase.auth.signInWithIdToken({
    provider: 'firebase',
    token: idToken,
  })
  if (error) throw error
}
