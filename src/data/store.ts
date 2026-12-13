import { useEffect, useState } from "preact/hooks";
import { WrongPasswordError, decryptToken, unlockVault, type Vault } from "../crypto/vault.js";
import { commitOps, type RemoteFile } from "./commit";
import { githubRepo } from "./github";
import { idb } from "./idb";
import { applyOps, opPath, type Op } from "./ops";
import { AuthError, isNetworkError, type Repo } from "./repo";
import type { ActivitiesFile, DataFile, ListFile, Meta, PersonId } from "./types";
import { ACTIVITIES_PATH, META_PATH, listIdFromPath } from "./types";

// Uygulama durumu: uzak dosyalar (son bilinen sunucu hâli) + bekleyen op kuyruğu.
// Ekranda görünen veri = uzak dosya üzerine sıradaki op'ların uygulanmış hâli (iyimser).

interface QueuedOp {
  key: number;
  op: Op;
  actor: PersonId;
  path: string;
}

export type SyncStatus = "saved" | "pending" | "saving" | "error" | "offline";

export interface AppState {
  phase: "boot" | "setup" | "locked" | "ready";
  person: PersonId | null;
  meta: Meta | null;
  activities: ActivitiesFile;
  lists: Record<string, ListFile>;
  /** Listenin uzak dosyasının son değiştiği sıra (son değişene göre sıralama için). */
  loaded: boolean;
  sync: { status: SyncStatus; error: string | null; pending: number; refreshing: boolean };
}

const DEBOUNCE_MS = 1500;
const EMPTY_ACTS: ActivitiesFile = { schemaVersion: 1, items: [] };

let state: AppState = {
  phase: "boot",
  person: null,
  meta: null,
  activities: EMPTY_ACTS,
  lists: {},
  loaded: false,
  sync: { status: "saved", error: null, pending: 0, refreshing: false },
};

const listeners = new Set<() => void>();
const remote = new Map<string, RemoteFile>();
const photoShas = new Map<string, string>();
let queue: QueuedOp[] = [];
const inFlight = new Set<number>();
let repo: Repo | null = null;
let vault: Vault | null = null;
let flushTimer: ReturnType<typeof setTimeout> | undefined;
let busy: Promise<unknown> = Promise.resolve();

function set(patch: Partial<AppState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

function setSync(patch: Partial<AppState["sync"]>) {
  set({ sync: { ...state.sync, pending: queue.length, ...patch } });
}

/** Aynı anda tek bir senkron işlemi (okuma ya da yazma) çalışsın. */
function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const run = busy.then(fn, fn);
  busy = run.catch(() => undefined);
  return run;
}

export function getState() {
  return state;
}

export function useApp(): AppState {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return state;
}

// ---------- görünüm ----------

function recompute() {
  const paths = new Set<string>([...remote.keys(), ...queue.map((q) => q.path)]);
  const view = new Map<string, DataFile | null>();
  for (const p of paths) {
    const ops = queue.filter((q) => q.path === p).map((q) => q.op);
    view.set(p, applyOps(remote.get(p)?.json ?? null, ops));
  }
  const lists: Record<string, ListFile> = {};
  for (const [p, f] of view) {
    const id = listIdFromPath(p);
    if (id && f) lists[id] = f as ListFile;
  }
  set({
    meta: (view.get(META_PATH) as Meta | null) ?? null,
    activities: (view.get(ACTIVITIES_PATH) as ActivitiesFile | null) ?? EMPTY_ACTS,
    lists,
    sync: { ...state.sync, pending: queue.length },
  });
}

// ---------- açılış ve giriş ----------

async function loadCache() {
  for (const [k, v] of await idb.entries<RemoteFile>("files")) remote.set(String(k), v);
  const shas = await idb.get<[string, string][]>("kv", "photoShas");
  for (const [p, s] of shas ?? []) photoShas.set(p, s);
  queue = (await idb.entries<Omit<QueuedOp, "key">>("queue")).map(([k, v]) => ({ ...v, key: Number(k) }));
  recompute();
}

async function fetchVault(): Promise<Vault | null> {
  // Sorgu parametresi, CDN'de önbelleğe alınmış eski bir 404'ün takılı kalmasını önler.
  const res = await fetch(`${import.meta.env.BASE_URL}vault.json?t=${Date.now()}`, { cache: "no-store" });
  if (res.status === 404) return null;
  if (!res.ok) throw new TypeError("vault alınamadı");
  return (await res.json()) as Vault;
}

async function startMock(person: PersonId) {
  const { mockFiles } = await import("./mock-fixtures");
  const { mockRepo } = await import("./mock");
  // Sahte repo her açılışta baştan kurulur; eski önbellek karışmasın.
  remote.clear();
  queue = [];
  await Promise.all([idb.clear("files"), idb.clear("queue"), idb.del("kv", "treeEtag")]).catch(() => undefined);
  recompute();
  repo = mockRepo(await mockFiles(), { latencyMs: 300 });
  set({ phase: "ready", person });
  void refresh();
}

