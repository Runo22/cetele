import { describe, expect, it } from "vitest";
import { commitOps } from "../src/data/commit";
import { mockRepo } from "../src/data/mock";
import { applyOps, type Op } from "../src/data/ops";
import { listPath, type ListFile } from "../src/data/types";
import { pickTonight, watchItem, watchlist } from "../src/data/watchlist";
import { loadFixtures } from "./fixtures";
import { validateFiles } from "./validate-helper";

const { meta, lists } = loadFixtures();
const list = watchlist({});
const film = watchItem(list, "Film", "Film", "Komedi", "ada", { ada: "", bora: "" }, "planned");
const series = watchItem(list, "Dizi", "Dizi", "Gizem", "bora", { ada: "", bora: "" }, "watching");
const create: Op = { type: "createList", list: { ...list, createdAt: film.createdAt } };
const path = listPath(list.id);

describe("Film & Dizi Köşemiz", () => {
  it("aynı id ile açılmış normal bir listeyi değiştirmez", () => {
    const other = { ...lists[0]!, id: list.id };
    const fresh = watchlist({ [other.id]: other });
    expect(fresh.id).not.toBe(other.id);
    expect(watchlist({ [other.id]: other, [fresh.id]: fresh })).toBe(fresh);
  });

  it("iki kişinin aynı anda yaptığı ilk eklemeleri birleştirir", async () => {
    const repo = mockRepo({});
    const add = (item: typeof film): Op => ({ type: "addItem", listId: list.id, items: [item] });
    await commitOps(repo, path, null, [create, add(film)], "ada");
    await commitOps(repo, path, null, [create, add(series)], "bora");
    const saved = JSON.parse(repo.read(path)!) as ListFile;
    expect(saved.items).toEqual([film, series]);
    expect(validateFiles(meta, null, [saved])).toEqual([]);
  });

  it("öneriyi yalnızca izleyeceklerimizden seçer", () => {
    const done = { ...film, values: { ...film.values, status: "watched" } };
    expect(pickTonight([series, done])).toBeUndefined();
    expect(pickTonight([series, film, done])).toBe(film);
  });

  it("bölümü, favoriyi, ayrı puan ve yorumları mevcut şemada korur", () => {
    const ids = { listId: list.id, itemId: series.id };
    const target = { ...ids, kind: "item" as const };
    const date = "2026-12-22";
    const saved = applyOps(null, [
      create, { type: "addItem", listId: list.id, items: [series] },
      { type: "patchItem", ...ids, patch: { values: { season: 2, episode: 5, favorite: true } } },
      { type: "rateItem", ...ids, by: "ada", score: 4.5, date },
      { type: "rateItem", ...ids, by: "bora", score: 5, date },
      { type: "setComment", target, by: "ada", text: "Güzel" },
      { type: "setComment", target, by: "bora", text: "Favorim" },
      { type: "patchItem", ...ids, patch: { values: { status: "watched" } } },
    ]) as ListFile;
    expect(saved.items[0]).toMatchObject({
      values: { season: 2, episode: 5, favorite: true, status: "watched", "added-by": "bora" },
      ratings: [{ by: "ada", score: 4.5 }, { by: "bora", score: 5 }],
      comments: { ada: "Güzel", bora: "Favorim" },
    });
    expect(validateFiles(meta, null, [saved])).toEqual([]);
  });
});
