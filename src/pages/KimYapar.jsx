import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { useWakeLock } from '../lib/wakeLock.js'
import {
  RESULT_SECONDS,
  VOTE_SECONDS,
  addExtra,
  backToLobby,
  candidatesOf,
  countVotes,
  endGame,
  goNext,
  isRevealed,
  joinGame,
  leaveGame,
  nightSummary,
  openResult,
  removeExtra,
  setMode,
  skipQuestion,
  startKimYapar,
  subscribeKimYapar,
  vote,
  waitingFor,
} from '../lib/kimYapar.js'

const niceName = (s = '') =>
  s
    .split(' ')
    .filter(Boolean)
    .map((w) => w.charAt(0).toLocaleUpperCase('tr') + w.slice(1).toLocaleLowerCase('tr'))
    .join(' ')

const MODES = [
  { id: 'yetiskin', title: '🍷 Yetişkin', sub: 'Biraz iğneleyici' },
  { id: 'aile', title: '👨‍👩‍👧 Aile', sub: 'Çocuklarla birlikte' },
]

export default function KimYapar() {
  useWakeLock()
  const { user, profile } = useAuth()
  const uid = user.uid
  const [game, setGame] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => subscribeKimYapar(setGame, () => setError('Oyun okunamadı, sayfayı yenile.')), [])

  const run = async (action) => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await action()
    } catch {
      setError('Olmadı, internetini kontrol edip tekrar dene.')
    } finally {
      setBusy(false)
    }
  }

  const joined = !!game?.players[uid]
  const join = () => run(() => joinGame(uid, niceName(profile.name)))
  const shared = { game, uid, joined, join, run, busy }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-bold">👀 Kim Yapar?</h1>
        <p className="text-slate-400 text-sm">Soru gelir, herkes gizlice birini seçer, sonuç birlikte açılır.</p>
      </div>
      {error && <p className="card p-3 text-sm text-rose-300" role="alert">{error}</p>}
      {!game && !error && <p className="text-slate-400">Yükleniyor…</p>}
      {game?.status === 'lobby' && <Lobby {...shared} />}
      {game?.status === 'play' && <Round key={game.round} {...shared} />}
      {game?.status === 'end' && <Ending {...shared} />}
    </div>
  )
}

// Ekrana geldiği andan itibaren geri sayar (telefon saatleri farklı olabilir, ortak saat kullanma).
function useCountdown(seconds) {
  const [left, setLeft] = useState(seconds)
  useEffect(() => {
    const end = Date.now() + seconds * 1000
    const t = setInterval(() => {
      const s = Math.max(0, Math.ceil((end - Date.now()) / 1000))
      setLeft(s)
      if (!s) clearInterval(t)
    }, 250)
    return () => clearInterval(t)
  }, [seconds])
  return left
}

