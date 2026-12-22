import { useState } from "preact/hooks";
import { nowIso, today } from "../data/ids";
import { latestRating } from "../data/ratings";
import { dispatch, useApp } from "../data/store";
import type { Item, ListFile, Person } from "../data/types";
import { pickTonight, statuses, watchItem, type WatchStatus } from "../data/watchlist";
import { CommentsBlock, EditText, Icon, Segmented, Select, Sheet, Toggle, TopBar, confirmAction } from "./components";
import { emptyComments, peopleOf } from "./people";
import { go, href } from "./router";
import { StatusBadge } from "./Status";

const kinds = ["Film", "Dizi"].map((value) => ({ value, label: value }));
type Filter = WatchStatus | "favorites";
const filters = [...statuses, { value: "favorites" as const, label: "Favorilerimiz" }];

export function WatchlistView({ list, itemId }: { list: ListFile; itemId: string | null }) {
  const s = useApp();
  const people = peopleOf(s);
  const [filter, setFilter] = useState<Filter>("planned");
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState("Film");
  const [status, setStatus] = useState<WatchStatus>("planned");
  const rows = list.items.filter((it) => filter === "favorites" ? it.values.favorite : it.values.status === filter).reverse();
  const selected = list.items.find((it) => it.id === itemId);
  const route = { name: "list" as const, id: list.id, itemId: null };
  const close = () => go(route, true);
  const add = async (e: SubmitEvent) => {
    e.preventDefault();
    const fields = new FormData(e.currentTarget as HTMLFormElement);
    const title = String(fields.get("title") ?? "").trim();
    if (!title || !s.person || !s.meta || busy) return;
    setBusy(true);
    try {
      const item = watchItem(list, title, kind, String(fields.get("genre") ?? ""), s.person, emptyComments(people), status);
      // İki cihaz aynı anda başlarsa createList mevcut dosyayı korur, addItem her ikisini de ekler.
      if (!s.lists[list.id]) await dispatch({ type: "createList", list: { ...list, createdAt: nowIso() } });
      await dispatch({ type: "addItem", listId: list.id, items: [item] });
      setAdding(false);
      setFilter(status);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div class="page">
      <TopBar title={list.title} back={href({ name: "home" })} right={<StatusBadge />} />
      <div class="toolbar watch-tools">
        <Select<Filter> label="Liste" options={filters} value={filter} onChange={setFilter} />
        <button type="button" class="btn small" disabled={!list.items.some((it) => it.values.status === "planned")}
          onClick={() => {
            const choice = pickTonight(list.items);
            if (choice) go({ ...route, itemId: choice.id });
          }}>Bu akşam ne izlesek?</button>
      </div>
      <ul class="rows">
        {!rows.length && <li class="empty">{filter === "favorites" ? "Henüz favorimiz yok." : "Bu liste boş. + ile ekleyebilirsin."}</li>}
        {rows.map((it) => {
          const v = it.values;
          const author = people.find((p) => p.id === v["added-by"]);
          const info = [v.genre, v.kind === "Dizi" && v.season && "S" + v.season,
            v.kind === "Dizi" && v.episode && "B" + v.episode, author?.name];
          return (
            <li key={it.id}>
              <a class="row" href={href({ ...route, itemId: it.id })}>
                <span class="row-emoji" aria-label={String(v.kind)}>{v.kind === "Dizi" ? "📺" : "🎬"}</span>
                <span class="row-main">
                  <span class="row-title">{it.title}{v.favorite ? " ★" : ""}</span>
                  <span class="row-sub">{info.filter(Boolean).join(" · ")}</span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
      <button type="button" class="fab" aria-label="Film veya dizi ekle" disabled={!s.meta} onClick={() => {
        setStatus(filter === "favorites" ? "planned" : filter);
        setKind("Film");
        setAdding(true);
      }}><Icon name="plus" /></button>
      {adding && (
        <Sheet title="Film veya dizi ekle" onClose={() => setAdding(false)}>
          <form class="form" onSubmit={add}>
            <Segmented label="Yapım" options={kinds} value={kind} onChange={setKind} />
            <label class="field">Ad<input name="title" required pattern=".*\S.*" /></label>
            <label class="field">Tür<input name="genre" placeholder="Örn. komedi" /></label>
            <Select<WatchStatus> label="Durum" options={statuses} value={status} onChange={setStatus} />
            <button class="btn primary" type="submit" disabled={busy}>Ekle</button>
          </form>
        </Sheet>
      )}
      {selected && <WatchDetail key={selected.id} item={selected} listId={list.id} people={people} me={s.person!}
        onClose={close} onMove={setFilter} />}
      {itemId && !selected && s.loaded && <Sheet title="Bulunamadı" onClose={close}>Bu yapım silinmiş olabilir.</Sheet>}
    </div>
  );
}

function WatchDetail({ item, listId, people, me, onClose, onMove }: {
  item: Item; listId: string; people: Person[]; me: string; onClose: () => void; onMove: (v: WatchStatus) => void;
}) {
  const target = { kind: "item" as const, listId, itemId: item.id };
  const patch = (values: Item["values"]) => void dispatch({ type: "patchItem", listId, itemId: item.id, patch: { values } });
  const v = item.values;
  const author = people.find((p) => p.id === v["added-by"]);
  return (
    <Sheet title={item.title} onClose={onClose} tall>
      <div class="stack">
        <section class="block">
          <div class="row-2 watch-status">
            <Select<WatchStatus> label="Durum" value={v.status as WatchStatus} options={statuses}
              onChange={(status) => { patch({ status }); onMove(status); }} />
            <Select label="Yapım" options={kinds} value={String(v.kind)} onChange={(kind) => patch({ kind })} />
          </div>
          {v.kind === "Dizi" && (
            <div class="row-2">
              {(["season", "episode"] as const).map((key) => (
                <label class="field" key={key}>
                  <span class="field-label">{key === "season" ? "Sezon" : "Bölüm"}</span>
                  <input type="number" min="1" step="1" inputMode="numeric" value={String(v[key] ?? "")}
                    onChange={(e) => {
                      const input = e.currentTarget;
                      if (!input.validity.valid) input.value = String(v[key] ?? "");
                      else patch({ [key]: input.value ? input.valueAsNumber : null });
                    }} />
                </label>
              ))}
            </div>
          )}
          <Toggle label="Favori" checked={v.favorite === true} onChange={(favorite) => patch({ favorite })} />
        </section>
        <section class="block">
          <h3>Puanlarımız</h3>
          <div class="row-2">
            {people.map((person) => {
              // 1–10 arayüzü, diğer listelerle aynı yarım yıldız ölçeğine kaydedilir.
              const rating = latestRating(item.ratings, person.id);
              const score = rating ? rating.score * 2 : null;
              return (
                <label class="field" key={person.id}>
                  <span class="field-label">{person.name}</span>
                  {person.id === me ? (
                    <select value={String(score ?? "")} onChange={(e) => void dispatch({
                      type: "rateItem", listId, itemId: item.id, by: me, score: Number(e.currentTarget.value) / 2, date: today(),
                    })}>
                      <option value="" disabled>Puan ver</option>
                      {Array.from({ length: 10 }, (_, i) => <option key={i} value={i + 1}>{i + 1}/10</option>)}
                    </select>
                  ) : <span>{score ? score + "/10" : "Henüz puan yok"}</span>}
                </label>
              );
            })}
          </div>
        </section>
        <CommentsBlock target={target} people={people} me={me} comments={item.comments} />
        <section class="block">
          <EditText label="Ad" value={item.title} required onSave={(title) =>
            void dispatch({ type: "patchItem", listId, itemId: item.id, patch: { title } })} />
          <EditText label="Tür" value={String(v.genre ?? "")} onSave={(genre) => patch({ genre })} />
          {author && <p class="muted small">Ekleyen: {author.name}</p>}
        </section>
        <button type="button" class="btn danger" onClick={() => {
          if (confirmAction('“' + item.title + '” puanları ve yorumlarıyla silinsin mi?')) {
            void dispatch({ type: "deleteItem", listId, itemId: item.id });
            onClose();
          }
        }}>Sil</button>
      </div>
    </Sheet>
  );
}
