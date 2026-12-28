import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore'
import { db } from '../firebase'

// Tüm masrafları sil (yalnızca yönetici — yeni yıla sıfırdan başlamak için).
export async function clearAllExpenses() {
  const snap = await getDocs(collection(db, 'expenses'))
  if (snap.empty) return 0
  const batch = writeBatch(db)
  snap.docs.forEach((d) => batch.delete(d.ref))
  await batch.commit()
  return snap.size
}

export async function addExpense({ title, amount, familyId, paidByUid, paidByName, category }) {
  await addDoc(collection(db, 'expenses'), {
    title: title.trim(),
    amount: Number(amount),
    familyId, // masrafı yapan aile
    paidByUid,
    paidByName,
    category: category || 'genel',
    createdAt: serverTimestamp(),
  })
}

export async function deleteExpense(id) {
  await deleteDoc(doc(db, 'expenses', id))
}

export function subscribeExpenses(cb) {
  const q = query(collection(db, 'expenses'), orderBy('createdAt', 'desc'))
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
  })
}

// "1.250", "1.250,50", "12,5", "1250 TL" → sayı. Anlaşılmazsa null.
// Türkçe yazım: nokta binlik, virgül kuruş ayracıdır.
export function parseAmount(input) {
  let s = String(input ?? '').replace(/₺|TL/gi, '').replace(/\s/g, '')
  if (!/^\d[\d.,]*$/.test(s)) return null
  if (/^\d{1,3}(\.\d{3})+$/.test(s) || /^\d{1,3}(,\d{3})+$/.test(s)) {
    s = s.replace(/[.,]/g, '') // yalnızca binlik ayraç
  } else {
    // Son görülen ayraç kuruş ayracıdır, öncekiler binlik.
    const cut = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'))
    if (cut >= 0) s = `${s.slice(0, cut).replace(/[.,]/g, '')}.${s.slice(cut + 1)}`
  }
  const n = round2(Number(s))
  return Number.isFinite(n) && n > 0 ? n : null
}

/**
 * Masrafları 4 aile arasında EŞİT bölerek hesap çıkarır; varsa tombala netini de katar.
 * families: [{id, name, color}]
 * expenses: [{amount, familyId}]
 * tombalaNet: { familyId -> net } (kazanç +, kayıp -). Havuz sıfır toplamlı olduğu için denge korunur.
 * Döner: { total, share, perFamily: {id -> {paid, expenseBalance, tombalaNet, balance}}, transfers }
 */
export function computeSettlement(families, expenses, tombalaNet = {}) {
  const n = families.length || 1
  // Ailesi belli olmayan masraf kimsenin hanesine yazılamaz; katılırsa hesap tutmaz.
  const known = new Set(families.map((f) => f.id))
  const sum = (list) => list.reduce((s, e) => s + (Number(e.amount) || 0), 0)
  const total = sum(expenses.filter((e) => known.has(e.familyId)))
  const unassigned = families.length ? sum(expenses.filter((e) => !known.has(e.familyId))) : 0
  const share = total / n

  const paid = {}
  families.forEach((f) => (paid[f.id] = 0))
  expenses.forEach((e) => {
    if (e.familyId && paid[e.familyId] !== undefined) {
      paid[e.familyId] += Number(e.amount) || 0
    }
  })

  const perFamily = {}
  const creditors = [] // fazla ödeyen (alacaklı)
  const debtors = [] // az ödeyen (borçlu)
  families.forEach((f) => {
    const expenseBalance = round2((paid[f.id] || 0) - share)
    const tNet = round2(Number(tombalaNet[f.id]) || 0)
    const balance = round2(expenseBalance + tNet)
    perFamily[f.id] = { paid: round2(paid[f.id] || 0), expenseBalance, tombalaNet: tNet, balance }
    if (balance > 0.01) creditors.push({ id: f.id, amount: balance })
    else if (balance < -0.01) debtors.push({ id: f.id, amount: -balance })
  })

  // Basit greedy denkleştirme: en az sayıda transferle borçları kapat.
  creditors.sort((a, b) => b.amount - a.amount)
  debtors.sort((a, b) => b.amount - a.amount)
  const transfers = []
  let ci = 0
  let di = 0
  while (ci < creditors.length && di < debtors.length) {
    const c = creditors[ci]
    const d = debtors[di]
    const amount = round2(Math.min(c.amount, d.amount))
    if (amount > 0.01) {
      transfers.push({ from: d.id, to: c.id, amount })
    }
    c.amount = round2(c.amount - amount)
    d.amount = round2(d.amount - amount)
    if (c.amount <= 0.01) ci++
    if (d.amount <= 0.01) di++
  }

  return { total: round2(total), unassigned: round2(unassigned), share: round2(share), perFamily, transfers }
}

function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

export function formatTL(n) {
  return new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency: 'TRY',
    maximumFractionDigits: 2,
  }).format(Number(n) || 0)
}