export async function boot() {
  try {
    await loadCache();
  } catch {
    // IndexedDB yoksa (ör. gizli sekme) önbelleksiz devam.
  }
  const auth = await idb.get<{ person: PersonId; dek?: CryptoKey }>("kv", "auth").catch(() => undefined);

  if (import.meta.env.DEV && import.meta.env.VITE_MOCK === "1") {
    if (auth) await startMock(auth.person);
    else set({ phase: "locked" });
    return;
  }

  try {
    vault = await fetchVault();
  } catch {
    // Çevrimdışı: giriş yapılmışsa önbellekle aç, ağ gelince tekrar dene.
    if (auth?.dek) {
      set({ phase: "ready", person: auth.person });
      setSync({ status: "offline" });
      window.addEventListener("online", () => void boot(), { once: true });
    } else set({ phase: "locked" });
    return;
  }
  if (!vault) return set({ phase: "setup" });
  if (!auth?.dek) return set({ phase: "locked" });

  try {
    const token = await decryptToken(vault, auth.dek);
    repo = githubRepo(token);
    set({ phase: "ready", person: auth.person });
    void refresh().then(() => scheduleFlush(0));
  } catch (e) {
    if (e instanceof WrongPasswordError) {
      // vault.json değişmiş (rotasyon): saklanan anahtar artık çözemiyor.
      await wipe();
      set({ phase: "locked" });
    } else throw e;
  }
}

export type LoginError = "wrong" | "mismatch" | "network" | "setup";

export async function login(username: string, password: string): Promise<LoginError | null> {
  const user = username.trim().toLocaleLowerCase("tr");
  if (import.meta.env.DEV && import.meta.env.VITE_MOCK === "1") {
    const { mockPeople } = await import("./mock-fixtures");
    const people = await mockPeople();
    if (!people.includes(user)) return "mismatch";
    await idb.set("kv", "auth", { person: user }).catch(() => undefined);
    await startMock(user);
    return null;
  }
  try {
    vault ??= await fetchVault();
  } catch {
    return "network";
  }
  if (!vault) return "setup";
  let unlocked: { id: string; dek: CryptoKey };
  try {
    unlocked = await unlockVault(vault, password);
  } catch (e) {
    if (e instanceof WrongPasswordError) return "wrong";
    throw e;
  }
  if (unlocked.id !== user) return "mismatch";
  const token = await decryptToken(vault, unlocked.dek);
  // Önceki kişinin önbelleği ve kuyruğu kalmasın.
  if (state.person && state.person !== unlocked.id) await wipe();
  await idb.set("kv", "auth", { person: unlocked.id, dek: unlocked.dek }).catch(() => undefined);
  repo = githubRepo(token);
  set({ phase: "ready", person: unlocked.id });
  void refresh().then(() => scheduleFlush(0));
  return null;
}

async function wipe() {
  clearTimeout(flushTimer);
  queue = [];
  remote.clear();
  photoShas.clear();
  for (const u of photoUrls.values()) URL.revokeObjectURL(u);
  photoUrls.clear();
  await idb.clearAll().catch(() => undefined);
  set({ loaded: false });
  recompute();
}

export async function logout() {
  repo = null;
  await wipe();
  set({ phase: "locked", person: null });
}

function lockOut() {
  // Token iptal edilmiş ya da erişim kalkmış: acil durum anahtarı.
  repo = null;
  setSync({ status: "error", error: "Erişim reddedildi. Token iptal edilmiş olabilir; tekrar giriş yap." });
  void idb.del("kv", "auth").catch(() => undefined);
  set({ phase: "locked" });
}

// ---------- okuma ----------

const isDataPath = (p: string) => p === META_PATH || p === ACTIVITIES_PATH || listIdFromPath(p) !== null;

export function refresh(): Promise<void> {
  return exclusive(async () => {
    if (!repo) return;
    setSync({ refreshing: true });
    try {
      const etag = (await idb.get<string>("kv", "treeEtag").catch(() => undefined)) ?? null;
      const r = await repo.tree(remote.size ? etag : null);
      if (!r.notModified) {
        const seen = new Set<string>();
        photoShas.clear();
        for (const e of r.entries) {
          if (e.type !== "blob") continue;
          if (e.path.startsWith("photos/")) photoShas.set(e.path, e.sha);
          if (!isDataPath(e.path)) continue;
          seen.add(e.path);
          if (remote.get(e.path)?.sha === e.sha) continue;
          const bytes = await repo.blob(e.sha);
          const json = JSON.parse(new TextDecoder().decode(bytes)) as DataFile;
          const f = { sha: e.sha, json };
          remote.set(e.path, f);
          await idb.set("files", e.path, f).catch(() => undefined);
        }
        for (const p of [...remote.keys()]) {
          if (!seen.has(p)) {
            remote.delete(p);
            await idb.del("files", p).catch(() => undefined);
          }
        }
        await idb.set("kv", "photoShas", [...photoShas]).catch(() => undefined);
        if (r.etag) await idb.set("kv", "treeEtag", r.etag).catch(() => undefined);
        recompute();
      }
      set({ loaded: true });
      if (state.sync.status === "offline") setSync({ status: queue.length ? "pending" : "saved", error: null });
    } catch (e) {
      handleError(e);
    } finally {
      setSync({ refreshing: false });
    }
  });
}

