"use client";
import { useEffect, useState, useRef } from "react";
import {
  ArrowLeft,
  ArrowRight,
  UploadCloud,
  Download,
  Plus,
  X,
  FileImage,
  Film,
  Music,
  FileText,
  Table2,
  Presentation,
  BookOpen,
  Type,
  FolderArchive,
  ShieldCheck,
  SlidersHorizontal,
  Check,
  Loader2,
  Search,
  Undo2,
} from "lucide-react";
import {
  inputs,
  extension,
  targets,
  group,
  groups,
} from "../../../converter/formats";
const load = () =>
  import(/* webpackIgnore: true */ "/converter-runtime/convert.js");
const icons = {
  Images: FileImage,
  Audio: Music,
  Video: Film,
  Documents: FileText,
  Spreadsheets: Table2,
  Presentations: Presentation,
  "E-books": BookOpen,
  Fonts: Type,
  Archives: FolderArchive,
};
const commonPairs = [
  "pdf docx",
  "png jpg",
  "mp4 mp3",
  "docx pdf",
  "webp png",
  "heic jpg",
  "xlsx csv",
  "ttf woff2",
];
const size = (n) =>
  n < 1024
    ? n + " B"
    : n < 1048576
      ? (n / 1024).toFixed(1) + " KB"
      : (n / 1048576).toFixed(2) + " MB";
