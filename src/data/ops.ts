import type {
  ActivitiesFile,
  Activity,
  CellValue,
  Category,
  Column,
  ColumnType,
  DataFile,
  Item,
  ListFile,
  Meta,
  PersonId,
  Place,
  Price,
} from "./types";
import { ACTIVITIES_PATH, META_PATH, listPath } from "./types";
import { uniqueId } from "./ids";

// Her değişiklik semantik bir Op'tur. applyOp saf bir fonksiyondur: aynı dosyaya
// aynı op'u uygulamak her zaman aynı sonucu verir. Çakışmada op'lar taze içeriğe
// yeniden uygulanır, böylece iki kişinin aynı anda yazdıkları kaybolmaz.

export type Target = { kind: "item"; listId: string; itemId: string } | { kind: "activity"; activityId: string };

export type ItemPatch = Partial<Pick<Item, "title" | "code" | "note" | "done" | "photos">> & {
  /** undefined → sütun değerini sil */
  values?: Record<string, CellValue | undefined>;
};

export type ActivityPatch = Partial<
  Pick<Activity, "title" | "category" | "priority" | "place" | "link" | "note" | "plannedFor" | "listId">
> & {
  price?: Price;
  doneAt?: string;
  /** null → alanı sil */
  fields?: Record<string, string | null>;
};

export type ListPatch = Partial<Pick<ListFile, "title" | "emoji" | "description" | "tags">> & {
  place?: Partial<Place>;
  settings?: Partial<ListFile["settings"]>;
};

export type Op =
  | { type: "rateItem"; listId: string; itemId: string; by: PersonId; score: number; date: string | null }
  | { type: "rateActivity"; activityId: string; by: PersonId; score: number; date: string | null }
  | { type: "setComment"; target: Target; by: PersonId; text: string }
  | { type: "patchItem"; listId: string; itemId: string; patch: ItemPatch }
  | { type: "patchActivity"; activityId: string; patch: ActivityPatch }
  | { type: "addItem"; listId: string; items: Item[] }
  | { type: "deleteItem"; listId: string; itemId: string }
  | { type: "createList"; list: ListFile }
  | { type: "patchList"; listId: string; patch: ListPatch }
  | { type: "deleteList"; listId: string }
  | { type: "addColumn"; listId: string; column: Column }
  | { type: "patchColumn"; listId: string; columnId: string; patch: { name?: string; type?: ColumnType } }
  | { type: "deleteColumn"; listId: string; columnId: string }
  | { type: "addActivity"; activity: Activity }
  | { type: "markDone"; activityId: string; doneAt: string }
  | { type: "markPlanned"; activityId: string }
  | { type: "addCategory"; category: Category };

/** Op'un yazdığı dosya. */
export function opPath(op: Op): string {
  switch (op.type) {
    case "rateItem":
    case "patchItem":
    case "addItem":
    case "deleteItem":
    case "patchList":
    case "deleteList":
    case "addColumn":
    case "patchColumn":
    case "deleteColumn":
      return listPath(op.listId);
    case "createList":
      return listPath(op.list.id);
    case "setComment":
      return op.target.kind === "item" ? listPath(op.target.listId) : ACTIVITIES_PATH;
    case "rateActivity":
    case "patchActivity":
    case "addActivity":
    case "markDone":
    case "markPlanned":
      return ACTIVITIES_PATH;
    case "addCategory":
      return META_PATH;
  }
}

const clone = <T>(v: T): T => structuredClone(v);

/** Puan kuralı: aynı kişi aynı gün tekrar puanlarsa o günün kaydı güncellenir, yoksa eklenir. */
function rate<T extends { ratings: Item["ratings"] }>(x: T, by: PersonId, score: number, date: string | null): T {
  const ratings = [...x.ratings];
  const i = date === null ? -1 : ratings.findIndex((r) => r.by === by && r.date === date);
  if (i >= 0) ratings[i] = { by, score, date };
  else ratings.push({ by, score, date });
  return { ...x, ratings };
}

function mapItem(list: ListFile, itemId: string, f: (it: Item) => Item): ListFile {
  if (!list.items.some((it) => it.id === itemId)) return list; // başka cihazda silinmiş
  return { ...list, items: list.items.map((it) => (it.id === itemId ? f(it) : it)) };
}

function mapActivity(file: ActivitiesFile, id: string, f: (a: Activity) => Activity): ActivitiesFile {
  if (!file.items.some((a) => a.id === id)) return file;
  return { ...file, items: file.items.map((a) => (a.id === id ? f(a) : a)) };
}

