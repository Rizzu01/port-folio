export function surface(w, h) {
  w = Math.round(w);
  h = Math.round(h);
  if (!(w > 0 && h > 0 && w <= 16384 && h <= 16384 && w * h <= 32000000))
    throw Error(
      "Use positive dimensions up to 16,384 px per side and 32 megapixels in total.",
    );
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}
export async function decode(file) {
  if (file.size > 60000000) throw Error("Choose an image under 60 MB.");
  if (!/\.(png|jpe?g|webp|gif|avif|svg|bmp)$/i.test(file.name))
    throw Error("Choose a supported image file.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const w = image.naturalWidth,
      h = image.naturalHeight;
    const c = surface(w, h);
    c.getContext("2d").drawImage(image, 0, 0, w, h);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}
export async function htmlImage(file) {
  if (file.size > 2000000) throw Error("Choose an HTML file under 2 MB.");
  const { parseDocument } = await import("htmlparser2");
  const root = document.createElementNS("http://www.w3.org/1999/xhtml", "div");
  root.style.cssText =
    "width:100%;background:white;color:black;overflow-wrap:anywhere";
  function build(node, parent) {
    if (node.type === "text") {
      parent.append(document.createTextNode(node.data));
      return;
    }
    if (
      !/^(html|body|main|aside|section|article|header|footer|div|h[1-6]|p|span|b|i|u|em|strong|ul|ol|li|br|hr|a|table|thead|tbody|tr|th|td|pre|code|small|blockquote|button)$/.test(
        node.name,
      )
    )
      return;
    const el = document.createElement(
      ["html", "body"].includes(node.name) ? "div" : node.name,
    );
    el.style.cssText = node.attribs.style || "";
    parent.append(el);
    for (const child of node.children || []) build(child, el);
  }
  for (const node of parseDocument(await file.text()).children)
    build(node, root);
  return {
    markup: new XMLSerializer().serializeToString(root),
    width: 1200,
    height: 800,
  };
}
async function renderHTML(source, w, h) {
  const img = new Image();
  img.src =
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="' +
        w +
        '" height="' +
        h +
        '"><foreignObject width="100%" height="100%">' +
        source.markup +
        "</foreignObject></svg>",
    );
  await img.decode();
  return img;
}
const loaders = {};
export async function detect(src, portrait) {
  const name = portrait ? "selfie_segmentation" : "face_detection";
  const base = "/image-runtime/" + name + "/";
  const key = portrait ? "SelfieSegmentation" : "FaceDetection";
  if (!window[key]) {
    loaders[key] ??= new Promise((ok, fail) => {
      const s = document.createElement("script");
      s.src = base + name + ".js";
      s.onload = ok;
      s.onerror = () => {
        delete loaders[key];
        fail(Error("Model unavailable. Try again."));
      };
      document.head.append(s);
    });
    await loaders[key];
  }
  const model = new window[key]({ locateFile: (f) => base + f });
  let result;
  try {
    model.setOptions(
      portrait
        ? { modelSelection: 0 }
        : { model: "short", minDetectionConfidence: 0.45 },
    );
    model.onResults((r) => {
      if (portrait) {
        const mask = surface(src.width, src.height);
        mask
          .getContext("2d")
          .drawImage(r.segmentationMask, 0, 0, src.width, src.height);
        result = mask;
      } else
        result = r.detections.map(({ boundingBox: b }) => ({
          x: Math.max(0, b.xCenter - b.width * 0.62),
          y: Math.max(0, b.yCenter - b.height * 0.72),
          w: b.width * 1.24,
          h: b.height * 1.36,
        }));
    });
    const scale = Math.min(1, 1280 / Math.max(src.width, src.height)),
      input = surface(src.width * scale, src.height * scale);
    input.getContext("2d").drawImage(src, 0, 0, input.width, input.height);
    await model.send({ image: input });
    if (!result) throw Error("No model result.");
    return result;
  } finally {
    await model.close();
  }
}
// Remove only matching pixels connected to the sampled background.
function erase(ctx, w, h, o) {
  const data = ctx.getImageData(0, 0, w, h),
    p = data.data;
  const start =
    Math.min(w - 1, Math.floor(o.x * w)) +
    w * Math.min(h - 1, Math.floor(o.y * h));
  const [r, g, b] = p.slice(start * 4, start * 4 + 3),
    limit = 3 * o.tolerance ** 2;
  const queue = new Uint32Array(w * h),
    seen = new Uint8Array(w * h);
  let head = 0,
    tail = 0;
  function add(i) {
    if (seen[i]) return;
    seen[i] = 1;
    const k = i * 4;
    if (
      p[k + 3] &&
      (p[k] - r) ** 2 + (p[k + 1] - g) ** 2 + (p[k + 2] - b) ** 2 > limit
    )
      return;
    p[k + 3] = 0;
    queue[tail++] = i;
  }
  add(start);
  if (o.edges) {
    for (let i = 0; i < w; i++) {
      add(i);
      add(w * (h - 1) + i);
    }
    for (let j = 0; j < h; j++) {
      add(j * w);
      add(j * w + w - 1);
    }
  }
  while (head < tail) {
    const i = queue[head++];
    if (i % w) add(i - 1);
    if (i % w < w - 1) add(i + 1);
    if (i >= w) add(i - w);
    if (i < w * (h - 1)) add(i + w);
  }
  ctx.putImageData(data, 0, 0);
}
function sharpen(ctx, w, h, strength) {
  const data = ctx.getImageData(0, 0, w, h),
    p = data.data,
    src = p.slice();
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++)
      for (let j = 0; j < 3; j++) {
        const i = (y * w + x) * 4 + j;
        p[i] +=
          strength *
          (4 * src[i] -
            src[i - 4] -
            src[i + 4] -
            src[i - 4 * w] -
            src[i + 4 * w]);
      }
  ctx.putImageData(data, 0, 0);
}
export function dimensions(src, id, o) {
  const { width: w, height: h } = src;
  if (id === "resize") {
    if (o.unit === "Percent")
      return [(w * o.percent) / 100, (h * o.percent) / 100];
    if (!o.lock) return [+o.width, +o.height];
    const ratio = o.byHeight ? o.height / h : o.width / w;
    return [w * ratio, h * ratio];
  }
  if (id === "upscale") return [w * o.factor, h * o.factor];
  if (id === "crop") return [o.rect.w * w, o.rect.h * h];
  if (id === "rotate" && o.angle % 180) return [h, w];
  if (id === "html") return [+o.width, +o.height];
  return [w, h];
}
export async function render(src, id, o, preview = false) {
  const [W, H] = dimensions(src, id, o),
    s = preview ? Math.min(1, 1500 / Math.max(W, H)) : 1;
  const c = surface(W * s, H * s),
    w = c.width,
    h = c.height,
    g = c.getContext("2d");
  g.imageSmoothingQuality = "high";
  if (o.format === "JPG" || id === "html" || o.format === "GIF") {
    g.fillStyle = o.bg;
    g.fillRect(0, 0, w, h);
  }
  g.save();
  if (id === "photo")
    g.filter =
      "brightness(" +
      o.brightness +
      "%) contrast(" +
      o.contrast +
      "%) saturate(" +
      o.saturation +
      "%) grayscale(" +
      o.gray +
      "%)";
  if (id === "rotate") {
    g.translate(w / 2, h / 2);
    g.scale(o.flipX ? -1 : 1, o.flipY ? -1 : 1);
    g.rotate((o.angle * Math.PI) / 180);
    const a = o.angle % 180 ? h : w,
      b = o.angle % 180 ? w : h;
    g.drawImage(src, -a / 2, -b / 2, a, b);
  } else if (id === "crop") {
    const r = o.rect;
    g.drawImage(
      src,
      r.x * src.width,
      r.y * src.height,
      r.w * src.width,
      r.h * src.height,
      0,
      0,
      w,
      h,
    );
  } else
    g.drawImage(id === "html" ? await renderHTML(src, W, H) : src, 0, 0, w, h);
  g.restore();
  if (id === "upscale" && o.sharp) sharpen(g, w, h, o.sharp / 120);
  if (id === "remove") {
    if (o.mask) {
      g.globalCompositeOperation = "destination-in";
      g.drawImage(o.mask, 0, 0, w, h);
      g.globalCompositeOperation = "source-over";
    } else erase(g, w, h, o);
  }
  if (id === "blur") {
    for (const r of o.boxes) {
      g.save();
      g.beginPath();
      g.rect(r.x * w, r.y * h, r.w * w, r.h * h);
      g.clip();
      g.filter =
        "blur(" + Math.max(2, (o.blur * Math.min(w, h)) / 1000) + "px)";
      g.drawImage(src, 0, 0, w, h);
      g.restore();
    }
  }
  if (id === "photo" || id === "remove") {
    for (const line of o.lines) {
      g.save();
      g.lineJoin = g.lineCap = "round";
      g.strokeStyle = line.color;
      g.lineWidth = (line.weight * Math.min(w, h)) / 500;
      if (id === "remove") g.globalCompositeOperation = "destination-out";
      g.beginPath();
      for (const [x, y] of line.points) g.lineTo(x * w, y * h);
      g.stroke();
      g.restore();
    }
    if (id === "photo" && o.frame) {
      g.strokeStyle = o.color;
      g.lineWidth = (o.frame * Math.min(w, h)) / 100;
      g.strokeRect(0, 0, w, h);
    }
  }
  if (["meme", "photo", "watermark"].includes(id)) {
    g.globalAlpha = o.opacity / 100;
    const size = (o.size * Math.min(w, h)) / 100;
    g.font = "bold " + size + "px " + o.font;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = o.color;
    if (id === "meme") {
      g.strokeStyle = "#111";
      g.lineWidth = size * 0.105;
      g.lineJoin = "round";
      for (const [text, y] of [
        [o.text, size * 0.85],
        [o.bottom, h - size * 0.85],
      ]) {
        g.strokeText(text, w / 2, y, w * 0.93);
        g.fillText(text, w / 2, y, w * 0.93);
      }
    } else {
      const logo = o.logo;
      const a = logo
        ? Math.min(w * 0.95, size * 4, (h * 0.95 * logo.width) / logo.height)
        : Math.min(w * 0.95, g.measureText(o.text).width);
      const b = logo ? (a * logo.height) / logo.width : size;
      const x = Math.max(a / 2, Math.min(w - a / 2, o.x * w)),
        y = Math.max(b / 2, Math.min(h - b / 2, o.y * h));
      if (logo) g.drawImage(logo, x - a / 2, y - b / 2, a, b);
      else g.fillText(o.text, x, y, w * 0.95);
    }
  }
  return c;
}
export async function encode(c, o) {
  if (o.format === "GIF") {
    const { GIFEncoder, quantize, applyPalette } = await import("gifenc");
    const rgba = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    const palette = quantize(rgba, 256),
      gif = GIFEncoder();
    gif.writeFrame(applyPalette(rgba, palette), c.width, c.height, { palette });
    gif.finish();
    return new Blob([gif.bytes()], { type: "image/gif" });
  }
  const type =
    "image/" + (o.format === "JPG" ? "jpeg" : o.format.toLowerCase());
  return new Promise((resolve, reject) =>
    c.toBlob(
      (b) =>
        b?.type === type
          ? resolve(b)
          : reject(
              Error(
                "This browser cannot export " + o.format + ". Try PNG or JPG.",
              ),
            ),
      type,
      o.quality / 100,
    ),
  );
}
export async function animation(files, o, progress) {
  const { GIFEncoder, quantize, applyPalette } = await import("gifenc");
  const gif = GIFEncoder();
  let c;
  for (const [index, file] of files.entries()) {
    progress("Frame " + (index + 1) + " / " + files.length);
    const img = await decode(file);
    if (!c) c = surface(img.width, img.height);
    const g = c.getContext("2d"),
      s = Math.min(c.width / img.width, c.height / img.height);
    g.fillStyle = o.bg;
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(
      img,
      (c.width - img.width * s) / 2,
      (c.height - img.height * s) / 2,
      img.width * s,
      img.height * s,
    );
    const rgba = g.getImageData(0, 0, c.width, c.height).data;
    const palette = quantize(rgba, 256);
    gif.writeFrame(applyPalette(rgba, palette), c.width, c.height, {
      palette,
      delay: o.delay,
      repeat: 0,
    });
  }
  gif.finish();
  return new Blob([gif.bytes()], { type: "image/gif" });
}
