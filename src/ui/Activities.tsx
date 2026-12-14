import { useMemo, useState } from "preact/hooks";
import { useApp } from "../data/store";
import type { Activity, ActivityStatus } from "../data/types";
import { average, fmtScore } from "../data/ratings";
import { Chips, Icon, Segmented, Select, TopBar, fmtDate } from "./components";
import { AddCategorySheet, NewActivitySheet } from "./create";
import { go, href } from "./router";
import { StatusBadge } from "./Status";

type Sort = "priority" | "created" | "date";

export function Activities({ status }: { status: ActivityStatus }) {
  const s = useApp();
  const [cat, setCat] = useState("all");
  const [sort, setSort] = useState<Sort>(status === "done" ? "date" : "priority");
  const [sheet, setSheet] = useState<null | "cat" | "new">(null);
  const cats = s.meta?.categories ?? [];
  const prios = s.meta?.priorities ?? [];
  const ids = (s.meta?.people ?? []).map((p) => p.id);
  const sortKey = status === "planned" && sort === "date" ? "priority" : sort;

  const rows = useMemo(() => {
    const rank = (a: Activity) => {
      const i = prios.findIndex((p) => p.id === a.priority);
      return i < 0 ? prios.length : i;
    };
    const items = s.activities.items.filter((a) => a.status === status && (cat === "all" || a.category === cat));
    return items.sort((a, b) => {
      if (sortKey === "priority") return rank(a) - rank(b) || b.createdAt.localeCompare(a.createdAt);
      if (sortKey === "date") return (b.doneAt ?? "").localeCompare(a.doneAt ?? "") || b.createdAt.localeCompare(a.createdAt);
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [s.activities, status, cat, sortKey, prios]);

  const sortOptions: { value: Sort; label: string }[] = [
    { value: "priority", label: "Öncelik" },
    { value: "created", label: "Eklenme" },
    ...(status === "done" ? [{ value: "date" as Sort, label: "Tarih" }] : []),
  ];

  return (
    <div class="page">
      <TopBar title={status === "planned" ? "Yapacaklarımız" : "Yaptıklarımız"} back={href({ name: "home" })} right={<StatusBadge />} />
      <div class="pad">
        <Segmented
          label="Durum"
          value={status}
          options={[
            { value: "planned", label: "Yapacaklarımız" },
            { value: "done", label: "Yaptıklarımız" },
          ]}
          onChange={(v) => go({ name: "activities", status: v }, true)}
        />
      </div>
      <Chips value={cat} options={[{ value: "all", label: "Tümü" }, ...cats.map((c) => ({ value: c.id, label: `${c.emoji} ${c.name}` }))]} onChange={setCat}>
        <button type="button" class="chip add" onClick={() => setSheet("cat")}>
          + Kategori
        </button>
      </Chips>
      <div class="toolbar">
        <Select label="Sırala" value={sortKey} options={sortOptions} onChange={setSort} />
      </div>
      <ul class="rows">
        {rows.length === 0 && <li class="empty">{status === "planned" ? "Yapacak bir şey yok. + ile ekle." : "Henüz yaptığımız bir şey yok."}</li>}
        {rows.map((a) => {
          const c = cats.find((x) => x.id === a.category);
          const p = prios.find((x) => x.id === a.priority);
          return (
            <li key={a.id}>
              <a class="row" href={href({ name: "activity", id: a.id })}>
                <span class="row-emoji">{c?.emoji ?? "•"}</span>
                <span class="row-main">
                  <span class="row-title">{a.title}</span>
                  <span class="row-sub">
                    {[a.place, a.price, status === "done" ? fmtDate(a.doneAt) : a.plannedFor].filter(Boolean).join(" · ")}
                  </span>
                </span>
                {p && status === "planned" && <span class={`tag prio-${prios.indexOf(p)}`}>{p.name}</span>}
                {status === "done" && average(a.ratings, ids) !== null && <span class="avg">★{fmtScore(average(a.ratings, ids))}</span>}
              </a>
            </li>
          );
        })}
      </ul>
      {status === "planned" && (
        <button type="button" class="fab" aria-label="Yapacaklara ekle" onClick={() => setSheet("new")}>
          <Icon name="plus" />
        </button>
      )}
      {sheet === "cat" && <AddCategorySheet onClose={() => setSheet(null)} />}
      {sheet === "new" && <NewActivitySheet onClose={() => setSheet(null)} />}
    </div>
  );
}
