// "GİZEM BAHARÖZÜ" → "Gizem Baharözü"
export const niceName = (s = '') =>
  (s || '')
    .split(' ')
    .filter(Boolean)
    .map((w) => w.charAt(0).toLocaleUpperCase('tr') + w.slice(1).toLocaleLowerCase('tr'))
    .join(' ')

// Kısa ad: "Gizem B.", "Mehmet Emin Ç." (grupta iki Gizem var, yalnız ilk ad yazma).
export const shortName = (s) => {
  const w = niceName(s).split(' ')
  return w.length > 1 ? `${w.slice(0, -1).join(' ')} ${w[w.length - 1].charAt(0)}.` : w[0]
}
