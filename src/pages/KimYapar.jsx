import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { useCountdown } from '../lib/countdown.js'
import { useWakeLock } from '../lib/wakeLock.js'
import { notifyGame } from '../lib/push.js'
import {
  COMMENT_SECONDS,
  MIN_FOR_COMMENTS,
  RESULT_SECONDS,
  SIZES,
  VOTE_SECONDS,
  addExtra,
  backToLobby,
  candidatesOf,
  clearPlayers,
  countVotes,
  endGame,
  goNext,
  isRevealed,
  joinGame,
  leaveGame,
  nightSummary,
  openResult,
  removeExtra,
  requestComments,
  setMode,
  setSize,
  startKimYapar,
  subscribeKimYapar,
  tourSummary,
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
  const join = () => run(async () => {
    const first = game.status === 'lobby' && !Object.keys(game.players).length
    await joinGame(uid, niceName(profile.name))
    if (first) notifyGame('kimyapar')
  })
  const shared = { game, uid, joined, join, run, busy }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-bold">👀 Kim Yapar?</h1>
        <p className="text-slate-400 text-sm">Soru gelir, herkes gizlice birini seçer, sonuç birlikte açılır. Tur bitince kimin ne olduğu ortaya çıkar 😈</p>
      </div>
      {error && <p className="card p-3 text-sm text-rose-300" role="alert">{error}</p>}
      {!game && !error && <p className="text-slate-400">Yükleniyor…</p>}
      {game?.status === 'lobby' && <Lobby {...shared} />}
      {game?.status === 'play' && <Round key={game.round} {...shared} />}
      {game?.status === 'end' && <Ending {...shared} />}
    </div>
  )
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

      <div>
        <p className="mb-2 text-sm font-semibold">Kaç soru olsun?</p>
        <div className="grid grid-cols-4 gap-2">
          {SIZES.map((n) => (
            <button
              key={n}
              onClick={() => run(() => setSize(n))}
              aria-pressed={game.size === n}
              className={`rounded-xl border py-2.5 font-bold ${game.size === n ? 'border-gold-400/50 bg-gold-500/15 text-gold-200' : 'border-white/10 bg-white/5'}`}
            >
              {n}
            </button>
          ))}
        </div>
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
                <button
                  onClick={() => run(() => (extra ? removeExtra(p.id) : leaveGame(p.id)))}
                  className="py-1.5 pr-3 text-slate-400"
                  aria-label={`${p.name} çıkar`}
                >
                  ✕
                </button>
              </li>
            )
          })}
        </ul>
        {voters > 0 && (
          <button onClick={() => confirm('Telefonuyla katılan herkes listeden çıksın mı? Oynayacaklar yeniden katılır.') && run(clearPlayers)} disabled={busy} className="btn-ghost w-full py-2.5 text-sm">
            🔄 Listeyi boşalt, yeniden katılalım
          </button>
        )}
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

      <button onClick={() => run(() => startKimYapar().then(() => notifyGame('kimyapar')))} disabled={busy || !ready} className="btn-gold w-full py-3.5 disabled:opacity-40">
        ▶️ Başlat ({game.size} soru)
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
          <span>Soru {game.tour.length + 1}/{game.size}</span>
          {!revealed && (
            <span className={`font-display text-lg font-bold tabular-nums ${left <= 5 ? 'text-rose-400' : 'text-gold-300'}`}>{left} sn</span>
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
        </>
      )}

      <div className="flex justify-center gap-6 text-xs text-slate-400">
        {joined && (
          <button onClick={() => confirm('Oyundan çıkılsın mı?') && run(() => leaveGame(uid))} className="py-2">
            Oyundan çık
          </button>
        )}
        <button onClick={() => confirm('Tur herkes için burada bitsin mi? Şimdiye kadarki cevaplar yorumlanır.') && run(() => endGame(game.round))} className="py-2">
          Turu bitir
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
  const label = game.tour.length + 1 >= game.size ? '🥁 Sonuçları açıkla' : 'Sıradaki soru →'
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
        {left > 0 ? `${label} (${left})` : label}
      </button>
    </>
  )
}

const DRUM = ['Oylar sayılıyor…', 'Dedikodular tartılıyor…', 'Kim kime ne demiş, bakılıyor…', 'Unvanlar dağıtılıyor…', 'Son itirazlar reddediliyor…']

