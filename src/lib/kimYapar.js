import { doc, onSnapshot, runTransaction } from 'firebase/firestore'
import { db } from '../firebase'
import { KIM_YAPAR } from '../data/kimYapar.js'

// Tek ortak oyun: polls/kimyapar (kuralda polls zaten açık, yeni kural GEREKMEZ).
// Oylar dokümanda durur, sonuç açılana kadar ekranda gösterilmez.
const GAME = () => doc(db, 'polls', 'kimyapar')

const EMPTY = {
  status: 'lobby', // lobby | play | end
  mode: 'yetiskin',
  round: 0,
  question: '',
  opened: false, // oylar tamamlanmadan elle açıldı mı
  players: {}, // uid -> isim (oy verenler)
  extras: {}, // telefonu olmayanlar: id -> isim (oy vermez, seçilebilir)
  votes: {}, // uid -> seçilen kişinin id'si
  totals: {}, // id -> gece boyu aldığı oy
  played: [], // çıkan sorular
}

export function subscribeKimYapar(cb, onError) {
  return onSnapshot(GAME(), (s) => cb({ ...EMPTY, ...(s.exists() ? s.data() : {}) }), onError)
}

// Tüm değişiklikler transaction: iki kişi aynı anda bassa da soru atlamaz, oy karışmaz.
function change(fn) {
  return runTransaction(db, async (tx) => {
    const s = await tx.get(GAME())
    const g = { ...EMPTY, ...(s.exists() ? s.data() : {}) }
    const patch = fn(g)
    if (patch) tx.set(GAME(), { ...g, ...patch })
  })
}

const without = (obj, key) => Object.fromEntries(Object.entries(obj).filter(([k]) => k !== key))

export const candidatesOf = (g) =>
  Object.entries({ ...g.players, ...g.extras })
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'tr'))

export const waitingFor = (g) => Object.keys(g.players).filter((uid) => !g.votes[uid])

export const isRevealed = (g) =>
  g.opened || (Object.keys(g.players).length > 0 && waitingFor(g).length === 0)

export function countVotes(votes) {
  const out = {}
  Object.values(votes).forEach((id) => (out[id] = (out[id] || 0) + 1))
  return out
}

function addTotals(g) {
  if (g.status !== 'play') return g.totals
  const totals = { ...g.totals }
  Object.entries(countVotes(g.votes)).forEach(([id, n]) => (totals[id] = (totals[id] || 0) + n))
  return totals
}

function nextQuestion(g, mode) {
  const all = KIM_YAPAR[mode]
  const fresh = all.filter((q) => !g.played.includes(q))
  const from = fresh.length ? fresh : all.filter((q) => q !== g.question)
  const question = from[Math.floor(Math.random() * from.length)]
  // Hepsi çıktıysa bu modun sorularını baştan başlat.
  const played = fresh.length ? g.played : g.played.filter((q) => !all.includes(q))
  return { question, played: [...played, question], votes: {}, opened: false, round: g.round + 1 }
}

export const joinGame = (uid, name) => change((g) => ({ players: { ...g.players, [uid]: name } }))

export const leaveGame = (uid) =>
  change((g) => ({ players: without(g.players, uid), votes: without(g.votes, uid) }))

export const addExtra = (name) =>
  change((g) => ({ extras: { ...g.extras, [`x${Date.now()}`]: name } }))

export const removeExtra = (id) => change((g) => ({ extras: without(g.extras, id) }))

export const setMode = (mode) => change((g) => (g.status === 'lobby' ? { mode } : null))

export const startKimYapar = () =>
  change((g) => (g.status === 'lobby' ? { status: 'play', totals: {}, ...nextQuestion(g, g.mode) } : null))

export const vote = (round, uid, target) =>
  change((g) =>
    g.status === 'play' && g.round === round && !isRevealed(g) ? { votes: { ...g.votes, [uid]: target } } : null,
  )

export const openResult = (round) => change((g) => (g.round === round ? { opened: true } : null))

export const goNext = (round) =>
  change((g) =>
    g.status === 'play' && g.round === round ? { totals: addTotals(g), ...nextQuestion(g, g.mode) } : null,
  )

// Beğenilmeyen soruyu oyları saymadan geç.
export const skipQuestion = (round) =>
  change((g) => (g.status === 'play' && g.round === round ? nextQuestion(g, g.mode) : null))

export const endGame = (round) =>
  change((g) =>
    g.status === 'play' && g.round === round
      ? { status: 'end', totals: isRevealed(g) ? addTotals(g) : g.totals, votes: {}, opened: false }
      : null,
  )

// Yeni oyun: oyuncular ve çıkmış sorular kalır (aynı soru tekrar gelmesin).
export const backToLobby = () =>
  change((g) => (g.status === 'end' ? { status: 'lobby', totals: {}, votes: {}, question: '', opened: false } : null))
