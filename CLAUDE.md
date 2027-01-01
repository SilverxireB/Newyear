# Newyear Traitors — Proje Özeti

4 aile (Baharözü, Çepni, Hoşçoşkun, Özen) + çocuklarla yılbaşında 2-3 gün ev tutup kutlayan grubun sitesi. Tamamen Türkçe, mobil öncelikli. Kullanıcı: Doğan (doganbaharozu@gmail.com), teknik değil — adımları basit anlat, ekran görüntüsüyle yönlendir.

## Teknoloji & Deploy
- React 18 + Vite + Tailwind, Firebase (Auth Google + Firestore), Cloudinary (fotoğraflar)
- Firebase projesi: `newyear-e7616` (config `src/firebase.js`'de gömülü, .env opsiyonel)
- Cloudinary: cloud `dah8lwcea`, unsigned preset `Claude` (`src/cloudinary.js`)
- **Canlı site:** newyeartraitors.vercel.app (Vercel projesi `newyearapp`, GitHub push → otomatik deploy; production branch = `claude/new-year-celebration-site-v1ngkv`)
- Bu branch tek gerçek kaynak; her iş: build → commit → bu branch'e push
- Firestore kuralları `firestore.rules`'da; HER kural değişikliğinde kullanıcıya "Firebase Console → Firestore → Rules'a yapıştır → Publish" hatırlat (otomatik deploy YOK)

## Roller & Aile mantığı
- İlk kayıt olan otomatik `admin` (users/{uid}.role); admin Yönetim'den rol/aile atar
- Aile seçimi kullanıcıya SORULMAZ — admin atar (SelectFamily silindi, geri getirme)
- Masraf/borç ailelere göre: 4 aile eşit böler; tombala kâr/zararı (`tombala/ledger`) masraf dengesine eklenir

## Özellikler (hepsi canlı/Firestore senkron)
- **Masraf:** ekle/sil, "Kim Kime Borçlu" (greedy denkleştirme), tombala "Toplam masraf"a KATILMAZ yalnız aile dengesine/ödemelere eklenir, admin ledger sıfırlama
- **Elle oynanan tombala (`src/components/ManualTombala.jsx`, Masraf sayfası):** aile başı verdi/kazandı girilir, toplamlar eşitse `tombala/ledger`'a `manual: true` kaydı; yazan ya da admin siler
- **Liste:** Alışveriş (üstlenme yok, "alındı" işaretle, kalan sayacı, ekleme kutusu aynı zamanda arama (`src/lib/text.js`), "sadece kalanlar" filtresi, toplu yapıştır, 67 maddelik hazır şablon `src/data/shoppingTemplate.js`) + Getirilecekler (havuz → aileye atama, aile dağılım çubukları)
- **Albüm:** Cloudinary orijinal kalite upload, blur→net grid, uzun bas + yatay sürükle çoklu seçim, toplu indir/sil, kaydırmalı viewer (min-h-0 fix), yükleme progress
- **Tombala:** kartlı (bahisli, 6 karttan seçim, kart no, klasik renkli görünüm) + sadece-numara modu; otomatik çekme 1/2/3/5/10 sn; çinko/tombala butonları; kazananda oyun OTOMATİK BİTMEZ — host "Bitir & masrafa ekle" der (finalizeGame → ledger); ödül %20/%20/%60, kazanan yoksa havuz iptal (sıfır toplam)
- **Tabu:** herkes takımını seçer (`players`); kelimeyi anlatan ve RAKİP takım görür, anlatanın takımı görmez; turu sırası gelen takımdan biri başlatır. Gerçek zamanlı çoklu oyuncu (`src/lib/tabu.js`, Firestore `tabu/current`), anlatıcı/denetçi modu, pause, 3 pas sonrası pas=tabu, admin-only başlatma ayarı (`settings`), ~600 kart `src/data/tabuDeck.js` (level 1/2/3) — kullanıcı 1000+ istiyor, parti parti büyüt
- **Vampir Köylü:** admin oyuncu seçer + vampir sayısı (varsayılan 2), roller kişiye özel (`vampir/current/roles/{uid}` sadece sahibi okur); rol temizleme koleksiyon SORGUSU YAPMA (kural reddeder) — oyun dokümanındaki players listesinden uid ile sil
- **Ev Seçimi (`/ev`, `src/pages/Houses.jsx`, `src/lib/houses.js`, koleksiyon `houses`):** WhatsApp'taki ev oylama karmaşasını çözer. Aday ev ekle (link + Cloudinary foto opsiyonel), kişi başı tepki oyu (😍/👍/😐/❌ = love/ok/meh/veto → +2/+1/0/-3). "Asla"=veto rozeti + kim veto verdiği görünür; sıralama seçilen>vetosu az>puan. Admin "🏆 Bunu seç" ile sabitler. Ekleyen ya da admin siler.
- **Müzik Kuyruğu (`/muzik`, `src/pages/Music.jsx`, `src/lib/music.js`, koleksiyonlar `queue`/`music`/`history`):** ortak parti DJ. Herkes YouTube linki yapıştırır (oEmbed ile başlık+kapak) ya da şarkı adıyla arar (`api/youtube.js`, anahtar YALNIZCA Vercel `YOUTUBE_API_KEY`, ücretsiz kota ~100 arama/gün), FIFO kuyruk, now-playing=queue[0]. Tek cihaz "📻 Bu cihazda çal" ile YouTube IFrame'i EKRAN DIŞINDA (görünmez, sadece ses) çalar; oynat/duraklat/atla `music/state` ile senkron. Sıralama istemci `addedAt` (serverTimestamp pending bug'ı için). Atla=geçmişe arşivle (silme YOK), biten=dinlendi say. `history/{videoId}` playCount, `music/stats.byUser` DJ sıralaması. Geçmişten 🔁 tekrar ekle.
- **Görünüm efektleri + tema (Yönetim→"Görünüm & Tema", `src/lib/settings.js` `DEFAULT_SETTINGS`):** admin herkes için seçer/aç-kapatır, `settings/general` ile canlı senkron. Efektler: ❄️ kar (`Snowfall.jsx`, canvas, varsayılan açık) + 🎆 havai fişek (`Fireworks.jsx`, varsayılan kapalı — kullanıcı sevmiyor). Tema (`settings.theme`): `'default'` gece/altın (varsayılan) | `'noel'` yeşil-kırmızı-çam ağaçlı (CSS `html.theme-noel` `index.css`'de, Layout kök sınıfı ekler). NOT: Noel teması artık SEÇİLEBİLİR (zorla değil) — kullanıcı bu haliyle istedi; peri ışıkları geri getirme.
- **Fal Köşesi (`/kehanet`, `src/pages/Kehanet.jsx`, `src/lib/kehanet.js`, `src/data/tarot.js`, sunucu `api/kehanet.js`):** Claude ile tarot (kapalı desteden 3 kart) ve kahve falı (2 fincan + 1 tabak fotoğrafı, saklanmaz). Hedef kitle 35-40 yaş beyaz yaka; çocuksu/absürt dil İSTENMİYOR. Eski kehanet + kadeh konuşması beğenilmedi, geri getirme. Ortak akış `wishes`. Anahtar YALNIZCA Vercel ortam değişkeni `ANTHROPIC_API_KEY` (repoya/istemciye ASLA koyma). Giriş + aile şartı, kişi başı 24 saatte 10 istek.
- **Kim Yapar? (`/kimyapar`, `src/pages/KimYapar.jsx`, `src/lib/kimYapar.js`, sorular `src/data/kimYapar.js`):** tek doküman `polls/kimyapar`, tüm yazmalar transaction. Katılanlar gizli oy verir, son oyla sonuç açılır; telefonu olmayan elle eklenir (seçilir, oy vermez). Yetişkin/aile modu. Oy 15 sn (herkes oy verirse hemen açılır), sonuç en az 5 sn ekranda kalır, soru geçme düğmesi YOK (kullanıcı istemedi); tur 10/20/30/50 soru (`size`), sonunda oylara göre "kim neymiş" dökümü, davul bekleyişi + yapay zekâ karneleri 30 sn (`api/kimyapar.js`, isimler gönderilmez); sorular konulu, art arda aynı konu gelmez; `log` gece boyu birikir ("Bu gece kim ne oldu?").
- **Hazır müzik listesi:** arama hakkı harcamadan şarkı seçme (`src/components/ReadyList.jsx`, `src/lib/musicLibrary.js`, elle seçilmiş adlar `src/data/songPicks.js`, veri `music/library`). Yönetim'de tek düğme: varsayılan çalma listesi (`DEFAULT_LISTS`) + seçilmiş 198 şarkı 70'er hazırlanır (her biri 1 arama, bir kez).
- **80'ler 90'lar Quiz (`/quiz`, `src/pages/PopQuiz.jsx`, `src/lib/popQuiz.js`, sorular `src/data/popQuiz.js`):** ekip kendisi istedi (eski "quiz istemiyoruz" geçersiz). Tek doküman `polls/popquiz`; cevaplar transaction'sız alan yazımı, puan cevaplardan hesaplanır, aile puanı ortalama. Cevap en az 10 sn ekranda; biten yarışmalar `log`da birikir (gece unvanları). Yalnız emin olunan bilgiyi soru yap, sona ekle.
- **Puan sıfırlama:** Yönetim → "Puanları sıfırla" (`src/lib/reset.js`): müzik, ödül/ceza, ödüller, Kim Yapar. Masraf sıfırlama ("Yeni yıla hazırla") da Yönetim'de, SIFIRLA yazarak onaylı; masraflar CANLI kullanılıyor, silme.
- **Splash:** sinematik açılış (halka+logo+kıvılcım+harf harf başlık). Zorunlu min bekleme (eski `minWait`) KALDIRILDI — splash sadece `loading` sürerken görünür (App.jsx). Geri ekleme.

- **Ödül ve ceza (`/oylama`, `src/pages/Votes.jsx`, `src/lib/votes.js`, koleksiyon `errands` içinde `kind:'bonus'`):** sebepli ±1/2/3 puan önerilir; ödül de ceza da 2 onayla kesinleşir, 2 redle gizlenir, arada etkisiz; öneren ve hakkında oylanan oy veremez. `vote` alanı olmayan eski kayıtlar geçerli. Eski "Bir şey iste / Ben getirdim" KALDIRILDI (kullanıcı: işe yaramıyor), geri getirme; eski istek kayıtları veritabanında duruyor, okunmuyor.
- **Ana sayfa:** yapılacak iş diliyle yazılır ("Şarkı çaldır", "Ödül ya da ceza ver"); "Şu an" kutusu canlı oyun/oylama/şarkıyı gösterir (`src/lib/live.js`). Ev Seçimi bağlantısı yalnız Yönetim'de. Kullanıcı: "herkes anlasın, kimse kullanmıyor" — jargon (challenge, kuyruk, Firestore) yazma.

- **Bildirimler (`public/sw.js`, `src/lib/push.js`, `src/components/PushCard.jsx`, sunucu `api/bildir.js`):** web push, abonelikler `polls/push.subs`. Yalnız oyun başlangıcı, yeni oylama ve yönetici duyurusu (Yönetim → "Herkese duyur"); şarkı/fotoğraf için bildirim ekleme. Gizli anahtar YALNIZCA Vercel `VAPID_PRIVATE_KEY`; eşi değişirse herkesin yeniden izin vermesi gerekir. Aynı oyun için bekleme süreleri `GAMES.wait`. `sw.js`'e önbellek (fetch) ekleme. iPhone'da yalnız ana ekrana eklenmiş sitede çalışır.

## Bilinen tuzaklar
- `.card`, üst ve alt çubuğa `backdrop-blur` koyma: uzun listede Honor/Chrome kaydırırken satırları çizemiyor
- Açık kalan sekme eski sürümde kalır: `UpdateNotice.jsx` haber verir (otomatik yenileme yok, müzik kesilir)
- Müzik arka plan (Honor/Android Chrome): gizli sayfada script'in play()'i kullanıcı dokunuşu olmadan reddediliyor. DENENDİ, İŞE YARAMADI: gecikmeli yeniden başlatma, görünür oynatıcı + videodaki ▶️ (sıradaki şarkıya her seferinde dokunmak gerekti, kullanıcı çok kızdı). Tekrar deneme; oynatıcı gizli ve otomatik geçişli kalsın. Kullanıcı müziğin SİTEDE çalmasını istiyor (atlama/oylama/senkron)
- Firestore'da owner-only read olan koleksiyonda `getDocs` çekme → permission hatası
- Kullanıcı bazen başka AI ile de geliştiriyor: işe başlamadan `git fetch` + remote ile senkron ol
- Ekran görüntüleri token yakıyor; kısa ve öz çalış, gereksiz dosya okuma

- Müzik oynatıcısı `src/context/MusicContext.jsx`'te (sayfadan bağımsız, gizli). Konum 10 sn'de bir yazılır; sıklaştırma (ücretsiz Firestore kotası: günde 20 bin yazma)
- Grupta iki Gizem var (Baharözü, Mısırlı): yalnız ilk ad yazma, `shortName` (`src/lib/names.js`) → "Gizem B."
- Kim Yapar ve quiz'de katılanlar oyunlar arasında kalır: lobide herkes herkesi ✕ ile çıkarabilir, "Listeyi boşalt" var, 2 saat hareketsizlikten sonra ilk katılan listeyi sıfırlar (`isStale`, `at`)
- Zamanlayıcı içinden oyun verisi okurken `gameRef` kullan (Tabu puanı eski veriden hep 0 yazılıyordu)
- Tutar girişi `parseAmount` ile okunur ("1.250" = bin iki yüz elli); `parseFloat` kullanma
- Tombala'da her ödül tek kişinin: 1. çinko bir satırı, 2. çinko İKİ satırı ilk dolduran (`claimWin` transaction)
- Tombala'da ilk numara çekilince kart seçimi kapanır; ailesi olmayan kart alamaz/masraf ekleyemez

## Firestore koleksiyonları (rules'da match var)
users, families, expenses, tombala(+cards), listitems, photos, vampir(+roles), wishes/messages/polls, tabu, **houses**, **queue**, **music**, **history**, settings. Efekt ayarları `settings/general`'da (yeni alan = kural değişikliği GEREKMEZ, admin zaten yazıyor).

## Bekleyen fikirler (kullanıcı onaylı sıra yok)
- Tabu destesini 1000+ karta büyütme (zor+kaliteli kelimeler)
- Menü/nöbet çizelgesi, ödeme takibi ("ödendi ✓"), aile vs aile puan tablosu, gece yarısı 00:00 kutlama animasyonu, yıldan yıla arşiv
- Daha önce sunulan ama kullanıcının "bunlar değil" dediği fikirler: gizli hediye çekilişi, zaman kapsülü — ısrarla önerme
- Google OAuth branding: kullanıcı "Newyear Traitors" adını ve logoyu (public/icon-512.png) Google Cloud Branding'e girdi/giriyor
