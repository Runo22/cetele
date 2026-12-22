import type { ComponentChildren } from "preact";
import { createPortal } from "preact/compat";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { dispatch } from "../data/store";
import { fmtScore, latestRating, trend } from "../data/ratings";
import type { Comments, Person, PersonId, Rating } from "../data/types";
import type { Target } from "../data/ops";

// ---------- ikonlar ----------

const ICONS = {
  shuffle: <path d="M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2c2 0 3.5-1.5 5-3.6M14 9.5C15.5 7.3 16.5 6 18 6h3m-3-3 3 3-3 3" />,
  star: <path d="m12 3 2.8 5.8 6.4.9-4.6 4.5 1.1 6.3-5.7-3-5.7 3 1.1-6.3-4.6-4.5 6.4-.9Z" />,
  back: <path d="M15 5l-7 7 7 7" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  chevron: <path d="M9 5l7 7-7 7" />,
  settings: (
    <>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2.2" />
      <circle cx="9" cy="17" r="2.2" />
    </>
  ),
  more: (
    <>
      <circle cx="12" cy="8" r="3.2" />
      <path d="M5.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5" />
    </>
  ),
  trash: <path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5M10 11v5.5M14 11v5.5" />,
} as const;

export type IconName = keyof typeof ICONS;

/** Basit çizgi ikonlar (currentColor). Emoji/glyph boyutları cihaza göre değiştiği için SVG. */
export function Icon({ name }: { name: IconName }) {
  return (
    <svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      {ICONS[name]}
    </svg>
  );
}

// ---------- güvenli link ----------

export const isHttp = (s: string) => /^https?:\/\/\S+$/i.test(s.trim());

