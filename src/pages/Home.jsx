import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { ensureFamiliesSeeded, subscribeFamilies } from '../lib/families.js'
import { computeSettlement, formatTL, subscribeExpenses } from '../lib/expenses.js'
import { shortName } from '../lib/names.js'
import { subscribeLedger, sumLedger } from '../lib/tombala.js'
import { claimsForMe, claimsOf, isOpen, penaltiesForMe, subscribeErrands } from '../lib/errands.js'
import { useLiveGames } from '../lib/live.js'
import { subscribeQueue } from '../lib/music.js'

const GAME_ICONS = { '/tombala': '🎱', '/tabu': '🃏', '/vampir': '🧛', '/kimyapar': '👀', '/quiz': '📼' }

// Bölüm adı değil, yapılacak iş yazar: ilk kez açan da ne olacağını anlasın.
const ACTIONS = [
  { to: '/muzik', icon: '🎵', title: 'Şarkı çaldır', sub: 'Şarkını seç, sırası gelince hoparlörde çalsın' },
  { to: '/getir', icon: '🙋', title: 'Bir şey iste', sub: 'Su, buz, çay… Mutfağa kalkan getirsin' },
  { to: '/oyunlar', icon: '🎮', title: 'Oyun oyna', sub: 'Tombala, Tabu, 90’lar quiz, Vampir Köylü' },
  { to: '/album', icon: '📸', title: 'Fotoğraf yükle', sub: 'Çektiklerin herkesin albümüne düşsün' },
  { to: '/masraf', state: { add: true }, icon: '💸', title: 'Harcama yaz', sub: 'Ortak bir şey aldıysan tutarını gir' },
  { to: '/liste', icon: '🛒', title: 'Listeye bak', sub: 'Ne alınacak, kim ne getirecek' },
]

