import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth'
import { authLanguages, authText } from './authLocalization'
import type { AuthLanguage } from './authLocalization'
import { authConfigurationError, getFirebaseAuth, supabase } from './auth'
import type { AuthUserInfo } from './auth'
import type { User } from 'firebase/auth'
import App from './App'

export default function AuthGate() {
  const [authUser, setAuthUser] = useState<AuthUserInfo | null>(null)
  const [checkingAuth, setCheckingAuth] = useState(!authConfigurationError)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [createAccount, setCreateAccount] = useState(false)
  const [language, setLanguage] = useState<AuthLanguage>(() => {
    const saved = localStorage.getItem('kalahub.auth.language')
    return authLanguages.some((item) => item.code === saved) ? saved as AuthLanguage : 'en'
  })
  const [submitting, setSubmitting] = useState(false)
  const authCompletedRef = useRef(false)
  const text = authText(language)

  const completeFirebaseAuth = (user: User) => {
    authCompletedRef.current = true
    setAuthUser({
      email: user.email ?? '',
      displayName: user.displayName ?? user.email?.split('@')[0] ?? 'Kalahub user',
    })
    setCheckingAuth(false)
  }

  useEffect(() => {
    if (authConfigurationError) {
      return
    }
    let active = true
    const unsubscribe = onAuthStateChanged(getFirebaseAuth(), async (user) => {
      if (!active) return
      if (!user) {
        if (authCompletedRef.current) return
        setAuthUser(null)
        setCheckingAuth(false)
        return
      }
      try {
        if (!active) return
        setAuthUser({
          email: user.email ?? '',
          displayName: user.displayName ?? user.email?.split('@')[0] ?? 'Kalahub user',
        })
        setCheckingAuth(false)
      } catch (error) {
        if (!active) return
        console.warn('Kalahub authentication state could not be read.', error)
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
    try {
      await action()
    } catch (error) {
      console.error('Kalahub authentication failed.', error)
    } finally {
      setSubmitting(false)
    }
  }

  const googleSignIn = () => authenticate(async () => {
    const credential = await signInWithPopup(getFirebaseAuth(), new GoogleAuthProvider())
    completeFirebaseAuth(credential.user)
  })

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
      completeFirebaseAuth(credential.user)
    })
  }

  const signOutUser = async () => {
    authCompletedRef.current = false
    try {
      await signOut(getFirebaseAuth())
      await supabase?.auth.signOut()
    } catch (error) {
      console.error('Kalahub sign-out failed.', error)
    }
  }

  if (checkingAuth) {
    return <main className="auth-page"><section className="auth-card"><span className="auth-loader" />Loading secure account…</section></main>
  }
  // eslint-disable-next-line react-hooks/refs -- The sign-out callback resets the auth race guard.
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
        <div className="auth-heading"><small>{text.welcome}</small><h1>{createAccount ? text.create : 'Login with email'}</h1><p>Use your email and password to continue.</p></div>
            <form onSubmit={emailSignIn}>
              <label>{text.email}<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
              <label>{text.password}<div className="auth-password-input"><input type={showPassword ? 'text' : 'password'} autoComplete={createAccount ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} minLength={6} required /><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? 'Hide' : 'Show'}</button></div></label>
              <button className="auth-submit" type="submit" disabled={submitting || Boolean(authConfigurationError)}>{submitting ? 'Please wait…' : createAccount ? text.create : text.signIn}</button>
            </form>
            <button className="auth-switch" type="button" onClick={() => setCreateAccount((value) => !value)}>{createAccount ? text.existingAccount : text.newAccount}</button>
            <div className="auth-divider"><span>{text.or}</span></div>
            <button className="auth-google" type="button" disabled={submitting || Boolean(authConfigurationError)} onClick={googleSignIn}><span className="google-mark">G</span>{text.google}</button>
        <small className="auth-footnote">Secure account access and protected booking data</small>
      </section>
    </main>
  )
}
