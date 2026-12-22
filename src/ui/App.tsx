import { watchlist } from "../data/watchlist";
import { WatchlistView } from "./WatchlistView";
import { useRegisterSW } from "virtual:pwa-register/preact";
import { useApp } from "../data/store";
import { ActivityDetail } from "./ActivityDetail";
import { Activities } from "./Activities";
import { Home } from "./Home";
import { ListSettings } from "./ListSettings";
import { ListView } from "./ListView";
import { Login } from "./Login";
import { useRoute } from "./router";
import { Icon } from "./components";

export function App() {
  const s = useApp();
  const route = useRoute();
  let screen;
  if (s.phase === "boot") screen = <div class="splash" aria-busy="true" />;
  else if (s.phase === "setup") screen = <Setup />;
  else if (s.phase === "locked") screen = <Login />;
  else
    switch (route.name) {
      case "home":
        screen = <Home />;
        break;
      case "activities":
        screen = <Activities key={route.status} status={route.status} />;
        break;
      case "activity":
        screen = <ActivityDetail key={route.id} id={route.id} />;
        break;
      case "list": {
        const movies = watchlist(s.lists);
        screen = route.id === movies.id
          ? <WatchlistView list={movies} itemId={route.itemId} />
          : <ListView key={route.id} id={route.id} itemId={route.itemId} />;
        break;
      }
      case "listSettings":
        screen = <ListSettings key={route.id} id={route.id} />;
        break;
    }
  return (
    <>
      {screen}
      <UpdatePrompt />
    </>
  );
}

function Setup() {
  return (
    <main class="login">
      <h1 class="brand">the us list <span class="heart">🤍</span></h1>
      <p>Kurulum tamamlanmamış: <code>vault.json</code> yok.</p>
      <p class="muted small">
        README'deki adımlarla vault'u üretip <code>public/vault.json</code> olarak yükle. Yüklediysen GitHub Pages kaynağının
        "GitHub Actions" olduğundan emin ol.
      </p>
      <button type="button" class="btn primary big" onClick={() => location.reload()}>
        Tekrar dene
      </button>
    </main>
  );
}

/** Yeni sürüm gelince "Yenile" bildirimi. */
function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();
  if (!needRefresh) return null;
  return (
    <div class="toast" role="status">
      <span>Yeni sürüm hazır.</span>
      <button type="button" class="btn small primary" onClick={() => void updateServiceWorker(true)}>
        Yenile
      </button>
      <button type="button" class="icon-btn" aria-label="Kapat" onClick={() => setNeedRefresh(false)}>
        <Icon name="close" />
      </button>
    </div>
  );
}
