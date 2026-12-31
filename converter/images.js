import { surface, encode, decode } from "../app/tools/image-editor/engine";
async function open(file, from) {
  if (from === "heic" || from === "heif") {
    const { heicTo } = await import("heic-to");
    const bitmap = await heicTo({ blob: file, type: "bitmap" });
    const c = surface(bitmap.width, bitmap.height);
    c.getContext("2d").drawImage(bitmap, 0, 0);
    bitmap.close();
    return c;
  }
  if (from === "svg")
    file = new File([file], file.name, { type: "image/svg+xml" });
  if (from === "tif" || from === "tiff") {
    const U = (await import("utif")).default,
      bytes = await file.arrayBuffer();
    const [first] = U.decode(bytes);
    const c = surface(first.t256[0], first.t257[0]);
    U.decodeImage(bytes, first);
    c.getContext("2d").putImageData(
      new ImageData(new Uint8ClampedArray(U.toRGBA8(first)), c.width, c.height),
      0,
      0,
    );
    return c;
  }
  if (from === "ico" || /\.jfif$/i.test(file.name)) {
    const url = URL.createObjectURL(file);
    try {
      const i = new Image();
      i.src = url;
      await i.decode();
      const c = surface(i.width, i.height);
      c.getContext("2d").drawImage(i, 0, 0);
      return c;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  return decode(file);
}
function bmp(c) {
  const w = c.width,
    h = c.height,
    stride = Math.ceil((w * 3) / 4) * 4;
  const a = new Uint8Array(54 + stride * h),
    v = new DataView(a.buffer);
  a.set([66, 77]);
  for (const [offset, n] of [
    [2, a.length],
    [10, 54],
    [14, 40],
    [18, w],
    [22, h],
    [34, stride * h],
  ])
    v.setUint32(offset, n, true);
  v.setUint16(26, 1, true);
  v.setUint16(28, 24, true);
  const pixels = c.getContext("2d").getImageData(0, 0, w, h).data;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = 54 + (h - 1 - y) * stride + x * 3,
        j = (y * w + x) * 4;
      a[k] = pixels[j + 2];
      a[k + 1] = pixels[j + 1];
      a[k + 2] = pixels[j];
    }
  return a;
}
export async function image(file, from, to, opt) {
  const c = await open(file, from);
  if (["bmp", "jpg", "gif", "pdf"].includes(to)) {
    const g = c.getContext("2d");
    g.globalCompositeOperation = "destination-over";
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
  }
  if (to === "bmp") return bmp(c);
  if (to === "ico") {
    const icon = surface(256, 256),
      s = 256 / Math.max(c.width, c.height),
      w = c.width * s,
      h = c.height * s;
    icon.getContext("2d").drawImage(c, (256 - w) / 2, (256 - h) / 2, w, h);
    const png = await encode(icon, { format: "PNG" }),
      header = new Uint8Array(22);
    header.set([0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 32, 0]);
    const v = new DataView(header.buffer);
    v.setUint32(14, png.size, true);
    v.setUint32(18, 22, true);
    return new Blob([header, png]);
  }
  if (to === "pdf") {
    const { PDFDocument } = await import("pdf-lib");
    const doc = await PDFDocument.create(),
      img = await doc.embedPng(
        await (await encode(c, { format: "PNG" })).arrayBuffer(),
      );
    const w = c.width * 0.75,
      h = c.height * 0.75;
    doc.addPage([w, h]).drawImage(img, { width: w, height: h });
    return doc.save();
  }
  return encode(c, { format: to.toUpperCase(), quality: opt.quality });
}
