import { useEffect, useMemo, useState } from 'react'
import { subscribeUsers } from '../lib/users.js'
import { niceName, shortName } from '../lib/names.js'
import { useAuth } from '../context/AuthContext.jsx'
import {
  addErrand,
  addOffer,
  judgeClaim,
  claimsForMe,
  claimErrand,
  claimsOf,
  giveBonus,
  isBonus,
  canVote,
  penaltiesForMe,
  votePenalty,
  VOTES_NEEDED,
  kindnessBoard,
  removeErrand,
  isOffer,
  okCount,
  unclaimErrand,
  requestBoard,
  servedCount,
  subscribeErrands,
  toggleAlsoWant,
} from '../lib/errands.js'

const QUICK = [
  'su', 'çay', 'kahve', 'kola', 'ayran', 'süt', 'buz', 'bardak',
  'peçete', 'çatal', 'kaşık', 'tabak', 'ekmek', 'meze', 'çerez', 'cips',
  'meyve', 'şarap', 'bira', 'rakı', 'kokteyl',
]

// İlk harfi büyük (Türkçe: i→İ).
const capTr = (s = '') => (s ? s.charAt(0).toLocaleUpperCase('tr') + s.slice(1) : s)

// İsimleri düzgün biçime çevir: "DOĞAN BAHARÖZÜ" → "Doğan Baharözü".

// İsteğe göre sade ikon (bulamazsa 🛎️).
const ICONS = [
  [['su'], '💧'],
  [['çay'], '🍵'],
  [['kahve', 'nescafe'], '☕'],
  [['buz'], '🧊'],
  [['peçete', 'havlu', 'mendil'], '🧻'],
  [['çatal'], '🍴'],
  [['kaşık'], '🥄'],
  [['bıçak'], '🔪'],
  [['tabak'], '🍽️'],
  [['kola', 'gazoz', 'soda', 'meşrubat', 'fanta', 'sprite'], '🥤'],
  [['ayran', 'süt', 'yoğurt'], '🥛'],
  [['bardak'], '🥛'],
  [['ekmek'], '🍞'],
  [['tuz'], '🧂'],
  [['biber'], '🌶️'],
  [['şeker'], '🍬'],
  [['limon'], '🍋'],
  [['meyve', 'elma'], '🍎'],
  [['cips'], '🍟'],
  [['çerez', 'kuruyemiş', 'fıstık', 'fındık', 'leblebi'], '🥜'],
  [['meze', 'zeytin'], '🫒'],
  [['sigara'], '🚬'],
  [['çakmak'], '🔥'],
  [['çöp'], '🗑️'],
  [['şarap'], '🍷'],
  [['bira'], '🍺'],
  [['rakı', 'viski', 'votka'], '🥃'],
  [['kokteyl', 'kokteyil', 'mojito', 'margarita'], '🍸'],
  [['kadeh', 'şampanya'], '🥂'],
]

const itemIcon = (item = '') => {
  const s = item.toLocaleLowerCase('tr')
  for (const [keys, ic] of ICONS) if (keys.some((k) => s.includes(k))) return ic
  return '🛎️'
}

