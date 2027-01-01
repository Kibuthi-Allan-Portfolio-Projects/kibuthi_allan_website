// @ts-check
import { defineConfig, fontProviders } from "astro/config";
import tailwindcss from "@tailwindcss/vite";
import sitemap from "@astrojs/sitemap";

// https://astro.build/config
export default defineConfig({
  site: "https://example.com", // TODO(owner): set the real production URL
  session: false,
  integrations: [sitemap()],
  fonts: [
    {
      provider: fontProviders.local(),
      name: "JetBrains Mono",
      cssVariable: "--font-jetbrains-mono",
      fallbacks: ["monospace"],
      options: {
        variants: [
          {
            src: ["./src/assets/fonts/jm400-latin.woff2"],
            weight: "400",
            style: "normal",
          },
          {
            src: ["./src/assets/fonts/jm500-latin.woff2"],
            weight: "500",
            style: "normal",
          },
          {
            src: ["./src/assets/fonts/jm700-latin.woff2"],
            weight: "700",
            style: "normal",
          },
        ],
      },
    },
    {
      provider: fontProviders.local(),
      name: "Roboto",
      cssVariable: "--font-roboto",
      fallbacks: ["sans-serif"],
      options: {
        variants: [
          {
            src: ["./src/assets/fonts/rb400-latin.woff2"],
            weight: "400",
            style: "normal",
          },
          {
            src: ["./src/assets/fonts/rb500-latin.woff2"],
            weight: "500",
            style: "normal",
          },
          {
            src: ["./src/assets/fonts/rb700-latin.woff2"],
            weight: "700",
            style: "normal",
          },
        ],
      },
    },
  ],
  vite: {
    plugins: [tailwindcss()],
  },
});
