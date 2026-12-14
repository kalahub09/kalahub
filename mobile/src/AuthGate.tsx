import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Google from 'expo-auth-session/providers/google'
import { ResponseType } from 'expo-auth-session'
import * as WebBrowser from 'expo-web-browser'
import {
  ActivityIndicator,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { authLanguages, authText } from './authLocalization'
import type { AuthLanguage } from './authLocalization'
import {
  authConfigurationError,
  googleAuthAvailable,
  getFirebaseAuth,
  googleClientIds,
  supabase,
} from './auth'
import type { AuthUserInfo } from './auth'
import type { User } from 'firebase/auth'

WebBrowser.maybeCompleteAuthSession()

export default function MobileAuthGate({
  children,
}: {
  children: (authUser: AuthUserInfo, onSignOut: () => void) => ReactNode
}) {
  const [authUser, setAuthUser] = useState<AuthUserInfo | null>(null)
  const [checkingAuth, setCheckingAuth] = useState(!authConfigurationError)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [createAccount, setCreateAccount] = useState(false)
  const [language, setLanguage] = useState<AuthLanguage>('en')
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
  const [request, response, promptAsync] = Google.useAuthRequest({
    responseType: ResponseType.IdToken,
    ...googleClientIds,
    selectAccount: true,
  })

  useEffect(() => {
    void AsyncStorage.getItem('kalahub.auth.language').then((saved) => {
      if (authLanguages.some((item) => item.code === saved)) setLanguage(saved as AuthLanguage)
    })
  }, [])

  useEffect(() => {
    if (authConfigurationError) return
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

  useEffect(() => {
    if (response?.type !== 'success') return
    void (async () => {
      const idToken = response.authentication?.idToken
      if (!idToken) {
        console.error('Google did not return an identity token.')
        return
      }
      setSubmitting(true)
      const credential = GoogleAuthProvider.credential(idToken, response.authentication?.accessToken)
      try {
        const result = await signInWithCredential(getFirebaseAuth(), credential)
        completeFirebaseAuth(result.user)
      } catch (error) {
        console.error('Kalahub Google sign-in failed.', error)
      } finally {
        setSubmitting(false)
      }
    })()
  }, [response])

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

  const googleSignIn = () => {
    if (Platform.OS === 'web') {
      void authenticate(async () => {
        const credential = await signInWithPopup(getFirebaseAuth(), new GoogleAuthProvider())
        completeFirebaseAuth(credential.user)
      })
      return
    }
    void promptAsync()
  }

  const emailSignIn = () => {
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
    return <SafeAreaView style={styles.authPage}><View style={styles.loadingCard}><ActivityIndicator color="#171717" /><Text style={styles.loadingText}>Loading secure account…</Text></View></SafeAreaView>
  }
  // eslint-disable-next-line react-hooks/refs -- The sign-out callback resets the auth race guard.
  if (authUser) return children(authUser, signOutUser)

  return (
    <SafeAreaView style={styles.authPage}>
      <ScrollView contentContainerStyle={styles.authScroll}>
        <View style={styles.authHero}>
          <View style={styles.authBrand}><View style={styles.authBrandMark}><Text style={styles.authBrandMarkText}>K</Text></View><View><Text style={styles.authBrandName}>kalahub</Text><Text style={styles.authBrandTagline}>Good work, close by.</Text></View></View>
          <View><Text style={styles.authEyebrow}>LOCAL SERVICES, SIMPLIFIED</Text><Text style={styles.authHeroTitle}>Trusted skilled workers at your doorstep.</Text></View>
        </View>
        <View style={styles.authCard}>
          <View style={styles.languageRow}><Text style={styles.languageLabel}>{text.language}</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.languageOptions}>{authLanguages.map((item) => <Pressable key={item.code} onPress={() => {
            setLanguage(item.code)
            void AsyncStorage.setItem('kalahub.auth.language', item.code)
          }} style={[styles.languageOption, language === item.code && styles.languageOptionActive]}><Text style={[styles.languageOptionText, language === item.code && styles.languageOptionTextActive]}>{item.label}</Text></Pressable>)}</ScrollView></View>
          <Text style={styles.authCardEyebrow}>{text.welcome}</Text>
          <Text style={styles.authTitle}>{createAccount ? text.create : 'Login with email'}</Text>
          <Text style={styles.authSubtitle}>Sign in securely to find nearby professionals and manage bookings.</Text>
              <Text style={styles.fieldLabel}>{text.email}</Text>
              <TextInput value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" style={styles.input} placeholder="you@example.com" placeholderTextColor="#8b8d86" />
              <Text style={styles.fieldLabel}>{text.password}</Text>
              <View style={styles.passwordInput}><TextInput value={password} onChangeText={setPassword} secureTextEntry={!showPassword} autoComplete={createAccount ? 'new-password' : 'current-password'} style={styles.passwordTextInput} placeholder="Minimum 6 characters" placeholderTextColor="#8b8d86" /><Pressable accessibilityRole="button" accessibilityLabel={showPassword ? 'Hide password' : 'Show password'} onPress={() => setShowPassword((visible) => !visible)} style={styles.passwordToggle}><Text style={styles.passwordToggleText}>{showPassword ? 'Hide' : 'Show'}</Text></Pressable></View>
              <Pressable accessibilityRole="button" disabled={submitting || Boolean(authConfigurationError)} onPress={emailSignIn} style={styles.submitButton}><Text style={styles.submitButtonText}>{submitting ? 'Please wait…' : createAccount ? text.create : text.signIn}</Text></Pressable>
              <Pressable accessibilityRole="button" onPress={() => setCreateAccount((value) => !value)}><Text style={styles.authSwitch}>{createAccount ? text.existingAccount : text.newAccount}</Text></Pressable>
              <View style={styles.divider}><View /><Text>{text.or}</Text><View /></View>
              <Pressable accessibilityRole="button" disabled={!request || !googleAuthAvailable || submitting || Boolean(authConfigurationError)} onPress={googleSignIn} style={styles.googleButton}>
                <View style={styles.googleMark}><Text style={styles.googleMarkText}>G</Text></View><Text style={styles.googleButtonText}>{text.google}</Text>
              </Pressable>
          <Text style={styles.authFootnote}>Secure account access and protected booking data</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  authPage: { flex: 1, backgroundColor: '#ffd84d' },
  authScroll: { flexGrow: 1 },
  authHero: { minHeight: 230, paddingHorizontal: 24, paddingTop: 24, paddingBottom: 30, justifyContent: 'space-between' },
  authBrand: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  authBrandMark: { width: 44, height: 44, borderRadius: 14, backgroundColor: '#171717', alignItems: 'center', justifyContent: 'center' },
  authBrandMarkText: { color: '#ffd84d', fontSize: 24, fontWeight: '900' },
  authBrandName: { color: '#171717', fontSize: 22, fontWeight: '900' },
  authBrandTagline: { marginTop: 3, color: '#45453f', fontSize: 10, fontWeight: '700' },
  authEyebrow: { color: '#45453f', fontSize: 10, fontWeight: '900', letterSpacing: 1.6 },
  authHeroTitle: { maxWidth: 330, marginTop: 8, color: '#171717', fontSize: 36, lineHeight: 37, fontWeight: '900', letterSpacing: -1.8 },
  authCard: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 28, paddingBottom: 36, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: '#fff' },
  languageRow: { marginBottom: 18 },
  languageLabel: { marginBottom: 7, color: '#77786f', fontSize: 10, fontWeight: '800' },
  languageOptions: { gap: 7, paddingRight: 6 },
  languageOption: { minHeight: 32, paddingHorizontal: 10, borderWidth: 1, borderColor: '#deddd5', borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  languageOptionActive: { borderColor: '#171717', backgroundColor: '#171717' },
  languageOptionText: { color: '#5d5f57', fontSize: 10, fontWeight: '800' },
  languageOptionTextActive: { color: '#ffd84d' },
  authCardEyebrow: { color: '#8a7319', fontSize: 10, fontWeight: '900', letterSpacing: 1.5 },
  authTitle: { marginTop: 8, color: '#171717', fontSize: 30, fontWeight: '900', letterSpacing: -1.2 },
  authSubtitle: { marginTop: 8, marginBottom: 22, color: '#77786f', fontSize: 13, lineHeight: 20 },
  googleButton: { height: 50, borderWidth: 1, borderColor: '#deddd5', borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  googleMark: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#4285f4', alignItems: 'center', justifyContent: 'center' },
  googleMarkText: { color: '#fff', fontSize: 12, fontWeight: '900' },
  googleButtonText: { color: '#282925', fontSize: 12, fontWeight: '900' },
  divider: { height: 48, flexDirection: 'row', alignItems: 'center', gap: 10 },
  fieldLabel: { marginBottom: 7, color: '#54564f', fontSize: 11, fontWeight: '800' },
  input: { height: 50, marginBottom: 14, borderWidth: 1, borderColor: '#deddd5', borderRadius: 12, paddingHorizontal: 14, color: '#171717', fontSize: 14 },
  passwordInput: { height: 50, marginBottom: 14, borderWidth: 1, borderColor: '#deddd5', borderRadius: 12, flexDirection: 'row', overflow: 'hidden' },
  passwordTextInput: { flex: 1, paddingHorizontal: 14, color: '#171717', fontSize: 14 },
  passwordToggle: { width: 66, borderLeftWidth: 1, borderLeftColor: '#deddd5', backgroundColor: '#f7f6f1', alignItems: 'center', justifyContent: 'center' },
  passwordToggleText: { color: '#685812', fontSize: 11, fontWeight: '800' },
  otpInput: { textAlign: 'center', letterSpacing: 9, fontSize: 20 },
  phoneInput: { minHeight: 50, marginBottom: 14, borderWidth: 1, borderColor: '#deddd5', borderRadius: 12, flexDirection: 'row', overflow: 'hidden' },
  countryButton: { minWidth: 150, maxWidth: 180, paddingHorizontal: 10, borderRightWidth: 1, borderRightColor: '#deddd5', backgroundColor: '#f7f6f1', alignItems: 'center', justifyContent: 'center' },
  countryButtonText: { color: '#171717', fontSize: 10, fontWeight: '800' },
  phoneNumberInput: { flex: 1, minWidth: 0, paddingHorizontal: 12, color: '#171717', fontSize: 14 },
  submitButton: { height: 50, borderRadius: 12, backgroundColor: '#ffd84d', alignItems: 'center', justifyContent: 'center' },
  submitButtonText: { color: '#171717', fontSize: 12, fontWeight: '900' },
  authSwitch: { paddingVertical: 13, color: '#685812', fontSize: 11, fontWeight: '800', textAlign: 'center' },
  authFootnote: { marginTop: 8, color: '#9a9b94', fontSize: 9, lineHeight: 14, textAlign: 'center' },
  hiddenRecaptcha: { display: 'none' },
  loadingCard: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { color: '#171717', fontSize: 12, fontWeight: '800' },
  countryModalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(23,23,23,.46)' },
  countryModal: { maxHeight: '72%', borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: '#fff', paddingHorizontal: 18, paddingTop: 18, paddingBottom: 28 },
  countryModalHeading: { marginBottom: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  countryModalTitle: { color: '#171717', fontSize: 18, fontWeight: '900' },
  countryModalClose: { color: '#685812', fontSize: 11, fontWeight: '800' },
  countryOption: { minHeight: 50, borderBottomWidth: 1, borderBottomColor: '#efede6', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  countryOptionName: { flex: 1, color: '#282925', fontSize: 12, fontWeight: '700' },
  countryOptionCode: { marginLeft: 12, color: '#685812', fontSize: 11, fontWeight: '900' },
})
