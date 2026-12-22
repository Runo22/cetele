import { newItemId, nowIso, uniqueId } from "./ids";
import { average, fmtScore, latestRating } from "./ratings";
import type { Item, ListFile, Person, PersonId } from "./types";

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

export function pickTonight(items: Item[], skipId?: string): Item | undefined {
  const planned = items.filter((it) => watchStatus(it) === "planned" && it.id !== skipId);
  return planned[Math.floor(Math.random() * planned.length)];
}

export type WatchFilter = WatchStatus | "favorites";

export function watchGroups(items: Item[]): Record<WatchFilter, Item[]> {
  const groups: Record<WatchFilter, Item[]> = { planned: [], watching: [], watched: [], favorites: [] };
  for (const it of [...items].reverse()) {
    groups[watchStatus(it)].push(it);
    if (it.values.favorite === true) groups.favorites.push(it);
  }
  return groups;
}

export function watchStatus(it: Item): WatchStatus {
  const status = it.values.status;
  return status === "watching" || status === "watched" ? status : "planned";
}

export function firstGroup(groups: ReturnType<typeof watchGroups>): WatchStatus {
  return statuses.find(({ value }) => groups[value].length)?.value ?? "planned";
}

export function watchScore(it: Item, people: Person[]): string {
  const rated = people.filter((p) => latestRating(it.ratings, p.id));
  const score = average(it.ratings, rated.map((p) => p.id));
  if (score === null) return "";
  return (rated.length === 1 ? rated[0]!.name : "Ortalama") + " " + fmtScore(score * 2) + "/10";
}

function positiveNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export function episodeLabel(it: Item): string {
  const { kind, season, episode } = it.values;
  if (kind !== "Dizi") return "";
  return [
    positiveNumber(season) && season + ". sezon",
    positiveNumber(episode) && episode + ". bölüm",
  ].filter(Boolean).join(" · ");
}

export function nextEpisode(it: Item) {
  const current = it.values.episode;
  return positiveNumber(current) ? current + 1 : 1;
}
