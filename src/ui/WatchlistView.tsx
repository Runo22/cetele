import { useEffect, useRef, useState } from "preact/hooks";
import { nowIso, today } from "../data/ids";
import { latestRating } from "../data/ratings";
import { dispatch, useApp } from "../data/store";
import type { Item, ListFile, Person } from "../data/types";
import {
  episodeLabel, firstGroup, nextEpisode, pickTonight, statuses, watchGroups, watchItem, watchScore,
  watchStatus, type WatchFilter, type WatchStatus,
} from "../data/watchlist";
import { CommentsBlock, EditText, Icon, Segmented, Select, Sheet, Toggle, TopBar, confirmAction, norm } from "./components";
import { emptyComments, peopleOf } from "./people";
import { go, href } from "./router";
import { StatusBadge } from "./Status";

const kinds = ["Film", "Dizi"].map((value) => ({ value, label: value }));
const filters = [...statuses, { value: "favorites" as const, label: "Favorilerimiz" }];
const empty = {
  planned: "İzlemek istediğiniz bir film veya dizi ekleyin.",
  watching: "Bir yapıma başlayınca durumunu “İzliyoruz” olarak değiştirin.",
  watched: "Bitirdiğiniz yapımları “İzlediklerimiz” olarak işaretleyin.",
  favorites: "Bir yapımın yanındaki yıldıza dokunarak favorilere ekleyin.",
};

export function WatchlistView({ list, itemId }: { list: ListFile; itemId: string | null }) {
  const s = useApp();
  const people = peopleOf(s);
  const groups = watchGroups(list.items);
  const selected = list.items.find((it) => it.id === itemId);
  const [choice, setChoice] = useState<string | null>(null);
  const suggestion = groups.planned.find((it) => it.id === choice);
  const [tab, setTab] = useState<WatchFilter | null>(null);
  const filter = tab ?? (selected ? watchStatus(selected) : firstGroup(groups));
  const [adding, setAdding] = useState(false);
  const opened = useRef<string | null>(null);
  const route = { name: "list" as const, id: list.id, itemId: null };
  const open = (it: Item) => {
    opened.current = it.id;
    setTab(filter);
    go({ ...route, itemId: it.id });
  };
  useEffect(() => {
    if (!itemId) opened.current = null;
  }, [itemId]);
  const close = () => {
    if (itemId && itemId === opened.current) history.back();
    else {
      setTab(filter);
      go(route, true);
    }
  };
  const suggest = () => setChoice(pickTonight(groups.planned, suggestion?.id)?.id ?? null);

  return (
    <div class="page watch">
      <TopBar title={list.title} back={href({ name: "home" })} right={<StatusBadge />} />
      <div class="watch-filters" role="group" aria-label="Listeler">
        {filters.map(({ value, label }) => (
          <button type="button" key={value} aria-pressed={filter === value} onClick={() => setTab(value)}>
            {label} <span>{groups[value].length}</span>
          </button>
        ))}
      </div>
      {groups.planned.length > 0 && (
        <div class="pad">
          <button type="button" class="btn watch-pick" onClick={suggest}>
            <Icon name="shuffle" />Bu akşam ne izlesek?
          </button>
        </div>
      )}
      <ul class="rows" key={filter}>
        {!groups[filter].length && <li class="empty" role="status">
          {!s.loaded && !s.meta ? "Yükleniyor…" : empty[filter]}
        </li>}
        {groups[filter].map((it) => {
          const v = it.values;
          const author = people.find((p) => p.id === v["added-by"]);
          const series = v.kind === "Dizi";
          const progress = episodeLabel(it);
          const info = [
            filter === "favorites" && statuses.find((x) => x.value === watchStatus(it))?.label,
            v.genre, author?.name,
          ];
          const score = watchScore(it, people);
          return (
            <li key={it.id} class="watch-row">
              <button class="row" type="button" onClick={() => open(it)} aria-haspopup="dialog">
                <span class="row-emoji" role="img" aria-label={String(v.kind)}>{series ? "📺" : "🎬"}</span>
                <span class="row-main">
                  <span class="row-title">{it.title}</span>
                  {progress && <span class="watch-progress">Son izlenen: {progress}</span>}
                  <span class="row-sub">{info.filter(Boolean).join(" · ")}</span>
                  {score && <span class="watch-score">{score}</span>}
                </span>
              </button>
              <button class="watch-star" type="button" aria-pressed={v.favorite === true}
                aria-label={it.title + (v.favorite ? " favorilerden çıkar" : " favorilere ekle")} onClick={() => void dispatch({
                  type: "patchItem", listId: list.id, itemId: it.id, patch: { values: { favorite: !v.favorite } },
                })}><Icon name="star" /></button>
            </li>
          );
        })}
      </ul>
      <button type="button" class="fab" aria-label="Film veya dizi ekle" disabled={!s.meta}
        onClick={() => setAdding(true)}><Icon name="plus" /></button>
      {adding && <AddWatchItem list={list} people={people} initial={filter === "favorites" ? "planned" : filter}
        onClose={() => setAdding(false)} onAdded={(status) => { setTab(status); setAdding(false); }} />}
      {suggestion && (
        <Sheet title="Bu akşam ne izlesek?" onClose={() => setChoice(null)}>
          <div class="watch-suggestion">
            <div role="status" aria-live="polite" aria-atomic="true">
              <h3 key={suggestion.id}>{suggestion.title}</h3>
              <p class="muted">{[suggestion.values.kind, suggestion.values.genre].filter(Boolean).join(" · ")}</p>
            </div>
            <button type="button" class="btn primary" onClick={() => {
              void dispatch({ type: "patchItem", listId: list.id, itemId: suggestion.id, patch: { values: { status: "watching" } } });
              setChoice(null);
              setTab("watching");
            }}>İzlemeye başla</button>
            {groups.planned.length > 1 && <button type="button" class="btn" onClick={suggest}>Başka öner</button>}
          </div>
        </Sheet>
      )}
      {selected && <WatchDetail key={selected.id} item={selected} listId={list.id} people={people} me={s.person!}
        onClose={close} onMove={setTab} />}
      {itemId && !selected && s.loaded && <Sheet title="Bulunamadı" onClose={close}>Bu yapım silinmiş olabilir.</Sheet>}
    </div>
  );
}

