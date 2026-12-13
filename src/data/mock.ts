import { ConflictError, type Repo, type TreeEntry } from "./repo";

/**
 * Bellekteki sahte repo: sha ve çakışma simülasyonu dahil.
 * Mock modda (npm run dev) ve testlerde kullanılır. Ağ yok, token yok.
 */
export interface MockRepo extends Repo {
  /** Uygulamanın dışından (ör. diğer kişinin telefonundan) yazma simülasyonu. */
  external(path: string, text: string | null): void;
  read(path: string): string | null;
  commits: { path: string; message: string }[];
  /** Bir sonraki putFile'dan hemen önce çalışır (çakışma testleri için). */
  beforeWrite: ((path: string) => void) | null;
}

export function mockRepo(files: Record<string, string>, opts: { latencyMs?: number } = {}): MockRepo {
  let counter = 0;
  let version = 0;
  const store = new Map<string, { sha: string; bytes: Uint8Array }>();
  const enc = new TextEncoder();
  const newSha = () => (++counter).toString(16).padStart(8, "0") + "0".repeat(32);
  const wait = () => new Promise((r) => setTimeout(r, opts.latencyMs ?? 0));

  const write = (path: string, text: string | null) => {
    version++;
    if (text === null) store.delete(path);
    else store.set(path, { sha: newSha(), bytes: enc.encode(text) });
  };
  for (const [p, t] of Object.entries(files)) write(p, t);

  const self: MockRepo = {
    commits: [],
    beforeWrite: null,
    external: write,
    read: (path) => {
      const f = store.get(path);
      return f ? new TextDecoder().decode(f.bytes) : null;
    },

    async tree(etag) {
      await wait();
      const tag = `W/"v${version}"`;
      if (etag === tag) return { notModified: true };
      const entries: TreeEntry[] = [];
      const dirs = new Set<string>();
      for (const [path, f] of store) {
        entries.push({ path, sha: f.sha, type: "blob" });
        const parts = path.split("/");
        for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join("/"));
      }
      for (const d of dirs) entries.push({ path: d, sha: "tree", type: "tree" });
      return { notModified: false, etag: tag, entries };
    },

    async blob(sha) {
      await wait();
      for (const f of store.values()) if (f.sha === sha) return f.bytes;
      throw new Error("blob yok");
    },

    async getFile(path) {
      await wait();
      const f = store.get(path);
      return f ? { sha: f.sha, text: new TextDecoder().decode(f.bytes) } : null;
    },

    async putFile(path, text, sha, message) {
      await wait();
      const hook = self.beforeWrite;
      self.beforeWrite = null;
      hook?.(path);
      const cur = store.get(path);
      if ((cur?.sha ?? null) !== sha) throw new ConflictError();
      write(path, text);
      self.commits.push({ path, message });
      return { sha: store.get(path)!.sha };
    },

    async deleteFile(path, sha, message) {
      await wait();
      const cur = store.get(path);
      if (!cur) return;
      if (cur.sha !== sha) throw new ConflictError();
      write(path, null);
      self.commits.push({ path, message });
    },
  };
  return self;
}
