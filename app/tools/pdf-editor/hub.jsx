"use client";
import { useState, useEffect, useRef } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Search,
  FilePenLine,
  Files,
  Scissors,
  ShieldCheck,
  FileOutput,
  FileInput,
  Tags,
  ScanLine,
  UploadCloud,
  Download,
  ArrowUp,
  ArrowDown,
  X,
  LockKeyhole,
  Signature,
  FilePlus,
  Trash2,
  Combine,
  RotateCw,
  Crop,
  Maximize,
  Layers,
  Columns2,
  FileText,
  FileImage,
  FileSpreadsheet,
  Wand2,
  Highlighter,
  KeyRound,
  Stamp,
  BookOpen,
  PenLine,
  Minimize,
  Workflow,
} from "lucide-react";
import { groups, all, controls } from "./catalog";
import Board from "./board";

const icons = [
  FilePenLine,
  Files,
  Scissors,
  ShieldCheck,
  FileOutput,
  FileInput,
  Tags,
  ScanLine,
];
const specific = {
  sign: Signature,
  form: FilePlus,
  delete: Trash2,
  merge: Combine,
  rotate: RotateCw,
  crop: Crop,
  resize: Maximize,
  nup: Layers,
  half: Columns2,
  txt: FileText,
  images: FileImage,
  excel: FileSpreadsheet,
  repair: Wand2,
  redact: Highlighter,
  open: KeyRound,
  watermark: Stamp,
  bookmarks: BookOpen,
  rename: PenLine,
  compress: Minimize,
  flow: Workflow,
};
const runtime = () =>
  import(/* webpackIgnore: true */ "/pdf-runtime/engine.js");
