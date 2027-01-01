import { sendNotification } from 'web-push'
import { credentials, DOCS, memberProblem } from './_member.js'

// Telefonlara bildirim gönderir. Yazılar burada üretilir; serbest metni yalnızca yönetici yollayabilir.
// VAPID_PRIVATE_KEY yalnızca Vercel ortam değişkenindedir.
const PUBLIC_KEY = 'BEq_knYfARFBViqDBXulkO7T8aMQHIRjw_ZF7I32gxiDeR4aoS0M9o8i_0fVPqpRIJc8nyt2lN0wZEGe8G_VMyQ'
const SITE = 'https://newyeartraitors.vercel.app'
const MIN = 60000

// wait: aynı oyunun bildirimi bu süre içinde bir kez gider.
const GAMES = {
  tombala: { title: '🎱 Tombala kuruldu', body: 'Kartını seç, numaralar çekilmeden yetiş', wait: 5 * MIN },
  tabu: { title: '🃏 Tabu başladı', body: 'Takımını seç, katıl', wait: 60 * MIN },
  vampir: { title: '🧛 Vampir Köylü başladı', body: 'Rolüne bak, kimseye gösterme', wait: 2 * MIN },
  kimyapar: { title: '👀 Kim Yapar? başlıyor', body: 'Katıl, oyunu gizlice ver', wait: 15 * MIN },
  quiz: { title: '📼 80’ler 90’lar quiz başlıyor', body: 'Katıl, aileni yalnız bırakma', wait: 15 * MIN },
}

// Abonelik adresini kullanıcılar yazar; sunucu yalnızca gerçek bildirim servislerine istek atsın.
const HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([\w-]+\.)+push\.apple\.com|([\w-]+\.)+notify\.windows\.com)$/

const nice = (s = '') => s.split(' ').filter(Boolean).map((w) => w.charAt(0).toLocaleUpperCase('tr') + w.slice(1).toLocaleLowerCase('tr')).join(' ')

function readSub(f) {
  try {
    const sub = JSON.parse(f.sub.stringValue)
    const u = new URL(sub.endpoint)
    return u.protocol === 'https:' && !u.port && HOSTS.test(u.hostname) && sub.keys?.p256dh && sub.keys?.auth ? sub : null
  } catch {
    return null
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Yalnızca POST.' })
  const privateKey = process.env.VAPID_PRIVATE_KEY
  if (!privateKey) return res.status(500).json({ error: 'Bildirim anahtarı tanımlı değil.' })
  const who = credentials(req)
  if (!who) return res.status(401).json({ error: 'Giriş yapmalısın.' })
  const { uid, auth } = who
  const { type, game, id, text, to } = req.body

  try {
    const problem = await memberProblem(who)
    if (problem) return res.status(problem.status).json({ error: problem.error })
    const read = async (path) => {
      const r = await fetch(`${DOCS}/${path}`, { headers: auth })
      if (r.status === 404) return {}
      if (!r.ok) throw new Error(`${path} ${r.status}`)
      return (await r.json()).fields || {}
    }
    const store = await read('polls/push')

    let msg
    let key
    let wait = 0
    let wants = (u) => u !== uid
    if (type === 'oyun' && Object.hasOwn(GAMES, game)) {
      const g = GAMES[game]
      msg = { title: g.title, body: g.body, url: `/${game}`, tag: game }
      key = game
      wait = g.wait
      if (Array.isArray(to)) wants = (u) => u !== uid && to.includes(u)
    } else if (type === 'oylama' && /^[\w-]{1,128}$/.test(id || '')) {
      const b = await read(`errands/${id}`)
      const points = Number(b.points?.integerValue || 0)
      if (b.kind?.stringValue !== 'bonus' || b.vote?.stringValue !== 'open' || b.byUid?.stringValue !== uid || !points)
        return res.status(400).json({ error: 'Oylama bulunamadı.' })
      const about = b.broughtByUid?.stringValue
      msg = {
        title: points < 0 ? `🚨 ${nice(b.broughtByName?.stringValue)} ceza yesin mi?` : `⭐ ${nice(b.broughtByName?.stringValue)} ödül alsın mı?`,
        body: `${points > 0 ? '+' : ''}${points}: ${String(b.item?.stringValue || '').slice(0, 100)}`,
        url: '/oylama',
        tag: `oy-${id}`,
      }
      key = 'oylama'
      wait = MIN / 3
      wants = (u) => u !== uid && u !== about
    } else if (type === 'duyuru' && typeof text === 'string' && text.trim()) {
      if ((await read(`users/${uid}`)).role?.stringValue !== 'admin') return res.status(403).json({ error: 'Duyuruyu yalnızca yönetici gönderir.' })
      msg = { title: '📣 Duyuru', body: text.trim().slice(0, 160), url: '/' }
      wants = () => true // gönderen de görsün, gittiğini anlasın
    } else return res.status(400).json({ error: 'Eksik bilgi.' })

    const subs = Object.entries(store.subs?.mapValue?.fields || {})
      .map(([sid, v]) => ({ sid, uid: v.mapValue?.fields?.uid?.stringValue, sub: readSub(v.mapValue?.fields || {}) }))
      .filter((s) => s.sub && wants(s.uid))

    const patch = (fields, paths) => {
      const q = paths.map((p) => `updateMask.fieldPaths=${encodeURIComponent(p)}`).join('&')
      return fetch(`${DOCS}/polls/push?${q}`, { method: 'PATCH', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) })
    }
    if (key) {
      const last = Number(store.last?.mapValue?.fields?.[key]?.integerValue || 0)
      if (Date.now() - last < wait) return res.status(200).json({ sent: 0, skipped: true })
      await patch({ last: { mapValue: { fields: { [key]: { integerValue: String(Date.now()) } } } } }, [`last.${key}`])
    }

    const results = await Promise.allSettled(
      subs.map((s) =>
        sendNotification(s.sub, JSON.stringify(msg), {
          vapidDetails: { subject: SITE, publicKey: PUBLIC_KEY, privateKey },
          TTL: 3600,
          urgency: 'high',
          timeout: 8000,
        }),
      ),
    )
    const gone = []
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') return
      if ([404, 410].includes(r.reason?.statusCode)) gone.push(`subs.${subs[i].sid}`)
      else console.error('bildir', r.reason?.statusCode, r.reason?.message)
    })
    if (gone.length) await patch({}, gone) // izni kapatan telefonları listeden düş
    const ok = subs.filter((_, i) => results[i].status === 'fulfilled')
    return res.status(200).json({ sent: new Set(ok.map((s) => s.uid)).size })
  } catch (e) {
    console.error('bildir', e?.message)
    return res.status(502).json({ error: 'Bildirim gönderilemedi, tekrar dene.' })
  }
}
