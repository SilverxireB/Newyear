import { useState } from 'react'

// Hazır listeden şarkı satırları (kategori görünümü ve arama eşleşmeleri ortak kullanır).
export function SongRows({ songs, queued, busyKey, onPick }) {
  return (
    <ul className="divide-y divide-white/5">
      {songs.map((s) => {
        const id = s.v || s.key
        const inQueue = !!s.v && queued.has(s.v)
        return (
          <li key={id}>
            <button
              onClick={() => onPick(s)}
              disabled={inQueue || !!busyKey}
              className="w-full flex items-center gap-3 py-2.5 text-left active:bg-white/5"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold truncate">{s.t}</span>
                <span className="block text-xs text-slate-400 truncate">{s.a}</span>
              </span>
              <span className={`shrink-0 text-xs font-bold ${inQueue ? 'text-emerald-300' : 'text-gold-300'}`}>
                {inQueue ? '✓ Kuyrukta' : busyKey === id ? '…' : '+ Ekle'}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

export default function ReadyList({ sections, queued, busyKey, onPick }) {
  const [open, setOpen] = useState('')
  const current = sections.find((s) => s.id === open)
  const total = sections.reduce((n, s) => n + s.songs.length, 0)

  return (
    <section id="hazir-liste" className="card p-4 scroll-mt-20">
      <h2 className="font-display font-bold">📚 Hazır liste</h2>
      <p className="text-xs text-slate-400 mt-0.5">{total} şarkı. Türe dokun, şarkıyı seç, sıraya girsin.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {sections.map((s) => (
          <button
            key={s.id}
            onClick={() => setOpen(open === s.id ? '' : s.id)}
            aria-expanded={open === s.id}
            className={`rounded-full border px-3 py-2 text-xs font-semibold transition ${
              open === s.id ? 'border-gold-400/50 bg-gold-500/20 text-gold-200' : 'border-white/10 bg-white/5 text-slate-200'
            }`}
          >
            {s.title} <span className="font-normal text-slate-400">{s.songs.length}</span>
          </button>
        ))}
      </div>
      {current && (
        <div className="mt-3 max-h-96 overflow-y-auto overscroll-contain">
          <SongRows songs={current.songs} queued={queued} busyKey={busyKey} onPick={onPick} />
        </div>
      )}
    </section>
  )
}
