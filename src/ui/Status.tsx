import { useState } from "preact/hooks";
import { discardPending, retry, useApp } from "../data/store";
import { Sheet, confirmAction } from "./components";

const LABEL = {
  saved: "Kaydedildi",
  pending: "Bekliyor",
  saving: "Kaydediliyor",
  refreshing: "Yenileniyor",
  error: "Hata",
  offline: "Çevrimdışı",
} as const;

/** Üst köşedeki küçük durum göstergesi. Dokununca ayrıntı ve "Tekrar dene". */
export function StatusBadge() {
  const { sync } = useApp();
  const [open, setOpen] = useState(false);
  const status = sync.status === "saved" && sync.refreshing ? "refreshing" : sync.status;
  return (
    <>
      <button type="button" class={`status ${status}`} onClick={() => setOpen(true)} aria-label={`Durum: ${LABEL[status]}`}>
        <span class="dot" />
        <span class="status-text">
          {LABEL[status]}
          {sync.pending > 0 && status !== "saved" ? ` (${sync.pending})` : ""}
        </span>
      </button>
      {open && (
        <Sheet title="Senkron durumu" onClose={() => setOpen(false)}>
          <p>
            <strong>{LABEL[status]}</strong>
            {sync.pending > 0 && ` · ${sync.pending} bekleyen değişiklik`}
          </p>
          {sync.status === "offline" && <p class="muted">İnternet gelince bekleyenler otomatik gönderilir.</p>}
          {sync.error && <p class="error-text">{sync.error}</p>}
          <div class="actions">
            <button type="button" class="btn primary" onClick={() => (retry(), setOpen(false))}>
              Tekrar dene
            </button>
            {sync.status === "error" && sync.pending > 0 && (
              <button
                type="button"
                class="btn danger"
                onClick={() => {
                  if (confirmAction("Kaydedilemeyen değişiklikler silinsin mi? Bu geri alınamaz.")) void discardPending();
                }}
              >
                Bekleyenleri at
              </button>
            )}
          </div>
        </Sheet>
      )}
    </>
  );
}
