import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { ensureFamiliesSeeded, renameFamily, subscribeFamilies } from '../lib/families.js'
import { deleteUser, setUserFamily, setUserName, setUserRole, subscribeUsers } from '../lib/users.js'
import Announce from '../components/Announce.jsx'
import MusicLibraryAdmin from '../components/MusicLibraryAdmin.jsx'
import { RESETS, resetAllMoney } from '../lib/reset.js'
import { subscribeSettings, setTabuAdminOnly, setSetting, DEFAULT_SETTINGS } from '../lib/settings.js'

export default function Admin() {
  const { user } = useAuth()
  const [families, setFamilies] = useState([])
  const [users, setUsers] = useState([])
  const [settings, setSettings] = useState(DEFAULT_SETTINGS)

  useEffect(() => {
    ensureFamiliesSeeded().catch(() => {})
    const u1 = subscribeFamilies(setFamilies)
    const u2 = subscribeUsers(setUsers)
    const u3 = subscribeSettings(setSettings)
    return () => {
      u1()
      u2()
      u3()
    }
  }, [])

  const adminCount = users.filter((u) => u.role === 'admin').length

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold">Yönetim</h1>
        <p className="text-slate-400 text-sm">
          Aile adlarını, kişilerin ailesini ve rolleri düzenle.
        </p>
      </div>

      <Announce />

      <section className="card p-4">
        <h2 className="font-display font-bold mb-3">Oyun Ayarları</h2>
        <div className="flex items-center justify-between bg-night-900/50 border border-white/10 p-3 rounded-xl">
          <div>
            <div className="text-sm font-medium">Tabu Başlatma Yetkisi</div>
            <div className="text-xs text-slate-500">Süre, zorluk ve sıfırlamayı kim değiştirsin? Turu her zaman sırası gelen takım başlatır.</div>
          </div>
          <button
            onClick={() => setTabuAdminOnly(!settings.tabuAdminOnly)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              settings.tabuAdminOnly
                ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
            }`}
          >
            {settings.tabuAdminOnly ? 'Sadece Yönetici' : 'Herkes'}
          </button>
        </div>
      </section>

      <section className="card p-4">
        <h2 className="font-display font-bold mb-1">Görünüm & Tema</h2>
        <p className="text-xs text-slate-500 mb-3">
          Seçim herkeste anında geçerli olur.
        </p>

        <div className="grid grid-cols-2 gap-2 mb-4">
          <ThemeBtn
            active={settings.theme !== 'noel'}
            onClick={() => setSetting('theme', 'default')}
            title="🌌 Gece"
            desc="Varsayılan (altın)"
          />
          <ThemeBtn
            active={settings.theme === 'noel'}
            onClick={() => setSetting('theme', 'noel')}
            title="🎄 Yılbaşı"
            desc="Yeşil-kırmızı-çam"
          />
        </div>

        <div className="space-y-2">
          <FxRow
            label="❄️ Kar yağışı"
            desc="Arka planda hafif, akıcı kar"
            on={settings.fxSnow}
            onToggle={() => setSetting('fxSnow', !settings.fxSnow)}
          />
          <FxRow
            label="🎆 Havai fişek"
            desc="Renkli patlamalar (opsiyonel)"
            on={settings.fxFireworks}
            onToggle={() => setSetting('fxFireworks', !settings.fxFireworks)}
          />
        </div>
      </section>

      <section className="card p-4">
        <h2 className="font-display font-bold mb-3">Aileler</h2>
        <div className="space-y-2.5">
          {families.map((f) => (
            <FamilyRow key={f.id} family={f} />
          ))}
        </div>
      </section>

      <section className="card p-4">
        <h2 className="font-display font-bold mb-3">Kişiler ({users.length})</h2>
        <div className="space-y-3">
          {users.map((u) => (
            <UserRow
              key={u.id}
              user={u}
              families={families}
              currentUid={user.uid}
              adminCount={adminCount}
            />
          ))}
          {users.length === 0 && (
            <p className="text-slate-500 text-sm">Henüz giriş yapan yok.</p>
          )}
        </div>
      </section>

      <MusicLibraryAdmin />

      <Link to="/ev" className="card p-4 flex items-center justify-between">
        <span className="text-sm font-semibold">🏠 Ev Seçimi (gelecek yıl için)</span>
        <span className="text-slate-400">›</span>
      </Link>

      <section className="card p-4">
        <h2 className="font-display font-bold mb-1">Puanları sıfırla</h2>
        <p className="text-xs text-slate-500 mb-3">
          Masraf, liste ve albüme dokunmaz. Silinen puanlar geri gelmez.
        </p>
        <div className="space-y-2">
          {RESETS.map((x) => (
            <ResetRow key={x.id} item={x} />
          ))}
        </div>
      </section>

      <MoneyReset />
    </div>
  )
}

// Tek dokunuşla silinmesin: kutuya SIFIRLA yazılmadan düğme açılmaz, sonra bir kez daha sorar.
function MoneyReset() {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const ok = text.trim().toLocaleUpperCase('tr').replace(/İ/g, 'I') === 'SIFIRLA'

  const close = () => {
    setOpen(false)
    setText('')
  }
  const run = async () => {
    if (!ok || !confirm('SON ONAY: Tüm masraflar ve tombala kâr/zararı silinecek. Geri alınamaz. Silinsin mi?')) return
    setBusy(true)
    try {
      await resetAllMoney()
      close()
      alert('Masraflar sıfırlandı.')
    } catch {
      alert('Sıfırlanamadı, tekrar dene.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card p-4 border-rose-500/30">
      <h2 className="font-display font-bold mb-1">🧹 Yeni yıla hazırla</h2>
      <p className="text-xs text-slate-400 mb-3">
        TÜM masrafları ve tombala kâr/zararını siler. Hesaplaşma bittikten sonra, yeni yıl için kullan.
      </p>
      {!open ? (
        <button onClick={() => setOpen(true)} className="btn-ghost w-full py-2.5 text-sm">
          Masrafları sıfırla…
        </button>
      ) : (
        <div className="space-y-2">
          <label className="block text-sm" htmlFor="reset-text">
            Silmek için kutuya <b>SIFIRLA</b> yaz:
          </label>
          <input
            id="reset-text"
            className="input"
            autoComplete="off"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="flex gap-2">
            <button onClick={close} disabled={busy} className="btn-ghost flex-1 py-2.5 text-sm">
              Vazgeç
            </button>
            <button
              onClick={run}
              disabled={!ok || busy}
              className="btn flex-1 py-2.5 text-sm bg-rose-600 text-white disabled:opacity-30"
            >
              {busy ? 'Siliniyor…' : 'Hepsini sil'}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

function ResetRow({ item }) {
  const [status, setStatus] = useState('') // '' | 'busy' | 'done'

  const reset = async () => {
    if (!confirm(`${item.label} sıfırlansın mı? Geri alınamaz.`)) return
    setStatus('busy')
    try {
      await item.run()
      setStatus('done')
      setTimeout(() => setStatus(''), 2500)
    } catch {
      setStatus('')
      alert('Sıfırlanamadı, tekrar dene.')
    }
  }

  return (
    <div className="flex items-center justify-between gap-3 bg-night-900/50 border border-white/10 p-3 rounded-xl">
      <div className="min-w-0">
        <div className="text-sm font-medium">{item.label}</div>
        <div className="text-xs text-slate-500">{item.desc}</div>
      </div>
      <button
        onClick={reset}
        disabled={status !== ''}
        className="shrink-0 px-3 py-2 rounded-lg text-xs font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30"
      >
        {status === 'busy' ? '…' : status === 'done' ? '✓ Sıfırlandı' : 'Sıfırla'}
      </button>
    </div>
  )
}

function ThemeBtn({ active, onClick, title, desc }) {
  return (
    <button
      onClick={onClick}
      className={`p-3 rounded-xl border text-left transition ${
        active
          ? 'bg-gold-500/15 border-gold-400/50'
          : 'bg-night-900/50 border-white/10'
      }`}
    >
      <div className="text-sm font-bold">{title}</div>
      <div className="text-[11px] text-slate-400">{desc}</div>
      {active && <div className="text-[10px] text-gold-300 mt-1">● seçili</div>}
    </button>
  )
}

function FxRow({ label, desc, on, onToggle }) {
  return (
    <div className="flex items-center justify-between bg-night-900/50 border border-white/10 p-3 rounded-xl">
      <div className="min-w-0 pr-3">
        <div className="text-sm font-medium truncate">{label}</div>
        <div className="text-xs text-slate-500">{desc}</div>
      </div>
      <button
        onClick={onToggle}
        className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
          on
            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
            : 'bg-white/5 text-slate-400 border border-white/10'
        }`}
      >
        {on ? 'Açık' : 'Kapalı'}
      </button>
    </div>
  )
}

