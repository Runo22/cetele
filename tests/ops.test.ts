import { describe, expect, it } from "vitest";
import { applyOp, applyOps, commitMessage, opPath, type Op } from "../src/data/ops";
import type { ActivitiesFile, Activity, DataFile, Item, ListFile, Meta } from "../src/data/types";
import { loadFixtures } from "./fixtures";
import { validateFiles } from "./validate-helper";

const fx = () => loadFixtures();
const list = (lists: ListFile[], id: string) => lists.find((l) => l.id === id)!;
const item = (l: ListFile, id: string) => l.items.find((i) => i.id === id)!;
const act = (f: ActivitiesFile, id: string) => f.items.find((a) => a.id === id)!;

/** Op'u uygular, girdinin değişmediğini ve sonucun doğrulayıcıdan geçtiğini kontrol eder. */
function run(op: Op, extra: { lists?: ListFile[] } = {}) {
  const { meta, activities, lists: base } = fx();
  const lists = extra.lists ?? base;
  const path = opPath(op);
  const files: Record<string, DataFile | null> = { "meta.json": meta, "activities.json": activities };
  for (const l of lists) files[`lists/${l.id}.json`] = l;
  const before = JSON.stringify(files[path] ?? null);
  const after = applyOp(files[path] ?? null, op);
  expect(JSON.stringify(files[path] ?? null)).toBe(before); // saf
  files[path] = after;
  const outLists = Object.entries(files)
    .filter(([p, f]) => p.startsWith("lists/") && f)
    .map(([, f]) => f as ListFile);
  const errors = validateFiles(files["meta.json"] as Meta, files["activities.json"] as ActivitiesFile, outLists);
  expect(errors).toEqual([]);
  return { after, meta: files["meta.json"] as Meta, acts: files["activities.json"] as ActivitiesFile, lists: outLists };
}

const newItem = (id: string, extra: Partial<Item> = {}): Item => ({
  id,
  code: "",
  title: "Yeni",
  values: {},
  note: "",
  photos: [],
  done: false,
  ratings: [],
  comments: { ada: "", bora: "" },
  createdAt: "2026-12-13T20:30:00+03:00",
  ...extra,
});

const newActivity = (id: string, extra: Partial<Activity> = {}): Activity => ({
  id,
  title: "Deneme",
  category: "mekan",
  status: "planned",
  priority: "olur",
  place: "",
  price: "",
  link: "",
  note: "",
  plannedFor: "",
  doneAt: null,
  listId: null,
  fields: {},
  ratings: [],
  comments: { ada: "", bora: "" },
  createdAt: "2026-12-13T20:30:00+03:00",
  ...extra,
});