function EpisodeFields({ item, onSave }: { item?: Item; onSave?: (values: Item["values"]) => void }) {
  return (
    <fieldset class="watch-episodes">
      <legend>Son izlediğimiz bölüm</legend>
      <div class="row-2">
        {(["season", "episode"] as const).map((key) => (
          <label class="field" key={key}>
            <span class="field-label">{key === "season" ? "Sezon" : "Bölüm"}</span>
            <input name={key} type="number" min="1" step="1" inputMode="numeric"
              placeholder={key === "season" ? "Örn. 2" : "Örn. 5"}
              value={item ? String(item.values[key] ?? "") : undefined}
              onChange={(e) => {
                if (!onSave) return;
                const input = e.currentTarget;
                if (!input.validity.valid) input.value = String(item?.values[key] ?? "");
                else onSave({ [key]: input.value ? input.valueAsNumber : null });
              }} />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function AddWatchItem({ list, people, initial, onClose, onAdded }: {
  list: ListFile; people: Person[]; initial: WatchStatus; onClose: () => void; onAdded: (status: WatchStatus) => void;
}) {
  const s = useApp();
  const [kind, setKind] = useState("Film");
  const [name, setName] = useState("");
  const [status, setStatus] = useState(initial);
  const [busy, setBusy] = useState(false);
  const title = name.trim();
  const duplicate = title && list.items.find((it) => it.values.kind === kind && norm(it.title.trim()) === norm(title));
  const add = async (e: SubmitEvent) => {
    e.preventDefault();
    if (!title || !s.person || !s.meta || busy) return;
    const fields = new FormData(e.currentTarget as HTMLFormElement);
    setBusy(true);
    try {
      const item = watchItem(list, title, kind, String(fields.get("genre") ?? ""), s.person, emptyComments(people), status);
      for (const key of ["season", "episode"]) {
        if (fields.get(key)) item.values[key] = Number(fields.get(key));
      }
      // Eşzamanlı ilk eklemeler aynı dosyaya ayrı işlemlerle yazılır.
      if (!s.lists[list.id]) await dispatch({ type: "createList", list: { ...list, createdAt: nowIso() } });
      await dispatch({ type: "addItem", listId: list.id, items: [item] });
      onAdded(status);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet title="Film veya dizi ekle" onClose={onClose}>
      <form class="form" onSubmit={add}>
        <Segmented label="Yapım" options={kinds} value={kind} onChange={setKind} />
        <label class="field">Ad<input name="title" required value={name} onInput={(e) => setName(e.currentTarget.value)} /></label>
        {duplicate && (
          <div role="status" class="hint">
            Bu {kind === "Dizi" ? "dizi" : "film"} zaten “{statuses.find((x) => x.value === watchStatus(duplicate))?.label}” listesinde.
          </div>
        )}
        <label class="field">Tür (isteğe bağlı)<input name="genre" placeholder="Örn. komedi" /></label>
        <Select<WatchStatus> label="Durum" options={statuses} value={status} onChange={setStatus} />
        {kind === "Dizi" && <EpisodeFields />}
        <button class="btn primary" type="submit" disabled={!title || busy}>{duplicate ? "Yine de ekle" : "Ekle"}</button>
      </form>
    </Sheet>
  );
}

function WatchDetail({ item, listId, people, me, onClose, onMove }: {
  item: Item; listId: string; people: Person[]; me: string; onClose: () => void; onMove: (v: WatchStatus) => void;
}) {
  const [advanced, setAdvanced] = useState<number | null>(null);
  const target = { kind: "item" as const, listId, itemId: item.id };
  const patch = (values: Item["values"]) => void dispatch({ type: "patchItem", listId, itemId: item.id, patch: { values } });
  const v = item.values;
  const author = people.find((p) => p.id === v["added-by"]);
  return (
    <Sheet title={item.title} onClose={onClose} tall>
      <div class="stack">
        <section class="block">
          <div class="row-2 watch-status">
            <Select<WatchStatus> label="Durum" value={watchStatus(item)} options={statuses}
              onChange={(status) => { patch({ status }); onMove(status); }} />
            <Select label="Yapım" options={kinds} value={String(v.kind)} onChange={(kind) => patch({ kind })} />
          </div>
          {v.kind === "Dizi" && <EpisodeFields item={item} onSave={patch} />}
          {v.kind === "Dizi" && watchStatus(item) === "watching" && (
            <button type="button" class="btn watch-advance" onClick={() => {
              const episode = nextEpisode(item);
              setAdvanced(episode);
              patch({ episode });
            }}>
              {nextEpisode(item)}. bölümü izledik
              {advanced !== null && advanced === v.episode && (
                <span class="watch-plus" key={advanced} aria-hidden="true" onAnimationEnd={() => setAdvanced(null)}>+1</span>
              )}
            </button>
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
        <details class="block fold">
          <summary>Yapım bilgileri</summary>
          <div class="fold-body">
            <EditText label="Ad" value={item.title} required onSave={(title) =>
              void dispatch({ type: "patchItem", listId, itemId: item.id, patch: { title } })} />
            <EditText label="Tür" value={String(v.genre ?? "")} onSave={(genre) => patch({ genre })} />
            {author && <p class="muted small">Ekleyen: {author.name}</p>}
          </div>
        </details>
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
