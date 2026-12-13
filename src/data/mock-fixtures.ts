// Mock modu için uydurma örnek veri (fixtures/). Gerçek veri buraya asla girmez.

const raw = import.meta.glob("../../fixtures/**/*.json", { query: "?raw", import: "default", eager: true }) as Record<
  string,
  string
>;

export async function mockFiles(): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) out[k.replace("../../fixtures/", "")] = v;
  return out;
}

export async function mockPeople(): Promise<string[]> {
  const meta = JSON.parse((await mockFiles())["meta.json"] ?? "{}") as { people?: { id: string }[] };
  return (meta.people ?? []).map((p) => p.id);
}
