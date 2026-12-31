import { collection, deleteDoc, doc, getDocs, writeBatch } from 'firebase/firestore'
import { db } from '../firebase'
import { clearAllExpenses } from './expenses.js'
import { clearLedger } from './tombala.js'

// Bir koleksiyonun tüm kayıtlarını sil (toplu yazma sınırı 500, parça parça).
async function clearCollection(name) {
  const { docs } = await getDocs(collection(db, name))
  for (let i = 0; i < docs.length; i += 400) {
    const batch = writeBatch(db)
    docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref))
    await batch.commit()
  }
}

// Yönetim sayfasındaki puan sıfırlamaları. Hiçbiri masraf, liste ya da albüme dokunmaz.
export const RESETS = [
  {
    id: 'music',
    label: '🎵 Müzik puanları',
    desc: 'DJ sıralaması ve çalınan şarkılar. Sıradaki şarkılar kalır.',
    run: async () => {
      await deleteDoc(doc(db, 'music', 'stats'))
      await clearCollection('history')
    },
  },
  {
    id: 'errands',
    label: '🙋 Mutfaktan Getir puanları',
    desc: 'İyilik puanları ve tüm istekler (açık olanlar dahil).',
    run: () => clearCollection('errands'),
  },
  {
    id: 'awards',
    label: '🏆 Gecenin Ödülleri',
    desc: 'Verilen tüm oylar.',
    run: () => clearCollection('awards'),
  },
  {
    id: 'kimyapar',
    label: '👀 Kim Yapar?',
    desc: 'Oyun, oyuncular, oylar ve çıkmış sorular.',
    run: () => deleteDoc(doc(db, 'polls', 'kimyapar')),
  },
  {
    id: 'popquiz',
    label: '📼 80’ler 90’lar Quiz',
    desc: 'Yarışma, katılanlar, puanlar ve çıkmış sorular.',
    run: () => deleteDoc(doc(db, 'polls', 'popquiz')),
  },
]

// Yeni yıla hazırlık: tüm masraflar + tombala kâr/zararı. Ayrı ve yazarak onaylı tutulur.
export async function resetAllMoney() {
  await clearAllExpenses()
  await clearLedger()
}