export default function Hub() {
  const [key, choose] = useState(""),
    [term, search] = useState(""),
    [category, filter] = useState("All tools");
  useEffect(() => {
    function read() {
      choose(location.hash.slice(1));
      window.scrollTo(0, 0);
    }
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const tool = all.find((t) => t.id === key);
  const list = all.filter(
    (t) =>
      (category === "All tools" || category === t.group) &&
      [t.name, t.desc, t.group]
        .join(" ")
        .toLowerCase()
        .includes(term.trim().toLowerCase()),
  );
  return (
    <section className="cr-tools-content pdfhub">
      <a className="cr-tools-back" href={tool ? "#all" : "/tools"}>
        <ArrowLeft size={16} />
        {tool ? "All PDF tools" : "All tools"}
      </a>
      {tool ? (
        <Workspace key={key} tool={tool} />
      ) : (
        <>
          <div className="pdfhero cr-tools-heading">
            <div>
              <h1>
                PDF <em>editor.</em>
              </h1>
              <p>
                {all.length} tools for your documents. Files stay in your
                browser.
              </p>
            </div>
            <label className="pdfsearch">
              <Search size={19} />
              <input
                type="search"
                placeholder="Search PDF tools"
                aria-label="Search PDF tools"
                value={term}
                onChange={(e) => {
                  search(e.target.value);
                  filter("All tools");
                }}
              />
            </label>
          </div>
          <nav aria-label="PDF categories">
            {["All tools", ...Object.keys(groups)].map((g) => (
              <button
                key={g}
                aria-pressed={category === g}
                onClick={() => {
                  filter(g);
                  search("");
                }}
              >
                {g}
              </button>
            ))}
          </nav>
          {!list.length && <p>No tools found. Try “merge” or “sign”.</p>}
          {Object.keys(groups).map((group, i) => {
            const members = list.filter((t) => t.group === group);
            return (
              members.length > 0 && (
                <div key={group} className="pdfgroup">
                  <h2>{group}</h2>
                  <div className="pdfgrid">
                    {members.map((t) => {
                      const Icon = specific[t.id] || icons[i];
                      return (
                        <a key={t.id} href={"#" + t.id}>
                          <span>
                            <Icon size={25} strokeWidth={1.7} />
                          </span>
                          <ArrowUpRight size={18} />
                          <h3>{t.name}</h3>
                          <p>{t.desc}</p>
                        </a>
                      );
                    })}
                  </div>
                </div>
              )
            );
          })}
        </>
      )}
    </section>
  );
}
const imageTypes = ".jpg,.jpeg,.png,.webp";
const formats = {
  doc: ".docx",
  html: ".html,.htm",
  pictures: imageTypes,
  merge: ".pdf," + imageTypes,
};
const imageOnly = [
  "redact",
  "flatten",
  "open",
  "gray",
  "flip",
  "resize",
  "nup",
  "half",
  "compress",
  "deskew",
];
function Workspace({ tool: { id, name, desc, fields } }) {
  const [files, setFiles] = useState([]),
    [marks, change] = useState([]),
    [busy, setBusy] = useState(false),
    [status, report] = useState(""),
    [error, warn] = useState(""),
    [steps, chain] = useState([0, 2]),
    [engine, load] = useState(null);
  const [result, save] = useState(null);
  const input = useRef(null),
    multiple = ["merge", "mix", "bates", "pictures"].includes(id),
    interactive = ["edit", "sign", "redact", "form"].includes(id);
  const accept = formats[id] || ".pdf";
  useEffect(
    () => () => {
      if (result) URL.revokeObjectURL(result.url);
    },
    [result],
  );
  useEffect(() => {
    if (files.length)
      runtime()
        .then((mod) => load(mod))
        .catch(() => warn("Could not load the editor. Please refresh."));
  }, [files.length]);
  function reset() {
    save(null);
    report("");
    warn("");
  }
  function update(list) {
    setFiles(list);
    change([]);
    reset();
  }
  function add(list) {
    if (!list.length || busy) return;
    if (
      list.some(
        (f) =>
          !accept.split(",").some((ext) => f.name.toLowerCase().endsWith(ext)),
      )
    )
      return warn("Supported files: " + accept);
    if (!multiple && list.length > 1) return warn("Choose one file at a time.");
    update(multiple ? [...files, ...list] : list);
  }
  function swap(i, j) {
    const copy = files.slice();
    [copy[i], copy[j]] = [copy[j], copy[i]];
    update(copy);
  }
  async function submit(e) {
    e.preventDefault();
    reset();
    if (!files.length) return warn("Choose a file first.");
    if (id === "mix" && files.length < 2)
      return warn("Choose at least two PDFs.");
    if (interactive && !marks.length)
      return warn("Add an edit to the page first.");
    const opts = Object.fromEntries(new FormData(e.currentTarget));
    opts.marks = marks;
    opts.flow = steps.map((i) => controls.flow[1][i]);
    setBusy(true);
    report("Preparing your file…");
    try {
      const api = engine || (await runtime());
      const output = await api.run(id, files, opts, report);
      const filename =
        output.name === "result.pdf"
          ? files[0].name.replace(/\.[^.]+$/, "") + "-" + id + ".pdf"
          : output.name;
      const url = URL.createObjectURL(
        new Blob([output.data], {
          type: filename.endsWith(".pdf")
            ? "application/pdf"
            : "application/octet-stream",
        }),
      );
      save({ url, filename });
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      report("Ready");
    } catch (err) {
      report("");
      warn(
        err.name === "PasswordException"
          ? "Check the PDF password."
          : err.message?.includes("encrypted")
            ? "Open this file with Unlock PDF first."
            : err.message || "Could not process this file.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} onChange={reset}>
      <div className="cr-tools-heading">
        <h1>
          {name}
          <em>.</em>
        </h1>
        <p>{desc}</p>
      </div>
      <fieldset disabled={busy}>
        <div className="pdfwork">
          <div className="pdfpanel">
            <input
              ref={input}
              type="file"
              hidden
              multiple={multiple}
              accept={accept}
              onChange={(e) => {
                add([...e.target.files]);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              className="drop"
              onClick={() => input.current.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                add([...e.dataTransfer.files]);
              }}
            >
              <UploadCloud size={34} />
              <strong>
                {files.length
                  ? multiple
                    ? "Add files"
                    : "Replace file"
                  : multiple
                    ? "Choose files"
                    : "Choose file"}
              </strong>
              <small>
                or drop here ·{" "}
                {accept.replaceAll(".", "").replaceAll(",", ", ").toUpperCase()}
              </small>
            </button>
            {files.map((file, i) => (
              <div className="pdfrow" key={i}>
                <span>{file.name}</span>
                <small>{(file.size / 1048576).toFixed(2)} MB</small>
                {multiple && (
                  <>
                    <button
                      type="button"
                      aria-label="Move up"
                      disabled={!i}
                      onClick={() => swap(i, i - 1)}
                    >
                      <ArrowUp size={16} />
                    </button>
                    <button
                      type="button"
                      aria-label="Move down"
                      disabled={i === files.length - 1}
                      onClick={() => swap(i, i + 1)}
                    >
                      <ArrowDown size={16} />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  aria-label="Remove file"
                  onClick={() => update(files.filter((_, j) => i !== j))}
                >
                  <X size={16} />
                </button>
              </div>
            ))}
            <small className="private">
              <LockKeyhole size={14} /> Processed on this device
            </small>
          </div>
          <div className="pdfpanel">
            {fields.map((k) => {
              const [label, v] = controls[k];
              if (k === "flow")
                return (
                  <div key={k}>
                    {steps.map((s, i) => (
                      <div className="pdfrow" key={i}>
                        <select
                          aria-label={"Step " + (i + 1)}
                          value={s}
                          onChange={(e) =>
                            chain(
                              steps.map((z, j) =>
                                i === j ? +e.target.value : z,
                              ),
                            )
                          }
                        >
                          {v.map((t, j) => (
                            <option key={t} value={j}>
                              {i + 1}. {t}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={steps.length === 1}
                          onClick={() => {
                            chain(steps.filter((_, j) => j !== i));
                            reset();
                          }}
                        >
                          <X size={16} />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        chain([...steps, 0]);
                        reset();
                      }}
                    >
                      + Add step
                    </button>
                  </div>
                );
              return (
                <label key={k}>
                  {label}
                  {Array.isArray(v) ? (
                    <select name={k}>
                      {v.map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  ) : k === "outline" ? (
                    <textarea name={k} placeholder={v} required rows={5} />
                  ) : typeof v === "number" ? (
                    <input
                      type="number"
                      name={k}
                      defaultValue={v}
                      min={k === "mb" ? 0.01 : 0}
                      max={k === "opacity" ? 100 : undefined}
                      step={k === "mb" ? ".01" : 1}
                      required
                    />
                  ) : (
                    <input
                      name={k}
                      placeholder={v}
                      required={[
                        "password",
                        "confirm",
                        "pages",
                        "phrase",
                      ].includes(k)}
                      type={
                        ["password", "confirm"].includes(k)
                          ? "password"
                          : "text"
                      }
                      autoComplete="off"
                    />
                  )}
                </label>
              );
            })}
            {id === "watermark" && (
              <label>
                Or use a logo instead
                <input type="file" name="logo" accept=".png,.jpg,.jpeg,.webp" />
              </label>
            )}
            {["edit", "sign"].includes(id) && (
              <p>
                Edits are placed over the original. Replacing text, using
                whiteout or editing rotated pages flattens the affected page.
                Use Redact for sensitive information.
              </p>
            )}
            {imageOnly.includes(id) && (
              <p>
                Exports page images in a new PDF. Original text won’t be
                selectable.
              </p>
            )}
            {id === "crop" && (
              <p>
                Cropping hides margins. Use Redact to permanently remove
                content.
              </p>
            )}
            {id === "meta" && (
              <p>Blank fields clear the corresponding values.</p>
            )}
            {id === "open" && (
              <p>
                Only open files you’re authorized to access. The current
                password is required.
              </p>
            )}
            {id === "protect" && (
              <p>Keep your password safe. It cannot be recovered here.</p>
            )}
            {!interactive && (
              <Actions {...{ busy, status, error, result, files }} />
            )}
          </div>
        </div>
        {interactive && files.length > 0 && engine && (
          <Board
            key={files[0].name}
            file={files[0]}
            api={engine}
            id={id}
            marks={marks}
            change={(m) => {
              change(m);
              reset();
            }}
          />
        )}
        {interactive && (
          <div className="pdfpanel">
            <Actions {...{ busy, status, error, result, files }} />
          </div>
        )}
      </fieldset>
    </form>
  );
}
function Actions({ busy, status, error, result, files }) {
  return (
    <div aria-live="polite">
      <button type="submit" className="pdfgo" disabled={busy || !files.length}>
        <Download size={18} />
        {busy ? status : "Process & download"}
      </button>
      {error && <p role="alert">{error}</p>}
      {result && (
        <a className="again" href={result.url} download={result.filename}>
          Download again · {result.filename}
        </a>
      )}
    </div>
  );
}
