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

// Getirdim diyenler: claims = {uid: {n: isim, at, ok: {onaylayan uid: isim}}}. Her onay getirene 1 puan.
export const okCount = (c) => Object.keys(c.ok || {}).length
// En az 2 kişi reddetti ve ret onaydan fazla: getirmemiş sayılır, satır kalkar.
const noCount = (c) => Object.keys(c.no || {}).length
const standing = (claims) => Object.fromEntries(Object.entries(claims).filter(([, c]) => noCount(c) < 2 || noCount(c) <= okCount(c)))
// Eski kayıt: tek getiren broughtBy… alanlarında. Kapanmışsa isteyenler onaylamış sayılır, böylece puanı aynı kalır.
const oldClaims = (e) => {
  if (isBonus(e) || !e.broughtByUid) return {}
  const ok = e.status === 'done' ? { [e.byUid]: e.byName || 'biri', ...e.alsoWant } : {}
  return { [e.broughtByUid]: { n: e.broughtByName || 'biri', at: e.broughtAt || e.doneAt || 0, ok } }
}
export const claimsOf = (e) => standing(e.claims || oldClaims(e))
export const isOpen = (e) => e.status !== 'done'
// İstenmeden getirilen: kind 'offer', istek sayılmaz.
export const isOffer = (e) => e.kind === 'offer'

// En az bir onay varsa istek kapanır, onay geri alınırsa yeniden açılır.
const withClaims = (e, all) => {
  const claims = standing(all)
  const { broughtByUid, broughtByName, broughtAt, ...rest } = e
  const done = isOffer(e) || Object.values(claims).some((c) => okCount(c) > 0)
  return { ...rest, claims, status: done ? 'done' : 'open', doneAt: done ? e.doneAt || Date.now() : null }
}
const without = (obj, key) => Object.fromEntries(Object.entries(obj).filter(([k]) => k !== key))

export const claimErrand = (id, uid, name) =>
  change(id, (e) => {
    const claims = claimsOf(e)
    return claims[uid] ? null : withClaims(e, { ...claims, [uid]: { n: name || 'biri', at: Date.now(), ok: {} } })
  })

export const unclaimErrand = (id, uid) =>
  change(id, (e) => {
    const claims = claimsOf(e)
    return claims[uid] && !okCount(claims[uid]) ? withClaims(e, without(claims, uid)) : null
  })

// v: 'ok' onayla | 'no' reddet (puan yok, adı görünür) | null geri al. Getiren kendine oy veremez.
export const judgeClaim = (id, claimUid, uid, name, v) =>
  change(id, (e) => {
    const c = claimsOf(e)[claimUid]
    if (!c || claimUid === uid) return null
    const put = (key) => (v === key ? { ...c[key], [uid]: name || 'biri' } : without(c[key] || {}, uid))
    return withClaims(e, { ...claimsOf(e), [claimUid]: { ...c, ok: put('ok'), no: put('no') } })
  })

export const addOffer = ({ item, uid, name }) =>
  addDoc(collection(db, 'errands'), {
    kind: 'offer',
    item: item.trim(),
    byUid: uid,
    byName: name || 'biri',
    alsoWant: {},
    claims: { [uid]: { n: name || 'biri', at: Date.now(), ok: {} } },
    status: 'done',
    addedAt: Date.now(),
    doneAt: Date.now(),
    createdAt: serverTimestamp(),
  })

// Benim henüz onaylamadığım/reddetmediğim, son 3 saatteki "getirdim"ler (en yeni önce). Herkese sorulur.
export const claimsForMe = (errands, uid) =>
  errands
    .filter((e) => e.claims || e.status === 'pending')
    .flatMap((e) => Object.entries(claimsOf(e)).map(([by, c]) => ({ e, by, c })))
    .filter(({ by, c }) => by !== uid && !c.ok?.[uid] && !c.no?.[uid] && Date.now() - (c.at || 0) < 3 * 3600000)
    .sort((x, y) => y.c.at - x.c.at)

// Sebepli ekstra iyilik puanı. Aynı koleksiyonda durur (yeni kural GEREKMEZ, sıfırlama da kapsar).
export const isBonus = (e) => e.kind === 'bonus'

// Ceza oylamayla geçer: VOTES_NEEDED onayla 'yes' (puan düşer), o kadar redle 'no' (gizlenir), arada 'open' (etkisiz).
// vote alanı olmayan eski ceza ve ekstra puan doğrudan geçerlidir.
export const VOTES_NEEDED = 2
export const counts = (b) => !b.vote || b.vote === 'yes'
// Kesen ve ceza yiyen oy veremez.
export const canVote = (b, uid) => b.vote === 'open' && uid !== b.byUid && uid !== b.broughtByUid
export const penaltiesForMe = (errands, uid) => errands.filter((b) => isBonus(b) && canVote(b, uid) && !b.votes?.[uid])

export const votePenalty = (id, uid, name, yes) =>
  change(id, (b) => {
    if (!canVote(b, uid)) return null
    const votes = { ...b.votes, [uid]: { n: name || 'biri', yes } }
    const n = (v) => Object.values(votes).filter((x) => x.yes === v).length
    const vote = n(true) >= VOTES_NEEDED ? 'yes' : n(false) >= VOTES_NEEDED ? 'no' : 'open'
    return { ...b, votes, vote }
  })
export const giveBonus = ({ reason, points, to, uid, name }) =>
  addDoc(collection(db, 'errands'), {
    kind: 'bonus',
    item: reason.trim(),
    points,
    ...(points < 0 ? { vote: 'open', votes: {} } : {}),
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

// İyilik puanı sıralaması: geçmiş kayıtlardan getirene göre topla.
export function kindnessBoard(errands) {
  const by = {}
  const add = (uid, name, points, trips) => {
    const t = (by[uid] ??= { uid, name: name || 'biri', points: 0, trips: 0 })
    t.points += points
    t.trips += trips
  }
  for (const e of errands) {
    if (isBonus(e)) counts(e) && add(e.broughtByUid, e.broughtByName, e.points, 0)
    else for (const [uid, c] of Object.entries(claimsOf(e))) okCount(c) && add(uid, c.n, okCount(c), 1)
  }
  return Object.values(by).sort((a, b) => b.points - a.points)
}

// En çok isteyen sıralaması: kim kaç kez bir şey istetti (kim hizmet ettirdi).
export function requestBoard(errands) {
  const by = {}
  for (const e of errands) {
    if (!e.byUid || isBonus(e) || isOffer(e)) continue
    const k = e.byUid
    if (!by[k]) by[k] = { uid: k, name: e.byName || 'biri', count: 0 }
    by[k].count += 1
  }
  return Object.values(by).sort((a, b) => b.count - a.count)
}
