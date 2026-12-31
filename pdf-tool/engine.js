import {
  PDFDocument as PDF,
  PDFName as N,
  PDFHexString,
  PDFDict,
  degrees,
} from "pdf-lib";
import { zipSync } from "fflate";
import * as js from "pdfjs-dist/build/pdf.mjs";
import { convert, scan, deskew } from "./convert";
const base = "/pdf-runtime/";
js.GlobalWorkerOptions.workerSrc = base + "pdf.worker.min.mjs";
export const view = async (bytes) =>
  js.getDocument({
    data: bytes.slice(),
    isEvalSupported: false,
    enableXfa: false,
    cMapUrl: base + "cmaps/",
    cMapPacked: true,
    standardFontDataUrl: base + "standard_fonts/",
    wasmUrl: base + "wasm/",
  }).promise;
export const read = async (f) => new Uint8Array(await f.arrayBuffer());
export function canvas(w, h) {
  if (!w || !h || w * h > 32000000)
    throw Error("Page dimensions are too large or empty.");
  const c = document.createElement("canvas");
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  return c;
}
export async function render(page, scale = 1.6) {
  const v = page.getViewport({ scale });
  const c = canvas(v.width, v.height);
  await page.render({
    canvas: c,
    canvasContext: c.getContext("2d"),
    viewport: v,
  }).promise;
  return c;
}
export const bitmap = (c, type = "image/png", q = 0.9) =>
  new Promise((resolve, reject) =>
    c.toBlob(
      (b) => (b ? resolve(b) : reject(Error("Could not render page"))),
      type,
      q,
    ),
  );
