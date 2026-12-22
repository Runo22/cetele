import { describe, expect, it } from "vitest";
import { commitOps } from "../src/data/commit";
import { mockRepo } from "../src/data/mock";
import { applyOps, type Op } from "../src/data/ops";
import { listPath, type ListFile } from "../src/data/types";
import { episodeLabel, firstGroup, nextEpisode, pickTonight, watchGroups, watchItem, watchlist, watchScore } from "../src/data/watchlist";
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

  it("ilk dolu listeyi açar, boşken izleyeceklerden başlar", () => {
    const watched = { ...series, values: { ...series.values, status: "watched" } };
    expect(firstGroup(watchGroups([]))).toBe("planned");
    expect(firstGroup(watchGroups([watched]))).toBe("watched");
    expect(firstGroup(watchGroups([series, watched]))).toBe("watching");
    expect(firstGroup(watchGroups([series, film]))).toBe("planned");
  });

  it("favoriyi mevcut durumundan çıkarmadan sayar ve en son ekleneni başa alır", () => {
    const extra = { ...film, id: "ek", values: { ...film.values, favorite: true } };
    const groups = watchGroups([film, series, extra]);
    expect(groups.favorites).toEqual([extra]);
    expect(groups.planned).toEqual([extra, film]);
    expect(groups.watching).toEqual([series]);
  });

  it("başka öner mevcut yapımı ve izlenmeye başlayanları tekrarlamaz", () => {
    const extra = { ...film, id: "ek" };
    expect(pickTonight([film, series, extra], film.id)).toBe(extra);
    expect(pickTonight([film, series], film.id)).toBeUndefined();
  });

  it("son izlenen bölümü sezon bilgisi olmadan da gösterir", () => {
    expect(episodeLabel(series)).toBe("");
    expect(episodeLabel({ ...series, values: { ...series.values, episode: 12 } })).toBe("12. bölüm");
    expect(episodeLabel({ ...film, values: { ...film.values, season: 2, episode: 5 } })).toBe("");
  });

  it("bölüm değiştiğinde ve silindiğinde kayıtlı sezonu korur", () => {
    const update = (episode: number | null): Op => ({
      type: "patchItem", listId: list.id, itemId: series.id, patch: { values: { episode } },
    });
    const saved = applyOps(null, [
      create, { type: "addItem", listId: list.id, items: [series] },
      { type: "patchItem", listId: list.id, itemId: series.id, patch: { values: { season: 2, episode: 5 } } },
      update(6),
    ]) as ListFile;
    expect(episodeLabel(saved.items[0]!)).toBe("2. sezon · 6. bölüm");
    const cleared = applyOps(saved, [update(null)]) as ListFile;
    expect(episodeLabel(cleared.items[0]!)).toBe("2. sezon");
    expect(nextEpisode(cleared.items[0]!)).toBe(1);
    expect(validateFiles(meta, null, [cleared])).toEqual([]);
  });

  it("bölümü birden başlatır ve sezonu kendiliğinden değiştirmez", () => {
    expect(nextEpisode(series)).toBe(1);
    const progress = { ...series, values: { ...series.values, season: 2, episode: 8 } };
    expect(nextEpisode(progress)).toBe(9);
    expect(progress.values.season).toBe(2);
  });

  it("tek puanı adıyla, iki kişinin son puanlarını ortalamayla gösterir", () => {
    const ratings = [{ by: "ada", score: 4, date: "2026-01-01" }];
    expect(watchScore(film, meta.people)).toBe("");
    expect(watchScore({ ...film, ratings }, meta.people)).toBe("Ada 8/10");
    ratings.push({ by: "ada", score: 4.5, date: "2026-01-02" }, { by: "bora", score: 5, date: "2026-01-02" });
    expect(watchScore({ ...film, ratings }, meta.people)).toBe("Ortalama 9,5/10");
  });
});
