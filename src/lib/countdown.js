import { useEffect, useState } from 'react'

// Ekrana geldiği andan itibaren geri sayar (telefon saatleri farklı olabilir, ortak saat kullanma).
export function useCountdown(seconds) {
  const [left, setLeft] = useState(seconds)
  useEffect(() => {
    const end = Date.now() + seconds * 1000
    const t = setInterval(() => {
      const s = Math.max(0, Math.ceil((end - Date.now()) / 1000))
      setLeft(s)
      if (!s) clearInterval(t)
    }, 250)
    return () => clearInterval(t)
  }, [seconds])
  return left
}
