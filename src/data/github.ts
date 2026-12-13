import { config, committer } from "../config";
import { b64ToBytes, b64ToUtf8, utf8ToB64 } from "./b64";
import { AuthError, ConflictError, HttpError, type Repo, type TreeResult } from "./repo";

const API = "https://api.github.com";

/**
 * GitHub REST API istemcisi. Token sadece bu kapanışta, bellekte durur;
 * hata mesajlarına, log'a ya da URL'ye asla yazılmaz.
 */
export function githubRepo(token: string): Repo {
  const base = `${API}/repos/${config.owner}/${config.repo}`;

  async function req(path: string, init: RequestInit = {}, extra: Record<string, string> = {}): Promise<Response> {
    const res = await fetch(base + path, {
      ...init,
      cache: "no-store",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...extra,
      },
    });
    if (res.status === 401) throw new AuthError(res.status);
    return res;
  }

  async function fail(res: Response, what: string): Promise<never> {
    if (res.status === 429 || (res.status === 403 && (res.headers.get("x-ratelimit-remaining") === "0" || res.headers.has("retry-after"))))
      throw new HttpError(res.status, "GitHub istek sınırı doldu, biraz sonra tekrar denenecek");
    if (res.status === 403 || res.status === 404) throw new AuthError(res.status);
    throw new HttpError(res.status, `${what} başarısız (HTTP ${res.status})`);
  }

  const enc = (p: string) => p.split("/").map(encodeURIComponent).join("/");

  return {
    async tree(etag): Promise<TreeResult> {
      const res = await req(`/git/trees/${config.branch}?recursive=1`, {}, etag ? { "If-None-Match": etag } : {});
      if (res.status === 304) return { notModified: true };
      if (!res.ok) return fail(res, "Dosya listesi");
      const body = (await res.json()) as { tree: { path: string; sha: string; type: "blob" | "tree" | "commit" }[] };
      return {
        notModified: false,
        etag: res.headers.get("etag"),
        entries: body.tree.map(({ path, sha, type }) => ({ path, sha, type })),
      };
    },

    async blob(sha) {
      const res = await req(`/git/blobs/${sha}`);
      if (!res.ok) return fail(res, "Dosya");
      const body = (await res.json()) as { content: string; encoding: string };
      return b64ToBytes(body.content);
    },

    async getFile(path) {
      const res = await req(`/contents/${enc(path)}?ref=${config.branch}`);
      if (res.status === 404) return null;
      if (!res.ok) return fail(res, "Dosya");
      const body = (await res.json()) as { sha: string; content: string };
      return { sha: body.sha, text: b64ToUtf8(body.content) };
    },

    async putFile(path, text, sha, message) {
      const res = await req(`/contents/${enc(path)}`, {
        method: "PUT",
        body: JSON.stringify({
          message,
          content: utf8ToB64(text),
          branch: config.branch,
          committer,
          author: committer,
          ...(sha ? { sha } : {}),
        }),
      });
      if (res.status === 409 || res.status === 422) throw new ConflictError();
      if (!res.ok) return fail(res, "Kaydetme");
      const body = (await res.json()) as { content: { sha: string } };
      return { sha: body.content.sha };
    },

    async deleteFile(path, sha, message) {
      const res = await req(`/contents/${enc(path)}`, {
        method: "DELETE",
        body: JSON.stringify({ message, sha, branch: config.branch, committer, author: committer }),
      });
      if (res.status === 409 || res.status === 422) throw new ConflictError();
      if (res.status === 404) return; // zaten silinmiş
      if (!res.ok) return fail(res, "Silme");
    },
  };
}
