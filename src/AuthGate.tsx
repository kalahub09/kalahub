import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  RecaptchaVerifier,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth'
import type { ConfirmationResult } from 'firebase/auth'
import { parsePhoneNumberFromString } from 'libphonenumber-js'
import type { CountryCode } from 'libphonenumber-js'
import { authCountries, authLanguages, authText } from './authLocalization'
import type { AuthLanguage } from './authLocalization'
import { authConfigurationError, getFirebaseAuth, supabase, syncSupabaseSession } from './auth'
import type { AuthUserInfo } from './auth'
import App from './App'

function authErrorMessage(error: unknown) {
  if (error instanceof Error) {
    if (/firebase|supabase|auth\/|row level security/i.test(error.message)) {
      return 'Sign-in could not be completed. Please try again.'
    }
    return error.message
  }
  return 'Authentication failed. Please try again.'
}

export default function AuthGate() {
  const [authUser, setAuthUser] = useState<AuthUserInfo | null>(null)
  const [checkingAuth, setCheckingAuth] = useState(!authConfigurationError)
  const [authError, setAuthError] = useState(authConfigurationError)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [createAccount, setCreateAccount] = useState(false)
  const [authMode, setAuthMode] = useState<'phone' | 'email'>('phone')
  const [language, setLanguage] = useState<AuthLanguage>(() => {
    const saved = localStorage.getItem('kalahub.auth.language')
    return authLanguages.some((item) => item.code === saved) ? saved as AuthLanguage : 'en'
  })
  const [countryCode, setCountryCode] = useState('IN')
  const [phone, setPhone] = useState('')
  const [otp, setOtp] = useState('')
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const recaptchaVerifier = useRef<RecaptchaVerifier | null>(null)
  const text = authText(language)

  useEffect(() => {
    if (authConfigurationError) {
      return
    }
    let active = true
    const unsubscribe = onAuthStateChanged(getFirebaseAuth(), async (user) => {
      if (!active) return
      if (!user) {
        setAuthUser(null)
        setCheckingAuth(false)
        return
      }
      try {
        const idToken = await user.getIdToken()
        await syncSupabaseSession(idToken)
        if (!active) return
        setAuthUser({
          email: user.email ?? '',
          displayName: user.displayName ?? user.email?.split('@')[0] ?? 'Kalahub user',
        })
        setAuthError('')
      } catch (error) {
        if (!active) return
        setAuthError(authErrorMessage(error))
        await signOut(getFirebaseAuth())
      } finally {
        if (active) setCheckingAuth(false)
      }
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  const authenticate = async (action: () => Promise<unknown>) => {
    setSubmitting(true)
    setAuthError('')
    try {
      await action()
    } catch (error) {
      setAuthError(authErrorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  const googleSignIn = () => authenticate(async () => {
    await signInWithPopup(getFirebaseAuth(), new GoogleAuthProvider())
  })

  const sendPhoneOtp = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void authenticate(async () => {
      const parsed = parsePhoneNumberFromString(phone, countryCode as CountryCode)
      if (!parsed?.isValid()) throw new Error('Enter a valid mobile number for the selected country.')
      const normalized = parsed.number
      if (!recaptchaVerifier.current) {
        recaptchaVerifier.current = new RecaptchaVerifier(getFirebaseAuth(), 'auth-recaptcha', {
          size: 'invisible',
        })
      }
      const confirmation = await signInWithPhoneNumber(getFirebaseAuth(), normalized, recaptchaVerifier.current)
      setConfirmationResult(confirmation)
      setOtp('')
    })
  }

  const verifyPhoneOtp = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void authenticate(async () => {
      if (!confirmationResult) throw new Error('Request a new OTP and try again.')
      if (!/^\d{6}$/.test(otp)) throw new Error('Enter the 6-digit OTP.')
      await confirmationResult.confirm(otp)
    })
  }

  const emailSignIn = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void authenticate(async () => {
      const firebaseAuth = getFirebaseAuth()
      const credential = createAccount
        ? await createUserWithEmailAndPassword(firebaseAuth, email.trim(), password)
        : await signInWithEmailAndPassword(firebaseAuth, email.trim(), password)
      if (createAccount && !credential.user.displayName) {
        await updateProfile(credential.user, { displayName: email.trim().split('@')[0] })
      }
    })
  }

  const signOutUser = async () => {
    setAuthError('')
    try {
      await signOut(getFirebaseAuth())
      await supabase?.auth.signOut()
    } catch (error) {
      setAuthError(authErrorMessage(error))
    }
  }

  if (checkingAuth) {
    return <main className="auth-page"><section className="auth-card"><span className="auth-loader" />Loading secure account…</section></main>
  }
  if (authUser) return <App authUser={authUser} onSignOut={() => { void signOutUser() }} />

  return (
    <main className="auth-page">
      <section className="auth-hero">
        <div className="auth-brand"><span>K</span><div><strong>kalahub</strong><small>Good work, close by.</small></div></div>
        <div className="auth-hero-copy"><small>LOCAL SERVICES, SIMPLIFIED</small><h1>Trusted skilled workers at your doorstep.</h1><p>Discover nearby professionals, share your booking details, and track only the worker you booked.</p></div>
        <div className="auth-trust"><span>✓</span><p><strong>Verified professionals</strong><small>Secure sign-in and protected bookings.</small></p></div>
      </section>
      <section className="auth-card">
        <label className="auth-language"><span>{text.language}</span><select value={language} onChange={(event) => {
          const next = event.target.value as AuthLanguage
          setLanguage(next)
          localStorage.setItem('kalahub.auth.language', next)
        }}>{authLanguages.map((item) => <option key={item.code} value={item.code}>{item.label}</option>)}</select></label>
        <div className="auth-heading"><small>{confirmationResult ? 'VERIFY MOBILE' : text.welcome}</small><h1>{confirmationResult ? text.verify : authMode === 'email' ? createAccount ? text.create : 'Login with email' : text.login}</h1><p>{confirmationResult ? `${text.verifyPrompt} ${phone}.` : authMode === 'email' ? 'Use your email and password to continue.' : text.phonePrompt}</p></div>
        {confirmationResult ? (
          <form onSubmit={verifyPhoneOtp}>
            <label>{text.otp}<input className="auth-otp-input" type="text" inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))} maxLength={6} required /></label>
            {authError && <p className="auth-error" role="alert">{authError}</p>}
            <button className="auth-submit" type="submit" disabled={submitting || Boolean(authConfigurationError)}>{submitting ? 'Verifying…' : text.verifyOtp}</button>
            <button className="auth-switch" type="button" onClick={() => { setConfirmationResult(null); setOtp(''); setAuthError('') }}>{text.changeNumber}</button>
          </form>
        ) : authMode === 'phone' ? (
          <>
            <form onSubmit={sendPhoneOtp}>
              <label>{text.mobile}<div className="auth-phone-input"><select aria-label="Country calling code" value={countryCode} onChange={(event) => setCountryCode(event.target.value)}>{authCountries.map((country) => <option key={country.code} value={country.code}>{country.name} (+{country.callingCode})</option>)}</select><input type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="98765 43210" required /></div></label>
              {authError && <p className="auth-error" role="alert">{authError}</p>}
              <button className="auth-submit" type="submit" disabled={submitting || Boolean(authConfigurationError)}>{submitting ? 'Sending OTP…' : text.getOtp}</button>
            </form>
            <div className="auth-divider"><span>{text.or}</span></div>
            <button className="auth-google" type="button" disabled={submitting || Boolean(authConfigurationError)} onClick={googleSignIn}><span className="google-mark">G</span>{text.google}</button>
            <button className="auth-switch" type="button" onClick={() => { setAuthMode('email'); setAuthError('') }}>{text.emailInstead}</button>
          </>
        ) : (
          <>
            <form onSubmit={emailSignIn}>
              <label>{text.email}<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
              <label>{text.password}<input type="password" autoComplete={createAccount ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} minLength={6} required /></label>
              {authError && <p className="auth-error" role="alert">{authError}</p>}
              <button className="auth-submit" type="submit" disabled={submitting || Boolean(authConfigurationError)}>{submitting ? 'Please wait…' : createAccount ? text.create : text.signIn}</button>
            </form>
            <button className="auth-switch" type="button" onClick={() => { setCreateAccount((value) => !value); setAuthError('') }}>{createAccount ? text.existingAccount : text.newAccount}</button>
            <button className="auth-switch" type="button" onClick={() => { setAuthMode('phone'); setAuthError('') }}>Use mobile OTP instead</button>
          </>
        )}
        <div id="auth-recaptcha" hidden aria-hidden="true" />
        <small className="auth-footnote">Secure account access and protected booking data</small>
      </section>
    </main>
  )
}
