import { useEffect, useState } from "preact/hooks";
import { dispatch, photoUrl, useApp } from "../data/store";
import { today } from "../data/ids";
import type { ItemPatch } from "../data/ops";
import type { ListFile } from "../data/types";
import { CommentsBlock, EditText, RatingsBlock, SafeLink, Sheet, Toggle, confirmAction } from "./components";
import { peopleOf } from "./people";

export function ItemSheet({ list, itemId, onClose }: { list: ListFile; itemId: string; onClose: () => void }) {
  const s = useApp();
  const it = list.items.find((i) => i.id === itemId);
  const people = peopleOf(s);
  const me = s.person!;
  if (!it) {
    return (
      <Sheet title="Bulunamadı" onClose={onClose}>
        <p class="empty">Bu öğe silinmiş olabilir.</p>
      </Sheet>
    );
  }
  const patch = (p: ItemPatch) => void dispatch({ type: "patchItem", listId: list.id, itemId: it.id, patch: p });

  return (
    <Sheet title={it.code ? `${it.code} · ${it.title}` : it.title} onClose={onClose} tall>
      <div class="stack">
        {it.photos.length > 0 && (
          <div class="photos">
            {it.photos.map((p) => (
              <Photo key={p} path={p} alt={it.title} />
            ))}
          </div>
        )}

        {list.settings.ratings && (
          <RatingsBlock
            ratings={it.ratings}
            people={people}
            me={me}
            onRate={(score) => void dispatch({ type: "rateItem", listId: list.id, itemId: it.id, by: me, score, date: today() })}
          />
        )}

        {list.settings.checkbox && <Toggle label="Yapıldı" checked={it.done} onChange={(v) => patch({ done: v })} />}

        <CommentsBlock comments={it.comments} people={people} me={me} target={{ kind: "item", listId: list.id, itemId: it.id }} />

        <section class="block">
          <h3>Bilgiler</h3>
          <div class="row-2">
            <EditText label="No" value={it.code} onSave={(v) => patch({ code: v })} />
            <EditText label="Ad" value={it.title} required onSave={(v) => patch({ title: v })} />
          </div>
          <EditText label="Ortak not" multiline value={it.note} onSave={(v) => patch({ note: v })} />
          {list.columns.map((c) => {
            const v = it.values[c.id];
            if (c.type === "bool")
              return <Toggle key={c.id} label={c.name} checked={v === true} onChange={(b) => patch({ values: { [c.id]: b } })} />;
            return (
              <div key={c.id}>
                <EditText
                  label={c.name}
                  type={c.type === "link" ? "url" : "text"}
                  inputMode={c.type === "number" ? "decimal" : c.type === "link" ? "url" : undefined}
                  value={v === null || v === undefined ? "" : typeof v === "number" ? v.toLocaleString("tr-TR", { useGrouping: false }) : String(v)}
                  onSave={(nv) => patch({ values: { [c.id]: nv === "" ? undefined : nv } })}
                />
                {c.type === "link" && typeof v === "string" && v && (
                  <p class="small">
                    <SafeLink url={v} />
                  </p>
                )}
              </div>
            );
          })}
        </section>

        <button
          type="button"
          class="btn danger"
          onClick={() => {
            if (confirmAction(`"${it.title}" silinsin mi? Puanları ve yorumları da silinir.`)) {
              void dispatch({ type: "deleteItem", listId: list.id, itemId: it.id });
              onClose();
            }
          }}
        >
          Sil
        </button>
      </div>
    </Sheet>
  );
}

function Photo({ path, alt }: { path: string; alt: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    photoUrl(path)
      .then((u) => live && (u ? setUrl(u) : setFailed(true)))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [path]);
  if (failed) return <div class="photo missing">Fotoğraf yüklenemedi</div>;
  if (!url) return <div class="photo loading" />;
  return <img class="photo" src={url} alt={alt} />;
}