/** Sadece http(s) linkler tıklanabilir; diğerleri düz metin. */
export function SafeLink({ url, children }: { url: string; children?: ComponentChildren }) {
  if (!isHttp(url)) return <span>{children ?? url}</span>;
  return (
    <a href={url.trim()} target="_blank" rel="noopener noreferrer">
      {children ?? url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
    </a>
  );
}

// ---------- alt sayfa ----------

export function Sheet(props: { title?: string; onClose: () => void; children: ComponentChildren; tall?: boolean }) {
  const [closing, setClosing] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const finish = useRef(props.onClose);
  finish.current = props.onClose;
  const close = () => {
    if (timer.current !== undefined) return;
    setClosing(true);
    timer.current = setTimeout(() => finish.current(), 180);
  };
  useLayoutEffect(() => {
    const app = document.getElementById("app");
    const opener = document.activeElement;
    const k = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", k);
    document.body.classList.add("no-scroll");
    if (app) app.inert = true;
    if (!dialog.current?.contains(document.activeElement))
      (dialog.current?.querySelector<HTMLElement>("[autofocus]") ?? dialog.current)?.focus({ preventScroll: true });
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener("keydown", k);
      document.body.classList.remove("no-scroll");
      if (app) app.inert = false;
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  // body'ye taşınır: üst çubuktaki backdrop-filter / sticky, fixed alt sayfayı içine hapsetmesin.
  return createPortal(
    <div class={`sheet-wrap${closing ? " closing" : ""}`}>
      <div class="sheet-backdrop" onClick={close} />
      <div class={`sheet${props.tall ? " tall" : ""}`} ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label={props.title}>
        {props.title && (
          <div class="sheet-head">
            <h2>{props.title}</h2>
            <button type="button" class="icon-btn" aria-label="Kapat" onClick={close}>
              <Icon name="close" />
            </button>
          </div>
        )}
        <div class="sheet-body">{props.children}</div>
      </div>
    </div>,
    document.body,
  );
}

// ---------- yıldızlar ----------

function StarShape({ fill }: { fill: 0 | 0.5 | 1 }) {
  return (
    <svg viewBox="0 0 24 24" class={`star f${fill * 2}`} aria-hidden="true">
      <defs>
        <clipPath id="half-l">
          <rect x="0" y="0" width="12" height="24" />
        </clipPath>
      </defs>
      <path class="star-bg" d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3 6.1 20.6l1.3-6.6L2.5 9.4l6.6-.8z" />
      {fill > 0 && (
        <path
          class="star-fg"
          clip-path={fill === 0.5 ? "url(#half-l)" : undefined}
          d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3 6.1 20.6l1.3-6.6L2.5 9.4l6.6-.8z"
        />
      )}
    </svg>
  );
}

const fillOf = (value: number | null, i: number): 0 | 0.5 | 1 =>
  value === null ? 0 : value >= i + 1 ? 1 : value >= i + 0.5 ? 0.5 : 0;

/** Büyük yarım yıldız girişi: sol yarı .5, sağ yarı tam puan. */
export function StarInput({ value, onChange, label }: { value: number | null; onChange: (v: number) => void; label: string }) {
  return (
    <div class="star-input" role="group" aria-label={label}>
      {[0, 1, 2, 3, 4].map((i) => (
        <span class="star-slot" key={i}>
          <StarShape fill={fillOf(value, i)} />
          <button type="button" class="half left" aria-label={`${i + 0.5} yıldız`} onClick={() => onChange(i + 0.5)} />
          <button type="button" class="half right" aria-label={`${i + 1} yıldız`} onClick={() => onChange(i + 1)} />
        </span>
      ))}
      <span class="star-value">{fmtScore(value)}</span>
    </div>
  );
}

export function StarsReadonly({ value }: { value: number | null }) {
  return (
    <span class="stars-ro" aria-label={value === null ? "Puan yok" : `${fmtScore(value)} yıldız`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <StarShape key={i} fill={fillOf(value, i)} />
      ))}
    </span>
  );
}

/** Kişilerin son puanları: "Ada ★4.5 · Bora ★3" */
export function ScoreLine({ ratings, people }: { ratings: Rating[]; people: Person[] }) {
  const parts = people
    .map((p) => ({ p, r: latestRating(ratings, p.id) }))
    .filter((x) => x.r)
    .map((x) => `${x.p.name} ★${fmtScore(x.r!.score)}`);
  return <span class="score-line">{parts.join(" · ")}</span>;
}

/** Puan bölümü: giriş yapan kişi için giriş, diğerleri salt okunur, geçmiş ve trend. */
export function RatingsBlock(props: {
  ratings: Rating[];
  people: Person[];
  me: PersonId;
  onRate: (score: number) => void;
}) {
  const { ratings, people, me } = props;
  const mine = latestRating(ratings, me);
  const others = people.filter((p) => p.id !== me);
  const history = ratings
    .map((r, i) => ({ r, i }))
    .sort((a, b) => (b.r.date ?? "").localeCompare(a.r.date ?? "") || b.i - a.i);
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? id;
  const myTrend = trend(ratings, me);
  return (
    <section class="block">
      <h3>Puanlar</h3>
      <div class="rating-me">
        <span class="who">
          {nameOf(me)} (sen)
          {myTrend && <span class={`trend ${myTrend}`}> {myTrend === "up" ? "↑" : "↓"}</span>}
        </span>
        <StarInput value={mine?.score ?? null} onChange={props.onRate} label="Puanım" />
        {!mine && <p class="hint">Yıldızın sol yarısı yarım puan, sağ yarısı tam puan.</p>}
      </div>
      {others.map((p) => {
        const r = latestRating(ratings, p.id);
        const t = trend(ratings, p.id);
        return (
          <div class="other-rating" key={p.id}>
            <span class="who">{p.name}</span>
            <StarsReadonly value={r?.score ?? null} />
            <span class="num">{r ? fmtScore(r.score) : "henüz yok"}</span>
            {t && <span class={`trend ${t}`}>{t === "up" ? "↑" : "↓"}</span>}
          </div>
        );
      })}
      {history.length > 0 && (
        <details class="history">
          <summary>Puan geçmişi ({history.length})</summary>
          <ul>
            {history.map(({ r, i }) => (
              <li key={i}>
                <span>{r.date ? fmtDate(r.date) : "tarihsiz"}</span>
                <span>{nameOf(r.by)}</span>
                <span class="num">★{fmtScore(r.score)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

// ---------- otomatik büyüyen textarea ----------

export function AutoTextarea(props: {
  value: string;
  onInput: (v: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  label: string;
  collapse?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [focused, setFocused] = useState(false);
  const [rows, setRows] = useState(1);
  const measure = () => {
    const el = ref.current;
    if (!el) return;
    const min = props.collapse ? 1 : 2;
    if (props.collapse && !focused) return setRows(1);
    el.rows = 1;
    const cs = getComputedStyle(el);
    const lh = parseFloat(cs.lineHeight) || 22;
    const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    const n = Math.max(min, Math.round((el.scrollHeight - pad) / lh));
    el.rows = n;
    setRows(n);
  };
  useLayoutEffect(measure, [props.value, focused]);
  return (
    <textarea
      ref={ref}
      class="auto-ta"
      rows={rows}
      aria-label={props.label}
      placeholder={props.placeholder}
      value={props.value}
      onInput={(e) => props.onInput(e.currentTarget.value)}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        props.onBlur?.();
      }}
    />
  );
}

// ---------- yorumlar ----------

/** Kişinin kendi yorumu: ~800 ms debounce + blur'da setComment. Diğerininki salt okunur. */
export function CommentsBlock({ comments, people, me, target }: { comments: Comments; people: Person[]; me: PersonId; target: Target }) {
  const [text, setText] = useState(comments[me] ?? "");
  const sent = useRef(comments[me] ?? "");
  const draft = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const editing = useRef(false);
  useEffect(() => {
    if (!editing.current) {
      setText(comments[me] ?? "");
      sent.current = comments[me] ?? "";
    }
  }, [comments[me]]);
  const send = (v: string) => {
    clearTimeout(timer.current);
    draft.current = null;
    if (v === sent.current) return;
    sent.current = v;
    void dispatch({ type: "setComment", target, by: me, text: v });
  };
  // iOS geri hareketinde textarea, blur olayı gelmeden kaldırılabilir.
  useLayoutEffect(() => () => {
    clearTimeout(timer.current);
    if (draft.current !== null) send(draft.current);
  }, []);
  const meName = people.find((p) => p.id === me)?.name ?? me;
  return (
    <section class="block">
      <h3>Yorumlar</h3>
      <label class="comment mine">
        <span class="who">{meName}</span>
        <AutoTextarea
          collapse
          label={`${meName} yorumu`}
          placeholder="Yorumunu yaz…"
          value={text}
          onInput={(v) => {
            editing.current = true;
            draft.current = v;
            setText(v);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => send(v), 800);
          }}
          onBlur={() => {
            editing.current = false;
            send(draft.current ?? text);
          }}
        />
      </label>
      {people
        .filter((p) => p.id !== me)
        .map((p) => (
          <div class="comment" key={p.id}>
            <span class="who">{p.name}</span>
            <p class={comments[p.id] ? "comment-text" : "comment-text muted"}>{comments[p.id] || "Henüz yorum yok"}</p>
          </div>
        ))}
    </section>
  );
}

// ---------- düzenlenebilir alanlar (blur'da kaydeder) ----------

export function EditText(props: {
  label: string;
  value: string;
  onSave: (v: string) => void;
  multiline?: boolean;
  placeholder?: string;
  type?: "text" | "url" | "date";
  required?: boolean;
  inputMode?: "text" | "decimal" | "numeric" | "url";
}) {
  const [v, setV] = useState(props.value);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setV(props.value);
  }, [props.value]);
  const save = () => {
    focused.current = false;
    const t = props.type === "date" ? v : v.trim() === v ? v : v.trim();
    if (props.required && !t.trim()) return setV(props.value);
    if (t !== props.value) props.onSave(t);
  };
  return (
    <label class="field">
      <span class="field-label">{props.label}</span>
      {props.multiline ? (
        <AutoTextarea label={props.label} value={v} placeholder={props.placeholder} onInput={(x) => ((focused.current = true), setV(x))} onBlur={save} />
      ) : (
        <input
          type={(props.type ?? "text") as "text"}
          value={v}
          placeholder={props.placeholder}
          inputMode={props.inputMode}
          onFocus={() => (focused.current = true)}
          onInput={(e) => setV(e.currentTarget.value)}
          onBlur={save}
          onKeyDown={(e) => e.key === "Enter" && !props.multiline && e.currentTarget.blur()}
        />
      )}
    </label>
  );
}

export function Select<T extends string>(props: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <label class="field">
      <span class="field-label">{props.label}</span>
      <select value={props.value} onChange={(e) => props.onChange(e.currentTarget.value as T)}>
        {props.options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Toggle(props: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label class="toggle">
      <span>{props.label}</span>
      <input type="checkbox" role="switch" checked={props.checked} onChange={(e) => props.onChange(e.currentTarget.checked)} />
    </label>
  );
}

export function Segmented<T extends string>(props: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div class="segmented" role="tablist" aria-label={props.label}>
      {props.options.map((o) => (
        <button
          type="button"
          role="tab"
          key={o.value}
          aria-selected={props.value === o.value}
          class={props.value === o.value ? "on" : ""}
          onClick={() => props.onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Chips<T extends string>(props: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; children?: ComponentChildren }) {
  return (
    <div class="chips">
      {props.options.map((o) => (
        <button type="button" key={o.value} class={`chip${props.value === o.value ? " on" : ""}`} onClick={() => props.onChange(o.value)}>
          {o.label}
        </button>
      ))}
      {props.children}
    </div>
  );
}

export function TopBar(props: { title: string; back?: string; right?: ComponentChildren }) {
  return (
    <header class="topbar bar3">
      {props.back ? (
        <a class="back" href={props.back} aria-label="Geri">
          <Icon name="back" />
          <span class="back-label">Geri</span>
        </a>
      ) : (
        <span class="back-spacer" />
      )}
      <h1>{props.title}</h1>
      <div class="topbar-right">{props.right}</div>
    </header>
  );
}

/** Basit bir onay penceresi (iOS'ta yerel confirm da iş görür ama PWA'da tutarlı olsun). */
export function confirmAction(msg: string) {
  return window.confirm(msg);
}

export function relativeDay(date: string | null): string {
  if (!date) return "";
  const d = new Date(date.length === 10 ? `${date}T12:00:00` : date);
  if (Number.isNaN(d.getTime())) return "";
  const days = Math.round((startOfDay(new Date()) - startOfDay(d)) / 86400000);
  if (days <= 0) return "bugün";
  if (days === 1) return "dün";
  if (days < 7) return `${days} gün önce`;
  if (days < 60) return `${Math.round(days / 7)} hafta önce`;
  return d.toLocaleDateString("tr-TR", { day: "numeric", month: "short", year: "numeric" });
}

/** "2026-12-13" → "13 Ara 2026" */
export function fmtDate(date: string | null): string {
  if (!date) return "";
  const d = new Date(date.length === 10 ? `${date}T12:00:00` : date);
  if (Number.isNaN(d.getTime())) return date;
  return d.toLocaleDateString("tr-TR", { day: "numeric", month: "short", year: "numeric" });
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** Arama için: küçük harf, Türkçe karakterler sadeleşmiş. */
export function norm(s: string): string {
  return s
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "");
}
