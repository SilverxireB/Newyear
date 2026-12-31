import { useEffect, useState } from 'react'
import { subscribeGame as subscribeTombala } from './tombala.js'
import { subscribeTabuGame } from './tabu.js'
import { subscribeGame as subscribeVampir } from './vampir.js'
import { subscribeKimYapar } from './kimYapar.js'

const HOUR = 3600000
const none = () => {}

// Şu an dönen oyunlar: { '/tombala': 'yazı', … }. Unutulmuş eski oyunlar süreyle elenir.
export function useLiveGames() {
  const [g, setG] = useState({})

  useEffect(() => {
    const put = (key) => (v) => setG((old) => ({ ...old, [key]: v }))
    const subs = [subscribeTombala(put('tombala')), subscribeTabuGame(put('tabu')), subscribeVampir(put('vampir')), subscribeKimYapar(put('kim'), none)]
    return () => subs.forEach((u) => u())
  }, [])

  const now = Date.now()
  const { tombala, tabu, vampir, kim } = g
  const live = {}
  if (tombala?.status === 'playing' && now - (tombala.gameId || 0) < 8 * HOUR)
    live['/tombala'] = tombala.mode === 'cards' && !tombala.drawn?.length ? 'Tombala kuruldu, kartını seç' : 'Tombala oynanıyor'
  if (tabu?.status === 'playing' && now - (tabu.expiresAt || 0) < HOUR) live['/tabu'] = 'Tabu oynanıyor'
  if (vampir?.status === 'dealt' && now - (vampir.dealtAt?.toMillis?.() ?? now) < 4 * HOUR)
    live['/vampir'] = 'Vampir Köylü başladı, rolüne bak'
  const n = Object.keys(kim?.players || {}).length
  if (kim?.status === 'play') live['/kimyapar'] = 'Kim Yapar? oynanıyor'
  else if (kim?.status === 'lobby' && n) live['/kimyapar'] = `Kim Yapar? için ${n} kişi bekliyor, katıl`
  return live
}
