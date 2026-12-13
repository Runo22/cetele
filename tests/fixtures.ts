import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { ActivitiesFile, ListFile, Meta } from "../src/data/types";

const DIR = join(import.meta.dirname, "..", "fixtures");
const read = <T>(p: string): T => JSON.parse(readFileSync(join(DIR, p), "utf8")) as T;

export function loadFixtures() {
  const meta = read<Meta>("meta.json");
  const activities = read<ActivitiesFile>("activities.json");
  const lists = readdirSync(join(DIR, "lists")).map((f) => read<ListFile>(`lists/${f}`));
  return { meta, activities, lists };
}

export function rawFixtures(): Record<string, string> {
  const out: Record<string, string> = {
    "meta.json": readFileSync(join(DIR, "meta.json"), "utf8"),
    "activities.json": readFileSync(join(DIR, "activities.json"), "utf8"),
  };
  for (const f of readdirSync(join(DIR, "lists"))) out[`lists/${f}`] = readFileSync(join(DIR, "lists", f), "utf8");
  return out;
}