export default function Home() {
  const { user, profile, admin } = useAuth()
  const [families, setFamilies] = useState([])
  const [expenses, setExpenses] = useState([])
  const [ledger, setLedger] = useState([])
  const [errands, setErrands] = useState([])
  const live = useLiveGames()
  const [queue, setQueue] = useState([]) // yalnız sıra; music/state sık yazılır, burada dinleme (kota)

  useEffect(() => {
    if (admin) ensureFamiliesSeeded().catch(() => {})
    const u1 = subscribeFamilies(setFamilies)
    const u2 = subscribeExpenses(setExpenses)
    const u3 = subscribeLedger(setLedger)
    const u4 = subscribeErrands(setErrands, () => {})
    const u5 = subscribeQueue(setQueue)
    return () => {
      u1()
      u2()
      u3()
      u4()
      u5()
    }
  }, [admin])

  const settlement = useMemo(
    () => computeSettlement(families, expenses, sumLedger(ledger)),
    [families, expenses, ledger],
  )
  const myFamily = families.find((f) => f.id === profile?.familyId)
  const myBalance = settlement.perFamily[profile?.familyId]?.balance ?? 0

  const debt = Math.round(myBalance)
  const waiting = errands.filter((e) => isOpen(e) && !Object.keys(claimsOf(e)).length && Date.now() - (e.addedAt || 0) < 12 * 3600000)
  const arrived = claimsForMe(errands, user.uid)
  const trials = penaltiesForMe(errands, user.uid)
  const song = queue[0]

  const now = [
    ...Object.entries(live).map(([to, text]) => ({ to, icon: GAME_ICONS[to], text })),
    ...(arrived.length
      ? [{ id: 'onay', to: '/getir', icon: '👍', text: arrived.length === 1 ? `${shortName(arrived[0].c.n)} getirdi: ${arrived[0].e.item}. Onayla` : `${arrived.length} getiren onayını bekliyor` }]
      : []),
    ...(trials.length ? [{ id: 'ceza', to: '/getir', icon: '🚨', text: trials.length === 1 ? `${shortName(trials[0].broughtByName)} ceza yesin mi? Oy ver` : `${trials.length} ceza oyunu bekliyor` }] : []),
    ...(waiting.length
      ? [{ to: '/getir', icon: '🙋', text: waiting.length === 1 ? `${shortName(waiting[0].byName)} istiyor: ${waiting[0].item}` : `Mutfaktan ${waiting.length} şey bekleniyor` }]
      : []),
    ...(song ? [{ to: '/muzik', icon: '🎵', text: `Şarkı: ${song.title}` }] : []),
  ]

  return (
    <div className="space-y-5">
      <Hero name={firstName(profile?.name)} />

      {!profile?.familyId && (
        <div className="card p-4 text-sm text-amber-200">
          Seni henüz bir aileye eklemedik. Yöneticiye söyle, bir dakikada eklesin. O zamana kadar masraf ve tombala kapalı.
        </div>
      )}

      {now.length > 0 && (
        <section className="card border-gold-400/40 p-4">
          <h2 className="font-display font-bold text-gold-200">Şu an</h2>
          <ul className="mt-1 divide-y divide-white/10">
            {now.map((n) => (
              <li key={n.id || n.to}>
                <Link to={n.to} className="flex items-center gap-3 py-3">
                  <span className="text-xl">{n.icon}</span>
                  <span className="flex-1 min-w-0 truncate font-semibold">{n.text}</span>
                  <span className="text-gold-300 text-sm font-bold">Aç ›</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="mb-2 px-1 font-display text-lg font-bold">Ne yapmak istiyorsun?</h2>
        <div className="space-y-2.5">
          {ACTIONS.map((a) => (
            <Link key={a.to} to={a.to} state={a.state} className="card px-4 py-3.5 flex items-center gap-4 active:scale-[0.99] transition">
              <span className="text-3xl">{a.icon}</span>
              <span className="flex-1 min-w-0">
                <span className="block font-semibold text-slate-100">{a.title}</span>
                <span className="block text-xs text-slate-300">{a.sub}</span>
              </span>
              <span className="text-slate-500 text-xl">›</span>
            </Link>
          ))}
        </div>
      </section>

      {myFamily && (
        <Link to="/masraf" state={{ tab: 'hesap' }} className="card p-4 flex items-center gap-3">
          <span className="w-3.5 h-3.5 shrink-0 rounded-full" style={{ background: myFamily.color }} />
          <span className="flex-1 min-w-0">
            <span className="block text-xs text-slate-300">{myFamily.name} ailesinin hesabı</span>
            <span className={`block font-semibold ${debt > 0 ? 'text-emerald-400' : debt < 0 ? 'text-rose-400' : 'text-slate-100'}`}>
              {debt > 0 ? `${formatTL(myBalance)} alacağınız var` : debt < 0 ? `${formatTL(-myBalance)} borcunuz var` : 'Borcunuz yok 👌'}
            </span>
          </span>
          <span className="text-xs text-slate-300">Kime? ›</span>
        </Link>
      )}
    </div>
  )
}

const firstName = (s) => {
  const w = (s || '').trim().split(' ')[0]
  return w ? w.charAt(0).toLocaleUpperCase('tr') + w.slice(1).toLocaleLowerCase('tr') : ''
}

// Saniyede bir yalnız bu kutu yenilenir. Yılbaşından sonra "364 gün" saymaz.
function Hero({ name }) {
  const c = useCountdown()
  const two = (n) => String(n).padStart(2, '0')
  const partyOver = c.days > 330
  return (
    <section className="card px-5 py-4 text-center">
      <h1 className="font-display text-xl font-bold">
        {partyOver ? '🎉 Mutlu yıllar' : '🥂 Hoş geldin'}{name && <>, <span className="gold-text">{name}</span></>}!
      </h1>
      {partyOver ? (
        <p className="mt-1 text-sm text-slate-300">{new Date().getFullYear()} hepimize güzel gelsin.</p>
      ) : (
        <p className="mt-1 text-sm text-slate-300">
          Yeni yıla{' '}
          <b className="font-display text-lg text-gold-300 tabular-nums">
            {c.days > 0 && `${c.days} gün `}{two(c.hours)}:{two(c.minutes)}:{two(c.seconds)}
          </b>
        </p>
      )}
    </section>
  )
}

function nextNewYear() {
  const now = new Date()
  // Bir sonraki 1 Ocak 00:00
  return new Date(now.getFullYear() + 1, 0, 1, 0, 0, 0)
}

function useCountdown() {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const diff = Math.max(0, nextNewYear().getTime() - now)
  const s = Math.floor(diff / 1000)
  return {
    days: Math.floor(s / 86400),
    hours: Math.floor((s % 86400) / 3600),
    minutes: Math.floor((s % 3600) / 60),
    seconds: s % 60,
  }
}
