import { defineConfig } from "vitest/config";
import type { Plugin } from "vite";
import preact from "@preact/preset-vite";
import { VitePWA } from "vite-plugin-pwa";

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' blob: data:",
  "connect-src 'self' https://api.github.com",
  "manifest-src 'self'",
  "worker-src 'self'",
  "base-uri 'none'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

/** CSP meta etiketi sadece production build'e eklenir (Vite dev sunucusu stilleri inline enjekte eder). */
function csp(): Plugin {
  return {
    name: "cetele-csp",
    apply: "build",
    transformIndexHtml: () => [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: CSP }, injectTo: "head-prepend" }],
  };
}

export default defineConfig({
  base: "/cetele/",
  plugins: [
    preact(),
    csp(),
    VitePWA({
      registerType: "prompt",
      injectRegister: false,
      includeAssets: ["icons/*.png", "icons/icon.svg"],
      manifest: {
        // Görünen ad. Proje/repo adı Çetele olarak kalır.
        name: "the us list 🤍",
        short_name: "the us list",
        lang: "tr",
        display: "standalone",
        start_url: "/cetele/",
        scope: "/cetele/",
        theme_color: "#c2410c",
        background_color: "#faf7f2",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // Sadece uygulama kabuğu. vault.json ve api.github.com asla önbelleğe alınmaz.
        globPatterns: ["**/*.{js,css,html,png,svg}"],
        globIgnores: ["**/vault.json"],
        navigateFallback: "/cetele/index.html",
        runtimeCaching: [],
      },
    }),
  ],
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
