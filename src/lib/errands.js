import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore'
import { db } from '../firebase'

// Mutfaktan Getir: canlı istek panosu. Tek koleksiyon; status ile açık/geçmiş ayrılır.
export function subscribeErrands(cb, onError) {
  return onSnapshot(
    collection(db, 'errands'),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    (err) => onError && onError(err),
  )
}

export async function addErrand({ item, uid, name }) {
  await addDoc(collection(db, 'errands'), {
    item: item.trim(),
    byUid: uid,
    byName: name || 'biri',
    alsoWant: {},
    status: 'open',
    addedAt: Date.now(),
    createdAt: serverTimestamp(),
  })
}

// "Bana da" — isteğe katıl/ayrıl (uid'e göre).
export async function toggleAlsoWant(id, uid, name, isIn) {
  await updateDoc(doc(db, 'errands', id), {
    [`alsoWant.${uid}`]: isIn ? deleteField() : name || 'biri',
  })
}

const change = (id, fn) =>
  runTransaction(db, async (tx) => {
    const ref = doc(db, 'errands', id)
    const snap = await tx.get(ref)
    if (!snap.exists()) return
    const next = fn(snap.data())
    if (next) tx.set(ref, next)
  })

// "Ben getirdim": puan hemen yazılmaz, isteyenin onayı beklenir (status: open → pending → done).
export const bringErrand = (id, uid, name) =>
  change(id, (e) =>
    e.status === 'open' ? { ...e, status: 'pending', broughtByUid: uid, broughtByName: name || 'biri', broughtAt: Date.now() } : null,
  )

export const confirmErrand = (id) => change(id, (e) => (e.status === 'pending' ? { ...e, status: 'done', doneAt: Date.now() } : null))

// Gelmedi (ya da getiren vazgeçti): istek yeniden açılır.
export const reopenErrand = (id) =>
  change(id, (e) => {
    if (e.status !== 'pending') return null
    const { broughtByUid, broughtByName, broughtAt, ...rest } = e
    return { ...rest, status: 'open' }
  })

// İsteyen ya da "bana da" diyen onaylar; getiren kendi puanını onaylayamaz.
export const canConfirm = (e, uid, admin) =>
  e.status === 'pending' && e.broughtByUid !== uid && (admin || e.byUid === uid || uid in (e.alsoWant || {}))

// Sebepli ekstra iyilik puanı. Aynı koleksiyonda durur (yeni kural GEREKMEZ, sıfırlama da kapsar).
export const isBonus = (e) => e.kind === 'bonus'
export const giveBonus = ({ reason, points, to, uid, name }) =>
  addDoc(collection(db, 'errands'), {
    kind: 'bonus',
    item: reason.trim(),
    points,
    byUid: uid,
    byName: name || 'biri',
    broughtByUid: to.uid,
    broughtByName: to.name || 'biri',
    alsoWant: {},
    status: 'done',
    addedAt: Date.now(),
    doneAt: Date.now(),
    createdAt: serverTimestamp(),
  })

export async function removeErrand(id) {
  await deleteDoc(doc(db, 'errands', id))
}

// Getirilen bir kaydın kaç kişiye hizmet ettiği = isteyen (1) + bana da diyenler.
export function servedCount(e) {
  return 1 + Object.keys(e.alsoWant || {}).length
}

// İyilik puanı sıralaması: geçmiş kayıtlardan getirene göre topla.
export function kindnessBoard(errands) {
  const by = {}
  for (const e of errands) {
    if (e.status !== 'done' || !e.broughtByUid) continue
    const k = e.broughtByUid
    if (!by[k]) by[k] = { uid: k, name: e.broughtByName || 'biri', points: 0, trips: 0 }
    by[k].points += isBonus(e) ? e.points : servedCount(e)
    if (!isBonus(e)) by[k].trips += 1
  }
  return Object.values(by).sort((a, b) => b.points - a.points)
}

// En çok isteyen sıralaması: kim kaç kez bir şey istetti (kim hizmet ettirdi).
export function requestBoard(errands) {
  const by = {}
  for (const e of errands) {
    if (!e.byUid || isBonus(e)) continue
    const k = e.byUid
    if (!by[k]) by[k] = { uid: k, name: e.byName || 'biri', count: 0 }
    by[k].count += 1
  }
  return Object.values(by).sort((a, b) => b.count - a.count)
}
