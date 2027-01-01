import Anthropic from '@anthropic-ai/sdk'
import { credentials, memberProblem } from './_member.js'
import { KIM_YAPAR } from '../src/data/kimYapar.js'

// "Kim Yapar?" turunun sonunda oylara bakıp herkese muzip bir karne yazar.
// İsim gelmez (K1, K2…); sorular kendi listemizden olmak zorunda, yani serbest metin modele ulaşmaz.
const TONE = {
  yetiskin: 'Grup 35-40 yaşlarında, birbirini yıllardır tanıyan çiftlerden oluşuyor. Yetişkin, zeki ve iğneleyici takıl.',
  aile: 'Oyunda çocuklar da var. Sevimli ve çocukların anlayacağı gibi takıl; alkol, para ve ilişki şakası yapma.',
}

const SYSTEM = `Yılbaşı gecesi bir arkadaş grubunun "Kim Yapar?" oyununun sunucususun. Her soruda herkes gizlice gruptan birini seçti. Sana kimin hangi soruda kaç oy aldığını veriyoruz; sen de herkese muzip bir karne yazıyorsun. Metinler ekranda yüksek sesle okunacak ve herkes birlikte gülecek.

Her kişi için:
- unvan: aldığı oylardan çıkan, 2-5 kelimelik komik bir unvan. Unvanlar birbirine benzemesin.
- yorum: en fazla 2 kısa cümle (en çok 30 kelime), "sen" diye hitap ederek. Farklı sorularda aldığı oyları birbirine bağlayıp beklenmedik bir sonuç çıkar; soruları sırayla sayma. Oy sayısını yalnız komikse söyle.
Hiç oy almayan ya da az oy alanla bunun üzerinden dalga geç (gözden kaçmayı başaran, fazla masum görünen). Kendine oy vermeyi ve hep çoğunlukla aynı oyu vermeyi de malzeme yapabilirsin.
genel: bütün grubu anlatan tek cümle.

Oylar gizli: kimin kime oy verdiğini tahmin etme, ima etme. Takıl ama kırma: dış görünüş, kilo, hastalık, bağımlılık, aldatma, boşanma ve ebeveynlik üzerinden şaka yapma. Oyların ötesinde bir şeyi gerçekmiş gibi söyleme.
Metinlerde K1 gibi kodları kullanma ve kimseden isimle söz etme. Cinsiyet belirtme. Doğal, akıcı Türkçe yaz; emoji ve kalıp espri kullanma.`

const str = { type: 'string' }
const object = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
const SCHEMA = object({ genel: str, people: { type: 'array', items: object({ id: str, unvan: str, yorum: str }) } })

const int = (v, max) => (Number.isInteger(v) && v >= 0 && v <= max ? v : 0)

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Yalnızca POST.' })
  if (!process.env.ANTHROPIC_API_KEY) return res.status(500).json({ error: 'AI anahtarı tanımlı değil.' })
  const who = credentials(req)
  if (!who) return res.status(401).json({ error: 'Giriş yapmalısın.' })

  const { mode, questions, people } = req.body || {}
  const ok =
    Object.hasOwn(TONE, mode) &&
    Array.isArray(questions) &&
    questions.length > 0 &&
    questions.length <= 60 &&
    questions.every((q) => KIM_YAPAR[mode].includes(q)) &&
    Array.isArray(people) &&
    people.length > 0 &&
    people.length <= 30 &&
    people.every((p, i) => p?.id === `K${i + 1}` && Array.isArray(p.got) && p.got.length <= questions.length)
  if (!ok) return res.status(400).json({ error: 'Oyun bilgisi eksik, sayfayı yenile.' })

  try {
    const problem = await memberProblem(who)
    if (problem) return res.status(problem.status).json({ error: problem.error })

    const lines = people.map((p) => {
      const got = p.got
        .filter((x) => Array.isArray(x) && questions[x[0]])
        .map(([k, n]) => `  - ${questions[k]} (${int(n, 30)} oy)`)
      const voted = int(p.n, 60)
      const habits = voted
        ? `${voted} oy verdi, ${int(p.self, 60)} kez kendini seçti, ${int(p.match, 60)} kez çoğunlukla aynı fikirdeydi`
        : 'kendisi oy vermedi'
      return `${p.id}: ${habits}. Seçildiği sorular:\n${got.join('\n') || '  - hiç seçilmedi'}`
    })

    const client = new Anthropic({ timeout: 70_000, maxRetries: 0 })
    const msg = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 8000,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: `${SYSTEM}\n\n${TONE[mode]}`,
      messages: [
        {
          role: 'user',
          content: `${questions.length} soruluk tur bitti. ${people.length} kişinin hepsine, kodunu id alanına yazarak birer karne yaz. En az seçilenden en çok seçilene doğru sırala.\n\n${lines.join('\n\n')}`,
        },
      ],
    })
    if (msg.stop_reason !== 'end_turn') return res.status(502).json({ error: 'Yapay zekâ bu sefer sustu.' })
    const out = JSON.parse(msg.content.filter((b) => b.type === 'text').map((b) => b.text).join(''))
    const ids = new Set(people.map((p) => p.id))
    const cards = out.people.filter((c) => ids.delete(c.id)) // tanınmayan ve yinelenen kod elenir
    if (!cards.length) return res.status(502).json({ error: 'Yapay zekâ bu sefer sustu.' })
    return res.status(200).json({ genel: out.genel, people: cards })
  } catch (e) {
    console.error('kimyapar', e?.status, e?.message)
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError)
      return res.status(502).json({ error: 'AI anahtarı kabul edilmedi.' })
    if (e instanceof Anthropic.RateLimitError) return res.status(503).json({ error: 'Yapay zekâ çok yoğun, birazdan dene.' })
    return res.status(502).json({ error: 'Yapay zekâya ulaşılamadı.' })
  }
}
