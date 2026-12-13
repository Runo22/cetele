import { useEffect, useState } from "preact/hooks";

// Hash tabanlı yönlendirme: GitHub Pages'te 404 olmadan derin bağlantı.

export type Route =
  | { name: "home" }
  | { name: "activities"; status: "planned" | "done" }
  | { name: "activity"; id: string }
  | { name: "list"; id: string; itemId: string | null }
  | { name: "listSettings"; id: string };

export function parse(hash: string): Route {
  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
  switch (parts[0]) {
    case "yapacaklar":
      return { name: "activities", status: "planned" };
    case "yaptiklar":
      return { name: "activities", status: "done" };
    case "aktivite":
      if (parts[1]) return { name: "activity", id: parts[1] };
      break;
    case "liste":
      if (parts[1] && parts[2] === "ayarlar") return { name: "listSettings", id: parts[1] };
      if (parts[1]) return { name: "list", id: parts[1], itemId: parts[2] ?? null };
      break;
  }
  return { name: "home" };
}

export function href(r: Route): string {
  const e = encodeURIComponent;
  switch (r.name) {
    case "home":
      return "#/";
    case "activities":
      return r.status === "planned" ? "#/yapacaklar" : "#/yaptiklar";
    case "activity":
      return `#/aktivite/${e(r.id)}`;
    case "list":
      return r.itemId ? `#/liste/${e(r.id)}/${e(r.itemId)}` : `#/liste/${e(r.id)}`;
    case "listSettings":
      return `#/liste/${e(r.id)}/ayarlar`;
  }
}

export function go(r: Route, replace = false) {
  const h = href(r);
  if (replace) history.replaceState(null, "", h);
  else location.hash = h;
  if (replace) window.dispatchEvent(new HashChangeEvent("hashchange"));
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(location.hash));
  useEffect(() => {
    const on = () => {
      setRoute(parse(location.hash));
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}
