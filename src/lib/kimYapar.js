import { doc, onSnapshot, runTransaction } from 'firebase/firestore'
import { auth, db } from '../firebase'
import { KIM_YAPAR_KONULAR } from '../data/kimYapar.js'

// Tek ortak oyun: polls/kimyapar (kuralda polls zaten açık, yeni kural GEREKMEZ).
// Oylar dokümanda durur, sonuç açılana kadar ekranda gösterilmez.
const GAME = () => doc(db, 'polls', 'kimyapar')

const EMPTY = {
  status: 'lobby', // lobby | play | end
  mode: 'yetiskin',
  size: 30, // turdaki soru sayısı
  round: 0,
  question: '',
  opened: false, // oylar tamamlanmadan elle açıldı mı
  players: {}, // uid -> isim (oy verenler)
  extras: {}, // telefonu olmayanlar: id -> isim (oy vermez, seçilebilir)
  votes: {}, // uid -> seçilen kişinin id'si
  totals: {}, // id -> gece boyu aldığı oy
  played: [], // çıkan sorular
  topics: [], // son çıkan konular (art arda aynı konu gelmesin)
  tour: [], // bu turun sonuçları: {q: soru, c: {id: oy}}
  stats: {}, // oy veren uid -> {n: verdiği oy, self: kendine, match: çoğunlukla aynı}
  ai: null, // tur sonu yorumu: {s: 'busy'|'done'|'error', id, genel, people: [{name, unvan, yorum}], msg}
  log: [], // gece boyu sonuçlar: {q: soru, w: [kazanan isimler], n: oy}; yeni oyunda SİLİNMEZ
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
    if (patch) tx.set(GAME(), { ...g, ...patch, at: Date.now() })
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

export const VOTE_SECONDS = 15 // oy süresi
export const RESULT_SECONDS = 5 // sonuç en az bu kadar ekranda kalır
export const SIZES = [10, 20, 30, 50] // turdaki soru sayısı seçenekleri
export const COMMENT_SECONDS = 30 // yapay zekâ yorumları ekranda en az bu kadar kalır
export const MIN_FOR_COMMENTS = 5 // daha kısa biten tur yorumlanmaz

// En çok oy alan(lar)ın adı ve oy sayısı.
export function winnersOf(g) {
  const counts = countVotes(g.votes)
  const n = Math.max(0, ...Object.values(counts))
  const names = { ...g.players, ...g.extras }
  return { n, w: n ? Object.keys(counts).filter((id) => counts[id] === n && names[id]).map((id) => names[id]) : [] }
}

// Soruyu gecenin kaydına ekle. 3'ten fazla kişi eşitse kimseye yazma.
function addLog(g) {
  const { w, n } = winnersOf(g)
  return w.length && w.length <= 3 ? [...g.log, { q: g.question, w, n }] : g.log
}

// "Bu gece kim ne oldu": isim -> seçildiği sorular, en çok seçilen önce.
export function nightSummary(log) {
  const by = {}
  for (const { q, w } of log) for (const name of w) (by[name] ??= []).push(q)
  return Object.entries(by).map(([name, qs]) => ({ name, qs })).sort((a, b) => b.qs.length - a.qs.length)
}

// Bu turda "kim neymiş": kişi -> en çok oyu aldığı sorular (oy oranı yüksek olan önce).
export function tourSummary(g) {
  const by = Object.fromEntries(candidatesOf(g).map((p) => [p.id, { ...p, wins: [], votes: 0 }]))
  for (const { q, c } of g.tour) {
    const all = Object.values(c).reduce((a, b) => a + b, 0)
    const top = Math.max(0, ...Object.values(c))
    const tie = Object.values(c).filter((n) => n === top).length
    for (const [id, n] of Object.entries(c)) {
      if (!by[id]) continue
      by[id].votes += n
      if (n === top && tie <= 3 && (n > 1 || all === 1)) by[id].wins.push({ q, n, all })
    }
  }
  const rows = Object.values(by).sort((a, b) => b.wins.length - a.wins.length || b.votes - a.votes)
  rows.forEach((r) => r.wins.sort((a, b) => b.n / b.all - a.n / a.all || b.n - a.n))
  return rows
}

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

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]

function nextQuestion(g, mode) {
  const topics = KIM_YAPAR_KONULAR[mode]
  const all = Object.values(topics).flat()
  let played = g.played
  // Hepsi çıktıysa bu modu baştan başlat ama son sorulanları hemen tekrar sorma.
  if (all.every((q) => played.includes(q)))
    played = [...played.filter((q) => !all.includes(q)), ...played.filter((q) => all.includes(q)).slice(-30)]
  const open = Object.keys(topics).filter((t) => topics[t].some((q) => !played.includes(q)))
  const varied = open.filter((t) => !g.topics.includes(t))
  const topic = pick(varied.length ? varied : open)
  const question = pick(topics[topic].filter((q) => !played.includes(q)))
  return { question, played: [...played, question], topics: [...g.topics, topic].slice(-4), votes: {}, opened: false, round: g.round + 1 }
}

