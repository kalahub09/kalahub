import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import {
  ArrowUpRight, Award, Bell, BookOpen, BriefcaseBusiness, Camera, Check, ChevronDown,
  CircleHelp, CircleUserRound, Clock3, Cog, Compass, CreditCard, Drill, Gem, Hammer, Heart,
  LocateFixed, Mail, MapPin, MessageCircle, Moon, Paintbrush, Search, ShieldCheck,
  Sparkles, Star, Sun, Trash2, Users, Wallet, Wrench, X, Zap,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { supabase } from './auth'
import type { AuthUserInfo } from './auth'
import { Circle, CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet'
import { skillCount, skillGroups } from '../mobile/src/skillsCatalog'
import 'leaflet/dist/leaflet.css'
import './App.css'

type Role = 'customer' | 'professional' | 'admin'
type Tab = 'explore' | 'skills' | 'requests' | 'saved' | 'profile'
type Theme = 'light' | 'dark'
type UserProfile = { name: string; email: string; phone: string }
type DemoJobStatus = 'Pending' | 'Clarification requested' | 'Accepted' | 'In progress' | 'Awaiting customer' | 'Completed' | 'Declined'
type DemoReview = { rating: number; comment: string }
type WorkRequest = {
  id: string
  professionalId?: number
  professionalName?: string
  workDescription: string
  preferredDate: string
  budgetRange: string
  serviceAddress: string
  status: 'Pending' | 'Accepted' | 'Declined'
  createdAt: number
}
type SkillId = 'wood' | 'pottery' | 'cnc' | 'antique' | 'electrical' | 'photo' | 'metal' | 'carpentry'
type LocationPoint = { latitude: number; longitude: number; accuracy: number; timestamp: number }
type DiscoveryLocation = { label: string; center: [number, number] }
type TrackingMessage = { type: string; role?: string; peerConnected?: boolean; latitude?: number; longitude?: number; accuracy?: number; timestamp?: number; message?: string }
type PublicWorkerLocation = {
  id: string
  display_name: string | null
  skill: string | null
  location_label: string | null
  latitude: number
  longitude: number
}

type Professional = {
  id: number
  name: string
  skill: string
  skillId: SkillId
  area: string
  rating: number
  jobs: number
  price: string
  verified: boolean
  initials: string
  position: [number, number]
  category: string
}

const defaultProfile: UserProfile = { name: 'Sana N.', email: '', phone: '' }
const supportEmail = 'kalahub09@gmail.com'

function readStoredProfile(): UserProfile {
  try {
    const stored = localStorage.getItem('kalahub.profile.v1')
    if (!stored) return defaultProfile
    const value: unknown = JSON.parse(stored)
    if (typeof value !== 'object' || value === null) throw new Error('Stored profile is not an object.')
    const profile = value as Partial<UserProfile>
    return {
      name: typeof profile.name === 'string' ? profile.name : defaultProfile.name,
      email: typeof profile.email === 'string' ? profile.email : '',
      phone: typeof profile.phone === 'string' ? profile.phone : '',
    }
  } catch (error) {
    console.error('Could not read the saved Kalahub profile.', error)
    return defaultProfile
  }
}

function readStoredAddresses(): string[] {
  try {
    const stored = localStorage.getItem('kalahub.addresses.v1')
    if (!stored) return []
    const value: unknown = JSON.parse(stored)
    if (!Array.isArray(value) || !value.every((address) => typeof address === 'string')) {
      throw new Error('Stored addresses are not a list of strings.')
    }
    return value
  } catch (error) {
    console.error('Could not read saved Kalahub addresses.', error)
    return []
  }
}

function readStoredLocation(): DiscoveryLocation {
  const fallback: DiscoveryLocation = { label: 'Tiruppur', center: [11.1085, 77.3411] }
  try {
    const stored = localStorage.getItem('kalahub.location.v1')
    if (!stored) return fallback
    const value: unknown = JSON.parse(stored)
    if (typeof value !== 'object' || value === null) throw new Error('Stored location is not an object.')
    const location = value as Partial<DiscoveryLocation>
    const center = location.center
    if (typeof location.label !== 'string' || !location.label.trim() || !Array.isArray(center)
      || typeof center[0] !== 'number' || !Number.isFinite(center[0]) || Math.abs(center[0]) > 90
      || typeof center[1] !== 'number' || !Number.isFinite(center[1]) || Math.abs(center[1]) > 180) {
      throw new Error('Stored location is invalid.')
    }
    return { label: location.label, center: [center[0], center[1]] }
  } catch (error) {
    console.error('Could not read the saved Kalahub location.', error)
    return fallback
  }
}

function distanceInKilometers(from: [number, number], to: [number, number]) {
  const radians = (degrees: number) => degrees * Math.PI / 180
  const latitudeDifference = radians(to[0] - from[0])
  const longitudeDifference = radians(to[1] - from[1])
  const haversine = Math.min(1, Math.sin(latitudeDifference / 2) ** 2
    + Math.cos(radians(from[0])) * Math.cos(radians(to[0])) * Math.sin(longitudeDifference / 2) ** 2
  )
  return 6371 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine))
}

function initialsFor(name: string) {
  return name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'KH'
}

function readStoredProfilePhoto() {
  try {
    const stored = localStorage.getItem('kalahub.profile-photo.v1')
    if (!stored) return ''
    if (!stored.startsWith('data:image/jpeg;base64,') || stored.length > 1_500_000) {
      throw new Error('Stored profile photo is invalid.')
    }
    return stored
  } catch (error) {
    console.error('Could not read the saved Kalahub profile photo.', error)
    return ''
  }
}

async function optimizePhoto(file: File) {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file to continue.')
  if (file.size > 12 * 1024 * 1024) throw new Error('Choose a photo smaller than 12 MB.')

  const objectUrl = URL.createObjectURL(file)
  try {
    const image = new window.Image()
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('This image could not be opened. Try another photo.'))
      image.src = objectUrl
    })
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('This image has no usable dimensions.')

    const scale = Math.min(1, 1280 / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Photo processing is unavailable in this browser.')
    context.drawImage(image, 0, 0, canvas.width, canvas.height)

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => {
        if (result) resolve(result)
        else reject(new Error('Could not prepare this photo. Try another image.'))
      }, 'image/jpeg', 0.82)
    })
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('Could not read the prepared photo.'))
      reader.onerror = () => reject(reader.error ?? new Error('Could not read the prepared photo.'))
      reader.readAsDataURL(blob)
    })
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

function generateJobStartCode() {
  if (!globalThis.crypto?.getRandomValues) throw new Error('Secure code generation is unavailable in this browser.')
  const value = new Uint32Array(1)
  const range = 0x100000000
  const limit = range - range % 10000
  do {
    globalThis.crypto.getRandomValues(value)
  } while (value[0] >= limit)
  return String(value[0] % 10000).padStart(4, '0')
}

function formatDateInputValue(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function formatPreferredDate(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(new Date(year, month - 1, day))
}

const skillLogos: Record<SkillId, LucideIcon> = {
  wood: Hammer,
  pottery: Paintbrush,
  cnc: Cog,
  antique: Gem,
  electrical: Zap,
  photo: Camera,
  metal: Wrench,
  carpentry: Drill,
}

const professionals: Professional[] = [
  { id: 1, name: 'Arun Kumar', skill: 'Wood restorer', skillId: 'wood', area: 'Tiruppur', rating: 4.9, jobs: 86, price: 'From ₹800', verified: true, initials: 'AK', position: [11.113, 77.342], category: 'Craft' },
  { id: 2, name: 'Meera Iyer', skill: 'Traditional potter', skillId: 'pottery', area: 'Tiruppur', rating: 4.8, jobs: 64, price: 'Custom pricing', verified: true, initials: 'MI', position: [11.099, 77.354], category: 'Craft' },
  { id: 3, name: 'R. Venkatesh', skill: 'CNC machine operator', skillId: 'cnc', area: 'Tiruppur', rating: 4.7, jobs: 112, price: 'From ₹1,200', verified: true, initials: 'RV', position: [11.106, 77.323], category: 'Technical' },
  { id: 4, name: 'Lakshmi Soundar', skill: 'Antique restorer', skillId: 'antique', area: 'Tiruppur', rating: 4.9, jobs: 51, price: 'Custom pricing', verified: true, initials: 'LS', position: [11.126, 77.356], category: 'Craft' },
  { id: 5, name: 'Karthik M.', skill: 'Electrician', skillId: 'electrical', area: 'Tiruppur', rating: 4.8, jobs: 73, price: 'From ₹500', verified: true, initials: 'KM', position: [11.092, 77.333], category: 'Repairs' },
  { id: 6, name: 'Nila Frames', skill: 'Photographer', skillId: 'photo', area: 'Tiruppur', rating: 4.9, jobs: 38, price: 'From ₹1,500', verified: true, initials: 'NF', position: [11.12, 77.31], category: 'Creative' },
  { id: 7, name: 'Muthu Selvam', skill: 'Blacksmith', skillId: 'metal', area: 'Tiruppur', rating: 4.7, jobs: 59, price: 'Custom pricing', verified: true, initials: 'MS', position: [11.083, 77.365], category: 'Craft' },
  { id: 8, name: 'S. Prakash', skill: 'Furniture carpenter', skillId: 'carpentry', area: 'Tiruppur', rating: 4.8, jobs: 91, price: 'From ₹700', verified: true, initials: 'SP', position: [11.134, 77.33], category: 'Repairs' },
]

const categories = [
  { name: 'All skills', icon: Compass },
  { name: 'Craft', icon: Hammer },
  { name: 'Repairs', icon: Wrench },
  { name: 'Technical', icon: Cog },
  { name: 'Creative', icon: Camera },
]

const defaultCenter: [number, number] = [11.1085, 77.3411]
const demoJobId = 'kalahub-demo-accepted-request'
const referralCode = 'KALAHUB10'
const demoServiceRadiusKm = 50

function useLiveGps(enabled: boolean, onLocation: (point: LocationPoint) => void, onError: (message: string) => void) {
  const handlers = useRef({ onLocation, onError })
  useEffect(() => {
    handlers.current = { onLocation, onError }
  }, [onLocation, onError])
  useEffect(() => {
    if (!enabled) return
    if (!navigator.geolocation) {
      handlers.current.onError('Location is not supported by this browser.')
      return
    }

    const watchId = navigator.geolocation.watchPosition(
      ({ coords, timestamp }) => handlers.current.onLocation({
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy,
        timestamp,
      }),
      (error) => handlers.current.onError(
        error.code === error.PERMISSION_DENIED
          ? 'Location permission was denied. Allow location access in your browser settings.'
          : error.code === error.TIMEOUT
            ? 'Could not get a GPS fix yet. Keep the app open and try again.'
            : 'Could not read the device location.',
      ),
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 },
    )
    return () => navigator.geolocation.clearWatch(watchId)
  }, [enabled])
}

