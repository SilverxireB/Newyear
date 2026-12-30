// Türkçe harfsiz yazınca da bulsun: "sikidim" → "Şıkıdım"
export const plain = (s = '') =>
  s
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

// Listede ara: önce kelime başından eşleşenler ("su" → "Su 12 adet", "Maden Suyu"),
// hiç yoksa kelime içinde geçenler.
export function searchItems(items, text) {
  const words = plain(text).split(' ').filter(Boolean)
  if (!words.length) return items
  const hits = (test) => items.filter((i) => words.every((w) => test(` ${plain(i.title)}`, w)))
  const starts = hits((hay, w) => hay.includes(` ${w}`))
  return starts.length ? starts : hits((hay, w) => hay.includes(w))
}
