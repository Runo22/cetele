import { newItemId, nowIso, uniqueId } from "./ids";
import type { Item, ListFile, PersonId } from "./types";

const ID = "cetele-sinema";
const TAG = "film-dizi-v1";

export type WatchStatus = "planned" | "watching" | "watched";
export const statuses: { value: WatchStatus; label: string }[] = [
  { value: "planned", label: "İzleyeceklerimiz" },
  { value: "watching", label: "İzliyoruz" },
  { value: "watched", label: "İzlediklerimiz" },
];

// Sanal liste ancak ilk eklemede kaydedilir. Aynı adlı normal listelere dokunma.
export function watchlist(lists: Record<string, ListFile>): ListFile {
  const existing = Object.values(lists).find((l) => l.id.startsWith(ID) && l.tags.includes(TAG));
  return existing ?? {
    schemaVersion: 1, id: uniqueId(ID, Object.keys(lists)), title: "Film & Dizi Köşemiz",
    emoji: "🎬", description: "", tags: [TAG], createdAt: "",
    place: { name: "", branch: "", city: "", link: "" },
    settings: { ratings: true, checkbox: false },
    columns: [
      { id: "kind", name: "Film / Dizi", type: "text" },
      { id: "genre", name: "Tür", type: "text" },
      { id: "added-by", name: "Ekleyen", type: "text" },
      { id: "status", name: "Durum", type: "text" },
      { id: "season", name: "Sezon", type: "number" },
      { id: "episode", name: "Bölüm", type: "number" },
      { id: "favorite", name: "Favori", type: "bool" },
    ],
    items: [],
  };
}

export function watchItem(list: ListFile, title: string, kind: string, genre: string, by: PersonId,
  comments: Item["comments"], status: WatchStatus): Item {
  return {
    id: newItemId("", list.items.map((it) => it.id)), title: title.trim(), code: "", createdAt: nowIso(),
    note: "", photos: [], done: false, ratings: [], comments,
    values: { kind, genre: genre.trim(), "added-by": by, status, favorite: false },
  };
}

export function pickTonight(items: Item[]): Item | undefined {
  const planned = items.filter((it) => it.values.status === "planned");
  return planned[Math.floor(Math.random() * planned.length)];
}
