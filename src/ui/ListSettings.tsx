import { useState } from "preact/hooks";
import { dispatch, useApp } from "../data/store";
import type { ListPatch } from "../data/ops";
import type { ColumnType } from "../data/types";
import { EditText, Select, TopBar, Toggle, confirmAction, Icon } from "./components";
import { AddColumnSheet, COLUMN_TYPES } from "./create";
import { go, href } from "./router";
import { StatusBadge } from "./Status";

export function ListSettings({ id }: { id: string }) {
  const s = useApp();
  const l = s.lists[id];
  const [addCol, setAddCol] = useState(false);
  const [confirmTitle, setConfirmTitle] = useState("");
  if (!l) {
    return (
      <div class="page">
        <TopBar title="Bulunamadı" back={href({ name: "home" })} />
        <p class="empty">{s.loaded ? "Bu liste yok ya da silinmiş." : "Yükleniyor…"}</p>
      </div>
    );
  }
  const patch = (p: ListPatch) => void dispatch({ type: "patchList", listId: l.id, patch: p });

  const remove = () => {
    if (confirmTitle.trim() !== l.title.trim()) return;
    // Önce bu listeye bağlı aktivitelerin bağını kopar, sonra listeyi sil (doğrulayıcı kuralı).
    for (const a of s.activities.items)
      if (a.listId === l.id) void dispatch({ type: "patchActivity", activityId: a.id, patch: { listId: null } });
    void dispatch({ type: "deleteList", listId: l.id });
    go({ name: "home" }, true);
  };

  return (
    <div class="page">
      <TopBar title="Liste ayarları" back={href({ name: "list", id: l.id, itemId: null })} right={<StatusBadge />} />
      <div class="pad stack">
        <div class="row-2">
          <div class="emoji-field">
            <EditText label="Emoji" value={l.emoji} onSave={(v) => patch({ emoji: v })} />
          </div>
          <EditText label="Başlık" value={l.title} required onSave={(v) => patch({ title: v })} />
        </div>
        <EditText label="Açıklama" multiline value={l.description} onSave={(v) => patch({ description: v })} />
        <EditText
          label="Etiketler (virgülle)"
          value={l.tags.join(", ")}
          onSave={(v) =>
            patch({
              tags: v
                .split(",")
                .map((t) => t.trim())
                .filter(Boolean),
            })
          }
        />

        <section class="block">
          <h3>Mekan</h3>
          <EditText label="Ad" value={l.place.name} onSave={(v) => patch({ place: { name: v } })} />
          <div class="row-2">
            <EditText label="Şube" value={l.place.branch} onSave={(v) => patch({ place: { branch: v } })} />
            <EditText label="Şehir" value={l.place.city} onSave={(v) => patch({ place: { city: v } })} />
          </div>
          <EditText
            label="Link"
            type="url"
            inputMode="url"
            placeholder="https://"
            value={l.place.link}
            onSave={(v) => patch({ place: { link: /^https?:\/\/\S+$/.test(v) ? v : "" } })}
          />
        </section>

        <section class="block">
          <h3>Özellikler</h3>
          <Toggle label="Yıldızlar" checked={l.settings.ratings} onChange={(v) => patch({ settings: { ratings: v } })} />
          <Toggle label="Onay kutusu" checked={l.settings.checkbox} onChange={(v) => patch({ settings: { checkbox: v } })} />
        </section>

        <section class="block">
          <h3>Sütunlar</h3>
          {l.columns.length === 0 && <p class="muted small">Özel sütun yok.</p>}
          {l.columns.map((c) => (
            <div class="column-row" key={c.id}>
              <EditText label="Ad" value={c.name} required onSave={(v) => void dispatch({ type: "patchColumn", listId: l.id, columnId: c.id, patch: { name: v } })} />
              <Select<ColumnType>
                label="Tip"
                value={c.type}
                options={COLUMN_TYPES}
                onChange={(v) => {
                  if (confirmAction(`"${c.name}" sütununun tipi değişsin mi? Çevrilemeyen değerler silinir.`))
                    void dispatch({ type: "patchColumn", listId: l.id, columnId: c.id, patch: { type: v } });
                }}
              />
              <button
                type="button"
                class="icon-btn"
                aria-label={`${c.name} sütununu sil`}
                onClick={() => {
                  if (confirmAction(`"${c.name}" sütunu ve tüm değerleri silinsin mi?`))
                    void dispatch({ type: "deleteColumn", listId: l.id, columnId: c.id });
                }}
              >
                <Icon name="trash" />
              </button>
            </div>
          ))}
          <button type="button" class="btn small" onClick={() => setAddCol(true)}>
            + Sütun ekle
          </button>
        </section>

        <section class="block danger-zone">
          <h3>Listeyi sil</h3>
          <p class="muted small">Onaylamak için listenin başlığını yaz: “{l.title}”</p>
          <input value={confirmTitle} aria-label="Onay için başlık" onInput={(e) => setConfirmTitle(e.currentTarget.value)} />
          <button type="button" class="btn danger" disabled={confirmTitle.trim() !== l.title.trim()} onClick={remove}>
            Listeyi sil
          </button>
        </section>
      </div>
      {addCol && <AddColumnSheet list={l} onClose={() => setAddCol(false)} />}
    </div>
  );
}
