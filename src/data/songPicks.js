// Elle seçilmiş hazır liste: "Sanatçı - Şarkı". Video kimlikleri burada YOK;
// ilk ihtiyaçta bir kez aranıp Firestore music/library'ye yazılır, sonra hep oradan gelir.
export const SONG_PICKS = [
  { id: 'parti', title: '🕺 Türkçe parti', songs: [
    'Tarkan - Kuzu Kuzu', 'Tarkan - Dudu', 'Tarkan - Öp', 'Tarkan - Yolla', 'Tarkan - Şımarık',
    'Mustafa Sandal - Araba', 'Mustafa Sandal - İsyankar', 'Kenan Doğulu - Çakkıdı', 'Kenan Doğulu - Shake It Up Şekerim',
    'Serdar Ortaç - Poşet', 'Serdar Ortaç - Dansöz', 'Demet Akalın - Afedersin', 'Demet Akalın - Türkan',
    'Hadise - Düm Tek Tek', 'Hadise - Süperman', 'Gülşen - Bangır Bangır', 'Gülşen - Yatcaz Kalkcaz Ordayım',
    'Simge - Miş Miş', 'Ajda Pekkan - Yakar Geçerim', 'Murat Boz - Janti', 'Edis - Martılar',
    'Ziynet Sali - Rüya', 'Atiye - Muamma', 'İsmail YK - Allah Belanı Versin', 'Aleyna Tilki - Cevapsız Çınlama',
  ] },
  { id: 'oyun', title: '💃 Göbek & halay', songs: [
    "Ankara'nın Bağları", 'Ömer Faruk Bostan - Erik Dalı', 'Misket oyun havası', 'Fidayda oyun havası',
    'Mastika roman havası', 'Rampi Rampi', 'Çiftetelli oyun havası', 'Şemmame halay', 'Damat Halayı', 'Hoptek Kolbastı',
    'Karadeniz horon potpori', 'Harmandalı zeybek', 'İbrahim Tatlıses - Mavi Mavi', 'İbrahim Tatlıses - Haydi Söyle',
  ] },
  { id: 'yabanci', title: '🪩 Yabancı parti', songs: [
    'ABBA - Dancing Queen', 'ABBA - Gimme! Gimme! Gimme!', 'Boney M. - Daddy Cool', 'Boney M. - Rasputin',
    'Bee Gees - Stayin Alive', 'Earth, Wind & Fire - September', 'Gloria Gaynor - I Will Survive', 'Village People - YMCA',
    "Queen - Don't Stop Me Now", 'Michael Jackson - Billie Jean', 'Madonna - Hung Up', "Ricky Martin - Livin' la Vida Loca",
    "Shakira - Hips Don't Lie", 'Shakira - Whenever, Wherever', 'Los del Rio - Macarena', 'Spice Girls - Wannabe',
    'Backstreet Boys - Everybody', 'Haddaway - What Is Love', 'Corona - The Rhythm of the Night', 'Eiffel 65 - Blue',
    'O-Zone - Dragostea Din Tei', 'Modjo - Lady', 'Gipsy Kings - Bamboleo', 'Gipsy Kings - Volare',
    'Beyoncé - Crazy in Love', "Rihanna - Don't Stop the Music", 'Black Eyed Peas - I Gotta Feeling',
    'Mark Ronson, Bruno Mars - Uptown Funk', 'Daft Punk - Get Lucky', 'Luis Fonsi - Despacito', 'Dua Lipa - Levitating',
    'The Weeknd - Blinding Lights',
  ] },
  { id: 'sofra', title: '🥂 Rakı sofrası', songs: [
    'Müzeyyen Senar - Benzemez Kimse Sana', 'Zeki Müren - Şimdi Uzaklardasın', 'Zeki Müren - Elbet Bir Gün Buluşacağız',
    'Zeki Müren - Ah Bu Şarkıların Gözü Kör Olsun', 'Zeki Müren - Gitme Sana Muhtacım', 'Sezen Aksu - Firuze',
    'Sezen Aksu - Geri Dön', 'Sezen Aksu - Kaybolan Yıllar', 'Müslüm Gürses - Nilüfer', 'Müslüm Gürses - Affet',
    'Ahmet Kaya - Kum Gibi', 'Ahmet Kaya - Söyle', 'Yeni Türkü - Olmasa Mektubun', 'Yeni Türkü - Telli Telli',
    'Yeni Türkü - Maskeli Balo', 'Candan Erçetin - Yalan', 'Tanju Okan - Öyle Sarhoş Olsam ki', 'Emel Sayın - Mavi Boncuk',
    'Orhan Gencebay - Hatasız Kul Olmaz', 'Orhan Gencebay - Batsın Bu Dünya', 'Neşet Ertaş - Gönül Dağı',
  ] },
  { id: 'rock', title: '🎸 Türkçe rock', songs: [
    'Duman - Senden Daha Güzel', 'Duman - Her Şeyi Yak', 'Duman - Haberin Yok Ölüyorum', 'Mor ve Ötesi - Cambaz',
    'Mor ve Ötesi - Bir Derdim Var', 'Athena - Ben Böyleyim', 'Athena - Arsız Gönül', 'Şebnem Ferah - Sil Baştan',
    'Teoman - Paramparça', "Teoman - İstanbul'da Sonbahar", 'maNga - Bir Kadın Çizeceksin', 'Barış Manço - Gülpembe',
    'Barış Manço - Dağlar Dağlar', 'Cem Karaca - Tamirci Çırağı', 'Cem Karaca - Islak Islak', 'Haluk Levent - Elfida',
    'Kıraç - Endamın Yeter',
  ] },
  { id: 'yilbasi', title: '🎄 Yılbaşı', songs: [
    'ABBA - Happy New Year', 'Mariah Carey - All I Want for Christmas Is You', 'Wham! - Last Christmas',
    'José Feliciano - Feliz Navidad', 'Brenda Lee - Rockin Around the Christmas Tree', 'Bobby Helms - Jingle Bell Rock',
    'Frank Sinatra - Let It Snow', 'Chris Rea - Driving Home for Christmas', 'Europe - The Final Countdown',
  ] },
  { id: 'cocuk', title: '🧒 Çocuklar', songs: [
    'Barış Manço - Arkadaşım Eşek', 'Barış Manço - Bugün Bayram', 'Pinkfong - Baby Shark', 'PSY - Gangnam Style',
    'Las Ketchup - Asereje', 'Crazy Frog - Axel F', 'Frozen - Let It Go', 'Pharrell Williams - Happy',
  ] },
]
