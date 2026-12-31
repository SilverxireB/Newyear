import { useEffect, useState } from 'react'

const BUNDLE = /\/assets\/index-[\w-]+\.js/

// Site açık kalmışken yeni sürüm yayınlanırsa haber ver. Kendiliğinden YENİLEME:
// müzik çalan cihazda ses kesilir, yazılan yazı gider.
export default function UpdateNotice() {
  const [fresh, setFresh] = useState(false)

  useEffect(() => {
    const mine = [...document.scripts].map((s) => s.src.match(BUNDLE)?.[0]).find(Boolean)
    if (!mine) return // geliştirme ortamı
    let last = 0
    const check = async () => {
      if (document.hidden || Date.now() - last < 60000) return
      last = Date.now()
      try {
        const html = await (await fetch('/index.html', { cache: 'no-store' })).text()
        const live = html.match(BUNDLE)?.[0]
        if (live && live !== mine) setFresh(true)
      } catch {
        // internet yok: sonra yine bakılır
      }
    }
    check()
    const t = setInterval(check, 10 * 60000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])

  if (!fresh) return null
  return (
    <button
      onClick={() => location.reload()}
      className="fixed inset-x-4 bottom-24 z-30 mx-auto max-w-sm rounded-xl bg-gold-500 px-4 py-3 text-sm font-semibold text-night-950 shadow-lg"
    >
      ✨ Sitenin yeni hali var. Yenilemek için dokun
    </button>
  )
}
