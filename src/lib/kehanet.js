import { addDoc, collection, deleteDoc, doc, onSnapshot } from 'firebase/firestore'
import { auth, db } from '../firebase'

export function subscribeKehanet(cb, onError) {
  return onSnapshot(
    collection(db, 'wishes'),
    (snap) =>
      cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0))),
    onError,
  )
}

export async function askKehanet({ type, name, hint, byName }) {
  const uid = auth.currentUser.uid
  const res = await fetch('/api/kehanet', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await auth.currentUser.getIdToken()}` },
    body: JSON.stringify({ uid, type, name, hint }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.text) throw new Error(data.error || 'Kahine ulaşılamadı, tekrar dene.')
  await addDoc(collection(db, 'wishes'), {
    type,
    forName: name,
    text: data.text,
    byUid: uid,
    byName: byName || 'biri',
    addedAt: Date.now(),
  })
}

export const removeKehanet = (id) => deleteDoc(doc(db, 'wishes', id))
