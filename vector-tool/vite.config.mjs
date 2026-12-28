import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("./", import.meta.url));
export default defineConfig({
  root,
  base: "/vector-runtime/",
  publicDir: "public",
  worker: { format: "es" },
  build: {
    outDir: fileURLToPath(new URL("../public/vector-runtime", import.meta.url)),
    emptyOutDir: true,
    rollupOptions: {
      input: fileURLToPath(new URL("./src/app.js", import.meta.url)),
      output: { entryFileNames: "workspace.js", chunkFileNames: "assets/[name]-[hash].js" },
    },
  },
});
