import { credentials, memberProblem } from './_member.js'

// Şarkı adıyla YouTube araması. YOUTUBE_API_KEY yalnızca Vercel ortam değişkenindedir.
// Ücretsiz kota günde ~100 arama: istemci harf harf değil, "Ara"ya basınca sorar.
const API = 'https://www.googleapis.com/youtube/v3'
const cache = new Map() // aynı sunucu açık kaldıkça tekrar aramalar kota yemez

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }
const unescape = (s) => String(s || '').replace(/&(amp|lt|gt|quot|#39);/g, (_, k) => ENT[k])

function seconds(iso) {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso || '')
  return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : 0
}

async function yt(path, params) {
  const r = await fetch(`${API}/${path}?${new URLSearchParams({ ...params, key: process.env.YOUTUBE_API_KEY })}`)
  const j = await r.json()
  if (!r.ok) throw Object.assign(new Error(j.error?.message || 'YouTube hatası'), { reason: j.error?.errors?.[0]?.reason, status: r.status })
  return j
}

// Çalma listesindeki şarkılar. 50 şarkı 1-2 kota birimi (arama 100 birim), yani neredeyse bedava.
const playsHere = (v) => {
  const r = v.contentDetails?.regionRestriction
  return v.status?.embeddable && !(r?.blocked?.includes('TR') || (r?.allowed && !r.allowed.includes('TR')))
}

async function playlist(id) {
  const items = []
  let pageToken = ''
  for (let page = 0; page < 6; page++) {
    const j = await yt('playlistItems', { part: 'snippet', maxResults: '50', playlistId: id, ...(pageToken && { pageToken }) })
    items.push(...j.items)
    pageToken = j.nextPageToken
    if (!pageToken) break
  }
  const ids = [...new Set(items.map((i) => i.snippet.resourceId?.videoId).filter(Boolean))]
  const songs = []
  for (let i = 0; i < ids.length; i += 50) {
    const j = await yt('videos', { part: 'snippet,contentDetails,status', id: ids.slice(i, i + 50).join(',') })
    for (const v of j.items) {
      if (!playsHere(v)) continue
      songs.push({
        v: v.id,
        t: unescape(v.snippet.title),
        a: unescape(v.snippet.channelTitle).replace(/ - Topic$/, ''),
        d: seconds(v.contentDetails.duration),
      })
    }
  }
  // Başlık alınamazsa liste yine de gelsin.
  const info = await yt('playlists', { part: 'snippet', id }).catch(() => null)
  return { title: unescape(info?.items?.[0]?.snippet?.title) || 'Çalma listesi', songs, skipped: ids.length - songs.length }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Yalnızca POST.' })
  if (!process.env.YOUTUBE_API_KEY)
    return res.status(503).json({ error: 'Arama henüz açılmadı (YouTube anahtarı bekleniyor). Şimdilik link yapıştır.' })
  const who = credentials(req)
  if (!who) return res.status(401).json({ error: 'Giriş yapmalısın.' })
  const list = String(req.body.list || '')
  if (list && !/^[\w-]{10,80}$/.test(list)) return res.status(400).json({ error: 'Bu bir çalma listesi linki değil.' })
  const q = String(req.body.q || '').trim().replace(/\s+/g, ' ').slice(0, 100)
  if (!list && q.length < 2) return res.status(400).json({ error: 'Şarkı ya da sanatçı adı yaz.' })

  try {
    const problem = await memberProblem(who)
    if (problem) return res.status(problem.status).json({ error: problem.error })

    if (list) {
      const out = await playlist(list)
      if (!out.songs.length) return res.status(404).json({ error: 'Bu listede sitede çalabilen şarkı yok.' })
      return res.status(200).json(out)
    }

    const key = q.toLocaleLowerCase('tr')
    if (!cache.has(key)) {
      const found = await yt('search', {
        part: 'snippet', type: 'video', videoEmbeddable: 'true', maxResults: '8', regionCode: 'TR', relevanceLanguage: 'tr', q,
      })
      const ids = found.items.map((i) => i.id.videoId)
      const info = ids.length ? await yt('videos', { part: 'contentDetails', id: ids.join(',') }) : { items: [] }
      const dur = Object.fromEntries(info.items.map((i) => [i.id, seconds(i.contentDetails.duration)]))
      if (cache.size > 300) cache.clear()
      cache.set(key, found.items.map((i) => ({
        videoId: i.id.videoId,
        title: unescape(i.snippet.title),
        author: unescape(i.snippet.channelTitle),
        thumbnail: i.snippet.thumbnails?.medium?.url || `https://img.youtube.com/vi/${i.id.videoId}/mqdefault.jpg`,
        duration: dur[i.id.videoId] || 0,
      })))
    }
    return res.status(200).json({ results: cache.get(key) })
  } catch (e) {
    console.error('youtube', e?.status, e?.reason, e?.message)
    if (e?.status === 429 || /quota|limit/i.test(e?.reason || ''))
      return res.status(429).json({ error: 'Bugünkü arama hakkı doldu. Link yapıştırarak ekleyebilirsin.' })
    if (list && (e?.status === 404 || e?.status === 403))
      return res.status(404).json({ error: 'YouTube bu listeyi vermedi. Liste gizli olabilir; “Herkese açık” ya da “Liste dışı” yapıp tekrar dene.' })
    return res.status(502).json({ error: 'YouTube araması çalışmadı. Tekrar dene ya da link yapıştır.' })
  }
}
