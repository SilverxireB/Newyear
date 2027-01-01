import { useEffect, useState } from 'react'
import { subscribeUsers } from '../lib/users.js'
import { niceName, shortName } from '../lib/names.js'
import { notifyVote } from '../lib/push.js'
import { useAuth } from '../context/AuthContext.jsx'
import { VOTES_NEEDED, canVote, castVote, counts, propose, removeVote, scoreBoard, subscribeVotes } from '../lib/votes.js'

const sign = (n) => (n < 0 ? `🚨 ${n}` : `⭐ +${n}`)

export default function Votes() {
  const { profile, user, admin } = useAuth()
  const uid = user.uid
  const [items, setItems] = useState(null)
  const [err, setErr] = useState('')

  useEffect(() => subscribeVotes(setItems, () => setErr('Oylamalar açılmadı, sayfayı yenile.')), [])

  const act = (action) => action.catch(() => alert('Olmadı, internetini kontrol edip tekrar dene.'))
  const all = [...(items || [])].sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0))
  const open = all.filter((b) => b.vote === 'open')
  const board = scoreBoard(all)
  const remove = (b) => confirm('Bu kayıt silinsin mi?') && act(removeVote(b.id))

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold">⚖️ Ödül ve ceza</h1>
        <p className="text-sm text-slate-300">{VOTES_NEEDED} kişi onaylarsa puan işler, {VOTES_NEEDED} kişi reddederse silinir.</p>
      </div>

      {err && <p className="card p-3 text-sm text-rose-300" role="alert">{err}</p>}

      <ProposeForm uid={uid} name={profile?.name} />

      {open.length > 0 && (
        <section className="card border-gold-400/50 p-4">
          <h2 className="font-display font-bold text-gold-200">🗳️ Oy ver</h2>
          <ul className="mt-1 divide-y divide-white/10">
            {open.map((b) => (
              <Item key={b.id} b={b} remove={admin && remove}>
                {canVote(b, uid) ? (
                  <VoteButtons b={b} uid={uid} name={profile?.name} act={act} />
                ) : (
                  <span className="mt-1 block text-xs text-amber-300">{b.byUid === uid ? 'Sen önerdin, diğerlerinin oyu bekleniyor' : 'Senin hakkında, oy veremezsin'}</span>
                )}
              </Item>
            ))}
          </ul>
        </section>
      )}

      {items && board.length === 0 && <p className="card p-4 text-sm text-slate-300">Henüz kesinleşen ödül ya da ceza yok.</p>}
      {board.length > 0 && (
        <section className="card p-4">
          <h2 className="font-display font-bold">🏅 Puanlar</h2>
          <ul className="mt-1 divide-y divide-white/10">
            {board.map((r) => (
              <li key={r.uid} className="py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <b className="min-w-0 truncate">{niceName(r.name)}</b>
                  <b className={`font-display text-lg ${r.points < 0 ? 'text-rose-400' : 'text-gold-300'}`}>{r.points}</b>
                </div>
                <ul className="mt-1 space-y-1 text-sm text-slate-300">
                  {all.filter((b) => b.broughtByUid === r.uid && counts(b)).map((b) => (
                    <li key={b.id} className="flex items-start gap-2">
                      <span className={`shrink-0 font-semibold ${b.points < 0 ? 'text-rose-400' : 'text-gold-300'}`}>{sign(b.points)}</span>
                      <span className="min-w-0 flex-1 break-words">{b.item} <span className="whitespace-nowrap text-[11px] text-slate-400">({shortName(b.byName)})</span></span>
                      {admin && <button onClick={() => remove(b)} className="px-1 text-slate-400" aria-label="Sil">✕</button>}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function Item({ b, remove, children }) {
  const votes = Object.values(b.votes || {})
  const side = (yes) => votes.filter((v) => v.yes === yes).map((v) => shortName(v.n)).join(', ')
  return (
    <li className="py-3 text-sm">
      <div className="flex items-start gap-2">
        <span className={`shrink-0 font-bold ${b.points < 0 ? 'text-rose-400' : 'text-gold-300'}`}>{sign(b.points)}</span>
        <span className="min-w-0 flex-1 break-words">
          <b>{niceName(b.broughtByName)}</b>: {b.item}
          <span className="block text-xs text-slate-300">Öneren: {shortName(b.byName)}</span>
          {votes.length > 0 && (
            <span className="block text-xs text-slate-300">
              {side(true) && <>👍 {side(true)} </>}
              {side(false) && <>👎 {side(false)}</>}
            </span>
          )}
        </span>
        {remove && <button onClick={() => remove(b)} className="px-1 text-slate-400" aria-label="Sil">✕</button>}
      </div>
      {children}
    </li>
  )
}

function VoteButtons({ b, uid, name, act }) {
  const mine = b.votes?.[uid]?.yes
  const cls = (on) => `flex-1 rounded-xl border px-3 py-2.5 text-sm font-semibold ${on ? 'border-gold-400/70 bg-gold-500/20 text-gold-200' : 'border-white/15 bg-white/5'}`
  return (
    <div className="mt-2 flex gap-2">
      <button onClick={() => act(castVote(b.id, uid, name, false))} aria-pressed={mine === false} className={cls(mine === false)}>👎 Reddet</button>
      <button onClick={() => act(castVote(b.id, uid, name, true))} aria-pressed={mine === true} className={cls(mine === true)}>👍 Hak etti</button>
    </div>
  )
}

// Kendin için öneremezsin; sebep zorunlu ve herkese görünür.
function ProposeForm({ uid, name }) {
  const [kind, setKind] = useState('') // '' | 'odul' | 'ceza'
  const penalty = kind === 'ceza'
  const [users, setUsers] = useState([])
  const [to, setTo] = useState('')
  const [reason, setReason] = useState('')
  const [points, setPoints] = useState(1)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => (kind ? subscribeUsers(setUsers) : undefined), [kind])

  const submit = async (e) => {
    e.preventDefault()
    const person = users.find((u) => (u.uid || u.id) === to)
    if (!person) return setError('Kime olduğunu seç.')
    if (!reason.trim()) return setError('Sebebini yaz.')
    setError('')
    setBusy(true)
    try {
      const ref = await propose({ reason, points: penalty ? -points : points, to: { uid: to, name: person.name }, uid, name })
      notifyVote(ref.id)
      setKind('')
      setTo('')
      setReason('')
      setPoints(1)
    } catch {
      setError('Gönderilemedi, tekrar dene.')
    } finally {
      setBusy(false)
    }
  }

  if (!kind)
    return (
      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => setKind('odul')} className="btn-gold px-2 py-3.5">⭐ Ödül öner</button>
        <button onClick={() => setKind('ceza')} className="btn-ghost px-2 py-3.5">🚨 Ceza öner</button>
      </div>
    )
  return (
    <form onSubmit={submit} className="card space-y-3 p-4">
      <h2 className={`font-display font-bold ${penalty ? 'text-rose-300' : 'text-gold-200'}`}>{penalty ? '🚨 Ceza öner' : '⭐ Ödül öner'}</h2>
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
        <button type="button" onClick={() => { setKind(''); setError('') }} className="btn-ghost flex-1 py-2.5 text-sm">Vazgeç</button>
        <button disabled={busy} className="btn-gold flex-1 py-2.5 text-sm">Oylamaya sun</button>
      </div>
      <p className="text-xs text-slate-300">Sen ve seçtiğin kişi oy veremezsiniz.</p>
    </form>
  )
}
