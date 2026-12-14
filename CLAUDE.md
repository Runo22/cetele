# Çetele

İki kişinin ortak "listelerin listesi" uygulaması. Gittikleri yerleri, yedikleri şeyleri ve bir mekanın soslarını ikisi ayrı ayrı yarım yıldızlı 5 yıldızla puanlar, ikisi de ayrı yorum yazar. Yapacakları ve yaptıkları şeyleri takip ederler. İki iPhone'da ana ekrana eklenmiş bir PWA olarak kullanılır.

Bu repo **public** ve sadece uygulama kabuğunu içerir. **Bu repoda (kod, README, CLAUDE.md, fixtures, testler, commit mesajları) kişi isimleri ya da gerçek kişi id'leri geçmez;** kişiler ve isimleri yalnızca private `meta.json`'da durur, uygulama onları çalışma anında oradan okur. Örneklerde hayali kişiler (`ada`, `bora`) ya da "kişi 1 / kişi 2" kullanılır. Veri private `Runo22/cetele-data` reposunda durur; şeması o reponun `CLAUDE.md` dosyasında tanımlı ve **tek doğruluk kaynağı odur**. Bu repoya hiçbir zaman gerçek veri, şifre veya düz token girmez.

Uygulamanın **görünen adı "the us list 🤍"** (başlık, giriş ekranı, sekme başlığı, manifest; ana ekranda "the us list"). Proje, repo ve kod içi ad Çetele olarak kalır.

## Mimari

```
iPhone (PWA, runo22.github.io/cetele)
  │  şifre (iCloud Parolalar, Face ID ile otomatik dolar)
  ▼
public/vault.json ── çözülür ──► GitHub fine-grained token (sadece bellekte)
  │
  ▼
GitHub REST API ◄──► Runo22/cetele-data (private, düz JSON)
```

- Backend yok, sunucu yok, ücretli servis yok. Hosting GitHub Pages (Actions ile deploy).
- Veri hiçbir zaman Pages'e yayınlanmaz. Uygulama veriyi kullanıcının çözdüğü token ile **doğrudan private repodan** okuyup yazar. Commit anında yapılır, deploy beklenmez.
- `public/vault.json` herkese açık, ama içinde sadece şifrelenmiş token ve iki şifreyle sarılmış anahtar var.

## Teknoloji

- Vite + TypeScript (strict) + Preact. UI kütüphanesi yok, CSS elle yazılır (CSS dosyaları, inline style yok).
- `vite-plugin-pwa` (precache, manifest). Testler için Vitest.
- Bağımlılıklar minimum tutulur. Üçüncü parti script, font, CDN ve analitik yok.
- `vite.config.ts` içinde `base: "/cetele/"`.
- Yapılandırma `src/config.ts` içinde: `{ owner: "Runo22", repo: "cetele-data", branch: "main" }`.

## Güvenlik modeli ve vault