const hint = ({ from, to }) => {
  const g = group(from);
  if (from === "pdf") {
    if (["png", "jpg"].includes(to)) return "Multiple pages download as a ZIP.";
    if (to === "pptx") return "Each slide contains one page image.";
    return "Uses selectable text. Scans need OCR in PDF Editor. Layout may change.";
  }
  if (g === "Images")
    return (
      "Static output. Animated inputs use their first frame." +
      (["jpg", "bmp", "gif", "pdf"].includes(to)
        ? " Transparent areas become white."
        : "")
    );
  if (g === "Fonts")
    return "For standard outline fonts. Variable, color and advanced layout features may change.";
  if (g === "Spreadsheets")
    return (
      (from === "xlsx" ? "First worksheet only. " : "") +
      (from === "json"
        ? "Use an array of objects or rows. "
        : to === "json"
          ? "The first row supplies keys when headers are unique. "
          : "") +
      "Data only, without styles or formulas."
    );
  if (g === "Archives")
    return "Plain file entries only. Up to 128 MB expanded. No encrypted archives or links.";
  if (["Documents", "Presentations", "E-books"].includes(g))
    return (
      "Text only. Formatting and embedded media are omitted." +
      (to === "pdf" ? " Some scripts export as page images." : "")
    );
  return "Media engine downloads once on first use (~34 MB). Large files may take several minutes.";
};
function Format({ label, value, options, onChange, disabled = false }) {
  return (
    <select
      disabled={disabled}
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {options.map((x) => (
        <option key={x} value={x}>
          {x.toUpperCase()}
        </option>
      ))}
    </select>
  );
}
function save(url, name) {
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
}
export default function Converter() {
  const [rows, setRows] = useState([]),
    [busy, setBusy] = useState(false),
    [error, warn] = useState(""),
    [hover, drag] = useState(false),
    [filter, search] = useState(""),
    [pair, pick] = useState(["pdf", "docx"]);
  const dialog = useRef(null),
    counter = useRef(0),
    urls = useRef(new Set()),
    controller = useRef(null);
  useEffect(() => {
    const active = urls.current;
    return () => {
      controller.current?.abort();
      active.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);
  function remember(blob) {
    const u = URL.createObjectURL(blob);
    urls.current.add(u);
    return u;
  }
  function revoke(row) {
    if (row.url) {
      URL.revokeObjectURL(row.url);
      urls.current.delete(row.url);
    }
  }
  function patch(id, v) {
    setRows((list) => list.map((r) => (r.id === id ? { ...r, ...v } : r)));
  }
  function reset(row, v) {
    revoke(row);
    patch(row.id, { ...v, url: null, blob: null, error: null, status: "" });
  }
  function add(list) {
    drag(false);
    if (busy || !list.length) return;
    const errors = [],
      added = [];
    for (const file of list) {
      const from = extension(file.name);
      const limit = group(from) === "Images" ? 60000000 : 200 * 1024 * 1024;
      if (!inputs.includes(from) || !file.size || file.size > limit) {
        errors.push(
          file.name +
            " — " +
            (!inputs.includes(from)
              ? "Unsupported format"
              : !file.size
                ? "Empty file"
                : "Over " + size(limit)),
        );
        continue;
      }
      const to = from === pair[0] ? pair[1] : targets(from)[0];
      added.push({
        id: ++counter.current,
        file,
        from,
        to,
        options: { quality: group(from) === "Video" ? 23 : 90, bitrate: 192 },
      });
    }
    warn(errors.join(" · "));
    setRows((prev) => [...prev, ...added]);
  }
  function clear() {
    rows.forEach(revoke);
    setRows([]);
    warn("");
  }
  async function run() {
    const ctrl = new AbortController();
    controller.current = ctrl;
    setBusy(true);
    warn("");
    try {
      const api = await load();
      for (const row of rows) {
        if (row.blob || ctrl.signal.aborted) continue;
        const report = (status) => {
          if (!ctrl.signal.aborted) patch(row.id, { status });
        };
        patch(row.id, { status: "Converting…", error: null });
        try {
          const result = await api.convert(
            row.file,
            row.to,
            row.options,
            report,
            ctrl.signal,
          );
          if (!ctrl.signal.aborted)
            patch(row.id, {
              ...result,
              url: remember(result.blob),
              status: "",
            });
          else patch(row.id, { status: "" });
        } catch (e) {
          patch(row.id, {
            error: ctrl.signal.aborted
              ? null
              : e.message || "Could not read this file.",
            status: "",
          });
        }
      }
    } catch {
      warn("Unable to load converter. Refresh and try again.");
    } finally {
      controller.current = null;
      setBusy(false);
    }
  }
  const ready = rows.filter((r) => r.blob);
  async function zip() {
    setBusy(true);
    try {
      const blob = await (await load()).bundle(ready);
      const u = remember(blob);
      save(u, "CreativeRizz-converted.zip");
      setTimeout(() => {
        URL.revokeObjectURL(u);
        urls.current.delete(u);
      }, 30000);
    } catch {
      warn("Could not create ZIP. Download files individually.");
    } finally {
      setBusy(false);
    }
  }
  const common = rows.length
    ? targets(rows[0].from).filter((t) =>
        rows.every((r) => targets(r.from).includes(t)),
      )
    : [];
  const match = inputs.filter((ext) =>
    [ext, group(ext)]
      .join(" ")
      .toLowerCase()
      .includes(filter.toLowerCase().trim()),
  );
  function preset(from, to) {
    pick([from, to]);
    dialog.current.click();
  }
  return (
    <section className="cr-tools-content crconvert">
      <a className="cr-tools-back" href="/tools">
        <ArrowLeft size={16} /> All tools
      </a>
      <div className="cr-tools-heading">
        <h1>
          Universal file <em>converter.</em>
        </h1>
        <p>
          Drop files, choose an output for each one and download the results.
        </p>
      </div>
      <input
        ref={dialog}
        hidden
        multiple
        type="file"
        onChange={(e) => {
          add([...e.target.files]);
          e.target.value = "";
        }}
      />
      <div
        className={"convertbox" + (hover ? " hover" : "")}
        onDragOver={(e) => {
          e.preventDefault();
          if (!busy) drag(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) drag(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          add([...e.dataTransfer.files]);
        }}
      >
        {!rows.length ? (
          <div className="dropzone">
            <span className="uploadsymbol">
              <UploadCloud size={36} strokeWidth={1.7} />
            </span>
            <h2>Drop your files here</h2>
            <p>Multiple files · 60 MB per image, 200 MB for other files</p>
            <button className="primary" onClick={() => dialog.current.click()}>
              <Plus size={20} /> Select files
            </button>
            <small>
              <ShieldCheck size={16} /> Files stay on your device
            </small>
          </div>
        ) : (
          <>
            <div className="convertbar">
              <strong>
                {rows.length} file{rows.length === 1 ? "" : "s"}
              </strong>
              {rows.length > 1 && common.length > 0 && (
                <select
                  disabled={busy}
                  aria-label="Convert all to"
                  value=""
                  onChange={(e) => {
                    for (const row of rows) reset(row, { to: e.target.value });
                  }}
                >
                  <option value="" disabled>
                    Convert all to
                  </option>
                  {common.map((t) => (
                    <option key={t} value={t}>
                      {t.toUpperCase()}
                    </option>
                  ))}
                </select>
              )}
              <button onClick={() => dialog.current.click()} disabled={busy}>
                <Plus size={16} />
                Add files
              </button>
              <button disabled={busy} onClick={clear}>
                Clear
              </button>
            </div>
            {rows.map((row) => {
              const { from, to, file, id, options, status } = row,
                g = group(from),
                Icon = icons[g];
              const imageQuality =
                g === "Images" && ["jpg", "webp"].includes(to);
              const videoQuality =
                g === "Video" && ["mp4", "mov", "webm", "mkv"].includes(to);
              const audioRate =
                ["Audio", "Video"].includes(g) &&
                !["gif", "flac", "wav"].includes(to);
              const update = (opts) =>
                reset(row, { options: { ...options, ...opts } });
              return (
                <div key={id} className="filejob">
                  <div className="jobline">
                    <span className="jobicon">
                      <Icon size={24} />
                    </span>
                    <div className="filename">
                      <strong>{file.name}</strong>
                      <small>
                        {size(file.size)} · {from.toUpperCase()}
                      </small>
                    </div>
                    <div className="target">
                      <ArrowRight size={17} />
                      <Format
                        disabled={busy}
                        label={"Output for " + file.name}
                        value={to}
                        options={targets(from)}
                        onChange={(value) => {
                          if (!busy) reset(row, { to: value, settings: false });
                        }}
                      />
                      {(imageQuality || videoQuality || audioRate) && (
                        <button
                          aria-label="Output settings"
                          disabled={busy}
                          aria-pressed={!!row.settings}
                          onClick={() => patch(id, { settings: !row.settings })}
                        >
                          <SlidersHorizontal size={16} />
                        </button>
                      )}
                    </div>
                    <div className="jobstate" aria-live="polite">
                      {row.url ? (
                        <a href={row.url} download={row.name}>
                          <Download size={16} />
                          Download · {size(row.blob.size)}
                        </a>
                      ) : status ? (
                        <>
                          <Loader2 className="spin" size={16} />
                          {status}
                        </>
                      ) : row.error ? (
                        "Failed"
                      ) : (
                        "Ready"
                      )}
                    </div>
                    <button
                      disabled={busy}
                      aria-label={"Remove " + file.name}
                      onClick={() => {
                        revoke(row);
                        setRows((items) => items.filter((r) => r.id !== id));
                      }}
                    >
                      <X size={17} />
                    </button>
                  </div>
                  {row.settings && (
                    <fieldset disabled={busy}>
                      {imageQuality && (
                        <label>
                          Quality · {options.quality}%
                          <input
                            type="range"
                            min={10}
                            max={100}
                            value={options.quality}
                            onChange={(e) =>
                              update({ quality: +e.target.value })
                            }
                          />
                        </label>
                      )}
                      {videoQuality && (
                        <label>
                          Video quality
                          <select
                            value={options.quality}
                            onChange={(e) =>
                              update({ quality: +e.target.value })
                            }
                          >
                            <option value={18}>High</option>
                            <option value={23}>Balanced</option>
                            <option value={30}>Smaller file</option>
                          </select>
                        </label>
                      )}
                      {audioRate && (
                        <label>
                          Audio bitrate
                          <select
                            value={options.bitrate}
                            onChange={(e) =>
                              update({ bitrate: +e.target.value })
                            }
                          >
                            {[96, 128, 192, 256, 320].map((v) => (
                              <option key={v} value={v}>
                                {v} kbps
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                    </fieldset>
                  )}
                  <small className={row.error ? "failure" : ""}>
                    {row.error || hint(row)}
                  </small>
                </div>
              );
            })}
            <div className="convertbar end">
              <small>
                <Check size={16} />
                {ready.length} of {rows.length} converted
              </small>
              {busy && controller.current ? (
                <button onClick={() => controller.current.abort()}>
                  Cancel
                </button>
              ) : (
                <>
                  {ready.length > 1 && (
                    <button disabled={busy} onClick={zip}>
                      <Download size={17} />
                      Download ZIP
                    </button>
                  )}
                  {ready.length !== rows.length ? (
                    <button className="primary" disabled={busy} onClick={run}>
                      Convert <ArrowRight size={18} />
                    </button>
                  ) : (
                    <button disabled={busy} onClick={clear}>
                      <Undo2 size={16} />
                      Start over
                    </button>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="failure">
          {error}
        </p>
      )}
      {!rows.length && (
        <>
          <div className="pairs">
            {commonPairs.map((p) => {
              const [a, b] = p.split(" ");
              return (
                <button key={p} onClick={() => preset(a, b)}>
                  {a.toUpperCase()} <ArrowRight size={14} />
                  {b.toUpperCase()}
                </button>
              );
            })}
          </div>
          <div className="cattitle">
            <h2>Supported formats</h2>
            <label>
              <Search size={17} />
              <input
                type="search"
                aria-label="Search formats"
                value={filter}
                placeholder="Search by format or category"
                onChange={(e) => search(e.target.value)}
              />
            </label>
          </div>
          <div className="catalog">
            {Object.keys(groups).map((key) => {
              const Icon = icons[key],
                formats = match.filter((t) => group(t) === key);
              return (
                formats.length > 0 && (
                  <article key={key}>
                    <h3>
                      <Icon size={20} />
                      {key}
                    </h3>
                    <div>
                      {formats.map((ext) => (
                        <button
                          aria-pressed={pair[0] === ext}
                          key={ext}
                          onClick={() => pick([ext, targets(ext)[0]])}
                        >
                          {ext.toUpperCase()}
                        </button>
                      ))}
                    </div>
                  </article>
                )
              );
            })}
            {!match.length && <p>No matching input format.</p>}
          </div>
          <div className="pairpicker">
            <span>Convert</span>
            <Format
              label="Input format"
              value={pair[0]}
              options={inputs}
              onChange={(v) => pick([v, targets(v)[0]])}
            />
            <ArrowRight size={16} />
            <Format
              label="Output format"
              value={pair[1]}
              options={targets(pair[0])}
              onChange={(v) => pick([pair[0], v])}
            />
            <button className="primary" onClick={() => preset(...pair)}>
              Choose {pair[0].toUpperCase()} files
            </button>
          </div>
        </>
      )}
    </section>
  );
}
