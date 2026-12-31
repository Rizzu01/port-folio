import { view, render, canvas, bitmap, read, pack, addImage } from "./engine";
import { PDFDocument as PDF } from "pdf-lib";
import { OPS, ImageKind } from "pdfjs-dist/build/pdf.mjs";
function rows(items) {
  const rows = [];
  for (const t of items
    .filter((i) => i.str?.trim())
    .sort((a, b) => b.transform[5] - a.transform[5])) {
    const y = t.transform[5];
    if (!rows.length || Math.abs(rows.at(-1)[0].transform[5] - y) > 3)
      rows.push([]);
    rows.at(-1).push(t);
  }
  return rows.map((row) =>
    row
      .sort((a, b) => a.transform[4] - b.transform[4])
      .map((t) => t.str.trim()),
  );
}
async function reflow(bytes, id) {
  let text;
  if (id === "doc") {
    const m = (await import("mammoth/mammoth.browser.js")).default;
    text = (await m.extractRawText({ arrayBuffer: bytes.buffer })).value;
  } else {
    const { htmlToText } = await import("./html");
    text = htmlToText(new TextDecoder().decode(bytes));
  }
  if (!text.trim()) throw Error("No document text found.");
  const d = await PDF.create();
  let c, ctx, y;
  function start() {
    c = canvas(1190, 1684);
    ctx = c.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = "#171717";
    ctx.font = "24px Arial";
    y = 110;
  }
  start();
  async function print(line) {
    if (y > 1580) {
      await addImage(d, c, 595, 842);
      start();
    }
    ctx.fillText(line, 90, y, 1010);
    y += 35;
  }
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      if (ctx.measureText(line + word).width > 1010) {
        await print(line);
        line = "";
      }
      line += word + " ";
    }
    await print(line);
  }
  await addImage(d, c, 595, 842);
  return { data: await d.save(), name: "document.pdf" };
}
async function images(page, files) {
  const ops = await page.getOperatorList();
  for (const [i, op] of ops.fnArray.entries()) {
    if (![OPS.paintImageXObject, OPS.paintInlineImageXObject].includes(op))
      continue;
    const key = ops.argsArray[i][0];
    const img =
      typeof key === "string"
        ? await new Promise((r) =>
            (key.startsWith("g_") ? page.commonObjs : page.objs).get(key, r),
          )
        : key;
    if (!img) continue;
    const c = canvas(img.width, img.height),
      ctx = c.getContext("2d");
    if (img.bitmap) ctx.drawImage(img.bitmap, 0, 0);
    else {
      const data = ctx.createImageData(c.width, c.height);
      if (img.kind === ImageKind.RGBA_32BPP) data.data.set(img.data);
      else
        for (let j = 0; j < c.width * c.height; j++) {
          const gray =
            img.data[
              Math.floor(j / c.width) * Math.ceil(c.width / 8) +
                ((j % c.width) >> 3)
            ] &
            (128 >> ((j % c.width) % 8))
              ? 255
              : 0;
          for (let k = 0; k < 3; k++)
            data.data[j * 4 + k] =
              img.kind === ImageKind.RGB_24BPP ? img.data[j * 3 + k] : gray;
          data.data[4 * j + 3] = 255;
        }
      ctx.putImageData(data, 0, 0);
    }
    files["image-" + (Object.keys(files).length + 1) + ".png"] = await read(
      await bitmap(c),
    );
  }
}
export async function convert(id, bytes, o, progress) {
  if (id === "html" || id === "doc") return reflow(bytes, id);
  const d = await view(bytes),
    files = {},
    lines = [];
  let ppt;
  try {
    if (id === "slides") {
      const P = (await import("pptxgenjs")).default;
      ppt = new P();
      ppt.layout = "LAYOUT_WIDE";
    }
    for (let i = 1; i <= d.numPages; i++) {
      progress("Reading page " + i + " / " + d.numPages);
      const p = await d.getPage(i);
      if (id === "images" || ppt) {
        const c = await render(p, 2);
        if (ppt) {
          const s = Math.min(13.333 / c.width, 7.5 / c.height),
            w = s * c.width,
            h = s * c.height;
          ppt
            .addSlide()
            .addImage({
              data: c.toDataURL("image/jpeg", 0.94),
              x: (13.333 - w) / 2,
              y: (7.5 - h) / 2,
              w,
              h,
            });
        } else
          files["page-" + i + "." + o.imageFormat.toLowerCase()] = await read(
            await bitmap(
              c,
              o.imageFormat === "PNG" ? "image/png" : "image/jpeg",
            ),
          );
      } else if (id === "assets") await images(p, files);
      else {
        lines.push(...rows((await p.getTextContent()).items));
        if (id === "rename" && (o.name || lines.length)) break;
      }
      p.cleanup();
    }
  } finally {
    await d.destroy();
  }
  if (id === "images" || id === "assets") return pack(files);
  if (ppt)
    return {
      data: await ppt.write({ outputType: "blob" }),
      name: "slides.pptx",
    };
  if (id === "rename") {
    const name = (o.name.trim() || lines[0]?.join(" ") || "")
      .replace(/[\\/:*?"<>|]/g, "-")
      .slice(0, 96);
    if (!name) throw Error("No text found. Enter a filename.");
    return { data: bytes, name: name.replace(/\.pdf$/i, "") + ".pdf" };
  }
  if (!lines.length)
    throw Error("No selectable text. Try OCR for scanned pages.");
  const text = lines.map((row) => row.join(" "));
  if (id === "txt") return { name: "text.txt", data: text.join("\n") };
  if (id === "word") {
    const { Document, Packer, Paragraph } = await import("docx");
    return {
      data: await Packer.toBlob(
        new Document({
          sections: [{ children: text.map((t) => new Paragraph(t)) }],
        }),
      ),
      name: "text.docx",
    };
  }
  if (o.format === "CSV")
    return {
      name: "data.csv",
      data: lines
        .map((row) =>
          row
            .map(
              (v) =>
                '"' + v.replace(/^[=+@-]/, "'$&").replaceAll('"', '""') + '"',
            )
            .join(","),
        )
        .join("\r\n"),
    };
  const Excel = (await import("exceljs/dist/exceljs.min.js")).default;
  const wb = new Excel.Workbook(),
    sheet = wb.addWorksheet("Data");
  sheet.addRows(lines);
  sheet.columns.forEach((col) => (col.width = 25));
  return { name: "data.xlsx", data: await wb.xlsx.writeBuffer() };
}
export async function scan(bytes, o, progress) {
  const { createWorker } = (await import("tesseract.js")).default;
  const base = location.origin + "/pdf-runtime/";
  const d = await view(bytes),
    out = await PDF.create(),
    texts = [];
  const worker = await createWorker("eng", 1, {
    workerPath: base + "worker.min.js",
    corePath: base + "tesseract-core-lstm.wasm.js",
    langPath: base,
    workerBlobURL: false,
  });
  try {
    for (let i = 1; i <= d.numPages; i++) {
      progress("Recognizing page " + i + " / " + d.numPages);
      const c = await render(await d.getPage(i), 2);
      const { data } = await worker.recognize(
        c,
        {},
        { text: true, pdf: o.output !== "TXT" },
      );
      texts.push(data.text);
      if (data.pdf) {
        const src = await PDF.load(data.pdf);
        out.addPage((await out.copyPages(src, [0]))[0]);
      }
    }
  } finally {
    await worker.terminate();
    await d.destroy();
  }
  return o.output === "TXT"
    ? { name: "ocr.txt", data: texts.join("\n") }
    : { name: "searchable.pdf", data: await out.save() };
}
export function deskew(src) {
  const w = 550,
    h = Math.ceil((src.height * w) / src.width),
    c = canvas(w, h),
    ctx = c.getContext("2d");
  ctx.drawImage(src, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h).data,
    points = [];
  for (let y = 10; y < h - 10; y++)
    for (let x = 10; x < w - 10; x++)
      if (pixels[(y * w + x) * 4] < 125) points.push([x, y]);
  let angle = 0,
    best = 0;
  for (let k = -24; k <= 24; k++) {
    const a = (k * Math.PI) / 720,
      bins = new Uint32Array(h + 160);
    for (const [x, y] of points) bins[Math.round(y + x * Math.tan(a)) + 80]++;
    const score = bins.reduce((n, v) => n + v * v, 0);
    if (score > best) {
      best = score;
      angle = a;
    }
  }
  const W = src.width,
    H = src.height,
    dest = canvas(
      W * Math.cos(angle) + H * Math.abs(Math.sin(angle)),
      H * Math.cos(angle) + W * Math.abs(Math.sin(angle)),
    ),
    g = dest.getContext("2d");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, dest.width, dest.height);
  g.translate(dest.width / 2, dest.height / 2);
  g.rotate(angle);
  g.drawImage(src, -W / 2, -H / 2);
  return dest;
}
