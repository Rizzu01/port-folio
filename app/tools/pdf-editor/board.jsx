import { useEffect, useState, useRef } from "react";
import { ChevronLeft, ChevronRight, Undo2, Redo2 } from "lucide-react";
import LinkBox from "./link";
const modes = {
  edit: [
    "Text",
    "Replace",
    "Draw",
    "Highlight",
    "Box",
    "Image",
    "Link",
    "Whiteout",
    "Signature",
  ],
  redact: ["Redact"],
  form: ["Text field", "Checkbox"],
  sign: ["Draw", "Signature", "Text", "Image"],
};
export default function Board({ file, api, id, marks, change: commit }) {
  const [doc, setDoc] = useState(null),
    [page, go] = useState(1),
    [bg, show] = useState(null),
    [mode, select] = useState(modes[id][0]),
    [color, tint] = useState("#171717"),
    [size, resize] = useState(22),
    [text, type] = useState(""),
    [image, picture] = useState(null),
    [msg, warn] = useState(""),
    [draft, setDraft] = useState(null),
    [target, pick] = useState(null);
  const ref = useRef(null),
    gesture = useRef(null);
  const [link, edit] = useState(null);
  const [past, history] = useState([]),
    [future, redoStack] = useState([]);
  useEffect(() => {
    history([]);
    redoStack([]);
    edit(null);
  }, [file]);
  function change(next) {
    history([...past.slice(-99), { marks, page }]);
    redoStack([]);
    commit(next);
  }
  function travel(forward) {
    const stack = forward ? future : past;
    if (!stack.length || link) return;
    const step = stack.at(-1);
    if (forward) {
      history([...past, { marks, page: step.page }]);
      redoStack(stack.slice(0, -1));
    } else {
      redoStack([...future, { marks, page: step.page }]);
      history(stack.slice(0, -1));
    }
    gesture.current = null;
    setDraft(null);
    pick(null);
    warn("");
    go(step.page);
    commit(step.marks);
  }
  useEffect(() => {
    function keys(e) {
      if (
        link ||
        !(e.ctrlKey || e.metaKey) ||
        e.altKey ||
        e.target.closest?.("input,textarea,select,[contenteditable]") ||
        ref.current?.closest("fieldset")?.disabled
      )
        return;
      const k = e.key.toLowerCase();
      if (k === "z" || k === "y") {
        e.preventDefault();
        travel(k === "y" || e.shiftKey);
      }
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  useEffect(() => {
    let active = true,
      d;
    setDoc(null);
    go(1);
    show(null);
    warn("");
    api
      .read(file)
      .then(api.view)
      .then((pdf) => {
        d = pdf;
        if (active) setDoc(pdf);
        else pdf.destroy();
      })
      .catch(() => {
        if (active)
          warn(
            "Could not read this PDF. For protected files use Unlock PDF first.",
          );
      });
    return () => {
      active = false;
      d?.destroy();
    };
  }, [file, api]);
  useEffect(() => {
    if (!doc) return;
    let active = true;
    show(null);
    pick(null);
    setDraft(null);
    async function load() {
      const p = await doc.getPage(page),
        v = p.getViewport({ scale: 1 }),
        c = await api.render(p, Math.min(2, 1600 / v.width));
      const hits = (await p.getTextContent()).items
        .filter((t) => t.str?.trim())
        .map((t) => {
          const [x, y] = v.convertToViewportPoint(
            t.transform[4],
            t.transform[5],
          );
          return {
            x: x / v.width,
            y: (y - t.height * 0.92) / v.height,
            w: t.width / v.width,
            h: (t.height * 1.15) / v.height,
            text: t.str,
            size: (t.height / v.width) * 800,
          };
        });
      if (active) show({ c, hits });
    }
    load().catch(() => {
      if (active) warn("Could not render this page.");
    });
    return () => {
      active = false;
    };
  }, [doc, page, api]);
  useEffect(() => {
    if (!bg || !ref.current) return;
    const c = ref.current;
    c.width = bg.c.width;
    c.height = bg.c.height;
    c.getContext("2d").drawImage(bg.c, 0, 0);
    api.paint(c, [
      ...marks.filter((m) => m.page === page),
      ...(draft ? [draft] : []),
      ...(target ? [{ ...target, mode: "Box", color: "#ff9100" }] : []),
    ]);
    if (mode === "Link") {
      const ctx = c.getContext("2d"),
        unit = c.width / ref.current.getBoundingClientRect().width;
      const boxes = marks.filter(
        (m) =>
          m.mode === "Link" &&
          m.page === page &&
          m !== link?.original &&
          m !== draft?.original,
      );
      if (link || draft) boxes.push(link || draft);
      for (const box of boxes) {
        const x = box.x * c.width,
          y = box.y * c.height,
          w = box.w * c.width,
          h = box.h * c.height;
        ctx.fillStyle = "#ff910022";
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = "#f18700";
        ctx.lineWidth = 1.5 * unit;
        ctx.setLineDash([5 * unit, 3 * unit]);
        ctx.strokeRect(x, y, w, h);
        ctx.setLineDash([]);
        ctx.fillStyle = "#fff";
        for (const a of [x, x + w])
          for (const b of [y, y + h]) {
            ctx.fillRect(a - 3 * unit, b - 3 * unit, 6 * unit, 6 * unit);
            ctx.strokeRect(a - 3 * unit, b - 3 * unit, 6 * unit, 6 * unit);
          }
      }
    }
  }, [marks, page, draft, bg, api, target, mode, link]);
  function point(e) {
    const b = ref.current.getBoundingClientRect(),
      clamp = (n) => Math.max(0, Math.min(1, n));
    return [
      clamp((e.clientX - b.left) / b.width),
      clamp((e.clientY - b.top) / b.height),
    ];
  }
  const needsText = [
    "Text",
    "Signature",
    "Text field",
    "Checkbox",
    "Replace",
  ].includes(mode);
  function begin(e) {
    if (!e.isPrimary || e.button !== 0) return;
    const [x, y] = point(e);
    warn("");
    if (mode === "Replace") {
      const hit = bg.hits.find(
        (t) => x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h,
      );
      if (!hit)
        return warn(
          "Click selectable text. For scans, use Whiteout followed by Text.",
        );
      pick(hit);
      type(hit.text);
      return;
    }
    if (needsText && !text.trim())
      return warn(
        "Enter " + (id === "form" ? "a field name" : "text") + " first.",
      );
    if (mode === "Link") {
      const b = ref.current.getBoundingClientRect();
      for (const box of marks
        .slice()
        .reverse()
        .filter((m) => m.mode === "Link" && m.page === page)) {
        for (const a of [box.x, box.x + box.w])
          for (const v of [box.y, box.y + box.h]) {
            if (
              Math.abs(a - x) * b.width < 8 &&
              Math.abs(v - y) * b.height < 8
            ) {
              ref.current.setPointerCapture(e.pointerId);
              gesture.current = {
                ...box,
                original: box,
                x: a === box.x ? box.x + box.w : box.x,
                y: v === box.y ? box.y + box.h : box.y,
                path: [],
              };
              return;
            }
          }
        if (
          x >= box.x &&
          x <= box.x + box.w &&
          y >= box.y &&
          y <= box.y + box.h
        ) {
          edit({ ...box, original: box });
          return;
        }
      }
    }
    if (mode === "Image" && !image) return warn("Choose an image first.");
    if (id === "form" && marks.some((m) => m.text === text))
      return warn("Use a different field name.");
    const m = {
      x,
      y,
      mode,
      text,
      size,
      color,
      page,
      image: mode === "Image" ? image : null,
      path: [[x, y]],
    };
    if (["Signature", "Text"].includes(mode)) {
      change([...marks, m]);
      return;
    }
    ref.current.setPointerCapture(e.pointerId);
    gesture.current = m;
  }
  function move(e, done = false) {
    const m = gesture.current;
    if (!m || !e.isPrimary) return;
    const [x, y] = point(e);
    m.path.push([x, y]);
    const next = {
      ...m,
      x: Math.min(m.x, x),
      y: Math.min(m.y, y),
      w: Math.abs(m.x - x),
      h: Math.abs(m.y - y),
    };
    if (m.mode === "Image" || m.mode === "Checkbox") {
      const ratio = m.mode === "Image" ? m.image.height / m.image.width : 1;
      next.w = Math.min(
        next.w || 0.15,
        1 - next.x,
        ((1 - next.y) * bg.c.height) / bg.c.width / ratio,
      );
      next.h = ((next.w * bg.c.width) / bg.c.height) * ratio;
    }
    if (!done) return setDraft(next);
    gesture.current = null;
    setDraft(null);
    if (m.mode !== "Draw" && (next.w < 0.003 || next.h < 0.003))
      return warn("Drag a larger area on the page.");
    if (mode === "Link") return edit(next);
    change([...marks, next]);
    if (id === "form") type("");
  }
  return (
    <div className="pdfpanel board">
      <div className="toolbar">
        {modes[id].map((m) => (
          <button
            type="button"
            key={m}
            aria-pressed={mode === m}
            onClick={() => {
              select(m);
              pick(null);
              warn("");
              type("");
            }}
          >
            {m}
          </button>
        ))}
        <button
          type="button"
          disabled={!past.length}
          onClick={() => travel(false)}
          title="Undo (Ctrl/⌘ Z)"
        >
          <Undo2 size={15} /> Undo
        </button>
        <button
          type="button"
          title="Redo (Ctrl/⌘ Shift Z)"
          disabled={!future.length}
          onClick={() => travel(true)}
        >
          <Redo2 size={15} /> Redo
        </button>
      </div>
      <div className="toolbar">
        {needsText && (
          <input
            type="text"
            aria-label="Edit content"
            value={text}
            onChange={(e) => type(e.target.value)}
            placeholder={
              id === "form"
                ? "Unique field name"
                : mode === "Link"
                  ? "https://…"
                  : mode === "Signature"
                    ? "Your name"
                    : "Enter text"
            }
          />
        )}
        {target && (
          <button
            type="button"
            onClick={() => {
              change([...marks, { ...target, text, page, mode, color }]);
              pick(null);
              type("");
            }}
          >
            Apply replacement
          </button>
        )}
        {mode === "Image" && (
          <input
            aria-label="Insert image"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={async (e) => {
              const f = e.target.files[0];
              try {
                picture(await createImageBitmap(f));
              } catch {
                picture(null);
                warn("Choose a valid image.");
              }
            }}
          />
        )}
        {["Text", "Signature"].includes(mode) && (
          <label>
            Size {size}
            <input
              type="range"
              min="8"
              max="80"
              value={size}
              onChange={(e) => resize(+e.target.value)}
            />
          </label>
        )}
        {["Text", "Replace", "Draw", "Box", "Signature"].includes(mode) && (
          <input
            aria-label="Ink color"
            type="color"
            value={color}
            onChange={(e) => tint(e.target.value)}
          />
        )}
      </div>
      <p>
        {mode === "Replace"
          ? "Click horizontal text to replace it on a white background. The export is flattened."
          : mode === "Draw"
            ? "Draw on the page with a finger, stylus or mouse."
            : mode === "Link"
              ? "Drag to select a link area. Click a link to edit it or drag a corner to resize."
              : mode === "Signature" || mode === "Text"
                ? "Enter a value, then click the page to place it."
                : "Drag across the page to place " + mode.toLowerCase() + "."}
      </p>
      {msg && <p role="alert">{msg}</p>}
      {doc && (
        <div className="toolbar pager">
          <button
            type="button"
            aria-label="Previous page"
            disabled={page === 1}
            onClick={() => go(page - 1)}
          >
            <ChevronLeft />
          </button>
          {page} / {doc.numPages}
          <button
            type="button"
            aria-label="Next page"
            disabled={page === doc.numPages}
            onClick={() => go(page + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
      {link && doc && (
        <LinkBox
          mark={link}
          total={doc.numPages}
          canvas={ref.current}
          close={() => edit(null)}
          remove={() => {
            if (link.original) change(marks.filter((m) => m !== link.original));
            edit(null);
          }}
          save={(item) => {
            change(
              link.original
                ? marks.map((m) => (m === link.original ? item : m))
                : [...marks, item],
            );
            edit(null);
          }}
        />
      )}
      {bg ? (
        <canvas
          aria-label="Editable page"
          ref={ref}
          onPointerDown={begin}
          onPointerMove={(e) => move(e)}
          onPointerUp={(e) => move(e, true)}
          onPointerCancel={() => {
            gesture.current = null;
            setDraft(null);
          }}
        />
      ) : (
        !msg && <p>Loading page…</p>
      )}
    </div>
  );
}
