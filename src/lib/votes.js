import { addDoc, collection, deleteDoc, doc, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore'
import { db } from '../firebase'

// Ödül ve ceza oylaması. Kayıtlar eski "bir şey iste" koleksiyonunda (errands) kind 'bonus' olarak durur:
// kural zaten var. Diğer türler (eski istekler) okunmaz, silinmedi.
export const subscribeVotes = (cb, onError) =>
  onSnapshot(
    collection(db, 'errands'),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((b) => b.kind === 'bonus')),
    onError,
  )

// VOTES_NEEDED onayla 'yes' (puan işler), o kadar redle 'no' (gizlenir), arada 'open' (etkisiz).
// vote alanı olmayan eski kayıtlar doğrudan geçerlidir.
export const VOTES_NEEDED = 2
export const counts = (b) => !b.vote || b.vote === 'yes'
// Öneren ve hakkında oylama yapılan kişi oy veremez.
export const canVote = (b, uid) => b.vote === 'open' && uid !== b.byUid && uid !== b.broughtByUid
export const votesForMe = (items, uid) => items.filter((b) => canVote(b, uid) && !b.votes?.[uid])

export const castVote = (id, uid, name, yes) =>
  runTransaction(db, async (tx) => {
    const ref = doc(db, 'errands', id)
    const snap = await tx.get(ref)
    if (!snap.exists() || !canVote(snap.data(), uid)) return
    const votes = { ...snap.data().votes, [uid]: { n: name || 'biri', yes } }
    const n = (v) => Object.values(votes).filter((x) => x.yes === v).length
    const vote = n(true) >= VOTES_NEEDED ? 'yes' : n(false) >= VOTES_NEEDED ? 'no' : 'open'
    tx.set(ref, { ...snap.data(), votes, vote })
  })

// points: +1/2/3 ödül, -1/2/3 ceza
export const propose = ({ reason, points, to, uid, name }) =>
  addDoc(collection(db, 'errands'), {
    kind: 'bonus',
    item: reason.trim(),
    points,
    vote: 'open',
    votes: {},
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

export const removeVote = (id) => deleteDoc(doc(db, 'errands', id))

// Kesinleşmiş ödül ve cezaların kişi başı toplamı.
export function scoreBoard(items) {
  const by = {}
  for (const b of items) {
    if (!counts(b)) continue
    const t = (by[b.broughtByUid] ??= { uid: b.broughtByUid, name: b.broughtByName || 'biri', points: 0 })
    t.points += b.points
  }
  return Object.values(by).sort((a, b) => b.points - a.points)
}
