import { createContext, useContext, useEffect, useState } from 'react'
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as fbSignOut,
} from 'firebase/auth'
import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore'
import { auth, db, googleProvider, isConfigured } from '../firebase'

const AuthContext = createContext(null)

// İlk girişte profil oluştur. Siteye ilk kayıt olan yönetici (admin) olur; sonrakiler üye.
async function createProfile(ref, u) {
  let role = 'member'
  try {
    const first = await getDocs(query(collection(db, 'users'), limit(1)))
    if (first.empty) role = 'admin'
  } catch {
    // okuma başarısızsa üye olarak devam et
  }
  await setDoc(ref, {
    uid: u.uid,
    name: u.displayName || u.email?.split('@')[0] || 'İsimsiz',
    email: u.email || '',
    photoURL: u.photoURL || '',
    familyId: null,
    role,
    createdAt: serverTimestamp(),
  })
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null) // Firebase auth kullanıcısı
  const [profile, setProfile] = useState(null) // Firestore users/{uid} dokümanı
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false) // profil yüklenemedi

  useEffect(() => {
    if (!isConfigured) {
      setLoading(false)
      return
    }
    let unsubProfile = null
    let timer = null
    const stop = () => {
      unsubProfile?.()
      unsubProfile = null
      clearTimeout(timer)
    }
    const ready = () => {
      clearTimeout(timer)
      setError(false)
      setLoading(false)
    }
    // Uzun süre yanıt gelmezse açılışta takılı kalma, "tekrar dene" göster.
    const arm = () => {
      clearTimeout(timer)
      timer = setTimeout(() => setError(true), 20000)
    }

    const unsub = onAuthStateChanged(auth, (u) => {
      stop() // önceki kullanıcının profil dinleyicisini kapat
      setUser(u)
      setProfile(null)
      if (!u) {
        ready()
        return
      }
      setLoading(true)
      arm()
      const ref = doc(db, 'users', u.uid)
      let seen = false
      let creating = false
      // Profili canlı dinle (aile/rol değişirse anında yansısın)
      unsubProfile = onSnapshot(
        ref,
        (s) => {
          if (s.exists()) {
            seen = true
            setProfile(s.data())
            ready()
            return
          }
          if (s.metadata?.fromCache) return // çevrimdışı: sunucunun yanıtını bekle
          if (seen) {
            fbSignOut(auth) // yönetici kaydı sildi
            return
          }
          if (creating) return
          creating = true
          createProfile(ref, u).catch(() => setError(true))
        },
        () => setError(true),
      )
    })
    return () => {
      unsub()
      stop()
    }
  }, [])

  const signInWithGoogle = () => signInWithPopup(auth, googleProvider)
  const signOut = () => fbSignOut(auth)

  const value = {
    user,
    profile,
    loading,
    error,
    isConfigured,
    admin: profile?.role === 'admin',
    signInWithGoogle,
    signOut,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext)
