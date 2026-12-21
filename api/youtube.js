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

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Yalnızca POST.' })
  if (!process.env.YOUTUBE_API_KEY)
    return res.status(503).json({ error: 'Arama henüz açılmadı (YouTube anahtarı bekleniyor). Şimdilik link yapıştır.' })
  const who = credentials(req)
  if (!who) return res.status(401).json({ error: 'Giriş yapmalısın.' })
  const q = String(req.body.q || '').trim().replace(/\s+/g, ' ').slice(0, 100)
  if (q.length < 2) return res.status(400).json({ error: 'Şarkı ya da sanatçı adı yaz.' })

  try {
    const problem = await memberProblem(who)
    if (problem) return res.status(problem.status).json({ error: problem.error })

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
    return res.status(502).json({ error: 'YouTube araması çalışmadı. Tekrar dene ya da link yapıştır.' })
  }
}