export default function Errands() {
  const { profile, user, admin } = useAuth()
  const uid = user?.uid
  const [errands, setErrands] = useState([])
  const [input, setInput] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    const u = subscribeErrands(setErrands, (e) => setErr(e?.code || e?.message || 'okuma hatası'))
    return () => u()
  }, [])

  const open = useMemo(
    () => errands.filter((e) => e.status !== 'done').sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0)),
    [errands],
  )
  const act = (action) => action.catch(() => alert('Olmadı, internetini kontrol edip tekrar dene.'))
  const done = useMemo(
    () => errands.filter((e) => e.status === 'done' && !isBonus(e)).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)),
    [errands],
  )
  const bonuses = useMemo(() => errands.filter((b) => isBonus(b) && b.vote !== 'no').sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)), [errands])
  const board = useMemo(() => kindnessBoard(errands), [errands])
  const askers = useMemo(() => requestBoard(errands), [errands])

  const ask = async (text) => {
    const item = (text ?? input).trim()
    if (!item) return
    try {
      await addErrand({ item, uid, name: profile?.name })
      setInput('')
    } catch (e) {
      if (e?.code === 'permission-denied') {
        alert('Eklenemedi. Yöneticiye haber ver (izin: errands).')
      } else {
        alert(`Eklenemedi: ${e?.code || e?.message || 'hata'}`)
      }
    }
  }

  const offer = () => {
    const item = input.trim()
    if (item) act(addOffer({ item, uid, name: profile?.name }).then(() => setInput('')))
  }
  const forMe = claimsForMe(errands, uid)
  const trials = penaltiesForMe(errands, uid).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0))
  const claimProps = { uid, name: profile?.name, act }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold">🙋 Bir şey iste</h1>
        <p className="text-slate-400 text-sm">İstediğine dokun, herkes görsün. Getiren “Ben getirdim” der, onaylayan her kişi ona 1 puan kazandırır.</p>
      </div>

      {err && (
        <div className="card p-3 text-xs text-rose-300 bg-rose-500/10 border-rose-500/30">
          İstekler açılmadı, sayfayı yenile. Düzelmezse yöneticiye söyle ({err}).
        </div>
      )}

      {/* Onaylama en üstte: aşağıda kalınca kimse bulamıyordu. */}
      {forMe.length > 0 && (
        <section className="card border-gold-400/50 p-4">
          <h2 className="font-display font-bold text-gold-200">👍 Onayını bekleyenler</h2>
          <p className="text-xs text-slate-300">Getirdiyse onayla, 1 puan alsın. Getirmediyse reddet.</p>
          <ul className="mt-2 divide-y divide-white/10">
            {forMe.slice(0, 6).map(({ e, by, c }) => (
              <li key={e.id + by} className="flex items-center gap-2 py-2.5">
                <span className="text-2xl">{itemIcon(e.item)}</span>
                <span className="min-w-0 flex-1 text-sm">
                  <b className="block break-words">{capTr(e.item)}</b>
                  <span className="text-slate-300">{niceName(c.n)} getirdi</span>
                </span>
                <button onClick={() => act(judgeClaim(e.id, by, uid, profile?.name, 'no'))} className="btn-ghost shrink-0 px-3 py-2.5 text-sm">
                  Reddet
                </button>
                <button onClick={() => act(judgeClaim(e.id, by, uid, profile?.name, 'ok'))} className="btn-gold shrink-0 px-3 py-2.5 text-sm">
                  👍 Onayla
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {trials.length > 0 && (
        <section className="card border-rose-400/50 p-4">
          <h2 className="font-display font-bold text-rose-300">🚨 Ceza oylaması</h2>
          <p className="text-xs text-slate-300">{VOTES_NEEDED} kişi onaylarsa ceza yazılır, {VOTES_NEEDED} kişi “Yok” derse silinir.</p>
          <ul className="mt-2 divide-y divide-white/10">
            {trials.slice(0, 5).map((b) => (
              <li key={b.id} className="py-3">
                <p className="break-words text-sm">
                  <b>{niceName(b.broughtByName)}</b> {b.points} puan: {b.item}
                  <span className="block text-xs text-slate-400">{shortName(b.byName)} istiyor</span>
                </p>
                <PenaltyVote b={b} uid={uid} name={profile?.name} act={act} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* İstek ekleme */}
      <div className="card p-3 space-y-3">
        <div className="flex gap-2">
          <input
            className="input py-2.5 flex-1"
            placeholder="Ne getirilsin? (su, çay…)"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && ask()}
          />
          <button onClick={() => ask()} className="btn-gold px-4 text-sm shrink-0">
            İste
          </button>
        </div>
        {input.trim() && (
          <button onClick={offer} className="btn-ghost w-full py-2.5 text-sm">🙌 Kimse istemedi ama ben bunu getirdim</button>
        )}
        <div className="flex flex-wrap gap-2">
          {QUICK.map((q) => (
            <button
              key={q}
              onClick={() => ask(q)}
              className="px-3 py-1.5 rounded-full text-xs bg-white/5 border border-white/10 text-slate-200 active:scale-95"
            >
              {itemIcon(q)} {q}
            </button>
          ))}
        </div>
      </div>

      {/* Açık istekler */}
      <section className="space-y-2">
        <h2 className="font-display font-bold text-sm text-slate-300 px-1">Açık istekler ({open.length})</h2>
        {open.length === 0 && <p className="text-slate-500 text-sm px-1">Şu an isteyen yok 🎉</p>}
        {open.map((e) => {
          const also = Object.entries(e.alsoWant || {})
          const iWant = !!(e.alsoWant && uid in e.alsoWant)
          const mine = e.byUid === uid
          return (
            <div key={e.id} className="card p-3 space-y-2">
              <div className="flex items-start gap-2">
                <span className="text-2xl leading-none">{itemIcon(e.item)}</span>
                <div className="min-w-0 flex-1">
                  <div className="text-lg font-bold leading-tight">{capTr(e.item)}</div>
                  <div className="text-xs text-slate-400">
                    İsteyen: {niceName(e.byName)}
                    {also.length > 0 && ` · +${also.length} kişi (${also.map(([, n]) => niceName(n)).join(', ')})`}
                  </div>
                </div>
                {((mine && e.status === 'open') || admin) && (
                  <button
                    onClick={() => removeErrand(e.id)}
                    className="text-slate-500 hover:text-rose-400 text-sm px-1 shrink-0"
                    aria-label="İptal"
                  >
                    ✕
                  </button>
                )}
              </div>
              <Claims e={e} {...claimProps} />
              <div className="flex items-center gap-2">
                {!mine && (
                  <button
                    onClick={() => act(toggleAlsoWant(e.id, uid, profile?.name, iWant))}
                    className={`flex-1 py-2.5 rounded-lg text-xs font-semibold border transition ${
                      iWant ? 'bg-gold-500/20 text-gold-200 border-gold-400/40' : 'bg-white/5 text-slate-300 border-white/10'
                    }`}
                  >
                    {iWant ? '✓ Bana da (vazgeç)' : '🙋 Bana da'}
                  </button>
                )}
                {!claimsOf(e)[uid] && (
                  <button onClick={() => act(claimErrand(e.id, uid, profile?.name))} className="flex-1 btn-gold py-2.5 text-xs">
                    ✅ Ben getirdim
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </section>

      {/* İyilik puanı sıralaması */}
      <section className="card p-4">
        <h2 className="font-display font-bold mb-1">🏅 İyilik Puanı</h2>
        <p className="text-xs text-slate-500 mb-3">Her onay 1 puan</p>
        {board.length > 0 ? (
          <ul className="space-y-2">
            {board.slice(0, 30).map((r, i) => (
              <li key={r.uid} className="flex items-center gap-3 text-sm">
                <span className="w-5 text-center">{r.points < 0 ? '🚨' : (r.points > 0 && ['🥇', '🥈', '🥉'][i]) || i + 1}</span>
                <span className="flex-1 truncate">{niceName(r.name)}</span>
                <span className={`font-semibold ${r.points < 0 ? 'text-rose-400' : 'text-gold-300'}`}>{r.points}</span>
                {r.trips > 0 && <span className="text-[11px] text-slate-500">({r.trips} sefer)</span>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-slate-500 text-sm">
            Henüz kimse bir şey getirmedi. İlk getiren buraya yazılır 😇
          </p>
        )}
        <BonusForm uid={uid} name={profile?.name} />
        {bonuses.length > 0 && (
          <ul className="mt-4 space-y-2 border-t border-white/10 pt-3">
            {bonuses.slice(0, 20).map((b) => (
              <li key={b.id} className="flex items-start gap-2 text-sm">
                <span className={`shrink-0 font-bold ${b.points < 0 ? 'text-rose-400' : 'text-gold-300'}`}>{b.points < 0 ? `🚨 ${b.points}` : `⭐ +${b.points}`}</span>
                <span className="min-w-0 flex-1 break-words">
                  <b>{niceName(b.broughtByName)}</b>: {b.item}
                  <span className="block text-xs text-slate-400">{niceName(b.byName)} {b.points >= 0 ? 'verdi' : b.vote === 'open' ? 'ceza istedi' : 'ceza kesti'}</span>
                  {b.vote === 'open' && (
                    <>
                      <span className="block text-xs text-amber-300">⏳ Oylanıyor, henüz puan düşmedi</span>
                      <VoteTally b={b} />
                      {canVote(b, uid) && b.votes?.[uid] && <PenaltyVote b={b} uid={uid} name={profile?.name} act={act} />}
                    </>
                  )}
                  {b.vote === 'yes' && <VoteTally b={b} />}
                </span>
                {admin && (
                  <button onClick={() => confirm(b.points < 0 ? 'Bu ceza silinsin mi?' : 'Bu ekstra puan silinsin mi?') && act(removeErrand(b.id))} className="px-1 text-slate-400" aria-label="Ekstra puanı sil">✕</button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* En çok isteyen */}
      {askers.length > 0 && (
        <section className="card p-4">
          <h2 className="font-display font-bold mb-1">🛎️ En Çok İsteyen</h2>
          <p className="text-xs text-slate-500 mb-3">En çok hizmet ettiren 😄</p>
          <ul className="space-y-2">
            {askers.slice(0, 8).map((r, i) => (
              <li key={r.uid} className="flex items-center gap-3 text-sm">
                <span className="w-5 text-center">{['👑', '🥈', '🥉'][i] || i + 1}</span>
                <span className="flex-1 truncate">{niceName(r.name)}</span>
                <span className="text-slate-300 font-semibold">{r.count} istek</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Geçmiş */}
      {done.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-display font-bold text-sm text-slate-300 px-1">Getirildi ({done.length})</h2>
          {done.slice(0, 25).map((e) => (
            <div key={e.id} className="card p-3 space-y-2">
              <div className="flex items-center gap-3">
                <span className="text-xl">{itemIcon(e.item)}</span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold break-words">{capTr(e.item)}</div>
                  <div className="text-xs text-slate-400 truncate">
                    {e.claims
                      ? isOffer(e) ? 'İstenmeden getirildi' : `İsteyen: ${niceName(e.byName)}`
                      : `${niceName(e.broughtByName)} getirdi${servedCount(e) > 1 ? ` · ${servedCount(e)} kişiye` : ''}`}
                  </div>
                </div>
                {e.claims && !e.claims[uid] && !isOffer(e) && (
                  <button onClick={() => act(claimErrand(e.id, uid, profile?.name))} className="shrink-0 py-1 text-xs text-gold-300">Ben de getirdim</button>
                )}
                {admin && (
                  <button
                    onClick={() => confirm('Bu kayıt ve puanları silinsin mi?') && act(removeErrand(e.id))}
                    className="text-slate-500 hover:text-rose-400 text-sm px-1 shrink-0"
                    aria-label="Sil"
                  >
                    ✕
                  </button>
                )}
              </div>
              <Claims e={e} {...claimProps} />
            </div>
          ))}
        </section>
      )}
    </div>
  )
}

// Kendine puan veremezsin; sebep zorunlu ve herkese görünür.
function BonusForm({ uid, name }) {
  const [open, setOpen] = useState('') // '' | 'odul' | 'ceza'
  const penalty = open === 'ceza'
  const [users, setUsers] = useState([])
  const [to, setTo] = useState('')
  const [reason, setReason] = useState('')
  const [points, setPoints] = useState(1)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => (open ? subscribeUsers(setUsers) : undefined), [open])

  const submit = async (e) => {
    e.preventDefault()
    const person = users.find((u) => (u.uid || u.id) === to)
    if (!person) return setError('Kime vereceğini seç.')
    if (!reason.trim()) return setError('Sebebini yaz.')
    setError('')
    setBusy(true)
    try {
      await giveBonus({ reason, points: penalty ? -points : points, to: { uid: to, name: person.name }, uid, name })
      setOpen('')
      setTo('')
      setReason('')
      setPoints(1)
    } catch {
      setError('Verilemedi, tekrar dene.')
    } finally {
      setBusy(false)
    }
  }

  if (!open)
    return (
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button onClick={() => setOpen('odul')} className="btn-ghost px-2 py-2.5 text-sm">⭐ Ekstra puan ver</button>
        <button onClick={() => setOpen('ceza')} className="btn-ghost px-2 py-2.5 text-sm">🚨 Ceza kes</button>
      </div>
    )
  return (
    <form onSubmit={submit} className="mt-4 space-y-3 border-t border-white/10 pt-4">
      <h3 className={`font-display font-bold ${penalty ? 'text-rose-300' : 'text-gold-200'}`}>{penalty ? '🚨 Ceza kes' : '⭐ Ekstra puan ver'}</h3>
      <select className="input" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Kime">
        <option value="">Kime?</option>
        {users
          .filter((u) => (u.uid || u.id) !== uid)
          .map((u) => (
            <option key={u.uid || u.id} value={u.uid || u.id}>{niceName(u.name)}</option>
          ))}
      </select>
      <input className="input" placeholder={penalty ? 'Suçu ne? (Örn: Son mezeyi yedi)' : 'Sebebi ne? (Örn: Bulaşıkları yıkadı)'} maxLength={80} value={reason} onChange={(e) => setReason(e.target.value)} />
      <div className="grid grid-cols-3 gap-2">
        {[1, 2, 3].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setPoints(n)}
            aria-pressed={points === n}
            className={`rounded-xl border py-2.5 font-bold ${points === n ? 'border-gold-400/70 bg-gold-500/20 text-gold-200' : 'border-white/10 bg-white/5'}`}
          >
            {penalty ? '−' : '+'}{n}
          </button>
        ))}
      </div>
      {error && <p className="text-sm text-rose-400" role="alert">{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={() => { setOpen(''); setError('') }} className="btn-ghost flex-1 py-2.5 text-sm">Vazgeç</button>
        <button disabled={busy} className="btn-gold flex-1 py-2.5 text-sm">{penalty ? 'Oylamaya sun' : 'Ver'}</button>
      </div>
      {penalty && <p className="text-xs text-slate-300">{VOTES_NEEDED} kişi onaylamadan ceza yazılmaz. Sen ve ceza yiyen oy veremezsiniz.</p>}
    </form>
  )
}

// "Ben getirdim" diyenler. Getiren dışında herkes onaylayabilir; onay geri alınabilir.
function Claims({ e, uid, name, act }) {
  const rows = Object.entries(claimsOf(e)).sort((a, b) => a[1].at - b[1].at)
  if (!rows.length || (e.status === 'done' && !e.claims)) return null
  return (
    <ul className="space-y-1.5">
      {rows.map(([id, c]) => {
        const n = okCount(c)
        const mine = id === uid
        const iOk = !!c.ok?.[uid]
        const iNo = !!c.no?.[uid]
        const names = (o) => Object.values(o).map((x) => shortName(x)).join(', ')
        return (
          <li key={id} className="flex items-center gap-2 rounded-lg border border-gold-400/30 bg-gold-500/10 px-3 py-2 text-sm">
            <span className="min-w-0 flex-1">
              <b>{mine ? 'Sen' : niceName(c.n)}</b> {mine ? 'getirdin' : 'getirdi'}
              {n > 0 && <b className="text-gold-300"> +{n}</b>}
              <span className="block text-xs text-slate-300">
                {n ? `Onaylayan: ${names(c.ok)}` : 'Henüz onay yok'}
              </span>
              {Object.keys(c.no || {}).length > 0 && <span className="block text-xs text-rose-300">Reddeden: {names(c.no)}</span>}
            </span>
            {!mine && !iOk && (
              <button
                onClick={() => act(judgeClaim(e.id, id, uid, name, iNo ? null : 'no'))}
                aria-pressed={iNo}
                className={`shrink-0 rounded-lg border px-2.5 py-2 text-xs font-semibold ${iNo ? 'border-rose-400/40 bg-rose-500/20 text-rose-200' : 'border-white/15 bg-white/5'}`}
              >
                {iNo ? '✕ Reddettin' : 'Reddet'}
              </button>
            )}
            {!mine && !iNo && (
              <button
                onClick={() => act(judgeClaim(e.id, id, uid, name, iOk ? null : 'ok'))}
                aria-pressed={iOk}
                className={`shrink-0 rounded-lg px-3 py-2 text-xs font-bold ${iOk ? 'border border-emerald-400/40 bg-emerald-500/20 text-emerald-200' : 'bg-gold-500 text-night-950'}`}
              >
                {iOk ? '✓ Onayladın' : '👍 Onayla'}
              </button>
            )}
            {mine && n === 0 && !isOffer(e) && (
              <button onClick={() => act(unclaimErrand(e.id, uid))} className="shrink-0 py-1 text-xs text-slate-300 underline">Geri al</button>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function VoteTally({ b }) {
  const all = Object.values(b.votes || {})
  const side = (yes) => all.filter((v) => v.yes === yes).map((v) => shortName(v.n)).join(', ')
  return (
    <span className="block text-xs text-slate-300">
      {side(true) && <>👍 {side(true)} </>}
      {side(false) && <>👎 {side(false)}</>}
    </span>
  )
}

// Oylama bitene kadar oy değiştirilebilir.
function PenaltyVote({ b, uid, name, act }) {
  const mine = b.votes?.[uid]?.yes
  const cls = (on) => `flex-1 rounded-xl border px-3 py-2.5 text-sm font-semibold ${on ? 'border-gold-400/70 bg-gold-500/20 text-gold-200' : 'border-white/15 bg-white/5'}`
  return (
    <span className="mt-2 flex gap-2">
      <button onClick={() => act(votePenalty(b.id, uid, name, false))} aria-pressed={mine === false} className={cls(mine === false)}>👎 Yok, silinsin</button>
      <button onClick={() => act(votePenalty(b.id, uid, name, true))} aria-pressed={mine === true} className={cls(mine === true)}>👍 Hak etti</button>
    </span>
  )
}
