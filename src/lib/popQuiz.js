import { doc, onSnapshot, runTransaction, serverTimestamp, updateDoc } from 'firebase/firestore'
import { db } from '../firebase'
import { POP_QUIZ } from '../data/popQuiz.js'

// Tek doküman: polls/popquiz (polls kuralı zaten açık, yeni kural GEREKMEZ).
// Puan ayrıca tutulmaz, cevaplardan hesaplanır: çift sayma/kayıp puan olmaz.
const GAME = () => doc(db, 'polls', 'popquiz')
export const SECONDS = 25
export const ROUNDS = 12

const EMPTY = {
  status: 'lobby', // lobby | play | end
  host: '',
  hostName: '',
  players: {}, // uid -> {name, fam}
  qs: [], // [{q: soru no, o: '2031'}]  o = şıkların karışık sırası, 0 = doğru
  idx: 0,
  answers: {}, // {[idx]: {[uid]: {c: seçilen, at}}}
  opened: {}, // {[idx]: true}
  used: [], // çıkmış soru no'ları
}

export const subscribePopQuiz = (cb, onError) =>
  onSnapshot(
    GAME(),
    (s) => cb({ ...EMPTY, ...(s.exists() ? s.data({ serverTimestamps: 'estimate' }) : {}) }),
    onError,
  )

function change(fn) {
  return runTransaction(db, async (tx) => {
    const s = await tx.get(GAME())
    const g = { ...EMPTY, ...(s.exists() ? s.data() : {}) }
    const patch = fn(g)
    if (patch) tx.set(GAME(), { ...g, ...patch })
  })
}

const shuffle = (a) => {
  const x = [...a]
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[x[i], x[j]] = [x[j], x[i]]
  }
  return x
}

// Hiç çıkmamış sorulardan seç; her kategoriden dengeli gelsin.
export function pickQuestions(used) {
  const all = POP_QUIZ.map((_, i) => i)
  const fresh = all.filter((i) => !used.includes(i))
  const restart = fresh.length < ROUNDS
  const groups = {}
  for (const i of shuffle(restart ? all : fresh)) (groups[POP_QUIZ[i][0]] ??= []).push(i)
  const picked = []
  while (picked.length < ROUNDS)
    for (const g of shuffle(Object.values(groups))) if (g.length && picked.length < ROUNDS) picked.push(g.pop())
  return {
    qs: shuffle(picked).map((q) => ({ q, o: shuffle([0, 1, 2, 3]).join('') })),
    used: [...(restart ? [] : used), ...picked],
  }
}

export const joinQuiz = (uid, name, fam) => change((g) => ({
  players: { ...g.players, [uid]: { name, fam: fam || '' } },
  // Herkes cevapladığı için açılmış soru, yeni biri gelince geri kapanmasın.
  ...(g.status === 'play' && isOpen(g) ? { opened: { ...g.opened, [g.idx]: true } } : {}),
}))

export const leaveQuiz = (uid) =>
  change((g) => ({ players: Object.fromEntries(Object.entries(g.players).filter(([k]) => k !== uid)) }))

export const startQuiz = (uid, name) =>
  change((g) => (g.status === 'play' ? null : { ...pickQuestions(g.used), status: 'play', host: uid, hostName: name, idx: 0, answers: {}, opened: {} }))

// Transaction DEĞİL: herkes aynı anda basınca çakışmasın diye yalnız kendi alanını yazar.
export const answer = (idx, uid, choice) => updateDoc(GAME(), { [`answers.${idx}.${uid}`]: { c: choice, at: serverTimestamp() } })

export const openAnswer = (idx) =>
  change((g) => (g.status === 'play' && g.idx === idx && !g.opened[idx] ? { opened: { ...g.opened, [idx]: true } } : null))

export const nextQuestion = (idx) =>
  change((g) => (g.status !== 'play' || g.idx !== idx ? null : idx + 1 < g.qs.length ? { idx: idx + 1 } : { status: 'end' }))

export const endQuiz = () => change((g) => (g.status === 'play' ? { status: 'end' } : null))
export const toLobby = () => change((g) => (g.status === 'end' ? { status: 'lobby', answers: {}, opened: {}, qs: [], idx: 0 } : null))

export const waiting = (g) => Object.keys(g.players).filter((uid) => !g.answers[g.idx]?.[uid])
export const isOpen = (g, idx = g.idx) =>
  !!g.opened[idx] || (idx === g.idx && Object.keys(g.players).length > 0 && waiting(g).length === 0)

const ms = (t) => t?.toMillis?.() ?? (Number(t) || 0)

// En hızlı doğru cevap veren.
export function fastest(g, idx) {
  const right = Object.entries(g.answers[idx] || {}).filter(([uid, a]) => a.c === 0 && g.players[uid])
  return right.sort((a, b) => ms(a[1].at) - ms(b[1].at))[0]?.[0] || null
}

// Doğru 10, en hızlı doğru +5. Aile puanı ORTALAMA: kalabalık aile avantajlı olmasın.
export function scores(g) {
  const pts = Object.fromEntries(Object.keys(g.players).map((uid) => [uid, 0]))
  for (let i = 0; i <= g.idx; i++) {
    if (g.status === 'play' && i === g.idx && !isOpen(g)) continue
    for (const [uid, a] of Object.entries(g.answers[i] || {})) if (uid in pts && a.c === 0) pts[uid] += 10
    const f = fastest(g, i)
    if (f) pts[f] += 5
  }
  const people = Object.entries(pts).map(([uid, p]) => ({ uid, name: g.players[uid].name, points: p })).sort((a, b) => b.points - a.points)
  const by = {}
  for (const p of people) {
    const fam = g.players[p.uid].fam
    if (fam) (by[fam] ??= []).push(p.points)
  }
  const families = Object.entries(by)
    .map(([id, l]) => ({ id, count: l.length, points: Math.round(l.reduce((a, b) => a + b, 0) / l.length) }))
    .sort((a, b) => b.points - a.points)
  return { people, families }
}
