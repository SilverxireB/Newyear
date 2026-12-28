import { deleteField, doc, onSnapshot, setDoc } from 'firebase/firestore'
import { auth, db } from '../firebase'
import { DEFAULT_LISTS, SONG_PICKS } from '../data/songPicks.js'
import { searchYouTube } from './music.js'

// Tek doküman: { lists: {playlistId: {title, songs}}, picks: {"Sanatçı - Şarkı": song} }
// (music/* kuralı zaten açık, yeni kural GEREKMEZ.) song = {v: videoId, t: başlık, a: sanatçı, d: saniye}
const LIB = () => doc(db, 'music', 'library')

export const subscribeLibrary = (cb) =>
  onSnapshot(LIB(), (s) => cb({ lists: {}, picks: {}, ...(s.exists() ? s.data() : {}) }), () => {})

export const thumbOf = (v) => `https://img.youtube.com/vi/${v}/mqdefault.jpg`

// Ekranda gösterilecek bölümler. v yoksa şarkı henüz aranmamıştır (ilk dokunuşta aranır).
export function librarySections(lib) {
  const imported = Object.entries(lib.lists)
    .sort((a, b) => (a[1].at || 0) - (b[1].at || 0))
    .map(([id, l]) => ({ id, title: `🎶 ${l.title}`, songs: l.songs }))
  const picks = SONG_PICKS.map((c) => ({
    id: c.id,
    title: c.title,
    songs: c.songs
      .filter((name) => !lib.picks[name]?.none)
      .map((name) => {
        const [a, ...rest] = name.split(' - ')
        const t = rest.join(' - ')
        return { key: name, t: t || a, a: t ? a : '', v: lib.picks[name]?.v || '', d: lib.picks[name]?.d || 0 }
      }),
  }))
  return [...imported, ...picks]
}

// Kaldırılan liste (dropped) bir daha kendiliğinden gelmesin.
export const pendingLists = (lib) => DEFAULT_LISTS.filter((id) => !lib.lists[id] && !lib.dropped?.[id])

export const pendingPicks = (lib) => SONG_PICKS.flatMap((c) => c.songs).filter((n) => !lib.picks[n])

// Türkçe harfsiz yazınca da bulsun: "sikidim" → "Şıkıdım"
export const plain = (s = '') =>
  s
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

export function findSongs(sections, text) {
  const words = plain(text).split(' ').filter(Boolean)
  if (plain(text).length < 2) return []
  const seen = new Set()
  return sections
    .flatMap((s) => s.songs)
    .filter((s) => {
      const hay = plain(`${s.a} ${s.t}`)
      const id = s.v || s.key
      if (seen.has(id) || !words.every((w) => hay.includes(w))) return false
      seen.add(id)
      return true
    })
    .slice(0, 12)
}

// Şarkıyı YouTube'da BİR KEZ ara (1 arama hakkı) ve herkes için kaydet.
export async function resolvePick(name) {
  const results = await searchYouTube(name)
  // Saatlik mix ya da kısa klip değil, gerçek şarkı uzunluğunda ilk sonuç.
  const hit = results.find((r) => r.duration >= 90 && r.duration <= 540)
  const song = hit ? { v: hit.videoId, t: hit.title, a: hit.author, d: hit.duration } : { none: true }
  await setDoc(LIB(), { picks: { [name]: song } }, { merge: true })
  if (!hit) throw Object.assign(new Error('Bu şarkı YouTube’da bulunamadı.'), { none: true })
  return song
}

// "...playlist?list=XXXX&..." → XXXX
export function parsePlaylist(input) {
  const s = String(input || '').trim()
  const id = s.match(/[?&]list=([\w-]+)/)?.[1] || (/^[\w-]{12,}$/.test(s) ? s : null)
  return id
}

export async function importPlaylist(input) {
  const list = parsePlaylist(input)
  if (!list) throw new Error('Bu bir çalma listesi linki değil.')
  const res = await fetch('/api/youtube', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await auth.currentUser.getIdToken()}` },
    body: JSON.stringify({ uid: auth.currentUser.uid, list }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.songs) throw new Error(data.error || 'Liste alınamadı, tekrar dene.')
  await setDoc(LIB(), { lists: { [list]: { title: data.title, songs: data.songs, at: Date.now() } } }, { merge: true })
  return data
}

export const removePlaylist = (id) => setDoc(LIB(), { lists: { [id]: deleteField() }, dropped: { [id]: true } }, { merge: true })