**Kripto** (sadece Web Crypto; tarayıcıda ve Node'da aynı kod çalışmalı → `src/crypto/vault.js`, saf ESM, hem uygulama hem setup scripti kullanır):

- DEK: rastgele 256 bit AES-GCM anahtarı.
- Her kişi için: `KEK = PBKDF2-SHA256(şifre, salt16, 600000 iterasyon)`. KEK ile AES-GCM (iv 12 bayt) ile `{"id": kişi-id, "dek": DEK-ham-baytları-b64}` şifrelenir. Kişi id'si şifreli metnin içindedir; vault.json'da isim ya da id açıkta durmaz, girdilerin sırası da karıştırılır.
- GitHub token'ı DEK ile AES-GCM ile şifrelenir.
- Yanlış şifre, GCM doğrulama hatası olarak yakalanır ("Şifre yanlış").

```jsonc
// public/vault.json
{
  "v": 1,
  "kdf": {"name": "PBKDF2", "hash": "SHA-256", "iterations": 600000},
  "users": [
    {"salt": "b64", "iv": "b64", "wrapped": "b64"},
    {"salt": "b64", "iv": "b64", "wrapped": "b64"}
  ],
  "token": {"iv": "b64", "ct": "b64"},
  "createdAt": "ISO"
}
```

**Kurulum scripti:** `scripts/make-vault.mjs <kişi-1-id> <kişi-2-id>` (Node 22, bağımlılık yok). Kişi id'leri komut satırından verilir, repoya yazılmaz.

- Token'ı `CETELE_TOKEN` ortam değişkeninden ya da gizli prompt'tan alır.
- `crypto.getRandomValues` ile iki şifre üretir: 4 grup × 6 karakter `[A-Za-z0-9]`, tirelerle ayrılmış (~143 bit).
- `public/vault.json` dosyasını yazar ve şifreleri **sadece ekrana bir kez** basar, yanında iCloud Parolalar'a nasıl kaydedileceği kısaca yazar (kullanıcı adı kişinin id'si, site `runo22.github.io`).
- Şifreleri hiçbir dosyaya yazmaz.
- Script her çalıştığında hepsi yenilenir. Bu, şifre veya token rotasyonu için kullanılır.
- README'de token'ın nasıl oluşturulacağı yazılı olsun: fine-grained, Repository access: **sadece `cetele-data`**, Permissions: **Contents: Read and write** (Metadata otomatik), mümkün olan en uzun süre. Token iptal edilirse uygulama anında kilitlenir; bu, acil durum anahtarıdır.

**Giriş akışı:**

