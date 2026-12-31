import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import ReadyList, { SongRows } from '../components/ReadyList.jsx'
import { findSongs, librarySections, resolvePick, subscribeLibrary, thumbOf } from '../lib/musicLibrary.js'
import { useMusic } from '../context/MusicContext.jsx'
import {
  addToQueue,
  fetchYouTubeMeta,
  loadYouTubeApi,
  parseYouTube,
  removeFromQueue,
  searchYouTube,
  SKIP_THRESHOLD,
  skipVoteCount,
  subscribeHistory,
  subscribeStats,
  toggleSkipVote,
} from '../lib/music.js'

// saniye → dk:sn
function fmt(sec) {
  if (!sec || sec < 0 || !isFinite(sec)) return '0:00'
  const s = Math.floor(sec)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}


export default function Music() {
  const { profile, user, admin } = useAuth()
  const uid = user?.uid
  // Oynatıcı sayfada değil MusicContext'te yaşar: başka sayfaya geçince müzik susmaz.
  const { queue, state, qError, isPlayer, isPlaying, pos, notice, attach, advance, onSeek, togglePlay, togglePlayerDevice } =
    useMusic()
  const [history, setHistory] = useState([])
  const [stats, setStats] = useState([])
  const [input, setInput] = useState('')
  const [adding, setAdding] = useState(false)
  const [results, setResults] = useState(null) // arama sonuçları (null = kapalı)
  const [added, setAdded] = useState([]) // bu aramadan kuyruğa eklenen videoId'ler
  const [searchError, setSearchError] = useState('')
  const [lib, setLib] = useState(null) // hazır liste (arama hakkı yemez)
  const [picking, setPicking] = useState('') // eklenmekte olan hazır şarkı
  const [, setTick] = useState(0) // saniyede bir yeniden çiz (ilerleme çubuğu)

  useEffect(() => {
    const u1 = attach()
    const u3 = subscribeHistory(setHistory)
    const u4 = subscribeStats(setStats)
    const u5 = subscribeLibrary(setLib)
    const clock = setInterval(() => setTick((n) => n + 1), 1000)
    loadYouTubeApi() // oynatıcı hazır olsun diye önden yükle (iOS gecikmesini azaltır)
    return () => {
      u1()
      u3()
      u4()
      u5()
      clearInterval(clock)
    }
  }, [attach])

  const now = queue[0] || null
  const upNext = queue.slice(1)

  // İlerleme: çalan cihaz kendi canlı değerini, diğerleri yayınlanan konumu (ara değerli) kullanır.
  let curT = 0
  let curDur = 0
  if (isPlayer) {
    curT = pos.t
    curDur = pos.dur
  } else {
    curDur = state.posDur || 0
    curT = state.posT || 0
    if (isPlaying && state.posAt) curT += Math.max(0, (Date.now() - state.posAt) / 1000)
    if (curDur) curT = Math.min(curT, curDur)
  }

  const topSongs = useMemo(
    () => [...history].filter((h) => (h.playCount || 0) > 0).sort((a, b) => (b.playCount || 0) - (a.playCount || 0)).slice(0, 5),
    [history],
  )

  const isLink = /youtu\.?be|https?:/i.test(input)
  const sections = useMemo(() => (lib ? librarySections(lib) : []), [lib])
  const matches = useMemo(() => (isLink ? [] : findSongs(sections, input)), [sections, input, isLink])
  const queued = useMemo(() => new Set(queue.map((x) => x.videoId)), [queue])

  // Hazır listeden ekle. Daha önce hiç aranmamış şarkıysa bir kez aranır ve kaydedilir.
  const pickSong = async (s) => {
    if (picking) return
    setPicking(s.v || s.key)
    setSearchError('')
    try {
      const song = s.v ? s : await resolvePick(s.key)
      await addToQueue({ videoId: song.v, title: s.key || s.t, thumbnail: thumbOf(song.v), author: s.a, uid, name: profile?.name })
      setInput('')
    } catch (err) {
      setSearchError(err?.message || 'Eklenemedi, tekrar dene.')
    } finally {
      setPicking('')
    }
  }

  // Kutuya link de şarkı adı da yazılabilir.
  const submit = async () => {
    const text = input.trim()
    if (!text || adding) return
    const link = text.match(/(https?:\/\/|(www\.|m\.|music\.)?youtu\.?be)\S+/i)?.[0]
    if (link) return add(/^https?:/i.test(link) ? link : `https://${link}`)
    setAdding(true)
    setSearchError('')
    setResults(null)
    setAdded([])
    try {
      setResults(await searchYouTube(text))
    } catch (err) {
      setSearchError(err.message)
    } finally {
      setAdding(false)
    }
  }

  const addResult = async ({ videoId, title, thumbnail, author }) => {
    setAdded((a) => [...a, videoId])
    setSearchError('')
    try {
      await addToQueue({ videoId, title, thumbnail, author, uid, name: profile?.name })
    } catch (err) {
      setAdded((a) => a.filter((x) => x !== videoId))
      setSearchError(`Eklenemedi: ${err?.code || err?.message}`)
    }
  }

  const closeResults = () => {
    setResults(null)
    setInput('')
  }

  const add = async (raw) => {
    const videoId = parseYouTube(raw)
    if (!videoId) {
      alert('Tek şarkı linki yapıştır (YouTube ya da YouTube Music). Liste/playlist linki değil.')
      return
    }
    setAdding(true)
    try {
      const meta = await fetchYouTubeMeta(videoId)
      await addToQueue({ videoId, ...meta, uid, name: profile?.name })
      setInput('')
    } catch (err) {
      if (err?.code === 'permission-denied') {
        alert('Eklenemedi. Yöneticiye haber ver (izin: queue).')
      } else {
        alert(`Eklenemedi: ${err?.code || err?.message || 'bilinmeyen hata'}`)
      }
    } finally {
      setAdding(false)
    }
  }

  // Atla: host/admin/kendi şarkın serbest; diğer izleyiciler için 3 oy gerekir.
  const canForceSkip = now && (isPlayer || admin || now.addedByUid === uid)
  const skipVotes = skipVoteCount(state, now?.id)
  const iVotedSkip = !!(now && state.skipVotes?.[now.id]?.[uid])

  const skip = () => {
    if (!now) return
    if (canForceSkip) {
      advance(now)
      return
    }
    toggleSkipVote(now.id, uid, iVotedSkip)
    if (!iVotedSkip && skipVotes + 1 >= SKIP_THRESHOLD) advance(now)
  }

  const requeue = (item) => {
    add(item.videoId)
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold">🎵 Müzik</h1>
        <p className="text-slate-400 text-sm">Şarkını ekle, sırası gelince hoparlörde çalsın.</p>
      </div>

      {qError && (
        <div className="card p-3 text-xs text-rose-300 bg-rose-500/10 border-rose-500/30">
          Şarkılar açılmadı, sayfayı yenile. Düzelmezse yöneticiye söyle ({qError}).
        </div>
      )}

      {/* Şarkı ekleme */}
      <div className="card p-3 space-y-2">
        <div className="flex gap-2">
          <input
            className="input py-2.5 flex-1"
            placeholder="Şarkı adı yaz ya da link yapıştır…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return
              // Hazır listede varsa Enter arama hakkı harcamasın; isteyen düğmeye basar.
              if (matches.length) e.currentTarget.blur()
              else submit()
            }}
            enterKeyHint="search"
          />
          <button onClick={submit} disabled={adding || !input.trim()} className="btn-gold px-4 text-sm shrink-0">
            {adding ? '…' : isLink ? 'Ekle' : 'Ara'}
          </button>
        </div>
        {!input && !results && (
          <button
            onClick={() => document.getElementById('hazir-liste')?.scrollIntoView({ behavior: 'smooth' })}
            className="btn-ghost w-full py-2.5 text-sm"
          >
            📚 Hazır listeden seç
          </button>
        )}
        {searchError && <p className="text-sm text-rose-400" role="alert">{searchError}</p>}
        {!results && matches.length > 0 && (
          <div className="pt-1">
            <p className="text-xs text-slate-400">Hazır listede var. Aradığın bu değilse “Ara”ya bas.</p>
            <SongRows songs={matches} queued={queued} busyKey={picking} onPick={pickSong} />
          </div>
        )}
        {results && (
          <div className="pt-1">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{results.length ? 'Dokun, kuyruğa eklensin' : 'Sonuç çıkmadı, başka türlü yaz.'}</span>
              <button onClick={closeResults} className="py-2 pl-4 text-slate-300">Kapat</button>
            </div>
            <ul className="divide-y divide-white/5">
              {results.map((r) => {
                const done = added.includes(r.videoId)
                return (
                  <li key={r.videoId}>
                    <button
                      onClick={() => addResult(r)}
                      disabled={done}
                      className="w-full flex items-center gap-3 py-2 text-left active:bg-white/5"
                    >
                      <span className="relative shrink-0">
                        <img src={r.thumbnail} alt="" className="w-20 aspect-video rounded-lg object-cover bg-white/5" />
                        {r.duration > 0 && (
                          <span className="absolute bottom-0.5 right-0.5 rounded bg-black/80 px-1 text-[10px] tabular-nums">
                            {r.duration >= 3600 ? `${Math.floor(r.duration / 3600)} sa ${Math.floor((r.duration % 3600) / 60)} dk` : fmt(r.duration)}
                          </span>
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold line-clamp-2">{r.title}</span>
                        <span className="block text-xs text-slate-400 truncate">{r.author}</span>
                      </span>
                      <span className={`shrink-0 text-xs font-bold ${done ? 'text-emerald-300' : 'text-gold-300'}`}>
                        {done ? '✓ Eklendi' : '+ Ekle'}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </div>

      {/* Şimdi çalıyor — müzik kartı */}
      <section className="card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold">Şimdi çalıyor</h2>
          <button
            onClick={togglePlayerDevice}
            className={`text-xs font-bold px-2.5 py-1.5 rounded-lg border transition ${
              isPlayer
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : 'bg-white/5 text-slate-300 border-white/10'
            }`}
          >
            {isPlayer ? '📻 Bu cihaz çalıyor' : '📻 Bu cihazda çal'}
          </button>
        </div>

        {!now && (
          <div className="text-slate-400 text-sm py-6 text-center">
            Şu an şarkı yok. İlkini sen ekle 🎧
          </div>
        )}

        {now && (
          <div className="flex items-center gap-3">
            <div className="relative shrink-0">
              {now.thumbnail ? (
                <img src={now.thumbnail} alt="" className="w-20 h-20 rounded-xl object-cover" />
              ) : (
                <div className="w-20 h-20 rounded-xl bg-night-900 grid place-items-center text-3xl">🎵</div>
              )}
              {isPlayer && isPlaying && (
                <span className="absolute inset-0 grid place-items-center">
                  <span className="eq"><i /><i /><i /><i /></span>
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-medium text-sm line-clamp-2">{now.title}</div>
              <div className="text-xs text-slate-500">{now.author}</div>
              <div className="text-[11px] text-slate-500 mt-1">Ekleyen: {now.addedByName || 'biri'}</div>
            </div>
          </div>
        )}

        {now && (
          <div className="space-y-1">
            <div className="relative pt-3">
              {curDur > 0 && (
                <span
                  className="pointer-events-none absolute top-0 text-[11px] leading-none"
                  style={{ left: '66.6%', transform: 'translateX(-50%)', opacity: curT / curDur >= 2 / 3 ? 1 : 0.4 }}
                  title="Buraya gelince şarkıyı ekleyene DJ puanı yazılır"
                >
                  🏆
                </span>
              )}
              <input
                type="range"
                min={0}
                max={curDur || 0}
                value={Math.min(curT, curDur || 0)}
                step="1"
                onChange={(e) => onSeek(Number(e.target.value))}
                disabled={!curDur}
                className="w-full accent-gold-500 h-1.5"
                aria-label="İlerleme"
              />
            </div>
            <div className="flex justify-between text-[10px] text-slate-500 tabular-nums">
              <span>{fmt(curT)}</span>
              <span>{curDur ? fmt(curDur) : '–:––'}</span>
            </div>
          </div>
        )}

        {now && (
          <div className="flex items-center gap-2">
            <button onClick={() => onSeek(Math.max(0, curT - 10))} disabled={!curDur} className="btn-ghost px-3 py-2.5 text-sm">
              ⏪
            </button>
            <button onClick={togglePlay} className="btn-ghost flex-1 py-2.5 text-sm">
              {isPlaying ? '⏸ Duraklat' : '▶️ Devam'}
            </button>
            <button onClick={() => onSeek(curT + 10)} disabled={!curDur} className="btn-ghost px-3 py-2.5 text-sm">
              ⏩
            </button>
            <button
              onClick={skip}
              className={`btn-ghost flex-1 py-2.5 text-sm ${iVotedSkip ? 'text-gold-300' : ''}`}
            >
              {canForceSkip ? '⏭ Atla' : `⏭ Atla (${skipVotes}/${SKIP_THRESHOLD})`}
            </button>
          </div>
        )}

        {now && !isPlayer && (
          <p className="text-[11px] text-amber-300/80 text-center">
            Ses hoparlöre bağlı telefondan çıkar. “Bu cihazda çal”a yalnız o telefonda basın.
          </p>
        )}

        {now && isPlayer && (
          <p className="text-[11px] text-slate-500 text-center">
            iPhone'da ses gelmezse bir kez <b>▶️ Devam</b>'a dokun (Safari sesi ilk dokunuşla başlatır).
          </p>
        )}

        {notice && <p className="text-xs text-amber-300 text-center" role="status">{notice}</p>}
      </section>

      {/* Sırada */}
      <section className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="font-display font-bold text-sm text-slate-300">Sırada ({upNext.length})</h2>
          {admin && upNext.length > 0 && (
            <button
              onClick={() => {
                if (confirm('Sıradaki tüm şarkıları kaldır?')) upNext.forEach((it) => removeFromQueue(it.id))
              }}
              className="text-xs text-rose-400/80"
            >
              Temizle
            </button>
          )}
        </div>
        {upNext.length === 0 && <p className="text-slate-500 text-sm px-1">Sırada başka şarkı yok.</p>}
        {upNext.map((item, i) => {
          const canRemove = admin || item.addedByUid === uid
          return (
            <div key={item.id} className="card p-2.5 flex items-center gap-3">
              <span className="text-slate-500 text-sm w-5 text-center shrink-0">{i + 1}</span>
              {item.thumbnail && (
                <img src={item.thumbnail} alt="" className="w-16 h-10 rounded object-cover shrink-0" />
              )}
              <div className="min-w-0 flex-1">
                <div className="text-sm truncate">{item.title}</div>
                <div className="text-[11px] text-slate-500 truncate">{item.addedByName}</div>
              </div>
              {canRemove && (
                <button
                  onClick={() => removeFromQueue(item.id)}
                  className="text-slate-500 hover:text-rose-400 text-sm px-1 shrink-0"
                  aria-label="Kaldır"
                >
                  ✕
                </button>
              )}
            </div>
          )
        })}
      </section>

      {/* Çalınanlar (geçmiş) — tekrar eklenebilir */}
      {history.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-display font-bold text-sm text-slate-300 px-1">Çalınanlar ({history.length})</h2>
          {history.slice(0, 30).map((h) => (
            <div key={h.id} className="card p-2.5 flex items-center gap-3">
              {h.thumbnail && <img src={h.thumbnail} alt="" className="w-16 h-10 rounded object-cover shrink-0 opacity-80" />}
              <div className="min-w-0 flex-1">
                <div className="text-sm truncate">{h.title}</div>
                <div className="text-[11px] text-slate-500 truncate">
                  {h.playCount > 0 ? `${h.playCount} kez çalındı` : 'atlandı'} · son: {h.lastByName || 'biri'}
                </div>
              </div>
              <button onClick={() => requeue(h)} className="btn-ghost px-2.5 py-1.5 text-xs shrink-0">
                🔁 Tekrar
              </button>
            </div>
          ))}
        </section>
      )}

      {/* DJ sıralaması */}
      <section className="card p-4">
        <h2 className="font-display font-bold mb-3">🏆 DJ Sıralaması</h2>
        {stats.length > 0 ? (
          <ul className="space-y-2">
            {stats.slice(0, 8).map((r, i) => (
              <li key={r.uid} className="flex items-center gap-3 text-sm">
                <span className="w-5 text-center">{['🥇', '🥈', '🥉'][i] || i + 1}</span>
                <span className="flex-1 truncate">{r.name}</span>
                <span className="text-slate-400">{r.plays} dinlenme</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-slate-500 text-sm">
            Henüz kimse yok. Bir şarkının <b>2/3'ü çalınca</b> ekleyen kişi buraya düşer — en çok
            dinlenen şarkıları koyan kazanır.
          </p>
        )}
      </section>

      {/* En çok çalınanlar */}
      {topSongs.length > 0 && (
        <section className="card p-4">
          <h2 className="font-display font-bold mb-3">🔥 En Çok Çalınanlar</h2>
          <ul className="space-y-2">
            {topSongs.map((h) => (
              <li key={h.id} className="flex items-center gap-3">
                {h.thumbnail && <img src={h.thumbnail} alt="" className="w-12 h-8 rounded object-cover shrink-0" />}
                <span className="flex-1 text-sm truncate">{h.title}</span>
                <span className="text-xs text-gold-300 shrink-0">×{h.playCount}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {lib && <ReadyList sections={sections} queued={queued} busyKey={picking} onPick={pickSong} />}

      <style>{`
        .eq { display: flex; align-items: flex-end; gap: 2px; height: 18px; }
        .eq i { width: 3px; background: #f7d066; border-radius: 2px; animation: eq 0.9s ease-in-out infinite; }
        .eq i:nth-child(1) { animation-delay: 0s; }
        .eq i:nth-child(2) { animation-delay: 0.2s; }
        .eq i:nth-child(3) { animation-delay: 0.4s; }
        .eq i:nth-child(4) { animation-delay: 0.15s; }
        @keyframes eq { 0%, 100% { height: 5px; } 50% { height: 16px; } }
        @media (prefers-reduced-motion: reduce) { .eq i { animation: none; height: 10px; } }
      `}</style>
    </div>
  )
}
