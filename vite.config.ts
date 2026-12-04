import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  build: {
    target: "es2022",
    sourcemap: true,
    rollupOptions: {
      input: { admin: "index.html", viewer: "viewer.html", background: "background.html" }
    }
  }
});