function coerce(v: CellValue | undefined, type: ColumnType): CellValue | undefined {
  if (v === undefined || v === null) return v;
  switch (type) {
    case "number": {
      if (typeof v === "number") return v;
      const n = Number(String(v).replace(",", "."));
      return String(v).trim() === "" || Number.isNaN(n) ? null : n;
    }
    case "bool":
      return typeof v === "boolean" ? v : v === "true" || v === 1;
    case "link": {
      const s = String(v).trim();
      return /^https?:\/\/\S+$/.test(s) ? s : s === "" ? "" : undefined;
    }
    case "text":
      return String(v);
  }
}

/**
 * Op'u dosya içeriğine uygular ve yeni içeriği döndürür. Girdiyi değiştirmez.
 * `null` dosyanın olmadığı (ya da silineceği) anlamına gelir.
 */
export function applyOp(file: DataFile | null, op: Op): DataFile | null {
  switch (op.type) {
    case "createList":
      // Aynı id ile zaten varsa (başka cihaz açtıysa) dokunma.
      return file ?? clone(op.list);

    case "addCategory": {
      const meta = file as Meta | null;
      if (!meta) return file;
      if (meta.categories.some((c) => c.id === op.category.id)) return meta;
      return { ...meta, categories: [...meta.categories, clone(op.category)] };
    }

    case "addActivity": {
      const f = (file as ActivitiesFile | null) ?? { schemaVersion: 1, items: [] };
      if (f.items.some((a) => a.id === op.activity.id)) return f;
      return { ...f, items: [...f.items, clone(op.activity)] };
    }

    case "rateActivity":
    case "patchActivity":
    case "markDone":
    case "markPlanned": {
      const f = file as ActivitiesFile | null;
      if (!f) return file;
      return mapActivity(f, op.activityId, (a) => {
        switch (op.type) {
          case "rateActivity":
            return rate(a, op.by, op.score, op.date);
          case "markDone":
            return { ...a, status: "done", doneAt: op.doneAt };
          case "markPlanned":
            return { ...a, status: "planned", doneAt: null };
          case "patchActivity": {
            const { fields, doneAt, ...rest } = op.patch;
            const next: Activity = { ...a, ...rest };
            if (doneAt !== undefined && a.status === "done") next.doneAt = doneAt;
            if (fields) {
              const nf = { ...a.fields };
              for (const [k, v] of Object.entries(fields)) {
                if (v === null) delete nf[k];
                else nf[k] = v;
              }
              next.fields = nf;
            }
            return next;
          }
        }
      });
    }

    case "setComment": {
      const t = op.target;
      const set = <T extends { comments: Record<string, string> }>(x: T): T => ({
        ...x,
        comments: { ...x.comments, [op.by]: op.text },
      });
      if (t.kind === "activity") {
        const f = file as ActivitiesFile | null;
        return f ? mapActivity(f, t.activityId, set) : file;
      }
      const l = file as ListFile | null;
      return l ? mapItem(l, t.itemId, set) : file;
    }

    case "deleteList":
      return null;

    default:
      break;
  }

  // Geri kalanlar liste dosyası üzerinde çalışır.
  const list = file as ListFile | null;
  if (!list) return file;

  switch (op.type) {
    case "rateItem":
      return mapItem(list, op.itemId, (it) => rate(it, op.by, op.score, op.date));

    case "patchItem":
      return mapItem(list, op.itemId, (it) => {
        const { values, ...rest } = op.patch;
        const next: Item = { ...it, ...rest };
        if (values) {
          const nv = { ...it.values };
          for (const [k, v] of Object.entries(values)) {
            const col = list.columns.find((c) => c.id === k);
            if (!col) continue; // sütun silinmiş
            const c = coerce(v, col.type);
            if (c === undefined) delete nv[k];
            else nv[k] = c;
          }
          next.values = nv;
        }
        return next;
      });

    case "addItem": {
      const taken = new Set(list.items.map((it) => it.id));
      const added = op.items.map((it) => {
        // Başka cihaz aynı id'yi eklemişse çakışmayı -2, -3 ile çöz.
        const id = uniqueId(it.id, taken);
        taken.add(id);
        const values: Record<string, CellValue> = {};
        for (const [k, v] of Object.entries(it.values)) {
          const col = list.columns.find((c) => c.id === k);
          const c = col ? coerce(v, col.type) : undefined;
          if (c !== undefined) values[k] = c;
        }
        return { ...clone(it), id, values };
      });
      return { ...list, items: [...list.items, ...added] };
    }

    case "deleteItem":
      return { ...list, items: list.items.filter((it) => it.id !== op.itemId) };

    case "patchList": {
      const { place, settings, ...rest } = op.patch;
      return {
        ...list,
        ...rest,
        place: place ? { ...list.place, ...place } : list.place,
        settings: settings ? { ...list.settings, ...settings } : list.settings,
      };
    }

    case "addColumn":
      if (list.columns.some((c) => c.id === op.column.id)) return list;
      return { ...list, columns: [...list.columns, clone(op.column)] };

    case "patchColumn": {
      const col = list.columns.find((c) => c.id === op.columnId);
      if (!col) return list;
      const nextCol = { ...col, ...op.patch };
      const columns = list.columns.map((c) => (c.id === op.columnId ? nextCol : c));
      if (!op.patch.type || op.patch.type === col.type) return { ...list, columns };
      // Tip değişince değerleri yeni tipe çevir; çevrilemeyenleri sil.
      const items = list.items.map((it) => {
        if (!(op.columnId in it.values)) return it;
        const values = { ...it.values };
        const v = values[op.columnId];
        const c = coerce(nextCol.type === "bool" ? v : v === null ? null : String(v), nextCol.type);
        if (c === undefined) delete values[op.columnId];
        else values[op.columnId] = c;
        return { ...it, values };
      });
      return { ...list, columns, items };
    }

    case "deleteColumn":
      return {
        ...list,
        columns: list.columns.filter((c) => c.id !== op.columnId),
        items: list.items.map((it) => {
          if (!(op.columnId in it.values)) return it;
          const values = { ...it.values };
          delete values[op.columnId];
          return { ...it, values };
        }),
      };
  }
  return list;
}

