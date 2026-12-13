// cetele-data şemasının birebir karşılığı. Tek doğruluk kaynağı: cetele-data/CLAUDE.md

export type PersonId = string;

export interface Person {
  id: PersonId;
  name: string;
}

export interface Category {
  id: string;
  name: string;
  emoji: string;
}

export interface Priority {
  id: string;
  name: string;
}

export interface Meta {
  schemaVersion: 1;
  people: Person[];
  categories: Category[];
  priorities: Priority[];
  rating: { min: number; max: number; step: number };
}

export interface Rating {
  by: PersonId;
  score: number;
  date: string | null;
}

export type Comments = Record<PersonId, string>;

export type ActivityStatus = "planned" | "done";
export type Price = "" | "₺" | "₺₺" | "₺₺₺" | "₺₺₺₺";

export interface Activity {
  id: string;
  title: string;
  category: string;
  status: ActivityStatus;
  priority: string | null;
  place: string;
  price: Price;
  link: string;
  note: string;
  plannedFor: string;
  doneAt: string | null;
  listId: string | null;
  fields: Record<string, string>;
  ratings: Rating[];
  comments: Comments;
  createdAt: string;
}

export interface ActivitiesFile {
  schemaVersion: 1;
  items: Activity[];
}

export type ColumnType = "text" | "number" | "link" | "bool";

export interface Column {
  id: string;
  name: string;
  type: ColumnType;
}

export type CellValue = string | number | boolean | null;

export interface Item {
  id: string;
  code: string;
  title: string;
  values: Record<string, CellValue>;
  note: string;
  photos: string[];
  done: boolean;
  ratings: Rating[];
  comments: Comments;
  createdAt: string;
}

export interface Place {
  name: string;
  branch: string;
  city: string;
  link: string;
}

export interface ListFile {
  schemaVersion: 1;
  id: string;
  title: string;
  emoji: string;
  description: string;
  place: Place;
  tags: string[];
  settings: { ratings: boolean; checkbox: boolean };
  columns: Column[];
  items: Item[];
  createdAt: string;
}

export type DataFile = Meta | ActivitiesFile | ListFile;

export const META_PATH = "meta.json";
export const ACTIVITIES_PATH = "activities.json";
export const listPath = (id: string) => `lists/${id}.json`;
export const listIdFromPath = (path: string): string | null => {
  const m = /^lists\/([^/]+)\.json$/.exec(path);
  return m ? m[1]! : null;
};
