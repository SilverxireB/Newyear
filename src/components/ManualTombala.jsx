import { useState } from 'react'
import { formatTL, parseAmount } from '../lib/expenses.js'
import { addManualResult, deleteManualResult } from '../lib/tombala.js'

// Boş ya da 0 = sıfır; anlaşılmayan yazı = null.
const read = (s) => (/^\s*0*\s*$/.test(s || '') ? 0 : parseAmount(s))

// Masada elle oynanan tombalanın sonucu: her aile ne koydu, ne kazandı.
export function ManualTombala({ user, name, families, startOpen }) {
  const [open, setOpen] = useState(!!startOpen)
  const [vals, setVals] = useState({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (!open)
    return (
      <button onClick={() => setOpen(true)} className="btn-ghost w-full py-3 text-sm">
        🎱 Elle oynanan tombalayı gir
      </button>
    )

  const rows = families.map((f) => ({ f, put: read(vals[`${f.id}-put`]), won: read(vals[`${f.id}-won`]) }))
  const bad = rows.some((r) => r.put === null || r.won === null)
  const sum = (k) => Math.round(rows.reduce((s, r) => s + (r[k] || 0), 0) * 100) / 100
  const put = sum('put')
  const won = sum('won')
  const even = Math.abs(put - won) < 0.01
  const ready = !bad && put > 0 && even

  const save = async (e) => {
    e.preventDefault()
    if (!ready || busy) return
    setBusy(true)
    setError('')
    try {
      await addManualResult({ uid: user.uid, name, rows: rows.map((r) => ({ familyId: r.f.id, put: r.put, won: r.won })) })
      setVals({})
      setOpen(false)
    } catch {
      setError('Kaydedilemedi, tekrar dene.')
    } finally {
      setBusy(false)
    }
  }

  const field = (f, k, label) => (
    <input
      className="input w-full px-2 py-2.5 text-right"
      inputMode="decimal"
      placeholder="0"
      aria-label={`${f.name} ${label}`}
      value={vals[`${f.id}-${k}`] || ''}
      onChange={(e) => setVals({ ...vals, [`${f.id}-${k}`]: e.target.value })}
    />
  )

  return (
    <form onSubmit={save} className="card p-4 space-y-3">
      <div>
        <h2 className="font-display font-bold">🎱 Elle oynanan tombala</h2>
        <p className="mt-1 text-xs text-slate-400">
          Her aile kartlara toplam ne verdi, toplam ne kazandı? Birkaç tur oynadıysanız hepsini toplayıp yazın.
        </p>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_5.5rem_5.5rem] items-center gap-2 text-sm">
        <span />
        <span className="text-right text-xs text-slate-400">Verdi (₺)</span>
        <span className="text-right text-xs text-slate-400">Kazandı (₺)</span>
        {families.map((f) => (
          <div key={f.id} className="contents">
            <span className="truncate font-medium">{f.name}</span>
            {field(f, 'put', 'verdi')}
            {field(f, 'won', 'kazandı')}
          </div>
        ))}
        <span className="text-slate-400">Toplam</span>
        <b className="text-right tabular-nums">{formatTL(put)}</b>
        <b className="text-right tabular-nums">{formatTL(won)}</b>
      </div>
      {bad ? (
        <p className="text-sm text-rose-400" role="alert">Tutarları rakamla yaz. Örn: 1.250</p>
      ) : (
        !even && (
          <p className="text-sm text-amber-200" role="alert">
            {put > won
              ? `${formatTL(put - won)} daha kazanılmış olmalı.`
              : `Kazanılan, verilenden ${formatTL(won - put)} fazla.`}{' '}
            İki toplam eşit olunca kaydedilir.
          </p>
        )
      )}
      {error && <p className="text-sm text-rose-400" role="alert">{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={() => setOpen(false)} className="btn-ghost flex-1">Vazgeç</button>
        <button disabled={!ready || busy} className="btn-gold flex-1 disabled:opacity-40">
          {busy ? 'Kaydediliyor…' : 'Masrafa işle'}
        </button>
      </div>
    </form>
  )
}

export function ManualResults({ ledger, familyById, canDelete }) {
  const list = ledger.filter((g) => g.manual)
  if (!list.length) return null
  return (
    <ul className="space-y-2.5">
      {[...list].reverse().map((g) => (
        <li key={g.gameId} className="card flex items-center gap-3 p-3.5">
          <span className="text-2xl">🎱</span>
          <div className="min-w-0 flex-1">
            <div className="font-medium">Elle oynanan tombala</div>
            <div className="text-xs text-slate-400">
              {Object.entries(g.perFamily)
                .filter(([, v]) => v)
                .map(([id, v]) => `${familyById[id]?.name || '?'} ${v > 0 ? '+' : ''}${formatTL(v)}`)
                .join(' · ') || 'Herkes denk'}
            </div>
            <div className="text-xs text-slate-500">Yazan: {g.byName}</div>
          </div>
          {canDelete(g) && (
            <button
              onClick={() => confirm('Bu tombala sonucu silinsin mi?') && deleteManualResult(g.gameId)}
              className="-m-2 p-2 text-xs text-slate-500 hover:text-rose-400"
            >
              sil
            </button>
          )}
        </li>
      ))}
    </ul>
  )
}