function trackingSocketUrl(code: string, role: 'customer' | 'professional') {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${window.location.host}/ws?code=${encodeURIComponent(code)}&role=${role}`
}

function sendLocation(socket: WebSocket | null, point: LocationPoint) {
  if (socket?.readyState !== WebSocket.OPEN) return
  socket.send(JSON.stringify({ type: 'location', ...point }))
}

function receivedLocation(message: TrackingMessage): LocationPoint | null {
  if (message.type !== 'location'
    || typeof message.latitude !== 'number' || !Number.isFinite(message.latitude)
    || typeof message.longitude !== 'number' || !Number.isFinite(message.longitude)
    || typeof message.accuracy !== 'number' || !Number.isFinite(message.accuracy)
    || typeof message.timestamp !== 'number' || !Number.isFinite(message.timestamp)) return null
  return {
    latitude: message.latitude,
    longitude: message.longitude,
    accuracy: message.accuracy,
    timestamp: message.timestamp,
  }
}

function SkillLogo({ skillId, size = 18 }: { skillId: SkillId; size?: number }) {
  const Icon = skillLogos[skillId]
  return <span className={`skill-logo skill-logo-${skillId}`} aria-hidden="true"><Icon size={size} strokeWidth={1.8} /></span>
}

function MapCenter({ center }: { center: [number, number] }) {
  const map = useMap()
  useEffect(() => {
    map.setView(center, map.getZoom(), { animate: false })
  }, [center, map])
  return null
}

function App({ authUser, onSignOut }: { authUser?: AuthUserInfo; onSignOut: () => void }) {
  const [role, setRole] = useState<Role>('customer')
  const [tab, setTab] = useState<Tab>('explore')
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [locationPickerOpen, setLocationPickerOpen] = useState(false)
  const [locationDraft, setLocationDraft] = useState('')
  const [locationSearchMessage, setLocationSearchMessage] = useState('')
  const [locationSearching, setLocationSearching] = useState(false)
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      return localStorage.getItem('kalahub.theme.v1') === 'dark' ? 'dark' : 'light'
    } catch (error) {
      console.error('Could not read the saved Kalahub theme.', error)
      return 'light'
    }
  })
  const [profile, setProfile] = useState<UserProfile>(() => authUser
    ? {
        name: authUser.displayName || authUser.email.split('@')[0] || defaultProfile.name,
        email: authUser.email,
        phone: '',
      }
    : readStoredProfile())
  const [profilePhoto, setProfilePhoto] = useState(readStoredProfilePhoto)
  const [profileStorageMessage, setProfileStorageMessage] = useState('')
  const [demoJobStatus, setDemoJobStatus] = useState<DemoJobStatus>('Pending')
  const [demoJobStartCode, setDemoJobStartCode] = useState('')
  const [demoJobStartCodeExpiresAt, setDemoJobStartCodeExpiresAt] = useState(0)
  const [demoJobStartCodeAttempts, setDemoJobStartCodeAttempts] = useState(0)
  const [demoJobStartCodeMessage, setDemoJobStartCodeMessage] = useState('')
  const [completionPhoto, setCompletionPhoto] = useState('')
  const [demoReview, setDemoReview] = useState<DemoReview | null>(null)
  const [preparedDateLabel, setPreparedDateLabel] = useState('')
  const [savedAddresses, setSavedAddresses] = useState<string[]>(readStoredAddresses)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All skills')
  const [selected, setSelected] = useState<Professional | null>(null)
  const [profileOpen, setProfileOpen] = useState(false)
  const [isRequestForm, setIsRequestForm] = useState(false)
  const [requestSent, setRequestSent] = useState(false)
  const [requestSubmitting, setRequestSubmitting] = useState(false)
  const [requestApiError, setRequestApiError] = useState('')
  const [workDescription, setWorkDescription] = useState('')
  const [preferredDate, setPreferredDate] = useState('')
  const [budgetRange, setBudgetRange] = useState('')
  const [serviceAddress, setServiceAddress] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'razorpay'>('cod')
  const [discoveryLocation, setDiscoveryLocation] = useState<DiscoveryLocation>(readStoredLocation)
  const [requestDateMinimum] = useState(() => formatDateInputValue(new Date()))
  const [savedIds, setSavedIds] = useState<number[]>([])
  const [userPosition, setUserPosition] = useState<LocationPoint | null>(null)
  const [publicWorkerLocations, setPublicWorkerLocations] = useState<PublicWorkerLocation[]>([])
  const [locationMessage, setLocationMessage] = useState('')
  const [gpsTracking, setGpsTracking] = useState(false)
  const mapGpsActive = gpsTracking && role === 'customer' && tab === 'explore'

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

  const issueDemoJobStartCode = () => {
    try {
      setDemoJobStartCode(generateJobStartCode())
      setDemoJobStartCodeExpiresAt(Date.now() + 15 * 60 * 1000)
      setDemoJobStartCodeAttempts(0)
      setDemoJobStartCodeMessage('')
      return true
    } catch (error) {
      console.error('Could not generate the demo job start code.', error)
      setDemoJobStartCodeMessage(error instanceof Error ? error.message : 'Could not generate a secure job code.')
      return false
    }
  }

  const acceptDemoJob = () => {
    if (!issueDemoJobStartCode()) return
    setCompletionPhoto('')
    setDemoReview(null)
    setDemoJobStatus('Accepted')
  }

  const submitWorkRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setRequestSubmitting(true)
    setRequestApiError('')
    try {
      const response = await fetch('/api/work-requests', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          professionalId: selected?.id,
          professionalName: selected?.name,
          workDescription,
          preferredDate,
          budgetRange,
          serviceAddress,
        }),
      })
      const result = await response.json() as { request?: WorkRequest; error?: string }
      if (!response.ok || !result.request) throw new Error(result.error ?? 'The work request could not be sent.')
      setPreparedDateLabel(formatPreferredDate(result.request.preferredDate))
      setRequestSent(true)
    } catch (error) {
      console.error('Could not send the work request.', error)
      setRequestApiError(error instanceof Error ? error.message : 'The work request could not be sent.')
    } finally {
      setRequestSubmitting(false)
    }
  }

  const verifyDemoJobStartCode = (code: string) => {
    if (!/^\d{4}$/.test(code)) {
      setDemoJobStartCodeMessage('Enter the customer’s 4-digit job code.')
      return
    }
    if (demoJobStartCodeAttempts >= 5) {
      setDemoJobStartCodeMessage('Too many incorrect attempts. Ask the customer to issue a new code.')
      return
    }
    if (Date.now() >= demoJobStartCodeExpiresAt) {
      setDemoJobStartCodeMessage('This code has expired. Ask the customer to issue a new one.')
      return
    }
    if (code !== demoJobStartCode) {
      const attempts = demoJobStartCodeAttempts + 1
      setDemoJobStartCodeAttempts(attempts)
      setDemoJobStartCodeMessage(attempts >= 5
        ? 'Too many incorrect attempts. Ask the customer to issue a new code.'
        : `That code did not match. ${5 - attempts} attempts remaining.`)
      return
    }
    setDemoJobStartCode('')
    setDemoJobStartCodeExpiresAt(0)
    setDemoJobStartCodeMessage('Job code verified. Work can begin.')
    setDemoJobStatus('In progress')
  }

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem('kalahub.theme.v1', theme)
    } catch (error) {
      console.error('Could not save the Kalahub theme.', error)
    }
  }, [theme])

  const saveProfile = (nextProfile: UserProfile) => {
    try {
      localStorage.setItem('kalahub.profile.v1', JSON.stringify(nextProfile))
      setProfile(nextProfile)
      setProfileStorageMessage('')
    } catch (error) {
      console.error('Could not save the Kalahub profile.', error)
      setProfileStorageMessage('Profile changes could not be saved on this device.')
    }
  }

  const saveProfilePhoto = (photo: string | null) => {
    try {
      if (photo) {
        if (photo.length > 1_500_000 || !photo.startsWith('data:image/jpeg;base64,')) {
          throw new Error('Photo is too large to store in this browser.')
        }
        localStorage.setItem('kalahub.profile-photo.v1', photo)
      } else {
        localStorage.removeItem('kalahub.profile-photo.v1')
      }
      setProfilePhoto(photo ?? '')
      setProfileStorageMessage('')
      return true
    } catch (error) {
      console.error('Could not save the Kalahub profile photo.', error)
      setProfileStorageMessage(error instanceof Error ? error.message : 'Profile photo could not be saved on this device.')
      return false
    }
  }

  useLiveGps(mapGpsActive, (point) => {
    setUserPosition(point)
    const nextLocation = { label: 'Current location', center: [point.latitude, point.longitude] as [number, number] }
    setDiscoveryLocation(nextLocation)
    try {
      localStorage.setItem('kalahub.location.v1', JSON.stringify(nextLocation))
      setLocationMessage('Your live location is updating.')
    } catch (error) {
      console.error('Could not save the selected Kalahub location.', error)
      setLocationMessage('Your location is active but could not be saved on this device.')
    }
  }, (message) => {
    setGpsTracking(false)
    setLocationMessage(message)
  })

  const nearbyProfessionals = useMemo(() => professionals.filter((person) => (
    distanceInKilometers(discoveryLocation.center, person.position) <= demoServiceRadiusKm
  )), [discoveryLocation])
  const visibleProfessionals = useMemo(() => nearbyProfessionals.filter((person) => {
    const matchesQuery = `${person.name} ${person.skill} ${person.area}`.toLowerCase().includes(query.toLowerCase())
    return matchesQuery && (category === 'All skills' || person.category === category)
  }), [category, nearbyProfessionals, query])
  const listedProfessionals = tab === 'saved'
    ? visibleProfessionals.filter((person) => savedIds.includes(person.id))
    : visibleProfessionals

  const locateMe = () => {
    const reportLocationStatus = (message: string) => {
      if (locationPickerOpen) setLocationSearchMessage(message)
      else setLocationMessage(message)
    }
    if (!navigator.geolocation) {
      reportLocationStatus('Location is not supported by this browser. Search for an area instead.')
      return
    }
    reportLocationStatus('Finding your current location…')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const position: [number, number] = [coords.latitude, coords.longitude]
        const nextLocation = { label: 'Current location', center: position }
        setDiscoveryLocation(nextLocation)
        setUserPosition({ latitude: position[0], longitude: position[1], accuracy: coords.accuracy, timestamp: Date.now() })
        setSelected(null)
        setLocationMessage('Showing professionals near you')
        setLocationPickerOpen(false)
        setLocationSearchMessage('')
        try {
          localStorage.setItem('kalahub.location.v1', JSON.stringify(nextLocation))
        } catch (error) {
          console.error('Could not save the selected Kalahub location.', error)
          setLocationMessage('Your location is active but could not be saved on this device.')
        }
      },
      () => reportLocationStatus('Location permission was not available. Search for an area instead.'),
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  const searchLocation = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const place = locationDraft.trim()
    if (!place) return
    setLocationSearching(true)
    setLocationSearchMessage('Searching for that location…')
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(place)}`, {
        headers: { Accept: 'application/json' },
      })
      if (!response.ok) throw new Error('Location search is temporarily unavailable. Please try again.')
      const results = await response.json() as { lat: string; lon: string; name?: string; display_name: string }[]
      const result = results[0]
      const latitude = Number(result?.lat)
      const longitude = Number(result?.lon)
      if (!result || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        setLocationSearchMessage('No matching location was found. Try a nearby area or city.')
        return
      }
      const label = result.name?.trim() || result.display_name.split(',').slice(0, 2).join(',').trim()
      const nextLocation: DiscoveryLocation = { label, center: [latitude, longitude] }
      setDiscoveryLocation(nextLocation)
      setUserPosition(null)
      setSelected(null)
      setLocationMessage('')
      setLocationSearchMessage('')
      setLocationPickerOpen(false)
      try {
        localStorage.setItem('kalahub.location.v1', JSON.stringify(nextLocation))
      } catch (error) {
        console.error('Could not save the selected Kalahub location.', error)
        setLocationMessage('Location changed, but could not be saved on this device.')
      }
    } catch (error) {
      console.error('Could not search for the selected Kalahub location.', error)
      setLocationSearchMessage(error instanceof Error ? error.message : 'Location search failed. Please try again.')
    } finally {
      setLocationSearching(false)
    }
  }

  const updateSavedAddresses = (nextAddresses: string[]) => {
    try {
      localStorage.setItem('kalahub.addresses.v1', JSON.stringify(nextAddresses))
      setSavedAddresses(nextAddresses)
      setProfileStorageMessage('')
      return true
    } catch (error) {
      console.error('Could not save Kalahub addresses.', error)
      setProfileStorageMessage('Addresses could not be saved on this device.')
      return false
    }
  }

  const toggleSaved = (id: number) => {
    setSavedIds((current) => current.includes(id) ? current.filter((savedId) => savedId !== id) : [...current, id])
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => { setTab('explore'); setRole('customer') }} aria-label="Kalahub home">
          <img src="/kalahub-mark.svg" alt="" className="brand-mark" />
          <span>kalahub</span>
        </button>
        <button className="location-select" aria-label="Choose repair location" onClick={() => { setLocationDraft(''); setLocationSearchMessage(''); setLocationPickerOpen(true) }}><MapPin size={16} /><span><small>REPAIR LOCATION</small>{mapGpsActive ? 'Live location' : discoveryLocation.label}</span><ChevronDown size={15} /></button>
        <div className="header-actions">
          <button className="icon-button" aria-label="Notifications" aria-expanded={notificationsOpen} onClick={() => setNotificationsOpen((open) => !open)}><Bell size={19} /></button>
          <button className="profile-button" onClick={() => setTab('profile')} aria-label="Profile"><span className="avatar">{profilePhoto ? <img src={profilePhoto} alt="" /> : initialsFor(profile.name)}</span></button>
        </div>
        {notificationsOpen && <div className="notification-popover" role="status">
          <div className="notification-heading"><strong>Notifications</strong><button aria-label="Close notifications" onClick={() => setNotificationsOpen(false)}><X size={16} /></button></div>
          <p>You’re all caught up. New job updates will appear here.</p>
          <button className="notification-action" onClick={() => { setTab('requests'); setNotificationsOpen(false) }}>View requests</button>
        </div>}
      </header>

      {role === 'customer' && (
        <main className={tab === 'explore' ? 'customer-app' : 'customer-app secondary-app'}>
          {tab === 'explore' && (
            <>
              <section className="discovery-controls">
                <label className="map-search"><Search size={19} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="What do you need help with?" /><button onClick={locateMe} aria-label="Use my location"><LocateFixed size={19} /></button></label>
                <div className="category-scroller" aria-label="Filter by skill">
                  {categories.map(({ name, icon: Icon }) => (
                    <button className={category === name ? 'category-chip selected' : 'category-chip'} key={name} onClick={() => setCategory(name)}><Icon size={15} />{name}</button>
                  ))}
                </div>
                {locationMessage && <p className="location-message">{locationMessage}</p>}
              </section>
              <section className="map-stage" aria-label="Map of nearby skilled professionals">
                <MapContainer center={discoveryLocation.center} zoom={14} scrollWheelZoom className="leaflet-map">
                  <MapCenter center={discoveryLocation.center} />
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />
                  {visibleProfessionals.map((person) => (
                    <CircleMarker
                      key={person.id}
                      center={person.position}
                      radius={selected?.id === person.id ? 13 : 10}
                      pathOptions={{ color: '#ffffff', weight: 3, fillColor: selected?.id === person.id ? '#f0b323' : '#244f3b', fillOpacity: 1 }}
                      eventHandlers={{ click: () => setSelected(person) }}
                    >
                      <Popup><strong>{person.name}</strong><br />{person.skill} · ★ {person.rating}</Popup>
                    </CircleMarker>
                  ))}
                  {publicWorkerLocations.map((worker) => (
                    <CircleMarker
                      key={`public-${worker.id}`}
                      center={[worker.latitude, worker.longitude]}
                      radius={9}
                      pathOptions={{ color: '#171717', weight: 2, fillColor: '#ffd84d', fillOpacity: 1 }}
                    >
                      <Popup><strong>{worker.display_name || 'Verified professional'}</strong><br />{worker.skill || 'Skilled worker'}{worker.location_label ? ` · ${worker.location_label}` : ''}</Popup>
                    </CircleMarker>
                  ))}
                  {userPosition && <Circle center={[userPosition.latitude, userPosition.longitude]} radius={userPosition.accuracy} pathOptions={{ color: '#4389e8', weight: 1, fillColor: '#4389e8', fillOpacity: 0.1 }} />}
                  {userPosition && <CircleMarker center={[userPosition.latitude, userPosition.longitude]} radius={7} pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#4389e8', fillOpacity: 1 }} />}
                </MapContainer>
                <button className={gpsTracking ? 'live-location-button tracking' : 'live-location-button'} onClick={() => {
                  setLocationMessage(gpsTracking ? 'Live location paused.' : 'Requesting location permission…')
                  setGpsTracking((tracking) => !tracking)
                }}>
                  <span className="live-dot"></span>{gpsTracking ? 'Live location on' : 'Start live location'}
                </button>
                <button className="map-locate" onClick={locateMe} aria-label="Center map on my location"><LocateFixed size={19} /></button>
                <div className="map-count"><span></span>{visibleProfessionals.length + publicWorkerLocations.length} professionals nearby</div>
                <button className="feature-promo" onClick={() => setTab('skills')}><Sparkles size={14} /> Kalahub special features</button>
              </section>
              <section className="nearby-sheet">
                <div className="sheet-heading"><div><span className="sheet-handle"></span><h2>Skilled people near you</h2></div><button onClick={() => setTab('skills')}>Explore skills <ArrowUpRight size={15} /></button></div>
                <div className="nearby-list">
                  {listedProfessionals.length ? listedProfessionals.map((person) => (
                    <article className={selected?.id === person.id ? 'nearby-card active' : 'nearby-card'} key={person.id}>
                      <button className="nearby-select" aria-label={`Open ${person.name}'s profile`} onClick={() => setSelected(person)}>
                        <SkillLogo skillId={person.skillId} size={20} />
                        <div className="nearby-info"><strong>{person.name} <ShieldCheck size={13} /></strong><span>{person.skill}</span><small><Star size={12} fill="currentColor" /> {person.rating} <i>·</i> {person.area}</small></div>
                      </button>
                      <button className={savedIds.includes(person.id) ? 'save-button saved' : 'save-button'} aria-label={savedIds.includes(person.id) ? 'Remove from saved' : 'Save professional'} onClick={(event) => { event.stopPropagation(); toggleSaved(person.id) }}><Heart size={17} fill={savedIds.includes(person.id) ? 'currentColor' : 'none'} /></button>
                    </article>
                  )) : <p className="empty-list">{nearbyProfessionals.length === 0 ? `No demo professionals are listed near ${discoveryLocation.label} yet. Sample listings currently cover Tiruppur and nearby areas.` : 'No professionals match your search. Try another skill or search term.'}</p>}
                </div>
                {selected && <button className="view-profile-button" onClick={() => { setProfileOpen(true); setIsRequestForm(false); setRequestSent(false) }}>View {selected.name}'s profile <ArrowUpRight size={16} /></button>}
              </section>
            </>
          )}

          {tab === 'skills' && <SkillsDirectory
            location={discoveryLocation.label}
            onSelectSkill={(skill) => { setQuery(skill); setCategory('All skills'); setTab('explore') }}
          />}

          {tab === 'requests' && <CustomerRequests
            onExplore={() => setTab('explore')}
            jobStatus={demoJobStatus}
            jobStartCode={demoJobStartCode}
            jobStartCodeExpiresAt={demoJobStartCodeExpiresAt}
            jobStartCodeMessage={demoJobStartCodeMessage}
            onIssueStartCode={issueDemoJobStartCode}
            completionPhoto={completionPhoto}
            review={demoReview}
            onSubmitReview={(review) => {
              setDemoReview(review)
              setDemoJobStatus('Completed')
            }}
          />}
          {tab === 'saved' && (
            <>
              <section className="saved-page-heading"><span>YOUR SHORTLIST</span><h1>Saved professionals</h1><p>Keep trusted local experts close at hand.</p></section>
              <section className="saved-grid">{listedProfessionals.length ? listedProfessionals.map((person) => <SavedCard key={person.id} person={person} onSelect={() => { setSelected(person); setProfileOpen(true); setIsRequestForm(false); setRequestSent(false) }} onSave={() => toggleSaved(person.id)} saved />) : <p className="empty-list">No saved professionals yet. Explore nearby skills and tap the heart to save someone.</p>}</section>
              <button className="saved-discover" onClick={() => setTab('explore')}>Explore the map</button>
            </>
          )}
          {tab === 'profile' && <ProfilePanel
            setRole={setRole}
            profile={profile}
            profilePhoto={profilePhoto}
            onSaveProfile={saveProfile}
            onSaveProfilePhoto={saveProfilePhoto}
            profileStorageMessage={profileStorageMessage}
            theme={theme}
            onThemeChange={setTheme}
            gpsTracking={gpsTracking}
            locationLabel={discoveryLocation.label}
            savedAddresses={savedAddresses}
            onAddressesChange={updateSavedAddresses}
            onStopLocation={() => setGpsTracking(false)}
            onExplore={() => setTab('explore')}
            onSignOut={onSignOut}
          />}

          <nav className="bottom-nav" aria-label="Main navigation">
            <button className={tab === 'explore' ? 'active' : ''} onClick={() => setTab('explore')}><Compass size={20} /><span>Explore</span></button>
            <button className={tab === 'skills' ? 'active' : ''} onClick={() => setTab('skills')}><BookOpen size={20} /><span>Skills</span></button>
            <button className={tab === 'requests' ? 'active' : ''} onClick={() => setTab('requests')}><BriefcaseBusiness size={20} /><span>Requests</span></button>
            <button className={tab === 'saved' ? 'active' : ''} onClick={() => setTab('saved')}><Heart size={20} /><span>Saved</span></button>
            <button className={tab === 'profile' ? 'active' : ''} onClick={() => setTab('profile')}><CircleUserRound size={20} /><span>Profile</span></button>
          </nav>
        </main>
      )}

      {role === 'professional' && <ProfessionalDashboard
        profile={profile}
        locationLabel={discoveryLocation.label}
        status={demoJobStatus}
        startCodeMessage={demoJobStartCodeMessage}
        completionPhoto={completionPhoto}
        review={demoReview}
        onStatusChange={setDemoJobStatus}
        onAcceptRequest={acceptDemoJob}
        onVerifyStartCode={verifyDemoJobStartCode}
        onCompletionPhotoChange={setCompletionPhoto}
      />}
      {role === 'admin' && <AdminDashboard />}

      {locationPickerOpen && <div className="modal-backdrop" onMouseDown={() => setLocationPickerOpen(false)}>
        <section className="settings-modal location-picker-modal" role="dialog" aria-modal="true" aria-labelledby="location-picker-title" onMouseDown={(event) => event.stopPropagation()}>
          <button className="modal-close" aria-label="Close location picker" onClick={() => setLocationPickerOpen(false)}><X size={19} /></button>
          <h2 id="location-picker-title"><MapPin size={20} /> Choose repair location</h2>
          <p className="settings-intro">Search the area where you need service. This updates the discovery map; enter the full address when you request a repair.</p>
          <form onSubmit={(event) => void searchLocation(event)}>
            <label>City, area, or address<input autoFocus value={locationDraft} onChange={(event) => setLocationDraft(event.target.value)} placeholder="For example, Coimbatore" required /></label>
            <button className="settings-primary" type="submit" disabled={locationSearching}>{locationSearching ? 'Searching…' : 'Search location'}</button>
          </form>
          <button className="use-current-location" onClick={locateMe}><LocateFixed size={17} /> Use my current location</button>
          {locationSearchMessage && <p className="location-search-message" role="status">{locationSearchMessage}</p>}
          <small className="location-provider-note">Search is powered by OpenStreetMap. The place you enter is sent to its public geocoding service.</small>
        </section>
      </div>}

      {selected && profileOpen && (
        <div className="modal-backdrop" onMouseDown={() => setSelected(null)}>
          <section className="request-modal" onMouseDown={(event) => event.stopPropagation()}>
            <button className="modal-close" onClick={() => setProfileOpen(false)}><X size={20} /></button>
            {requestSent ? (
              <div className="success-state">
                <span><Check size={28} /></span><h2>Request sent</h2><p>Preferred date: <strong>{preparedDateLabel}</strong>. The receiver workspace can now accept or decline this request.</p>
                <button onClick={() => setProfileOpen(false)}>Done</button>
              </div>
            ) : (
              <>
                <div className="modal-person"><SkillLogo skillId={selected.skillId} size={22} /><div><h2>{selected.name}</h2><p>{selected.skill} · <Star size={13} fill="currentColor" /> {selected.rating} · {selected.jobs} jobs</p></div></div>
                {!isRequestForm ? (
                  <>
                    <p className="modal-description">{selected.name} is a verified {selected.skill.toLowerCase()} serving {selected.area}. {selected.price}.</p>
                    <button className="send-request" onClick={() => { setWorkDescription(''); setPreferredDate(''); setPreparedDateLabel(''); setBudgetRange(''); setServiceAddress(''); setPaymentMethod('cod'); setRequestApiError(''); setIsRequestForm(true) }}>Request this professional</button>
                  </>
                ) : (
                  <form className="service-request-form" onSubmit={(event) => { void submitWorkRequest(event) }}>
                    <label>Describe the work<textarea required minLength={10} value={workDescription} onChange={(event) => setWorkDescription(event.target.value)} placeholder="Example: Restore an old wooden door..." /></label>
                    <div className="form-grid">
                      <label>Preferred date<input required type="date" min={requestDateMinimum} value={preferredDate} onChange={(event) => setPreferredDate(event.target.value)} /></label>
                      <label>Budget range<select required value={budgetRange} onChange={(event) => setBudgetRange(event.target.value)}><option value="" disabled>Select a range</option><option>₹500 - ₹1,000</option><option>₹1,000 - ₹3,000</option><option>Above ₹3,000</option></select></label>
                    </div>
                    <label>Repair location<small className="service-address-help">Selected service area: {discoveryLocation.label}</small><input required list="saved-service-addresses" autoComplete="street-address" value={serviceAddress} onChange={(event) => setServiceAddress(event.target.value)} placeholder="House / street, area, city" /><datalist id="saved-service-addresses">{savedAddresses.map((address) => <option value={address} key={address} />)}</datalist><small className="service-address-help">Choose a saved address or enter the full repair address.</small></label>
                    <fieldset className="payment-method-group">
                      <legend>Payment method</legend>
                      <div className="payment-method-options">
                        <label className={`payment-option${paymentMethod === 'cod' ? ' is-selected' : ''}`}>
                          <input type="radio" name="payment-method" value="cod" checked={paymentMethod === 'cod'} onChange={() => setPaymentMethod('cod')} />
                          <span className="payment-option-icon"><Wallet size={18} /></span>
                          <span className="payment-option-copy"><strong>Cash on delivery</strong><small>Pay the professional after the repair.</small></span>
                          <span className="payment-option-indicator" aria-hidden="true" />
                        </label>
                        <label className={`payment-option${paymentMethod === 'razorpay' ? ' is-selected' : ''}`}>
                          <input type="radio" name="payment-method" value="razorpay" checked={paymentMethod === 'razorpay'} onChange={() => setPaymentMethod('razorpay')} />
                          <span className="payment-option-icon"><CreditCard size={18} /></span>
                          <span className="payment-option-copy"><strong>Online payment</strong><small>Pay the professional directly online.</small></span>
                          <span className="payment-option-indicator" aria-hidden="true" />
                        </label>
                      </div>
                      <small className="service-address-help">{paymentMethod === 'razorpay' ? 'The professional must provide a hosted online payment link. Kalahub does not hold your payment.' : 'Pay the professional in cash after the repair.'}</small>
                    </fieldset>
                    {requestApiError && <p className="tracking-error" role="alert">{requestApiError}</p>}
                    <button className="send-request" type="submit" disabled={requestSubmitting}>{requestSubmitting ? 'Sending request…' : 'Send request'}</button>
                  </form>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  )
}

function SavedCard({ person, onSelect, onSave }: { person: Professional; onSelect: () => void; onSave: () => void; saved?: boolean }) {
  return <article className="saved-card"><button className="saved-card-select" aria-label={`Open ${person.name}'s profile`} onClick={onSelect}><SkillLogo skillId={person.skillId} size={22} /><div><strong>{person.name}</strong><span>{person.skill} · ★ {person.rating}</span></div></button><button aria-label={`Remove ${person.name} from saved`} onClick={onSave}><Heart size={18} fill="currentColor" /></button></article>
}

function SkillsDirectory({ location, onSelectSkill }: { location: string; onSelectSkill: (skill: string) => void }) {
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

  return <section className="skills-directory" aria-labelledby="skills-title">
    <header className="skills-hero">
      <span className="skills-eyebrow">A WORLD OF WORK, IN ONE HUB</span>
      <h1 id="skills-title">Every skill has a place.</h1>
      <p>Browse {skillCount} ways people create, repair, teach, grow and earn. Search for a skill to discover what is available near {location}.</p>
      <label className="skills-search"><Search size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search any skill" aria-label="Search the skills directory" /><span>{visibleCount} shown</span></label>
    </header>

    <section className="special-features" aria-labelledby="special-features-title">
      <div className="special-features-heading"><span><Sparkles size={15} /> KALAHUB SPECIAL</span><strong id="special-features-title">More than a skills directory</strong></div>
      <div className="special-feature-grid">
        <article><span className="special-feature-label">REFERRALS</span><h2>Share good work</h2><p>A one-time 10% next-repair reward after a friend's first completed job. Reward tracking is not active in this preview.</p></article>
        <article><span className="special-feature-label">LIVE JOBS</span><h2>Stay in the loop</h2><p>Share live location during a connected repair. The current tracking experience is a prototype.</p></article>
        <article><span className="special-feature-label">6-MONTH MILESTONE</span><h2><Award size={14} /> Recognition for experience</h2><p>Professionals may become eligible for a Kalahub experience certificate after six months of verified, completed work, subject to review.</p><small>Certificate issuance is not active in this preview.</small></article>
      </div>
    </section>

    <div className="skill-group-filters" aria-label="Filter skill categories">
      <button className={activeGroup === 'All skills' ? 'active' : ''} onClick={() => setActiveGroup('All skills')}>All fields</button>
      {skillGroups.map((group) => <button key={group.category} className={activeGroup === group.category ? 'active' : ''} onClick={() => setActiveGroup(group.category)}>{group.category}</button>)}
    </div>

    <div className="skill-groups">
      {filteredGroups.map((group) => <section key={group.category} className="skill-group">
        <div className="skill-group-heading"><h2>{group.category}</h2><span>{group.skills.length} skills</span></div>
        <div className="skill-tile-grid">{group.skills.map((skill) => <button key={skill} className="skill-tile" onClick={() => onSelectSkill(skill)}><span>{skill}</span><ArrowUpRight size={15} /></button>)}</div>
      </section>)}
      {!visibleCount && <p className="skill-directory-empty">No skills match “{search}”. Try a broader search.</p>}
    </div>
    <p className="skills-directory-note">This directory is a starting point, not a complete list of every occupation. Professional availability depends on verified local listings and applicable local requirements.</p>
  </section>
}

function CustomerRequests({
  onExplore,
  jobStatus,
  jobStartCode,
  jobStartCodeExpiresAt,
  jobStartCodeMessage,
  onIssueStartCode,
  completionPhoto,
  review,
  onSubmitReview,
}: {
  onExplore: () => void
  jobStatus: DemoJobStatus
  jobStartCode: string
  jobStartCodeExpiresAt: number
  jobStartCodeMessage: string
  onIssueStartCode: () => boolean
  completionPhoto: string
  review: DemoReview | null
  onSubmitReview: (review: DemoReview) => void
}) {
  const [codeInput, setCodeInput] = useState('')
  const [activeCode, setActiveCode] = useState('')
  const [shareMyLocation, setShareMyLocation] = useState(false)
  const [rating, setRating] = useState(0)
  const [reviewComment, setReviewComment] = useState('')
  const [reviewMessage, setReviewMessage] = useState('')
  const [connectionStatus, setConnectionStatus] = useState('')
  const [myPosition, setMyPosition] = useState<LocationPoint | null>(null)
  const [professionalPosition, setProfessionalPosition] = useState<LocationPoint | null>(null)
  const [errorMessage, setErrorMessage] = useState('')
  const [expiredCodeExpiry, setExpiredCodeExpiry] = useState(0)
  const socketRef = useRef<WebSocket | null>(null)
  const latestPosition = useRef<LocationPoint | null>(null)

  useEffect(() => {
    if (!jobStartCodeExpiresAt) return
    const timer = window.setTimeout(
      () => setExpiredCodeExpiry(jobStartCodeExpiresAt),
      Math.max(0, jobStartCodeExpiresAt - Date.now()),
    )
    return () => window.clearTimeout(timer)
  }, [jobStartCodeExpiresAt])

  useLiveGps(Boolean(activeCode && shareMyLocation), (point) => {
    latestPosition.current = point
    setMyPosition(point)
    sendLocation(socketRef.current, point)
  }, setErrorMessage)

  useEffect(() => {
    if (!activeCode) return
    const socket = new WebSocket(trackingSocketUrl(activeCode, 'customer'))
    socketRef.current = socket

    socket.onopen = () => {
      setConnectionStatus('Connected to live tracking.')
      if (latestPosition.current) sendLocation(socket, latestPosition.current)
    }
    socket.onmessage = (event) => {
      let message: TrackingMessage
      try {
        message = JSON.parse(String(event.data)) as TrackingMessage
      } catch {
        setErrorMessage('Received an unreadable tracking update.')
        return
      }
      if (message.type === 'connected') {
        setConnectionStatus(message.peerConnected ? 'Professional connected. Live tracking is active.' : 'Connected. Waiting for the professional to join…')
      }
      if (message.type === 'error') setErrorMessage(message.message ?? 'The tracking service rejected an update.')
      if (message.type === 'peer-connected') setConnectionStatus('Professional connected. Live tracking is active.')
      if (message.type === 'peer-disconnected') setConnectionStatus('Professional disconnected from live tracking.')
      if (message.role === 'professional') {
        const point = receivedLocation(message)
        if (point) setProfessionalPosition(point)
      }
    }
    socket.onerror = () => setErrorMessage('Could not connect to live tracking. Check your connection and tracking code.')
    socket.onclose = () => {
      if (socketRef.current === socket) socketRef.current = null
      setConnectionStatus('Live tracking disconnected.')
    }

    return () => {
      if (socketRef.current === socket) socketRef.current = null
      if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) socket.close()
    }
  }, [activeCode])

  const connectToJob = () => {
    const code = codeInput.trim()
    if (!/^[A-Za-z0-9_-]{20,}$/.test(code)) {
      setErrorMessage('Enter the complete tracking code shared by the professional.')
      return
    }
    setErrorMessage('')
    setConnectionStatus('Connecting to the professional…')
    setProfessionalPosition(null)
    setMyPosition(null)
    latestPosition.current = null
    setActiveCode(code)
  }

  const stopTracking = () => {
    setActiveCode('')
    setConnectionStatus('You disconnected from live tracking.')
    setMyPosition(null)
    setProfessionalPosition(null)
    setErrorMessage('')
  }

  const submitReview = () => {
    if (!rating) {
      setReviewMessage('Choose a star rating before confirming the repair.')
      return
    }
    onSubmitReview({ rating, comment: reviewComment.trim() })
    setReviewMessage('')
  }
  const jobStartCodeCard = jobStatus === 'Accepted' ? <section className="job-start-code-card" aria-labelledby="job-start-code-title">
    <div><span>BEFORE WORK</span><h2 id="job-start-code-title">Share this code with your professional</h2></div>
    <p>This one-time code is for this repair only. It expires after 15 minutes and is required before work starts.</p>
    {jobStartCode && expiredCodeExpiry !== jobStartCodeExpiresAt
      ? <strong className="job-start-code" aria-label={`Job start code ${jobStartCode}`}>{jobStartCode}</strong>
      : <p className="tracking-error" role="status">{jobStartCodeMessage || 'This code has expired. Generate a new one before the professional starts.'}</p>}
    <button className="outline" type="button" onClick={onIssueStartCode}>Generate a fresh code</button>
    <small>Demo only: this code is stored in this browser and is not server-verified.</small>
  </section> : jobStatus === 'In progress' ? <section className="job-start-code-card verified" role="status">
    <div><span>JOB IN PROGRESS</span><h2>Start code verified</h2></div>
    <p>Your professional verified the one-time code and can now begin the repair.</p>
  </section> : null
  const completionReviewCard = <section className="completion-review-card" aria-labelledby="completion-review-title">
    <div className="completion-review-heading">
      <div><span>AFTER WORK</span><h2 id="completion-review-title">Review the completed repair</h2></div>
      <span className={`completion-status ${jobStatus === 'Completed' ? 'is-completed' : ''}`}>{jobStatus === 'Completed' ? 'Completed' : completionPhoto ? 'Ready for review' : jobStatus === 'Accepted' ? 'Start code required' : jobStatus === 'In progress' ? 'In progress' : 'No active repair'}</span>
    </div>
    {completionPhoto ? <img className="completion-review-photo" src={completionPhoto} alt="Professional’s photo of the completed repair" /> : (
      <div className="completion-photo-empty"><Camera size={24} /><strong>Completion photo will appear here</strong><span>{jobStatus === 'Accepted' ? 'Work begins after the professional verifies your one-time start code.' : 'After the professional finishes, they’ll add a photo for you to review.'}</span></div>
    )}
    {completionPhoto && review ? (
      <div className="review-success" role="status">
        <div className="review-stars" aria-label={`${review.rating} out of 5 stars`}>
          {Array.from({ length: 5 }, (_, index) => <Star key={index} size={19} fill={index < review.rating ? 'currentColor' : 'none'} />)}
        </div>
        <strong>Repair confirmed — thank you!</strong>
        {review.comment && <p>{review.comment}</p>}
        <small>Your demo review is only stored in this browser.</small>
      </div>
    ) : completionPhoto ? (
      <div className="customer-review-form">
        <p>Does the repair look complete? Confirm the work and rate your professional.</p>
        <div className="review-star-picker" role="group" aria-label="Rate the professional">
          {Array.from({ length: 5 }, (_, index) => {
            const value = index + 1
            return <button key={value} type="button" aria-label={`${value} star${value === 1 ? '' : 's'}`} aria-pressed={rating === value} onClick={() => { setRating(value); setReviewMessage('') }}>
              <Star size={30} fill={value <= rating ? 'currentColor' : 'none'} />
            </button>
          })}
        </div>
        <label className="review-comment-label">Optional feedback<textarea maxLength={500} value={reviewComment} onChange={(event) => setReviewComment(event.target.value)} placeholder="Share a few words about the work" /></label>
        {reviewMessage && <p className="tracking-error" role="alert">{reviewMessage}</p>}
        <button className="send-request" type="button" disabled={!rating} onClick={submitReview}>Confirm repair &amp; submit rating</button>
        <small className="completion-demo-note">Demo only: photos and reviews are not uploaded or shared between devices.</small>
      </div>
    ) : (
      <p className="completion-demo-note">Demo job status: {jobStatus}. The photo and rating steps are previewed here; no booking is connected.</p>
    )}
  </section>

  if (!activeCode) {
    return <section className="tracking-entry-page">
      <div className="tracking-entry-heading"><span><LocateFixed size={25} /></span><h1>Live job tracking</h1><p>After your professional accepts the request, enter the private tracking code they share with you.</p></div>
      <div className="tracking-entry-card">
        <label>Professional’s tracking code<input value={codeInput} onChange={(event) => setCodeInput(event.target.value)} placeholder="Paste tracking code" autoComplete="off" /></label>
        <label className="location-consent"><input type="checkbox" checked={shareMyLocation} onChange={(event) => setShareMyLocation(event.target.checked)} /><span>Share my live location with this professional too</span></label>
        <p className="tracking-privacy">Your location is shared only while this tracking session is connected. You can stop it at any time.</p>
        {errorMessage && <p className="tracking-error">{errorMessage}</p>}
        <button className="send-request" onClick={connectToJob}>Connect to accepted job</button>
      </div>
      {jobStartCodeCard}
      {completionReviewCard}
      <button className="back-to-discovery" onClick={onExplore}>Find a professional</button>
    </section>
  }

  return <section className="live-tracking-page">
    <div className="live-tracking-header"><span className="live-dot"></span><div><h1>Professional location</h1><p>{connectionStatus || 'Connecting…'}</p></div><button onClick={stopTracking}>Stop</button></div>
    {errorMessage && <p className="tracking-error">{errorMessage}</p>}
    <LiveTrackingMap customerPosition={myPosition} professionalPosition={professionalPosition} />
    <div className="location-sharing-note"><ShieldCheck size={16} /><span>{shareMyLocation ? 'Your live location is shared for this connected job.' : 'Only the professional’s location is shared with you.'}</span></div>
    {jobStartCodeCard}
    {completionReviewCard}
  </section>
}

function LiveTrackingMap({ customerPosition, professionalPosition }: { customerPosition: LocationPoint | null; professionalPosition: LocationPoint | null }) {
  const center: [number, number] = professionalPosition
    ? [professionalPosition.latitude, professionalPosition.longitude]
    : customerPosition
      ? [customerPosition.latitude, customerPosition.longitude]
      : defaultCenter
  return <div className="tracking-map">
    <MapContainer center={center} zoom={15} className="leaflet-map">
      <MapCenter center={center} />
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {professionalPosition && <Circle center={[professionalPosition.latitude, professionalPosition.longitude]} radius={professionalPosition.accuracy} pathOptions={{ color: '#315b3d', weight: 1, fillColor: '#315b3d', fillOpacity: 0.1 }} />}
      {professionalPosition && <CircleMarker center={[professionalPosition.latitude, professionalPosition.longitude]} radius={9} pathOptions={{ color: '#fff', weight: 3, fillColor: '#315b3d', fillOpacity: 1 }}><Popup>Professional live location</Popup></CircleMarker>}
      {customerPosition && <CircleMarker center={[customerPosition.latitude, customerPosition.longitude]} radius={7} pathOptions={{ color: '#fff', weight: 3, fillColor: '#4389e8', fillOpacity: 1 }}><Popup>Your live location</Popup></CircleMarker>}
    </MapContainer>
    {!professionalPosition && <div className="tracking-map-waiting"><span className="live-dot"></span>Waiting for the professional’s GPS…</div>}
  </div>
}

type ProfileSection = 'personal' | 'addresses' | 'help' | 'privacy' | 'referral' | 'payments' | null

function ProfilePanel({
  setRole,
  profile,
  profilePhoto,
  onSaveProfile,
  onSaveProfilePhoto,
  profileStorageMessage,
  locationLabel,
  savedAddresses,
  onAddressesChange,
  theme,
  onThemeChange,
  gpsTracking,
  onStopLocation,
  onExplore,
  onSignOut,
}: {
  setRole: (role: Role) => void
  profile: UserProfile
  profilePhoto: string
  onSaveProfile: (profile: UserProfile) => void
  onSaveProfilePhoto: (photo: string | null) => boolean
  profileStorageMessage: string
  locationLabel: string
  savedAddresses: string[]
  onAddressesChange: (addresses: string[]) => boolean
  theme: Theme
  onThemeChange: (theme: Theme) => void
  gpsTracking: boolean
  onStopLocation: () => void
  onExplore: () => void
  onSignOut: () => void
}) {
  const [section, setSection] = useState<ProfileSection>(null)
  const [draft, setDraft] = useState(profile)
  const [addressDraft, setAddressDraft] = useState('')
  const [addressMessage, setAddressMessage] = useState('')
  const [helpDraft, setHelpDraft] = useState('')
  const [referralMessage, setReferralMessage] = useState('')
  const [photoMessage, setPhotoMessage] = useState('')
  const [photoBusy, setPhotoBusy] = useState(false)

  const updateAddresses = (nextAddresses: string[]) => {
    const saved = onAddressesChange(nextAddresses)
    setAddressMessage(saved ? 'Address changes saved on this device.' : 'Could not save this address. Check browser storage and try again.')
    return saved
  }

  const openSection = (next: Exclude<ProfileSection, null>) => {
    if (next === 'personal') {
      setDraft(profile)
      setPhotoMessage('')
    }
    setSection(next)
  }
  const chooseProfilePhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file) return
    setPhotoBusy(true)
    setPhotoMessage('')
    try {
      const photo = await optimizePhoto(file)
      if (onSaveProfilePhoto(photo)) setPhotoMessage('Profile photo saved on this device.')
      else setPhotoMessage('Could not save the profile photo. Try a smaller image.')
    } catch (error) {
      console.error('Could not prepare the Kalahub profile photo.', error)
      setPhotoMessage(error instanceof Error ? error.message : 'Could not prepare this photo.')
    } finally {
      input.value = ''
      setPhotoBusy(false)
    }
  }
  const removeProfilePhoto = () => {
    if (onSaveProfilePhoto(null)) setPhotoMessage('Profile photo removed.')
    else setPhotoMessage('Could not remove the profile photo. Please try again.')
  }
  const saveAddress = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const address = addressDraft.trim()
    if (!address) return
    if (savedAddresses.includes(address)) {
      setAddressMessage('That address is already saved.')
      setAddressDraft('')
      return
    }
    if (updateAddresses([...savedAddresses, address])) setAddressDraft('')
  }
  const openHelpEmail = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const body = encodeURIComponent(helpDraft.trim())
    window.location.href = `mailto:${supportEmail}?subject=Kalahub%20support&body=${body}`
  }
  const shareReferralInvite = async () => {
    const message = `Join me on Kalahub with demo referral code ${referralCode}. After you complete your first repair, I’ll get 10% off my next repair. The reward expires 9 months after it is earned.`
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Kalahub referral', text: message })
        setReferralMessage('Invitation shared using your phone’s sharing options.')
      } else {
        await navigator.clipboard.writeText(message)
        setReferralMessage('Invitation copied. Open a messaging app and paste it.')
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      console.error('Could not share the Kalahub referral invitation.', error)
      setReferralMessage('Could not share the invitation. Please try again or copy the code manually.')
    }
  }

  return <>
    <section className="profile-page">
      <div className="profile-banner">
        <span className="avatar large">{profilePhoto ? <img src={profilePhoto} alt="" /> : initialsFor(profile.name)}</span>
        <div><h1>{profile.name}</h1><p>Customer · {locationLabel}</p><button className="profile-photo-inline" onClick={() => openSection('personal')}>{profilePhoto ? 'Change profile photo' : 'Add a profile photo'}</button></div>
        <button aria-label="Edit personal details" onClick={() => openSection('personal')}><ChevronDown size={18} /></button>
      </div>
      <div className="profile-options">
        <button onClick={() => openSection('personal')}><CircleUserRound size={19} /> Personal details <ChevronDown size={16} /></button>
        <button onClick={() => openSection('addresses')}><MapPin size={19} /> Saved addresses <ChevronDown size={16} /></button>
        <button onClick={() => { setReferralMessage(''); openSection('referral') }}><Users size={19} /> Refer a friend · 10% off next repair <ChevronDown size={16} /></button>
        <button onClick={() => openSection('payments')}><CreditCard size={19} /> Payments dashboard <ChevronDown size={16} /></button>
        <button onClick={() => openSection('help')}><MessageCircle size={19} /> Help & support <ChevronDown size={16} /></button>
        <button onClick={() => openSection('privacy')}><ShieldCheck size={19} /> Privacy & safety <ChevronDown size={16} /></button>
        <button className="theme-option" aria-pressed={theme === 'dark'} onClick={() => onThemeChange(theme === 'dark' ? 'light' : 'dark')}>
          {theme === 'dark' ? <Moon size={19} /> : <Sun size={19} />}
          <span>{theme === 'dark' ? 'Dark mode on' : 'Dark mode off'}</span>
          <span className={theme === 'dark' ? 'theme-switch enabled' : 'theme-switch'}>{theme === 'dark' ? 'On' : 'Off'}</span>
        </button>
      </div>
      {profileStorageMessage && <p className="storage-message" role="status">{profileStorageMessage}</p>}
      <div className="workspace-switch"><span>WORKSPACES</span><button onClick={() => setRole('professional')}><BriefcaseBusiness size={18} /><span><strong>Professional workspace</strong><small>Manage your service requests</small></span><ChevronDown size={16} /></button><button onClick={() => setRole('admin')}><ShieldCheck size={18} /><span><strong>Administration</strong><small>Platform management</small></span><ChevronDown size={16} /></button></div>
      <button className="profile-sign-out" onClick={onSignOut}>Sign out of Kalahub</button>
      <p className="app-version">Kalahub · Find your kind of skill.</p>
    </section>

    {section && <div className="modal-backdrop settings-backdrop" onMouseDown={() => setSection(null)}>
      <section className="settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title" onMouseDown={(event) => event.stopPropagation()}>
        <button className="modal-close" aria-label="Close settings" onClick={() => setSection(null)}><X size={19} /></button>
        {section === 'personal' && <>
          <h2 id="settings-title">Personal details</h2>
          <p className="settings-intro">These details are saved on this device and are not linked to an online account.</p>
          <div className="profile-photo-editor">
            <span className="avatar profile-photo-preview">{profilePhoto ? <img src={profilePhoto} alt="Current profile" /> : <CircleUserRound size={23} />}</span>
            <div className="profile-photo-copy">
              <strong>Profile photo</strong>
              <small>Take a photo or choose one from your device.</small>
              <label className="profile-photo-picker">
                <Camera size={15} /><span>{photoBusy ? 'Preparing photo…' : profilePhoto ? 'Change photo' : 'Take or choose photo'}</span>
                <input type="file" accept="image/*" capture="user" aria-label="Take or choose a profile photo" disabled={photoBusy} onChange={(event) => { void chooseProfilePhoto(event) }} />
              </label>
              {profilePhoto && <button className="remove-profile-photo" type="button" onClick={removeProfilePhoto}>Remove photo</button>}
            </div>
          </div>
          <p className="profile-photo-note">Profile photos are stored in this browser only; they are not uploaded or shared in this demo.</p>
          {photoMessage && <p className="photo-feedback" role="status">{photoMessage}</p>}
          <form onSubmit={(event) => { event.preventDefault(); onSaveProfile(draft); setSection(null) }}>
            <label>Full name<input required autoComplete="name" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
            <label>Email address<input type="email" autoComplete="email" value={draft.email} onChange={(event) => setDraft({ ...draft, email: event.target.value })} /></label>
            <label>Phone number<input type="tel" autoComplete="tel" value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} /></label>
            <button className="settings-primary" type="submit">Save details</button>
          </form>
        </>}
        {section === 'addresses' && <>
          <h2 id="settings-title">Saved addresses</h2>
          <p className="settings-intro">Addresses are stored only on this device. Add a useful label and location.</p>
          <form className="address-form" onSubmit={saveAddress}>
            <label>Address<input value={addressDraft} onChange={(event) => { setAddressDraft(event.target.value); setAddressMessage('') }} placeholder="Home · street or area, city" required /></label>
            <button className="settings-primary" type="submit">Save address</button>
          </form>
          {addressMessage && <p className={addressMessage.startsWith('Could not') ? 'storage-message' : 'address-saved-message'} role="status">{addressMessage}</p>}
          <div className="address-list">{savedAddresses.map((address) => <div className="address-item" key={address}><MapPin size={17} /><span>{address}</span><button aria-label={`Remove ${address}`} onClick={() => updateAddresses(savedAddresses.filter((saved) => saved !== address))}><Trash2 size={16} /></button></div>)}</div>
          {savedAddresses.length === 0 && <p className="settings-empty">No saved addresses yet.</p>}
        </>}
        {section === 'referral' && <>
          <h2 id="settings-title"><Users size={21} /> Refer a friend</h2>
          <p className="settings-intro">Share your referral code. When a friend completes their first repair, you earn a one-time 10% discount on your next repair. The reward expires 9 months after it is earned.</p>
          <div className="referral-code-card"><span>DEMO REFERRAL CODE</span><strong>{referralCode}</strong></div>
          <button className="settings-primary" onClick={() => void shareReferralInvite()}>Share referral invitation</button>
          {referralMessage && <p className="referral-message" role="status">{referralMessage}</p>}
          <p className="referral-demo-note">Referral tracking and discount redemption are not connected in this demo. A live booking service is needed to verify a completed referral and apply the reward.</p>
        </>}
        {section === 'payments' && <>
          <h2 id="settings-title"><CreditCard size={21} /> Payments dashboard</h2>
          <p className="settings-intro">In the selected direct-payment flow, customers pay the professional, not Kalahub.</p>
          <div className="payment-method-card"><strong>Cash on delivery</strong><span>Pay the professional after the repair.</span></div>
          <div className="payment-method-card"><strong>Online payment</strong><span>Pay through the professional’s hosted payment link. The professional records the payment reference.</span></div>
          <div className="payment-empty"><CreditCard size={22} /><strong>No payment records yet</strong><span>Payment history appears here once authenticated bookings are connected.</span></div>
          <p className="referral-demo-note">Kalahub does not collect, hold, or independently verify direct payments in this flow. Completion requires a worker photo and customer confirmation; unconfirmed jobs auto-confirm after 48 hours unless disputed.</p>
        </>}
        {section === 'help' && <>
          <h2 id="settings-title"><CircleHelp size={21} /> Help & support</h2>
          <p className="settings-intro">Quick answers for using Kalahub.</p>
          <details className="help-topic"><summary>How do I request a professional?</summary><p>Choose a professional from Explore, open their profile, and send a work request with the job details.</p></details>
          <details className="help-topic"><summary>How does live location work?</summary><p>Location permission is requested by your device. Sharing starts only when you turn it on for a job and can be stopped at any time.</p></details>
          <form onSubmit={openHelpEmail} className="help-form">
            <label>Describe your question<textarea required value={helpDraft} onChange={(event) => setHelpDraft(event.target.value)} placeholder="How can we help?" /></label>
            <button className="settings-primary" type="submit"><Mail size={16} /> Email support</button>
            <small>Opens your email app addressed to <a href={`mailto:${supportEmail}`}>{supportEmail}</a>. The message is sent only if you choose to send it.</small>
          </form>
        </>}
        {section === 'privacy' && <>
          <h2 id="settings-title">Privacy & safety</h2>
          <p className="settings-intro">Your profile details, profile photo and saved addresses stay in this browser on this device. Live location is opt-in and handled by your device’s location permission.</p>
          <div className="privacy-status"><ShieldCheck size={19} /><span>{gpsTracking ? 'Live location is currently enabled on Explore.' : 'Live location is not currently enabled on Explore.'}</span></div>
          <button className="settings-primary" onClick={() => { if (gpsTracking) onStopLocation(); else onExplore(); setSection(null) }}>
            {gpsTracking ? 'Stop live location' : 'Manage location on Explore'}
          </button>
          <a className="privacy-policy-link" href="/privacy.html">Read the Kalahub privacy notice</a>
        </>}
      </section>
    </div>}
  </>
}

