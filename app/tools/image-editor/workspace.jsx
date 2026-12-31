import { useEffect, useState, useRef } from "react";
import {
  Download,
  UploadCloud,
  Undo2,
  Redo2,
  X,
  LockKeyhole,
  RotateCcw,
} from "lucide-react";
import {
  animation,
  decode,
  render,
  dimensions,
  encode,
  detect,
  htmlImage,
} from "./engine";
const formats =
  "image/png,image/jpeg,image/webp,image/gif,image/avif,image/svg+xml,image/bmp";
const full = { x: 0, y: 0, w: 1, h: 1 };
function defaults(id, src) {
  return {
    animate: true,
    delay: 500,
    width: src.width,
    height: src.height,
    format: id === "jpg" ? "JPG" : id === "compress" ? "WebP" : "PNG",
    quality: id === "compress" ? 75 : 92,
    bg: "#ffffff",
    unit: "Pixels",
    percent: 75,
    lock: id !== "html",
    byHeight: false,
    rect: full,
    ratio: "Free",
    factor: 2,
    sharp: 30,
    angle: 0,
    flipX: false,
    flipY: false,
    brightness: 100,
    contrast: 100,
    saturation: 100,
    gray: 0,
    frame: 0,
    size: id === "meme" ? 10 : 6,
    opacity: id === "watermark" ? 70 : 100,
    font: "Arial",
    text: id === "meme" ? "TOP TEXT" : "",
    bottom: "BOTTOM TEXT",
    color: "#ffffff",
    x: id === "remove" ? 0 : 0.5,
    y: id === "remove" ? 0 : 0.5,
    weight: 12,
    lines: [],
    boxes: [],
    blur: 35,
    tolerance: 30,
    edges: true,
    mode: id === "remove" ? "Pick color" : "Text",
  };
}
const display = (n) =>
  n < 1024
    ? n + " B"
    : n < 1048576
      ? (n / 1024).toFixed(1) + " KB"
      : (n / 1048576).toFixed(2) + " MB";
