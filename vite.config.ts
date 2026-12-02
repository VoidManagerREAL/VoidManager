import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Tauri expects a fixed port and must not have its output cleared.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  clearScreen: false,
  server: { port: 1420, strictPort: true, watch: { ignored: ["**/src-tauri/**"] } },
  build: { target: "es2022" },
  // One version, from package.json, for the About row and the footer; and VoidManager's own addresses
  // (src/brand.ts), from the same environment variables as src-tauri/src/brand.rs. Unset: "".
  define: {
    "import.meta.env.APP_VERSION": JSON.stringify(JSON.parse(readFileSync("package.json", "utf8")).version),
    ...Object.fromEntries(
      ["VOIDMANAGER_GITHUB_REPO", "VOIDMANAGER_GITLAB_PROJECT", "VOIDMANAGER_DISCORD_INVITE", "VOIDMANAGER_DONATE_URL", "VOIDMANAGER_SPONSOR_URL", "VOIDMANAGER_EXTRAS_URL"].map((k) => [`import.meta.env.${k}`, JSON.stringify(process.env[k] ?? "")]),
    ),
  },
});
