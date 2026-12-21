import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { subscribeUsers } from '../lib/users.js'
import { askFal, preparePhoto, removeKehanet, subscribeKehanet } from '../lib/kehanet.js'
import { dealSpread, POSITIONS, TAROT_BY_ID, TOPICS } from '../data/tarot.js'

const TYPES = [
  { id: 'tarot', label: '🃏 Tarot' },
  { id: 'kahve', label: '☕ Kahve falı' },
]
const SHOTS = ['Fincan içi 1', 'Fincan içi 2', 'Tabak']
const ICONS = { tarot: '🃏', kahve: '☕', kehanet: '🔮', kadeh: '🥂' }

export default function Kehanet() {
  const { user, profile, admin } = useAuth()
  const [items, setItems] = useState([])
  const [users, setUsers] = useState([])
  const [type, setType] = useState('tarot')
  const [name, setName] = useState(profile?.name || '')
  const [topic, setTopic] = useState(TOPICS[0])
  const [note, setNote] = useState('')
  const [spread, setSpread] = useState(() => dealSpread(21))
  const [picked, setPicked] = useState([]) // seçilen kartların dizilimdeki sırası
  const [shots, setShots] = useState([null, null, null]) // null | 'wait' | {file, url}
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const a = subscribeKehanet(setItems, (e) => setError(`Fallar okunamadı: ${e.code}`))
    const b = subscribeUsers(setUsers)
    return () => {
      a()
      b()
    }
  }, [])

  const reshuffle = () => {
    setSpread(dealSpread(21))
    setPicked([])
  }

  const setShot = async (i, input) => {
    const file = input.files?.[0]
    if (!file) return
    const put = (v) => setShots((s) => s.map((x, j) => (j === i ? v : x)))
    if (shots[i]?.url) URL.revokeObjectURL(shots[i].url)
    setError('')
    put('wait')
    try {
      const jpeg = await preparePhoto(file)
      put({ file: jpeg, url: URL.createObjectURL(jpeg) })
    } catch (err) {
      put(null)
      setError(err.message)
    } finally {
      input.value = '' // aynı fotoğraf yeniden seçilebilsin
    }
  }

  const ready = name.trim() && (type === 'tarot' ? picked.length === 3 : shots.every((s) => s?.url))

  const submit = async (e) => {
    e.preventDefault()
    if (!ready || busy) return
    setBusy(true)
    setError('')
    try {
      await askFal({
        type,
        name: name.trim(),
        topic,
        note: note.trim(),
        cards: type === 'tarot' ? picked.map((i) => spread[i]) : undefined,
        files: type === 'kahve' ? shots.map((s) => s.file) : undefined,
        byName: profile?.name,
      })
      setNote('')
      if (type === 'tarot') reshuffle()
      else {
        shots.forEach((s) => URL.revokeObjectURL(s.url))
        setShots([null, null, null])
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-bold">🔮 Fal Köşesi</h1>
        <p className="text-slate-400 text-sm">Kartını kendin seç ya da fincanını kapat, gerisi falcıda.</p>
      </div>

      <form onSubmit={submit} className="card p-4 space-y-4">
        <div className="grid grid-cols-2 gap-2">
          {TYPES.map((t) => (
            <Chip key={t.id} on={type === t.id} disabled={busy} onClick={() => setType(t.id)} className="py-2.5 text-sm">
              {t.label}
            </Chip>
          ))}
        </div>

        {type === 'tarot' ? (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              {POSITIONS.map((p, i) => {
                const c = spread[picked[i]]
                return (
                  <div key={p} className="text-center">
                    {c ? (
                      <TarotCard card={c} />
                    ) : (
                      <div className="aspect-[2/3] rounded-xl border border-dashed border-white/20 grid place-items-center text-2xl text-slate-600">
                        {i + 1}
                      </div>
                    )}
                    <div className="mt-1.5 text-[11px] text-slate-400">{p}</div>
                  </div>
                )
              })}
            </div>
            {picked.length < 3 && (
              <>
                <p className="text-center text-sm text-slate-300">
                  Aklından niyetini geçir, {3 - picked.length} kart {picked.length ? 'daha ' : ''}seç
                </p>
                <div className="grid grid-cols-7 gap-1.5">
                  {spread.map((c, i) => (
                    <button
                      key={c.id}
                      type="button"
                      disabled={picked.includes(i)}
                      onClick={() => setPicked((p) => (p.length < 3 && !p.includes(i) ? [...p, i] : p))}
                      className="tarot-back aspect-[2/3] rounded-md active:scale-95 transition disabled:opacity-0"
                      aria-label={`${i + 1}. kapalı kart`}
                    />
                  ))}
                </div>
              </>
            )}
            {picked.length > 0 && !busy && (
              <button type="button" onClick={reshuffle} className="w-full py-1 text-xs text-slate-400">
                Desteyi yeniden kar
              </button>
            )}
          </div>
        ) : (
          <div>
            <div className="grid grid-cols-3 gap-2">
              {SHOTS.map((label, i) => (
                <label key={label} className="cursor-pointer text-center">
                  <span className="relative aspect-square rounded-xl border border-dashed border-white/20 bg-night-900/60 grid place-items-center overflow-hidden focus-within:ring-2 focus-within:ring-gold-400">
                    {shots[i] === 'wait' ? (
                      <span className="text-xs text-slate-400 animate-pulse">Açılıyor…</span>
                    ) : shots[i] ? (
                      <img src={shots[i].url} alt="" className="absolute inset-0 w-full h-full object-cover" />
                    ) : (
                      <span className="text-3xl">{i === 2 ? '🍽️' : '☕'}</span>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={busy || shots[i] === 'wait'}
                      className="sr-only"
                      onChange={(e) => setShot(i, e.target)}
                    />
                  </span>
                  <span className="mt-1.5 block text-[11px] text-slate-400">{label}</span>
                </label>
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Fincanın içini iki farklı açıdan, tabağı tepeden çek. Işık iyi olsun. Fotoğraflar albüme eklenmez.
            </p>
          </div>
        )}

        <div>
          <label className="label" htmlFor="k-name">Kimin falı?</label>
          <input id="k-name" className="input" list="k-people" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          <datalist id="k-people">
            {users.map((u) => <option key={u.id} value={u.name} />)}
          </datalist>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {TOPICS.map((t) => (
            <Chip key={t} on={topic === t} disabled={busy} onClick={() => setTopic(t)} className="py-2 text-xs">
              {t}
            </Chip>
          ))}
        </div>
        <div>
          <label className="label" htmlFor="k-note">Niyetin ya da falcının bilmesini istediğin şey</label>
          <textarea
            id="k-note"
            className="input min-h-[72px]"
            maxLength={300}
            placeholder="İsteğe bağlı. Örn: iş değiştirmeyi düşünüyorum, kararsızım"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>

        <button type="submit" disabled={busy || !ready} className="btn-gold w-full">
          {busy ? (type === 'tarot' ? 'Kartlar yorumlanıyor…' : 'Telveye bakılıyor…') : 'Falıma bak'}
        </button>
        {busy && <p className="text-center text-xs text-slate-500">Yarım dakika kadar sürebilir, sayfayı kapatma.</p>}
        {error && <p className="text-sm text-rose-400" role="alert">{error}</p>}
        <p className="text-center text-[11px] text-slate-500">Fal bitince aşağıda herkese görünür.</p>
      </form>

      {items.map((k, i) => (
        <details key={k.id} open={i === 0} className="card p-4">
          <summary className="cursor-pointer font-display font-bold text-gold-300">
            {ICONS[k.type] || '🔮'} {k.forName}
            {k.topic && <span className="ml-2 text-xs font-normal text-slate-400">{k.topic}</span>}
          </summary>
          {k.cards && (
            <div className="mt-3 grid grid-cols-3 gap-2 max-w-[17rem] mx-auto">
              {k.cards.map((c) => <TarotCard key={c.id} card={c} />)}
            </div>
          )}
          <p className="mt-3 text-slate-200 whitespace-pre-line leading-relaxed">{k.text}</p>
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
            <span>Baktıran: {k.byName}</span>
            {(admin || k.byUid === user.uid) && (
              <button onClick={() => confirm('Bu fal silinsin mi?') && removeKehanet(k.id)} className="py-1 px-2 hover:text-rose-400">
                Sil
              </button>
            )}
          </div>
        </details>
      ))}

      <style>{`
        .tarot-back {
          background: repeating-linear-gradient(45deg, #2a1f52 0 4px, #35276a 4px 8px);
          border: 1px solid #c9990f; box-shadow: inset 0 0 0 2px #1a1338;
        }
        .tarot-face { animation: tarotFlip .5s ease-out both; }
        @keyframes tarotFlip { from { transform: rotateY(90deg); } to { transform: rotateY(0); } }
        @media (prefers-reduced-motion: reduce) { .tarot-face { animation: none; } }
      `}</style>
    </div>
  )
}

function Chip({ on, className = '', ...props }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className={`rounded-xl px-2 font-semibold border transition ${className} ${
        on ? 'bg-gold-500/20 text-gold-300 border-gold-400/40' : 'bg-white/5 text-slate-300 border-white/10'
      }`}
      {...props}
    />
  )
}

function TarotCard({ card }) {
  const c = TAROT_BY_ID[card.id]
  if (!c) return null
  return (
    <div className="tarot-face aspect-[2/3] rounded-xl p-1 bg-[#f4e9cf] border border-gold-500 text-[#3a2a12]">
      <div className="h-full rounded-lg border border-[#b8923a] flex flex-col items-center justify-between py-1.5 px-1 text-center">
        <span className="font-display font-bold text-xs">{c.no}</span>
        <span className={`text-4xl leading-none ${card.reversed ? 'rotate-180' : ''}`}>{c.icon}</span>
        <span className="font-display font-bold text-[11px] leading-tight">
          {c.name}
          {card.reversed && <span className="block font-normal text-[10px]">ters</span>}
        </span>
      </div>
    </div>
  )
}
