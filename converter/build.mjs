import { build } from "esbuild";
import { mkdirSync, copyFileSync } from "node:fs";
const outdir = "public/converter-runtime";
mkdirSync(outdir, { recursive: true });
for (const file of ["ffmpeg-core.js", "ffmpeg-core.wasm"])
  copyFileSync(
    "node_modules/@ffmpeg/core/dist/umd/" + file,
    outdir + "/" + file,
  );
copyFileSync(
  "node_modules/fonteditor-core/woff2/woff2.wasm",
  outdir + "/woff2.wasm",
);
copyFileSync("converter/media.js", outdir + "/media.js");
await build({
  alias: { gifenc: "gifenc/dist/gifenc.esm.js" },
  entryPoints: ["converter/convert.js"],
  bundle: true,
  splitting: true,
  platform: "browser",
  format: "esm",
  outdir,
  minify: true,
  target: "es2022",
  legalComments: "eof",
  external: [
    "path",
    "fs",
    "node:*",
    "crypto",
    "stream",
    "util",
    "os",
    "module",
    "url",
    "zlib",
    "http",
    "https",
    "child_process",
    "/pdf-runtime/*",
  ],
});