export async function addImage(doc, c, w, h, q) {
  const bytes = await read(await bitmap(c, q ? "image/jpeg" : "image/png", q));
  const img = q ? await doc.embedJpg(bytes) : await doc.embedPng(bytes);
  const p = doc.addPage([w, h]);
  p.drawImage(img, { width: w, height: h });
  return p;
}
function selection(s, n) {
  if (!s?.trim()) return Array.from({ length: n }, (_, i) => i);
  return s.split(",").flatMap((part) => {
    const m = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!m || +m[1] < 1 || +m[1] > n || (m[2] && (+m[2] < 1 || +m[2] > n)))
      throw Error("Use page numbers between 1 and " + n + ", e.g. 1, 3-5.");
    const a = +m[1],
      b = +(m[2] || a);
    return Array.from(
      { length: Math.abs(b - a) + 1 },
      (_, i) => a - 1 + i * Math.sign(b - a),
    );
  });
}
const pdf = (bytes, name = "result.pdf") => ({ name, data: bytes });
export function pack(entries) {
  const names = Object.keys(entries);
  if (!names.length) throw Error("No matching content found.");
  return names.length === 1
    ? pdf(entries[names[0]], names[0])
    : pdf(zipSync(entries, { level: 0 }), "results.zip");
}
async function subset(src, ids) {
  if (!ids.length) throw Error("Keep at least one page.");
  const out = await PDF.create();
  if (new Set(ids).size === ids.length) {
    for (const p of await out.copyPages(src, ids)) out.addPage(p);
  } else for (const i of ids) out.addPage((await out.copyPages(src, [i]))[0]);
  return out.save();
}
async function split(id, src, bytes, opt) {
  const n = src.getPageCount(),
    ids = selection("", n),
    files = {};
  let sets = [];
  if (id === "split")
    sets = opt.ranges.trim()
      ? opt.ranges.split(",").map((s) => selection(s, n))
      : ids.map((i) => [i]);
  else if (id === "size") {
    const limit = Number(opt.mb) * 1000000;
    let start = 0;
    while (start < n) {
      let lo = start + 1,
        hi = n,
        best = start;
      while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        if ((await subset(src, ids.slice(start, mid))).length <= limit) {
          best = mid;
          lo = mid + 1;
        } else hi = mid - 1;
      }
      if (best === start)
        throw Error(
          "Page " +
            (start + 1) +
            " exceeds the limit. Increase MB or compress first.",
        );
      sets.push(ids.slice(start, best));
      start = best;
    }
  } else {
    const d = await view(bytes),
      starts = new Set([0]);
    try {
      if (id === "chapters") {
        for (const b of (await d.getOutline()) || []) {
          const dest =
            typeof b.dest === "string"
              ? await d.getDestination(b.dest)
              : b.dest;
          if (dest)
            starts.add(
              typeof dest[0] === "number"
                ? dest[0]
                : await d.getPageIndex(dest[0]),
            );
        }
      } else
        for (const i of ids) {
          const txt = (await (await d.getPage(i + 1)).getTextContent()).items
            .map((t) => t.str)
            .join(" ");
          if (txt.toLowerCase().includes(opt.phrase.toLowerCase()))
            starts.add(i);
        }
    } finally {
      await d.destroy();
    }
    if (starts.size < 2)
      throw Error("No chapter boundaries found after page 1.");
    const sorted = [...starts].sort((a, b) => a - b);
    sets = sorted.map((a, i) => ids.slice(a, sorted[i + 1]));
  }
  for (const [i, set] of sets.entries())
    files["part-" + (i + 1) + ".pdf"] = await subset(src, set);
  return pack(files);
}
async function join(files, id, opt) {
  const out = await PDF.create(),
    docs = [];
  for (const f of files) {
    if (/\.(png|webp|jpe?g)$/i.test(f.name)) {
      const img = await createImageBitmap(f),
        c = canvas(img.width, img.height);
      c.getContext("2d").drawImage(img, 0, 0);
      img.close();
      const d = await PDF.create();
      await addImage(d, c, c.width * 0.75, c.height * 0.75);
      docs.push(d);
    } else docs.push(await PDF.load(await read(f)));
  }
  if (id === "bates") {
    const filesOut = {};
    let start = +opt.start;
    for (const [i, d] of docs.entries()) {
      stamp(d, id, { ...opt, start });
      start += d.getPageCount();
      filesOut["stamped-" + (i + 1) + ".pdf"] = await d.save();
    }
    return pack(filesOut);
  }
  const batches = await Promise.all(
    docs.map((d) => out.copyPages(d, d.getPageIndices())),
  );
  if (id === "mix") {
    for (let i = 0; i < Math.max(...batches.map((b) => b.length)); i++)
      for (const b of batches) if (b[i]) out.addPage(b[i]);
  } else for (const b of batches) for (const p of b) out.addPage(p);
  return pdf(await out.save());
}
function stamp(d, id, o) {
  for (const [i, p] of d.getPages().entries()) {
    const { width: w, height: h } = p.getSize();
    if (id === "header") {
      if (!o.header && !o.footer) throw Error("Enter a header or footer.");
      p.drawText(o.header, { x: 20, y: h - 24, size: 11 });
      p.drawText(o.footer, { x: 20, y: 14, size: 11 });
    } else if (id === "watermark") {
      if (!o.text.trim()) throw Error("Enter watermark text or select a logo.");
      const size = Math.min(68, (w * 1.4) / o.text.length);
      p.drawText(o.text, {
        x: w * 0.21,
        y: h * 0.36,
        size,
        opacity: o.opacity / 100,
        rotate: degrees(30),
      });
    } else {
      const value =
        id === "bates"
          ? o.prefix + String(+o.start + i).padStart(6, "0")
          : String(+o.start + i);
      p.drawText(value, {
        size: 11,
        x: o.position.includes("center")
          ? w / 2 - value.length * 3
          : w - 24 - value.length * 7,
        y: o.position.startsWith("Top") ? h - 24 : 16,
      });
    }
  }
}
function bookmarks(d, text) {
  const ctx = d.context,
    root = ctx.obj({ Type: "Outlines" }),
    ref = ctx.register(root);
  const items = text
    .trim()
    .split("\n")
    .map((s) => {
      const m = s.trim().match(/^(\d+)\s+(.+)$/);
      if (!m || +m[1] < 1 || +m[1] > d.getPageCount())
        throw Error("Use a valid page and a title on each line.");
      const node = ctx.obj({
        Parent: ref,
        Title: PDFHexString.fromText(m[2]),
        Dest: [d.getPage(+m[1] - 1).ref, "Fit"],
      });
      return { node, ref: ctx.register(node) };
    });
  items.forEach(({ node }, i) => {
    if (i) node.set(N.of("Prev"), items[i - 1].ref);
    if (items[i + 1]) node.set(N.of("Next"), items[i + 1].ref);
  });
  root.set(N.of("First"), items[0].ref);
  root.set(N.of("Last"), items.at(-1).ref);
  root.set(N.of("Count"), ctx.obj(items.length));
  d.catalog.set(N.of("Outlines"), ref);
}
async function qpdf(bytes, id, o) {
  if (id === "protect" && o.password !== o.confirm)
    throw Error("Passwords must match.");
  const create = (await import("@neslinesli93/qpdf-wasm")).default;
  const q = await create({
    noInitialRun: true,
    locateFile: () => base + "qpdf.wasm",
    printErr: () => {},
  });
  q.FS.writeFile("/input.pdf", bytes);
  const args =
    id === "protect" ? ["--encrypt", o.password, o.password, "256", "--"] : [];
  const code = q.callMain(["/input.pdf", ...args, "/output.pdf"]);
  if (code !== 0 && code !== 3)
    throw Error(
      "Could not process this PDF. Try a readable, unprotected source.",
    );
  return pdf(q.FS.readFile("/output.pdf"));
}
export function paint(c, marks) {
  const ctx = c.getContext("2d");
  for (const m of marks) {
    if (m.mode === "Link") continue;
    const { mode, color, text, size } = m;
    const x = m.x * c.width,
      y = m.y * c.height,
      w = m.w * c.width,
      h = m.h * c.height;
    ctx.save();
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = (2 * c.width) / 800;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.font =
      (mode === "Signature" ? "italic " : "") +
      (size * c.width) / 800 +
      "px " +
      (mode === "Signature" ? "Georgia" : "Arial");
    ctx.textBaseline = "top";
    if (mode === "Draw") {
      ctx.beginPath();
      m.path.forEach(([a, b]) => ctx.lineTo(a * c.width, b * c.height));
      ctx.stroke();
    } else if (mode === "Image") ctx.drawImage(m.image, x, y, w, h);
    else if (mode === "Box" || mode === "Text field" || mode === "Checkbox")
      ctx.strokeRect(x, y, w, h);
    else if (["Highlight", "Whiteout", "Redact"].includes(mode)) {
      if (mode === "Highlight") {
        ctx.fillStyle = "#ffda00";
        ctx.globalAlpha = 0.42;
      } else ctx.fillStyle = mode === "Redact" ? "#000" : "#fff";
      ctx.fillRect(x, y, w, h);
    } else {
      if (mode === "Replace") {
        ctx.fillStyle = "white";
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = color;
      }

      if (mode === "Replace") ctx.fillText(text, x, y, w);
      else ctx.fillText(text, x, y);
    }
    ctx.restore();
  }
}
function attachLink(pdf, m, viewport) {
  const page = pdf.getPage(m.page - 1);
  const w = viewport?.width ?? page.getWidth(),
    h = viewport?.height ?? page.getHeight();
  const point = (x, y) =>
    viewport ? viewport.convertToPdfPoint(x * w, y * h) : [x * w, (1 - y) * h];
  const [a, b] = point(m.x, m.y),
    [c, d] = point(m.x + m.w, m.y + m.h);
  const annotation = {
    Type: "Annot",
    Subtype: "Link",
    Rect: [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)],
    Border: [0, 0, 0],
  };
  if (m.toPage) {
    annotation.Dest = [pdf.getPage(m.toPage - 1).ref, "Fit"];
  } else {
    if (!/^(https?:\/\/|mailto:|tel:)/i.test(m.uri))
      throw Error("Invalid link");
    const hex = Array.from(new TextEncoder().encode(m.uri), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("");
    annotation.A = { S: "URI", URI: PDFHexString.of(hex) };
  }
  page.node.addAnnot(pdf.context.register(pdf.context.obj(annotation)));
}
async function visual(id, bytes, o, progress) {
  const d = await view(bytes),
    out = await PDF.create();
  const original = ["edit", "sign"].includes(id) ? await PDF.load(bytes) : null;
  if (
    id === "edit" &&
    o.marks?.length &&
    o.marks.every((m) => m.mode === "Link")
  ) {
    try {
      for (const m of o.marks) {
        const p = await d.getPage(m.page);
        attachLink(original, m, p.getViewport({ scale: 1 }));
      }
      return pdf(await original.save());
    } finally {
      await d.destroy();
    }
  }
  let sheet;
  const count = id === "nup" ? +o.count : 1,
    cols = count === 9 ? 3 : 2,
    rows = Math.ceil(count / cols);
  try {
    for (let i = 0; i < d.numPages; i++) {
      progress("Rendering page " + (i + 1) + " / " + d.numPages);
      const p = await d.getPage(i + 1),
        { width: w, height: h } = p.getViewport({ scale: 1 });
      const quality = {
        Smallest: [0.85, 0.5],
        Balanced: [1.3, 0.68],
        High: [2, 0.84],
      }[o.quality] || [1.3, 0.68];
      const marks = o.marks?.filter((m) => m.page === i + 1) || [];
      const source = original?.getPage(i);
      const box = source?.getCropBox();
      const overlay =
        source &&
        !source.getRotation().angle &&
        !box.x &&
        !box.y &&
        !marks.some((m) => ["Replace", "Whiteout"].includes(m.mode));
      if (source && !marks.length) {
        out.addPage((await out.copyPages(original, [i]))[0]);
        continue;
      }
      let c = overlay
        ? canvas(2 * w, 2 * h)
        : await render(p, id === "compress" ? quality[0] : 2);
      if (id === "compress") await addImage(out, c, w, h, quality[1]);
      else if (id === "half") {
        const side = o.direction.startsWith("Left"),
          a = side ? w / 2 : w,
          b = side ? h : h / 2;
        for (let j = 0; j < 2; j++) {
          const part = canvas(a * 2, b * 2);
          part
            .getContext("2d")
            .drawImage(c, side ? -j * a * 2 : 0, side ? 0 : -j * b * 2);
          await addImage(out, part, a, b);
        }
      } else if (id === "resize" || id === "nup") {
        const [W, H] =
          id === "nup" && count === 2
            ? [842, 595]
            : { A3: [842, 1191], Letter: [612, 792] }[o.sheet] || [595, 842];
        const k = i % count;
        if (!k) sheet = out.addPage([W, H]);
        const a = W / (id === "nup" ? cols : 1),
          b = H / (id === "nup" ? rows : 1),
          pad = +o.margin || 0;
        const s = Math.min((a - pad * 2) / w, (b - pad * 2) / h);
        if (s <= 0) throw Error("Use smaller padding.");
        const img = await out.embedPng(await read(await bitmap(c)));
        sheet.drawImage(img, {
          x: (k % cols) * a + (a - s * w) / 2,
          y: H - (Math.floor(k / cols) + 1) * b + (b - s * h) / 2,
          width: w * s,
          height: h * s,
        });
      } else {
        if (id === "deskew") c = deskew(c);
        if (id === "flip" || id === "gray") {
          const dest = canvas(c.width, c.height),
            ctx = dest.getContext("2d");
          if (id === "gray") ctx.filter = "grayscale(100%)";
          else if (o.axis === "Horizontal")
            ctx.setTransform(-1, 0, 0, 1, c.width, 0);
          else ctx.setTransform(1, 0, 0, -1, 0, c.height);
          ctx.drawImage(c, 0, 0);
          c = dest;
        }
        paint(c, marks);
        let page;
        if (overlay) {
          page = out.addPage((await out.copyPages(original, [i]))[0]);
          const layer = await out.embedPng(await read(await bitmap(c)));
          page.drawImage(layer, { width: w, height: h });
        } else page = await addImage(out, c, w, h);
      }
      p.cleanup();
    }
  } finally {
    await d.destroy();
  }
  // Resolve destinations after all output page references exist.
  for (const mark of o.marks || []) {
    if (mark.mode === "Link") attachLink(out, mark);
  }
  const data = await out.save();
  if (id === "compress" && data.length >= bytes.length)
    throw Error(
      "Already smaller than this output. Try Smallest quality or keep the original.",
    );
  return pdf(data);
}
export async function run(id, files, o = {}, progress = () => {}) {
  if (["merge", "mix", "pictures", "bates"].includes(id))
    return join(files, id, o);
  const bytes = await read(files[0]);
  if (id === "flow") {
    let data = bytes;
    for (const step of o.flow) {
      const key = {
        "Rotate 90°": "rotate",
        Grayscale: "gray",
        "Page numbers": "number",
        Flatten: "flatten",
        Compress: "compress",
        "Remove annotations": "clean",
      }[step];
      const result = await run(
        key,
        [new Blob([data])],
        {
          angle: "90",
          start: 1,
          position: "Bottom right",
          quality: "Smallest",
        },
        progress,
      );
      data = result.data;
    }
    return pdf(data);
  }
  if (id === "protect" || id === "repair") return qpdf(bytes, id, o);
  if (id === "open") {
    if (!o.password) throw Error("Enter the current password.");
    const d = await js.getDocument({
      data: bytes.slice(),
      password: o.password,
      isEvalSupported: false,
    }).promise;
    const out = await PDF.create();
    try {
      for (let i = 1; i <= d.numPages; i++) {
        const page = await d.getPage(i),
          v = page.getViewport({ scale: 1 });
        await addImage(out, await render(page, 2), v.width, v.height);
      }
    } finally {
      await d.destroy();
    }
    return pdf(await out.save());
  }
  if (
    [
      "doc",
      "html",
      "word",
      "excel",
      "slides",
      "images",
      "txt",
      "assets",
      "rename",
    ].includes(id)
  )
    return convert(id, bytes, o, progress);
  if (id === "ocr") return scan(bytes, o, progress);
  if (
    [
      "edit",
      "sign",
      "redact",
      "compress",
      "half",
      "flatten",
      "flip",
      "gray",
      "resize",
      "nup",
      "deskew",
    ].includes(id)
  )
    return visual(id, bytes, o, progress);
  const d = await PDF.load(bytes),
    n = d.getPageCount();
  if (["size", "match", "chapters", "split"].includes(id))
    return split(id, d, bytes, o);
  if (["extract", "organize", "delete"].includes(id)) {
    const ids = selection(o.pages, n);
    return pdf(
      await subset(
        d,
        id === "delete"
          ? d.getPageIndices().filter((i) => !ids.includes(i))
          : ids,
      ),
    );
  }
  if (id === "watermark" && o.logo?.size) {
    const img = await createImageBitmap(o.logo),
      c = canvas(img.width, img.height);
    c.getContext("2d").drawImage(img, 0, 0);
    img.close();
    const stampImage = await d.embedPng(await read(await bitmap(c)));
    for (const p of d.getPages()) {
      const { width, height } = p.getSize(),
        scale = Math.min((0.55 * width) / c.width, (0.45 * height) / c.height);
      p.drawImage(stampImage, {
        x: (width - c.width * scale) / 2,
        y: (height - c.height * scale) / 2,
        width: c.width * scale,
        height: c.height * scale,
        opacity: +o.opacity / 100,
      });
    }
  } else if (id === "rotate")
    for (const i of new Set(selection(o.optional, n))) {
      const p = d.getPage(i);
      p.setRotation(degrees((p.getRotation().angle + Number(o.angle)) % 360));
    }
  else if (id === "form") {
    const form = d.getForm();
    for (const m of o.marks) {
      const page = d.getPage(m.page - 1);
      if (
        page.getRotation().angle ||
        page.getCropBox().x ||
        page.getCropBox().y
      )
        throw Error("Flatten rotated or offset pages first.");
      const { width, height } = page.getCropBox();
      const field =
        m.mode === "Checkbox"
          ? form.createCheckBox(m.text)
          : form.createTextField(m.text);
      field.addToPage(page, {
        x: m.x * width,
        y: (1 - m.y - m.h) * height,
        width: m.w * width,
        height: m.h * height,
      });
    }
  } else if (id === "bookmarks") bookmarks(d, o.outline);
  else if (id === "meta") {
    d.setTitle(o.title);
    d.setAuthor(o.author);
    d.setSubject(o.subject);
    d.setKeywords(o.keywords.split(","));
    d.catalog.delete(N.of("Metadata"));
  } else if (id === "clean")
    for (const p of d.getPages()) {
      const arr = p.node.Annots();
      if (arr)
        for (let i = arr.size() - 1; i >= 0; i--)
          if (
            arr.lookup(i, PDFDict).get(N.of("Subtype"))?.toString() !==
            "/Widget"
          )
            arr.remove(i);
    }
  else if (id === "crop")
    for (const p of d.getPages()) {
      const box = p.getCropBox(),
        w = box.width - o.left - o.right,
        h = box.height - o.top - o.bottom;
      if (w <= 0 || h <= 0) throw Error("Margins exceed page dimensions.");
      p.setCropBox(box.x + Number(o.left), box.y + Number(o.bottom), w, h);
    }
  else if (["header", "number", "bates", "watermark"].includes(id))
    stamp(d, id, o);
  else throw Error("Select a tool.");
  return pdf(await d.save());
}
