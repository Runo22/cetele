import { useEffect, useRef, useState } from "preact/hooks";
import { dispatch, useApp } from "../data/store";
import { today } from "../data/ids";
import type { ActivityPatch } from "../data/ops";
import type { Activity, Price } from "../data/types";
import {
  CommentsBlock,
  EditText,
  RatingsBlock,
  SafeLink,
  Select,
  Sheet,
  StarInput,
  TopBar,
  confirmAction,
  Icon,
  fmtDate,
} from "./components";
import { NewListSheet, PRICES } from "./create";
import { peopleOf } from "./people";
import { go, href } from "./router";
import { StatusBadge } from "./Status";

export function ActivityDetail({ id }: { id: string }) {
  const s = useApp();
  const a = s.activities.items.find((x) => x.id === id);
  const [sheet, setSheet] = useState<
    null | "done" | "newList" | "link" | "field"
  >(null);
  if (!a) {
    return (
      <div class="page">
        <TopBar title="Bulunamadı" back={href({ name: "home" })} />
        <p class="empty">
          {s.loaded ? "Bu kayıt yok ya da silinmiş." : "Yükleniyor…"}
        </p>
      </div>
    );
  }
  const people = peopleOf(s);
  const me = s.person!;
  const cats = s.meta?.categories ?? [];
  const prios = s.meta?.priorities ?? [];
  const patch = (p: ActivityPatch) =>
    void dispatch({ type: "patchActivity", activityId: a.id, patch: p });
  const list = a.listId ? s.lists[a.listId] : undefined;
  const back = href({ name: "activities", status: a.status });

  const cat = cats.find((c) => c.id === a.category);
  const done = a.status === "done";

  const info = (
    <details class="block fold" open={!done}>
      <summary>
        <h3>Bilgiler</h3>
      </summary>
      <div class="fold-body">
        <div class="row-2">
          <Select
            label="Kategori"
            value={a.category}
            options={cats.map((c) => ({
              value: c.id,
              label: `${c.emoji} ${c.name}`,
            }))}
            onChange={(v) => patch({ category: v })}
          />
          <Select
            label="Öncelik"
            value={a.priority ?? ""}
            options={[
              { value: "", label: "—" },
              ...prios.map((p) => ({ value: p.id, label: p.name })),
            ]}
            onChange={(v) => patch({ priority: v || null })}
          />
        </div>
        <EditText
          label="Yer"
          value={a.place}
          placeholder="Mekan, semt, şehir"
          onSave={(v) => patch({ place: v })}
        />
        <div class="row-2">
          <Select<Price>
            label="Fiyat"
            value={a.price}
            options={PRICES.map((p) => ({ value: p, label: p || "—" }))}
            onChange={(v) => patch({ price: v })}
          />
          <EditText
            label="Ne zaman"
            value={a.plannedFor}
            onSave={(v) => patch({ plannedFor: v })}
          />
        </div>
        {done && (
          <EditText
            label="Yaptığımız tarih"
            type="date"
            value={a.doneAt ?? ""}
            onSave={(v) => v && patch({ doneAt: v })}
          />
        )}
        <EditText
          label="Link"
          type="url"
          inputMode="url"
          value={a.link}
          placeholder="https://"
          onSave={(v) => patch({ link: /^https?:\/\/\S+$/.test(v) ? v : "" })}
        />
        <EditText
          label="Not"
          multiline
          value={a.note}
          onSave={(v) => patch({ note: v })}
        />
        {Object.entries(a.fields).map(([k, v]) => (
          <div class="field-row" key={k}>
            <EditText
              label={k}
              value={v}
              onSave={(nv) => patch({ fields: { [k]: nv } })}
            />
            <button
              type="button"
              class="icon-btn"
              aria-label={`${k} alanını sil`}
              onClick={() =>
                confirmAction(`"${k}" alanı silinsin mi?`) &&
                patch({ fields: { [k]: null } })
              }
            >
              <Icon name="trash" />
            </button>
          </div>
        ))}
        <button
          type="button"
          class="btn small"
          onClick={() => setSheet("field")}
        >
          + Alan ekle
        </button>
      </div>
    </details>
  );

  return (
    <div class="page">
      <TopBar
        title={done ? "Yaptıklarımız" : "Yapacaklarımız"}
        back={back}
        right={<StatusBadge />}
      />
      <div class="pad stack narrow">
        <header class="detail-head">
          <span class="detail-emoji" aria-hidden="true">
            {cat?.emoji ?? "📍"}
          </span>
          <div class="detail-main">
            <TitleInput value={a.title} onSave={(v) => patch({ title: v })} />
            <div class="detail-sub">
              {[cat?.name, a.place, a.price].filter(Boolean).join(" · ")}
              {done && a.doneAt && (
                <span class="done-badge">✓ {fmtDate(a.doneAt)}</span>
              )}
            </div>
            {a.link && (
              <div class="small">
                <SafeLink url={a.link} />
              </div>
            )}
          </div>
        </header>

        <div class="actions">
          {done ? (
            <button
              type="button"
              class="btn"
              onClick={() =>
                confirmAction("Yapacaklarımız'a geri alınsın mı?") &&
                void dispatch({ type: "markPlanned", activityId: a.id })
              }
            >
              Geri al
            </button>
          ) : (
            <button
              type="button"
              class="btn primary big"
              onClick={() => setSheet("done")}
            >
              Yaptık ✓
            </button>
          )}
          {list ? (
            <a
              class="btn"
              href={href({ name: "list", id: list.id, itemId: null })}
            >
              {list.emoji} Listeye git
            </a>
          ) : (
            <>
              <button
                type="button"
                class="btn"
                onClick={() => setSheet("newList")}
              >
                Bu mekan için liste aç
              </button>
              {Object.keys(s.lists).length > 0 && (
                <button
                  type="button"
                  class="btn"
                  onClick={() => setSheet("link")}
                >
                  Var olan listeye bağla
                </button>
              )}
            </>
          )}
        </div>

        {done && (
          <RatingsBlock
            ratings={a.ratings}
            people={people}
            me={me}
            onRate={(score) =>
              void dispatch({
                type: "rateActivity",
                activityId: a.id,
                by: me,
                score,
                date: today(),
              })
            }
          />
        )}
        {done ? (
          <>
            <CommentsBlock
              comments={a.comments}
              people={people}
              me={me}
              target={{ kind: "activity", activityId: a.id }}
            />
            {info}
          </>
        ) : (
          <>
            {info}
            <CommentsBlock
              comments={a.comments}
              people={people}
              me={me}
              target={{ kind: "activity", activityId: a.id }}
            />
          </>
        )}
      </div>

      {sheet === "done" && (
        <DoneSheet
          a={a}
          onClose={() => setSheet(null)}
          onNewList={() => setSheet("newList")}
          onLink={() => setSheet("link")}
        />
      )}
      {sheet === "newList" && (
        <NewListSheet fromActivity={a} onClose={() => setSheet(null)} />
      )}
      {sheet === "link" && (
        <LinkListSheet a={a} onClose={() => setSheet(null)} />
      )}
      {sheet === "field" && (
        <AddFieldSheet a={a} onClose={() => setSheet(null)} />
      )}
    </div>
  );
}