function Night({ log }) {
  const rows = nightSummary(log)
  if (!rows.length) return null
  return (
    <section className="card p-4">
      <h2 className="font-display text-lg font-bold">🌙 Bu gece kim ne oldu?</h2>
      <ul className="mt-2 divide-y divide-white/10">
        {rows.map((r, i) => (
          <li key={r.name} className="py-3">
            <div className="flex items-center justify-between">
              <span className="font-display font-bold text-gold-200">{i === 0 && '👑 '}{r.name}</span>
              <span className="text-xs text-slate-300">{r.qs.length} kez seçildi</span>
            </div>
            <ul className="mt-1 space-y-1 text-sm text-slate-200">
              {r.qs.map((q, k) => <li key={k}>• {q}</li>)}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Lobby({ game, uid, joined, join, run, busy }) {
  const [name, setName] = useState('')
  const people = candidatesOf(game)
  const voters = Object.keys(game.players).length
  const ready = voters >= 2 && people.length >= 3

  const add = (e) => {
    e.preventDefault()
    const n = niceName(name.trim())
    if (!n) return
    run(async () => {
      await addExtra(n)
      setName('')
    })
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        {MODES.map((m) => (
          <button
            key={m.id}
            onClick={() => run(() => setMode(m.id))}
            aria-pressed={game.mode === m.id}
            className={`rounded-xl border p-3 text-left transition ${
              game.mode === m.id ? 'border-gold-400/50 bg-gold-500/15' : 'border-white/10 bg-white/5'
            }`}
          >
            <span className="block font-bold text-sm">{m.title}</span>
            <span className="block text-xs text-slate-400">{m.sub}</span>
          </button>
        ))}
      </div>

      {!joined && (
        <button onClick={join} disabled={busy} className="btn-gold w-full py-3.5">
          🙋 Oyuna katıl
        </button>
      )}

      <section className="card p-4 space-y-3">
        <h2 className="font-display font-bold">Oyundakiler ({people.length})</h2>
        {people.length === 0 && <p className="text-sm text-slate-400">Henüz kimse yok, ilk sen katıl.</p>}
        <ul className="flex flex-wrap gap-2">
          {people.map((p) => {
            const extra = p.id in game.extras
            return (
              <li key={p.id} className="flex items-center rounded-full border border-white/10 bg-white/5 text-sm">
                <span className="py-1.5 pl-3 pr-3">{p.name}</span>
                {(extra || p.id === uid) && (
                  <button
                    onClick={() => run(() => (extra ? removeExtra(p.id) : leaveGame(uid)))}
                    className="py-1.5 pr-3 text-slate-400"
                    aria-label={`${p.name} çıkar`}
                  >
                    ✕
                  </button>
                )}
              </li>
            )
          })}
        </ul>
        <form onSubmit={add} className="flex gap-2">
          <input
            className="input py-2.5 flex-1"
            placeholder="Telefonu olmayanı ekle"
            value={name}
            maxLength={30}
            onChange={(e) => setName(e.target.value)}
          />
          <button disabled={busy || !name.trim()} className="btn-ghost px-4 text-sm shrink-0">Ekle</button>
        </form>
        <p className="text-xs text-slate-500">Elle eklenenler oy veremez ama seçilebilir.</p>
      </section>

      <button onClick={() => run(startKimYapar)} disabled={busy || !ready} className="btn-gold w-full py-3.5 disabled:opacity-40">
        ▶️ Başlat
      </button>
      {!ready && (
        <p className="text-center text-xs text-slate-400">En az 2 kişi telefonundan katılmalı, toplam 3 kişi olmalı.</p>
      )}
      <Night log={game.log} />
    </>
  )
}

function Round({ game, uid, joined, join, run, busy }) {
  const people = candidatesOf(game)
  const waiting = waitingFor(game)
  const mine = game.votes[uid]
  const revealed = isRevealed(game)
  const voters = Object.keys(game.players).length
  const left = useCountdown(VOTE_SECONDS)
  const anyVote = Object.keys(game.votes).length > 0
  const prev = game.log.at(-1)

  // Süre bitince sonuç açılır; hiç oy yoksa ilk oyu bekler. Aynı anda deneyenler transaction'da elenir.
  useEffect(() => {
    if (left === 0 && anyVote && !revealed) openResult(game.round).catch(() => {})
  }, [left, anyVote, revealed, game.round])

  return (
    <>
      <section className="card p-6 text-center">
        <div className="flex justify-between text-sm text-slate-300">
          <span>{game.round}. soru</span>
          {!revealed && (
            <span className={`font-display text-lg font-bold tabular-nums ${left <= 10 ? 'text-rose-400' : 'text-gold-300'}`}>{left} sn</span>
          )}
        </div>
        <h2 key={game.round} className="mt-2 font-display text-2xl font-bold leading-snug animate-pop">{game.question}</h2>
      </section>

      {revealed ? (
        <Result game={game} uid={uid} run={run} busy={busy} />
      ) : (
        <>
          {joined ? (
            <div className="grid grid-cols-2 gap-2">
              {people.map((p) => (
                <button
                  key={p.id}
                  onClick={() => run(() => vote(game.round, uid, p.id))}
                  aria-pressed={mine === p.id}
                  className={`min-h-[3.25rem] rounded-xl border px-3 py-2 text-sm font-semibold transition active:scale-95 ${
                    mine === p.id ? 'border-gold-400/60 bg-gold-500/20 text-gold-200' : 'border-white/10 bg-white/5'
                  }`}
                >
                  {p.name}
                  {p.id === uid && <span className="font-normal text-slate-400"> (sen)</span>}
                </button>
              ))}
            </div>
          ) : (
            <button onClick={join} disabled={busy} className="btn-gold w-full py-3.5">🙋 Ben de katılayım</button>
          )}

          <div className="card p-3 text-center text-sm">
            <b className="gold-text">{voters - waiting.length}/{voters}</b> oy verildi
            <p className="mt-1 text-xs text-slate-400">
              Beklenen: {waiting.map((id) => game.players[id]).join(', ')}
            </p>
          </div>
          {prev && (
            <p className="px-2 text-center text-xs text-slate-300">
              Önceki: {prev.q} <b className="text-gold-300">{prev.w.join(' ve ')}</b> ({prev.n} oy)
            </p>
          )}
          <div className="flex gap-2">
            <button onClick={() => run(() => skipQuestion(game.round))} disabled={busy} className="btn-ghost flex-1 py-3 text-sm">
              ⏭️ Soruyu geç
            </button>
            <button
              onClick={() => confirm('Herkes oy vermedi. Sonuç yine de açılsın mı?') && run(() => openResult(game.round))}
              disabled={busy || waiting.length === voters}
              className="btn-ghost flex-1 py-3 text-sm disabled:opacity-40"
            >
              👀 Sonucu aç
            </button>
          </div>
        </>
      )}

      <div className="flex justify-center gap-6 text-xs text-slate-400">
        {joined && (
          <button onClick={() => confirm('Oyundan çıkılsın mı?') && run(() => leaveGame(uid))} className="py-2">
            Oyundan çık
          </button>
        )}
        <button onClick={() => confirm('Oyun herkes için bitsin mi?') && run(() => endGame(game.round))} className="py-2">
          Oyunu bitir
        </button>
      </div>
    </>
  )
}

function Result(props) {
  const suspense = useCountdown(3)
  if (suspense > 0)
    return (
      <section className="card p-8 text-center" role="status">
        <p className="text-slate-300">Oylar tamam, sonuç geliyor…</p>
        <p className="mt-2 font-display text-5xl font-bold gold-text">{suspense}</p>
      </section>
    )
  return <ResultCard {...props} />
}

function ResultCard({ game, uid, run, busy }) {
  const left = useCountdown(RESULT_SECONDS)
  const counts = countVotes(game.votes)
  const rows = candidatesOf(game)
    .map((p) => ({ ...p, n: counts[p.id] || 0 }))
    .filter((p) => p.n > 0)
    .sort((a, b) => b.n - a.n)
  const top = rows[0]?.n || 0
  const winners = rows.filter((r) => r.n === top)
  const me = counts[uid] || 0

  return (
    <>
      <section className="card p-5 space-y-4">
        <p className="text-center font-display text-3xl font-bold gold-text animate-pop">
          {winners.length ? `${winners.map((w) => w.name).join(' ve ')}!` : 'Kimse seçilmedi'}
        </p>
        <ul className="space-y-2.5">
          {rows.map((r) => (
            <li key={r.id} className="text-sm">
              <div className="flex justify-between">
                <span className={r.n === top ? 'font-bold' : ''}>{r.name}</span>
                <span className="tabular-nums text-slate-300">{r.n} oy</span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className={`h-full rounded-full ${r.n === top ? 'bg-gold-400' : 'bg-white/30'}`}
                  style={{ width: `${(r.n / top) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
        {me > 0 && <p className="text-center text-sm text-slate-300">{me} kişi seni seçti 😄</p>}
      </section>
      <button onClick={() => run(() => goNext(game.round))} disabled={busy || left > 0} className="btn-gold w-full py-3.5">
        {left > 0 ? `Sıradaki soru (${left})` : 'Sıradaki soru →'}
      </button>
    </>
  )
}

function Ending({ game, run, busy }) {
  const rows = candidatesOf(game)
    .map((p) => ({ ...p, n: game.totals[p.id] || 0 }))
    .filter((p) => p.n > 0)
    .sort((a, b) => b.n - a.n)
  return (
    <>
      <Night log={game.log} />
      <section className="card p-5">
        <h2 className="text-center font-display text-lg font-bold">Bu oyunda en çok oy alanlar</h2>
        {rows.length === 0 && <p className="mt-3 text-center text-sm text-slate-400">Hiç oy verilmedi.</p>}
        <ol className="mt-4 space-y-2.5">
          {rows.map((r, i) => (
            <li key={r.id} className="flex items-center gap-3">
              <span className="w-7 text-center">{['🥇', '🥈', '🥉'][i] || i + 1}</span>
              <span className="flex-1 font-semibold">{r.name}</span>
              <span className="text-sm tabular-nums text-slate-300">{r.n} oy</span>
            </li>
          ))}
        </ol>
      </section>
      <button onClick={() => run(backToLobby)} disabled={busy} className="btn-gold w-full py-3.5">Yeni oyun</button>
    </>
  )
}
