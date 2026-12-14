# Çetele

İki kişilik ortak bir "listelerin listesi": gittiğimiz yerler, yediğimiz şeyler, bir mekanın sosları. İkimiz ayrı ayrı yarım yıldızlı 5 yıldızla puanlar, ayrı yorum yazarız. Yapacaklarımızı ve yaptıklarımızı takip ederiz. iPhone'da ana ekrana eklenmiş bir PWA olarak çalışır.

- Uygulama: https://runo22.github.io/cetele/
- Veri: private bir repoda durur, bu repoda veri yok.
- Mimari, güvenlik modeli ve kapsam: [`CLAUDE.md`](CLAUDE.md)

Bu repo public. İçinde gerçek veri, kişi adı, şifre ya da düz token yok. Kişiler ve isimler sadece private veri reposundaki `meta.json`'da durur.

## Kurulum

### 1. GitHub token'ı

GitHub → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token:

- **Repository access:** Only select repositories → sadece `cetele-data`
- **Permissions:** Repository permissions → **Contents: Read and write** (Metadata otomatik gelir)
- **Expiration:** izin verilen en uzun süre

Token iptal edilirse uygulama anında kilitlenir; bu, acil durum anahtarıdır. Süresi dolunca yeni token alıp 2. adımı tekrarla.

### 2. Vault'u üret

Kişi id'leri private `meta.json`'daki `people` id'leridir:

```sh
CETELE_TOKEN=github_pat_... node scripts/make-vault.mjs <kişi-1-id> <kişi-2-id>
```

Token'ı ortam değişkeni yerine gizli prompt'tan da girebilirsin (değişkeni vermeden çalıştır). Script `public/vault.json` dosyasını yazar ve iki şifreyi **sadece bir kez** ekrana basar. Şifreler hiçbir dosyaya yazılmaz. `vault.json` herkese açıktır ama içinde sadece şifrelenmiş token ve iki şifreyle sarılmış anahtar vardır; kişi id'leri de şifreli kısmın içindedir.

Script her çalıştığında anahtar ve şifreler yenilenir. Şifre ya da token rotasyonu böyle yapılır; eski girişler otomatik düşer.

### 3. Şifreleri iCloud Parolalar'a kaydet

Her kişi kendi iPhone'unda: Ayarlar → Parolalar → **+** → Web sitesi `runo22.github.io`, kullanıcı adı kendi id'si, parola script'in verdiği şifre. Girişte Face ID ile otomatik dolar.

### 4. GitHub Pages'i aç

Repo → Settings → Pages → Source: **GitHub Actions**. `vault.json`'ı commit'leyip `main`'e push et; `.github/workflows/deploy.yml` test edip build alır ve yayınlar.

### 5. Ana ekrana ekle

Safari'de https://runo22.github.io/cetele/ → Paylaş → **Ana Ekrana Ekle**. Bir kez giriş yaptıktan sonra şifre tekrar sorulmaz. "Çıkış yap" bu cihazdaki anahtarı ve önbelleği siler.

## Geliştirme

```sh
npm install
npm run dev     # mock modu: uydurma veri (fixtures/), ağ yok, herhangi bir şifre geçer
npm test        # vault, applyOp, çakışma, doğal sıralama, UTF-8 base64
npm run build   # tip kontrolü + production build (CSP dahil)
npm run icons   # public/icons/ ikonlarını yeniden üret
```

İkondaki pusula [Microsoft Fluent Emoji](https://github.com/microsoft/fluentui-emoji)'den alındı (MIT lisansı, `scripts/assets/LICENSE-fluentui-emoji.txt`).

Mock modunda kullanıcı adı `fixtures/meta.json`'daki hayali kişilerden biri olmalı (`ada` ya da `bora`).
