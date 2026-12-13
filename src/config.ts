export const config = { owner: "Runo22", repo: "cetele-data", branch: "main" } as const;

export const committer = {
  name: "Runo22",
  email: "34184703+Runo22@users.noreply.github.com",
} as const;

/** Sadece `npm run dev` ile. Production build'de sabit false olur, mock kodu pakete girmez. */
export const MOCK = import.meta.env.DEV && import.meta.env.VITE_MOCK === "1";
