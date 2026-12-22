import { useMemo, useState } from "preact/hooks";
import { logout, useApp, type AppState } from "../data/store";
import { watchlist } from "../data/watchlist";
import { lastRatedDate } from "../data/ratings";
import type { ListFile } from "../data/types";
import { Icon, Sheet, confirmAction, norm, relativeDay } from "./components";
import { NewActivitySheet, NewListSheet } from "./create";
import { peopleOf } from "./people";
import { href, type Route } from "./router";
import { StatusBadge } from "./Status";

/** Listenin son hareketi: oluşturma, item ekleme ya da puan tarihi. */
export function lastActivity(l: ListFile): string {
  let d = l.createdAt?.slice(0, 10) ?? "";
  for (const it of l.items) {
    const c = it.createdAt?.slice(0, 10) ?? "";
    if (c > d) d = c;
    const r = lastRatedDate(it.ratings);
    if (r && r > d) d = r;
  }
  return d;
}

export const placeText = (l: ListFile) => [l.place.name, l.place.branch].filter(Boolean).join(" · ");

interface Hit {
  key: string;
  route: Route;
  emoji: string;
  title: string;
  sub: string;
}

function search(s: AppState, lists: ListFile[], q: string): Hit[] {
  const n = norm(q.trim());
  if (!n) return [];
  const hits: Hit[] = [];
  const has = (...xs: string[]) => xs.some((x) => norm(x).includes(n));
  for (const l of lists) {
    if (has(l.title, l.place.name, l.place.branch, l.place.city, l.description, ...l.tags))
      hits.push({ key: `l:${l.id}`, route: { name: "list", id: l.id, itemId: null }, emoji: l.emoji, title: l.title, sub: placeText(l) || "Liste" });
    for (const it of l.items)
      if (has(it.title, it.code, it.note))
        hits.push({
          key: `i:${l.id}/${it.id}`,
          route: { name: "list", id: l.id, itemId: it.id },
          emoji: l.emoji,
          title: it.code ? `${it.code} · ${it.title}` : it.title,
          sub: l.title,
        });
  }
  const cats = s.meta?.categories ?? [];
  for (const a of s.activities.items)
    if (has(a.title, a.place, a.note, a.plannedFor))
      hits.push({
        key: `a:${a.id}`,
        route: { name: "activity", id: a.id },
        emoji: cats.find((c) => c.id === a.category)?.emoji ?? "•",
        title: a.title,
        sub: `${a.status === "done" ? "Yaptıklarımız" : "Yapacaklarımız"}${a.place ? " · " + a.place : ""}`,
      });
  return hits.slice(0, 60);
}

export function Home() {
  const s = useApp();
  const [q, setQ] = useState("");
  const [sheet, setSheet] = useState<null | "menu" | "list" | "activity" | "account">(null);
  const planned = s.activities.items.filter((a) => a.status === "planned").length;
  const done = s.activities.items.length - planned;
  const lists = useMemo(
    () => {
      const all = Object.values(s.lists);
      const movies = watchlist(s.lists);
      if (s.loaded && !s.lists[movies.id]) all.push(movies);
      return all
        .map((l) => ({ l, last: lastActivity(l) }))
        .sort((a, b) => b.last.localeCompare(a.last) || a.l.title.localeCompare(b.l.title, "tr"));
    },
    [s.lists, s.loaded],
  );
  const hits = useMemo(() => search(s, lists.map(({ l }) => l), q), [lists, s.activities, s.meta, q]);
  const me = peopleOf(s).find((p) => p.id === s.person);

  return (
    <div class="page">
      <header class="topbar home">
        <h1 class="brand">the us list <span class="heart">🤍</span></h1>
        <div class="topbar-right">
          <StatusBadge />
          <button type="button" class="icon-btn" aria-label="Hesap" onClick={() => setSheet("account")}>
            <Icon name="more" />
          </button>
        </div>
      </header>

      <div class="search">
        <input type="search" placeholder="Ara: liste, ürün, kod, yapacak…" value={q} onInput={(e) => setQ(e.currentTarget.value)} aria-label="Ara" />
      </div>

      {q.trim() ? (
        <ul class="rows">
          {hits.length === 0 && <li class="empty">Sonuç yok</li>}
          {hits.map((h) => (
            <li key={h.key}>
              <a class="row" href={href(h.route)}>
                <span class="row-emoji">{h.emoji}</span>
                <span class="row-main">
                  <span class="row-title">{h.title}</span>
                  <span class="row-sub">{h.sub}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <>
          <div class="cards-2">
            <a class="big-card planned" href={href({ name: "activities", status: "planned" })}>
              <span class="big-num">{s.loaded ? planned : "–"}</span>
              <span>Yapacaklarımız</span>
            </a>
            <a class="big-card done" href={href({ name: "activities", status: "done" })}>
              <span class="big-num">{s.loaded ? done : "–"}</span>
              <span>Yaptıklarımız</span>
            </a>
          </div>

          <h2 class="section">Listeler</h2>
          <ul class="rows">
            {!s.loaded && lists.length === 0 && <li class="empty">Yükleniyor…</li>}
            {lists.map(({ l, last }) => (
              <li key={l.id}>
                <a class="row" href={href({ name: "list", id: l.id, itemId: null })}>
                  <span class="row-emoji">{l.emoji || "📋"}</span>
                  <span class="row-main">
                    <span class="row-title">{l.title}</span>
                    <span class="row-sub">
                      {[placeText(l), `${l.items.length} öğe`].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span class="row-meta">{relativeDay(last)}</span>
                </a>
              </li>
            ))}
          </ul>
        </>
      )}

      <button type="button" class="fab" aria-label="Ekle" onClick={() => setSheet("menu")}>
        <Icon name="plus" />
      </button>

      {sheet === "menu" && (
        <Sheet title="Ekle" onClose={() => setSheet(null)}>
          <div class="actions">
            <button type="button" class="btn" onClick={() => setSheet("list")}>
              📋 Yeni liste
            </button>
            <button type="button" class="btn" onClick={() => setSheet("activity")}>
              📍 Yapacaklara ekle
            </button>
          </div>
        </Sheet>
      )}
      {sheet === "list" && <NewListSheet onClose={() => setSheet(null)} />}
      {sheet === "activity" && <NewActivitySheet onClose={() => setSheet(null)} />}
      {sheet === "account" && (
        <Sheet title="Hesap" onClose={() => setSheet(null)}>
          <p>
            Giriş yapan: <strong>{me?.name ?? s.person}</strong>
          </p>
          <button
            type="button"
            class="btn danger"
            onClick={() => {
              const pending = s.sync.pending;
              const msg = pending
                ? `${pending} kaydedilmemiş değişiklik var, çıkış yaparsan kaybolur. Yine de çıkılsın mı?`
                : "Çıkış yapılsın mı? Bu cihazdaki anahtar ve önbellek silinir.";
              if (confirmAction(msg)) void logout();
            }}
          >
            Çıkış yap
          </button>
        </Sheet>
      )}
    </div>
  );
}
