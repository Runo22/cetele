// Çetele vault: saf ESM, sadece Web Crypto. Tarayıcıda ve Node 22'de aynı kod çalışır.
//
// - DEK: rastgele 256 bit AES-GCM anahtarı.
// - Her kişi için KEK = PBKDF2-SHA256(şifre, salt16, iterasyon). KEK ile
//   {"id": kişi-id, "dek": DEK-ham-baytları-b64} AES-GCM ile şifrelenir.
//   Kişi id'si şifreli metnin içindedir, vault.json'da isim ya da id açıkta durmaz.
// - GitHub token'ı DEK ile AES-GCM ile şifrelenir.

export const DEFAULT_ITERATIONS = 600000;

const subtle = () => globalThis.crypto.subtle;
const enc = new TextEncoder();
const dec = new TextDecoder();

export class WrongPasswordError extends Error {
  constructor() {
    super("Şifre yanlış");
    this.name = "WrongPasswordError";
  }
}

/** @param {Uint8Array} bytes */
export function bytesToB64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(s);
}

/** @param {string} b64 */
export function b64ToBytes(b64) {
  const s = atob(b64.replace(/\s+/g, ""));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/** @param {number} n */
function randomBytes(n) {
  return globalThis.crypto.getRandomValues(new Uint8Array(n));
}

async function deriveKek(password, salt, iterations) {
  const base = await subtle().importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]);
  return subtle().deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function gcmEncrypt(key, plaintext) {
  const iv = randomBytes(12);
  const ct = new Uint8Array(await subtle().encrypt({ name: "AES-GCM", iv }, key, plaintext));
  return { iv: bytesToB64(iv), ct: bytesToB64(ct) };
}

async function gcmDecrypt(key, ivB64, ctB64) {
  try {
    return new Uint8Array(
      await subtle().decrypt({ name: "AES-GCM", iv: b64ToBytes(ivB64) }, key, b64ToBytes(ctB64)),
    );
  } catch {
    throw new WrongPasswordError();
  }
}

/** DEK ham baytlarını tarayıcıda saklanabilir, dışa aktarılamaz bir anahtara çevirir. */
export function importDek(raw) {
  return subtle().importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

/**
 * Yeni bir vault üretir.
 * @param {{ token: string, users: { id: string, password: string }[], iterations?: number }} opts
 */
export async function createVault({ token, users, iterations = DEFAULT_ITERATIONS }) {
  if (!token) throw new Error("token boş");
  if (users.length < 1) throw new Error("en az bir kullanıcı gerekli");
  const dekRaw = randomBytes(32);
  const dek = await importDek(dekRaw);
  const entries = [];
  for (const u of users) {
    const salt = randomBytes(16);
    const kek = await deriveKek(u.password, salt, iterations);
    const payload = enc.encode(JSON.stringify({ id: u.id, dek: bytesToB64(dekRaw) }));
    const { iv, ct } = await gcmEncrypt(kek, payload);
    entries.push({ salt: bytesToB64(salt), iv, wrapped: ct });
  }
  // Sıra kişiyi ele vermesin.
  for (let i = entries.length - 1; i > 0; i--) {
    const j = randomBytes(1)[0] % (i + 1);
    [entries[i], entries[j]] = [entries[j], entries[i]];
  }
  const t = await gcmEncrypt(dek, enc.encode(token));
  dekRaw.fill(0);
  return {
    v: 1,
    kdf: { name: "PBKDF2", hash: "SHA-256", iterations },
    users: entries,
    token: { iv: t.iv, ct: t.ct },
    createdAt: new Date().toISOString(),
  };
}

/**
 * Şifreyle vault'u açar. Şifre hangi girdiyi açarsa kişi odur.
 * @returns {Promise<{ id: string, dek: CryptoKey }>}
 */
export async function unlockVault(vault, password) {
  if (vault?.v !== 1 || !Array.isArray(vault.users)) throw new Error("vault biçimi tanınmadı");
  const iterations = vault.kdf?.iterations ?? DEFAULT_ITERATIONS;
  const attempts = vault.users.map(async (u) => {
    const kek = await deriveKek(password, b64ToBytes(u.salt), iterations);
    const payload = await gcmDecrypt(kek, u.iv, u.wrapped);
    const { id, dek } = JSON.parse(dec.decode(payload));
    const raw = b64ToBytes(dek);
    const key = await importDek(raw);
    raw.fill(0);
    return { id: String(id), dek: key };
  });
  const results = await Promise.allSettled(attempts);
  for (const r of results) if (r.status === "fulfilled") return r.value;
  throw new WrongPasswordError();
}

/** Saklanan DEK ile token'ı çözer. Vault değiştiyse WrongPasswordError fırlatır. */
export async function decryptToken(vault, dek) {
  const pt = await gcmDecrypt(dek, vault.token.iv, vault.token.ct);
  return dec.decode(pt);
}

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

/** 4 grup × 6 karakter [A-Za-z0-9], tirelerle (~143 bit). Eşit dağılım için ret örneklemesi. */
export function generatePassword() {
  const out = [];
  while (out.length < 24) {
    for (const b of randomBytes(32)) {
      if (b < 248 && out.length < 24) out.push(ALPHABET[b % 62]);
    }
  }
  return [0, 6, 12, 18].map((i) => out.slice(i, i + 6).join("")).join("-");
}
