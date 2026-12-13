#!/usr/bin/env node
// public/vault.json üretir. Node 22, bağımlılık yok.
//
//   CETELE_TOKEN=github_pat_... node scripts/make-vault.mjs <kişi-1-id> <kişi-2-id>
//
// Kişi id'leri private cetele-data/meta.json'daki "people" id'leridir. İsimler bu
// public repoya yazılmaz: id'ler sadece komut satırından gelir ve vault.json'da
// şifreli metnin içinde durur.
//
// Her çalıştırmada DEK, şifreler ve tuzlar yenilenir (şifre/token rotasyonu).
// Şifreler hiçbir dosyaya yazılmaz, sadece ekrana bir kez basılır.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { createVault, generatePassword } from "../src/crypto/vault.js";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "vault.json");
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function hiddenPrompt(question) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => {
      if (s.includes(question)) process.stdout.write(s);
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer.trim());
    });
  });
}

const ids = process.argv.slice(2).map((s) => s.trim().toLowerCase());
if (ids.length !== 2 || !ids.every((id) => ID.test(id)) || ids[0] === ids[1]) {
  console.error("Kullanım: node scripts/make-vault.mjs <kişi-1-id> <kişi-2-id>");
  console.error("Id'ler cetele-data/meta.json içindeki people id'leri olmalı (küçük harf, rakam, tire).");
  process.exit(1);
}

const token = process.env.CETELE_TOKEN?.trim() || (await hiddenPrompt("GitHub token (görünmez): "));
if (!token) {
  console.error("Token boş.");
  process.exit(1);
}

const users = ids.map((id) => ({ id, password: generatePassword() }));
const vault = await createVault({ token, users });
writeFileSync(OUT, JSON.stringify(vault, null, 2) + "\n");

console.log("\n✓ public/vault.json yazıldı. Commit'leyip main'e push et.\n");
console.log("Şifreler (sadece şimdi gösteriliyor, hiçbir yere kaydedilmedi):\n");
for (const u of users) console.log(`  ${u.id.padEnd(12)} ${u.password}`);
console.log(`
iCloud Parolalar'a kaydetmek için (her kişi kendi iPhone'unda):
  Ayarlar → Parolalar → + → Web sitesi: runo22.github.io
  Kullanıcı adı: kendi id'n (yukarıdaki), Parola: yukarıdaki şifre.
  Uygulamada giriş yaparken Face ID ile otomatik dolar.

Bu terminal çıktısını kapatmadan önce şifreleri kaydettiğinden emin ol.`);
