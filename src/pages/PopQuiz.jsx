import { useEffect, useState } from 'react'
import { shortName } from '../lib/names.js'
import { useAuth } from '../context/AuthContext.jsx'
import { subscribeFamilies } from '../lib/families.js'
import { useCountdown } from '../lib/countdown.js'
import { useWakeLock } from '../lib/wakeLock.js'
import { notifyGame } from '../lib/push.js'
import { POP_QUIZ } from '../data/popQuiz.js'
import {
  RESULT_SECONDS, ROUNDS, SECONDS, answer, best, clearQuizPlayers, endQuiz, fastest, isOpen, joinQuiz, leaveQuiz, nextQuestion, nightTotals, openAnswer, scores, startQuiz,
  subscribePopQuiz, toLobby, waiting,
} from '../lib/popQuiz.js'

const niceName = (s = '') =>
  s.split(' ').filter(Boolean).map((w) => w.charAt(0).toLocaleUpperCase('tr') + w.slice(1).toLocaleLowerCase('tr')).join(' ')

const TOPIC = { '🎵': 'Müzik', '📺': 'Televizyon', '🧸': 'Çocukluk', '🎬': 'Sinema', '💾': 'Teknoloji', '⚽': 'Spor', '🗞️': 'Olaylar' }

export default function PopQuiz() {
  useWakeLock()
  const { user, profile, admin } = useAuth()
  const uid = user.uid
  const [game, setGame] = useState(null)
  const [families, setFamilies] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const u1 = subscribePopQuiz(setGame, () => setError('Oyun açılmadı, sayfayı yenile.'))
    const u2 = subscribeFamilies(setFamilies)
    return () => {
      u1()
      u2()
    }
  }, [])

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
  const name = niceName(profile.name)
  const shared = {
    game, uid, families, run, busy, name,
    joined: !!game?.players[uid],
    join: () => run(async () => {
      const first = game.status === 'lobby' && !Object.keys(game.players).length
      await joinQuiz(uid, name, profile.familyId)
      if (first) notifyGame('quiz')
    }),
    boss: admin || game?.host === uid,
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-bold">📼 80’ler 90’lar Quiz</h1>
        <p className="text-slate-300 text-sm">Herkes kendi telefonundan cevaplar, aileler yarışır.</p>
      </div>
      {error && <p className="card p-3 text-sm text-rose-300" role="alert">{error}</p>}
      {!game && !error && <p className="text-slate-400">Yükleniyor…</p>}
      {game?.status === 'lobby' && <Lobby {...shared} />}
      {game?.status === 'play' && <Question key={game.idx} {...shared} />}
      {game?.status === 'end' && <Ending {...shared} />}
    </div>
  )
}

const TITLES = { '🎵': 'Müzik kutusu', '📺': 'TV kurdu', '🧸': 'İçindeki çocuk', '🎬': 'Sinema gurmesi', '💾': 'Teknoloji dedesi', '⚽': 'Spor spikeri', '🗞️': 'Canlı tarih' }