describe("applyOp", () => {
  it("rateItem: yeni gün → yeni kayıt, aynı gün → güncelle", () => {
    const op1: Op = { type: "rateItem", listId: "kuzey-firini", itemId: "10", by: "ada", score: 3.5, date: "2026-12-13" };
    const r1 = run(op1);
    expect(item(r1.after as ListFile, "10").ratings).toEqual([{ by: "ada", score: 3.5, date: "2026-12-13" }]);
    const r2 = applyOp(r1.after, { ...op1, score: 4 }) as ListFile;
    expect(item(r2, "10").ratings).toEqual([{ by: "ada", score: 4, date: "2026-12-13" }]);
    const r3 = applyOp(r2, { ...op1, score: 2, date: "2026-12-14" }) as ListFile;
    expect(item(r3, "10").ratings).toHaveLength(2);
  });

  it("rateItem: geçmiş silinmez", () => {
    const { after } = run({ type: "rateItem", listId: "kuzey-firini", itemId: "12", by: "ada", score: 3, date: "2026-12-13" });
    expect(item(after as ListFile, "12").ratings).toHaveLength(4);
  });

  it("rateActivity", () => {
    const { acts } = run({ type: "rateActivity", activityId: "a-4d5e6f70", by: "bora", score: 4.5, date: "2026-12-13" });
    expect(act(acts, "a-4d5e6f70").ratings).toContainEqual({ by: "bora", score: 4.5, date: "2026-12-13" });
  });

  it("setComment item ve aktivite, diğer kişinin yorumu korunur", () => {
    const r = run({ type: "setComment", target: { kind: "item", listId: "kuzey-firini", itemId: "9" }, by: "ada", text: "Güzel 🍰" });
    expect(item(r.after as ListFile, "9").comments).toEqual({ ada: "Güzel 🍰", bora: "Fazla tatlı" });
    const a = run({ type: "setComment", target: { kind: "activity", activityId: "a-2b3c4d5e" }, by: "bora", text: "" });
    expect(act(a.acts, "a-2b3c4d5e").comments).toEqual({ ada: "Fıstıklısı efsane", bora: "" });
  });

  it("patchItem: başlık, kod, done, sütun değerleri (tip çevrimi ve silme)", () => {
    const { after } = run({
      type: "patchItem",
      listId: "kuzey-firini",
      itemId: "10",
      patch: { title: "Limonlu Tart 🍋", code: "10A", values: { fiyat: "82,5" as unknown as number, sicak: true, yok: "x" } },
    });
    const it = item(after as ListFile, "10");
    expect(it.title).toBe("Limonlu Tart 🍋");
    expect(it.code).toBe("10A");
    expect(it.id).toBe("10");
    expect(it.values).toEqual({ fiyat: 82.5, sicak: true });
    const again = applyOp(after, { type: "patchItem", listId: "kuzey-firini", itemId: "10", patch: { values: { fiyat: undefined } } });
    expect(item(again as ListFile, "10").values).toEqual({ sicak: true });
  });

  it("patchActivity: alanlar ve fields", () => {
    const { acts } = run({
      type: "patchActivity",
      activityId: "a-1a2b3c4d",
      patch: { place: "Mutfak", price: "₺", fields: { Süre: null, Kişi: "2" } },
    });
    const a = act(acts, "a-1a2b3c4d");
    expect(a.place).toBe("Mutfak");
    expect(a.fields).toEqual({ Kişi: "2" });
  });

  it("patchActivity: planned iken doneAt yazılmaz", () => {
    const { acts } = run({ type: "patchActivity", activityId: "a-1a2b3c4d", patch: { doneAt: "2026-12-01" } });
    expect(act(acts, "a-1a2b3c4d").doneAt).toBe(null);
  });

  it("addItem: çoklu ekleme ve id çakışması", () => {
    const { after } = run({
      type: "addItem",
      listId: "kuzey-firini",
      items: [newItem("13", { code: "13", values: { fiyat: 50 } }), newItem("12"), newItem("12")],
    });
    const ids = (after as ListFile).items.map((i) => i.id);
    expect(ids.slice(-3)).toEqual(["13", "12-2", "12-3"]);
  });

  it("deleteItem", () => {
    const { after } = run({ type: "deleteItem", listId: "kuzey-firini", itemId: "9" });
    expect((after as ListFile).items.some((i) => i.id === "9")).toBe(false);
  });

  it("createList / deleteList", () => {
    const l = { ...fx().lists[0]!, id: "yeni-liste", title: "Yeni liste", items: [] };
    const r = run({ type: "createList", list: l });
    expect((r.after as ListFile).id).toBe("yeni-liste");
    expect(applyOp(r.after, { type: "createList", list: { ...l, title: "Başka" } })).toBe(r.after);
    expect(applyOp(r.after, { type: "deleteList", listId: "yeni-liste" })).toBe(null);
  });

  it("patchList", () => {
    const { after } = run({
      type: "patchList",
      listId: "kamp-hazirligi",
      patch: { title: "Kamp", place: { city: "Örnekşehir" }, settings: { ratings: true }, tags: ["a"] },
    });
    const l = after as ListFile;
    expect(l.title).toBe("Kamp");
    expect(l.place).toEqual({ name: "", branch: "", city: "Örnekşehir", link: "" });
    expect(l.settings).toEqual({ ratings: true, checkbox: true });
  });

  it("addColumn / patchColumn (tip değişimi) / deleteColumn", () => {
    const a = run({ type: "addColumn", listId: "kuzey-firini", column: { id: "not2", name: "Not", type: "text" } });
    expect((a.after as ListFile).columns.map((c) => c.id)).toContain("not2");
    const p = run({ type: "patchColumn", listId: "kuzey-firini", columnId: "fiyat", patch: { name: "Fiyat (₺)", type: "text" } });
    const pl = p.after as ListFile;
    expect(pl.columns.find((c) => c.id === "fiyat")).toEqual({ id: "fiyat", name: "Fiyat (₺)", type: "text" });
    expect(item(pl, "12").values.fiyat).toBe("85");
    const d = run({ type: "deleteColumn", listId: "kuzey-firini", columnId: "fiyat" });
    const dl = d.after as ListFile;
    expect(dl.columns.some((c) => c.id === "fiyat")).toBe(false);
    expect(dl.items.every((i) => !("fiyat" in i.values))).toBe(true);
  });

  it("addActivity / markDone / markPlanned", () => {
    const a = run({ type: "addActivity", activity: newActivity("a-deadbeef") });
    expect(act(a.acts, "a-deadbeef").status).toBe("planned");
    const d = applyOp(a.acts, { type: "markDone", activityId: "a-deadbeef", doneAt: "2026-12-13" }) as ActivitiesFile;
    expect(act(d, "a-deadbeef")).toMatchObject({ status: "done", doneAt: "2026-12-13" });
    const p = applyOp(d, { type: "markPlanned", activityId: "a-deadbeef" }) as ActivitiesFile;
    expect(act(p, "a-deadbeef")).toMatchObject({ status: "planned", doneAt: null });
  });

  it("listeye bağlama: önce createList, sonra patchActivity listId", () => {
    const { meta, activities, lists } = fx();
    const nl = { ...lists[0]!, id: "yildiz-sinemasi", title: "Yıldız Sineması", items: [] };
    const created = applyOp(null, { type: "createList", list: nl }) as ListFile;
    const acts = applyOp(activities, { type: "patchActivity", activityId: "a-4d5e6f70", patch: { listId: "yildiz-sinemasi" } }) as ActivitiesFile;
    expect(validateFiles(meta, acts, [...lists, created])).toEqual([]);
  });

  it("addCategory", () => {
    const { meta } = run({ type: "addCategory", category: { id: "konser", name: "Konser", emoji: "🎵" } });
    expect(meta.categories.at(-1)).toEqual({ id: "konser", name: "Konser", emoji: "🎵" });
  });

  it("silinmiş item'a gelen op sessizce yok sayılır", () => {
    const { lists } = fx();
    const l = list(lists, "kuzey-firini");
    expect(applyOp(l, { type: "rateItem", listId: l.id, itemId: "yok", by: "ada", score: 3, date: null })).toBe(l);
  });

  it("applyOps sırayla uygular", () => {
    const { lists } = fx();
    const out = applyOps(list(lists, "kamp-hazirligi"), [
      { type: "addItem", listId: "kamp-hazirligi", items: [newItem("i-00000001", { title: "Fener" })] },
      { type: "patchItem", listId: "kamp-hazirligi", itemId: "i-00000001", patch: { done: true } },
    ]) as ListFile;
    expect(item(out, "i-00000001").done).toBe(true);
  });
});

describe("commitMessage", () => {
  it("Conventional Commits, kim yaptığıyla", () => {
    expect(commitMessage([{ type: "rateItem", listId: "ornek", itemId: "265", by: "ada", score: 4.5, date: null }], "ada")).toBe(
      "chore(data): ada rated ornek/265 4.5",
    );
    const add = (id: string): Op => ({ type: "addItem", listId: "soslar", items: [newItem(id)] });
    expect(commitMessage([add("a"), add("b"), add("c")], "bora")).toBe("chore(data): bora added 3 items to soslar");
  });
});