function cropBox(a, b, ratio, src) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  let w = Math.abs(dx),
    h = Math.abs(dy);
  if (ratio !== "Free") {
    const [x, y] = ratio.split(":").map(Number),
      r = ((x / y) * src.height) / src.width;
    w = Math.min(w, h * r);
    h = w / r;
  }
  return { x: a[0] - (dx < 0 ? w : 0), y: a[1] - (dy < 0 ? h : 0), w, h };
}
export default function Workspace({ tool: { id, name, desc, batch } }) {
  const [files, put] = useState([]),
    [src, source] = useState(null),
    [o, set] = useState(null),
    [past, back] = useState([]),
    [future, next] = useState([]),
    [busy, work] = useState(""),
    [error, warn] = useState(""),
    [result, save] = useState(null),
    [info, report] = useState(""),
    [draft, sketch] = useState(null),
    [previewError, notify] = useState("");
  const input = useRef(null),
    stage = useRef(null),
    gesture = useRef(null);
  const crop = id === "crop",
    interactive = ["crop", "photo", "watermark", "remove", "blur"].includes(id);
  const load = (f) => (id === "html" ? htmlImage(f) : decode(f));
  useEffect(
    () => () => {
      if (result) URL.revokeObjectURL(result.url);
    },
    [result],
  );
  function clear() {
    warn("");
    save(null);
    report("");
  }
  function change(p) {
    clear();
    back((prev) => [...prev.slice(-49), o]);
    next([]);
    set({ ...o, ...p });
  }
  function travel(redo) {
    const list = redo ? future : past;
    if (!list.length) return;
    clear();
    (redo ? back : next)((a) => [...a, o]);
    (redo ? next : back)(list.slice(0, -1));
    set(list.at(-1));
  }
  useEffect(() => {
    function keys(e) {
      if (
        !busy &&
        o &&
        (e.ctrlKey || e.metaKey) &&
        !e.target.closest("input,select,textarea") &&
        ["z", "y"].includes(e.key.toLowerCase())
      ) {
        e.preventDefault();
        travel(e.shiftKey || e.key.toLowerCase() === "y");
      }
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  async function choose(list) {
    if (!list.length || busy) return;
    if (!batch && list.length > 1)
      return warn("Choose one file for this tool.");
    work("Opening…");
    clear();
    try {
      const first = await load(list[0]);
      put(list);
      source(first);
      set(defaults(id, first));
      back([]);
      next([]);
      sketch(null);
    } catch (e) {
      warn(e.message || "Unable to open the file.");
    } finally {
      work("");
    }
  }
  useEffect(() => {
    if (!src) return;
    let active = true;
    const timer = setTimeout(
      async () => {
        try {
          const opts = { ...o, ...draft };
          let c = await render(src, crop ? "source" : id, opts, true);
          if (!active) return;
          if (id === "compress") {
            const blob = await encode(c, opts);
            if (!active) return;
            if (c.width === src.width && c.height === src.height)
              report(
                "First image · " +
                  display(files[0].size) +
                  " → " +
                  display(blob.size),
              );
            const decoded = await createImageBitmap(blob);
            c.getContext("2d").drawImage(decoded, 0, 0);
            decoded.close();
          }
          if (!active) return;
          const el = stage.current;
          el.width = c.width;
          el.height = c.height;
          const g = el.getContext("2d");
          g.clearRect(0, 0, c.width, c.height);
          g.drawImage(c, 0, 0);
          if (crop) {
            const { x, y, w, h } = opts.rect;
            g.beginPath();
            g.rect(0, 0, c.width, c.height);
            g.rect(x * c.width, y * c.height, w * c.width, h * c.height);
            g.fillStyle = "#1119";
            g.fill("evenodd");
            g.strokeStyle = "#ff9100";
            g.lineWidth = Math.max(1, c.width / 350);
            g.strokeRect(x * c.width, y * c.height, w * c.width, h * c.height);
          }
          notify("");
        } catch (e) {
          if (active) notify(e.message);
        }
      },
      draft ? 0 : 65,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [o, src, draft, id, crop, files]);
  function position(e) {
    const b = stage.current.getBoundingClientRect(),
      clamp = (n) => Math.min(1, Math.max(0, n));
    return [
      clamp((e.clientX - b.left) / b.width),
      clamp((e.clientY - b.top) / b.height),
    ];
  }
  function start(e) {
    if (!interactive || busy || !e.isPrimary || e.button !== 0) return;
    const p = position(e);
    stage.current.setPointerCapture(e.pointerId);
    gesture.current = [p];
  }
  function move(e, end) {
    const points = gesture.current;
    if (!points || !e.isPrimary) return;
    const p = position(e);
    points.push(p);
    let patch;
    if (crop || id === "blur") {
      const rect = cropBox(points[0], p, crop ? o.ratio : "Free", src);
      if (rect.w * src.width < 1 || rect.h * src.height < 1) {
        if (end) {
          sketch(null);
          gesture.current = null;
        }
        return;
      }
      patch = crop ? { rect } : { boxes: [...o.boxes, rect] };
    } else if (o.mode === "Draw" || o.mode === "Eraser") {
      patch = {
        lines: [
          ...o.lines,
          { points: points.slice(), weight: o.weight, color: o.color },
        ],
      };
    } else patch = { x: p[0], y: p[1], mask: null };
    if (end) {
      gesture.current = null;
      sketch(null);
      change(patch);
    } else sketch(patch);
  }
  async function automatic() {
    clear();
    work("Loading local model…");
    try {
      const r = await Promise.race([
        detect(src, id === "remove"),
        new Promise((_, reject) => setTimeout(reject, 45000)),
      ]);
      if (id === "remove") change({ mask: r, mode: "Eraser" });
      else if (r.length) change({ boxes: [...o.boxes, ...r] });
      else report("No faces detected. Drag over an area to blur it.");
    } catch {
      warn("Automatic detection is unavailable here. Use the manual controls.");
    } finally {
      work("");
    }
  }
  const animated = files.length > 1 && o?.format === "GIF" && o.animate;
  async function download() {
    clear();
    if (id === "watermark" && !o.logo && !o.text.trim())
      return warn("Enter a watermark or choose a logo.");
    if (id === "blur" && !o.boxes.length)
      return warn("Detect faces or select at least one area.");
    try {
      const entries = {};
      let data, filename;
      if (animated) {
        data = await animation(files, o, work);
        filename = "animation.gif";
      } else {
        for (const [index, file] of files.entries()) {
          work("Processing " + (index + 1) + " / " + files.length);
          const input = index ? await load(file) : src;
          const canvas = await render(input, id, o);
          const blob = await encode(canvas, o);
          filename =
            file.name
              .replace(/\.[^.]+$/, "")
              .replace(/[^\p{L}\p{N} _-]/gu, "_") +
            "-" +
            id +
            "." +
            o.format.toLowerCase();
          if (files.length > 1)
            entries[index + 1 + "-" + filename] = new Uint8Array(
              await blob.arrayBuffer(),
            );
          else data = blob;
        }
        if (files.length > 1) {
          const { zipSync } = await import("fflate");
          data = new Blob([zipSync(entries, { level: 0 })], {
            type: "application/zip",
          });
          filename = id + "-images.zip";
        }
      }
      const url = URL.createObjectURL(data);
      save({ url, filename, size: data.size });
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
    } catch (e) {
      warn(e.message || "Export failed. Try a smaller image.");
    } finally {
      work("");
    }
  }
  function range(k, title, min = 0, max = 100) {
    return (
      <label>
        {title} · {o[k]}
        <input
          type="range"
          min={min}
          max={max}
          value={o[k]}
          onChange={(e) => change({ [k]: +e.target.value })}
        />
      </label>
    );
  }
  function menu(k, title, items, onChange) {
    return (
      <label>
        {title}
        <select
          value={o[k]}
          onChange={(e) =>
            onChange
              ? onChange(e.target.value)
              : change({ [k]: e.target.value })
          }
        >
          {items.map((i) => (
            <option key={i}>{i}</option>
          ))}
        </select>
      </label>
    );
  }
  function number(title, v, fn) {
    return (
      <label>
        {title}
        <input
          type="number"
          min="1"
          value={v || ""}
          onChange={(e) => fn(+e.target.value)}
        />
      </label>
    );
  }
  function toggle(k, title) {
    return (
      <label className="tick">
        <input
          type="checkbox"
          checked={o[k]}
          onChange={() => change({ [k]: !o[k] })}
        />
        {title}
      </label>
    );
  }
  function field(k, title, type = "text") {
    return (
      <label>
        {title}
        <input
          type={type}
          value={o[k]}
          onChange={(e) => change({ [k]: e.target.value })}
        />
      </label>
    );
  }
  function resize(k, n) {
    const p = { [k]: n, byHeight: k === "height" };
    if (o.lock)
      p[k === "width" ? "height" : "width"] = Math.round(
        n * (k === "width" ? src.height / src.width : src.width / src.height),
      );
    change(p);
  }
  const dims = src ? dimensions(src, id, o).map(Math.round) : [];
  const drop = (
    <button
      type="button"
      className="drop"
      onClick={() => input.current.click()}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        choose([...e.dataTransfer.files]);
      }}
    >
      <UploadCloud size={34} />
      <strong>
        {src
          ? "Replace selection"
          : id === "html"
            ? "Choose HTML file"
            : batch
              ? "Choose images"
              : "Choose image"}
      </strong>
      <small>
        {id === "html"
          ? "HTML · inline styles only"
          : "JPG, PNG, WebP, AVIF, BMP, GIF or SVG"}
      </small>
      {batch && <small>Select multiple files to download a ZIP.</small>}
    </button>
  );
  return (
    <>
      <div className="cr-tools-heading">
        <h1>
          {name}
          <em>.</em>
        </h1>
        <p>{desc}</p>
      </div>
      <fieldset disabled={!!busy} onDrop={(e) => e.preventDefault()}>
        <input
          ref={input}
          type="file"
          hidden
          multiple={!!batch}
          accept={id === "html" ? ".html,.htm" : formats}
          onChange={(e) => {
            choose([...e.target.files]);
            e.target.value = "";
          }}
        />
        {!src ? (
          <div className="pdfpanel empty">
            {drop}
            <small className="private">
              <LockKeyhole size={15} />
              Processed in your browser
            </small>
            {busy && <p>{busy}</p>}
            {error && <p role="alert">{error}</p>}
          </div>
        ) : (
          <div className="imgwork">
            <div className="pdfpanel stage">
              <div className="toolbar">
                <button onClick={() => travel(false)} disabled={!past.length}>
                  <Undo2 size={16} /> Undo
                </button>
                <button onClick={() => travel(true)} disabled={!future.length}>
                  <Redo2 size={16} /> Redo
                </button>
                <button onClick={() => change(defaults(id, src))}>
                  <RotateCcw size={16} /> Reset
                </button>
              </div>
              <div className="mat">
                <canvas
                  ref={stage}
                  aria-label="Image preview"
                  className={interactive ? "active" : ""}
                  onPointerDown={start}
                  onPointerMove={(e) => move(e, false)}
                  onPointerUp={(e) => move(e, true)}
                  onPointerCancel={() => {
                    gesture.current = null;
                    sketch(null);
                  }}
                />
              </div>
              <div className="pdfrow">
                <span>
                  {files[0].name}
                  {files.length > 1 ? " + " + (files.length - 1) : ""}
                </span>
                <strong>{dims.join(" × ")} px</strong>
              </div>
              {batch && files.length > 1 && (
                <p>
                  Previewing the first image. Settings apply to all{" "}
                  {files.length} files.
                </p>
              )}
              {info && <p>{info}</p>}
              {previewError && <p role="alert">{previewError}</p>}
            </div>
            <div className="pdfpanel options">
              {id === "resize" &&
                menu("unit", "Resize by", ["Pixels", "Percent"])}
              {(id === "html" || (id === "resize" && o.unit === "Pixels")) && (
                <div className="pair">
                  {number("Width (px)", o.width, (n) => resize("width", n))}
                  {number("Height (px)", o.height, (n) => resize("height", n))}
                </div>
              )}
              {id === "resize" &&
                (o.unit === "Pixels" ? (
                  <label className="tick">
                    <input
                      type="checkbox"
                      checked={o.lock}
                      onChange={() =>
                        change({
                          lock: !o.lock,
                          height: !o.lock
                            ? Math.round((o.width * src.height) / src.width)
                            : o.height,
                          byHeight: false,
                        })
                      }
                    />
                    Keep aspect ratio
                  </label>
                ) : (
                  range("percent", "Scale (%)", 1, 300)
                ))}
              {id === "html" && (
                <p>
                  Text and inline styles only. Scripts, linked assets and images
                  are excluded. Increase height if content is clipped.
                </p>
              )}
              {crop && (
                <>
                  <p>Drag across the image to select your crop.</p>
                  {menu(
                    "ratio",
                    "Aspect ratio",
                    ["Free", "1:1", "4:5", "9:16", "16:9", "3:2"],
                    (ratio) => {
                      const rect = cropBox([0, 0], [1, 1], ratio, src);
                      change({
                        ratio,
                        rect: {
                          ...rect,
                          x: (1 - rect.w) / 2,
                          y: (1 - rect.h) / 2,
                        },
                      });
                    },
                  )}
                  <div className="pair">
                    {["w", "h", "x", "y"].map((k, i) => {
                      const length = i % 2 ? src.height : src.width,
                        limit =
                          i < 2
                            ? 1 - o.rect[i ? "y" : "x"]
                            : 1 - o.rect[i === 2 ? "w" : "h"];
                      return (
                        <label key={k}>
                          {["Width", "Height", "Left", "Top"][i]} (px)
                          <input
                            type="number"
                            min={i < 2 ? 1 : 0}
                            value={Math.round(o.rect[k] * length)}
                            onChange={(e) =>
                              change({
                                ratio: i < 2 ? "Free" : o.ratio,
                                rect: {
                                  ...o.rect,
                                  [k]: Math.min(
                                    limit,
                                    Math.max(i < 2 ? 1 : 0, +e.target.value) /
                                      length,
                                  ),
                                },
                              })
                            }
                          />
                        </label>
                      );
                    })}
                  </div>
                </>
              )}
              {id === "rotate" && (
                <>
                  {menu("angle", "Clockwise degrees", [0, 90, 180, 270])}
                  {toggle("flipX", "Flip horizontally")}
                  {toggle("flipY", "Flip vertically")}
                </>
              )}
              {id === "upscale" && (
                <>
                  {menu("factor", "Scale multiplier", [2, 4])}
                  {range("sharp", "Sharpen")}
                  <small>
                    High-quality resampling with edge sharpening. Maximum 32 MP.
                  </small>
                </>
              )}
              {id === "blur" && (
                <>
                  <button onClick={automatic}>Detect faces</button>
                  <p>
                    Drag a box over each area to blur. Check all faces before
                    saving.
                  </p>
                  {range("blur", "Blur strength", 5, 100)}
                  <button onClick={() => change({ boxes: [] })}>
                    Clear areas ({o.boxes.length})
                  </button>
                </>
              )}
              {id === "remove" && (
                <>
                  <button onClick={automatic}>Auto cutout · Portrait</button>
                  {menu("mode", "Manual tool", ["Pick color", "Eraser"])}
                  {o.mode === "Pick color" ? (
                    <>
                      <p>
                        Click a plain background to remove its color. This
                        replaces the portrait mask.
                      </p>
                      {range("tolerance", "Color tolerance", 0, 120)}
                      {toggle("edges", "Include matching edges")}
                    </>
                  ) : (
                    range("weight", "Eraser size", 1, 100)
                  )}
                </>
              )}
              {id === "photo" && (
                <>
                  {menu("mode", "Tool", ["Text", "Draw"])}
                  {o.mode === "Draw" && range("weight", "Brush size", 1, 60)}
                  {range("brightness", "Brightness", 0, 200)}
                  {range("contrast", "Contrast", 0, 200)}
                  {range("saturation", "Saturation", 0, 200)}
                  {range("gray", "Grayscale")}
                  {range("frame", "Frame")}
                </>
              )}
              {id === "watermark" && (
                <>
                  <label>
                    Logo
                    <input
                      type="file"
                      accept={formats}
                      onChange={async (e) => {
                        const f = e.target.files[0];
                        e.target.value = "";
                        if (f)
                          try {
                            change({ logo: await decode(f) });
                          } catch {
                            warn("Choose a valid image.");
                          }
                      }}
                    />
                  </label>
                  {o.logo && (
                    <button onClick={() => change({ logo: null })}>
                      <X size={14} /> Remove logo
                    </button>
                  )}
                </>
              )}
              {["photo", "meme", "watermark"].includes(id) && (
                <>
                  {id !== "meme" && o.mode !== "Draw" && (
                    <p>
                      Click or drag on the image to position{" "}
                      {o.logo ? "the logo" : "text"}.
                    </p>
                  )}
                  {!o.logo && o.mode !== "Draw" && (
                    <>
                      {field("text", id === "meme" ? "Top caption" : "Text")}
                      {id === "meme" && field("bottom", "Bottom caption")}
                      {menu("font", "Typeface", [
                        "Arial",
                        "Georgia",
                        "Impact",
                        "monospace",
                      ])}
                    </>
                  )}
                  {!o.logo && field("color", "Color", "color")}
                  {o.mode !== "Draw" && (
                    <>
                      {range("size", "Size", 1, 35)}
                      {range("opacity", "Opacity")}
                    </>
                  )}
                </>
              )}
              {id !== "jpg" &&
                id !== "remove" &&
                menu(
                  "format",
                  "Output format",
                  id === "compress"
                    ? ["WebP", "JPG"]
                    : id === "from-jpg"
                      ? ["PNG", "WebP", "GIF"]
                      : ["PNG", "JPG", "WebP"],
                )}
              {o.format === "GIF" && files.length > 1 && (
                <>
                  {toggle("animate", "Combine into one animated GIF")}
                  {animated && (
                    <>
                      {range("delay", "Frame duration (ms)", 50, 3000)}
                      <small>
                        Frames follow file order and fit the first image’s
                        dimensions.
                      </small>
                    </>
                  )}
                </>
              )}
              {["JPG", "GIF"].includes(o.format) &&
                field("bg", "Background", "color")}
              {["JPG", "WebP"].includes(o.format) &&
                range("quality", "Quality", 5, 100)}
              {id === "compress" && (
                <small>
                  File size depends on the source image. Lower quality if the
                  output is larger.
                </small>
              )}
              <button
                className="pdfgo"
                disabled={!!previewError}
                onClick={download}
              >
                <Download size={16} />
                {busy ||
                  (animated
                    ? "Download GIF"
                    : files.length > 1
                      ? "Download ZIP"
                      : "Download " + o.format)}
              </button>
              <div aria-live="polite">
                {error && <p role="alert">{error}</p>}
                {result && (
                  <a
                    className="again"
                    download={result.filename}
                    href={result.url}
                  >
                    Download again · {display(result.size)}
                  </a>
                )}
              </div>
              {drop}
              <small>Animated source files use their first frame.</small>
            </div>
          </div>
        )}
      </fieldset>
    </>
  );
}
