import { Link } from 'react-router-dom'
import { useLiveGames } from '../lib/live.js'

const GAMES = [
  { to: '/tombala', icon: '🎱', title: 'Tombala', sub: 'Yönetici başlatır. Kartını seç, numaralar sitede çekilir' },
  { to: '/tabu', icon: '🃏', title: 'Tabu', sub: 'İki takım. Yasaklı kelimeleri söylemeden anlat' },
  { to: '/vampir', icon: '🧛', title: 'Vampir Köylü', sub: 'Yönetici dağıtır. Gizli rolün kendi telefonunda çıkar' },
  { to: '/quiz', icon: '📼', title: '80’ler 90’lar Quiz', sub: 'Şarkılar, diziler, filmler. Aileler yarışıyor' },
  { to: '/kimyapar', icon: '👀', title: 'Kim Yapar?', sub: '“Bunu kim yapar?” Herkes gizlice birini seçer' },
  { to: '/kehanet', icon: '🔮', title: 'Fal Köşesi', sub: 'Tek başına. Tarot çek ya da kahve falına baktır' },
  { to: '/gorevler', icon: '📸', title: 'Foto Görev', sub: 'Görevi yap, fotoğrafını yükle, en beğenilen kazansın' },
  { to: '/oduller', icon: '🏆', title: 'Gecenin Ödülleri', sub: 'En iyi kıyafet, gecenin esprisi… Oyunu ver' },
]

export default function Oyunlar() {
  const live = useLiveGames()
  // Şu an oynanan en üste çıksın.
  const games = [...GAMES].sort((a, b) => !!live[b.to] - !!live[a.to])
  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-bold">🎮 Oyunlar</h1>
        <p className="text-slate-400 text-sm">Oynamak istediğine dokun.</p>
      </div>
      <div className="space-y-3">
        {games.map((g) => (
          <Link
            key={g.to}
            to={g.to}
            className={`card p-4 flex items-center gap-4 active:scale-[0.99] transition ${live[g.to] ? 'border-gold-400/50' : ''}`}
          >
            <span className="text-3xl">{g.icon}</span>
            <span className="flex-1">
              <span className="block font-display font-bold text-slate-100">{g.title}</span>
              <span className={`block text-xs ${live[g.to] ? 'font-semibold text-gold-300' : 'text-slate-300'}`}>{live[g.to] || g.sub}</span>
            </span>
            <span className="text-slate-500 text-xl">›</span>
          </Link>
        ))}
      </div>
    </div>
  )
}
