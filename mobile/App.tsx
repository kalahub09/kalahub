import { StatusBar } from 'expo-status-bar'
import * as Location from 'expo-location'
import * as ImagePicker from 'expo-image-picker'
import * as Crypto from 'expo-crypto'
import * as SecureStore from 'expo-secure-store'
import DateTimePicker from '@react-native-community/datetimepicker'
import { useLocalSearchParams, useRouter } from 'expo-router'
import {
  ArrowUpRight,
  Award,
  BriefcaseBusiness,
  BookOpen,
  CalendarDays,
  Camera,
  Check,
  ChevronRight,
  Compass,
  CreditCard,
  Hammer,
  Heart,
  Images,
  LocateFixed,
  MapPin,
  MessageCircle,
  Moon,
  Navigation,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  Trash2,
  UserRound,
  Users,
  Wallet,
  Wrench,
  X,
  Zap,
} from 'lucide-react-native'
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native'
import type { ViewProps } from 'react-native'
import type { Region } from 'react-native-maps'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { API_BASE_URL, PRIVACY_POLICY_URL, trackingSocketUrl } from './src/config'
import MobileAuthGate from './src/AuthGate'
import { supabase } from './src/auth'
import type { AuthUserInfo } from './src/auth'
import { KalahubMark } from './src/KalahubMark'
import { skillCount, skillGroups } from './src/skillsCatalog'

type MapViewType = import('react-native-maps').default

const WebMapFallback = forwardRef<MapViewType, ViewProps>((props, ref) => {
  useImperativeHandle(ref, () => ({
    animateToRegion: () => undefined,
  } as unknown as MapViewType))
  return <View {...props} />
})

const nativeMaps = Platform.OS === 'web'
  ? null
  : require('react-native-maps') as typeof import('react-native-maps')
const MapView = (nativeMaps?.default ?? WebMapFallback) as typeof import('react-native-maps').default
const Callout = (nativeMaps?.Callout ?? (() => null)) as typeof import('react-native-maps').Callout
const Circle = (nativeMaps?.Circle ?? (() => null)) as typeof import('react-native-maps').Circle
const Marker = (nativeMaps?.Marker ?? (() => null)) as typeof import('react-native-maps').Marker
const PROVIDER_GOOGLE = nativeMaps?.PROVIDER_GOOGLE ?? 'google'

const getPreferenceItem = async (key: string) => {
  if (Platform.OS === 'web') return globalThis.localStorage.getItem(key)
  return SecureStore.getItemAsync(key)
}

const setPreferenceItem = async (key: string, value: string) => {
  if (Platform.OS === 'web') {
    globalThis.localStorage.setItem(key, value)
    return
  }
  await SecureStore.setItemAsync(key, value)
}

type Role = 'customer' | 'professional'
type Tab = 'explore' | 'skills' | 'jobs' | 'profile'
type Theme = 'light' | 'dark'
type ProfileDetails = { name: string; email: string; phone: string }
type SavedLocation = { label: string; latitude: number; longitude: number }
type AppPreferences = { profile: ProfileDetails; profilePhotoUri: string | null; addresses: string[]; savedIds: number[]; theme: Theme; location: SavedLocation }
type ProfileSection = 'personal' | 'addresses' | 'saved' | 'help' | 'privacy' | 'referral' | 'payments' | null
type LocationPoint = {
  latitude: number
  longitude: number
  accuracy: number
  timestamp: number
}
type PublicWorkerLocation = {
  id: string
  display_name: string | null
  skill: string | null
  location_label: string | null
  latitude: number
  longitude: number
}

const defaultPreferences: AppPreferences = {
  profile: { name: 'Sana N.', email: '', phone: '' },
  profilePhotoUri: null,
  addresses: [],
  savedIds: [],
  theme: 'light',
  location: { label: 'Tiruppur', latitude: 11.1085, longitude: 77.3411 },
}
const supportEmail = 'kalahub09@gmail.com'

function parsePreferences(value: unknown): AppPreferences {
  if (typeof value !== 'object' || value === null) throw new Error('Saved preferences are not an object.')
  const stored = value as Partial<AppPreferences>
  const profile = stored.profile
  if (!profile || typeof profile !== 'object'
    || typeof profile.name !== 'string'
    || typeof profile.email !== 'string'
    || typeof profile.phone !== 'string') {
    throw new Error('Saved profile details are invalid.')
  }
  if (stored.profilePhotoUri !== undefined && stored.profilePhotoUri !== null && typeof stored.profilePhotoUri !== 'string') {
    throw new Error('Saved profile photo is invalid.')
  }
  if (!Array.isArray(stored.addresses) || !stored.addresses.every((address) => typeof address === 'string')) {
    throw new Error('Saved addresses are invalid.')
  }
  if (!Array.isArray(stored.savedIds) || !stored.savedIds.every((id) => typeof id === 'number')) {
    throw new Error('Saved professionals are invalid.')
  }
  if (stored.theme !== 'light' && stored.theme !== 'dark') throw new Error('Saved theme is invalid.')
  const location = stored.location
  const savedLocation = location && typeof location === 'object'
    && typeof location.label === 'string' && Boolean(location.label.trim())
    && typeof location.latitude === 'number' && Number.isFinite(location.latitude) && Math.abs(location.latitude) <= 90
    && typeof location.longitude === 'number' && Number.isFinite(location.longitude) && Math.abs(location.longitude) <= 180
    ? { label: location.label, latitude: location.latitude, longitude: location.longitude }
    : defaultPreferences.location
  return {
    profile: { name: profile.name, email: profile.email, phone: profile.phone },
    profilePhotoUri: typeof stored.profilePhotoUri === 'string' ? stored.profilePhotoUri : null,
    addresses: stored.addresses,
    savedIds: stored.savedIds,
    theme: stored.theme,
    location: savedLocation,
  }
}
type TrackingMessage = {
  type?: string
  role?: string
  peerConnected?: boolean
  latitude?: unknown
  longitude?: unknown
  accuracy?: unknown
  timestamp?: unknown
  message?: string
}
type Professional = {
  id: number
  name: string
  skill: string
  category: string
  rating: number
  price: string
  initials: string
  latitude: number
  longitude: number
}

const demoJobId = 'kalahub-demo-accepted-request'
const referralCode = 'KALAHUB10'
const demoServiceRadiusKm = 50
const defaultRegion: Region = {
  latitude: 11.1085,
  longitude: 77.3411,
  latitudeDelta: 0.035,
  longitudeDelta: 0.035,
}

function distanceInKilometers(from: { latitude: number; longitude: number }, to: { latitude: number; longitude: number }) {
  const radians = (degrees: number) => degrees * Math.PI / 180
  const latitudeDifference = radians(to.latitude - from.latitude)
  const longitudeDifference = radians(to.longitude - from.longitude)
  const haversine = Math.min(1, Math.sin(latitudeDifference / 2) ** 2
    + Math.cos(radians(from.latitude)) * Math.cos(radians(to.latitude)) * Math.sin(longitudeDifference / 2) ** 2
  )
  return 6371 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine))
}

const professionals: Professional[] = [
  { id: 1, name: 'Arun Kumar', skill: 'Wood restorer', category: 'Craft', rating: 4.9, price: 'From ₹800', initials: 'AK', latitude: 11.113, longitude: 77.342 },
  { id: 2, name: 'Meera Iyer', skill: 'Traditional potter', category: 'Craft', rating: 4.8, price: 'Custom pricing', initials: 'MI', latitude: 11.099, longitude: 77.354 },
  { id: 3, name: 'R. Venkatesh', skill: 'CNC machine operator', category: 'Technical', rating: 4.7, price: 'From ₹1,200', initials: 'RV', latitude: 11.106, longitude: 77.323 },
  { id: 4, name: 'Lakshmi Soundar', skill: 'Antique restorer', category: 'Craft', rating: 4.9, price: 'Custom pricing', initials: 'LS', latitude: 11.126, longitude: 77.356 },
  { id: 5, name: 'Karthik M.', skill: 'Electrician', category: 'Repairs', rating: 4.8, price: 'From ₹500', initials: 'KM', latitude: 11.092, longitude: 77.333 },
  { id: 6, name: 'Nila Frames', skill: 'Photographer', category: 'Creative', rating: 4.9, price: 'From ₹1,500', initials: 'NF', latitude: 11.12, longitude: 77.31 },
  { id: 7, name: 'Muthu Selvam', skill: 'Blacksmith', category: 'Craft', rating: 4.7, price: 'Custom pricing', initials: 'MS', latitude: 11.083, longitude: 77.365 },
  { id: 8, name: 'S. Prakash', skill: 'Furniture carpenter', category: 'Repairs', rating: 4.8, price: 'From ₹700', initials: 'SP', latitude: 11.134, longitude: 77.33 },
]

const categories = ['All skills', 'Craft', 'Repairs', 'Technical', 'Creative']

function isLocationMessage(message: TrackingMessage): message is TrackingMessage & LocationPoint {
  return message.type === 'location'
    && typeof message.latitude === 'number' && Number.isFinite(message.latitude)
    && typeof message.longitude === 'number' && Number.isFinite(message.longitude)
    && typeof message.accuracy === 'number' && Number.isFinite(message.accuracy)
    && typeof message.timestamp === 'number' && Number.isFinite(message.timestamp)
}

function asLocationPoint(message: TrackingMessage): LocationPoint | null {
  if (!isLocationMessage(message)) return null
  return {
    latitude: message.latitude,
    longitude: message.longitude,
    accuracy: message.accuracy,
    timestamp: message.timestamp,
  }
}

function useDeviceLocation(
  enabled: boolean,
  onLocation: (point: LocationPoint) => void,
  onError: (message: string) => void,
) {
  const callbacks = useRef({ onLocation, onError })

  useEffect(() => {
    callbacks.current = { onLocation, onError }
  }, [onLocation, onError])

  useEffect(() => {
    if (!enabled) return
    let active = true
    let subscription: Location.LocationSubscription | null = null

    void (async () => {
      const permission = await Location.requestForegroundPermissionsAsync()
      if (permission.status !== 'granted') {
        throw new Error('Allow location access in device settings to share your live position.')
      }

      subscription = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: 1000,
          distanceInterval: 5,
        },
        (position) => {
          if (!active) return
          callbacks.current.onLocation({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy ?? 0,
            timestamp: position.timestamp,
          })
        },
      )

      if (!active) subscription.remove()
    })().catch((error: unknown) => {
      if (!active) return
      callbacks.current.onError(error instanceof Error ? error.message : 'Could not read the device location.')
    })

    return () => {
      active = false
      subscription?.remove()
    }
  }, [enabled])
}

function sendLocation(socket: WebSocket | null, point: LocationPoint) {
  if (socket?.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: 'location', ...point }))
  }
}

function getLocalToday() {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return today
}