export function applyOps(file: DataFile | null, ops: Op[]): DataFile | null {
  return ops.reduce<DataFile | null>((f, op) => applyOp(f, op), file);
}

/** Kim yaptığıyla birlikte Conventional Commits mesajı. */
export function commitMessage(ops: Op[], actor: PersonId): string {
  const first = ops[0];
  if (!first) return `chore(data): ${actor} updated data`;
  const where = (op: Op): string => {
    switch (op.type) {
      case "rateItem":
      case "patchItem":
      case "deleteItem":
        return `${op.listId}/${op.itemId}`;
      case "setComment":
        return op.target.kind === "item" ? `${op.target.listId}/${op.target.itemId}` : op.target.activityId;
      case "rateActivity":
      case "patchActivity":
      case "markDone":
      case "markPlanned":
        return op.activityId;
      case "addItem":
      case "patchList":
      case "deleteList":
      case "addColumn":
      case "patchColumn":
      case "deleteColumn":
        return op.listId;
      case "createList":
        return op.list.id;
      case "addActivity":
        return op.activity.id;
      case "addCategory":
        return op.category.id;
    }
  };
  const one = (op: Op): string => {
    switch (op.type) {
      case "rateItem":
      case "rateActivity":
        return `rated ${where(op)} ${op.score}`;
      case "setComment":
        return `commented on ${where(op)}`;
      case "addItem":
        return op.items.length === 1
          ? `added ${op.items[0]!.id} to ${op.listId}`
          : `added ${op.items.length} items to ${op.listId}`;
      case "deleteItem":
        return `deleted ${where(op)}`;
      case "createList":
        return `created list ${op.list.id}`;
      case "deleteList":
        return `deleted list ${op.listId}`;
      case "addColumn":
        return `added column ${op.column.id} to ${op.listId}`;
      case "deleteColumn":
        return `deleted column ${op.columnId} from ${op.listId}`;
      case "addActivity":
        return `added ${op.activity.id} to activities`;
      case "markDone":
        return `marked ${op.activityId} done`;
      case "markPlanned":
        return `marked ${op.activityId} planned`;
      case "addCategory":
        return `added category ${op.category.id}`;
      default:
        return `updated ${where(op)}`;
    }
  };
  if (ops.length === 1) return `chore(data): ${actor} ${one(first)}`;
  if (ops.every((o) => o.type === "addItem")) {
    const n = ops.reduce((s, o) => s + (o.type === "addItem" ? o.items.length : 0), 0);
    return `chore(data): ${actor} added ${n} items to ${(first as { listId: string }).listId}`;
  }
  const path = opPath(first).replace(/^lists\//, "").replace(/\.json$/, "");
  return `chore(data): ${actor} updated ${path} (${ops.length} changes)`;
}
