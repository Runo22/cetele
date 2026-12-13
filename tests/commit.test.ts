import { describe, expect, it } from "vitest";
import { commitOps, serialize } from "../src/data/commit";
import { mockRepo } from "../src/data/mock";
import type { Op } from "../src/data/ops";
import { ConflictError } from "../src/data/repo";
import type { ListFile } from "../src/data/types";
import { rawFixtures } from "./fixtures";

const PATH = "lists/kuzey-firini.json";

async function setup() {
  const repo = mockRepo(rawFixtures());
  const f = (await repo.getFile(PATH))!;
  return { repo, base: { sha: f.sha, json: JSON.parse(f.text) as ListFile } };
}

const rate = (by: string, itemId: string, score: number): Op => ({
  type: "rateItem",
  listId: "kuzey-firini",
  itemId,
  by,
  score,
  date: "2026-12-13",
});

describe("commitOps ve çakışma", () => {
  it("tek commit, yeni sha ve 2 boşluklu UTF-8 JSON", async () => {
    const { repo, base } = await setup();
    const res = await commitOps(repo, PATH, base, [rate("ada", "10", 4), rate("ada", "9", 3)], "ada");
    expect(res!.sha).not.toBe(base.sha);
    expect(repo.commits).toEqual([{ path: PATH, message: "chore(data): ada updated kuzey-firini (2 changes)" }]);
    const text = repo.read(PATH)!;
    expect(text).toBe(serialize(res!.json));
    expect(text).toContain('  "title": "Kuzey Fırını Tatlıları"');
    expect(text).toContain("🥐");
  });

  it("çakışmada tazeler, op'ları yeniden uygular; iki kişinin yazdığı da kalır", async () => {
    const { repo, base } = await setup();
    // Diğer kişi bizden önce yazar.
    repo.beforeWrite = (path) => {
      const other = JSON.parse(repo.read(path)!) as ListFile;
      other.items.find((i) => i.id === "10")!.ratings.push({ by: "bora", score: 2, date: "2026-12-13" });
      repo.external(path, serialize(other));
    };
    const res = await commitOps(repo, PATH, base, [rate("ada", "10", 5)], "ada");
    const it = (res!.json as ListFile).items.find((i) => i.id === "10")!;
    expect(it.ratings).toEqual([
      { by: "bora", score: 2, date: "2026-12-13" },
      { by: "ada", score: 5, date: "2026-12-13" },
    ]);
    expect(JSON.parse(repo.read(PATH)!)).toEqual(res!.json);
  });

  it("en fazla 3 kez tekrar dener, sonra hata verir", async () => {
    const { repo, base } = await setup();
    let conflicts = 0;
    repo.putFile = async () => {
      conflicts++;
      throw new ConflictError();
    };
    await expect(commitOps(repo, PATH, base, [rate("ada", "10", 5)], "ada")).rejects.toBeInstanceOf(ConflictError);
    expect(conflicts).toBe(4); // ilk deneme + 3 tekrar
  });

  it("eski sha ile başlasa da (önbellek bayat) tazeleyip yazar", async () => {
    const { repo, base } = await setup();
    repo.external(PATH, serialize({ ...base.json, description: "başka cihazdan" }));
    const res = await commitOps(repo, PATH, base, [rate("bora", "9", 3)], "bora");
    expect((res!.json as ListFile).description).toBe("başka cihazdan");
  });

  it("yeni dosya (createList) ve silme", async () => {
    const { repo, base } = await setup();
    const l: ListFile = { ...base.json, id: "yeni", title: "Yeni", items: [] };
    const created = await commitOps(repo, "lists/yeni.json", null, [{ type: "createList", list: l }], "ada");
    expect(repo.read("lists/yeni.json")).toBe(serialize(created!.json));
    const del = await commitOps(repo, "lists/yeni.json", created, [{ type: "deleteList", listId: "yeni" }], "ada");
    expect(del).toBe(null);
    expect(repo.read("lists/yeni.json")).toBe(null);
  });

  it("değişiklik yoksa commit atmaz", async () => {
    const { repo, base } = await setup();
    await commitOps(repo, PATH, base, [{ type: "deleteItem", listId: "kuzey-firini", itemId: "yok" }], "ada");
    expect(repo.commits).toEqual([]);
  });
});
