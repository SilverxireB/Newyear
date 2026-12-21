// API uçlarının ortak kapısı: yalnızca giriş yapmış ve bir aileye atanmış kişiler geçer.
const PROJECT = 'newyear-e7616'
export const DOCS = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`

export function credentials(req) {
  const token = (req.headers.authorization || '').replace(/^Bearer /, '')
  const uid = req.body?.uid
  if (!token || typeof uid !== 'string' || !/^[\w-]{1,128}$/.test(uid)) return null
  return { uid, auth: { Authorization: `Bearer ${token}` } }
}

// Sorun varsa {status, error}, yoksa null döner.
export async function memberProblem({ uid, auth }) {
  // Token'ı Firestore doğrular. Kendi rol dokümanı yalnızca sahibine açık olduğundan
  // bu okuma uid'in gerçekten token sahibine ait olduğunu kanıtlar (yoksa 404, başkasıysa 403).
  const own = await fetch(`${DOCS}/vampir/current/roles/${uid}`, { headers: auth })
  if (own.status !== 200 && own.status !== 404) return { status: 401, error: 'Oturum doğrulanamadı, tekrar giriş yap.' }
  const prof = await fetch(`${DOCS}/users/${uid}`, { headers: auth })
  const familyId = prof.ok && (await prof.json()).fields?.familyId?.stringValue
  return familyId ? null : { status: 403, error: 'Önce yöneticinin seni bir aileye eklemesi gerekiyor.' }
}
