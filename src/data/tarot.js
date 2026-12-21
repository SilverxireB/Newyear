// 78 kartlık tarot destesi. api/kehanet.js de bu dosyayı kullanır (kart kimlikleri sunucuda doğrulanır).
const MAJOR = [
  ['0', 'Deli', '🎒'], ['I', 'Büyücü', '🪄'], ['II', 'Azize', '🌙'], ['III', 'İmparatoriçe', '🌾'],
  ['IV', 'İmparator', '👑'], ['V', 'Aziz', '🗝️'], ['VI', 'Aşıklar', '💞'], ['VII', 'Savaş Arabası', '🏇'],
  ['VIII', 'Güç', '🦁'], ['IX', 'Ermiş', '🏮'], ['X', 'Kader Çarkı', '🎡'], ['XI', 'Adalet', '⚖️'],
  ['XII', 'Asılan Adam', '🙃'], ['XIII', 'Ölüm', '🥀'], ['XIV', 'Denge', '🏺'], ['XV', 'Şeytan', '⛓️'],
  ['XVI', 'Kule', '🗼'], ['XVII', 'Yıldız', '🌟'], ['XVIII', 'Ay', '🌕'], ['XIX', 'Güneş', '☀️'],
  ['XX', 'Mahkeme', '🎺'], ['XXI', 'Dünya', '🌍'],
]
const SUITS = [['asa', 'Asa', '🔥'], ['kupa', 'Kupa', '🏆'], ['kilic', 'Kılıç', '⚔️'], ['tilsim', 'Tılsım', '🪙']]
const RANKS = ['Ası', 'İkilisi', 'Üçlüsü', 'Dörtlüsü', 'Beşlisi', 'Altılısı', 'Yedilisi', 'Sekizlisi', 'Dokuzlusu', 'Onlusu', 'Prensi', 'Şövalyesi', 'Kraliçesi', 'Kralı']
const SHORT = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'P', 'Ş', 'KÇ', 'K']

export const TAROT = [
  ...MAJOR.map(([no, name, icon], i) => ({ id: `m${i}`, no, name, icon })),
  ...SUITS.flatMap(([key, suit, icon]) =>
    RANKS.map((r, i) => ({ id: `${key}${i + 1}`, no: SHORT[i], name: `${suit} ${r}`, icon })),
  ),
]
export const TAROT_BY_ID = Object.fromEntries(TAROT.map((c) => [c.id, c]))
export const POSITIONS = ['Geride bıraktığın', 'Şu an', 'Yeni yıl']
export const TOPICS = ['Genel', 'İş & kariyer', 'Aşk & ilişki', 'Para']

export function dealSpread(count) {
  const d = [...TAROT]
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[d[i], d[j]] = [d[j], d[i]]
  }
  return d.slice(0, count).map((c) => ({ id: c.id, reversed: Math.random() < 0.3 }))
}
