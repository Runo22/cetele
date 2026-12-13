// cetele-data/scripts/validate.mjs kurallarının bellekteki dosyalar için karşılığı.
// Op testleri, üretilen her dosyanın bu kuralları sağladığını kontrol eder.
import type { ActivitiesFile, ListFile, Meta, Rating } from "../src/data/types";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const URLRE = /^https?:\/\/\S+$/;
const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

export function validateFiles(meta: Meta, activities: ActivitiesFile | null, lists: ListFile[]): string[] {
  const errors: string[] = [];
  const err = (f: string, m: string) => errors.push(`${f}: ${m}`);
  const people = new Set(meta.people.map((p) => p.id));
  const categories = new Set(meta.categories.map((c) => c.id));
  const priorities = new Set(meta.priorities.map((p) => p.id));
  const { min, max, step } = meta.rating;
  if (meta.schemaVersion !== 1) err("meta.json", "schemaVersion");
  if (people.size !== 2) err("meta.json", "people tam 2 kişi olmalı");
  for (const c of meta.categories) {
    if (!SLUG.test(c.id)) err("meta.json", `kategori id slug değil: ${c.id}`);
    if (!c.name) err("meta.json", `kategori adı boş: ${c.id}`);
  }
  const ratings = (f: string, w: string, rs: Rating[]) => {
    if (!Array.isArray(rs)) return err(f, `${w}.ratings dizi değil`);
    rs.forEach((r, i) => {
      if (!people.has(r.by)) err(f, `${w}.ratings[${i}].by`);
      if (typeof r.score !== "number" || r.score < min || r.score > max || Math.abs(r.score / step - Math.round(r.score / step)) > 1e-9)
        err(f, `${w}.ratings[${i}].score ${r.score}`);
      if (r.date !== null && !(typeof r.date === "string" && DATE.test(r.date))) err(f, `${w}.ratings[${i}].date`);
    });
  };
  const comments = (f: string, w: string, c: Record<string, string>) => {
    if (!isObj(c)) return err(f, `${w}.comments`);
    for (const k of Object.keys(c)) {
      if (!people.has(k)) err(f, `${w}.comments bilinmeyen kişi ${k}`);
      if (typeof c[k] !== "string") err(f, `${w}.comments.${k} metin değil`);
    }
    for (const p of people) if (!(p in c)) err(f, `${w}.comments.${p} eksik`);
  };
  const link = (f: string, w: string, v: unknown) => {
    if (v && !URLRE.test(String(v))) err(f, `${w} link değil`);
  };

  const listIds = new Set<string>();
  for (const l of lists) {
    const f = `lists/${l.id}.json`;
    if (l.schemaVersion !== 1) err(f, "schemaVersion");
    if (!SLUG.test(l.id)) err(f, "id slug değil");
    if (listIds.has(l.id)) err(f, "tekrarlanan liste id");
    listIds.add(l.id);
    if (!l.title?.trim()) err(f, "title boş");
    if (!isObj(l.place)) err(f, "place");
    else link(f, "place.link", l.place.link);
    if (!isObj(l.settings) || typeof l.settings.ratings !== "boolean" || typeof l.settings.checkbox !== "boolean") err(f, "settings");
    const colIds = new Set<string>();
    for (const c of l.columns) {
      if (!SLUG.test(c.id)) err(f, `sütun id ${c.id}`);
      if (colIds.has(c.id)) err(f, `tekrarlanan sütun ${c.id}`);
      colIds.add(c.id);
      if (!["text", "number", "link", "bool"].includes(c.type)) err(f, `sütun tipi ${c.type}`);
    }
    const itemIds = new Set<string>();
    l.items.forEach((it, i) => {
      const w = `items[${i}](${it.id})`;
      if (!SLUG.test(it.id)) err(f, `${w}.id slug değil`);
      if (itemIds.has(it.id)) err(f, `${w} tekrarlanan id`);
      itemIds.add(it.id);
      if (!it.title?.trim()) err(f, `${w}.title boş`);
      if (typeof it.code !== "string") err(f, `${w}.code`);
      if (!isObj(it.values)) err(f, `${w}.values`);
      else
        for (const [k, v] of Object.entries(it.values)) {
          const col = l.columns.find((c) => c.id === k);
          if (!col) {
            err(f, `${w}.values.${k} tanımsız sütun`);
            continue;
          }
          if (col.type === "number" && v !== null && typeof v !== "number") err(f, `${w}.values.${k} sayı değil`);
          if (col.type === "bool" && typeof v !== "boolean") err(f, `${w}.values.${k} boolean değil`);
          if (col.type === "link") link(f, `${w}.values.${k}`, v);
        }
      if (!Array.isArray(it.photos)) err(f, `${w}.photos`);
      if (typeof it.done !== "boolean") err(f, `${w}.done`);
      ratings(f, w, it.ratings);
      comments(f, w, it.comments);
      if (it.createdAt && !ISO.test(it.createdAt)) err(f, `${w}.createdAt`);
    });
  }

  if (activities) {
    const f = "activities.json";
    const ids = new Set<string>();
    activities.items.forEach((a, i) => {
      const w = `items[${i}](${a.title})`;
      if (!a.id) err(f, `${w}.id boş`);
      if (ids.has(a.id)) err(f, `${w} tekrarlanan id`);
      ids.add(a.id);
      if (!a.title?.trim()) err(f, `${w}.title boş`);
      if (!categories.has(a.category)) err(f, `${w}.category ${a.category}`);
      if (!["planned", "done"].includes(a.status)) err(f, `${w}.status`);
      if (a.priority !== null && !priorities.has(a.priority)) err(f, `${w}.priority`);
      if (a.doneAt !== null && !DATE.test(a.doneAt)) err(f, `${w}.doneAt`);
      if (a.status === "planned" && a.doneAt) err(f, `${w} planned ama doneAt dolu`);
      if (a.listId !== null && !listIds.has(a.listId)) err(f, `${w}.listId yok: ${a.listId}`);
      link(f, `${w}.link`, a.link);
      if (!isObj(a.fields)) err(f, `${w}.fields`);
      ratings(f, w, a.ratings);
      comments(f, w, a.comments);
    });
  }
  return errors;
}