function FamilyRow({ family }) {
  const [name, setName] = useState(family.name)
  const [saved, setSaved] = useState(false)

  const save = async () => {
    if (name.trim() && name !== family.name) {
      await renameFamily(family.id, name.trim())
      setSaved(true)
      setTimeout(() => setSaved(false), 1500)
    }
  }

  return (
    <div className="flex items-center gap-2">
      <span className="w-4 h-4 rounded-full shrink-0" style={{ background: family.color }} />
      <input
        className="input py-2"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={save}
      />
      {saved && <span className="text-xs text-emerald-400">✓</span>}
    </div>
  )
}

function UserRow({ user, families, currentUid, adminCount }) {
  const isSelf = user.id === currentUid
  const isAdmin = user.role === 'admin'
  // Son yöneticiyi (ya da kendini tek yöneticiysen) düşürmeyi engelle.
  const lockDemote = isAdmin && (isSelf || adminCount <= 1)

  const toggleRole = () => {
    if (isAdmin && lockDemote) return
    setUserRole(user.id, isAdmin ? 'member' : 'admin')
  }

  const rename = () => {
    const name = prompt('Adı ve soyadı:', user.name)?.trim()
    if (name && name !== user.name) setUserName(user.id, name).catch(() => alert('Değiştirilemedi, tekrar dene.'))
  }

  return (
    <div className="rounded-xl bg-night-900/50 border border-white/10 p-3 space-y-2">
      <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium flex items-center gap-1.5">
            <span className="truncate">{user.name}</span>
            <button onClick={rename} className="shrink-0 px-2 py-1 text-sm" aria-label={`${user.name} adını düzelt`}>✏️</button>
            {isAdmin && (
              <span className="shrink-0 text-[10px] bg-gold-500/20 text-gold-300 px-1.5 py-0.5 rounded-full">
                yönetici
              </span>
            )}
          </div>
          <div className="text-xs text-slate-500 truncate">{user.email}</div>
        </div>
        <button
          onClick={toggleRole}
          disabled={lockDemote}
          className={`text-xs px-2.5 py-1.5 rounded-lg border transition ${
            isAdmin
              ? 'border-white/10 text-slate-300 disabled:opacity-40'
              : 'border-gold-400/40 text-gold-200 bg-gold-500/10'
          }`}
        >
          {isAdmin ? 'Yönetici kaldır' : 'Yönetici yap'}
        </button>
      </div>
      <select
        className="input py-2"
        value={user.familyId || ''}
        onChange={(e) => setUserFamily(user.id, e.target.value || null)}
      >
        <option value="">— aile seç —</option>
        {families.map((f) => (
          <option key={f.id} value={f.id}>
            {f.name}
          </option>
        ))}
      </select>
      {!isSelf && (
        <div className="flex justify-end">
          <button
            onClick={() => {
              if (confirm(`${user.name} kişisi silinsin mi? Listeden kaldırılır.`)) deleteUser(user.id)
            }}
            className="text-xs text-rose-400/80 hover:text-rose-400"
          >
            🗑️ Kişiyi sil
          </button>
        </div>
      )}
    </div>
  )
}
