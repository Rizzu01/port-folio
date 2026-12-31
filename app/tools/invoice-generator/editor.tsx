"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Download, Plus, Upload, Trash2 } from "lucide-react";
import {
  draw,
  amount,
  formatter,
  totals,
  type Row,
  type Fields,
} from "./render";

const blank = { description: "", price: "", qty: "1" };
const initial = {
  number: "A00001",
  currency: "INR",
  tax: "0",
  issued: "",
  due: "",
};
function localDay(offset: number) {
  const day = new Date();
  day.setDate(day.getDate() + offset);
  return [
    day.getFullYear(),
    String(day.getMonth() + 1).padStart(2, "0"),
    String(day.getDate()).padStart(2, "0"),
  ].join("-");
}

export default function Editor() {
  const [f, set] = useState<Fields>(initial);
  const [rows, update] = useState<Row[]>([blank]);
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [busy, working] = useState(false);
  const [error, warn] = useState("");
  const preview = useRef<HTMLDivElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const money = formatter(f.currency);
  const { subtotal, tax, total } = totals(rows, f.tax);
  useEffect(() => {
    set({ ...initial, issued: localDay(0), due: localDay(14) });
  }, []);
  useEffect(() => {
    let active = true;
    document.fonts.ready.then(() => {
      if (active) preview.current?.replaceChildren(...draw(f, rows, logo, 1));
    });
    return () => {
      active = false;
    };
  }, [f, rows, logo]);

  function bind(key: string) {
    return {
      value: f[key] || "",
      onChange: (
        e: React.ChangeEvent<
          HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
        >,
      ) => set({ ...f, [key]: e.target.value }),
    };
  }
  function field(
    key: string,
    title: string,
    placeholder = "",
    required = false,
    type = "text",
  ) {
    return (
      <label>
        {title}
        {required ? " *" : ""}
        <input
          {...bind(key)}
          type={type}
          min={key === "due" ? f.issued : undefined}
          required={required}
          pattern={required && type === "text" ? "^.*\\S.*$" : undefined}
          maxLength={key === "number" ? 20 : 64}
          placeholder={placeholder}
        />
      </label>
    );
  }
  function address(key: string) {
    return (
      <label className="wide">
        Address
        <textarea
          {...bind(key)}
          rows={2}
          maxLength={160}
          placeholder="Street, city, state, postal code, country"
        />
      </label>
    );
  }
  async function readLogo(file?: File) {
    if (!file) return;
    const svg = file.type === "image/svg+xml" || /\.svg$/i.test(file.name);
    if (
      (!svg && !["image/jpeg", "image/png", "image/webp"].includes(file.type)) ||
      file.size > 5242880
    ) {
      warn("Choose a SVG, PNG, JPG or WebP file up to 5 MB.");
      return;
    }
    working(true);
    warn("");
    // Decode SVG as an isolated image, including files with no OS MIME type.
    const url = URL.createObjectURL(
      svg ? file.slice(0, file.size, "image/svg+xml") : file,
    );
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      if (!img.naturalWidth || !img.naturalHeight) throw new Error("Empty logo");
      setLogo(img);
    } catch {
      warn("Couldn’t read this logo. Try a different image.");
    } finally {
      URL.revokeObjectURL(url);
      working(false);
    }
  }
  async function download(e: React.FormEvent) {
    e.preventDefault();
    working(true);
    warn("");
    try {
      const { jsPDF } = await import("jspdf");
      await document.fonts.ready;
      const pdf = new jsPDF({ format: "a4", unit: "mm", compress: true });
      draw(f, rows, logo, 2).forEach((page, i) => {
        if (i) pdf.addPage();
        pdf.addImage(
          page.toDataURL("image/jpeg", 0.98),
          "JPEG",
          0,
          0,
          210,
          297,
        );
      });
      pdf.save("Invoice-" + f.number.replace(/[^a-z0-9_-]/gi, "_") + ".pdf");
    } catch {
      warn("PDF could not be created. Check your connection and try again.");
    } finally {
      working(false);
    }
  }
  function item(row: Row, i: number, key: keyof Row, title: string) {
    const numeric = key !== "description";
    return (
      <label>
        {title}
        <input
          type={numeric ? "number" : "text"}
          required
          min={key === "qty" ? 0.01 : 0}
          max={key === "qty" ? 9999 : 9999999}
          step=".01"
          maxLength={240}
          pattern={numeric ? undefined : ".*\\S.*"}
          placeholder={numeric ? "0.00" : "Design service"}
          value={row[key]}
          onChange={(e) =>
            update(
              rows.map((r, j) =>
                j === i ? { ...r, [key]: e.target.value } : r,
              ),
            )
          }
        />
      </label>
    );
  }
  return (
    <section className="cr-tools-content invoice">
      <a href="/tools" className="cr-tools-back">
        <ArrowLeft size={16} /> All tools
      </a>
      <div className="cr-tools-heading">
        <h1>
          Invoice <em>generator.</em>
        </h1>
      </div>
      <form id="invoice-fields" onSubmit={download}>
        <div className="fields">
          <section>
            <h2>Invoice details</h2>
            {field("number", "Invoice number", "A00001", true)}
            <label>
              Currency
              <select {...bind("currency")}>
                {["INR", "USD", "EUR", "GBP", "AED", "CAD", "AUD"].map(
                  (code) => (
                    <option key={code}>{code}</option>
                  ),
                )}
              </select>
            </label>
            {field("issued", "Issued", "", true, "date")}
            {field("due", "Due", "", true, "date")}
          </section>
          <section>
            <h2>Your business</h2>
            <div className="wide upload">
              <input
                hidden
                type="file"
                accept="image/svg+xml,.svg,image/jpeg,image/png,image/webp"
                ref={upload}
                onChange={(e) => {
                  readLogo(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => upload.current?.click()}
              >
                <Upload size={16} />
                {logo ? "Replace logo" : "Upload logo"}
              </button>
              {logo ? (
                <button type="button" onClick={() => setLogo(null)}>
                  Remove
                </button>
              ) : (
                <small>SVG, PNG, JPG or WebP · 5 MB max</small>
              )}
            </div>
            {field("business", "Business or full name", "Your studio", true)}
            {field("sender", "Contact name", "Optional")}
            {address("location")}
            <div className="wide">
              {field("email", "Email or phone", "Optional")}
            </div>
          </section>
          <section>
            <h2>Billed to</h2>
            {field("client", "Client name", "Full name", true)}
            {field("company", "Company", "Optional")}
            {address("address")}
            <div className="wide">
              {field("contact", "Email or phone", "Optional")}
            </div>
          </section>
          <section>
            <h2>Line items</h2>
            {rows.map((row, i) => (
              <div className="line wide" key={i}>
                {item(row, i, "description", "Description")}
                {item(row, i, "price", "Price")}
                {item(row, i, "qty", "Qty")}
                <button
                  type="button"
                  aria-label={"Remove item " + (i + 1)}
                  disabled={rows.length === 1}
                  onClick={() => update(rows.filter((_, j) => i !== j))}
                >
                  <Trash2 size={16} />
                </button>
                <small className="wide">Subtotal · {money(amount(row))}</small>
              </div>
            ))}
            <button
              className="wide"
              type="button"
              onClick={() => update([...rows, blank])}
            >
              <Plus size={16} /> Add item
            </button>
            <label>
              Tax (%)
              <input
                type="number"
                {...bind("tax")}
                min="0"
                max="100"
                step=".01"
              />
            </label>
            <div className="summary">
              <small>Subtotal {money(subtotal)}</small>
              <small>Tax {money(tax)}</small>
            </div>
          </section>
        </div>
        <aside id="invoice-preview">
          <div className="actions">
            <strong>Live preview</strong>
            <a href="#invoice-fields" className="mobile">
              Edit
            </a>
            <span>A4</span>
          </div>
          <div
            className="paper"
            ref={preview}
            role="img"
            aria-label="Invoice preview"
          />
          <div className="actions bottom">
            <a href="#invoice-preview" className="mobile">
              Preview
            </a>
            <strong aria-live="polite">{money(total)}</strong>
            <button disabled={busy}>
              <Download size={17} /> Download PDF
            </button>
          </div>
          {error && <p role="alert">{error}</p>}
        </aside>
      </form>
    </section>
  );
}
