import { applyOps, commitMessage, type Op } from "./ops";
import { ConflictError, type Repo } from "./repo";
import type { DataFile, PersonId } from "./types";

export interface RemoteFile {
  sha: string;
  json: DataFile;
}

export const serialize = (json: DataFile) => JSON.stringify(json, null, 2) + "\n";

export const MAX_RETRIES = 3;

/**
 * Aynı dosyaya ait op'ları tek commit olarak yazar. Çakışmada dosyayı tazeler,
 * op'ları taze içeriğe yeniden uygular ve en fazla MAX_RETRIES kez tekrar dener.
 * Dönen değer dosyanın yeni uzak hâlidir (silindiyse null).
 */
export async function commitOps(
  repo: Repo,
  path: string,
  base: RemoteFile | null,
  ops: Op[],
  actor: PersonId,
): Promise<RemoteFile | null> {
  const message = commitMessage(ops, actor);
  let cur = base;
  for (let attempt = 0; ; attempt++) {
    const next = applyOps(cur?.json ?? null, ops);
    try {
      if (next === null) {
        if (cur) await repo.deleteFile(path, cur.sha, message);
        return null;
      }
      const text = serialize(next);
      if (cur && serialize(cur.json) === text) return cur; // değişiklik yok
      const { sha } = await repo.putFile(path, text, cur?.sha ?? null, message);
      return { sha, json: next };
    } catch (e) {
      if (!(e instanceof ConflictError) || attempt >= MAX_RETRIES) throw e;
      const fresh = await repo.getFile(path);
      cur = fresh ? { sha: fresh.sha, json: JSON.parse(fresh.text) as DataFile } : null;
    }
  }
}
