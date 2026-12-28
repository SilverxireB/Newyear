import { useEffect, useRef, useState } from 'react'

// 🎆 Gece yarısı şöleni: 31 Aralık 23:59:50'de tam ekran geri sayım (10…1),
// 00:00'da havai fişek + "MUTLU YILLAR". 1 Ocak 00:00–00:10 arasında app'i
// açan da görür. Test: adrese ?kutlama ekle (5 sn'lik hızlı prova).
export default function Midnight() {
  const [phase, setPhase] = useState('idle') // idle | count | party
  const [left, setLeft] = useState(10)
  const dismissed = useRef(false)
  const testUntil = useRef(0)

  // Yeni yılın yılı (Aralık'ta bir sonraki yıl, 1 Ocak'ta içinde bulunulan yıl)
  const now0 = new Date()
  const nyYear = now0.getMonth() === 11 ? now0.getFullYear() + 1 : now0.getFullYear()

  useEffect(() => {
    try {
      if (sessionStorage.getItem(`ny-ok2-${nyYear}`)) dismissed.current = true
    } catch { /* yok say */ }
    // Test modu: ?kutlama → 5 sn geri sayım + şölen
    if (new URLSearchParams(window.location.search).has('kutlama')) {
      testUntil.current = Date.now() + 5000
    }
    const iv = setInterval(() => {
      const now = new Date()
      // Test akışı
      if (testUntil.current) {
        const d = (testUntil.current - Date.now()) / 1000
        if (d > 0) {
          setPhase('count'); setLeft(Math.ceil(d))
        } else setPhase('party')
        return
      }
      // Gerçek akış
      if (now.getMonth() === 0 && now.getDate() === 1 && now.getHours() === 0 && now.getMinutes() < 10) {
        setPhase(dismissed.current ? 'idle' : 'party')
        return
      }
      const ny = new Date(now.getFullYear() + 1, 0, 1, 0, 0, 0)
      const diff = (ny.getTime() - now.getTime()) / 1000
      if (diff > 0 && diff <= 10) { setPhase('count'); setLeft(Math.ceil(diff)) }
      else setPhase('idle')
    }, 400)
    return () => clearInterval(iv)
  }, [nyYear])

  const close = () => {
    if (testUntil.current) {
      // Prova bitti: gerçek gece yarısı şöleni yine görünsün.
      testUntil.current = 0
      setPhase('idle')
      return
    }
    dismissed.current = true
    try { sessionStorage.setItem(`ny-ok2-${nyYear}`, '1') } catch { /* yok say */ }
    setPhase('idle')
  }

  if (phase === 'idle') return null

  return (
    <div className="fixed inset-0 z-[100] bg-[#05060f] flex flex-col items-center justify-center overflow-hidden">
      {phase === 'party' && <FireworksCanvas />}

      {phase === 'count' ? (
        <div key={left} className="mn-count font-display">{left}</div>
      ) : (
        <div className="relative text-center px-6 mn-in">
          <div className="text-7xl mb-4">🥂</div>
          <div className="font-display font-extrabold leading-tight text-5xl sm:text-6xl mn-gold">
            MUTLU YILLAR
          </div>
          <div className="font-display font-extrabold mn-gold text-7xl sm:text-8xl mt-2">{nyYear}</div>
          <div className="mt-5 text-slate-300">Nice senelere, Newyear Traitors! 🎆</div>
          <button onClick={close} className="btn-ghost mt-8 px-6 py-2.5">Kutlamaya devam →</button>
        </div>
      )}

      <style>{`
        .mn-count {
          font-size: min(55vw, 22rem); font-weight: 800; line-height: 1;
          background: linear-gradient(180deg, #ffe9a8, #f7d066 55%, #c9990f);
          -webkit-background-clip: text; background-clip: text; color: transparent;
          animation: mnPop .9s cubic-bezier(.2,1.3,.4,1) both;
          text-shadow: none;
        }
        @keyframes mnPop { 0% { transform: scale(2.2); opacity: 0; } 35% { transform: scale(1); opacity: 1; } 100% { transform: scale(.92); opacity: .95; } }
        .mn-gold {
          background: linear-gradient(100deg, #ffe9a8 20%, #f7d066 45%, #fff6d8 50%, #f7d066 55%, #ffe9a8 80%);
          background-size: 220% auto;
          -webkit-background-clip: text; background-clip: text; color: transparent;
          animation: mnSheen 2.4s linear infinite;
        }
        @keyframes mnSheen { to { background-position: -220% center; } }
        .mn-in { animation: mnIn .8s cubic-bezier(.2,1.2,.35,1) both; }
        @keyframes mnIn { from { transform: scale(.6); opacity: 0; } to { transform: scale(1); opacity: 1; } }
        @media (prefers-reduced-motion: reduce) {
          .mn-count, .mn-in { animation: none; }
          .mn-gold { animation: none; }
        }
      `}</style>
    </div>
  )
}

// Canvas havai fişek — hafif parçacık sistemi (kütüphane yok).
function FireworksCanvas() {
  const ref = useRef(null)
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) return
    const cv = ref.current
    const ctx = cv.getContext('2d')
    let w, h, raf
    const fit = () => { w = cv.width = window.innerWidth; h = cv.height = window.innerHeight }
    fit()
    window.addEventListener('resize', fit)
    const colors = ['#f7d066', '#ff5c8a', '#6ad0ff', '#7bffb0', '#b78cff', '#ffffff']
    const parts = []
    const burst = (x, y) => {
      const col = colors[(Math.random() * colors.length) | 0]
      const n = 42 + ((Math.random() * 25) | 0)
      for (let i = 0; i < n; i++) {
        const a = (Math.PI * 2 * i) / n + Math.random() * 0.2
        const sp = 2 + Math.random() * 4.2
        parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, col })
      }
    }
    let last = 0
    const loop = (ts) => {
      raf = requestAnimationFrame(loop)
      if (ts - last > 650 && parts.length < 900) {
        last = ts
        burst(w * (0.15 + Math.random() * 0.7), h * (0.12 + Math.random() * 0.45))
      }
      ctx.fillStyle = 'rgba(5,6,15,0.22)'
      ctx.fillRect(0, 0, w, h)
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i]
        p.x += p.vx; p.y += p.vy; p.vy += 0.045; p.vx *= 0.985; p.life -= 0.012
        if (p.life <= 0) { parts.splice(i, 1); continue }
        ctx.globalAlpha = Math.max(p.life, 0)
        ctx.fillStyle = p.col
        ctx.fillRect(p.x, p.y, 2.6, 2.6)
      }
      ctx.globalAlpha = 1
    }
    raf = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', fit) }
  }, [])
  return <canvas ref={ref} className="absolute inset-0" aria-hidden="true" />
}