function ProfessionalDashboard({
  profile,
  locationLabel,
  status,
  startCodeMessage,
  completionPhoto,
  review,
  onStatusChange,
  onAcceptRequest,
  onVerifyStartCode,
  onCompletionPhotoChange,
}: {
  profile: UserProfile
  locationLabel: string
  status: DemoJobStatus
  startCodeMessage: string
  completionPhoto: string
  review: DemoReview | null
  onStatusChange: (status: DemoJobStatus) => void
  onAcceptRequest: () => void
  onVerifyStartCode: (code: string) => void
  onCompletionPhotoChange: (photo: string) => void
}) {
  const [available, setAvailable] = useState(true)
  const [workspaceView, setWorkspaceView] = useState<'overview' | 'requests' | 'profile' | 'messages'>('overview')
  const [photoMessage, setPhotoMessage] = useState('')
  const [photoBusy, setPhotoBusy] = useState(false)
  const [startCodeInput, setStartCodeInput] = useState('')
  const [trackingCode, setTrackingCode] = useState('')
  const [sharingLocation, setSharingLocation] = useState(false)
  const [trackingStatus, setTrackingStatus] = useState('')
  const [gpsStatus, setGpsStatus] = useState('')
  const [myPosition, setMyPosition] = useState<LocationPoint | null>(null)
  const [customerPosition, setCustomerPosition] = useState<LocationPoint | null>(null)
  const [incomingRequest, setIncomingRequest] = useState<WorkRequest | null>(null)
  const [incomingRequestPopupOpen, setIncomingRequestPopupOpen] = useState(false)
  const [incomingRequestBusy, setIncomingRequestBusy] = useState(false)
  const [incomingRequestError, setIncomingRequestError] = useState('')
  const socketRef = useRef<WebSocket | null>(null)
  const latestPosition = useRef<LocationPoint | null>(null)
  const seenRequestId = useRef('')

  useEffect(() => {
    let active = true
    const refreshRequest = async () => {
      try {
        const response = await fetch('/api/work-requests/pending')
        const result = await response.json() as { request?: WorkRequest | null; error?: string }
        if (!response.ok) throw new Error(result.error ?? 'Could not load the incoming work request.')
        if (!active) return
        const request = result.request ?? null
        setIncomingRequest(request)
        if (request && seenRequestId.current !== request.id) {
          seenRequestId.current = request.id
          setIncomingRequestPopupOpen(true)
        }
      } catch (error) {
        if (active) setIncomingRequestError(error instanceof Error ? error.message : 'Could not load the incoming work request.')
      }
    }
    void refreshRequest()
    const interval = window.setInterval(() => { void refreshRequest() }, 5000)
    return () => {
      active = false
      window.clearInterval(interval)
    }
  }, [])

  const respondToIncomingRequest = async (action: 'accept' | 'decline') => {
    if (!incomingRequest) return
    setIncomingRequestBusy(true)
    setIncomingRequestError('')
    try {
      const response = await fetch(`/api/work-requests/${encodeURIComponent(incomingRequest.id)}/${action}`, { method: 'POST' })
      const result = await response.json() as { request?: WorkRequest; error?: string }
      if (!response.ok || !result.request) throw new Error(result.error ?? 'Could not update the work request.')
      setIncomingRequest(result.request)
      setIncomingRequestPopupOpen(false)
      if (action === 'accept') onAcceptRequest()
      else onStatusChange('Declined')
    } catch (error) {
      console.error('Could not update the work request.', error)
      setIncomingRequestError(error instanceof Error ? error.message : 'Could not update the work request.')
    } finally {
      setIncomingRequestBusy(false)
    }
  }

  useLiveGps(sharingLocation && status === 'In progress' && Boolean(trackingCode), (point) => {
    latestPosition.current = point
    setMyPosition(point)
    setGpsStatus('GPS location is updating.')
    sendLocation(socketRef.current, point)
    if (supabase) {
      void supabase.rpc('update_worker_location', {
        p_latitude: point.latitude,
        p_longitude: point.longitude,
        p_location_label: locationLabel,
      }).then(({ error }) => {
        if (error) setTrackingStatus(`GPS is updating, but the public worker location could not be saved: ${error.message}`)
      })
    }
  }, setGpsStatus)

  useEffect(() => {
    if (!trackingCode || !sharingLocation) return
    const socket = new WebSocket(trackingSocketUrl(trackingCode, 'professional'))
    socketRef.current = socket

    socket.onopen = () => {
      setTrackingStatus('Live GPS is on. Share the code with the customer.')
      if (latestPosition.current) sendLocation(socket, latestPosition.current)
    }
    socket.onmessage = (event) => {
      let message: TrackingMessage
      try {
        message = JSON.parse(String(event.data)) as TrackingMessage
      } catch {
        setTrackingStatus('Received an unreadable tracking update.')
        return
      }
      if (message.type === 'connected') {
        setTrackingStatus(message.peerConnected ? 'Customer connected. Live tracking is active.' : 'Live GPS is on. Share the code with the customer.')
      }
      if (message.type === 'error') setTrackingStatus(message.message ?? 'The tracking service rejected an update.')
      if (message.type === 'peer-connected') setTrackingStatus('Customer connected. Live tracking is active.')
      if (message.type === 'peer-disconnected') setTrackingStatus('Customer disconnected from live tracking.')
      if (message.role === 'customer') {
        const point = receivedLocation(message)
        if (point) setCustomerPosition(point)
      }
    }
    socket.onerror = () => setTrackingStatus('Could not connect to live tracking. Check your connection.')
    socket.onclose = () => {
      if (socketRef.current === socket) socketRef.current = null
      if (sharingLocation) setTrackingStatus('Live tracking disconnected.')
    }

    return () => {
      if (socketRef.current === socket) socketRef.current = null
      if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) socket.close()
    }
  }, [sharingLocation, trackingCode])

  const startSharing = async () => {
    setTrackingStatus('Preparing a private tracking session…')
    setGpsStatus('Waiting for GPS permission and the first fix…')
    try {
      const response = await fetch('/api/tracking-sessions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jobId: demoJobId, accepted: status === 'In progress' }),
      })
      const result = await response.json() as { code?: string; error?: string }
      if (!response.ok || !result.code) throw new Error(result.error ?? 'Could not create the tracking session.')
      setMyPosition(null)
      setCustomerPosition(null)
      latestPosition.current = null
      setTrackingStatus('Connecting to the customer…')
      setTrackingCode(result.code)
      setSharingLocation(true)
    } catch (error) {
      setTrackingStatus(error instanceof Error ? error.message : 'Could not start live sharing.')
    }
  }

  const stopSharing = async () => {
    const code = trackingCode
    setSharingLocation(false)
    setTrackingCode('')
    setMyPosition(null)
    setCustomerPosition(null)
    latestPosition.current = null
    setTrackingStatus('Live location sharing stopped.')
    setGpsStatus('')
    if (!code) return
    try {
      const response = await fetch(`/api/tracking-sessions/${encodeURIComponent(code)}`, { method: 'DELETE' })
      if (!response.ok) {
        const result = await response.json() as { error?: string }
        setTrackingStatus(result.error ?? 'Stopped on this device, but could not close the relay session.')
      }
    } catch {
      setTrackingStatus('Stopped on this device. The relay session will expire automatically.')
    }
  }

  const copyTrackingCode = async () => {
    try {
      await navigator.clipboard.writeText(trackingCode)
      setTrackingStatus('Tracking code copied. Send it privately to the customer.')
    } catch {
      setTrackingStatus('Copy was blocked. Select and share the code manually.')
    }
  }

  const chooseCompletionPhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file) return
    setPhotoBusy(true)
    setPhotoMessage('')
    try {
      onCompletionPhotoChange(await optimizePhoto(file))
      setPhotoMessage('Photo ready. Submit it when you are satisfied with the preview.')
    } catch (error) {
      console.error('Could not prepare the completion photo.', error)
      setPhotoMessage(error instanceof Error ? error.message : 'Could not prepare this photo.')
    } finally {
      input.value = ''
      setPhotoBusy(false)
    }
  }
  const submitCompletionPhoto = () => {
    if (status !== 'In progress') return
    if (!completionPhoto) {
      setPhotoMessage('Take or choose a completion photo before submitting.')
      return
    }
    if (trackingCode) void stopSharing()
    onStatusChange('Awaiting customer')
    setPhotoMessage('')
  }

  return (
    <>
      {incomingRequestPopupOpen && incomingRequest && (
        <div className="modal-backdrop receiver-request-backdrop" role="presentation" onMouseDown={() => setIncomingRequestPopupOpen(false)}>
          <section className="receiver-request-sheet" role="dialog" aria-modal="true" aria-labelledby="incoming-request-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="receiver-request-accent"><span><Zap size={18} /> NEW WORK REQUEST</span><button aria-label="Close incoming request" onClick={() => setIncomingRequestPopupOpen(false)}><X size={19} /></button></div>
            <div className="receiver-request-heading"><div><small>Customer needs help nearby</small><h2 id="incoming-request-title">Accept this work?</h2></div><span className="receiver-request-live"><i /> LIVE</span></div>
            <div className="receiver-request-fields">
              <div className="receiver-request-field receiver-request-field-wide"><small>Work description</small><p>{incomingRequest.workDescription}</p></div>
              <div className="receiver-request-field"><small>Preferred date</small><strong>{formatPreferredDate(incomingRequest.preferredDate)}</strong></div>
              <div className="receiver-request-field"><small>Budget range</small><strong>{incomingRequest.budgetRange}</strong></div>
              <div className="receiver-request-field receiver-request-field-wide"><small>Repair location</small><strong><MapPin size={15} /> {incomingRequest.serviceAddress}</strong></div>
            </div>
            {incomingRequestError && <p className="tracking-error" role="alert">{incomingRequestError}</p>}
            <div className="receiver-request-actions">
              <button type="button" className="receiver-request-decline" disabled={incomingRequestBusy} onClick={() => { void respondToIncomingRequest('decline') }}>Decline</button>
              <button type="button" className="receiver-request-accept" disabled={incomingRequestBusy} onClick={() => { void respondToIncomingRequest('accept') }}>{incomingRequestBusy ? 'Updating…' : 'Accept work'}</button>
            </div>
          </section>
        </div>
      )}
      <main className="dashboard-page">
      <aside className="dashboard-sidebar">
        <button className={workspaceView === 'overview' ? 'selected' : ''} aria-pressed={workspaceView === 'overview'} onClick={() => setWorkspaceView('overview')}><Compass size={18} /> Overview</button>
        <button className={workspaceView === 'requests' ? 'selected' : ''} aria-pressed={workspaceView === 'requests'} onClick={() => setWorkspaceView('requests')}><BriefcaseBusiness size={18} /> Requests <span>{status === 'Pending' || status === 'Clarification requested' ? 1 : 0}</span></button>
        <button className={workspaceView === 'profile' ? 'selected' : ''} aria-pressed={workspaceView === 'profile'} onClick={() => setWorkspaceView('profile')}><CircleUserRound size={18} /> My profile</button>
        <button className={workspaceView === 'messages' ? 'selected' : ''} aria-pressed={workspaceView === 'messages'} onClick={() => setWorkspaceView('messages')}><MessageCircle size={18} /> Messages</button>
      </aside>
      <section className="dashboard-content">
        <div className="dashboard-heading"><div><span>PROFESSIONAL WORKSPACE · DEMO</span><h1>{workspaceView === 'profile' ? 'My profile' : workspaceView === 'messages' ? 'Messages' : workspaceView === 'requests' ? 'Work requests' : `Good morning, ${profile.name.split(' ')[0]}`}</h1></div>{workspaceView !== 'profile' && workspaceView !== 'messages' && <button className={available ? 'availability' : 'availability unavailable'} aria-pressed={available} onClick={() => setAvailable((value) => !value)}><span></span>{available ? 'Available' : 'Unavailable'}</button>}</div>
        {workspaceView === 'overview' && <div className="stats-grid">
          <div><small>New requests</small><strong>3</strong><span>2 today</span></div>
          <div><small>Active jobs</small><strong>2</strong><span>On schedule</span></div>
          <div><small>Completed</small><strong>86</strong><span>Excellent history</span></div>
          <div><small>Rating</small><strong>4.9</strong><span><Star size={12} fill="currentColor" /> From 42 reviews</span></div>
        </div>}
        {(workspaceView === 'overview' || workspaceView === 'requests') && <div className="request-panel">
          <div className="panel-heading"><h2>Latest work request</h2><span>Just now</span></div>
          <div className="request-detail"><span className="customer-avatar">{incomingRequest ? 'NEW' : 'PS'}</span><div><h3>{incomingRequest ? 'Customer work request' : 'Priya S.'}</h3><p><MapPin size={14} /> {incomingRequest?.serviceAddress ?? 'Avinashi Road · 4 km away'}</p></div><span className="status-button" aria-label={`Request status: ${status}`}>{status}</span></div>
          <div className="request-description"><small>REQUIRED WORK</small><p>{incomingRequest?.workDescription ?? 'Restore an antique wooden door damaged by moisture. The original carving must be preserved.'}</p></div>
          <div className="job-meta"><span><Clock3 size={16} /> Preferred: {incomingRequest ? formatPreferredDate(incomingRequest.preferredDate) : '18 Dec, 10:30 AM'}</span><span><BriefcaseBusiness size={16} /> Budget: {incomingRequest?.budgetRange ?? '₹2,000–₹4,000'}</span></div>
          {status === 'Pending' || status === 'Clarification requested'
            ? <><div className="request-actions"><button className="outline" onClick={() => onStatusChange('Clarification requested')}>Ask a question</button><button className="decline" onClick={() => onStatusChange('Declined')}>Decline</button><button className="accept" onClick={onAcceptRequest}>Accept request</button></div>{startCodeMessage && <p className="tracking-error" role="alert">{startCodeMessage}</p>}</>
            : <p className="request-result" role="status">{status === 'Accepted' ? 'Request accepted. Ask the customer for their one-time start code.' : status === 'In progress' ? 'The start code was verified. You can now begin work and share live location.' : status === 'Awaiting customer' ? 'Completion photo submitted. Waiting for the customer to confirm and rate the work.' : status === 'Completed' ? 'The customer confirmed the repair.' : 'Demo request declined.'}</p>}
        </div>}
        {(workspaceView === 'overview' || workspaceView === 'requests') && status === 'Accepted' && <section className="job-start-code-card worker-code-entry" aria-labelledby="worker-start-code-title">
          <div><span>BEFORE WORK</span><h2 id="worker-start-code-title">Verify customer’s one-time code</h2></div>
          <p>Ask the customer for the 4-digit code shown in their Requests page. The code expires after 15 minutes.</p>
          <label className="job-code-input-label">4-digit job code<input inputMode="numeric" autoComplete="one-time-code" maxLength={4} value={startCodeInput} onChange={(event) => setStartCodeInput(event.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="0000" /></label>
          {startCodeMessage && <p className="tracking-error" role="status">{startCodeMessage}</p>}
          <button className="send-request" type="button" disabled={startCodeInput.length !== 4} onClick={() => onVerifyStartCode(startCodeInput)}>Verify code &amp; start work</button>
          <small>Demo only: verification is local to this browser. Live jobs require the server-side verification service.</small>
        </section>}
        {(workspaceView === 'overview' || workspaceView === 'requests') && ['In progress', 'Awaiting customer', 'Completed'].includes(status) && <section className="completion-work-panel" aria-labelledby="worker-completion-title">
          <div className="completion-work-heading"><div><span>AFTER WORK</span><h2 id="worker-completion-title">Completion photo &amp; confirmation</h2></div><span className={`completion-status ${status === 'Completed' ? 'is-completed' : ''}`}>{status === 'Completed' ? 'Completed' : status === 'Awaiting customer' ? 'Awaiting customer' : 'Action needed'}</span></div>
          <ol className="completion-steps">
            <li className="step-done"><span>1</span>Finish repair</li>
            <li className={status === 'In progress' ? 'step-current' : 'step-done'}><span>2</span>Post photo</li>
            <li className={status === 'Completed' ? 'step-done' : status === 'Awaiting customer' ? 'step-current' : ''}><span>3</span>Customer confirms &amp; rates</li>
          </ol>
          {completionPhoto ? <img className="completion-work-photo" src={completionPhoto} alt="Preview of the finished repair" /> : <div className="completion-photo-empty"><Camera size={24} /><strong>Add a clear photo of the finished work</strong><span>The customer will review this photo before confirming the repair.</span></div>}
          {status === 'In progress' && <>
            <label className="completion-photo-picker">
              <Camera size={16} /><span>{photoBusy ? 'Preparing photo…' : completionPhoto ? 'Replace completion photo' : 'Take or choose completion photo'}</span>
              <input type="file" accept="image/*" capture="environment" aria-label="Take or choose a completion photo" disabled={photoBusy} onChange={(event) => { void chooseCompletionPhoto(event) }} />
            </label>
            {photoMessage && <p className="photo-feedback" role="status">{photoMessage}</p>}
            <button className="send-request" type="button" disabled={!completionPhoto || photoBusy} onClick={submitCompletionPhoto}>Submit photo for customer review</button>
            <small className="completion-demo-note">Demo only: the photo stays in this browser session; it is not uploaded.</small>
          </>}
          {status === 'Awaiting customer' && <div className="completion-waiting" role="status"><Clock3 size={18} /><span>Photo sent for review. The customer can now confirm the repair and leave a 1–5 star rating.</span></div>}
          {status === 'Completed' && review && <div className="review-success" role="status"><div className="review-stars" aria-label={`${review.rating} out of 5 stars`}>{Array.from({ length: 5 }, (_, index) => <Star key={index} size={19} fill={index < review.rating ? 'currentColor' : 'none'} />)}</div><strong>Customer confirmed the repair</strong>{review.comment && <p>{review.comment}</p>}</div>}
        </section>}
        {workspaceView === 'profile' && <section className="request-panel profile-summary">
          <h2>{profile.name}</h2><p>{profile.email || 'No email added'}</p><p>{profile.phone || 'No phone number added'}</p>
          <small>These details are saved on this device only. Account profiles are not connected in this demo.</small>
        </section>}
        {workspaceView === 'messages' && <section className="request-panel workspace-empty">
          <h2>No messages yet</h2><p>Customer messaging is not connected in this demo workspace.</p>
          <a href={`mailto:${supportEmail}`}>Contact Kalahub support</a>
        </section>}
        {(workspaceView === 'overview' || workspaceView === 'requests') && status === 'In progress' && (
          <div className="live-share-panel">
            <div className="live-share-heading"><span className="live-dot"></span><div><h2>Live location sharing</h2><p>Share your GPS only for this accepted job.</p></div></div>
            {!trackingCode ? (
              <>
                <button className="send-request start-sharing-button" onClick={() => void startSharing()}>Start sharing my live location</button>
                {trackingStatus && <p className="tracking-status-text">{trackingStatus}</p>}
              </>
            ) : (
              <>
                <div className="tracking-code-card"><span>PRIVATE CUSTOMER CODE</span><strong>{trackingCode}</strong><button onClick={() => void copyTrackingCode()}>Copy code</button></div>
                <p className="tracking-status-text">{trackingStatus}{gpsStatus ? ` · ${gpsStatus}` : ''}</p>
                <LiveTrackingMap customerPosition={customerPosition} professionalPosition={myPosition} />
                <button className="stop-sharing-button" onClick={() => void stopSharing()}>Stop sharing location</button>
              </>
            )}
            <p className="tracking-security-note"><ShieldCheck size={14} /> Anyone with this code can see this session’s live location. Share it only with the customer.</p>
          </div>
        )}
      </section>
      </main>
    </>
  )
}

function AdminDashboard() {
  type AdminTab = 'overview' | 'professionals' | 'customers' | 'requests' | 'verification'
  type VerificationRow = { initials: string; name: string; skill: string; status: string; date: string }
  const [activeTab, setActiveTab] = useState<AdminTab>('overview')
  const [verificationRows, setVerificationRows] = useState<VerificationRow[]>([
    { initials: 'MS', name: 'Muthu Selvam', skill: 'Bell maker', status: 'Submitted', date: 'Today' },
    { initials: 'KR', name: 'Kavitha Ravi', skill: 'Illustrator', status: 'Under review', date: 'Yesterday' },
    { initials: 'DP', name: 'Dinesh Pandian', skill: 'Welding specialist', status: 'Submitted', date: '12 Dec' },
  ])
  const navigation: { id: AdminTab; label: string; icon: LucideIcon }[] = [
    { id: 'overview', label: 'Overview', icon: Compass },
    { id: 'professionals', label: 'Professionals', icon: Users },
    { id: 'customers', label: 'Customers', icon: CircleUserRound },
    { id: 'requests', label: 'Requests', icon: BriefcaseBusiness },
    { id: 'verification', label: 'Verification', icon: ShieldCheck },
  ]
  const titles: Record<AdminTab, string> = {
    overview: 'Platform overview',
    professionals: 'Professionals',
    customers: 'Customers',
    requests: 'Requests',
    verification: 'Verification queue',
  }
  const updateVerificationStatus = (name: string) => {
    setVerificationRows((current) => current.map((row) => row.name === name
      ? { ...row, status: row.status === 'Submitted' ? 'Under review' : row.status === 'Under review' ? 'Approved' : row.status }
      : row))
  }
  const exportReport = () => {
    const records = [
      ['Name', 'Skill', 'Status', 'Submitted'],
      ...verificationRows.map((row) => [row.name, row.skill, row.status, row.date]),
    ]
    const csv = records.map((record) => record.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'kalahub-demo-verification-report.csv'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <main className="dashboard-page admin-page">
      <aside className="dashboard-sidebar" aria-label="Administration navigation">
        {navigation.map(({ id, label, icon: Icon }) => <button key={id} className={activeTab === id ? 'selected' : ''} aria-pressed={activeTab === id} onClick={() => setActiveTab(id)}><Icon size={18} /> {label}</button>)}
      </aside>
      <section className="dashboard-content">
        <div className="dashboard-heading"><div><span>ADMINISTRATION · DEMO DATA</span><h1>{titles[activeTab]}</h1></div><button className="export-button" onClick={exportReport}>Export report</button></div>
        {activeTab === 'overview' && <div className="stats-grid">
          <div><small>Professionals</small><strong>240</strong><span>18 awaiting review</span></div>
          <div><small>Customers</small><strong>1,284</strong><span>+42 this week</span></div>
          <div><small>Active requests</small><strong>67</strong><span>12 need attention</span></div>
          <div><small>Completed jobs</small><strong>892</strong><span>96.4% success rate</span></div>
        </div>}
        {activeTab === 'professionals' && <div className="admin-table">
          <div className="panel-heading"><h2>Sample professionals</h2></div>
          {professionals.map((person) => <div className="table-row" key={person.id}><span className="customer-avatar">{person.initials}</span><div><strong>{person.name}</strong><small>{person.skill}</small></div><span className="table-status">Verified demo</span><small>{person.area}</small><span /></div>)}
        </div>}
        {(activeTab === 'customers' || activeTab === 'requests') && <div className="admin-table workspace-empty">
          <h2>{activeTab === 'customers' ? 'Customer data is not connected' : 'Booking data is not connected'}</h2>
          <p>This workspace currently displays sample figures only. Connect an authenticated service before using it for live customer or booking management.</p>
        </div>}
        {(activeTab === 'overview' || activeTab === 'verification') && <div className="admin-table">
          <div className="panel-heading"><h2>{activeTab === 'overview' ? 'Recent verification requests' : 'Verification queue'}</h2>{activeTab === 'overview' && <button onClick={() => setActiveTab('verification')}>View all</button>}</div>
          {(activeTab === 'overview' ? verificationRows.slice(0, 2) : verificationRows).map((row) => (
            <div className="table-row" key={row.name}><span className="customer-avatar">{row.initials}</span><div><strong>{row.name}</strong><small>{row.skill}</small></div><span className={`table-status ${row.status.toLowerCase().replace(' ', '-')}`}>{row.status}</span><small>{row.date}</small><button aria-label={`${row.status === 'Submitted' ? 'Review' : 'Advance'} ${row.name}`} disabled={row.status === 'Approved'} onClick={() => updateVerificationStatus(row.name)}>{row.status === 'Submitted' ? 'Review' : row.status === 'Under review' ? 'Approve' : 'Approved'}</button></div>
          ))}
          <p className="dashboard-note">Demo data only. Changes are temporary and are not saved to a server.</p>
        </div>}
      </section>
    </main>
  )
}

export default App
