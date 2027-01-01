import { useEffect, useState } from 'react'
import { disablePush, enablePush, pushState } from '../lib/push.js'

// Ana sayfadaki bildirim kutusu. Açınca küçük bir satıra döner, oradan kapatılabilir.
export default function PushCard() {
  const [state, setState] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    pushState().then(setState, () => setState('none'))
  }, [])

  const run = async (action) => {
    setBusy(true)
    try {
      setState(await action())
    } catch {
      alert('Olmadı, internetini kontrol edip tekrar dene.')
    } finally {
      setBusy(false)
    }
  }

  if (!state || state === 'none') return null
  if (state === 'on')
    return (
      <p className="text-center text-xs text-slate-300">
        🔔 Bildirimler açık ·{' '}
        <button onClick={() => run(disablePush)} disabled={busy} className="py-2 underline">Kapat</button>
      </p>
    )
  return (
    <section className="card p-4">
      <h2 className="font-display font-bold">🔔 Bildirimleri aç</h2>
      {state === 'off' && (
        <>
          <p className="mt-1 text-sm text-slate-300">Oyun başlayınca, oylama açılınca ve duyuru olunca telefonuna haber gelsin.</p>
          <button onClick={() => run(enablePush)} disabled={busy} className="btn-gold mt-3 w-full py-3">{busy ? 'Açılıyor…' : 'Aç'}</button>
        </>
      )}
      {state === 'denied' && (
        <p className="mt-1 text-sm text-slate-300">Telefonun bu siteden gelen bildirimleri engelliyor. Tarayıcıda site ayarlarını aç, Bildirimler’e izin ver, sonra sayfayı yenile.</p>
      )}
      {state === 'ios' && (
        <p className="mt-1 text-sm text-slate-300">iPhone’da önce Safari’de Paylaş düğmesine bas, “Ana Ekrana Ekle”yi seç. Sonra siteyi ana ekrandaki simgeden aç, bu kutu orada çalışır.</p>
      )}
    </section>
  )
}
