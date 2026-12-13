import { describe, expect, it } from "vitest";
import { WrongPasswordError, createVault, decryptToken, generatePassword, unlockVault } from "../src/crypto/vault.js";

const TOKEN = "github_pat_ÖRNEK_ŞĞÜ_123";

describe("vault", () => {
  it("şifrele → çöz, iki kullanıcı", async () => {
    const v = await createVault({
      token: TOKEN,
      users: [
        { id: "kisi-a", password: "parola-a" },
        { id: "kisi-b", password: "parola-b" },
      ],
      iterations: 1000,
    });
    const a = await unlockVault(v, "parola-a");
    const b = await unlockVault(v, "parola-b");
    expect(a.id).toBe("kisi-a");
    expect(b.id).toBe("kisi-b");
    expect(await decryptToken(v, a.dek)).toBe(TOKEN);
    expect(await decryptToken(v, b.dek)).toBe(TOKEN);
    expect(a.dek.extractable).toBe(false);
  });

  it("yanlış şifre WrongPasswordError verir", async () => {
    const v = await createVault({ token: TOKEN, users: [{ id: "kisi-a", password: "doğru" }], iterations: 1000 });
    await expect(unlockVault(v, "yanlış")).rejects.toBeInstanceOf(WrongPasswordError);
  });

  it("vault.json içinde kişi id'si ya da token açıkta durmaz", async () => {
    const v = await createVault({
      token: TOKEN,
      users: [
        { id: "kisi-a", password: "x" },
        { id: "kisi-b", password: "y" },
      ],
      iterations: 1000,
    });
    const json = JSON.stringify(v);
    expect(json).not.toContain("kisi-a");
    expect(json).not.toContain("kisi-b");
    expect(json).not.toContain("github_pat");
    expect(Array.isArray(v.users)).toBe(true);
  });

  it("rotasyon: eski DEK yeni vault'u çözemez", async () => {
    const users = [{ id: "kisi-a", password: "p" }];
    const v1 = await createVault({ token: TOKEN, users, iterations: 1000 });
    const v2 = await createVault({ token: TOKEN, users, iterations: 1000 });
    const { dek } = await unlockVault(v1, "p");
    await expect(decryptToken(v2, dek)).rejects.toBeInstanceOf(WrongPasswordError);
  });

  it("varsayılan 600000 iterasyonla çalışır", async () => {
    const v = await createVault({ token: TOKEN, users: [{ id: "kisi-a", password: "p" }] });
    expect(v.kdf.iterations).toBe(600000);
    expect((await unlockVault(v, "p")).id).toBe("kisi-a");
  }, 20000);

  it("şifre biçimi: 4 × 6 [A-Za-z0-9]", () => {
    for (let i = 0; i < 50; i++) expect(generatePassword()).toMatch(/^[A-Za-z0-9]{6}(-[A-Za-z0-9]{6}){3}$/);
    expect(generatePassword()).not.toBe(generatePassword());
  });
});
