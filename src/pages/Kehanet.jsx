import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { subscribeUsers } from '../lib/users.js'
import { askKehanet, removeKehanet, subscribeKehanet } from '../lib/kehanet.js'

const TYPES = [
  { id: 'kehanet', label: '🔮 Kehanet' },
  { id: 'kadeh', label: '🥂 Kadeh konuşması' },
]

export default function Kehanet() {
  const { user, profile, admin } = useAuth()
  const [items, setItems] = useState([])
  const [users, setUsers] = useState([])
  const [type, setType] = useState('kehanet')
  const [name, setName] = useState(profile?.name || '')
  const [hint, setHint] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const a = subscribeKehanet(setItems, (e) => setError(`Kehanetler okunamadı: ${e.code}`))
    const b = subscribeUsers(setUsers)
    return () => {
      a()
      b()
    }
  }, [])

  const submit = async (e) => {
    e.preventDefault()
    if (!name.trim() || busy) return
    setBusy(true)
    setError('')
    try {
      await askKehanet({ type, name: name.trim(), hint: hint.trim(), byName: profile?.name })
      setHint('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-bold">🔮 Yılbaşı Kahini</h1>
        <p className="text-slate-400 text-sm">Yapay zekâ yeni yılını okusun ya da kadeh konuşmanı yazsın.</p>
      </div>

      <form onSubmit={submit} className="card p-4 space-y-3">
        <div className="grid grid-cols-2 gap-2">
          {TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setType(t.id)}
              className={`rounded-xl px-2 py-2.5 text-sm font-semibold border transition ${
                type === t.id
                  ? 'bg-gold-500/20 text-gold-300 border-gold-400/40'
                  : 'bg-white/5 text-slate-300 border-white/10'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div>
          <label className="label" htmlFor="k-name">Kimin için?</label>
          <input id="k-name" className="input" list="k-people" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          <datalist id="k-people">
            {users.map((u) => <option key={u.id} value={u.name} />)}
          </datalist>
        </div>
        <div>
          <label className="label" htmlFor="k-hint">Küçük bir ipucu (isteğe bağlı)</label>
          <input
            id="k-hint"
            className="input"
            maxLength={200}
            placeholder="Mangalın başından ayrılmaz, hep geç kalır…"
            value={hint}
            onChange={(e) => setHint(e.target.value)}
          />
        </div>
        <button type="submit" disabled={busy || !name.trim()} className="btn-gold w-full">
          {busy ? '🔮 Kahin bakıyor…' : type === 'kadeh' ? 'Konuşmayı yaz' : 'Geleceğe bak'}
        </button>
        {error && <p className="text-sm text-rose-400" role="alert">{error}</p>}
      </form>

      {items.length === 0 && <p className="text-center text-sm text-slate-500">Henüz kehanet yok, ilk sen baktır.</p>}
      {items.map((k) => (
        <article key={k.id} className="card p-4 animate-fade-up">
          <div className="flex items-start gap-2">
            <h2 className="flex-1 font-display font-bold text-gold-300">
              {k.type === 'kadeh' ? '🥂' : '🔮'} {k.forName}
            </h2>
            {(admin || k.byUid === user.uid) && (
              <button
                onClick={() => confirm('Silinsin mi?') && removeKehanet(k.id)}
                className="text-slate-500 hover:text-rose-400 px-1"
                aria-label="Sil"
              >
                ✕
              </button>
            )}
          </div>
          <p className="mt-2 text-slate-200 whitespace-pre-line leading-relaxed">{k.text}</p>
          <p className="mt-2 text-xs text-slate-500">Baktıran: {k.byName}</p>
        </article>
      ))}
    </div>
  )
}