/** "Yaptık ✓": tarih bugün gelir, istenirse puan; sonra liste açma/bağlama seçenekleri. */
function DoneSheet({
  a,
  onClose,
  onNewList,
  onLink,
}: {
  a: Activity;
  onClose: () => void;
  onNewList: () => void;
  onLink: () => void;
}) {
  const s = useApp();
  const me = s.person!;
  const [date, setDate] = useState(today());
  const [score, setScore] = useState<number | null>(null);
  const [then, setThen] = useState<"none" | "new" | "link">("none");
  const submit = (e: Event) => {
    e.preventDefault();
    const d = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : today();
    void dispatch({ type: "markDone", activityId: a.id, doneAt: d });
    if (score !== null)
      void dispatch({
        type: "rateActivity",
        activityId: a.id,
        by: me,
        score,
        date: d,
      });
    if (then === "new") onNewList();
    else if (then === "link") onLink();
    else onClose();
  };
  return (
    <Sheet title="Yaptık ✓" onClose={onClose}>
      <form class="form" onSubmit={submit}>
        <label class="field">
          <span class="field-label">Tarih</span>
          <input
            type="date"
            value={date}
            max={today()}
            onInput={(e) => setDate(e.currentTarget.value)}
          />
        </label>
        <div class="field">
          <span class="field-label">Puanım (isteğe bağlı)</span>
          <StarInput value={score} onChange={setScore} label="Puanım" />
        </div>
        {!a.listId && (
          <Select
            label="Sonra"
            value={then}
            options={[
              { value: "none", label: "Bu kadar" },
              { value: "new", label: "Bu mekan için liste aç" },
              ...(Object.keys(s.lists).length
                ? [{ value: "link" as const, label: "Var olan listeye bağla" }]
                : []),
            ]}
            onChange={setThen}
          />
        )}
        <button class="btn primary" type="submit">
          Kaydet
        </button>
      </form>
    </Sheet>
  );
}

