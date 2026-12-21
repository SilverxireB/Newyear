import { addDoc, collection, deleteDoc, doc, onSnapshot } from 'firebase/firestore'
import { auth, db } from '../firebase'
import { compressImage } from '../cloudinary.js'

export function subscribeKehanet(cb, onError) {
  return onSnapshot(
    collection(db, 'wishes'),
    (snap) =>
      cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0))),
    onError,
  )
}

// Seçilen fotoğrafı hemen okuyup küçük bir JPEG'e çevirir (Vercel istek sınırı 4,5 MB).
// Dosyayı baştan belleğe almak şart: Android'de seçim sonradan okunamaz hale gelebiliyor.
// Telefonların HEIC formatını Chrome açamaz; o zaman çevirici yalnızca gerektiğinde indirilir.
export async function preparePhoto(file) {
  let raw
  try {
    raw = new Blob([await file.arrayBuffer()], { type: file.type })
  } catch {
    throw new Error('Fotoğraf telefondan okunamadı. Önce telefona indir ya da kamerayla yeniden çek.')
  }
  let out = await compressImage(raw, 1280, 0.82)
  if (!out) {
    try {
      const { heicTo } = await import('heic-to')
      out = await compressImage(await heicTo({ blob: raw, type: 'image/jpeg', quality: 0.9 }), 1280, 0.82)
    } catch (e) {
      console.error('foto', file.type, file.size, e)
    }
  }
  if (!out) throw new Error(`Bu fotoğraf açılamadı (${file.type || 'bilinmeyen format'}). Ekran görüntüsünü alıp onu seçebilirsin.`)
  return out
}

function toBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result.split(',')[1])
    r.onerror = () => reject(new Error('Fotoğraf okunamadı.'))
    r.readAsDataURL(blob)
  })
}

export async function askFal({ type, name, topic, note, cards, files, byName }) {
  const uid = auth.currentUser.uid
  const photos = files ? await Promise.all(files.map(toBase64)) : undefined
  const res = await fetch('/api/kehanet', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await auth.currentUser.getIdToken()}` },
    body: JSON.stringify({ uid, type, name, topic, note, cards, photos }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.text) throw new Error(data.error || 'Falcıya ulaşılamadı, tekrar dene.')
  await addDoc(collection(db, 'wishes'), {
    type,
    forName: name,
    topic,
    text: data.text,
    ...(cards ? { cards } : {}),
    byUid: uid,
    byName: byName || 'biri',
    addedAt: Date.now(),
  })
}

export const removeKehanet = (id) => deleteDoc(doc(db, 'wishes', id))
