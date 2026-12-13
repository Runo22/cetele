import type { AppState } from "../data/store";
import type { Person } from "../data/types";

/** Kişiler private meta.json'dan gelir; uygulama kodunda isim yok. */
export function peopleOf(s: AppState): Person[] {
  const people = s.meta?.people ?? [];
  if (s.person && !people.some((p) => p.id === s.person)) return [...people, { id: s.person, name: s.person }];
  return people;
}

export function emptyComments(people: Person[]): Record<string, string> {
  return Object.fromEntries(people.map((p) => [p.id, ""]));
}
