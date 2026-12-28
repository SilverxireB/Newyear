import { useEffect, useRef, useState } from 'react'
import { importPlaylist, pendingPicks, removePlaylist, resolvePick, subscribeLibrary } from '../lib/musicLibrary.js'
import { SONG_PICKS } from '../data/songPicks.js'

const BATCH = 50 // bir basışta en çok bu kadar arama hakkı harca (günlük hak ~100)
const TOTAL = SONG_PICKS.reduce((n, c) => n + c.songs.length, 0)

export default function MusicLibraryAdmin() {
  const [lib, setLib] = useState(null)
  const [link, setLink] = useState('')
  const [busy, setBusy] = useState('') // '' | 'list' | 'picks'
  const [msg, setMsg] = useState('')
  const [done, setDone] = useState(0)
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    const u = subscribeLibrary(setLib)
    return () => {
      alive.current = false
      u()
    }
  }, [])
  if (!lib) return null
  const left = pendingPicks(lib)

  const addList = async () => {
    setBusy('list')
    setMsg('')
    try {
      const r = await importPlaylist(link)
      setLink('')
      setMsg(`✓ “${r.title}”: ${r.songs.length} şarkı eklendi${r.skipped ? `, sitede çalmayan ${r.skipped} tanesi ayıklandı` : ''}.`)
    } catch (e) {
      setMsg(e.message)
    } finally {
      setBusy('')
    }
  }

  const prepare = async () => {
    setBusy('picks')
    setMsg('')
    setDone(0)
    let ok = 0
    try {
      for (const name of left.slice(0, BATCH)) {
        if (!alive.current) return // sayfadan çıkıldı: hak harcamayı bırak
        try {
          await resolvePick(name)
        } catch (e) {
          if (!e.none) throw e
        }
        setDone(++ok)
      }
      setMsg(`✓ ${ok} şarkı hazırlandı.`)
    } catch (e) {
      setMsg(`${ok} şarkı hazırlandı, sonra durdu: ${e.message}`)
    } finally {
      setBusy('')
    }
  }

  return (
    <section className="card p-4 space-y-3">
      <div>
        <h2 className="font-display font-bold mb-1">🎵 Hazır müzik listesi</h2>
        <p className="text-xs text-slate-500">Buradaki şarkılar seçilince günlük arama hakkı harcanmaz.</p>
      </div>

      <div className="flex gap-2">
        <input
          className="input py-2.5 flex-1"
          placeholder="YouTube çalma listesi linki"
          value={link}
          onChange={(e) => setLink(e.target.value)}
        />
        <button onClick={addList} disabled={!link.trim() || !!busy} className="btn-gold px-4 text-sm shrink-0 disabled:opacity-40">
          {busy === 'list' ? '…' : 'Çek'}
        </button>
      </div>

      {Object.entries(lib.lists).map(([id, l]) => (
        <div key={id} className="flex items-center gap-2 text-sm">
          <span className="flex-1 truncate">{l.title}</span>
          <span className="text-xs text-slate-400">{l.songs.length} şarkı</span>
          <button
            onClick={() => confirm(`“${l.title}” hazır listeden kaldırılsın mı?`) && removePlaylist(id)}
            className="px-2 py-1 text-slate-400"
            aria-label={`${l.title} kaldır`}
          >
            ✕
          </button>
        </div>
      ))}

      <div className="rounded-xl bg-night-900/50 border border-white/10 p-3">
        <div className="text-sm font-medium">Seçilmiş şarkılar: {TOTAL - left.length}/{TOTAL} hazır</div>
        {left.length > 0 && (
          <>
            <p className="mt-1 text-xs text-slate-400">
              Her şarkı YouTube’da bir kez aranır, sonra hep hazır durur. Bir basışta en fazla {BATCH} arama harcar.
            </p>
            <button onClick={prepare} disabled={!!busy} className="btn-ghost w-full mt-2 py-2.5 text-sm">
              {busy === 'picks' ? `Hazırlanıyor… ${done}/${Math.min(BATCH, left.length + done)}` : `${Math.min(BATCH, left.length)} şarkıyı hazırla`}
            </button>
          </>
        )}
      </div>
      {msg && <p className="text-sm text-slate-200" role="status">{msg}</p>}
    </section>
  )
}