function App({ authUser, onSignOut }: { authUser: AuthUserInfo; onSignOut: () => void }) {
  const [role, setRole] = useState<Role>('customer')
  const [preferences, setPreferences] = useState<AppPreferences>(defaultPreferences)
  const [preferencesLoaded, setPreferencesLoaded] = useState(false)
  const [preferencesMessage, setPreferencesMessage] = useState('')
  const [profileSection, setProfileSection] = useState<ProfileSection>(null)
  const [profileDraft, setProfileDraft] = useState(defaultPreferences.profile)
  const [addressDraft, setAddressDraft] = useState('')
  const [helpDraft, setHelpDraft] = useState('')
  const [supportMessage, setSupportMessage] = useState('')
  const [locationPickerOpen, setLocationPickerOpen] = useState(false)
  const [locationDraft, setLocationDraft] = useState('')
  const [locationSearchMessage, setLocationSearchMessage] = useState('')
  const [locationSearching, setLocationSearching] = useState(false)
  const [requestLocationOpen, setRequestLocationOpen] = useState(false)
  const [serviceAddressDraft, setServiceAddressDraft] = useState('')
  const [requestLocationMessage, setRequestLocationMessage] = useState('')
  const [minimumPreferredDate, setMinimumPreferredDate] = useState(getLocalToday)
  const [preferredDate, setPreferredDate] = useState(getLocalToday)
  const [preferredDatePickerOpen, setPreferredDatePickerOpen] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'razorpay'>('cod')
  const [referralMessage, setReferralMessage] = useState('')
  const [profilePhotoMessage, setProfilePhotoMessage] = useState('')
  const [addressMessage, setAddressMessage] = useState('')
  const [completionPhotoUri, setCompletionPhotoUri] = useState<string | null>(null)
  const [completionPhotoSubmitted, setCompletionPhotoSubmitted] = useState(false)
  const [completionPhotoMessage, setCompletionPhotoMessage] = useState('')
  const [customerRating, setCustomerRating] = useState(0)
  const [reviewComment, setReviewComment] = useState('')
  const [reviewSubmitted, setReviewSubmitted] = useState(false)
  const [reviewMessage, setReviewMessage] = useState('')
  const { profilePhotoUri, addresses, savedIds, theme, location } = preferences
  const profile = authUser
    ? {
        name: authUser.displayName || authUser.email.split('@')[0] || preferences.profile.name,
        email: authUser.email,
        phone: preferences.profile.phone,
      }
    : preferences.profile
  const colors = useMemo(() => getColors(theme), [theme])
  const styles = useMemo(() => createStyles(colors), [colors])
  const router = useRouter()
  const routeParams = useLocalSearchParams<{ screen?: string }>()
  const tab: Tab = routeParams.screen === 'skills' || routeParams.screen === 'jobs' || routeParams.screen === 'profile'
    ? routeParams.screen
    : 'explore'
  const setTab = (next: Tab) => router.setParams({ screen: next })
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All skills')
  const [selectedId, setSelectedId] = useState<number | null>(1)
  const [userPosition, setUserPosition] = useState<LocationPoint | null>(null)
  const [publicWorkerLocations, setPublicWorkerLocations] = useState<PublicWorkerLocation[]>([])
  const [locationMessage, setLocationMessage] = useState('')
  const [requestMessage, setRequestMessage] = useState('')
  const [jobAccepted, setJobAccepted] = useState(false)
  const [jobStarted, setJobStarted] = useState(false)
  const [jobStartCode, setJobStartCode] = useState('')
  const [jobStartCodeExpiresAt, setJobStartCodeExpiresAt] = useState(0)
  const [expiredJobStartCodeAt, setExpiredJobStartCodeAt] = useState(0)
  const [jobStartCodeAttempts, setJobStartCodeAttempts] = useState(0)
  const [jobStartCodeInput, setJobStartCodeInput] = useState('')
  const [jobStartCodeMessage, setJobStartCodeMessage] = useState('')
  const [sharingLocation, setSharingLocation] = useState(false)
  const [trackingCode, setTrackingCode] = useState('')
  const [professionalPosition, setProfessionalPosition] = useState<LocationPoint | null>(null)
  const [customerPosition, setCustomerPosition] = useState<LocationPoint | null>(null)
  const [professionalStatus, setProfessionalStatus] = useState('')
  const [gpsStatus, setGpsStatus] = useState('')
  const [codeInput, setCodeInput] = useState('')
  const [activeCode, setActiveCode] = useState('')
  const [shareCustomerLocation, setShareCustomerLocation] = useState(false)
  const [customerStatus, setCustomerStatus] = useState('')
  const [customerError, setCustomerError] = useState('')
  const [customerPositionForMap, setCustomerPositionForMap] = useState<LocationPoint | null>(null)
  const professionalSocket = useRef<WebSocket | null>(null)
  const customerSocket = useRef<WebSocket | null>(null)
  const latestProfessionalPosition = useRef<LocationPoint | null>(null)
  const latestCustomerPosition = useRef<LocationPoint | null>(null)
  const mapRef = useRef<MapViewType | null>(null)
  const pendingAddressSaveMessage = useRef('')

  useEffect(() => {
    if (!supabase) return
    let active = true
    void supabase
      .from('public_worker_locations')
      .select('id, display_name, skill, location_label, latitude, longitude')
      .then(({ data, error }) => {
        if (!active) return
        if (error) {
          console.error('Could not load public worker locations.', error)
          return
        }
        setPublicWorkerLocations((data ?? []) as PublicWorkerLocation[])
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!jobStartCodeExpiresAt) return
    const timer = setTimeout(
      () => setExpiredJobStartCodeAt(jobStartCodeExpiresAt),
      Math.max(0, jobStartCodeExpiresAt - Date.now()),
    )
    return () => clearTimeout(timer)
  }, [jobStartCodeExpiresAt])

  useEffect(() => {
    let active = true
    getPreferenceItem('kalahub.preferences.v1')
      .then((raw) => {
        if (!active || !raw) return
        try {
          // SecureStore is asynchronous, so restore profile preferences after the first render.
          // oxlint-disable-next-line react(set-state-in-effect)
          setPreferences(parsePreferences(JSON.parse(raw)))
        } catch (error) {
          console.error('Could not parse saved Kalahub preferences.', error)
          // Surface invalid persisted data while the app recovers with defaults.
          // oxlint-disable-next-line react(set-state-in-effect)
          setPreferencesMessage('Saved settings could not be read. New changes will be saved securely.')
        }
      })
      .catch((error: unknown) => {
        if (!active) return
        console.error('Could not read Kalahub preferences from secure storage.', error)
        setPreferencesMessage('Secure storage is unavailable. Profile changes may not persist.')
      })
      .finally(() => {
        if (active) setPreferencesLoaded(true)
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!preferencesLoaded) return
    let active = true
    setPreferenceItem('kalahub.preferences.v1', JSON.stringify(preferences))
      .then(() => {
        if (!active) return
        setPreferencesMessage('')
        if (pendingAddressSaveMessage.current) {
          setAddressMessage(pendingAddressSaveMessage.current)
          pendingAddressSaveMessage.current = ''
        }
      })
      .catch((error: unknown) => {
        if (!active) return
        console.error('Could not save Kalahub preferences to secure storage.', error)
        setPreferencesMessage('Changes could not be saved securely on this device.')
        if (pendingAddressSaveMessage.current) {
          setAddressMessage('This address change could not be saved securely. Please try again.')
          pendingAddressSaveMessage.current = ''
        }
      })
    return () => { active = false }
  }, [preferences, preferencesLoaded])

  const updatePreference = <K extends keyof AppPreferences,>(key: K, value: AppPreferences[K]) => {
    setPreferences((current) => ({ ...current, [key]: value }))
  }
  const selectPhoto = async (target: 'profile' | 'completion', source: 'camera' | 'library') => {
    const setMessage = target === 'profile' ? setProfilePhotoMessage : setCompletionPhotoMessage
    setMessage('')
    try {
      const permission = source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync()
      if (!permission.granted) {
        setMessage(source === 'camera'
          ? 'Camera access is needed to take a photo. Allow it in your device settings and try again.'
          : 'Photo-library access is needed to choose a photo. Allow it in your device settings and try again.')
        return
      }

      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: target === 'profile' ? [1, 1] : [4, 3],
        quality: 0.8,
      }
      const result = source === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options)
      if (result.canceled) return

      const uri = result.assets[0]?.uri
      if (!uri) throw new Error('The selected photo could not be opened.')

      if (target === 'profile') {
        updatePreference('profilePhotoUri', uri)
      } else {
        setCompletionPhotoUri(uri)
      }
    } catch (error) {
      console.error(`Could not select the ${target} photo.`, error)
      setMessage(error instanceof Error ? error.message : 'The photo could not be selected.')
    }
  }
  const submitRepairReview = () => {
    if (!customerRating) {
      setReviewMessage('Choose a star rating before confirming the repair.')
      return
    }
    setReviewMessage('')
    setReviewSubmitted(true)
  }
  const openProfileSection = (section: Exclude<ProfileSection, null>) => {
    if (!preferencesLoaded) {
      setPreferencesMessage('Loading saved settings. Please try again in a moment.')
      return
    }
    setPreferencesMessage('')
    if (section === 'personal') {
      setProfileDraft(profile)
      setProfilePhotoMessage('')
    }
    setProfileSection(section)
  }
  const toggleSavedProfessional = (id: number) => {
    updatePreference('savedIds', savedIds.includes(id) ? savedIds.filter((savedId) => savedId !== id) : [...savedIds, id])
  }
  const saveAddress = () => {
    const address = addressDraft.trim()
    if (!address) {
      setAddressMessage('Enter an address before saving.')
      return
    }
    if (addresses.includes(address)) {
      setAddressMessage('That address is already saved.')
      setAddressDraft('')
      return
    }
    pendingAddressSaveMessage.current = 'Address saved securely on this device.'
    updatePreference('addresses', [...addresses, address])
    setAddressDraft('')
    setAddressMessage('Saving address securely on this device…')
  }
  const removeSavedAddress = (address: string) => {
    pendingAddressSaveMessage.current = 'Address removed and saved securely on this device.'
    setAddressMessage('Removing address and saving securely on this device…')
    updatePreference('addresses', addresses.filter((saved) => saved !== address))
  }
  const openSupportEmail = async () => {
    const body = helpDraft.trim()
    if (!body) {
      setSupportMessage('Describe your question before opening the email app.')
      return
    }
    const url = `mailto:${supportEmail}?subject=${encodeURIComponent('Kalahub support')}&body=${encodeURIComponent(body)}`
    try {
      await Linking.openURL(url)
      setSupportMessage('Your email app opened with the support address and message.')
    } catch (error) {
      console.error('Could not open the support email app.', error)
      setSupportMessage(`Could not open an email app. You can email ${supportEmail} directly.`)
    }
  }
  const openPrivacyPolicy = async () => {
    if (!PRIVACY_POLICY_URL) {
      setPreferencesMessage('The privacy-policy URL is not configured for this build.')
      return
    }
    try {
      await Linking.openURL(PRIVACY_POLICY_URL)
    } catch (error) {
      console.error('Could not open the Kalahub privacy policy.', error)
      setPreferencesMessage('Could not open the privacy policy. Try again or use the link in the store listing.')
    }
  }
  const nearbyProfessionals = useMemo(() => professionals.filter((person) => (
    distanceInKilometers(location, { latitude: person.latitude, longitude: person.longitude }) <= demoServiceRadiusKm
  )), [location])
  const filteredProfessionals = useMemo(() => nearbyProfessionals.filter((person) => {
    const matchesQuery = `${person.name} ${person.skill}`.toLowerCase().includes(query.trim().toLowerCase())
    return matchesQuery && (category === 'All skills' || person.category === category)
  }), [category, nearbyProfessionals, query])
  const selectedProfessional = filteredProfessionals.find((person) => person.id === selectedId) ?? filteredProfessionals[0] ?? null
  const shareProGps = role === 'professional' && sharingLocation && Boolean(trackingCode)
  const shareCustomerGps = role === 'customer' && Boolean(activeCode) && shareCustomerLocation

  useDeviceLocation(shareProGps, (point) => {
    latestProfessionalPosition.current = point
    setUserPosition(point)
    setProfessionalPosition(point)
    setGpsStatus('GPS location is updating.')
    sendLocation(professionalSocket.current, point)
    if (supabase) {
      void supabase.rpc('update_worker_location', {
        p_latitude: point.latitude,
        p_longitude: point.longitude,
        p_location_label: location.label,
      }).then(({ error }) => {
        if (error) setProfessionalStatus(`GPS is updating, but the public worker location could not be saved: ${error.message}`)
      })
    }
  }, (message) => setGpsStatus(message))

  useDeviceLocation(shareCustomerGps, (point) => {
    latestCustomerPosition.current = point
    setCustomerPositionForMap(point)
    sendLocation(customerSocket.current, point)
  }, (message) => setCustomerError(message))

  useEffect(() => {
    if (!trackingCode || !sharingLocation) return
    const socket = new WebSocket(trackingSocketUrl(trackingCode, 'professional'))
    professionalSocket.current = socket

    socket.onopen = () => {
      setProfessionalStatus('Live GPS is on. Share this code with the customer.')
      if (latestProfessionalPosition.current) sendLocation(socket, latestProfessionalPosition.current)
    }
    socket.onmessage = (event) => {
      let message: TrackingMessage
      try {
        message = JSON.parse(String(event.data)) as TrackingMessage
      } catch {
        setProfessionalStatus('Received an unreadable tracking update.')
        return
      }
      if (message.type === 'connected') {
        setProfessionalStatus(message.peerConnected ? 'Customer connected. Live tracking is active.' : 'Live GPS is on. Share this code with the customer.')
      } else if (message.type === 'peer-connected') {
        setProfessionalStatus('Customer connected. Live tracking is active.')
      } else if (message.type === 'peer-disconnected') {
        setProfessionalStatus('Customer disconnected from live tracking.')
      } else if (message.type === 'error') {
        setProfessionalStatus(message.message ?? 'The tracking service rejected an update.')
      } else if (message.role === 'customer') {
        const point = asLocationPoint(message)
        if (point) setCustomerPosition(point)
      }
    }
    socket.onerror = () => setProfessionalStatus('Could not connect to live tracking. Check the relay address.')
    socket.onclose = () => {
      if (professionalSocket.current === socket) professionalSocket.current = null
      if (sharingLocation) setProfessionalStatus('Live tracking disconnected.')
    }

    return () => {
      if (professionalSocket.current === socket) professionalSocket.current = null
      if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) socket.close()
    }
  }, [sharingLocation, trackingCode])

  useEffect(() => {
    if (!activeCode) return
    const socket = new WebSocket(trackingSocketUrl(activeCode, 'customer'))
    customerSocket.current = socket

    socket.onopen = () => {
      setCustomerStatus('Connected to live tracking.')
      if (latestCustomerPosition.current) sendLocation(socket, latestCustomerPosition.current)
    }
    socket.onmessage = (event) => {
      let message: TrackingMessage
      try {
        message = JSON.parse(String(event.data)) as TrackingMessage
      } catch {
        setCustomerError('Received an unreadable tracking update.')
        return
      }
      if (message.type === 'connected') {
        setCustomerStatus(message.peerConnected ? 'Professional connected. Live tracking is active.' : 'Connected. Waiting for the professional to join…')
      } else if (message.type === 'peer-connected') {
        setCustomerStatus('Professional connected. Live tracking is active.')
      } else if (message.type === 'peer-disconnected') {
        setCustomerStatus('Professional disconnected from live tracking.')
      } else if (message.type === 'error') {
        setCustomerError(message.message ?? 'The tracking service rejected an update.')
      } else if (message.role === 'professional') {
        const point = asLocationPoint(message)
        if (point) setProfessionalPosition(point)
      }
    }
    socket.onerror = () => setCustomerError('Could not connect. Check the relay address and tracking code.')
    socket.onclose = () => {
      if (customerSocket.current === socket) customerSocket.current = null
      setCustomerStatus('Live tracking disconnected.')
    }

    return () => {
      if (customerSocket.current === socket) customerSocket.current = null
      if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) socket.close()
    }
  }, [activeCode])

  const locateMe = async () => {
    setLocationMessage('Finding your location…')
    try {
      const permission = await Location.requestForegroundPermissionsAsync()
      if (permission.status !== 'granted') {
        throw new Error('Location permission was not granted. Choose a repair location manually.')
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
      const point = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy ?? 0,
        timestamp: position.timestamp,
      }
      setUserPosition(point)
      updatePreference('location', { label: 'Current location', latitude: point.latitude, longitude: point.longitude })
      setLocationPickerOpen(false)
      setLocationSearchMessage('')
      setLocationMessage('Showing professionals near your location')
      mapRef.current?.animateToRegion({
        ...point,
        latitudeDelta: 0.02,
        longitudeDelta: 0.02,
      }, 500)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not read your location.'
      setLocationMessage(message)
      if (locationPickerOpen) setLocationSearchMessage(message)
    }
  }

  const searchRepairLocation = async () => {
    const place = locationDraft.trim()
    if (!place) {
      setLocationSearchMessage('Enter a city, area, or address to search.')
      return
    }
    setLocationSearching(true)
    setLocationSearchMessage('Searching for that location…')
    try {
      const results = await Location.geocodeAsync(place)
      const result = results[0]
      if (!result || !Number.isFinite(result.latitude) || !Number.isFinite(result.longitude)) {
        setLocationSearchMessage('No matching location was found. Try a nearby area or city.')
        return
      }
      const [address] = await Location.reverseGeocodeAsync({ latitude: result.latitude, longitude: result.longitude })
      const label = address?.city ?? address?.district ?? address?.subregion ?? address?.region ?? place
      updatePreference('location', { label, latitude: result.latitude, longitude: result.longitude })
      setUserPosition(null)
      setSelectedId(null)
      setLocationMessage('')
      setLocationSearchMessage('')
      setLocationPickerOpen(false)
    } catch (error) {
      console.error('Could not search for the selected repair location.', error)
      setLocationSearchMessage(error instanceof Error ? error.message : 'Location search failed. Please try again.')
    } finally {
      setLocationSearching(false)
    }
  }

  useEffect(() => {
    mapRef.current?.animateToRegion({
      latitude: location.latitude,
      longitude: location.longitude,
      latitudeDelta: 0.035,
      longitudeDelta: 0.035,
    }, 500)
  }, [location.latitude, location.longitude])

  const issueJobStartCode = async () => {
    try {
      const range = 0x100000000
      const limit = range - range % 10000
      let value = limit
      while (value >= limit) {
        const bytes = await Crypto.getRandomBytesAsync(4)
        value = bytes[0] * 0x1000000 + bytes[1] * 0x10000 + bytes[2] * 0x100 + bytes[3]
      }
      setJobStartCode(String(value % 10000).padStart(4, '0'))
      setJobStartCodeExpiresAt(Date.now() + 15 * 60 * 1000)
      setJobStartCodeAttempts(0)
      setJobStartCodeInput('')
      setJobStartCodeMessage('')
      return true
    } catch (error) {
      console.error('Could not generate the demo job start code.', error)
      setJobStartCodeMessage(error instanceof Error ? error.message : 'Could not generate a secure job code.')
      return false
    }
  }

  const acceptJob = async () => {
    if (!await issueJobStartCode()) return
    setJobAccepted(true)
    setProfessionalStatus('Request accepted. Ask the customer for their one-time start code.')
  }

  const verifyJobStartCode = () => {
    if (!/^\d{4}$/.test(jobStartCodeInput)) {
      setJobStartCodeMessage('Enter the customer’s 4-digit job code.')
      return
    }
    if (jobStartCodeAttempts >= 5) {
      setJobStartCodeMessage('Too many incorrect attempts. Ask the customer to issue a new code.')
      return
    }
    if (Date.now() >= jobStartCodeExpiresAt) {
      setJobStartCodeMessage('This code has expired. Ask the customer to issue a new one.')
      return
    }
    if (jobStartCodeInput !== jobStartCode) {
      const attempts = jobStartCodeAttempts + 1
      setJobStartCodeAttempts(attempts)
      setJobStartCodeMessage(attempts >= 5
        ? 'Too many incorrect attempts. Ask the customer to issue a new code.'
        : `That code did not match. ${5 - attempts} attempts remaining.`)
      return
    }
    setJobStarted(true)
    setJobStartCode('')
    setJobStartCodeExpiresAt(0)
    setJobStartCodeInput('')
    setJobStartCodeMessage('Code verified. Work can begin.')
    setProfessionalStatus('Start code verified. You can now begin work and share live location.')
  }

  const startSharing = async () => {
    setProfessionalStatus('Checking location permission…')
    setGpsStatus('')
    try {
      const permission = await Location.requestForegroundPermissionsAsync()
      if (permission.status !== 'granted') {
        throw new Error('Allow location access to share your position for this accepted job.')
      }
      const response = await fetch(`${API_BASE_URL}/api/tracking-sessions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jobId: demoJobId, accepted: jobStarted }),
      })
      const result = await response.json() as { code?: string; error?: string }
      if (!response.ok || !result.code) {
        throw new Error(result.error ?? 'Could not create the tracking session.')
      }
      setUserPosition(null)
      setProfessionalPosition(null)
      setCustomerPosition(null)
      latestProfessionalPosition.current = null
      setTrackingCode(result.code)
      setSharingLocation(true)
      setProfessionalStatus('Connecting to the customer…')
      setGpsStatus('Waiting for the first GPS fix…')
    } catch (error) {
      setProfessionalStatus(error instanceof Error ? error.message : 'Could not start live sharing.')
    }
  }

  const stopSharing = async () => {
    const code = trackingCode
    setSharingLocation(false)
    setTrackingCode('')
    setProfessionalPosition(null)
    setCustomerPosition(null)
    setUserPosition(null)
    latestProfessionalPosition.current = null
    setGpsStatus('')
    setProfessionalStatus('Live location sharing stopped.')
    if (!code) return
    try {
      const response = await fetch(`${API_BASE_URL}/api/tracking-sessions/${encodeURIComponent(code)}`, { method: 'DELETE' })
      if (!response.ok) {
        const result = await response.json() as { error?: string }
        setProfessionalStatus(result.error ?? 'Stopped on this device, but the relay session could not be closed.')
      }
    } catch {
      setProfessionalStatus('Stopped on this device. The relay session will expire automatically.')
    }
  }

  const connectToJob = () => {
    const code = codeInput.trim()
    if (!/^[A-Za-z0-9_-]{20,}$/.test(code)) {
      setCustomerError('Enter the complete tracking code shared by the professional.')
      return
    }
    setCustomerError('')
    setCustomerStatus('Connecting to the professional…')
    setProfessionalPosition(null)
    setCustomerPositionForMap(null)
    latestCustomerPosition.current = null
    setActiveCode(code)
  }

  const stopCustomerTracking = () => {
    setActiveCode('')
    setShareCustomerLocation(false)
    setCustomerStatus('You disconnected from live tracking.')
    setProfessionalPosition(null)
    setCustomerPositionForMap(null)
    latestCustomerPosition.current = null
  }

  const shareCode = async () => {
    try {
      await Share.share({ message: `Kalahub live tracking code: ${trackingCode}` })
    } catch {
      setProfessionalStatus('Could not open the share sheet. Share the code privately by another method.')
    }
  }

  const shareReferralInvite = async () => {
    try {
      const result = await Share.share({
        title: 'Kalahub referral',
        message: `Join me on Kalahub with demo referral code ${referralCode}. After you complete your first repair, I’ll get 10% off my next repair. The reward expires 9 months after it is earned.`,
      })
      setReferralMessage(result.action === Share.dismissedAction
        ? 'Sharing cancelled.'
        : 'Invitation shared using your phone’s sharing options.')
    } catch (error) {
      console.error('Could not share the Kalahub referral invitation.', error)
      setReferralMessage('Could not share the invitation. Please try again.')
    }
  }

  const createRequest = () => {
    const today = getLocalToday()
    setServiceAddressDraft('')
    setRequestLocationMessage('')
    setMinimumPreferredDate(today)
    setPreferredDate(today)
    setPreferredDatePickerOpen(false)
    setPaymentMethod('cod')
    setRequestLocationOpen(true)
    setRequestMessage('')
  }

  const submitRequest = () => {
    const address = serviceAddressDraft.trim()
    if (!address) {
      setRequestLocationMessage('Enter the full repair address before continuing.')
      return
    }
    if (preferredDate < minimumPreferredDate) {
      setRequestLocationMessage('Choose today or a future date.')
      return
    }
    if (!addresses.includes(address)) updatePreference('addresses', [...addresses, address])
    setRequestLocationOpen(false)
    setRequestLocationMessage('')
    const method = paymentMethod === 'cod' ? 'cash on delivery' : 'online payment direct to the professional'
    const date = preferredDate.toLocaleDateString(undefined, { dateStyle: 'medium' })
    setRequestMessage(`Request prepared for ${selectedProfessional?.name ?? 'this professional'} at ${address} for ${date} with ${method}. Sign in to send it.`)
  }

  const switchRole = () => {
    if (sharingLocation) void stopSharing()
    if (activeCode) stopCustomerTracking()
    setRole(role === 'customer' ? 'professional' : 'customer')
    setTab('explore')
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
      {tab === 'explore' && (
        <View style={styles.exploreScreen}>
          <View style={styles.header}>
            <View style={styles.brand}>
              <View style={styles.brandMark}><KalahubMark size={40} /></View>
              <View><Text style={styles.brandName}>kalahub</Text><Text style={styles.brandTagline}>Good work, close by.</Text></View>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Profile" style={styles.headerAvatar} onPress={() => setTab('profile')}>
              {profilePhotoUri
                ? <Image source={{ uri: profilePhotoUri }} style={styles.headerAvatarImage} />
                : <Text style={styles.headerAvatarText}>{profile.name.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase() || 'KH'}</Text>}
            </Pressable>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={`Choose repair location, currently ${location.label}`} style={styles.locationButton} onPress={() => { setLocationDraft(''); setLocationSearchMessage(''); setLocationPickerOpen(true) }}>
            <MapPin size={17} color={colors.green} />
            <View style={styles.locationButtonCopy}><Text style={styles.locationButtonLabel}>REPAIR LOCATION</Text><Text numberOfLines={1} style={styles.locationButtonValue}>{location.label}</Text></View>
            <ChevronRight size={17} color={colors.muted} />
          </Pressable>
          <View style={styles.searchBox}>
            <Search size={19} color={colors.muted} />
            <TextInput value={query} onChangeText={setQuery} placeholder="What do you need help with?" placeholderTextColor={colors.muted} style={styles.searchInput} returnKeyType="search" />
            {query.length > 0 && <Pressable onPress={() => setQuery('')}><X size={18} color={colors.muted} /></Pressable>}
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryRow}>
            {categories.map((name) => {
              const active = name === category
              return <Pressable key={name} onPress={() => setCategory(name)} style={[styles.categoryChip, active && styles.categoryChipActive]}>
                {name === 'All skills' ? <Compass size={15} color={active ? colors.white : colors.green} /> : name === 'Craft' ? <Hammer size={15} color={active ? colors.white : colors.green} /> : name === 'Repairs' ? <Wrench size={15} color={active ? colors.white : colors.green} /> : name === 'Technical' ? <Zap size={15} color={active ? colors.white : colors.green} /> : <Camera size={15} color={active ? colors.white : colors.green} />}
                <Text style={[styles.categoryText, active && styles.categoryTextActive]}>{name}</Text>
              </Pressable>
            })}
          </ScrollView>
          {locationMessage ? <Text style={styles.locationMessage}>{locationMessage}</Text> : null}
          <View style={styles.mapWrap}>
            <MapView
              ref={mapRef}
              provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
              style={StyleSheet.absoluteFill}
              initialRegion={{ ...defaultRegion, latitude: location.latitude, longitude: location.longitude }}
              showsUserLocation={false}
              showsMyLocationButton={false}
              toolbarEnabled={false}
            >
              {filteredProfessionals.map((person) => (
                <Marker
                  key={person.id}
                  coordinate={{ latitude: person.latitude, longitude: person.longitude }}
                  onPress={() => setSelectedId(person.id)}
                  tracksViewChanges
                >
                  <View style={[styles.mapMarker, selectedId === person.id && styles.mapMarkerActive]}><Wrench size={17} color={colors.white} /></View>
                  <Callout onPress={() => { setSelectedId(person.id); setRequestMessage('') }}>
                    <View style={styles.callout}><Text style={styles.calloutName}>{person.name}</Text><Text style={styles.calloutSkill}>{person.skill} · ★ {person.rating}</Text></View>
                  </Callout>
                </Marker>
              ))}
              {publicWorkerLocations.map((worker) => (
                <Marker
                  key={`public-${worker.id}`}
                  coordinate={{ latitude: worker.latitude, longitude: worker.longitude }}
                  title={worker.display_name || 'Verified professional'}
                  description={`${worker.skill || 'Skilled worker'}${worker.location_label ? ` · ${worker.location_label}` : ''}`}
                  tracksViewChanges
                >
                  <View style={styles.publicWorkerMarker}><Wrench size={17} color="#171717" /></View>
                </Marker>
              ))}
              {userPosition && <Circle center={userPosition} radius={userPosition.accuracy} strokeColor="rgba(67,137,232,0.5)" fillColor="rgba(67,137,232,0.12)" />}
              {userPosition && <Marker coordinate={userPosition} title="Your location" pinColor="#4389e8" />}
            </MapView>
            <Pressable accessibilityRole="button" accessibilityLabel="Find my location" style={styles.locateButton} onPress={() => { void locateMe() }}>
              <LocateFixed size={21} color={colors.green} />
            </Pressable>
            <View style={styles.mapCount}><View style={styles.liveDot} /><Text style={styles.mapCountText}>{filteredProfessionals.length + publicWorkerLocations.length} professionals nearby</Text></View>
            <Pressable accessibilityRole="button" onPress={() => setTab('skills')} style={styles.featurePromo}><Sparkles size={14} color="#ffe2a8" /><Text style={styles.featurePromoText}>Kalahub extras</Text></Pressable>
            {selectedProfessional && <View style={styles.professionalCard}>
              <View style={styles.professionalAvatar}><Text style={styles.professionalInitials}>{selectedProfessional.initials}</Text></View>
              <View style={styles.professionalDetails}>
                <Text numberOfLines={1} style={styles.professionalName}>{selectedProfessional.name}</Text>
                <Text numberOfLines={1} style={styles.professionalSkill}>{selectedProfessional.skill}</Text>
                <View style={styles.ratingRow}><Star size={13} color={colors.yellowDark} fill={colors.yellow} /><Text style={styles.ratingText}>{selectedProfessional.rating} · {location.label}</Text></View>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Request this professional" style={styles.requestButton} onPress={createRequest}><ArrowUpRight size={18} color={colors.green} /></Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={savedIds.includes(selectedProfessional.id) ? 'Remove saved professional' : 'Save professional'} style={styles.favoriteButton} onPress={() => toggleSavedProfessional(selectedProfessional.id)}>
                <Heart size={18} color={colors.green} fill={savedIds.includes(selectedProfessional.id) ? colors.yellow : 'transparent'} />
              </Pressable>
            </View>}
            {!filteredProfessionals.length && <View style={styles.noProfessionals}><Text style={styles.noProfessionalsText}>No demo professionals listed near {location.label}. Sample listings currently cover Tiruppur and nearby areas.</Text></View>}
          </View>
          {requestMessage ? <Text style={styles.requestMessage}>{requestMessage}</Text> : null}
        </View>
      )}

      {tab === 'skills' && <SkillsDirectoryMobile
        location={location.label}
        styles={styles}
        onSelectSkill={(skill) => { setQuery(skill); setCategory('All skills'); setTab('explore') }}
      />}

      {tab === 'jobs' && (
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.pageContent} keyboardShouldPersistTaps="handled">
            <View style={styles.pageHeading}>
              <Text style={styles.eyebrow}>{role === 'customer' ? 'YOUR BOOKINGS' : 'PROFESSIONAL WORKSPACE'}</Text>
              <Text style={styles.pageTitle}>{role === 'customer' ? 'Jobs & tracking' : 'Work requests'}</Text>
              <Text style={styles.pageSubtitle}>{role === 'customer' ? 'Follow an accepted job or share your location.' : 'Manage requests and share GPS after accepting work.'}</Text>
            </View>
            {role === 'customer' ? (
              <>
                <View style={styles.jobCard}>
                  <View style={styles.rowBetween}><View style={[styles.jobStatus, (jobStarted || completionPhotoSubmitted) && styles.jobStatusAccepted]}><Check size={14} color={colors.green} /><Text style={styles.jobStatusText}>{reviewSubmitted ? 'COMPLETED' : completionPhotoSubmitted ? 'READY TO REVIEW' : jobStarted ? 'IN PROGRESS' : jobAccepted ? 'AWAITING START CODE' : 'ACCEPTED JOB'}</Text></View><Text style={styles.jobDate}>Today · Demo</Text></View>
                  <Text style={styles.jobTitle}>Restore an antique wooden door</Text>
                  <Text style={styles.jobDescription}>Your professional can share live GPS once the work is accepted.</Text>
                </View>
                {jobAccepted && <View style={styles.panel}>
                  <Text style={styles.panelTitle}>{jobStarted ? 'Job start code verified' : 'One-time job start code'}</Text>
                  {jobStarted ? <Text style={styles.panelDescription}>The professional verified your code and can now begin work.</Text> : <>
                    <Text style={styles.panelDescription}>Share this 4-digit code with the professional when they arrive. It is valid only for this repair and expires after 15 minutes.</Text>
                    {jobStartCode && expiredJobStartCodeAt !== jobStartCodeExpiresAt
                      ? <Text selectable style={styles.jobStartCode}>{jobStartCode}</Text>
                      : <Text style={styles.errorText}>{jobStartCodeMessage || 'This code has expired. Generate a new one.'}</Text>}
                    <Pressable accessibilityRole="button" onPress={() => { void issueJobStartCode() }} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Generate a fresh code</Text></Pressable>
                  </>}
                  <Text style={styles.dialogFootnote}>Demo only: code verification is local to this app session and is not server-verified.</Text>
                </View>}
                {!activeCode ? (
                  <View style={styles.panel}>
                    <View style={styles.panelIcon}><Navigation size={21} color={colors.green} /></View>
                    <Text style={styles.panelTitle}>Live job tracking</Text>
                    <Text style={styles.panelDescription}>Enter the private code shared by your professional.</Text>
                    <TextInput value={codeInput} onChangeText={(text) => { setCodeInput(text); setCustomerError('') }} placeholder="Paste tracking code" placeholderTextColor={colors.muted} autoCapitalize="none" autoCorrect={false} style={styles.codeInput} />
                    <View style={styles.switchRow}>
                      <View style={styles.switchCopy}><Text style={styles.switchTitle}>Share my location too</Text><Text style={styles.switchDescription}>Only while this job is connected.</Text></View>
                      <Switch value={shareCustomerLocation} onValueChange={setShareCustomerLocation} trackColor={{ false: '#d9dedb', true: colors.green }} thumbColor={colors.white} />
                    </View>
                    {customerError ? <Text style={styles.errorText}>{customerError}</Text> : null}
                    <PrimaryButton label="Connect to accepted job" onPress={connectToJob} styles={styles} colors={colors} />
                  </View>
                ) : (
                  <View style={styles.panel}>
                    <View style={styles.rowBetween}>
                      <View style={styles.trackingTitleRow}><View style={styles.liveDot} /><Text style={styles.panelTitle}>Professional location</Text></View>
                      <Pressable onPress={stopCustomerTracking} style={styles.textButton}><Text style={styles.textButtonLabel}>Stop</Text></Pressable>
                    </View>
                    <Text style={styles.panelDescription}>{customerStatus || 'Connecting…'}</Text>
                    {customerError ? <Text style={styles.errorText}>{customerError}</Text> : null}
                    <View style={styles.trackingMap}>
                      <LiveMap peer={professionalPosition} self={customerPositionForMap} colors={colors} />
                      {!professionalPosition && <View pointerEvents="none" style={styles.waitingOverlay}><ActivityIndicator color={colors.green} /><Text style={styles.waitingText}>Waiting for professional GPS…</Text></View>}
                    </View>
                    <View style={styles.privacyNote}><ShieldCheck size={16} color={colors.green} /><Text style={styles.privacyText}>{shareCustomerLocation ? 'Your live location is shared for this connected job.' : 'Only the professional location is shared with you.'}</Text></View>
                  </View>
                )}
                {completionPhotoSubmitted && completionPhotoUri && <View style={styles.panel}>
                  <Text style={styles.panelTitle}>Review the completed repair</Text>
                  <Text style={styles.panelDescription}>Check the professional’s completion photo, confirm the work, and leave a rating.</Text>
                  <Image source={{ uri: completionPhotoUri }} style={styles.completionPhoto} resizeMode="cover" />
                  {reviewSubmitted ? (
                    <>
                      <View style={styles.ratingStars}>
                        {Array.from({ length: 5 }, (_, index) => <Star key={index} size={20} color={colors.yellowDark} fill={index < customerRating ? colors.yellow : 'transparent'} />)}
                      </View>
                      <Text style={styles.statusText}>Repair confirmed. Your {customerRating}-star demo rating is saved on this device only.</Text>
                      {reviewComment ? <Text style={styles.panelDescription}>{reviewComment}</Text> : null}
                    </>
                  ) : (
                    <>
                      <Text style={styles.formLabel}>Rate the professional</Text>
                      <View style={styles.ratingStars}>
                        {Array.from({ length: 5 }, (_, index) => {
                          const rating = index + 1
                          return <Pressable key={rating} accessibilityRole="button" accessibilityLabel={`${rating} star${rating === 1 ? '' : 's'}`} accessibilityState={{ selected: customerRating === rating }} onPress={() => { setCustomerRating(rating); setReviewMessage('') }} hitSlop={8}>
                            <Star size={30} color={colors.yellowDark} fill={rating <= customerRating ? colors.yellow : 'transparent'} />
                          </Pressable>
                        })}
                      </View>
                      <TextInput value={reviewComment} onChangeText={setReviewComment} style={[styles.settingsInput, styles.multilineInput]} placeholder="Add an optional comment" placeholderTextColor={colors.muted} multiline maxLength={500} />
                      {reviewMessage ? <Text style={styles.errorText}>{reviewMessage}</Text> : null}
                      <Pressable accessibilityRole="button" accessibilityState={{ disabled: customerRating === 0 }} disabled={customerRating === 0} onPress={submitRepairReview} style={[styles.primaryButton, customerRating === 0 && styles.disabledButton]}>
                        <Text style={styles.primaryButtonText}>Confirm repair & submit rating</Text>
                      </Pressable>
                      <Text style={styles.dialogFootnote}>Demo only: the photo and rating are not uploaded or shared between devices.</Text>
                    </>
                  )}
                </View>}
              </>
            ) : (
              <>
                <View style={styles.jobCard}>
                  <View style={styles.rowBetween}><View style={[styles.jobStatus, jobAccepted && styles.jobStatusAccepted]}>{jobAccepted ? <Check size={14} color={colors.green} /> : <BriefcaseBusiness size={14} color={colors.yellowDark} />}<Text style={styles.jobStatusText}>{jobStarted ? 'IN PROGRESS' : jobAccepted ? 'AWAITING START CODE' : 'NEW REQUEST'}</Text></View><Text style={styles.jobDate}>Just now · Demo</Text></View>
                  <Text style={styles.jobTitle}>Priya S. · Avinashi Road</Text>
                  <Text style={styles.jobDescription}>Restore an antique wooden door damaged by moisture. Preserve the original carving.</Text>
                  <View style={styles.jobMeta}><Text style={styles.metaText}>Preferred: 18 Dec, 10:30 AM</Text><Text style={styles.metaText}>Budget: ₹2,000–₹4,000</Text></View>
                  {!jobAccepted && <><PrimaryButton label="Accept work request" onPress={acceptJob} styles={styles} colors={colors} />{jobStartCodeMessage ? <Text style={styles.errorText}>{jobStartCodeMessage}</Text> : null}</>}
                </View>
                {jobAccepted && !jobStarted && <View style={styles.panel}>
                  <Text style={styles.panelTitle}>Verify customer’s one-time code</Text>
                  <Text style={styles.panelDescription}>Ask the customer for the 4-digit code shown in their Jobs page. It expires after 15 minutes.</Text>
                  <TextInput value={jobStartCodeInput} onChangeText={(text) => { setJobStartCodeInput(text.replace(/\D/g, '').slice(0, 4)); setJobStartCodeMessage('') }} placeholder="0000" placeholderTextColor={colors.muted} keyboardType="number-pad" maxLength={4} autoComplete="one-time-code" style={styles.jobStartCodeInput} />
                  {jobStartCodeMessage ? <Text style={styles.errorText}>{jobStartCodeMessage}</Text> : null}
                  <Pressable accessibilityRole="button" accessibilityState={{ disabled: jobStartCodeInput.length !== 4 }} disabled={jobStartCodeInput.length !== 4} onPress={verifyJobStartCode} style={[styles.primaryButton, jobStartCodeInput.length !== 4 && styles.disabledButton]}><Text style={styles.primaryButtonText}>Verify code &amp; start work</Text></Pressable>
                  <Text style={styles.dialogFootnote}>Demo only: verification is local to this app session. Live jobs require the server-side verification service.</Text>
                </View>}
                <View style={styles.panel}>
                  <View style={styles.panelIcon}><LocateFixed size={21} color={colors.green} /></View>
                  <Text style={styles.panelTitle}>Share live location</Text>
                  <Text style={styles.panelDescription}>GPS sharing is available after the customer’s one-time start code is verified. Stop sharing at any time.</Text>
                  {trackingCode ? (
                    <>
                      <Text style={styles.codeLabel}>PRIVATE CUSTOMER CODE</Text>
                      <Text selectable style={styles.trackingCode}>{trackingCode}</Text>
                      <Pressable onPress={() => { void shareCode() }} style={styles.shareCodeButton}><Navigation size={16} color={colors.green} /><Text style={styles.shareCodeText}>Share code privately</Text></Pressable>
                      <Text style={styles.statusText}>{professionalStatus}</Text>
                      {gpsStatus ? <Text style={styles.statusText}>{gpsStatus}</Text> : null}
                      <View style={styles.trackingMap}><LiveMap peer={customerPosition} self={userPosition} colors={colors} /></View>
                      <Pressable onPress={() => { void stopSharing() }} style={styles.stopButton}><Text style={styles.stopButtonText}>Stop sharing location</Text></Pressable>
                    </>
                  ) : (
                    <>
                      {professionalStatus ? <Text style={styles.statusText}>{professionalStatus}</Text> : null}
                      {jobStarted && <PrimaryButton label="Start sharing my live location" onPress={() => { void startSharing() }} styles={styles} colors={colors} />}
                    </>
                  )}
                  <View style={styles.privacyNote}><ShieldCheck size={16} color={colors.green} /><Text style={styles.privacyText}>Anyone with this code can see this session’s live location. Share it only with the customer.</Text></View>
                </View>
                {jobStarted && <View style={styles.panel}>
                  <Text style={styles.panelTitle}>Work completion photo</Text>
                  <Text style={styles.panelDescription}>Take or choose a clear photo of the finished repair. The customer can review it before confirming the job.</Text>
                  {completionPhotoUri
                    ? <Image source={{ uri: completionPhotoUri }} style={styles.completionPhoto} resizeMode="cover" />
                    : <View style={styles.completionPhotoPlaceholder}><Camera size={24} color={colors.muted} /><Text style={styles.panelDescription}>Your completion photo preview will appear here.</Text></View>}
                  {!completionPhotoSubmitted ? <>
                    <View style={styles.photoActionRow}>
                      <Pressable accessibilityRole="button" onPress={() => { void selectPhoto('completion', 'camera') }} style={styles.photoActionButton}><Camera size={15} color={colors.green} /><Text style={styles.photoActionText}>Take photo</Text></Pressable>
                      <Pressable accessibilityRole="button" onPress={() => { void selectPhoto('completion', 'library') }} style={styles.photoActionButton}><Images size={15} color={colors.green} /><Text style={styles.photoActionText}>Choose photo</Text></Pressable>
                    </View>
                    {completionPhotoMessage ? <Text style={styles.errorText}>{completionPhotoMessage}</Text> : null}
                    {completionPhotoUri && <Pressable accessibilityRole="button" onPress={() => { setCompletionPhotoSubmitted(true); setCompletionPhotoMessage('') }} style={styles.primaryButton}><Text style={styles.primaryButtonText}>Submit photo for customer review</Text></Pressable>}
                  </> : <Text style={styles.statusText}>Photo submitted in this local demo. The customer can now review the photo and rate the repair.</Text>}
                  <Text style={styles.dialogFootnote}>Demo only: this photo stays in the current app session and is not uploaded.</Text>
                </View>}
              </>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      )}

      {tab === 'profile' && (
        <ScrollView contentContainerStyle={styles.pageContent}>
          <View style={styles.pageHeading}>
            <Text style={styles.eyebrow}>YOUR ACCOUNT</Text>
            <Text style={styles.pageTitle}>Profile</Text>
            <Text style={styles.pageSubtitle}>Manage your Kalahub workspace.</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Edit personal details" onPress={() => openProfileSection('personal')} style={styles.profileCard}>
            <View style={styles.profileAvatar}>
              {profilePhotoUri
                ? <Image source={{ uri: profilePhotoUri }} style={styles.profileAvatarImage} />
                : <Text style={styles.profileAvatarText}>{profile.name.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase() || 'KH'}</Text>}
            </View>
            <View style={styles.profileCopy}><Text style={styles.profileName}>{profile.name}</Text><Text style={styles.profileRole}>{role === 'customer' ? `Customer · ${location.label}` : `Professional · ${location.label}`}</Text></View>
            <ChevronRight size={19} color={colors.muted} />
          </Pressable>
          <Text style={styles.sectionLabel}>WORKSPACES</Text>
          <Pressable onPress={switchRole} style={styles.workspaceCard}>
            <View style={styles.workspaceIcon}>{role === 'customer' ? <BriefcaseBusiness size={20} color={colors.green} /> : <UserRound size={20} color={colors.green} />}</View>
            <View style={styles.workspaceCopy}><Text style={styles.workspaceTitle}>Switch to {role === 'customer' ? 'professional' : 'customer'} view</Text><Text style={styles.workspaceSubtitle}>Demo workspace switch</Text></View>
            <ChevronRight size={18} color={colors.muted} />
          </Pressable>
          <Text style={styles.sectionLabel}>SETTINGS</Text>
          <Pressable accessibilityRole="button" onPress={() => openProfileSection('saved')} style={styles.workspaceCard}><View style={styles.workspaceIcon}><Heart size={20} color={colors.green} /></View><View style={styles.workspaceCopy}><Text style={styles.workspaceTitle}>Saved professionals</Text><Text style={styles.workspaceSubtitle}>{savedIds.length ? `${savedIds.length} professional${savedIds.length === 1 ? '' : 's'} saved on this device.` : 'Your shortlist is ready to explore.'}</Text></View><ChevronRight size={18} color={colors.muted} /></Pressable>
          <Pressable accessibilityRole="button" onPress={() => openProfileSection('addresses')} style={styles.workspaceCard}><View style={styles.workspaceIcon}><MapPin size={20} color={colors.green} /></View><View style={styles.workspaceCopy}><Text style={styles.workspaceTitle}>Saved addresses</Text><Text style={styles.workspaceSubtitle}>{addresses.length ? `${addresses.length} saved address${addresses.length === 1 ? '' : 'es'}.` : 'Add places you use often.'}</Text></View><ChevronRight size={18} color={colors.muted} /></Pressable>
          <Pressable accessibilityRole="button" onPress={() => { setReferralMessage(''); openProfileSection('referral') }} style={styles.workspaceCard}><View style={styles.workspaceIcon}><Users size={20} color={colors.green} /></View><View style={styles.workspaceCopy}><Text style={styles.workspaceTitle}>Refer a friend</Text><Text style={styles.workspaceSubtitle}>Earn 10% off your next repair for 9 months.</Text></View><ChevronRight size={18} color={colors.muted} /></Pressable>
          <Pressable accessibilityRole="button" onPress={() => openProfileSection('payments')} style={styles.workspaceCard}><View style={styles.workspaceIcon}><CreditCard size={20} color={colors.green} /></View><View style={styles.workspaceCopy}><Text style={styles.workspaceTitle}>Payments dashboard</Text><Text style={styles.workspaceSubtitle}>Cash on delivery or online payment.</Text></View><ChevronRight size={18} color={colors.muted} /></Pressable>
          <Pressable accessibilityRole="button" onPress={() => openProfileSection('help')} style={styles.workspaceCard}><View style={styles.workspaceIcon}><MessageCircle size={20} color={colors.green} /></View><View style={styles.workspaceCopy}><Text style={styles.workspaceTitle}>Help & support</Text><Text style={styles.workspaceSubtitle}>Browse help and share a support request.</Text></View><ChevronRight size={18} color={colors.muted} /></Pressable>
          <Pressable accessibilityRole="button" onPress={() => openProfileSection('privacy')} style={styles.workspaceCard}><View style={styles.workspaceIcon}><ShieldCheck size={20} color={colors.green} /></View><View style={styles.workspaceCopy}><Text style={styles.workspaceTitle}>Privacy & safety</Text><Text style={styles.workspaceSubtitle}>Review location sharing and local data.</Text></View><ChevronRight size={18} color={colors.muted} /></Pressable>
          <View style={styles.workspaceCard}>
            <View style={styles.workspaceIcon}>{theme === 'dark' ? <Moon size={20} color={colors.green} /> : <Sun size={20} color={colors.green} />}</View>
            <View style={styles.workspaceCopy}><Text style={styles.workspaceTitle}>Dark mode</Text><Text style={styles.workspaceSubtitle}>{theme === 'dark' ? 'On' : 'Off'} · saved securely on this device</Text></View>
            <Switch value={theme === 'dark'} onValueChange={(enabled) => updatePreference('theme', enabled ? 'dark' : 'light')} trackColor={{ false: '#d9dedb', true: colors.green }} thumbColor={colors.white} />
          </View>
          <Pressable accessibilityRole="button" onPress={onSignOut} style={styles.signOutButton}><Text style={styles.signOutButtonText}>Sign out of Kalahub</Text></Pressable>
          {preferencesMessage ? <Text style={styles.errorText}>{preferencesMessage}</Text> : null}
          <Text style={styles.appVersion}>Kalahub · Find your kind of skill.</Text>
        </ScrollView>
      )}

      <Modal visible={locationPickerOpen} transparent animationType="fade" onRequestClose={() => setLocationPickerOpen(false)}>
        <KeyboardAvoidingView style={styles.dialogBackdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.dialog}>
            <View style={styles.rowBetween}>
              <Text style={styles.dialogTitle}>Choose repair location</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close location picker" onPress={() => setLocationPickerOpen(false)}><X size={21} color={colors.muted} /></Pressable>
            </View>
            <Text style={styles.dialogDescription}>Search the area where you need service. Enter a full street address when requesting a repair.</Text>
            <TextInput value={locationDraft} onChangeText={setLocationDraft} style={styles.settingsInput} placeholder="City, area, or address" placeholderTextColor={colors.muted} autoCapitalize="words" returnKeyType="search" onSubmitEditing={() => { void searchRepairLocation() }} />
            <Pressable accessibilityRole="button" disabled={locationSearching} onPress={() => { void searchRepairLocation() }} style={[styles.primaryButton, locationSearching && styles.disabledButton]}>
              {locationSearching ? <ActivityIndicator color={colors.white} /> : <Text style={styles.primaryButtonText}>Search location</Text>}
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => { void locateMe() }} style={styles.secondaryButton}><LocateFixed size={17} color={colors.green} /><Text style={styles.secondaryButtonText}>Use my current location</Text></Pressable>
            {locationSearchMessage ? <Text style={styles.errorText}>{locationSearchMessage}</Text> : null}
            <Text style={styles.dialogFootnote}>Search uses your device’s location geocoder.</Text>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={requestLocationOpen} transparent animationType="fade" onRequestClose={() => setRequestLocationOpen(false)}>
        <KeyboardAvoidingView style={styles.dialogBackdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.dialogScroll} keyboardShouldPersistTaps="handled">
            <View style={styles.dialog}>
              <View style={styles.rowBetween}>
                <Text style={styles.dialogTitle}>Where is the repair?</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Close repair location" onPress={() => setRequestLocationOpen(false)}><X size={21} color={colors.muted} /></Pressable>
              </View>
              <Text style={styles.dialogDescription}>Selected service area: {location.label}. Choose a saved address or enter the full street address.</Text>
              <View style={styles.preferredDateGroup}>
                <Text style={styles.formLabel}>Preferred date</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Preferred date: ${preferredDate.toLocaleDateString()}`}
                  onPress={() => setPreferredDatePickerOpen(true)}
                  style={styles.preferredDateButton}
                >
                  <CalendarDays size={19} color={colors.green} />
                  <View style={styles.preferredDateCopy}>
                    <Text style={styles.preferredDateLabel}>Choose a day for this repair</Text>
                    <Text style={styles.preferredDateValue}>{preferredDate.toLocaleDateString(undefined, { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' })}</Text>
                  </View>
                  <ChevronRight size={18} color={colors.muted} />
                </Pressable>
              </View>
              {preferredDatePickerOpen && <DateTimePicker
                value={preferredDate}
                mode="date"
                minimumDate={minimumPreferredDate}
                display={Platform.OS === 'ios' ? 'compact' : 'default'}
                accentColor={colors.yellowDark}
                themeVariant={theme}
                onChange={(_event, selectedDate) => {
                  setPreferredDatePickerOpen(false)
                  if (selectedDate) {
                    setPreferredDate(selectedDate)
                    setRequestLocationMessage('')
                  }
                }}
              />}
              <TextInput value={serviceAddressDraft} onChangeText={(text) => { setServiceAddressDraft(text); setRequestLocationMessage('') }} style={styles.settingsInput} placeholder="House / street, area, city" placeholderTextColor={colors.muted} autoComplete="street-address" />
              {addresses.map((address) => <Pressable key={address} accessibilityRole="button" onPress={() => { setServiceAddressDraft(address); setRequestLocationMessage('') }} style={styles.savedAddressRow}><MapPin size={17} color={colors.green} /><Text style={styles.savedAddressText}>{address}</Text></Pressable>)}
              <Text style={styles.formLabel}>Payment method</Text>
              <Pressable accessibilityRole="radio" accessibilityState={{ checked: paymentMethod === 'cod' }} onPress={() => setPaymentMethod('cod')} style={[styles.paymentChoice, paymentMethod === 'cod' && styles.paymentChoiceActive]}>
                <View style={[styles.paymentChoiceIcon, paymentMethod === 'cod' && styles.paymentChoiceIconActive]}><Wallet size={19} color={paymentMethod === 'cod' ? colors.yellowDark : colors.green} /></View>
                <View style={styles.paymentChoiceCopy}><Text style={styles.workspaceTitle}>Cash on delivery</Text><Text style={styles.workspaceSubtitle}>Pay the professional after the repair.</Text></View>
                <View style={[styles.paymentChoiceIndicator, paymentMethod === 'cod' && styles.paymentChoiceIndicatorActive]}>{paymentMethod === 'cod' && <Check size={12} color={colors.white} />}</View>
              </Pressable>
              <Pressable accessibilityRole="radio" accessibilityState={{ checked: paymentMethod === 'razorpay' }} onPress={() => setPaymentMethod('razorpay')} style={[styles.paymentChoice, paymentMethod === 'razorpay' && styles.paymentChoiceActive]}>
                <View style={[styles.paymentChoiceIcon, paymentMethod === 'razorpay' && styles.paymentChoiceIconActive]}><CreditCard size={19} color={paymentMethod === 'razorpay' ? colors.yellowDark : colors.green} /></View>
                <View style={styles.paymentChoiceCopy}><Text style={styles.workspaceTitle}>Online payment</Text><Text style={styles.workspaceSubtitle}>Pay the professional directly using their hosted link.</Text></View>
                <View style={[styles.paymentChoiceIndicator, paymentMethod === 'razorpay' && styles.paymentChoiceIndicatorActive]}>{paymentMethod === 'razorpay' && <Check size={12} color={colors.white} />}</View>
              </Pressable>
              {requestLocationMessage ? <Text style={styles.errorText}>{requestLocationMessage}</Text> : null}
              <Pressable accessibilityRole="button" onPress={submitRequest} style={styles.primaryButton}><Text style={styles.primaryButtonText}>Prepare repair request</Text></Pressable>
              <Text style={styles.dialogFootnote}>This demo prepares the request locally; it does not send a booking.</Text>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={profileSection !== null} transparent animationType="fade" onRequestClose={() => setProfileSection(null)}>
        <View style={styles.dialogBackdrop}>
          <ScrollView contentContainerStyle={styles.dialogScroll} keyboardShouldPersistTaps="handled">
            <View style={styles.dialog}>
              <View style={styles.rowBetween}>
                <Text style={styles.dialogTitle}>{profileSection === 'personal' ? 'Personal details' : profileSection === 'addresses' ? 'Saved addresses' : profileSection === 'saved' ? 'Saved professionals' : profileSection === 'help' ? 'Help & support' : profileSection === 'referral' ? 'Refer a friend' : profileSection === 'payments' ? 'Payments dashboard' : 'Privacy & safety'}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setProfileSection(null)}><X size={21} color={colors.muted} /></Pressable>
              </View>
              {profileSection === 'personal' && <>
                <Text style={styles.dialogDescription}>Your details and profile photo stay on this device in the demo; they are not linked to an online account.</Text>
                <View style={styles.profilePhotoEditor}>
                  <View style={styles.profilePhotoPreview}>
                    {profilePhotoUri
                      ? <Image source={{ uri: profilePhotoUri }} style={styles.profilePhotoPreviewImage} />
                      : <UserRound size={25} color={colors.green} />}
                  </View>
                  <View style={styles.profilePhotoEditorCopy}>
                    <Text style={styles.workspaceTitle}>Profile photo</Text>
                    <Text style={styles.workspaceSubtitle}>Take a new photo or choose one from your library.</Text>
                    <View style={styles.photoActionRow}>
                      <Pressable accessibilityRole="button" onPress={() => { void selectPhoto('profile', 'camera') }} style={styles.photoActionButton}><Camera size={15} color={colors.green} /><Text style={styles.photoActionText}>Take photo</Text></Pressable>
                      <Pressable accessibilityRole="button" onPress={() => { void selectPhoto('profile', 'library') }} style={styles.photoActionButton}><Images size={15} color={colors.green} /><Text style={styles.photoActionText}>Choose</Text></Pressable>
                    </View>
                  </View>
                </View>
                {profilePhotoUri ? <Pressable accessibilityRole="button" onPress={() => updatePreference('profilePhotoUri', null)}><Text style={styles.textButtonLabel}>Remove profile photo</Text></Pressable> : null}
                {profilePhotoMessage ? <Text style={styles.errorText}>{profilePhotoMessage}</Text> : null}
                <Text style={styles.formLabel}>Full name</Text>
                <TextInput value={profileDraft.name} onChangeText={(name) => setProfileDraft((current) => ({ ...current, name }))} style={styles.settingsInput} autoComplete="name" />
                <Text style={styles.formLabel}>Email address</Text>
                <TextInput value={profileDraft.email} onChangeText={(email) => setProfileDraft((current) => ({ ...current, email }))} style={styles.settingsInput} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
                <Text style={styles.formLabel}>Phone number</Text>
                <TextInput value={profileDraft.phone} onChangeText={(phone) => setProfileDraft((current) => ({ ...current, phone }))} style={styles.settingsInput} keyboardType="phone-pad" autoComplete="tel" />
                <Pressable accessibilityRole="button" onPress={() => {
                  if (!profileDraft.name.trim()) {
                    setPreferencesMessage('Please enter your name before saving.')
                    return
                  }
                  updatePreference('profile', { ...profileDraft, name: profileDraft.name.trim() })
                  setProfileSection(null)
                }} style={styles.primaryButton}><Text style={styles.primaryButtonText}>Save details</Text></Pressable>
              </>}
              {profileSection === 'addresses' && <>
                <Text style={styles.dialogDescription}>Saved addresses stay on this device. Include a label and area or street.</Text>
                <TextInput value={addressDraft} onChangeText={(text) => { setAddressDraft(text); setAddressMessage('') }} style={styles.settingsInput} placeholder="Home · street or area, city" placeholderTextColor={colors.muted} />
                <Pressable accessibilityRole="button" onPress={saveAddress} style={styles.primaryButton}><Text style={styles.primaryButtonText}>Save address</Text></Pressable>
                {addressMessage ? <Text style={styles.statusText}>{addressMessage}</Text> : null}
                {addresses.map((address) => <View key={address} style={styles.savedAddressRow}><MapPin size={17} color={colors.green} /><Text style={styles.savedAddressText}>{address}</Text><Pressable accessibilityRole="button" accessibilityLabel={`Remove ${address}`} onPress={() => removeSavedAddress(address)}><Trash2 size={17} color={colors.red} /></Pressable></View>)}
                {!addresses.length && <Text style={styles.emptyState}>No saved addresses yet.</Text>}
              </>}
              {profileSection === 'saved' && <>
                <Text style={styles.dialogDescription}>Your shortlist is stored securely on this device.</Text>
                {professionals.filter((person) => savedIds.includes(person.id)).map((person) => <View key={person.id} style={styles.savedPersonRow}><View style={styles.workspaceIcon}><Heart size={17} color={colors.green} fill={colors.yellow} /></View><View style={styles.workspaceCopy}><Text style={styles.workspaceTitle}>{person.name}</Text><Text style={styles.workspaceSubtitle}>{person.skill} · ★ {person.rating}</Text></View><Pressable accessibilityRole="button" onPress={() => toggleSavedProfessional(person.id)}><Trash2 size={17} color={colors.red} /></Pressable></View>)}
                {!savedIds.length && <Text style={styles.emptyState}>Explore the map and tap the heart to save a professional.</Text>}
              </>}
              {profileSection === 'referral' && <>
                <Text style={styles.dialogDescription}>Share your referral code. When a friend completes their first repair, you earn a one-time 10% discount on your next repair. The reward expires 9 months after it is earned.</Text>
                <View style={styles.referralCodeCard}><Text style={styles.codeLabel}>DEMO REFERRAL CODE</Text><Text selectable style={styles.trackingCode}>{referralCode}</Text></View>
                <Pressable accessibilityRole="button" onPress={() => { void shareReferralInvite() }} style={styles.primaryButton}><Text style={styles.primaryButtonText}>Share referral invitation</Text></Pressable>
                {referralMessage ? <Text style={styles.dialogFootnote}>{referralMessage}</Text> : null}
                <Text style={styles.dialogFootnote}>Referral tracking and discount redemption are not connected in this demo. A live booking service is needed to verify a completed referral and apply the reward.</Text>
              </>}
              {profileSection === 'payments' && <>
                <Text style={styles.dialogDescription}>Customers pay the professional directly; Kalahub does not collect or hold payments.</Text>
                <View style={styles.paymentMethodCard}><Text style={styles.workspaceTitle}>Cash on delivery</Text><Text style={styles.workspaceSubtitle}>Pay the professional after the repair.</Text></View>
                <View style={styles.paymentMethodCard}><Text style={styles.workspaceTitle}>Online payment</Text><Text style={styles.workspaceSubtitle}>Use the professional’s hosted payment link. The professional records the payment reference.</Text></View>
                <View style={styles.paymentEmpty}><CreditCard size={22} color={colors.muted} /><Text style={styles.workspaceTitle}>No payment records yet</Text><Text style={styles.workspaceSubtitle}>History appears after authenticated bookings are connected.</Text></View>
                <Text style={styles.dialogFootnote}>Completion requires the worker’s photo and customer confirmation. Jobs auto-confirm after 48 hours unless disputed. Direct payments are not independently verified by Kalahub.</Text>
              </>}
              {profileSection === 'help' && <>
                <Text style={styles.dialogDescription}>Location access is requested by your device. Live location is shared only while an accepted job is connected and can be stopped any time.</Text>
                <View style={styles.supportEmailRow}><Text style={styles.dialogDescription}>Email: </Text><Pressable accessibilityRole="link" onPress={() => { void Linking.openURL(`mailto:${supportEmail}`).catch((error: unknown) => { console.error('Could not open the support email app.', error); setSupportMessage(`Email ${supportEmail} directly for support.`) }) }}><Text style={styles.supportEmail}>{supportEmail}</Text></Pressable></View>
                <Text style={styles.formLabel}>Describe your question</Text>
                <TextInput value={helpDraft} onChangeText={setHelpDraft} style={[styles.settingsInput, styles.multilineInput]} multiline placeholder="How can we help?" placeholderTextColor={colors.muted} />
                <Pressable accessibilityRole="button" onPress={() => { void openSupportEmail() }} style={styles.primaryButton}><Text style={styles.primaryButtonText}>Email support</Text></Pressable>
                {supportMessage ? <Text style={styles.dialogFootnote}>{supportMessage}</Text> : null}
                <Text style={styles.dialogFootnote}>Opens your email app; Kalahub does not send or store the message.</Text>
              </>}
              {profileSection === 'privacy' && <>
                <Text style={styles.dialogDescription}>Profile details and the profile-photo reference are stored locally in secure storage. Selected photos stay in the device cache; completion photos and demo ratings are not uploaded or synced. Location sharing is opt-in and limited to an active tracking session.</Text>
                <View style={styles.privacyNote}><ShieldCheck size={17} color={colors.green} /><Text style={styles.privacyText}>{sharingLocation || activeCode ? 'A live tracking session is currently active.' : 'No live tracking session is currently active.'}</Text></View>
                {PRIVACY_POLICY_URL ? <Pressable accessibilityRole="link" onPress={() => { void openPrivacyPolicy() }}><Text style={styles.supportEmail}>Read the Kalahub privacy notice</Text></Pressable> : <Text style={styles.dialogFootnote}>Set EXPO_PUBLIC_PRIVACY_POLICY_URL to your hosted privacy notice before store testing.</Text>}
                <Pressable accessibilityRole="button" onPress={() => {
                  if (sharingLocation) void stopSharing()
                  if (activeCode) stopCustomerTracking()
                  setProfileSection(null)
                  if (!sharingLocation && !activeCode) setTab('jobs')
                }} style={styles.primaryButton}><Text style={styles.primaryButtonText}>{sharingLocation || activeCode ? 'Stop live tracking' : 'Manage job location'}</Text></Pressable>
              </>}
              {preferencesMessage ? <Text style={styles.errorText}>{preferencesMessage}</Text> : null}
            </View>
          </ScrollView>
        </View>
      </Modal>

      <BottomNavigation tab={tab} onChange={setTab} styles={styles} colors={colors} />
    </SafeAreaView>
  )
}

function LiveMap({ peer, self, colors }: { peer: LocationPoint | null; self: LocationPoint | null; colors: Palette }) {
  const center = peer ?? self
  const region: Region = center
    ? { latitude: center.latitude, longitude: center.longitude, latitudeDelta: 0.015, longitudeDelta: 0.015 }
    : defaultRegion
  return (
    <MapView
      provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
      style={StyleSheet.absoluteFill}
      initialRegion={region}
      region={region}
      toolbarEnabled={false}
      showsUserLocation={false}
    >
      {peer && <Circle center={peer} radius={peer.accuracy} strokeColor="rgba(36,79,59,0.5)" fillColor="rgba(36,79,59,0.12)" />}
      {peer && <Marker coordinate={peer} title="Professional live location" pinColor={colors.green} />}
      {self && <Circle center={self} radius={self.accuracy} strokeColor="rgba(67,137,232,0.5)" fillColor="rgba(67,137,232,0.12)" />}
      {self && <Marker coordinate={self} title="Your live location" pinColor="#4389e8" />}
    </MapView>
  )
}

function PrimaryButton({ label, onPress, styles, colors }: { label: string; onPress: () => void; styles: AppStyles; colors: Palette }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={styles.primaryButton}><Text style={styles.primaryButtonText}>{label}</Text><ArrowUpRight size={17} color={colors.white} /></Pressable>
}

function BottomNavigation({ tab, onChange, styles, colors }: { tab: Tab; onChange: (tab: Tab) => void; styles: AppStyles; colors: Palette }) {
  const insets = useSafeAreaInsets()
  const bottomSafeArea = Math.max(insets.bottom, 10)
  const tabs: { id: Tab; label: string; icon: typeof Compass }[] = [
    { id: 'explore', label: 'Explore', icon: Compass },
    { id: 'skills', label: 'Skills', icon: BookOpen },
    { id: 'jobs', label: 'Jobs', icon: BriefcaseBusiness },
    { id: 'profile', label: 'Profile', icon: UserRound },
  ]
  return (
    <View style={[styles.bottomNav, { minHeight: 55 + bottomSafeArea, paddingBottom: bottomSafeArea }]}>
      {tabs.map(({ id, label, icon: Icon }) => {
        const active = tab === id
        return <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => onChange(id)} style={styles.navItem}>
          <Icon size={20} color={active ? colors.green : colors.muted} strokeWidth={active ? 2.4 : 1.8} />
          <Text style={[styles.navLabel, active && styles.navLabelActive]}>{label}</Text>
        </Pressable>
      })}
    </View>
  )
}

function getColors(theme: Theme) {
  const dark = theme === 'dark'
  return {
    green: dark ? '#9ccba9' : '#244f3b',
    greenDark: dark ? '#d9e9dc' : '#183b2c',
    yellow: '#f3c64e',
    yellowDark: dark ? '#f0ce67' : '#ac7b0b',
    ink: dark ? '#edf3ee' : '#1e2923',
    muted: dark ? '#aab6ad' : '#77827b',
    border: dark ? '#39463d' : '#e8ece8',
    surface: dark ? '#1c2720' : '#ffffff',
    background: dark ? '#111813' : '#f7f8f5',
    white: dark ? '#1c2720' : '#ffffff',
    red: dark ? '#ff9d91' : '#b63e32',
    redStrong: dark ? '#8e2c25' : '#b42318',
    greenSoft: dark ? '#2b3b31' : '#e4ece5',
    yellowSoft: dark ? '#41391f' : '#fff5db',
    redSoft: dark ? '#392725' : '#fff7f6',
    mapSurface: dark ? '#202c24' : '#e7ede8',
  }
}

type Palette = ReturnType<typeof getColors>
type AppStyles = ReturnType<typeof createStyles>

function createStyles(colors: Palette) {
  return StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  exploreScreen: { flex: 1, paddingHorizontal: 16 },
  header: { height: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  brandMark: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.yellowSoft },
  brandName: { color: colors.greenDark, fontSize: 20, fontWeight: '800', letterSpacing: -0.5 },
  brandTagline: { marginTop: 1, color: colors.muted, fontSize: 10, fontWeight: '500' },
  headerAvatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center' },
  headerAvatarImage: { width: 38, height: 38, borderRadius: 19 },
  headerAvatarText: { color: colors.green, fontWeight: '800', fontSize: 12 },
  locationButton: { minHeight: 46, marginBottom: 9, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', gap: 9 },
  locationButtonCopy: { flex: 1, gap: 2 },
  locationButtonLabel: { color: colors.muted, fontSize: 8, fontWeight: '800', letterSpacing: 0.8 },
  locationButtonValue: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  searchBox: { minHeight: 48, borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchInput: { flex: 1, color: colors.ink, fontSize: 14, paddingVertical: 11 },
  categoryRow: { gap: 8, paddingVertical: 12, paddingRight: 4 },
  categoryChip: { height: 34, borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6 },
  categoryChipActive: { backgroundColor: colors.green, borderColor: colors.green },
  categoryText: { color: colors.green, fontWeight: '600', fontSize: 12 },
  categoryTextActive: { color: colors.white },
  featurePromo: { position: 'absolute', top: 65, right: 14, zIndex: 2, minHeight: 34, borderRadius: 18, paddingHorizontal: 10, backgroundColor: colors.redStrong, flexDirection: 'row', alignItems: 'center', gap: 5, elevation: 4 },
  featurePromoText: { color: '#ffffff', fontSize: 9, fontWeight: '800' },
  locationMessage: { color: colors.green, fontSize: 12, paddingBottom: 7 },
  mapWrap: { flex: 1, minHeight: 280, borderRadius: 24, overflow: 'hidden', backgroundColor: colors.mapSurface, marginBottom: 9 },
  mapMarker: { width: 36, height: 36, borderRadius: 18, borderWidth: 3, borderColor: colors.white, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', elevation: 3 },
  publicWorkerMarker: { width: 36, height: 36, borderRadius: 18, borderWidth: 3, borderColor: '#171717', backgroundColor: '#ffd84d', alignItems: 'center', justifyContent: 'center', elevation: 3 },
  mapMarkerActive: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.yellowDark },
  callout: { minWidth: 150, paddingVertical: 4 },
  calloutName: { color: colors.ink, fontWeight: '700', fontSize: 13 },
  calloutSkill: { marginTop: 3, color: colors.muted, fontSize: 11 },
  locateButton: { position: 'absolute', top: 14, right: 14, width: 44, height: 44, borderRadius: 14, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', elevation: 4 },
  mapCount: { position: 'absolute', top: 14, left: 14, height: 36, borderRadius: 18, paddingHorizontal: 12, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', gap: 7, elevation: 3 },
  mapCountText: { color: colors.ink, fontSize: 11, fontWeight: '700' },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#34a66a' },
  professionalCard: { position: 'absolute', left: 12, right: 12, bottom: 12, minHeight: 78, borderRadius: 19, padding: 11, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', gap: 10, elevation: 5 },
  noProfessionals: { position: 'absolute', left: 12, right: 12, bottom: 12, padding: 14, borderRadius: 15, backgroundColor: colors.white, elevation: 4 },
  noProfessionalsText: { color: colors.muted, fontSize: 11, lineHeight: 16, textAlign: 'center' },
  professionalAvatar: { width: 48, height: 48, borderRadius: 15, backgroundColor: colors.yellowSoft, alignItems: 'center', justifyContent: 'center' },
  professionalInitials: { color: colors.green, fontWeight: '800', fontSize: 14 },
  professionalDetails: { flex: 1 },
  professionalName: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  professionalSkill: { marginTop: 3, color: colors.muted, fontSize: 11 },
  ratingRow: { marginTop: 4, flexDirection: 'row', alignItems: 'center', gap: 4 },
  ratingText: { color: colors.ink, fontSize: 10, fontWeight: '600' },
  requestButton: { width: 40, height: 40, borderRadius: 13, backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center' },
  favoriteButton: { width: 40, height: 40, borderRadius: 13, backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center' },
  requestMessage: { color: colors.green, fontSize: 11, paddingBottom: 6, textAlign: 'center' },
  bottomNav: { minHeight: 65, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.white, flexDirection: 'row', justifyContent: 'space-around', paddingTop: 9 },
  navItem: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', gap: 3 },
  navLabel: { color: colors.muted, fontSize: 10, fontWeight: '600' },
  navLabelActive: { color: colors.green, fontWeight: '800' },
  pageContent: { padding: 19, paddingBottom: 30, gap: 14 },
  pageHeading: { paddingTop: 7, paddingBottom: 4 },
  eyebrow: { color: colors.yellowDark, fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  pageTitle: { marginTop: 5, color: colors.ink, fontSize: 27, fontWeight: '800', letterSpacing: -0.6 },
  pageSubtitle: { marginTop: 5, color: colors.muted, fontSize: 13, lineHeight: 19 },
  skillsPageContent: { padding: 18, paddingBottom: 30, gap: 12 },
  skillsEyebrow: { color: colors.red, fontSize: 9, fontWeight: '900', letterSpacing: 1.1 },
  skillsSearch: { minHeight: 46, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 13, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', gap: 8 },
  skillsSearchInput: { flex: 1, color: colors.ink, fontSize: 13 },
  skillsCount: { color: colors.muted, fontSize: 9, fontWeight: '600' },
  specialAccent: { color: colors.red },
  specialFeatures: { paddingBottom: 4, borderWidth: 0, borderRadius: 14, backgroundColor: colors.redSoft, overflow: 'hidden', gap: 8 },
  specialFeaturesHeading: { minHeight: 40, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: colors.redStrong },
  specialFeaturesTitle: { color: '#ffffff', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  specialFeaturesSubtitle: { marginHorizontal: 12, marginTop: 2, color: colors.ink, fontSize: 14, fontWeight: '800' },
  specialFeatureCard: { marginHorizontal: 9, marginBottom: 2, padding: 10, borderWidth: 0, borderRadius: 10, backgroundColor: colors.white, gap: 6, elevation: 1 },
  specialFeatureRibbon: { alignSelf: 'flex-start', paddingHorizontal: 7, paddingVertical: 4, borderRadius: 4, backgroundColor: colors.redStrong },
  specialFeatureLabel: { color: '#ffffff', fontSize: 8, fontWeight: '900', letterSpacing: 0.6 },
  specialFeatureText: { color: colors.muted, fontSize: 10, lineHeight: 15 },
  specialFeatureNote: { color: colors.red, fontSize: 9, fontWeight: '700' },
  skillsFilterRow: { gap: 6, paddingVertical: 2, paddingRight: 8 },
  skillsFilter: { minHeight: 31, paddingHorizontal: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 17, backgroundColor: colors.white, justifyContent: 'center' },
  skillsFilterActive: { borderColor: colors.redStrong, backgroundColor: colors.redStrong },
  skillsFilterText: { color: colors.muted, fontSize: 9, fontWeight: '700' },
  skillsFilterTextActive: { color: '#ffffff' },
  skillGroup: { padding: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 13, backgroundColor: colors.white, gap: 9 },
  skillGroupTitle: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  skillTileGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  skillTile: { minHeight: 38, flexBasis: '48%', flexGrow: 1, paddingHorizontal: 9, borderWidth: 1, borderColor: colors.border, borderRadius: 9, backgroundColor: colors.background, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 5 },
  skillTileText: { flex: 1, color: colors.ink, fontSize: 9, fontWeight: '600' },
  skillsEmpty: { paddingVertical: 20, color: colors.muted, textAlign: 'center', fontSize: 12 },
  skillsDisclaimer: { color: colors.muted, fontSize: 9, lineHeight: 14 },
  jobCard: { padding: 16, borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, gap: 9 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  jobStatus: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 5, paddingHorizontal: 8, borderRadius: 10, backgroundColor: colors.yellowSoft },
  jobStatusAccepted: { backgroundColor: colors.greenSoft },
  jobStatusText: { color: colors.green, fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },
  jobDate: { color: colors.muted, fontSize: 10 },
  jobTitle: { color: colors.ink, fontSize: 16, fontWeight: '800', lineHeight: 22 },
  jobDescription: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  jobMeta: { paddingTop: 6, gap: 5 },
  metaText: { color: colors.ink, fontSize: 11, fontWeight: '600' },
  panel: { padding: 17, borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, gap: 10 },
  panelIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.greenSoft },
  panelTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  panelDescription: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  jobStartCode: { alignSelf: 'center', paddingVertical: 9, paddingHorizontal: 18, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.yellowDark, backgroundColor: colors.yellowSoft, color: colors.greenDark, fontSize: 30, fontWeight: '900', letterSpacing: 9, fontVariant: ['tabular-nums'] },
  jobStartCodeInput: { minHeight: 52, width: 180, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, color: colors.ink, fontSize: 23, fontWeight: '800', letterSpacing: 8, fontVariant: ['tabular-nums'] },
  codeInput: { minHeight: 48, paddingHorizontal: 13, borderRadius: 12, borderWidth: 1, borderColor: colors.border, color: colors.ink, fontSize: 13 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 4 },
  switchCopy: { flex: 1, gap: 3 },
  switchTitle: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  switchDescription: { color: colors.muted, fontSize: 10 },
  primaryButton: { minHeight: 48, borderRadius: 14, paddingHorizontal: 15, backgroundColor: colors.green, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryButtonText: { color: colors.white, fontWeight: '800', fontSize: 13 },
  secondaryButton: { minHeight: 44, borderRadius: 13, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  secondaryButtonText: { color: colors.green, fontSize: 12, fontWeight: '700' },
  disabledButton: { opacity: 0.65 },
  errorText: { color: colors.red, fontSize: 11, lineHeight: 16 },
  trackingTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  textButton: { paddingVertical: 6, paddingHorizontal: 9 },
  textButtonLabel: { color: colors.red, fontSize: 12, fontWeight: '700' },
  trackingMap: { height: 265, overflow: 'hidden', borderRadius: 17, backgroundColor: colors.mapSurface, marginTop: 4 },
  waitingOverlay: { position: 'absolute', left: 0, right: 0, bottom: 12, alignSelf: 'center', padding: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  waitingText: { color: colors.green, fontSize: 11, fontWeight: '700' },
  privacyNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 11, borderRadius: 12, backgroundColor: colors.greenSoft },
  privacyText: { flex: 1, color: colors.green, fontSize: 10, lineHeight: 15 },
  codeLabel: { color: colors.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1 },
  trackingCode: { padding: 12, borderRadius: 11, backgroundColor: colors.background, color: colors.greenDark, fontSize: 14, fontWeight: '800', letterSpacing: 0.7 },
  referralCodeCard: { padding: 12, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.yellowDark, backgroundColor: colors.yellowSoft, gap: 7 },
  shareCodeButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  shareCodeText: { color: colors.green, fontSize: 12, fontWeight: '700' },
  statusText: { color: colors.green, fontSize: 11, lineHeight: 16 },
  stopButton: { minHeight: 44, borderRadius: 13, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.redSoft, alignItems: 'center', justifyContent: 'center' },
  stopButtonText: { color: colors.red, fontSize: 12, fontWeight: '800' },
  profileCard: { minHeight: 78, borderRadius: 18, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, padding: 13, flexDirection: 'row', alignItems: 'center', gap: 12 },
  profileAvatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center' },
  profileAvatarImage: { width: 48, height: 48, borderRadius: 24 },
  profileAvatarText: { color: colors.green, fontSize: 14, fontWeight: '800' },
  profilePhotoEditor: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  profilePhotoPreview: { width: 64, height: 64, borderRadius: 32, overflow: 'hidden', backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center' },
  profilePhotoPreviewImage: { width: 64, height: 64, borderRadius: 32 },
  profilePhotoEditorCopy: { flex: 1, gap: 6 },
  photoActionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photoActionButton: { minHeight: 38, paddingHorizontal: 10, borderRadius: 11, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  photoActionText: { color: colors.green, fontSize: 10, fontWeight: '700' },
  completionPhoto: { width: '100%', height: 210, borderRadius: 14, backgroundColor: colors.background },
  completionPhotoPlaceholder: { minHeight: 150, borderRadius: 14, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 16 },
  ratingStars: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10, paddingVertical: 5 },
  profileCopy: { flex: 1, gap: 3 },
  profileName: { color: colors.ink, fontWeight: '800', fontSize: 14 },
  profileRole: { color: colors.muted, fontSize: 11 },
  sectionLabel: { marginTop: 5, color: colors.muted, fontSize: 10, letterSpacing: 1, fontWeight: '800' },
  workspaceCard: { minHeight: 66, borderRadius: 15, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 11 },
  signOutButton: { minHeight: 42, marginTop: 12, borderWidth: 1, borderColor: '#ead7d1', borderRadius: 12, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  signOutButtonText: { color: '#9b4e40', fontSize: 11, fontWeight: '800' },
  paymentChoice: { minHeight: 72, padding: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 14, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', gap: 10 },
  paymentChoiceActive: { borderColor: colors.yellowDark, backgroundColor: colors.yellowSoft },
  paymentChoiceIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center' },
  paymentChoiceIconActive: { backgroundColor: colors.white },
  paymentChoiceCopy: { flex: 1, gap: 3 },
  paymentChoiceIndicator: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  paymentChoiceIndicatorActive: { borderColor: colors.green, backgroundColor: colors.green },
  paymentMethodCard: { padding: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 12, gap: 4 },
  paymentEmpty: { alignItems: 'center', padding: 16, borderRadius: 12, backgroundColor: colors.background, gap: 6 },
  workspaceIcon: { width: 39, height: 39, borderRadius: 13, backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center' },
  workspaceCopy: { flex: 1, gap: 3 },
  workspaceTitle: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  workspaceSubtitle: { color: colors.muted, fontSize: 10 },
  appVersion: { paddingVertical: 10, color: colors.muted, fontSize: 11, textAlign: 'center' },
  dialogBackdrop: { flex: 1, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.55)', padding: 18 },
  dialogScroll: { flexGrow: 1, justifyContent: 'center' },
  dialog: { padding: 18, borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, gap: 12 },
  dialogTitle: { flex: 1, color: colors.ink, fontSize: 18, fontWeight: '800' },
  dialogDescription: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  formLabel: { color: colors.ink, fontSize: 11, fontWeight: '700', marginBottom: -7 },
  preferredDateGroup: { gap: 8 },
  preferredDateButton: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: colors.background },
  preferredDateCopy: { flex: 1, gap: 3 },
  preferredDateLabel: { color: colors.muted, fontSize: 10, fontWeight: '600' },
  preferredDateValue: { color: colors.ink, fontSize: 12, fontWeight: '800' },
  settingsInput: { minHeight: 45, paddingHorizontal: 12, borderRadius: 11, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, color: colors.ink, fontSize: 13 },
  multilineInput: { minHeight: 100, paddingTop: 12, textAlignVertical: 'top' },
  savedAddressRow: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: colors.border },
  savedAddressText: { flex: 1, color: colors.ink, fontSize: 12 },
  savedPersonRow: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.border },
  emptyState: { paddingVertical: 14, color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  dialogFootnote: { color: colors.muted, fontSize: 10, lineHeight: 15 },
  supportEmailRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  supportEmail: { color: colors.green, fontSize: 12, fontWeight: '700' },
})
}

function SkillsDirectoryMobile({ location, styles, onSelectSkill }: { location: string; styles: AppStyles; onSelectSkill: (skill: string) => void }) {
const [search, setSearch] = useState('')
const [activeGroup, setActiveGroup] = useState('All skills')
const filteredGroups = useMemo(() => {
  const term = search.trim().toLowerCase()
  return skillGroups
    .filter((group) => activeGroup === 'All skills' || group.category === activeGroup)
    .map((group) => ({
      ...group,
      skills: group.skills.filter((skill) => !term || `${skill} ${group.category}`.toLowerCase().includes(term)),
    }))
    .filter((group) => group.skills.length > 0)
}, [activeGroup, search])
const visibleCount = filteredGroups.reduce((total, group) => total + group.skills.length, 0)

return <ScrollView contentContainerStyle={styles.skillsPageContent} keyboardShouldPersistTaps="handled">
  <View style={styles.pageHeading}>
    <Text style={styles.skillsEyebrow}>A WORLD OF WORK, IN ONE HUB</Text>
    <Text style={styles.pageTitle}>Every skill has a place.</Text>
    <Text style={styles.pageSubtitle}>Browse {skillCount} ways people create, repair, teach, grow and earn. Search for work near {location}.</Text>
  </View>
  <View style={styles.skillsSearch}>
    <Search size={18} color="#b63e32" />
    <TextInput value={search} onChangeText={setSearch} placeholder="Search any skill" placeholderTextColor="#9b7772" style={styles.skillsSearchInput} />
    <Text style={styles.skillsCount}>{visibleCount} shown</Text>
  </View>
  <View style={styles.specialFeatures}>
    <View style={styles.specialFeaturesHeading}><Sparkles size={16} color="#fff1d2" /><Text style={styles.specialFeaturesTitle}>KALAHUB SPECIAL</Text></View>
    <Text style={styles.specialFeaturesSubtitle}>More than a skills directory</Text>
    <View style={styles.specialFeatureCard}>
      <View style={styles.specialFeatureRibbon}><Text style={styles.specialFeatureLabel}>10% REFERRAL REWARD</Text></View>
      <Text style={styles.specialFeatureText}>Earn a one-time next-repair reward after a friend completes their first job. Tracking is not active in this preview.</Text>
    </View>
    <View style={styles.specialFeatureCard}>
      <View style={styles.specialFeatureRibbon}><Text style={styles.specialFeatureLabel}>LIVE JOB TRACKING</Text></View>
      <Text style={styles.specialFeatureText}>Share live location during a connected repair. The current tracking experience is a prototype.</Text>
    </View>
    <View style={styles.specialFeatureCard}>
      <View style={styles.rowBetween}><View style={styles.specialFeatureRibbon}><Text style={styles.specialFeatureLabel}>6-MONTH MILESTONE</Text></View><Award size={16} color={styles.specialAccent.color} /></View>
      <Text style={styles.specialFeatureText}>Professionals may qualify for a Kalahub experience certificate after six months of verified, completed work, subject to review.</Text>
      <Text style={styles.specialFeatureNote}>Certificate issuance is not active in this preview.</Text>
    </View>
  </View>
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.skillsFilterRow}>
    {['All skills', ...skillGroups.map((group) => group.category)].map((name) => {
      const active = name === activeGroup
      return <Pressable key={name} onPress={() => setActiveGroup(name)} style={[styles.skillsFilter, active && styles.skillsFilterActive]}><Text style={[styles.skillsFilterText, active && styles.skillsFilterTextActive]}>{name}</Text></Pressable>
    })}
  </ScrollView>
  {filteredGroups.map((group) => <View key={group.category} style={styles.skillGroup}>
    <View style={styles.rowBetween}><Text style={styles.skillGroupTitle}>{group.category}</Text><Text style={styles.skillsCount}>{group.skills.length} skills</Text></View>
    <View style={styles.skillTileGrid}>{group.skills.map((skill) => <Pressable key={skill} accessibilityRole="button" accessibilityLabel={`Find ${skill} near ${location}`} onPress={() => onSelectSkill(skill)} style={styles.skillTile}><Text style={styles.skillTileText}>{skill}</Text><ArrowUpRight size={14} color={styles.specialAccent.color} /></Pressable>)}</View>
  </View>)}
  {!visibleCount ? <Text style={styles.skillsEmpty}>No skills match “{search}”. Try a broader search.</Text> : null}
  <Text style={styles.skillsDisclaimer}>A growing directory, not every occupation. Availability depends on verified local listings and applicable local requirements.</Text>
</ScrollView>
}

export default function AuthenticatedApp() {
  return (
    <MobileAuthGate>
      {(authUser, onSignOut) => <App authUser={authUser} onSignOut={onSignOut} />}
    </MobileAuthGate>
  )
}