function handleError(e: unknown) {
  if (e instanceof AuthError) return lockOut();
  if (isNetworkError(e) || !navigator.onLine) return setSync({ status: "offline", error: null });
  setSync({ status: "error", error: e instanceof Error ? e.message : "Bilinmeyen hata" });
}

// ---------- yazma ----------

const sameTarget = (a: Op, b: Op) =>
  a.type === "setComment" && b.type === "setComment" && a.by === b.by && JSON.stringify(a.target) === JSON.stringify(b.target);

/** Op'u kuyruğa ekler, ekranı hemen günceller ve kaydetmeyi planlar. */
export async function dispatch(op: Op) {
  const actor = state.person;
  if (!actor) return;
  const path = opPath(op);
  const last = queue[queue.length - 1];
  if (last && !inFlight.has(last.key) && sameTarget(last.op, op)) {
    // Aynı yoruma art arda yazılanlar tek op olsun.
    last.op = op;
    await idb.set("queue", last.key, { op, actor, path }).catch(() => undefined);
  } else {
    const entry = { op, actor, path };
    const key = await idb.add("queue", entry).catch(() => Date.now() + Math.random());
    queue.push({ ...entry, key });
  }
  recompute();
  if (state.sync.status !== "error" && state.sync.status !== "offline") setSync({ status: "pending" });
  scheduleFlush();
}

export function scheduleFlush(ms = DEBOUNCE_MS) {
  clearTimeout(flushTimer);
  flushTimer = setTimeout(() => void flush(), ms);
}

export function flush(): Promise<void> {
  return exclusive(async () => {
    if (!repo || !queue.length) return;
    if (!navigator.onLine) return setSync({ status: "offline" });
    setSync({ status: "saving", error: null });
    try {
      while (queue.length && repo) {
        const head = queue[0]!;
        const batch: QueuedOp[] = [];
        for (const q of queue) {
          if (q.path !== head.path || q.actor !== head.actor) break;
          batch.push(q);
        }
        for (const q of batch) inFlight.add(q.key);
        const res = await commitOps(repo, head.path, remote.get(head.path) ?? null, batch.map((q) => q.op), head.actor);
        if (res) {
          remote.set(head.path, res);
          await idb.set("files", head.path, res).catch(() => undefined);
        } else {
          remote.delete(head.path);
          await idb.del("files", head.path).catch(() => undefined);
        }
        const done = new Set(batch.map((q) => q.key));
        queue = queue.filter((q) => !done.has(q.key));
        for (const k of done) {
          inFlight.delete(k);
          await idb.del("queue", k).catch(() => undefined);
        }
        recompute();
      }
      setSync({ status: "saved", error: null });
    } catch (e) {
      inFlight.clear();
      handleError(e);
    }
  });
}

export function retry() {
  setSync({ status: queue.length ? "pending" : "saved", error: null });
  void refresh().then(() => flush());
}

/** Kuyruğu boşalt: geri alınamayan, kaydedilemeyen op'lar için. */
export async function discardPending() {
  queue = [];
  inFlight.clear();
  await idb.clear("queue").catch(() => undefined);
  recompute();
  setSync({ status: "saved", error: null });
}

if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    if (state.phase === "ready") retry();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && state.phase === "ready") void refresh();
    // Arka plana geçerken bekleyenleri hemen gönder.
    if (document.visibilityState === "hidden" && queue.length) void flush();
  });
}

// ---------- fotoğraflar ----------

const photoUrls = new Map<string, string>();
const MIME: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic" };

export async function photoUrl(path: string): Promise<string | null> {
  const cached = photoUrls.get(path);
  if (cached) return cached;
  const sha = photoShas.get(path);
  if (!sha) return null;
  let blob = await idb.get<Blob>("photos", sha).catch(() => undefined);
  if (!blob) {
    if (!repo) return null;
    const bytes = await repo.blob(sha);
    blob = new Blob([bytes as BlobPart], { type: MIME[path.split(".").pop()?.toLowerCase() ?? ""] ?? "application/octet-stream" });
    await idb.set("photos", sha, blob).catch(() => undefined);
  }
  const url = URL.createObjectURL(blob);
  photoUrls.set(path, url);
  return url;
}