// Açılan soruyu puanlara, gece kaydına ve turun kaydına işle.
function score(g) {
  const { w, n } = winnersOf(g)
  const c = countVotes(g.votes)
  const stats = { ...g.stats }
  for (const [uid, target] of Object.entries(g.votes)) {
    const s = stats[uid] || { n: 0, self: 0, match: 0 }
    stats[uid] = { n: s.n + 1, self: s.self + (target === uid), match: s.match + (n > 1 && c[target] === n) }
  }
  return { totals: addTotals(g), log: w.length ? addLog(g) : g.log, tour: [...g.tour, { q: g.question, c }], stats }
}

const FINISH = { status: 'end', votes: {}, opened: false, ai: null }

// Son hareketten bu kadar sonra liste eski sayılır: gitmiş kişiler yeni oyunda beklenmesin.
const STALE = 2 * 3600000
const isStale = (g) => !!g.at && Date.now() - g.at > STALE

export const joinGame = (uid, name) => change((g) => ({
    players: { ...(g.status === 'lobby' && isStale(g) ? {} : g.players), [uid]: name },
    // Açılmış sonuç, yeni biri katılınca geri kapanmasın.
    ...(g.status === 'play' && isRevealed(g) ? { opened: true } : {}),
  }))

export const leaveGame = (uid) =>
  change((g) => ({ players: without(g.players, uid), votes: without(g.votes, uid) }))

// Telefonuyla katılanları boşalt; elle eklenenler kalır.
export const clearPlayers = () => change((g) => (g.status === 'lobby' ? { players: {}, votes: {} } : null))

export const addExtra = (name) =>
  change((g) => ({ extras: { ...g.extras, [`x${Date.now()}`]: name } }))

export const removeExtra = (id) => change((g) => ({ extras: without(g.extras, id) }))

export const setMode = (mode) => change((g) => (g.status === 'lobby' ? { mode } : null))

export const setSize = (size) => change((g) => (g.status === 'lobby' ? { size } : null))

export const startKimYapar = () =>
  change((g) => (g.status === 'lobby' ? { status: 'play', totals: {}, tour: [], stats: {}, ai: null, ...nextQuestion(g, g.mode) } : null))

export const vote = (round, uid, target) =>
  change((g) =>
    g.status === 'play' && g.round === round && !isRevealed(g) ? { votes: { ...g.votes, [uid]: target } } : null,
  )

export const openResult = (round) => change((g) => (g.status === 'play' && g.round === round && !g.opened ? { opened: true } : null))

// Son sorudan sonra tur biter.
export const goNext = (round) =>
  change((g) => {
    if (g.status !== 'play' || g.round !== round) return null
    const done = score(g)
    return done.tour.length >= g.size ? { ...done, ...FINISH } : { ...done, ...nextQuestion(g, g.mode) }
  })

export const endGame = (round) =>
  change((g) => (g.status === 'play' && g.round === round ? { ...(isRevealed(g) ? score(g) : {}), ...FINISH } : null))

// Yeni tur: oyuncular ve çıkmış sorular kalır (aynı soru tekrar gelmesin).
export const backToLobby = () =>
  change((g) => (g.status === 'end' ? { status: 'lobby', totals: {}, votes: {}, question: '', opened: false, tour: [], stats: {}, ai: null } : null))

// Tur sonu yorumu. Yalnız bir telefon ister (transaction), sonuç herkese aynı gelir.
// İsimler gönderilmez: kişiler K1, K2… diye gider, burada geri eşlenir.
export async function requestComments(retry = false) {
  const id = Math.random().toString(36).slice(2)
  let game = null
  await change((g) => {
    game = null
    if (g.status !== 'end' || g.tour.length < MIN_FOR_COMMENTS || (g.ai && !retry) || g.ai?.s === 'done') return null
    game = g
    return { ai: { s: 'busy', id } }
  })
  if (!game) return
  const finish = (ai) => change((g) => (g.status === 'end' && g.ai?.id === id ? { ai: { ...ai, id } } : null))
  try {
    const people = candidatesOf(game)
    const res = await fetch('/api/kimyapar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await auth.currentUser.getIdToken()}` },
      body: JSON.stringify({
        uid: auth.currentUser.uid,
        mode: game.mode,
        questions: game.tour.map((t) => t.q),
        people: people.map((p, i) => ({
          id: `K${i + 1}`,
          got: game.tour.flatMap((t, k) => (t.c[p.id] ? [[k, t.c[p.id]]] : [])),
          ...(game.stats[p.id] || {}),
        })),
      }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.people?.length) throw new Error(data.error || 'Yorum gelmedi.')
    const byKey = Object.fromEntries(people.map((p, i) => [`K${i + 1}`, p]))
    await finish({
      s: 'done',
      genel: data.genel,
      people: data.people.filter((c) => byKey[c.id]).map((c) => ({ name: byKey[c.id].name, unvan: c.unvan, yorum: c.yorum })),
    })
  } catch (e) {
    await finish({ s: 'error', msg: e.message || 'Yorum gelmedi.' })
  }
}
