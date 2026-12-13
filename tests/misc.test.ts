import { describe, expect, it } from "vitest";
import { b64ToUtf8, utf8ToB64 } from "../src/data/b64";
import { newItemId, newListId, slug } from "../src/data/ids";
import { average, latestRating, spread, trend } from "../src/data/ratings";
import { naturalCompare } from "../src/data/sort";

describe("doğal menü no sıralaması", () => {
  it("260, 260B, 261…", () => {
    const codes = ["261", "9", "260B", "", "260", "10", "A2", "260A", "1000", "A10"];
    expect([...codes].sort(naturalCompare)).toEqual(["9", "10", "260", "260A", "260B", "261", "1000", "A2", "A10", ""]);
  });
});

describe("UTF-8 base64", () => {
  it("Türkçe karakter ve emoji gidiş-dönüş", () => {
    const s = "Çetele: ığüşöç İĞÜŞÖÇ 🍣🍔 — “tırnak”";
    expect(b64ToUtf8(utf8ToB64(s))).toBe(s);
  });
  it("GitHub'ın satır sonlu base64'ü", () => {
    const b64 = utf8ToB64("Şiş köfte 🍢".repeat(20));
    const wrapped = b64.replace(/(.{60})/g, "$1\n");
    expect(b64ToUtf8(wrapped)).toBe("Şiş köfte 🍢".repeat(20));
  });
  it("bilinen değer", () => {
    expect(utf8ToB64("ğ")).toBe("xJ8=");
  });
});

describe("id'ler", () => {
  it("slug Türkçe karakterleri sadeleştirir", () => {
    expect(slug("Çıtır Şöbiyet & Gül Böreği")).toBe("citir-sobiyet-gul-boregi");
    expect(slug("İstanbul")).toBe("istanbul");
    expect(slug("260B")).toBe("260b");
  });
  it("çakışmada -2, -3", () => {
    expect(newListId("Tatlılar", ["tatlilar", "tatlilar-2"])).toBe("tatlilar-3");
    expect(newItemId("12B", [])).toBe("12b");
    expect(newItemId("", [])).toMatch(/^i-[0-9a-f]{8}$/);
  });
});

describe("puan gösterimi", () => {
  const rs = [
    { by: "a", score: 4, date: "2026-10-01" },
    { by: "a", score: 5, date: "2026-11-20" },
    { by: "b", score: 2.5, date: "2026-11-20" },
  ];
  it("kişinin puanı = en son puan", () => expect(latestRating(rs, "a")?.score).toBe(5));
  it("ortalama ve fark", () => {
    expect(average(rs, ["a", "b"])).toBe(3.75);
    expect(average(rs.slice(0, 2), ["a", "b"])).toBe(5);
    expect(spread(rs, ["a", "b"])).toBe(2.5);
  });
  it("trend", () => {
    expect(trend(rs, "a")).toBe("up");
    expect(trend(rs, "b")).toBe(null);
  });
});
