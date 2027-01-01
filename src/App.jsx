import { useEffect } from 'react'
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { useAuth } from './context/AuthContext.jsx'
import { MusicProvider } from './context/MusicContext.jsx'
import { refreshPush } from './lib/push.js'
import Layout from './components/Layout.jsx'
import Splash from './components/Splash.jsx'
import SetupNeeded from './pages/SetupNeeded.jsx'
import Login from './pages/Login.jsx'
import Home from './pages/Home.jsx'
import Houses from './pages/Houses.jsx'
import Music from './pages/Music.jsx'
import Votes from './pages/Votes.jsx'
import Awards from './pages/Awards.jsx'
import PhotoMissions from './pages/PhotoMissions.jsx'
import Expenses from './pages/Expenses.jsx'
import Liste from './pages/Liste.jsx'
import Album from './pages/Album.jsx'
import Oyunlar from './pages/Oyunlar.jsx'
import Tombala from './pages/Tombala.jsx'
import Tabu from './pages/Tabu.jsx'
import Vampir from './pages/Vampir.jsx'
import Kehanet from './pages/Kehanet.jsx'
import PopQuiz from './pages/PopQuiz.jsx'
import KimYapar from './pages/KimYapar.jsx'
import Admin from './pages/Admin.jsx'

export default function App() {
  const { isConfigured, loading, user, profile, admin, error } = useAuth()

  if (!isConfigured) return <SetupNeeded />
  // Splash sadece site/oturum yüklenene kadar görünür; zorunlu bekleme yok.
  if (error) return <LoadError />
  if (loading) return <Splash />
  if (!user) return <Login />
  if (!profile) return <Splash />

  return (
    <MusicProvider>
      <PushBridge />
      <Layout>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/ev" element={<Houses />} />
          <Route path="/muzik" element={<Music />} />
          <Route path="/oylama" element={<Votes />} />
          <Route path="/getir" element={<Votes />} />
          <Route path="/oduller" element={<Awards />} />
          <Route path="/kehanet" element={<Kehanet />} />
          <Route path="/gorevler" element={<PhotoMissions />} />
          <Route path="/masraf" element={<Expenses />} />
          <Route path="/liste" element={<Liste />} />
          <Route path="/album" element={<Album />} />
          <Route path="/oyunlar" element={<Oyunlar />} />
          <Route path="/tombala" element={<Tombala />} />
          <Route path="/tabu" element={<Tabu />} />
          <Route path="/quiz" element={<PopQuiz />} />
          <Route path="/kimyapar" element={<KimYapar />} />
          <Route path="/vampir" element={<Vampir />} />
          <Route path="/yonetim" element={admin ? <Admin /> : <Navigate to="/" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </MusicProvider>
  )
}

// Bildirime dokununca açık sekmeyi yenilemeden ilgili sayfaya götür (müzik kesilmesin).
function PushBridge() {
  const navigate = useNavigate()
  useEffect(() => {
    refreshPush().catch(() => {})
    const go = (e) => e.data?.go && navigate(e.data.go)
    navigator.serviceWorker?.addEventListener('message', go)
    return () => navigator.serviceWorker?.removeEventListener('message', go)
  }, [navigate])
  return null
}

// Bağlantı/izin sorunu: açılış ekranında sonsuza dek beklemek yerine tekrar dene.
function LoadError() {
  return (
    <div className="min-h-[100dvh] grid place-items-center px-6 text-center">
      <div>
        <div className="text-5xl mb-3">📡</div>
        <h1 className="font-display text-xl font-bold">Bağlanamadık</h1>
        <p className="mt-2 text-sm text-slate-300">İnternetini kontrol edip tekrar dene.</p>
        <button onClick={() => window.location.reload()} className="btn-gold mt-5 px-6 py-3">
          Tekrar dene
        </button>
      </div>
    </div>
  )
}
