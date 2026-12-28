import { demo } from "./demo.js";
import { svg, pdf, eps } from "./export.js";

const $ = (id) => document.getElementById(id);
const original = $("original"),
  regions = $("regions"),
  output = $("output");
const originalCtx = original.getContext("2d", { willReadFrequently: true });
const regionCtx = regions.getContext("2d");
let map,
  vector,
  worker,
  filename,
  sourceNote = "",
  selected = 1,
  mode = "vector",
  loadId = 0;
let history = [],
  stroke = null;
const say = (message) => {
  $("status").textContent = message;
};

function sizeStage() {
  const viewport = $("viewport");
  const fit = Math.min(
    (viewport.clientWidth - 38) / original.width,
    (viewport.clientHeight - 38) / original.height,
  );
  const scale = fit * Number($("zoom").value);
  $("stage").style.width = Math.max(1, original.width * scale) + "px";
  $("stage").style.height = Math.max(1, original.height * scale) + "px";
}
new ResizeObserver(sizeStage).observe($("viewport"));

function setMode(next) {
  mode = next;
  for (const button of document.querySelectorAll("[data-mode]"))
    button.setAttribute("aria-pressed", button.dataset.mode === mode);
  original.hidden =
    !["original", "compare"].includes(mode) &&
    !(mode === "vector" && !output.firstChild);
  output.hidden = !["vector", "compare"].includes(mode);
  regions.hidden = mode !== "repair";
  $("compareTools").hidden = mode !== "compare";
  $("repairTools").hidden = mode !== "repair";
  $("paletteHint").textContent =
    mode === "repair"
      ? "Choose an ink and paint the region map. The first swatch erases."
      : "Select a swatch to change its color.";
  output.style.clipPath =
    mode === "compare" ? "inset(0 0 0 " + $("split").value + "%)" : "";
  // Clip both layers so transparent vector pixels reveal the checkerboard.
  original.style.clipPath =
    mode === "compare" ? "inset(0 " + (100 - $("split").value) + "% 0 0)" : "";
}
document
  .querySelectorAll("[data-mode]")
  .forEach((b) => (b.onclick = () => setMode(b.dataset.mode)));
$("split").oninput = () => setMode("compare");
$("zoom").onchange = sizeStage;

function paintMap() {
  const image = regionCtx.createImageData(map.width, map.height);
  map.labels.forEach((label, i) => image.data.set(map.palette[label], i * 4));
  regionCtx.putImageData(image, 0, 0);
}
function swatches() {
  $("palette").replaceChildren();
  map.palette.forEach((color, i) => {
    const button = document.createElement("button");
    button.className = "swatch";
    const name = i ? "Ink " + i : "Transparent eraser";
    button.title = name;
    button.setAttribute("aria-label", name);
    button.setAttribute("aria-pressed", i === selected);
    if (i)
      button.style.backgroundColor =
        "rgba(" + [...color.slice(0, 3), color[3] / 255].join(",") + ")";
    else button.textContent = "∅";
    button.onclick = () => {
      selected = i;
      swatches();
    };
    $("palette").append(button);
  });
  $("inkLabel").hidden = !selected;
  if (selected)
    $("ink").value =
      "#" +
      map.palette[selected]
        .slice(0, 3)
        .map((n) => n.toString(16).padStart(2, "0"))
        .join("");
}
function process(resegment) {
  worker?.terminate();
  const job = new Worker(new URL("./worker.js", import.meta.url), {
    type: "module",
  });
  worker = job;
  vector = null;
  $("download").disabled = true;
  setMode(mode);
  say("Tracing artwork…");
  function finish() {
    job.terminate();
    worker = null;
  }
  function error(message) {
    finish();
    say(message || "Tracing failed. Try fewer colors or a smaller image.");
  }
  job.onerror = () => {
    if (worker === job) error();
  };
  job.onmessage = ({ data }) => {
    if (worker !== job) return;
    if (data.progress) {
      say("Tracing · " + data.progress);
      return;
    }
    if (data.error) {
      error(
        $("engine").value === "inkvec"
          ? "Precision tracing could not finish. Try the Classic engine or a smaller image."
          : data.error,
      );
      return;
    }
    finish();
    map = data.map;
    vector = data.vector;
    selected = Math.min(selected, map.palette.length - 1);
    paintMap();
    swatches();
    output.innerHTML = vector.sourceSvg || svg(vector);
    setMode(mode);
    $("download").disabled = false;
    const inks =
      vector.inks ?? new Set(vector.shapes.map((shape) => shape.label)).size;
    const paths = vector.shapesCount ?? vector.shapes.length;
    say(
      [
        `${inks} ${inks === 1 ? "ink" : "inks"}`,
        `${paths} ${paths === 1 ? "path" : "paths"}`,
        sourceNote,
      ]
        .filter(Boolean)
        .join(" · "),
    );
  };
  const settings = {
    engine: $("engine").value,
    moduleUrl: new URL("/vector-runtime/inkvec/inkvec_studio_wasm.js", location.origin).href,
    colors: Number($("colors").value),
    detail: $("detail").value,
  };
  if (resegment || !map) {
    map = null;
    $("palette").replaceChildren();
    $("inkLabel").hidden = true;
  }
  if (!map || settings.engine === "inkvec")
    settings.pixels = originalCtx.getImageData(
      0,
      0,
      original.width,
      original.height,
    );
  job.postMessage(
    { ...settings, map },
    settings.pixels ? [settings.pixels.data.buffer] : [],
  );
}

