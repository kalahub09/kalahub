import { Platform } from 'react-native'

const defaultHost = Platform.OS === 'android' ? '10.0.2.2:4174' : '127.0.0.1:4174'

export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_URL ?? `http://${defaultHost}`).replace(/\/+$/, '')
export const PRIVACY_POLICY_URL = process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL?.trim() ?? ''

export function trackingSocketUrl(code: string, role: 'customer' | 'professional') {
  const socketBase = API_BASE_URL.replace(/^http/, 'ws')
  return `${socketBase}/ws?code=${encodeURIComponent(code)}&role=${role}`
}
