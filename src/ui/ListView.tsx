import { useEffect, useMemo, useState } from "preact/hooks";
import { dispatch, useApp } from "../data/store";
import { newItemId, nowIso } from "../data/ids";
import { average, fmtScore, isTried, lastRatedDate, latestRating, spread } from "../data/ratings";
import { naturalCompare } from "../data/sort";
import type { CellValue, Column, Item, ListFile, Person } from "../data/types";
import { Chips, Icon, SafeLink, ScoreLine, Select, TopBar } from "./components";
import { AddColumnSheet } from "./create";
import { ItemSheet } from "./ItemSheet";
import { emptyComments, peopleOf } from "./people";
import { go, href } from "./router";
import { StatusBadge } from "./Status";

// Item sayfası listeden açıldıysa kapatınca geri gidilir (geçmiş şişmesin).
let openedFromList = false;

type Filter = "all" | "tried" | "planned" | "done" | "todo";

const wide = () => window.matchMedia("(min-width: 760px)").matches;

export function cellText(v: CellValue | undefined, col: Column): string {
  if (v === undefined || v === null || v === "") return "";
  if (col.type === "bool") return v ? "✓" : "✗";
  if (col.type === "number" && typeof v === "number") return v.toLocaleString("tr-TR");
  return String(v);
}

export function ListView({ id, itemId }: { id: string; itemId: string | null }) {
  const s = useApp();
  const l = s.lists[id];
  const people = peopleOf(s);
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState("code");
  const [table, setTable] = useState(wide);
  const [addCol, setAddCol] = useState(false);

  // Hiçbir öğede menü no yoksa "Menü no" sıralaması anlamsız: ada göre sırala.
  const hasCodes = !!l && l.items.some((i) => i.code);
  const sortKey = sort === "code" && !hasCodes ? "title" : sort;
  const items = useMemo(() => (l ? sortItems(filterItems(l, filter), sortKey, people) : []), [l, filter, sortKey, people.length]);

  if (!l) {
    return (
      <div class="page">
        <TopBar title="Bulunamadı" back={href({ name: "home" })} />
        <p class="empty">{s.loaded ? "Bu liste yok ya da silinmiş." : "Yükleniyor…"}</p>
      </div>
    );
  }

  const filterOptions: { value: Filter; label: string }[] = [{ value: "all", label: "Tümü" }];
  if (l.settings.ratings) filterOptions.push({ value: "tried", label: "Denendi" }, { value: "planned", label: "Planlıyoruz" });
  if (l.settings.checkbox) filterOptions.push({ value: "done", label: "Yapıldı" }, { value: "todo", label: "Yapılmadı" });

  const sortOptions = [
    ...(hasCodes ? [{ value: "code", label: "Menü no" }] : []),
    ...(l.settings.ratings
      ? [
          { value: "avg", label: "Ortalama" },
          ...people.map((p) => ({ value: `p:${p.id}`, label: p.name })),
          { value: "spread", label: "Fark" },
          { value: "recent", label: "Son denenen" },
        ]
      : []),
    { value: "title", label: "Ad" },
  ];

  const place = [l.place.name, l.place.branch ? `(${l.place.branch})` : "", l.place.city].filter(Boolean).join(" ");
  const open = (it: Item) => {
    openedFromList = true;
    go({ name: "list", id: l.id, itemId: it.id });
  };
  const closeItem = () => {
    if (openedFromList) {
      openedFromList = false;
      history.back();
    } else go({ name: "list", id: l.id, itemId: null }, true);
  };

  return (
    <div class="page">
      <TopBar
        title={l.title}
        back={href({ name: "home" })}
        right={
          <>
            <StatusBadge />
            <a class="icon-btn" href={href({ name: "listSettings", id: l.id })} aria-label="Liste ayarları">
              <Icon name="settings" />
            </a>
          </>
        }
      />
      <div class="list-head pad">
        <span class="list-emoji">{l.emoji}</span>
        <div>
          {place && <div class="muted">{place}</div>}
          {l.place.link && (
            <div class="small">
              <SafeLink url={l.place.link} />
            </div>
          )}
          {l.description && <p class="desc">{l.description}</p>}
        </div>
      </div>

      {filterOptions.length > 1 && <Chips value={filter} options={filterOptions} onChange={setFilter} />}
      <div class="toolbar">
        {sortOptions.length > 1 && <Select label="Sırala" value={sortKey} options={sortOptions} onChange={setSort} />}
        <span class="grow" />
        <button type="button" class="btn small" onClick={() => setTable(!table)} aria-pressed={table}>
          {table ? "Kartlar" : "Tablo"}
        </button>
      </div>

      {table ? (
        <ItemTable list={l} items={items} people={people} onOpen={open} onAddColumn={() => setAddCol(true)} />
      ) : (
        <ul class="cards">
          {items.length === 0 && <li class="empty">Burada henüz bir şey yok.</li>}
          {items.map((it) => (
            <ItemCard key={it.id} list={l} item={it} people={people} onOpen={() => open(it)} />
          ))}
        </ul>
      )}

      <QuickAdd list={l} people={people} />

      {itemId && <ItemSheet list={l} itemId={itemId} onClose={closeItem} />}
      {addCol && <AddColumnSheet list={l} onClose={() => setAddCol(false)} />}
    </div>
  );
}