function setSource(image, name, w, h) {
  const scale = Math.min(
    1,
    Math.sqrt(2_000_000 / (w * h)),
    8192 / Math.max(w, h),
  );
  const width = Math.max(1, Math.floor(scale * w)),
    height = Math.max(1, Math.floor(scale * h));
  regions.width = original.width = width;
  regions.height = original.height = height;
  originalCtx.drawImage(image, 0, 0, width, height);
  filename = name;
  $("filename").textContent = filename;
  $("dimensions").textContent = width + " × " + height;
  sourceNote = scale < 1 ? "resized from " + w + " × " + h : "";
  output.replaceChildren();
  stroke = null;
  history = [];
  selected = 1;
  $("undo").disabled = true;
  $("zoom").value = "1";
  sizeStage();
  setMode("vector");
  process(true);
}
async function open(file) {
  if (!file) return;
  const id = ++loadId;
  if (
    !/\.(png|jpe?g|gif|bmp|webp)$/i.test(file.name) &&
    !/^image\/(png|jpeg|gif|bmp|webp)$/.test(file.type)
  ) {
    say("Choose a PNG, JPG, GIF, BMP, or WebP image.");
    return;
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (id === loadId)
      setSource(image, file.name, image.naturalWidth, image.naturalHeight);
  } catch {
    if (id === loadId) say("That image could not be decoded.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
$("upload").onclick = () => $("file").click();
$("file").onchange = (e) => {
  open(e.target.files[0]);
  e.target.value = "";
};
for (const event of ["dragover", "drop"])
  window.addEventListener(event, (e) => {
    e.preventDefault();
    document.body.classList.toggle("dragging", event === "dragover");
    if (event === "drop") open(e.dataTransfer.files[0]);
  });
window.addEventListener("dragleave", (e) => {
  if (!e.relatedTarget) document.body.classList.remove("dragging");
});
window.addEventListener("paste", (e) => {
  if (e.clipboardData.files.length) open(e.clipboardData.files[0]);
});
$("colors").oninput = () => {
  $("count").value = $("colors").value;
};
$("colors").onchange = () => {
  history = [];
  $("undo").disabled = true;
  process(true);
};
$("engine").onchange = () => process(false);
$("detail").onchange = () => process(false);
$("ink").onchange = () => {
  if (!map || !selected) return;
  const before = map.palette[selected];
  pushHistory({ label: selected, color: [...before] });
  const rgb = $("ink")
    .value.slice(1)
    .match(/../g)
    .map((n) => parseInt(n, 16));
  map.palette[selected] = [...rgb, before[3]];
  paintMap();
  swatches();
  process(false);
};

function pushHistory(entry) {
  history.push(entry);
  if (history.length > 16) history.shift();
  $("undo").disabled = false;
}
$("undo").onclick = () => {
  if (!map || !history.length) return;
  const last = history.pop();
  if (last.labels) map.labels = last.labels;
  else map.palette[last.label] = last.color;
  $("undo").disabled = !history.length;
  paintMap();
  swatches();
  process(false);
};
function position(event) {
  const rect = regions.getBoundingClientRect();
  return [
    Math.max(
      0,
      Math.min(
        map.width - 1,
        Math.floor(((event.clientX - rect.left) * map.width) / rect.width),
      ),
    ),
    Math.max(
      0,
      Math.min(
        map.height - 1,
        Math.floor(((event.clientY - rect.top) * map.height) / rect.height),
      ),
    ),
  ];
}
function flood(x, y) {
  const { labels, width, height } = map;
  const start = y * width + x,
    old = labels[start];
  if (old === selected) return;
  const todo = new Int32Array(labels.length);
  let head = 0,
    tail = 0;
  function add(i) {
    if (labels[i] === old) {
      labels[i] = selected;
      todo[tail++] = i;
    }
  }
  add(start);
  while (head < tail) {
    const i = todo[head++],
      col = i % width;
    if (col > 0) add(i - 1);
    if (col + 1 < width) add(i + 1);
    if (i >= width) add(i - width);
    if (i + width < width * height) add(i + width);
  }
  paintMap();
}
function dab(x, y) {
  const radius = (Number($("brush").value) - 1) / 2;
  for (
    let j = Math.max(0, y - radius);
    j <= Math.min(map.height - 1, y + radius);
    j++
  ) {
    for (
      let i = Math.max(0, x - radius);
      i <= Math.min(map.width - 1, x + radius);
      i++
    ) {
      if ((i - x) ** 2 + (j - y) ** 2 <= radius ** 2)
        map.labels[j * map.width + i] = selected;
    }
  }
}
function paintTo(x, y) {
  const [sx, sy] = stroke;
  const steps = Math.max(1, Math.abs(x - sx), Math.abs(y - sy));
  for (let i = 1; i <= steps; i++)
    dab(
      Math.round(sx + ((x - sx) * i) / steps),
      Math.round(sy + ((y - sy) * i) / steps),
    );
  stroke = [x, y];
  const r = Number($("brush").value);
  const left = Math.max(0, Math.min(sx, x) - r),
    top = Math.max(0, Math.min(sy, y) - r);
  const w = Math.min(map.width, Math.max(sx, x) + r + 1) - left,
    h = Math.min(map.height, Math.max(sy, y) + r + 1) - top;
  const patch = regionCtx.createImageData(w, h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++)
      patch.data.set(
        map.palette[map.labels[(top + j) * map.width + left + i]],
        (j * w + i) * 4,
      );
  regionCtx.putImageData(patch, left, top);
}
regions.onpointerdown = (event) => {
  if (!map || worker || event.button !== 0 || !event.isPrimary) return;
  pushHistory({ labels: map.labels.slice() });
  const [x, y] = position(event);
  if ($("flood").checked) {
    flood(x, y);
    process(false);
    return;
  }
  regions.setPointerCapture(event.pointerId);
  stroke = [x, y];
  paintTo(x, y);
};
regions.onpointermove = (event) => {
  if (stroke && event.isPrimary) paintTo(...position(event));
};
regions.onlostpointercapture = () => {
  if (stroke) {
    stroke = null;
    process(false);
  }
};
$("format").onchange = () => {
  $("download").textContent = "Download " + $("format").value + " ↓";
};
$("download").onclick = async () => {
  const drawing = vector;
  if (!drawing) return;
  const format = $("format").value;
  const name = filename.replace(/\.[^.]+$/, "") + "." + format.toLowerCase();
  try {
    const body = drawing.sourceSvg
      ? await (await import("./inkvec-export.js")).exportInkvec(drawing, format)
      : format === "SVG"
        ? svg(drawing)
        : format === "PDF"
          ? await pdf(drawing)
          : eps(drawing);
    const mime = {
      SVG: "image/svg+xml",
      EPS: "application/postscript",
      PDF: "application/pdf",
    }[format];
    const url = URL.createObjectURL(new Blob([body], { type: mime }));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  } catch {
    say("Export failed. Try the download again.");
  }
};
const sample = demo();
setSource(sample, "alpine-pass.png", sample.width, sample.height);