// Gece boyu tüm yarışmaların toplamı ve unvanlar.
function Night({ game, families }) {
  const t = nightTotals(game.log)
  if (!t.people.length) return null
  const fam = Object.fromEntries(families.map((f) => [f.id, f]))
  const titles = [
    ['👑', 'Gecenin şampiyonu', best(t.people, (p) => p.points), 'puan'],
    ['⚡', 'En hızlı parmak', best(t.people, (p) => p.fast), 'kez en hızlı'],
    ...Object.entries(TITLES).map(([k, name]) => [k, name, best(t.people, (p) => p.topics[k] || 0, 2), 'doğru']),
    ['🎲', 'En çok sallayan', best(t.people, (p) => p.wrong, 3), 'yanlış'],
  ].filter((x) => x[2])
  return (
    <section className="card p-4">
      <h2 className="font-display text-lg font-bold">🌙 Bu gece kim ne oldu?</h2>
      <p className="text-xs text-slate-300">{game.log.length} yarışmanın toplamı</p>
      <ul className="mt-2 divide-y divide-white/10">
        {titles.map(([icon, title, b, unit]) => (
          <li key={title} className="flex items-center gap-3 py-2.5">
            <span className="text-2xl">{icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-slate-300">{title}</span>
              <span className="block font-semibold text-gold-200">{b.names.join(' & ')}</span>
            </span>
            <span className="shrink-0 text-xs text-slate-300">{b.n} {unit}</span>
          </li>
        ))}
      </ul>
      {t.families.length > 1 && (
        <p className="mt-3 border-t border-white/10 pt-3 text-sm">
          {t.families.map((f, i) => (
            <span key={f.id} className="mr-4 inline-block">{['🥇', '🥈', '🥉'][i] || `${i + 1}.`} {fam[f.id]?.name || 'Aile'} <b className="text-gold-300">{f.points}</b></span>
          ))}
        </p>
      )}
    </section>
  )
}

function Lobby({ families, game, uid, joined, join, run, busy, name }) {
  const people = Object.entries(game.players)
  return (
    <>
      {!joined && (
        <button onClick={join} disabled={busy} className="btn-gold w-full py-3.5">
          🙋 Katıl
        </button>
      )}
      <section className="card p-4 space-y-3">
        <h2 className="font-display font-bold">Katılanlar ({people.length})</h2>
        {people.length === 0 && <p className="text-sm text-slate-300">Henüz kimse yok, ilk sen katıl.</p>}
        <ul className="flex flex-wrap gap-2">
          {people.map(([id, p]) => (
            <li key={id} className="flex items-center rounded-full border border-white/10 bg-white/5 text-sm">
              <span className="py-1.5 px-3">{p.name}</span>
              <button onClick={() => run(() => leaveQuiz(id))} className="py-1.5 pr-3 text-slate-400" aria-label={`${p.name} çıkar`}>✕</button>
            </li>
          ))}
        </ul>
        {people.length > 0 && (
          <button onClick={() => confirm('Telefonuyla katılan herkes listeden çıksın mı? Oynayacaklar yeniden katılır.') && run(clearQuizPlayers)} disabled={busy} className="btn-ghost w-full py-2.5 text-sm">
            🔄 Listeyi boşalt, yeniden katılalım
          </button>
        )}
      </section>
      {joined && (
        <button onClick={() => run(() => startQuiz(uid, name).then(() => notifyGame('quiz')))} disabled={busy} className="btn-gold w-full py-3.5">
          ▶️ Herkes tamam, başlat
        </button>
      )}
      <p className="text-center text-xs text-slate-300">
        {ROUNDS} soru, her birine {SECONDS} saniye. Doğru 10 puan, en hızlı doğruya +5. Başlatan kişi soruları ilerletir.
      </p>
      <Night game={game} families={families} />
    </>
  )
}

function Question({ game, uid, joined, join, boss, families, run, busy }) {
  const { idx } = game
  const { q, o } = game.qs[idx]
  const [topic, text, ...options] = POP_QUIZ[q]
  const mine = game.answers[idx]?.[uid]
  const open = isOpen(game)
  const [left, setLeft] = useState(SECONDS)
  const [picked, setPicked] = useState(null)
  const [fail, setFail] = useState(false)
  const choice = mine ? mine.c : picked

  // Süre her telefonda soru ekrana gelince başlar (telefon saatleri farklı olabilir).
  useEffect(() => {
    if (open) return
    const end = Date.now() + SECONDS * 1000
    const t = setInterval(() => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 250)
    // Başlatanın telefonu kapanmış olsa bile cevap açılsın: diğerleri birkaç saniye sonra dener.
    const t2 = setTimeout(() => openAnswer(idx).catch(() => {}), SECONDS * 1000 + (game.host === uid ? 500 : 4000))
    return () => {
      clearInterval(t)
      clearTimeout(t2)
    }
  }, [open, idx, uid, game.host])

  const choose = async (c) => {
    setPicked(c)
    setFail(false)
    try {
      await answer(idx, uid, c)
    } catch {
      setPicked(null)
      setFail(true)
    }
  }

  const winner = open && fastest(game, idx)
  const last = idx + 1 === game.qs.length
  const rest = waiting(game)
  const before = idx > 0 && POP_QUIZ[game.qs[idx - 1].q]

  return (
    <>
      <div className="flex items-center justify-between text-sm">
        <span className="text-slate-300">{topic} {TOPIC[topic]} · {idx + 1}/{game.qs.length}</span>
        {!open && <span className={`font-display text-xl font-bold tabular-nums ${left <= 5 ? 'text-rose-400' : 'text-gold-300'}`}>{left}</span>}
      </div>
      <h2 className="card p-5 text-center font-display text-xl font-bold leading-snug">{text}</h2>

      {!joined && (
        <button onClick={join} disabled={busy} className="btn-gold w-full py-3">🙋 Ben de katılayım</button>
      )}

      <div className="space-y-2.5">
        {[...o].map(Number).map((c) => {
          const who = Object.entries(game.answers[idx] || {}).filter(([id, a]) => a.c === c && game.players[id]).map(([id]) => shortName(game.players[id].name))
          const look = open
            ? c === 0 ? 'border-emerald-400/70 bg-emerald-500/25' : choice === c ? 'border-rose-400/60 bg-rose-500/20' : 'border-white/10 bg-white/5 opacity-60'
            : choice === c ? 'border-gold-400 bg-gold-500/25' : 'border-white/15 bg-night-800'
          return (
            <button
              key={c}
              onClick={() => choose(c)}
              disabled={!joined || open || choice != null || left === 0}
              className={`w-full rounded-xl border px-4 py-3.5 text-left font-semibold transition ${look}`}
            >
              {open && c === 0 && '✓ '}{options[c]}
              {open && who.length > 0 && <span className="mt-0.5 block text-xs font-normal text-slate-200">{who.join(', ')}</span>}
            </button>
          )
        })}
      </div>

      {fail && <p className="text-center text-sm text-rose-300" role="alert">Cevabın gitmedi, tekrar dokun.</p>}
      {!open && (
        <p className="text-center text-sm text-slate-300" role="status">
          {choice != null ? 'Cevabın alındı. ' : ''}
          {rest.length > 0 && `Beklenen: ${rest.slice(0, 4).map((id) => shortName(game.players[id].name)).join(', ')}${rest.length > 4 ? ` +${rest.length - 4}` : ''}`}
        </p>
      )}
      {open && (
        <p className="text-center font-semibold" role="status">
          {winner ? `⚡ En hızlı doğru: ${game.players[winner].name}` : 'Kimse bilemedi 😅'}
        </p>
      )}

      {!open && before && (
        <p className="text-center text-xs text-slate-300">Önceki: {before[1]} <b className="text-gold-300">{before[2]}</b></p>
      )}

      {boss ? (
        <div className="space-y-2">
          {open ? (
            <NextButton last={last} busy={busy} onClick={() => run(() => nextQuestion(idx))} />
          ) : (
            <button onClick={() => run(() => openAnswer(idx))} disabled={busy} className="btn-ghost w-full py-3.5">
              Beklemeden cevabı aç
            </button>
          )}
          <button onClick={() => confirm('Yarışma bitsin mi?') && run(endQuiz)} className="w-full py-2 text-xs text-slate-400">Yarışmayı bitir</button>
        </div>
      ) : (
        open && <p className="text-center text-xs text-slate-300">{game.hostName} sıradaki soruya geçecek.</p>
      )}
      {open && <Board game={game} families={families} />}
    </>
  )
}

// Cevap bir süre ekranda kalsın, herkes görsün.
function NextButton({ last, busy, onClick }) {
  const left = useCountdown(RESULT_SECONDS)
  const label = last ? '🏁 Sonuçları göster' : 'Sıradaki soru ›'
  return (
    <button onClick={onClick} disabled={busy || left > 0} className="btn-gold w-full py-3.5">
      {left > 0 ? `${label} (${left})` : label}
    </button>
  )
}

function Board({ game, families, full }) {
  const s = scores(game)
  const fam = Object.fromEntries(families.map((f) => [f.id, f]))
  const medal = (list, i) => ['🥇', '🥈', '🥉'][list.findIndex((x) => x.points === list[i].points)] || i + 1
  return (
    <section className="card p-4 space-y-4">
      {s.families.length > 1 && (
        <div>
          <h3 className="font-display font-bold">Aileler <span className="text-xs font-normal text-slate-300">(kişi başı ortalama)</span></h3>
          <ul className="mt-2 space-y-2">
            {s.families.map((f, i) => (
              <li key={f.id} className="flex items-center gap-3">
                <span className="w-6 text-center">{medal(s.families, i)}</span>
                <span className="w-3 h-3 rounded-full" style={{ background: fam[f.id]?.color }} />
                <span className="flex-1 font-semibold">{fam[f.id]?.name || 'Aile'}</span>
                <b className="text-gold-300 tabular-nums">{f.points}</b>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div>
        <h3 className="font-display font-bold">Kişiler</h3>
        <ul className="mt-2 space-y-1.5 text-sm">
          {s.people.slice(0, full ? 50 : 5).map((p, i, l) => (
            <li key={p.uid} className="flex items-center gap-3">
              <span className="w-6 text-center">{medal(l, i)}</span>
              <span className="flex-1 truncate">{p.name}</span>
              <span className="font-semibold tabular-nums">{p.points}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function Ending({ game, families, run, busy, uid, name, joined, join }) {
  const { people } = scores(game)
  const top = people.filter((p) => p.points > 0 && p.points === people[0].points)
  return (
    <>
      <div className="card p-6 text-center">
        <div className="text-5xl">🏆</div>
        <p className="mt-2 font-display text-xl font-bold gold-text">{top.length ? top.map((p) => p.name).join(' & ') : 'Bu sefer kazanan yok'}</p>
        {top.length > 0 && <p className="text-sm text-slate-300">80’ler ve 90’ların hafızası</p>}
      </div>
      <Board game={game} families={families} full />
      <Night game={game} families={families} />
      {joined ? (
        <button onClick={() => run(() => startQuiz(uid, name).then(() => notifyGame('quiz')))} disabled={busy} className="btn-gold w-full py-3.5">🔁 Yeni sorularla tekrar</button>
      ) : (
        <button onClick={join} disabled={busy} className="btn-gold w-full py-3.5">🙋 Sonraki tura katıl</button>
      )}
      <button onClick={() => run(toLobby)} disabled={busy} className="btn-ghost w-full py-3">Katılanlar ekranına dön</button>
    </>
  )
}