function filterItems(l: ListFile, f: Filter): Item[] {
  switch (f) {
    case "tried":
      return l.items.filter((i) => isTried(i.ratings));
    case "planned":
      return l.items.filter((i) => !isTried(i.ratings));
    case "done":
      return l.items.filter((i) => i.done);
    case "todo":
      return l.items.filter((i) => !i.done);
    default:
      return l.items;
  }
}

function sortItems(items: Item[], sort: string, people: Person[]): Item[] {
  const ids = people.map((p) => p.id);
  const byCode = (a: Item, b: Item) => naturalCompare(a.code, b.code) || a.title.localeCompare(b.title, "tr");
  // Puansızlar her zaman sona.
  const desc = (f: (i: Item) => number | null) => (a: Item, b: Item) => {
    const x = f(a);
    const y = f(b);
    if (x === null && y === null) return byCode(a, b);
    if (x === null) return 1;
    if (y === null) return -1;
    return y - x || byCode(a, b);
  };
  const out = [...items];
  if (sort === "title") return out.sort((a, b) => a.title.localeCompare(b.title, "tr"));
  if (sort === "avg") return out.sort(desc((i) => average(i.ratings, ids)));
  if (sort === "spread") return out.sort(desc((i) => spread(i.ratings, ids)));
  if (sort === "recent")
    return out.sort((a, b) => {
      const x = lastRatedDate(a.ratings) ?? (isTried(a.ratings) ? "0" : "");
      const y = lastRatedDate(b.ratings) ?? (isTried(b.ratings) ? "0" : "");
      if (!x && !y) return byCode(a, b);
      return y.localeCompare(x) || byCode(a, b);
    });
  if (sort.startsWith("p:")) {
    const pid = sort.slice(2);
    return out.sort(desc((i) => latestRating(i.ratings, pid)?.score ?? null));
  }
  return out.sort(byCode);
}

function ItemCard({ list, item, people, onOpen }: { list: ListFile; item: Item; people: Person[]; onOpen: () => void }) {
  const avg = average(
    item.ratings,
    people.map((p) => p.id),
  );
  const preview = people.map((p) => item.comments[p.id]).find((c) => c && c.trim());
  return (
    <li class={`card${list.settings.checkbox && item.done ? " is-done" : ""}`}>
      {list.settings.checkbox && (
        <label class="card-check">
          <input
            type="checkbox"
            aria-label={`${item.title} yapıldı`}
            checked={item.done}
            onChange={(e) => void dispatch({ type: "patchItem", listId: list.id, itemId: item.id, patch: { done: e.currentTarget.checked } })}
          />
        </label>
      )}
      <button type="button" class="card-body" onClick={onOpen}>
        <span class="card-top">
          {item.code && <span class="code">{item.code}</span>}
          <span class="card-title">{item.title}</span>
          {list.settings.ratings && avg !== null && <span class="avg">{fmtScore(avg)}</span>}
        </span>
        {list.settings.ratings &&
          (isTried(item.ratings) ? (
            <span class="card-sub">
              <ScoreLine ratings={item.ratings} people={people} />
            </span>
          ) : (
            <span class="card-sub faded">Planlıyoruz</span>
          ))}
        {preview && <span class="card-preview">“{preview}”</span>}
        {!preview && item.note && <span class="card-preview muted">{item.note}</span>}
      </button>
    </li>
  );
}

