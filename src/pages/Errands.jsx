import { useEffect, useMemo, useState } from 'react'
import { subscribeUsers } from '../lib/users.js'
import { useAuth } from '../context/AuthContext.jsx'
import {
  addErrand,
  bringErrand,
  canConfirm,
  confirmErrand,
  giveBonus,
  isBonus,
  kindnessBoard,
  removeErrand,
  reopenErrand,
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
const niceName = (s = '') =>
  s
    .split(' ')
    .filter(Boolean)
    .map((w) => w.charAt(0).toLocaleUpperCase('tr') + w.slice(1).toLocaleLowerCase('tr'))
    .join(' ')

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
  const bonuses = useMemo(() => errands.filter(isBonus).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)), [errands])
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

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold">🙋 Bir şey iste</h1>
        <p className="text-slate-400 text-sm">İstediğine dokun, herkes görsün. Getirene puan, isteyen “Geldi” deyince yazılır.</p>
      </div>

      {err && (
        <div className="card p-3 text-xs text-rose-300 bg-rose-500/10 border-rose-500/30">
          İstekler açılmadı, sayfayı yenile. Düzelmezse yöneticiye söyle ({err}).
        </div>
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
          const total = servedCount(e)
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
              {e.status === 'pending' ? (
                <div className="rounded-lg border border-gold-400/40 bg-gold-500/10 p-3">
                  <p className="text-sm font-semibold">
                    {canConfirm(e, uid, admin)
                      ? `${niceName(e.broughtByName)} getirdiğini söylüyor. Geldi mi?`
                      : e.broughtByUid === uid
                        ? 'Onay bekleniyor. İsteyen “Geldi” deyince puanın yazılacak.'
                        : `${niceName(e.broughtByName)} getirdi, onay bekleniyor.`}
                  </p>
                  {canConfirm(e, uid, admin) && (
                    <div className="mt-2 flex gap-2">
                      <button onClick={() => act(reopenErrand(e.id))} className="btn-ghost flex-1 py-2.5 text-sm">❌ Gelmedi</button>
                      <button onClick={() => act(confirmErrand(e.id))} className="btn-gold flex-1 py-2.5 text-sm">✅ Geldi</button>
                    </div>
                  )}
                  {e.broughtByUid === uid && (
                    <button onClick={() => act(reopenErrand(e.id))} className="mt-1 py-1 text-xs text-slate-300 underline">Yanlış bastım, geri al</button>
                  )}
                </div>
              ) : (
              <div className="flex items-center gap-2">
                {!mine && (
                  <button
                    onClick={() => toggleAlsoWant(e.id, uid, profile?.name, iWant)}
                    className={`flex-1 py-2 rounded-lg text-xs font-semibold border transition ${
                      iWant
                        ? 'bg-gold-500/20 text-gold-200 border-gold-400/40'
                        : 'bg-white/5 text-slate-300 border-white/10'
                    }`}
                  >
                    {iWant ? '✓ Bana da (vazgeç)' : '🙋 Bana da'}
                  </button>
                )}
                {/* Kendi isteğini tek başına getirene puan yok; onaylayacak kimse de olmaz. */}
                {mine && also.length === 0 ? (
                  <p className="text-xs text-slate-300">Birinin getirmesi bekleniyor. Gerek kalmadıysa ✕’e bas.</p>
                ) : (
                  <button
                    onClick={() => act(bringErrand(e.id, uid, profile?.name))}
                    className="flex-1 btn-gold py-2 text-xs"
                  >
                    ✅ Ben getirdim{total > 1 ? ` (${total} kişiye)` : ''}
                  </button>
                )}
              </div>
              )}
            </div>
          )
        })}
      </section>

      {/* İyilik puanı sıralaması */}
      <section className="card p-4">
        <h2 className="font-display font-bold mb-1">🏅 İyilik Puanı</h2>
        <p className="text-xs text-slate-500 mb-3">En çok koşturan (getiren)</p>
        {board.length > 0 ? (
          <ul className="space-y-2">
            {board.slice(0, 8).map((r, i) => (
              <li key={r.uid} className="flex items-center gap-3 text-sm">
                <span className="w-5 text-center">{['🥇', '🥈', '🥉'][i] || i + 1}</span>
                <span className="flex-1 truncate">{niceName(r.name)}</span>
                <span className="text-gold-300 font-semibold">{r.points}</span>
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
                <span className="shrink-0 font-bold text-gold-300">+{b.points}</span>
                <span className="min-w-0 flex-1 break-words">
                  <b>{niceName(b.broughtByName)}</b>: {b.item}
                  <span className="block text-xs text-slate-400">{niceName(b.byName)} verdi</span>
                </span>
                {admin && (
                  <button onClick={() => confirm('Bu ekstra puan silinsin mi?') && act(removeErrand(b.id))} className="px-1 text-slate-400" aria-label="Ekstra puanı sil">✕</button>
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
            <div key={e.id} className="card p-2.5 flex items-center gap-3">
              <span className="text-lg">✅</span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium truncate">{capTr(e.item)}</div>
                <div className="text-xs text-slate-400 truncate">
                  {niceName(e.broughtByName)} getirdi{servedCount(e) > 1 ? ` · ${servedCount(e)} kişiye` : ''}
                </div>
              </div>
              {admin && (
                <button
                  onClick={() => removeErrand(e.id)}
                  className="text-slate-500 hover:text-rose-400 text-sm px-1 shrink-0"
                  aria-label="Sil"
                >
                  ✕
                </button>
              )}
            </div>
          ))}
        </section>
      )}
    </div>
  )
}

// Kendine puan veremezsin; sebep zorunlu ve herkese görünür.
function BonusForm({ uid, name }) {
  const [open, setOpen] = useState(false)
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
      await giveBonus({ reason, points, to: { uid: to, name: person.name }, uid, name })
      setOpen(false)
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
      <button onClick={() => setOpen(true)} className="btn-ghost mt-4 w-full py-2.5 text-sm">⭐ Ekstra iyilik puanı ver</button>
    )
  return (
    <form onSubmit={submit} className="mt-4 space-y-3 border-t border-white/10 pt-4">
      <select className="input" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Kime">
        <option value="">Kime?</option>
        {users
          .filter((u) => (u.uid || u.id) !== uid)
          .map((u) => (
            <option key={u.uid || u.id} value={u.uid || u.id}>{niceName(u.name)}</option>
          ))}
      </select>
      <input className="input" placeholder="Sebebi ne? (Örn: Bulaşıkları yıkadı)" maxLength={80} value={reason} onChange={(e) => setReason(e.target.value)} />
      <div className="grid grid-cols-3 gap-2">
        {[1, 2, 3].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setPoints(n)}
            aria-pressed={points === n}
            className={`rounded-xl border py-2.5 font-bold ${points === n ? 'border-gold-400/70 bg-gold-500/20 text-gold-200' : 'border-white/10 bg-white/5'}`}
          >
            +{n}
          </button>
        ))}
      </div>
      {error && <p className="text-sm text-rose-400" role="alert">{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={() => setOpen(false)} className="btn-ghost flex-1 py-2.5 text-sm">Vazgeç</button>
        <button disabled={busy} className="btn-gold flex-1 py-2.5 text-sm">Ver</button>
      </div>
    </form>
  )
}
