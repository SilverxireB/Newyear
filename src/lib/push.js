import { deleteField, doc, setDoc } from 'firebase/firestore'
import { auth, db } from '../firebase'

// Bildirimler: telefonun adresi polls/push dokümanında (subs.{id}), gönderen api/bildir.js.
// Bu anahtar herkese açık olan; gizli eşi yalnızca Vercel'de (VAPID_PRIVATE_KEY).
const PUBLIC_KEY = 'BEq_knYfARFBViqDBXulkO7T8aMQHIRjw_ZF7I32gxiDeR4aoS0M9o8i_0fVPqpRIJc8nyt2lN0wZEGe8G_VMyQ'
const STORE = () => doc(db, 'polls', 'push')
const SAVED = 'push-saved'

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
const isIos = () => /iPhone|iPad/.test(navigator.userAgent)

const subId = async (endpoint) => {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint)))
  return 's' + [...hash.slice(0, 10)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

const keyBytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

const current = async () => (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription()

// 'on' | 'off' | 'denied' (tarayıcıda engelli) | 'ios' (önce ana ekrana eklenmeli) | 'none' (desteklemiyor)
export async function pushState() {
  if (!supported()) return isIos() ? 'ios' : 'none'
  if (Notification.permission === 'denied') return 'denied'
  return Notification.permission === 'granted' && (await current()) ? 'on' : 'off'
}

// Aynı telefon aynı kişi için bir kez yazılır (kota).
async function save(sub) {
  const uid = auth.currentUser.uid
  const id = await subId(sub.endpoint)
  if (localStorage.getItem(SAVED) === `${uid}:${id}`) return
  await setDoc(STORE(), { subs: { [id]: { uid, sub: JSON.stringify(sub), at: Date.now() } } }, { merge: true })
  localStorage.setItem(SAVED, `${uid}:${id}`)
}

export async function enablePush() {
  if ((await Notification.requestPermission()) !== 'granted') return pushState()
  await navigator.serviceWorker.register('/sw.js')
  const reg = await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(PUBLIC_KEY) }))
  localStorage.removeItem(SAVED)
  await save(sub)
  return 'on'
}

export async function disablePush() {
  const sub = await current()
  if (sub) {
    await setDoc(STORE(), { subs: { [await subId(sub.endpoint)]: deleteField() } }, { merge: true })
    await sub.unsubscribe()
  }
  localStorage.removeItem(SAVED)
  return 'off'
}

// Telefonda başka biri giriş yaptıysa ya da adres değiştiyse kaydı tazele.
export async function refreshPush() {
  if (!supported() || Notification.permission !== 'granted') return
  const sub = await current()
  if (sub) await save(sub)
}

async function post(body) {
  const res = await fetch('/api/bildir', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await auth.currentUser.getIdToken()}` },
    body: JSON.stringify({ uid: auth.currentUser.uid, ...body }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Gönderilemedi, tekrar dene.')
  return data
}

// Bildirim gitmezse oyun/oylama etkilenmez.
export const notifyGame = (game, to) => void post({ type: 'oyun', game, to }).catch(() => {})
export const notifyVote = (id) => void post({ type: 'oylama', id }).catch(() => {})
export const announce = (text) => post({ type: 'duyuru', text })