function LinkListSheet({ a, onClose }: { a: Activity; onClose: () => void }) {
  const s = useApp();
  const lists = Object.values(s.lists).sort((x, y) =>
    x.title.localeCompare(y.title, "tr"),
  );
  return (
    <Sheet title="Listeye bağla" onClose={onClose} tall>
      <ul class="rows">
        {lists.map((l) => (
          <li key={l.id}>
            <button
              type="button"
              class="row"
              onClick={() => {
                void dispatch({
                  type: "patchActivity",
                  activityId: a.id,
                  patch: { listId: l.id },
                });
                onClose();
                go({ name: "activity", id: a.id }, true);
              }}
            >
              <span class="row-emoji">{l.emoji}</span>
              <span class="row-main">
                <span class="row-title">{l.title}</span>
                <span class="row-sub">
                  {[l.place.name, l.place.branch].filter(Boolean).join(" · ")}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

function AddFieldSheet({ a, onClose }: { a: Activity; onClose: () => void }) {
  const [k, setK] = useState("");
  const [v, setV] = useState("");
  return (
    <Sheet title="Yeni alan" onClose={onClose}>
      <form
        class="form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!k.trim()) return;
          void dispatch({
            type: "patchActivity",
            activityId: a.id,
            patch: { fields: { [k.trim()]: v.trim() } },
          });
          onClose();
        }}
      >
        <label class="field">
          <span class="field-label">Alan adı</span>
          <input
            value={k}
            required
            autoFocus
            placeholder="ör. Süre"
            onInput={(e) => setK(e.currentTarget.value)}
          />
        </label>
        <label class="field">
          <span class="field-label">Değer</span>
          <input
            value={v}
            placeholder="ör. Akşamlık"
            onInput={(e) => setV(e.currentTarget.value)}
          />
        </label>
        <button class="btn primary" type="submit" disabled={!k.trim()}>
          Ekle
        </button>
      </form>
    </Sheet>
  );
}

/** Büyük başlık: düz metin gibi görünür, dokununca düzenlenir; boş bırakılırsa eski haline döner. */
function TitleInput({
  value,
  onSave,
}: {
  value: string;
  onSave: (v: string) => void;
}) {
  const [v, setV] = useState(value);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setV(value);
  }, [value]);
  return (
    <input
      class="title-input"
      aria-label="Başlık"
      value={v}
      onFocus={() => (focused.current = true)}
      onInput={(e) => setV(e.currentTarget.value)}
      onBlur={() => {
        focused.current = false;
        const t = v.trim();
        if (!t) return setV(value);
        if (t !== value) onSave(t);
      }}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  );
}