// Tur sonu: davul sesi bekleyişi → yapay zekâ yorumları (en az 30 sn) → yeni tur.
function Ending({ game, joined, run, busy }) {
  const ai = game.ai
  const enough = game.tour.length >= MIN_FOR_COMMENTS
  const [late] = useState(ai?.s === 'done') // sonradan giren bekleyişi izlemesin
  const drum = useCountdown(6)

  useEffect(() => {
    if (joined && enough && !ai) requestComments().catch(() => {})
  }, [joined, enough, ai])

  if (enough && ai?.s !== 'error' && (ai?.s !== 'done' || (drum > 0 && !late))) return <Drumroll run={run} busy={busy} />

  const again = <button onClick={() => run(backToLobby)} disabled={busy} className="btn-gold w-full py-3.5">Yeni tur</button>
  return (
    <>
      {ai?.s === 'done' && <Comments ai={ai} run={run} busy={busy} />}
      {ai?.s === 'error' && (
        <section className="card p-4 text-center">
          <p className="text-sm text-slate-300">Yorumlar gelmedi. {ai.msg}</p>
          <button onClick={() => run(async () => void requestComments(true))} disabled={busy} className="btn-ghost mt-3 w-full py-3 text-sm">🔁 Yorumları tekrar iste</button>
        </section>
      )}
      {enough && <WhoIsWhat game={game} />}
      <Medals game={game} />
      {ai?.s !== 'done' && again}
    </>
  )
}

function Drumroll({ run, busy }) {
  const left = useCountdown(75) // isteyen telefon kapandıysa burada takılmasın
  return (
    <section className="card p-8 text-center" role="status">
      <div className="text-7xl motion-safe:animate-bounce">🥁</div>
      <h2 className="mt-4 font-display text-2xl font-bold gold-text">Sonuçlar açıklanıyor</h2>
      <p key={Math.floor(left / 3)} className="mt-2 text-slate-300 animate-pop">{DRUM[Math.floor((75 - left) / 3) % DRUM.length]}</p>
      {left === 0 && (
        <div className="mt-5 space-y-2">
          <button onClick={() => run(async () => void requestComments(true))} disabled={busy} className="btn-gold w-full py-3">🔁 Tekrar dene</button>
          <button onClick={() => run(backToLobby)} disabled={busy} className="btn-ghost w-full py-3 text-sm">Yorumsuz devam et</button>
        </div>
      )}
    </section>
  )
}

function Comments({ ai, run, busy }) {
  const left = useCountdown(COMMENT_SECONDS)
  const shown = COMMENT_SECONDS - left + 1 // saniyede bir kişi açılır
  return (
    <>
      <section className="card border-gold-400/50 p-5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-display text-xl font-bold gold-text">😈 Karneler geldi!</h2>
          {left > 0 && <span className="text-sm tabular-nums text-slate-300">{left} sn</span>}
        </div>
        <p className="mt-2 text-sm text-slate-200">{ai.genel}</p>
        <ul className="mt-3 divide-y divide-white/10">
          {ai.people.slice(0, shown).map((p) => (
            <li key={p.name} className="py-3 animate-pop">
              <b className="font-display text-gold-200">{p.name}</b>
              <span className="block text-sm font-semibold text-rose-300">{p.unvan}</span>
              <p className="mt-1 text-sm text-slate-200">{p.yorum}</p>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-slate-400">Yapay zekâ oylara bakıp takıldı, ciddiye almayın 😄</p>
      </section>
      <button onClick={() => run(backToLobby)} disabled={busy || left > 0} className="btn-gold w-full py-3.5">
        {left > 0 ? `Yeni tur (${left})` : 'Yeni tur'}
      </button>
    </>
  )
}

// Yorumdan bağımsız, gerçek oylara göre: kim hangi soruda birinci seçildi.
function WhoIsWhat({ game }) {
  return (
    <section className="card p-4">
      <h2 className="font-display text-lg font-bold">🔍 Gerçekte kim neymiş?</h2>
      <p className="text-xs text-slate-300">Oylarınıza göre, herkesin birinci seçildiği sorular</p>
      <ul className="mt-2 divide-y divide-white/10">
        {tourSummary(game).map((r) => (
          <li key={r.id} className="py-3">
            <div className="flex items-baseline justify-between gap-2">
              <b className="font-display text-gold-200">{r.name}</b>
              <span className="shrink-0 text-xs text-slate-300">{r.wins.length ? `${r.wins.length} soruda birinci` : r.votes ? `${r.votes} oy` : 'hiç oy almadı'}</span>
            </div>
            {r.wins.length ? (
              <ul className="mt-1 space-y-1 text-sm">
                {r.wins.map((w) => (
                  <li key={w.q} className="flex justify-between gap-3">
                    <span className="min-w-0 text-slate-200">{w.q}</span>
                    <span className="shrink-0 tabular-nums text-slate-400">{w.n}/{w.all}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-slate-300">Hiçbir soruda birinci çıkmadı, temiz 😇</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

function Medals({ game }) {
  const rows = candidatesOf(game)
    .map((p) => ({ ...p, n: game.totals[p.id] || 0 }))
    .filter((p) => p.n > 0)
    .sort((a, b) => b.n - a.n)
  return (
    <>
      <section className="card p-5">
        <h2 className="text-center font-display text-lg font-bold">Bu turda en çok oy alanlar</h2>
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
    </>
  )
}
