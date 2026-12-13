import type { PersonId, Rating } from "./types";

/** Kişinin en son puanı: en yeni tarih; tarih eşit/yoksa dizide sonra gelen. */
export function latestRating(ratings: Rating[], by: PersonId): Rating | null {
  let best: Rating | null = null;
  for (const r of ratings) {
    if (r.by !== by) continue;
    if (!best || (r.date ?? "") >= (best.date ?? "")) best = r;
  }
  return best;
}

export function latestScores(ratings: Rating[], people: PersonId[]): Record<PersonId, number | null> {
  const out: Record<PersonId, number | null> = {};
  for (const p of people) out[p] = latestRating(ratings, p)?.score ?? null;
  return out;
}

/** İki kişinin son puanlarının ortalaması; sadece biri puanladıysa onunki. */
export function average(ratings: Rating[], people: PersonId[]): number | null {
  const s = Object.values(latestScores(ratings, people)).filter((v): v is number => v !== null);
  return s.length ? s.reduce((a, b) => a + b, 0) / s.length : null;
}

/** En çok ayrıştığımız: iki kişi de puanladıysa farkın mutlak değeri. */
export function spread(ratings: Rating[], people: PersonId[]): number | null {
  const s = Object.values(latestScores(ratings, people)).filter((v): v is number => v !== null);
  return s.length >= 2 ? Math.max(...s) - Math.min(...s) : null;
}

export const isTried = (ratings: Rating[]) => ratings.length > 0;

export function lastRatedDate(ratings: Rating[]): string | null {
  let d: string | null = null;
  for (const r of ratings) if (r.date && (!d || r.date > d)) d = r.date;
  return d;
}

/** Puan geçmişinde son puanın bir öncekine göre yönü. */
export function trend(ratings: Rating[], by: PersonId): "up" | "down" | null {
  const mine = ratings
    .map((r, i) => ({ r, i }))
    .filter((x) => x.r.by === by)
    .sort((a, b) => (a.r.date ?? "").localeCompare(b.r.date ?? "") || a.i - b.i);
  if (mine.length < 2) return null;
  const last = mine[mine.length - 1]!.r.score;
  const prev = mine[mine.length - 2]!.r.score;
  return last > prev ? "up" : last < prev ? "down" : null;
}

export const fmtScore = (n: number | null) =>
  n === null ? "–" : n.toLocaleString("tr-TR", { maximumFractionDigits: 2 });
