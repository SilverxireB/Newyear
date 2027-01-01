import { useState } from 'react'
import { announce } from '../lib/push.js'

// Yönetim: bildirimi açık olan herkese kısa duyuru.
export default function Announce() {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [info, setInfo] = useState('')

  const send = async (e) => {
    e.preventDefault()
    if (!text.trim()) return
    setBusy(true)
    setInfo('')
    try {
      const { sent } = await announce(text.trim())
      setInfo(sent ? `✅ ${sent} kişiye gitti` : 'Henüz kimse bildirimleri açmamış. Ana sayfadaki kutudan açsınlar.')
      if (sent) setText('')
    } catch (err) {
      setInfo(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card p-4">
      <h2 className="font-display font-bold">📣 Herkese duyur</h2>
      <p className="mb-3 text-xs text-slate-300">Bildirimleri açık olanların telefonuna gider.</p>
      <form onSubmit={send} className="flex gap-2">
        <input className="input min-w-0 flex-1" maxLength={160} placeholder="Örn: Yemek hazır, sofraya!" value={text} onChange={(e) => setText(e.target.value)} aria-label="Duyuru" />
        <button disabled={busy || !text.trim()} className="btn-gold shrink-0 px-4 disabled:opacity-40">{busy ? '…' : 'Gönder'}</button>
      </form>
      {info && <p className="mt-2 text-sm text-slate-200" role="status">{info}</p>}
    </section>
  )
}