function ItemTable(props: { list: ListFile; items: Item[]; people: Person[]; onOpen: (it: Item) => void; onAddColumn: () => void }) {
  const { list, items, people } = props;
  const ids = people.map((p) => p.id);
  // Hiçbir öğede menü no yoksa boş "No" sütununu gösterme.
  const showCode = list.items.some((i) => i.code);
  // Başlık ve hücre aynı hizada olsun: kısa değerler ortada, sayılar sağda, metin solda.
  const colClass = (c: Column) => (c.type === "number" ? "num fit" : c.type === "bool" ? "center fit" : "");
  return (
    <div class="table-wrap">
      <table class="grid">
        <thead>
          <tr>
            <th class="sticky">Ad</th>
            {showCode && <th class="fit">No</th>}
            {list.settings.checkbox && <th class="center fit">✓</th>}
            {list.settings.ratings &&
              people.map((p) => (
                <th key={p.id} class="center fit">
                  {p.name}
                </th>
              ))}
            {list.settings.ratings && <th class="center fit">Ort.</th>}
            {list.columns.map((c) => (
              <th key={c.id} class={colClass(c)}>
                {c.name}
              </th>
            ))}
            <th class="fit add-col">
              <button type="button" class="link-btn" onClick={props.onAddColumn}>
                + Sütun
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((it) => (
            <tr key={it.id} onClick={() => props.onOpen(it)}>
              <td class="sticky">
                <button type="button" class="link-btn row-open">
                  {it.title}
                </button>
              </td>
              {showCode && <td class="fit code-cell">{it.code}</td>}
              {list.settings.checkbox && <td class="center fit">{it.done ? "✓" : ""}</td>}
              {list.settings.ratings &&
                people.map((p) => (
                  <td key={p.id} class="center fit">
                    {fmtScore(latestRating(it.ratings, p.id)?.score ?? null)}
                  </td>
                ))}
              {list.settings.ratings && <td class="center fit strong">{fmtScore(average(it.ratings, ids))}</td>}
              {list.columns.map((c) => (
                <td key={c.id} class={colClass(c)}>
                  {cellText(it.values[c.id], c)}
                </td>
              ))}
              <td class="fit" />
            </tr>
          ))}
        </tbody>
      </table>
      {items.length === 0 && <p class="empty">Burada henüz bir şey yok.</p>}
    </div>
  );
}

/** Altta hızlı ekleme: kod (isteğe bağlı) + ad → Enter. */
function QuickAdd({ list, people }: { list: ListFile; people: Person[] }) {
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  useEffect(() => {
    setCode("");
    setTitle("");
  }, [list.id]);
  // Kodlu liste ya da henüz boş bir mekan menüsü: "No" alanı göster. Kontrol listesinde gereksiz.
  const showCode = list.items.some((i) => i.code) || (list.items.length === 0 && list.settings.ratings);
  const submit = (e: Event) => {
    e.preventDefault();
    if (!title.trim()) return;
    const id = newItemId(code.trim(), list.items.map((i) => i.id));
    const item: Item = {
      id,
      code: code.trim(),
      title: title.trim(),
      values: {},
      note: "",
      photos: [],
      done: false,
      ratings: [],
      comments: emptyComments(people),
      createdAt: nowIso(),
    };
    void dispatch({ type: "addItem", listId: list.id, items: [item] });
    setCode("");
    setTitle("");
  };
  return (
    <form class="quick-add" onSubmit={submit}>
      {showCode && <input class="qa-code" value={code} placeholder="No" aria-label="Menü no" onInput={(e) => setCode(e.currentTarget.value)} />}
      <input class="qa-title" value={title} placeholder="Yeni ekle…" aria-label="Ad" enterKeyHint="done" onInput={(e) => setTitle(e.currentTarget.value)} />
      <button type="submit" class="btn primary" disabled={!title.trim()}>
        Ekle
      </button>
    </form>
  );
}
