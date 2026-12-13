import { useState } from "preact/hooks";
import { dispatch, getState } from "../data/store";
import { newActivityId, newListId, nowIso, slug, uniqueId } from "../data/ids";
import type { Activity, ColumnType, ListFile, Price } from "../data/types";
import { Select, Sheet } from "./components";
import { emptyComments, peopleOf } from "./people";
import { go } from "./router";

export const PRICES: Price[] = ["", "₺", "₺₺", "₺₺₺", "₺₺₺₺"];

type Template = "menu" | "check" | "blank";

const TEMPLATES: { value: Template; label: string; hint: string; emoji: string }[] = [
  { value: "menu", label: "Mekan menüsü", hint: "Yıldızlar açık, mekan bilgisi", emoji: "🍽️" },
  { value: "check", label: "Kontrol listesi", hint: "Onay kutuları, yıldız yok", emoji: "✅" },
  { value: "blank", label: "Boş", hint: "Sonra ayarlarsın", emoji: "📋" },
];

/** Yeni liste: şablon seçimi. Aktiviteden açılırsa mekan bilgisi dolar ve listId bağlanır. */
export function NewListSheet({ onClose, fromActivity }: { onClose: () => void; fromActivity?: Activity }) {
  const [tpl, setTpl] = useState<Template>("menu");
  const [title, setTitle] = useState(fromActivity?.title ?? "");
  const [emoji, setEmoji] = useState("");
  const [place, setPlace] = useState({ name: fromActivity?.title ?? "", branch: "", city: fromActivity?.place ?? "", link: fromActivity?.link ?? "" });

  const submit = (e: Event) => {
    e.preventDefault();
    const s = getState();
    if (!title.trim()) return;
    const id = newListId(title, Object.keys(s.lists));
    const t = TEMPLATES.find((x) => x.value === tpl)!;
    const list: ListFile = {
      schemaVersion: 1,
      id,
      title: title.trim(),
      emoji: emoji.trim() || t.emoji,
      description: "",
      place: tpl === "menu" ? { ...place, link: /^https?:\/\//.test(place.link.trim()) ? place.link.trim() : "" } : { name: "", branch: "", city: "", link: "" },
      tags: [],
      settings: { ratings: tpl !== "check", checkbox: tpl === "check" },
      columns: [],
      items: [],
      createdAt: nowIso(),
    };
    void dispatch({ type: "createList", list });
    if (fromActivity) void dispatch({ type: "patchActivity", activityId: fromActivity.id, patch: { listId: id } });
    onClose();
    go({ name: "list", id, itemId: null });
  };

  return (
    <Sheet title="Yeni liste" onClose={onClose} tall>
      <form class="form" onSubmit={submit}>
        <div class="templates">
          {TEMPLATES.map((t) => (
            <button type="button" key={t.value} class={`template${tpl === t.value ? " on" : ""}`} onClick={() => setTpl(t.value)}>
              <span class="t-emoji">{t.emoji}</span>
              <strong>{t.label}</strong>
              <span class="muted small">{t.hint}</span>
            </button>
          ))}
        </div>
        <div class="row-2">
          <label class="field emoji-field">
            <span class="field-label">Emoji</span>
            <input value={emoji} maxLength={8} placeholder={TEMPLATES.find((x) => x.value === tpl)!.emoji} onInput={(e) => setEmoji(e.currentTarget.value)} />
          </label>
          <label class="field grow">
            <span class="field-label">Başlık</span>
            <input value={title} required autoFocus onInput={(e) => setTitle(e.currentTarget.value)} />
          </label>
        </div>
        {tpl === "menu" && (
          <>
            <label class="field">
              <span class="field-label">Mekan</span>
              <input value={place.name} onInput={(e) => setPlace({ ...place, name: e.currentTarget.value })} />
            </label>
            <div class="row-2">
              <label class="field grow">
                <span class="field-label">Şube</span>
                <input value={place.branch} onInput={(e) => setPlace({ ...place, branch: e.currentTarget.value })} />
              </label>
              <label class="field grow">
                <span class="field-label">Şehir</span>
                <input value={place.city} onInput={(e) => setPlace({ ...place, city: e.currentTarget.value })} />
              </label>
            </div>
            <label class="field">
              <span class="field-label">Link</span>
              <input type="url" inputMode="url" value={place.link} placeholder="https://" onInput={(e) => setPlace({ ...place, link: e.currentTarget.value })} />
            </label>
          </>
        )}
        <button class="btn primary" type="submit" disabled={!title.trim()}>
          Oluştur
        </button>
      </form>
    </Sheet>
  );
}

export function NewActivitySheet({ onClose }: { onClose: () => void }) {
  const s = getState();
  const cats = s.meta?.categories ?? [];
  const prios = s.meta?.priorities ?? [];
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(cats[0]?.id ?? "");
  const [priority, setPriority] = useState(prios[1]?.id ?? prios[0]?.id ?? "");
  const [place, setPlace] = useState("");
  const [price, setPrice] = useState<Price>("");
  const [plannedFor, setPlannedFor] = useState("");
  const [link, setLink] = useState("");
  const [note, setNote] = useState("");

  const submit = (e: Event) => {
    e.preventDefault();
    if (!title.trim() || !category) return;
    const ids = new Set(s.activities.items.map((a) => a.id));
    let id = newActivityId();
    while (ids.has(id)) id = newActivityId();
    const a: Activity = {
      id,
      title: title.trim(),
      category,
      status: "planned",
      priority: priority || null,
      place: place.trim(),
      price,
      link: /^https?:\/\/\S+$/.test(link.trim()) ? link.trim() : "",
      note: note.trim(),
      plannedFor: plannedFor.trim(),
      doneAt: null,
      listId: null,
      fields: {},
      ratings: [],
      comments: emptyComments(peopleOf(s)),
      createdAt: nowIso(),
    };
    void dispatch({ type: "addActivity", activity: a });
    onClose();
  };

  return (
    <Sheet title="Yapacaklara ekle" onClose={onClose} tall>
      <form class="form" onSubmit={submit}>
        <label class="field">
          <span class="field-label">Ne yapacağız?</span>
          <input value={title} required autoFocus onInput={(e) => setTitle(e.currentTarget.value)} />
        </label>
        <div class="row-2">
          <Select label="Kategori" value={category} options={cats.map((c) => ({ value: c.id, label: `${c.emoji} ${c.name}` }))} onChange={setCategory} />
          <Select
            label="Öncelik"
            value={priority}
            options={[{ value: "", label: "—" }, ...prios.map((p) => ({ value: p.id, label: p.name }))]}
            onChange={setPriority}
          />
        </div>
        <label class="field">
          <span class="field-label">Yer</span>
          <input value={place} placeholder="Mekan, semt, şehir" onInput={(e) => setPlace(e.currentTarget.value)} />
        </label>
        <div class="row-2">
          <Select label="Fiyat" value={price} options={PRICES.map((p) => ({ value: p, label: p || "—" }))} onChange={setPrice} />
          <label class="field grow">
            <span class="field-label">Ne zaman</span>
            <input value={plannedFor} placeholder="ör. Bahar" onInput={(e) => setPlannedFor(e.currentTarget.value)} />
          </label>
        </div>
        <label class="field">
          <span class="field-label">Link</span>
          <input type="url" inputMode="url" value={link} placeholder="https://" onInput={(e) => setLink(e.currentTarget.value)} />
        </label>
        <label class="field">
          <span class="field-label">Not</span>
          <input value={note} onInput={(e) => setNote(e.currentTarget.value)} />
        </label>
        <button class="btn primary" type="submit" disabled={!title.trim()}>
          Ekle
        </button>
      </form>
    </Sheet>
  );
}

export function AddCategorySheet({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("");
  const submit = (e: Event) => {
    e.preventDefault();
    const cats = getState().meta?.categories ?? [];
    if (!name.trim()) return;
    const id = uniqueId(slug(name) || "kategori", cats.map((c) => c.id));
    void dispatch({ type: "addCategory", category: { id, name: name.trim(), emoji: emoji.trim() || "✨" } });
    onClose();
  };
  return (
    <Sheet title="Yeni kategori" onClose={onClose}>
      <form class="form" onSubmit={submit}>
        <div class="row-2">
          <label class="field emoji-field">
            <span class="field-label">Emoji</span>
            <input value={emoji} maxLength={8} placeholder="✨" onInput={(e) => setEmoji(e.currentTarget.value)} />
          </label>
          <label class="field grow">
            <span class="field-label">Ad</span>
            <input value={name} required autoFocus onInput={(e) => setName(e.currentTarget.value)} />
          </label>
        </div>
        <button class="btn primary" type="submit" disabled={!name.trim()}>
          Ekle
        </button>
      </form>
    </Sheet>
  );
}

export const COLUMN_TYPES: { value: ColumnType; label: string }[] = [
  { value: "text", label: "Metin" },
  { value: "number", label: "Sayı" },
  { value: "link", label: "Link" },
  { value: "bool", label: "Evet/Hayır" },
];

export function AddColumnSheet({ list, onClose }: { list: ListFile; onClose: () => void }) {
  const [name, setName] = useState("");
  const [type, setType] = useState<ColumnType>("text");
  const submit = (e: Event) => {
    e.preventDefault();
    if (!name.trim()) return;
    const id = uniqueId(slug(name) || "sutun", list.columns.map((c) => c.id));
    void dispatch({ type: "addColumn", listId: list.id, column: { id, name: name.trim(), type } });
    onClose();
  };
  return (
    <Sheet title="Yeni sütun" onClose={onClose}>
      <form class="form" onSubmit={submit}>
        <label class="field">
          <span class="field-label">Ad</span>
          <input value={name} required autoFocus onInput={(e) => setName(e.currentTarget.value)} />
        </label>
        <Select label="Tip" value={type} options={COLUMN_TYPES} onChange={setType} />
        <button class="btn primary" type="submit" disabled={!name.trim()}>
          Ekle
        </button>
      </form>
    </Sheet>
  );
}
