import { build } from "esbuild";
import { cpSync, mkdirSync } from "node:fs";
const outdir = "public/pdf-runtime";
mkdirSync(outdir, { recursive: true });
for (const [from, to] of Object.entries({
  "pdfjs-dist/build/pdf.worker.min.mjs": "pdf.worker.min.mjs",
  "pdfjs-dist/cmaps": "cmaps",
  "pdfjs-dist/standard_fonts": "standard_fonts",
  "pdfjs-dist/wasm": "wasm",
  "@neslinesli93/qpdf-wasm/dist/qpdf.wasm": "qpdf.wasm",
  "tesseract.js/dist/worker.min.js": "worker.min.js",
  "tesseract.js-core/tesseract-core-lstm.wasm.js":
    "tesseract-core-lstm.wasm.js",
  "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz":
    "eng.traineddata.gz",
}))
  cpSync("node_modules/" + from, outdir + "/" + to, { recursive: true });
await build({
  entryPoints: ["pdf-tool/engine.js"],
  bundle: true,
  splitting: true,
  format: "esm",
  outdir,
  minify: true,
  legalComments: "eof",
  platform: "browser",
  target: "es2022",
  external: [
    "fs",
    "path",
    "module",
    "node:*",
    "crypto",
    "url",
    "util",
    "stream",
    "http",
    "https",
    "os",
    "zlib",
    "child_process",
  ],
});
