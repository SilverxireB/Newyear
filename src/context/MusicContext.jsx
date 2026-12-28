import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import {
  clearSkipVotes,
  loadYouTubeApi,
  recordPlay,
  removeFromQueue,
  requestSeek,
  setPlaying,
  subscribeMusicState,
  subscribeQueue,
  updatePlayback,
} from '../lib/music.js'
import { useWakeLock } from '../lib/wakeLock.js'

const MusicContext = createContext(null)

// Konumu bu aralıkla yayınla; diğer cihazlar arayı kendisi hesaplar.
// (Sık yazmak Firestore'un ücretsiz günlük kotasını bitirir, site o gün durur.)
const PUBLISH_MS = 10000

// Müzik oynatıcısı sayfaların DIŞINDA yaşar: çalan cihazda başka sayfaya geçince
// müzik kesilmez. Oynatıcı gizli kalır (bkz. CLAUDE.md, Bilinen tuzaklar).
export function MusicProvider({ children }) {
  const [queue, setQueue] = useState([])
  const [state, setState] = useState({ isPlaying: true })
  const [qError, setQError] = useState('')
  const [isPlayer, setIsPlayer] = useState(false)
  const [viewers, setViewers] = useState(0) // Müzik sayfası açık mı
  const [pos, setPos] = useState({ t: 0, dur: 0 }) // çalan cihazın canlı konumu
  const [notice, setNotice] = useState('')
  const seekRef = useRef(null)
  const ctrlRef = useRef(null) // çalan oynatıcıyı doğrudan kontrol (iOS ses için gerekli)
  const published = useRef({ at: 0, t: 0, dur: 0 })

  // Yalnızca gerektiğinde dinle: Müzik sayfası açıkken ya da bu cihaz çalarken.
  const attach = useCallback(() => {
    setViewers((n) => n + 1)
    return () => setViewers((n) => n - 1)
  }, [])
  const listening = viewers > 0 || isPlayer
  useEffect(() => {
    if (!listening) return undefined
    const u1 = subscribeQueue(
      (q) => {
        setQError('')
        setQueue(q)
      },
      (e) => setQError(e?.code || e?.message || 'okuma hatası'),
    )
    const u2 = subscribeMusicState(setState)
    return () => {
      u1()
      u2()
    }
  }, [listening])

  const now = queue[0] || null
  const isPlaying = state.isPlaying !== false

  const publish = (t, dur) => {
    published.current = { at: Date.now(), t, dur }
    updatePlayback({ posT: t, posDur: dur }).catch(() => {})
  }

  // Çalan cihazdan her saniye gelir; ara ara ya da konum atlayınca (sarma, yeni şarkı) yayınla.
  const onProgress = ({ t, dur }) => {
    setPos({ t, dur })
    if (!isPlaying) return
    const p = published.current
    const age = Date.now() - p.at
    const jumped = Math.abs(t - (p.t + age / 1000)) > 4 || Math.abs(dur - p.dur) > 1
    if (age >= PUBLISH_MS || (jumped && age >= 2000)) publish(t, dur)
  }

  // Duraklat/devam anında gerçek konumu yayınla ki diğer cihazlarda çubuk sıçramasın.
  const posRef = useRef(pos)
  posRef.current = pos
  useEffect(() => {
    if (isPlayer && posRef.current.dur > 0) publish(posRef.current.t, posRef.current.dur)
  }, [isPlaying, isPlayer])

  const onSeek = (target) => {
    if (isPlayer) setPos((p) => ({ ...p, t: target }))
    if (isPlayer && seekRef.current) seekRef.current(target)
    else requestSeek(target)
  }

  // Oynat/duraklat. Çalar cihazda oynatıcıyı DOĞRUDAN (dokunuş içinde) tetikler
  // — iOS'ta sesin başlaması için şart.
  const togglePlay = () => {
    const next = !isPlaying
    if (isPlayer && ctrlRef.current) {
      if (next) ctrlRef.current.play()
      else ctrlRef.current.pause()
    }
    setPlaying(next)
  }

  // "Bu cihazda çal" — açınca aynı zamanda çalmayı da başlatır (dokunuş içinde).
  const togglePlayerDevice = () => {
    const on = !isPlayer
    setIsPlayer(on)
    setNotice('')
    if (on) {
      loadYouTubeApi()
      setPlaying(true)
      if (ctrlRef.current) ctrlRef.current.play() // oynatıcı hazırsa hemen başlat
    }
  }

  // Kuyruktan çıkar (atla ya da bitti). Skor 2/3'te ayrıca sayılır.
  // Geçmişe yazmayı BEKLEME: internet dalgalansa da sıradaki şarkı hemen başlasın.
  const advance = async (item) => {
    if (!item) return
    recordPlay(item, false).catch(() => {})
    clearSkipVotes().catch(() => {})
    await removeFromQueue(item.id)
  }

  const onFail = (item) => {
    if (!item) return
    setNotice(`“${item.title}” sitede çalınamıyor, sıradakine geçildi.`)
    advance(item).catch(() => {})
  }

  const value = useMemo(
    () => ({ queue, state, qError, isPlayer, isPlaying, pos, notice, attach, advance, onSeek, togglePlay, togglePlayerDevice }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [queue, state, qError, isPlayer, isPlaying, pos, notice, attach],
  )

  return (
    <MusicContext.Provider value={value}>
      {children}
      {/* Gizli oynatıcı: video görünmez, sadece ses. */}
      {now && isPlayer && (
        <PlayerEngine
          now={now}
          isPlaying={isPlaying}
          onEnded={() => advance(now)}
          onFail={onFail}
          onCredit={(item) => recordPlay(item, true)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onNext={() => advance(now)}
          onProgress={onProgress}
          seekRef={seekRef}
          ctrlRef={ctrlRef}
          seekReq={state.seekReq}
          seekReqAt={state.seekReqAt}
        />
      )}
    </MusicContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useMusic = () => useContext(MusicContext)

// YouTube ses motoru — ekran dışında, görünmez. Sadece müzik çalar.
function PlayerEngine({ now, isPlaying, onEnded, onFail, onCredit, onPlay, onPause, onNext, onProgress, seekRef, ctrlRef, seekReq, seekReqAt }) {
  const hostRef = useRef(null)
  const playerRef = useRef(null)
  const currentIdRef = useRef(null) // yüklü KUYRUK öğesinin id'si (aynı şarkı üst üste eklenebilir)
  const loadedAtRef = useRef(0)
  const creditedRef = useRef(null) // puan verilmiş kuyruk öğesinin id'si
  const lastSeekRef = useRef(0)
  const onEndedRef = useRef(onEnded)
  const onFailRef = useRef(onFail)
  const onCreditRef = useRef(onCredit)
  const onPlayRef = useRef(onPlay)
  const onPauseRef = useRef(onPause)
  const onNextRef = useRef(onNext)
  const onProgressRef = useRef(onProgress)
  const nowRef = useRef(now)
  const isPlayingRef = useRef(isPlaying)
  onEndedRef.current = onEnded
  onFailRef.current = onFail
  onCreditRef.current = onCredit
  onPlayRef.current = onPlay
  onPauseRef.current = onPause
  onNextRef.current = onNext
  onProgressRef.current = onProgress
  nowRef.current = now
  isPlayingRef.current = isPlaying

  // Ekranı uyanık tut → çalan cihazda müzik kesilmesin.
  useWakeLock(true)

  // Oynatıcıyı bir kez oluştur + her saniye ilerlemeyi kontrol et (2/3 → puan).
  useEffect(() => {
    let cancelled = false
    let poll
    loadYouTubeApi().then((YT) => {
      if (cancelled || !hostRef.current) return
      playerRef.current = new YT.Player(hostRef.current, {
        width: '320',
        height: '180',
        playerVars: { autoplay: 1, playsinline: 1, rel: 0 },
        events: {
          onReady: (e) => {
            currentIdRef.current = nowRef.current?.id || null
            loadedAtRef.current = Date.now()
            try {
              e.target.setPlaybackQuality('small')
            } catch {
              // yoksay
            }
            if (seekRef) seekRef.current = (sec) => {
              try {
                e.target.seekTo(sec, true)
              } catch {
                // yoksay
              }
            }
            if (ctrlRef) ctrlRef.current = {
              play: () => {
                try {
                  e.target.playVideo()
                } catch {
                  // yoksay
                }
              },
              pause: () => {
                try {
                  e.target.pauseVideo()
                } catch {
                  // yoksay
                }
              },
            }
            if (nowRef.current) e.target.loadVideoById(nowRef.current.videoId)
            // iOS ilk otomatik oynatmayı engellerse durumu 'duraklatıldı'ya çek
            // (kullanıcı ▶️ Devam'a bir kez dokununca ses başlar).
            setTimeout(() => {
              const p = playerRef.current
              if (!p || !p.getPlayerState) return
              const st = p.getPlayerState()
              const YT = window.YT
              if (isPlayingRef.current && st !== YT.PlayerState.PLAYING && st !== YT.PlayerState.BUFFERING) {
                onPauseRef.current?.()
              }
            }, 1500)
          },
          // Silinmiş ya da sitede çalmaya kapalı video: kuyruk kilitlenmesin, sıradakine geç.
          onError: (e) => {
            if ([2, 100, 101, 150].includes(e.data)) onFailRef.current?.(nowRef.current)
          },
          onStateChange: (e) => {
            const YT = window.YT
            if (e.data === YT.PlayerState.ENDED) {
              onEndedRef.current?.()
              return
            }
            // Yalnızca sekme ARKA PLANDAYKEN otomatik duraklamayı geri al
            // (ön planda iOS'un engellemesiyle çakışmasın, sarma titremesin).
            if (e.data === YT.PlayerState.PAUSED && isPlayingRef.current && document.hidden) {
              const p = playerRef.current
              if (p && p.playVideo) {
                try {
                  p.playVideo()
                } catch {
                  // yoksay
                }
              }
            }
          },
        },
      })
      poll = setInterval(() => {
        const p = playerRef.current
        const item = nowRef.current
        if (!p || !p.getCurrentTime || !item) return
        const dur = p.getDuration ? p.getDuration() : 0
        const t = p.getCurrentTime()
        // İlerlemeyi yayınla (çubuk için).
        onProgressRef.current?.({ t, dur })
        // Bildirim/kilit ekranındaki ilerleme çubuğuna gerçek konumu yaz.
        if ('mediaSession' in navigator && navigator.mediaSession.setPositionState && dur > 0) {
          try {
            navigator.mediaSession.setPositionState({ duration: dur, position: Math.min(t, dur), playbackRate: 1 })
          } catch {
            // yoksay
          }
        }
        // 2/3 → ekleyene puan (video başına bir kez).
        // (Yeni yüklenen şarkıda ilk saniyeler eski şarkının süresi okunabilir, bekle.)
        if (creditedRef.current !== item.id && Date.now() - loadedAtRef.current > 3000 && dur > 0 && t / dur >= 2 / 3) {
          creditedRef.current = item.id
          onCreditRef.current?.(item)
        }
      }, 1000)
    })
    return () => {
      cancelled = true
      if (poll) clearInterval(poll)
      if (seekRef) seekRef.current = null
      if (ctrlRef) ctrlRef.current = null
      try {
        playerRef.current?.destroy()
      } catch {
        // yoksay
      }
      playerRef.current = null
    }
  }, [])

  // Başka cihazdan gelen sarma isteğini uygula.
  useEffect(() => {
    if (!seekReqAt || seekReqAt === lastSeekRef.current) return
    lastSeekRef.current = seekReqAt
    const p = playerRef.current
    if (p && p.seekTo && typeof seekReq === 'number') {
      try {
        p.seekTo(seekReq, true)
      } catch {
        // yoksay
      }
    }
  }, [seekReqAt, seekReq])

  // Kuyruğun başı değişince yeni videoyu yükle.
  useEffect(() => {
    const p = playerRef.current
    if (!p || !p.loadVideoById) return
    if (!now) {
      try {
        p.stopVideo()
      } catch {
        // yoksay
      }
      currentIdRef.current = null
      return
    }
    if (now.id !== currentIdRef.current) {
      currentIdRef.current = now.id
      loadedAtRef.current = Date.now()
      p.loadVideoById(now.videoId)
    }
  }, [now?.videoId, now?.id])

  // Oynat/duraklat senkronu.
  useEffect(() => {
    const p = playerRef.current
    if (!p || !p.playVideo) return
    if (isPlaying) p.playVideo()
    else p.pauseVideo()
  }, [isPlaying, now?.id])

  // Sekmeye dönünce çalması gerekiyorsa devam ettir.
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState !== 'visible') return
      const p = playerRef.current
      if (p && p.playVideo && isPlayingRef.current) {
        try {
          p.playVideo()
        } catch {
          // yoksay
        }
      }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  // Medya oturumu: bildirim / kilit ekranı kontrolleri + arka planda çalma.
  useEffect(() => {
    if (!('mediaSession' in navigator) || !now) return
    try {
      navigator.mediaSession.metadata = new window.MediaMetadata({
        title: now.title || 'Müzik',
        artist: now.author || 'Newyear Traitors',
        album: 'Newyear Traitors 🎵',
        artwork: [
          { src: `https://img.youtube.com/vi/${now.videoId}/mqdefault.jpg`, sizes: '320x180', type: 'image/jpeg' },
          { src: `https://img.youtube.com/vi/${now.videoId}/hqdefault.jpg`, sizes: '480x360', type: 'image/jpeg' },
        ],
      })
    } catch {
      // yoksay
    }
  }, [now?.videoId, now?.title])

  useEffect(() => {
    if (!('mediaSession' in navigator)) return
    try {
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused'
    } catch {
      // yoksay
    }
  }, [isPlaying])

  useEffect(() => {
    if (!('mediaSession' in navigator)) return undefined
    const set = (action, handler) => {
      try {
        navigator.mediaSession.setActionHandler(action, handler)
      } catch {
        // desteklenmeyen aksiyon
      }
    }
    set('play', () => onPlayRef.current?.())
    set('pause', () => onPauseRef.current?.())
    set('nexttrack', () => onNextRef.current?.())
    return () => {
      set('play', null)
      set('pause', null)
      set('nexttrack', null)
    }
  }, [])

  // Ekran dışında ama gerçek boyutta render → ses kesintisiz, video görünmez.
  return (
    <div aria-hidden="true" style={{ position: 'fixed', left: -9999, top: 0, width: 320, height: 180, opacity: 0, pointerEvents: 'none' }}>
      <div ref={hostRef} />
    </div>
  )
}
