import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// `base` is set via VITE_BASE_PATH at build time so a generated copy of this
// template can be served from a GitHub Pages project path
// (https://<user>.github.io/<repo>/) instead of only a domain root.
export default defineConfig({
  base: process.env.VITE_BASE_PATH ?? "/",
  plugins: [react(), tailwindcss()],
});