- Form: kullanıcı adı alanı (`autocomplete="username"`, kişinin id'si) + şifre alanı (`autocomplete="current-password"`), gerçek bir `<form>` ile. Böylece iOS Keychain kaydeder ve Face ID ile doldurur.
- Şifre vault girdilerinin hepsinde denenir; hangisini açarsa kişi kimliği o girdinin içindeki id olur. Bu id kullanıcı adıyla eşleşmezse giriş reddedilir ("Kullanıcı adı ile şifre eşleşmiyor"). Hangi şifreyle girildiyse puanlar ve yorumlar o kişiye yazılır, kişi seçimi diye ayrı bir ekran yok.
- Başarılı girişten sonra DEK **non-extractable CryptoKey** olarak IndexedDB'ye, kişi id'si de yanına kaydedilir. Sonraki açılışlarda şifre sorulmaz: DEK ile token çözülür.
- "Çıkış yap" IndexedDB'deki anahtarı ve önbelleği siler.
- vault.json değişirse (rotasyon) saklanan DEK artık çözemez; bu durumda giriş ekranına düşülür.

**Sert kurallar:**

- Düz token yalnızca bellekte tutulur. localStorage, IndexedDB, log, hata mesajı veya URL'ye asla düşmez.
- `dangerouslySetInnerHTML` yok. Kullanıcı metni her zaman metin olarak render edilir.
- Linkler sadece `http:`/`https:` ise tıklanabilir olur, `target="_blank" rel="noopener noreferrer"` ile açılır.
- `index.html` içinde CSP meta etiketi (production build sırasında `vite.config.ts` içindeki eklenti ekler; dev sunucusu inline stil enjekte ettiği için orada yok):
  `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; connect-src 'self' https://api.github.com; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'self'; object-src 'none'`.
  Vite build'in bununla çalıştığını doğrula.

## Veri katmanı

Şema: `cetele-data/CLAUDE.md`. Tipleri `src/data/types.ts` içinde birebir karşılık gelecek şekilde tanımla.

Dosyalar:
- `meta.json`
- `activities.json`
- `lists/<id>.json`
- `photos/...`

**Okuma:**

1. Açılışta ve uygulama öne geldiğinde (`visibilitychange`): `GET /repos/{o}/{r}/git/trees/main?recursive=1`. `If-None-Match` ile ETag gönder; 304 dönerse rate limit'ten düşmez.
2. Her JSON dosyasının blob sha'sını IndexedDB önbelleğiyle karşılaştır. Sadece değişenleri `GET /git/blobs/{sha}` ile çek. Base64'ü **UTF-8 doğru şekilde** çöz (TextDecoder ile, `atob`'un tek başına yetmediğine dikkat).
3. Önbellek önce gösterilir (anında açılış), ağdan gelen sonra uygulanır. Çevrimdışıyken önbellek gösterilir.
4. Fotoğraflar blob API ile çekilip object URL olarak gösterilir, IndexedDB'de önbelleklenir.

**Yazma:** semantik operasyonlar. Her değişiklik bir `Op` olarak ifade edilir ve **saf bir fonksiyonla** dosya içeriğine uygulanır (`applyOp(file, op) → file`):

| Op | Açıklama |
|---|---|
| `rateItem` | Liste item'ına puan |
| `rateActivity` | Aktiviteye puan |
| `setComment` | Kişinin kendi yorumu |
| `patchItem` / `patchActivity` | Not, başlık, kod, sütun değerleri, done vb. |
| `addItem` / `deleteItem` | Item ekle / sil |
| `createList` / `patchList` / `deleteList` | Liste oluştur / düzenle / sil |
| `addColumn` / `patchColumn` / `deleteColumn` | Sütun yönetimi (silince item `values` içinden de silinir) |
| `addActivity` / `markDone` / `markPlanned` | Aktivite ekle ve durumunu değiştir |
| `addCategory` | Yeni kategori (`meta.json`) |

- Kaydetme: `PUT /repos/{o}/{r}/contents/{path}` ile `sha`, `message`, `content` (UTF-8 → base64) ve `committer`/`author` = `{name: "Runo22", email: "34184703+Runo22@users.noreply.github.com"}` gönderilir.
- **Çakışma (409/422, sha uyuşmazlığı):** dosyayı tazele, bekleyen op'ları taze içeriğe yeniden uygula, en fazla 3 kez tekrar dene. Op'lar semantik olduğu için iki kişinin aynı anda yazdıkları kaybolmaz.
- **Kuyruk:** op'lar IndexedDB'de kalıcı bir kuyruğa yazılır. Ekran iyimser şekilde güncellenir, kuyruk sırayla boşaltılır. Aynı dosyaya ait ardışık op'lar tek commit'te birleştirilir (≈1,5 sn debounce). Çevrimdışıyken kuyruk bekler, `online` olunca gönderilir. Ekranın üst köşesinde küçük bir durum göstergesi olur: kaydedildi / bekliyor / hata (dokununca ayrıntı ve "tekrar dene").
- **Commit mesajı:** Conventional Commits, kim yaptığıyla birlikte. Örnekler:
  - `chore(data): <kişi-id> rated <liste-id>/265 4.5`
  - `chore(data): <kişi-id> added 3 items to <liste-id>`
- Puan kuralı: aynı kişi **aynı gün** aynı şeye tekrar puan verirse o günün kaydı güncellenir. Farklı bir gündeki puan ise yeni kayıt olarak eklenir; geçmiş silinmez.
- Yorum yazarken her tuşta commit atılmaz. ~800 ms debounce + bulanıklaşma (blur) anında `setComment` op'u gönderilir.
- Yeni id'ler:
  - Liste: `slug(title)`, çakışırsa sonuna `-2`, `-3`…
  - Item: `code` varsa `slug(code)`, yoksa `i-` + 8 hex.
  - Aktivite: `a-` + 8 hex.
- Üretilen her dosya `cetele-data/scripts/validate.mjs` kurallarını sağlamalı. Op testlerinde bu kuralları kontrol eden bir yardımcı yaz.

## Ekranlar (UI Türkçe)

Genel:
- iOS hissi, açık ve koyu tema otomatik.
- Güvenli alan boşlukları (`env(safe-area-inset-*)`).
- Dokunma hedefleri ≥ 44 px, input'lar ≥ 16 px (iOS zoom yapmasın).
- Alt sayfalar (bottom sheet) için hafif animasyonlar.

**1. Giriş.** Uygulama adı, kullanıcı adı + şifre, "Gir" butonu. Yanlış şifrede net bir mesaj.

**2. Ana sayfa.**
- En üstte iki sabit kart: **Yapacaklarımız (n)** ve **Yaptıklarımız (n)**.
- Altında **Listeler**: emoji, başlık, mekan/şube, item sayısı, son aktivite. Son değişene göre sıralı.
- Üstte arama: listeler, item başlığı/kodu/notu ve aktiviteler içinde arar. Sonuca dokununca ilgili yere gider.
- Sağ altta `+`: "Yeni liste" veya "Yapacaklara ekle".

**3. Yapacaklarımız / Yaptıklarımız.**
- Üstte segment kontrol.
- Kategori çipleri (+ kategori ekle).
- Sıralama: öncelik / eklenme / (yaptıklarda) tarih.
- Satır: kategori emojisi, başlık, yer, fiyat, öncelik etiketi.
- Detay sayfasında:
  - Bütün alanlar düzenlenebilir (fields dahil, yeni alan eklenebilir).
  - İki kişinin yorumu (kendi yorumu düzenlenebilir, diğerininki salt okunur).
  - Puanlar.
  - **"Yaptık ✓"** butonu: tarih bugün olarak gelir ve değiştirilebilir. İsteğe bağlı olarak giriş yapan kişi puan verir. Ayrıca "Bu mekan için liste aç" (yeni liste açar, place bilgisini doldurur, `listId` bağlar) ya da var olan bir listeye bağla seçenekleri olur.
  - Yaptıklarda "Geri al" ile planned'a döner.
  - `listId` varsa "Listeye git" butonu.

**4. Liste.**
- Başlık alanı: emoji, başlık, mekan (şube), link, açıklama.
- Filtre çipleri: Tümü / Denendi / Planlıyoruz. Checkbox açıksa Yapıldı / Yapılmadı.
- Sıralama: Menü no (doğal sıralama: 260, 260B, 261…), Ortalama, her kişi ayrı ayrı (isimler `meta.json`'dan), Fark (en çok ayrıştığımız), Son denenen, Ad.
- **Kart görünümü (dar ekran, varsayılan):** kod rozeti, başlık, `<Kişi 1> ★4.5 · <Kişi 2> ★3`, ortalama, yorum önizlemesi (tek satır). Puan yoksa soluk bir "Planlıyoruz" etiketi.
- **Tablo görünümü** (geniş ekranda varsayılan, dar ekranda düğmeyle açılır): ilk sütun yapışkan. Sütunlar: Ad, No, her kişinin puanı, Ort., özel sütunlar, ve en sonda **"+ Sütun"** başlığı (dokununca ad + tip sorar).
- Altta hızlı ekleme satırı: kod (isteğe bağlı) + ad → Enter.

**5. Item detayı (alt sayfa).**
- Büyük yarım yıldız girişi giriş yapan kişi için. Yıldızın sol yarısına dokunmak .5, sağ yarısına dokunmak tam puan verir.
- Diğer kişinin puanı salt okunur.
- Puan geçmişi: tarih, kişi, puan. Trend oku (son puan bir öncekine göre ↑/↓).
- **Yorumlar:** her kişi için ayrı alan. Kişinin kendi alanı yazdıkça otomatik büyüyen bir textarea (kapalıyken tek satır, odaklanınca içeriğe göre uzar). Diğerininki salt okunur metin.
- Ortak not, özel sütun değerleri, kod ve başlık düzenlenebilir. Checkbox açıksa "Yapıldı" kutusu.
- Silme (onaylı).

**6. Liste ayarları.**
- Başlık, emoji, mekan (ad / şube / şehir / link), açıklama, etiketler.
- Anahtarlar: "Yıldızlar", "Onay kutusu".
- Sütun yönetimi: ekle, yeniden adlandır, tip değiştir, sil (onaylı).
- Listeyi sil: başlığı yazarak onay.

**7. Yeni liste şablonları:**
- **Mekan menüsü:** yıldızlar açık, kutu kapalı, mekan alanları açık.
- **Kontrol listesi:** yıldızlar kapalı, kutu açık.
- **Boş.**

**Gösterim kuralları:**
- Kişinin puanı = o kişinin en son rating'i.
- Ortalama = iki kişinin son puanlarının ortalaması. Sadece biri puanladıysa onunki.
- Item, en az bir rating'i varsa "Denendi", yoksa "Planlıyoruz" sayılır.

## PWA

- Manifest:
  - `name`: "the us list 🤍", `short_name`: "the us list", `display: "standalone"`
  - `start_url` ve `scope`: `/cetele/`
  - tema rengi
- İkonlar: 180 / 192 / 512 PNG + maskable. Microsoft Fluent Emoji "Compass" (MIT, `scripts/assets/`) gece mavisi zeminde; `npm run icons` (`scripts/make-icons.mjs`) SVG'den üretir.
- `apple-touch-icon` ve `apple-mobile-web-app-*` meta etiketleri.
- Service worker sadece uygulama kabuğunu precache'ler. `api.github.com` isteklerini **asla** önbelleğe almaz; veri önbelleği uygulamanın kendi IndexedDB katmanındadır.
- Yeni sürüm gelince ekranda "Yenile" bildirimi çıkar.

## Geliştirme

- `npm run dev`: **mock modu** (`VITE_MOCK=1`). Token yok, ağ yok. Veri `fixtures/` içindeki **uydurma** örneklerden gelir, yazmalar bellekteki sahte bir repoya gider (sha ve çakışma simülasyonu dahil). Giriş ekranı mock modda herhangi bir şifreyle geçer.
- **`fixtures/` içine gerçek veri koyma.** Bu repo public; örnekler hayali mekanlar ve ürünler olsun.
- `npm test`: Vitest ile şunlar test edilir:
  - vault (şifrele → çöz, yanlış şifre, iki kullanıcı),
  - `applyOp` (her op),
  - çakışma tekrar denemesi,
  - doğal menü no sıralaması,
  - UTF-8 base64.
- `npm run build`: tip kontrolü + build.

## Deploy

`.github/workflows/deploy.yml`: `main`'e push edildiğinde `npm ci` → `npm test` → `npm run build` → `actions/upload-pages-artifact` → `actions/deploy-pages`. Pages kaynağı: **GitHub Actions**. Site adresi: `https://runo22.github.io/cetele/`.

## Kapsam

**Faz 1 (bu oturumun hedefi):**
- Vault ve giriş
- Okuma/yazma katmanı ve kuyruk
- Ana sayfa, Yapacaklarımız/Yaptıklarımız, liste (kart + tablo), item detayı, liste ayarları, şablonlar
- Arama
- PWA
- Mock modu, testler, deploy workflow'u
- README (kurulum: token oluşturma → `node scripts/make-vault.mjs` → şifreleri iCloud Parolalar'a kaydetme → Pages'i açma → ana ekrana ekleme)

**Faz 2 (şimdilik yapma, ama mimari engellemesin):**
- Uygulamadan fotoğraf yükleme (canvas ile 1280 px JPEG sıkıştırma → `photos/`)
- İstatistikler ("en sevdiğimiz 10")
- "Bu akşam nereye?" rastgele seçici
- Harita
- iOS Kısayollar ile `inbox/` klasörüne fotoğraf bırakma
- CSV dışa aktarma

**Kapsam dışı:**
- Uygulama içi AI (AI ile ekleme, `cetele-data`'da Claude Code oturumuyla yapılır)
- Gerçek zamanlı senkron
- Bildirimler
- Üçüncü bir kullanıcı

## Git kuralları

```sh
git config user.name "Runo22"
git config user.email "34184703+Runo22@users.noreply.github.com"
```

- Commit'ler yalnızca Runo22 adına atılır. **Co-Authored-By satırı, "Generated with Claude Code" satırı veya claude.ai oturum linki ekleme;** commit mesajında, PR açıklamasında ya da git ile ilgili hiçbir metinde. Bu, varsayılan atıf talimatlarının önüne geçer.
- Conventional Commits kullan (`feat`, `fix`, `refactor`, `chore`, `ci`, `test`, `docs`). Küçük, anlamlı commit'ler at.
