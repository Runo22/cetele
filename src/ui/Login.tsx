import { useState } from "preact/hooks";
import { MOCK } from "../config";
import { login, useApp } from "../data/store";

const MESSAGES = {
  wrong: "Şifre yanlış.",
  mismatch: "Kullanıcı adı ile şifre eşleşmiyor.",
  network: "Bağlantı yok. İnternete bağlanıp tekrar dene.",
  setup: "Kurulum tamamlanmamış: vault.json bulunamadı.",
} as const;

/** Gerçek bir <form>: iOS Keychain kaydeder ve Face ID ile doldurur. */
export function Login() {
  const { sync } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(sync.error);

  const submit = async (e: Event) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget as HTMLFormElement);
    setBusy(true);
    setError(null);
    try {
      const r = await login(String(f.get("username") ?? ""), String(f.get("password") ?? ""));
      if (r) setError(MESSAGES[r]);
    } catch {
      setError("Giriş yapılamadı.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main class="login">
      <div class="login-logo" aria-hidden="true">
        <img src={`${import.meta.env.BASE_URL}icons/icon.svg`} alt="" width="88" height="88" />
      </div>
      <h1 class="brand">the us list <span class="heart">🤍</span></h1>
      <form class="form" method="post" action="" onSubmit={submit}>
        <label class="field">
          <span class="field-label">Kullanıcı adı</span>
          <input name="username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck={false} required />
        </label>
        <label class="field">
          <span class="field-label">Şifre</span>
          <input name="password" type="password" autocomplete="current-password" required={!MOCK} />
        </label>
        {error && (
          <p class="error-text" role="alert">
            {error}
          </p>
        )}
        <button class="btn primary big" type="submit" disabled={busy}>
          {busy ? "Açılıyor…" : "Gir"}
        </button>
        {MOCK && <p class="muted small">Mock modu: uydurma veri, herhangi bir şifre geçer.</p>}
      </form>
    </main>
  );
}
