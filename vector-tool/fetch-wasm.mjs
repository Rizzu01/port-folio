import { writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
const binary = new URL("./public/inkvec/inkvec_studio_wasm_bg.wasm", import.meta.url);
const url = "https://contour-studio-gold.vercel.app/inkvec/inkvec_studio_wasm_bg.wasm";
try {
  const response = await fetch(url, { signal: AbortSignal.timeout(25000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const hash = createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
  if (hash !== "a4447b0a78dae607a9281d3764d0f747bcf8572b") throw new Error("Unexpected WASM digest");
  await mkdir(new URL("./public/inkvec/", import.meta.url), { recursive: true });
  await writeFile(binary, bytes);
  console.log("Bundled and verified precision tracing runtime.");
} catch (error) {
  console.warn("Precision tracing binary will be served through the same-origin fallback:", error.message);
}
