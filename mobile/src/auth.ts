import AsyncStorage from '@react-native-async-storage/async-storage'
import { getApps, initializeApp } from 'firebase/app'
import {
  getAuth,
  getReactNativePersistence,
  initializeAuth,
} from 'firebase/auth'
import { createClient } from '@supabase/supabase-js'
import { Platform } from 'react-native'

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  measurementId: process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID,
}

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim()
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim()

export const authConfigurationError = [
  !firebaseConfig.apiKey || !firebaseConfig.authDomain || !firebaseConfig.projectId || !firebaseConfig.appId,
  !supabaseUrl || !supabaseAnonKey,
].some(Boolean)
  ? 'Firebase and Supabase client configuration is missing. Add the EXPO_PUBLIC_* values from .env.example.'
  : ''

export const googleClientIds = {
  expoClientId: process.env.EXPO_PUBLIC_GOOGLE_EXPO_CLIENT_ID ?? 'missing-client-id',
  androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ?? 'missing-client-id',
  iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? 'missing-client-id',
  webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? 'missing-client-id',
}

export const googleAuthAvailable = Platform.OS === 'web'
  ? Boolean(process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID)
  : Boolean(
      process.env.EXPO_PUBLIC_GOOGLE_EXPO_CLIENT_ID
      || process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID
      || process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
    )

export const firebaseApp = authConfigurationError ? null : getApps()[0] ?? initializeApp(firebaseConfig)
export const firebaseAuth = firebaseApp
  ? Platform.OS === 'web'
    ? getAuth(firebaseApp)
    : initializeAuth(firebaseApp, {
        persistence: getReactNativePersistence(AsyncStorage),
      })
  : null

export const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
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
