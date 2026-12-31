import { group, extension, targets } from "./formats";
import { zipSync } from "fflate";

function media(bytes, from, to, options, report, signal) {
  return new Promise((resolve, reject) => {
    const worker = new Worker("/converter-runtime/media.js");
    function finish(error, data) {
      worker.terminate();
      signal.removeEventListener("abort", cancel);
      if (error) reject(Error(error));
      else resolve(data);
    }
    function cancel() {
      finish("Cancelled");
    }
    if (signal.aborted) return cancel();
    signal.addEventListener("abort", cancel);
    worker.onerror = () =>
      finish("Media engine unavailable. Refresh and try again.");
    worker.onmessage = ({ data }) => {
      if (data.progress) report(Math.round(data.progress * 100) + "%");
      else finish(data.error, data.data);
    };
    worker.postMessage({ bytes, from, to, ...options }, [bytes]);
  });
}
export async function convert(file, to, options, report, signal) {
  const from = extension(file.name),
    category = group(from);
  if (!targets(from).includes(to)) throw Error("Unsupported conversion.");
  if (!file.size) throw Error("This file is empty.");
  if (file.size > 200 * 1024 * 1024) throw Error("Use a file up to 200 MB.");
  let data,
    ext = to;
  if (["Audio", "Video"].includes(category)) {
    report("Loading media engine…");
    data = await media(
      await file.arrayBuffer(),
      from,
      to,
      options,
      report,
      signal,
    );
  } else if (category === "Images") {
    data = await (await import("./images")).image(file, from, to, options);
  } else if (category === "Fonts") {
    const { createFont, woff2, woff2ttf, eot2ttf, ttf2woff, ttf2eot } = (
      await import("fonteditor-core")
    ).default;
    const { zlibSync, unzlibSync } = await import("fflate");
    if (from === "woff2" || to === "woff2")
      await woff2.init("/converter-runtime/woff2.wasm");
    const source = await file.arrayBuffer();
    let sfnt = source;
    if (from === "woff2") sfnt = woff2.decode(source).buffer;
    if (from === "woff")
      sfnt = woff2ttf(source, {
        inflate: (b) => unzlibSync(new Uint8Array(b)),
      });
    if (from === "eot") sfnt = eot2ttf(source);
    const signature = new DataView(sfnt).getUint32(0);
    if (signature !== 65536 && signature !== 0x4f54544f)
      throw Error("Unsupported font data.");
    if (to === "woff2") data = woff2.encode(sfnt);
    else if (to === "woff")
      data = ttf2woff(sfnt, { deflate: (b) => zlibSync(new Uint8Array(b)) });
    else {
      if (signature === 0x4f54544f)
        sfnt = createFont(sfnt, { type: "otf" }).write({
          type: "ttf",
          toBuffer: false,
        });
      data = to === "eot" ? ttf2eot(sfnt) : sfnt;
    }
  } else if (category === "Archives") {
    data = await (await import("./archives")).archive(file, from, to);
  } else if (from === "pdf") {
    const api = await import("/pdf-runtime/engine.js");
    const op = {
      docx: "word",
      xlsx: "excel",
      csv: "excel",
      pptx: "slides",
      png: "images",
      jpg: "images",
      txt: "txt",
    }[to];
    const result = await api.run(
      op,
      [file],
      { format: to.toUpperCase(), imageFormat: to.toUpperCase() },
      report,
    );
    data = result.data;
    if (result.name.endsWith(".zip")) ext = "zip";
  } else if (category === "Spreadsheets") {
    data = await (await import("./tables")).table(file, from, to);
    if (to === "pdf")
      data = await (
        await import("./documents")
      ).documentOutput(data, to, report);
  } else {
    const { extract, documentOutput } = await import("./documents");
    data = await documentOutput(await extract(file, from), to, report);
  }
  const blob = new Blob([data], { type: "application/octet-stream" });
  if (!blob.size) throw Error("No output produced.");
  return {
    blob,
    name: file.name.replace(/(\.tar\.gz|\.[^.]+)$/i, "") + "." + ext,
  };
}
export async function bundle(rows) {
  const files = {};
  for (const [i, r] of rows.entries())
    files[i + 1 + "-" + r.name.replace(/[\\/:]/g, "_")] = new Uint8Array(
      await r.blob.arrayBuffer(),
    );
  return new Blob([zipSync(files, { level: 0 })], { type: "application/zip" });
}
