const CHUNK = /(\d+)|(\D+)/g;

/** Doğal sıralama: 9 < 10, 260 < 260B < 261. Boş değerler sona. */
export function naturalCompare(a: string, b: string): number {
  if (a === b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  const ca = a.match(CHUNK) ?? [];
  const cb = b.match(CHUNK) ?? [];
  for (let i = 0; i < Math.min(ca.length, cb.length); i++) {
    const x = ca[i]!;
    const y = cb[i]!;
    const nx = /^\d/.test(x);
    const ny = /^\d/.test(y);
    if (nx && ny) {
      const d = Number(x) - Number(y);
      if (d !== 0) return d;
      if (x.length !== y.length) return x.length - y.length;
    } else if (nx !== ny) {
      return nx ? -1 : 1;
    } else {
      const c = x.localeCompare(y, "tr", { sensitivity: "base" });
      if (c !== 0) return c;
    }
  }
  return ca.length - cb.length;
}
