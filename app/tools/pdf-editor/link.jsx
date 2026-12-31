import { useEffect, useRef, useState } from "react";
import { X, Trash2 } from "lucide-react";
const kinds = [
  ["url", "external URL", "https://example.com"],
  ["email", "email address", "you@example.com"],
  ["phone", "phone number", "+91 98765 43210"],
  ["page", "internal page", "Page number"],
];
function destination(kind, s, total) {
  const value = s.trim();
  if (kind === "page") {
    if (!/^\d+$/.test(value) || +value < 1 || +value > total)
      throw Error("Enter a page from 1 to " + total + ".");
    return { toPage: +value };
  }
  if (kind === "email") {
    if (!/^[^\s@?#]+@[^\s@?#]+\.[^\s@?#]+$/.test(value))
      throw Error("Enter a valid email address.");
    return { uri: "mailto:" + encodeURIComponent(value).replace("%40", "@") };
  }
  if (kind === "phone") {
    const digits = value.replace(/[\s().-]/g, "");
    if (!/^\+?\d{3,15}$/.test(digits))
      throw Error("Enter a valid phone number.");
    return { uri: "tel:" + digits };
  }
  try {
    if (!value || /\s/.test(value)) throw Error();
    const url = new URL(
      /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : "https://" + value,
    );
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password
    )
      throw Error();
    return { uri: url.href };
  } catch {
    throw Error("Enter an HTTP or HTTPS website address.");
  }
}
export default function LinkBox({ mark, total, canvas, save, close, remove }) {
  const dialog = useRef(null);
  const [kind, setKind] = useState(mark.kind || "url"),
    [values, update] = useState({ [kind]: mark.value || "" }),
    [error, warn] = useState("");
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    function place() {
      const b = canvas.getBoundingClientRect();
      const y = b.top + (mark.y + mark.h) * b.height + 12;
      const top =
        y + el.offsetHeight < innerHeight
          ? y
          : b.top + mark.y * b.height - el.offsetHeight - 12;
      el.style.top =
        Math.max(8, Math.min(top, innerHeight - el.offsetHeight - 8)) + "px";
      el.style.left =
        Math.max(
          8,
          Math.min(
            b.left + (mark.x + mark.w / 2) * b.width - el.offsetWidth / 2,
            innerWidth - el.offsetWidth - 8,
          ),
        ) + "px";
    }
    place();
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("resize", place);
      el.close();
    };
  }, [canvas, mark]);
  useEffect(() => {
    dialog.current
      .querySelector('[data-kind="' + kind + '"]')
      .focus({ preventScroll: true });
  }, [kind]);
  function apply() {
    const value = (values[kind] || "").trim();
    try {
      const dest = destination(kind, value, total);
      save({
        x: mark.x,
        y: mark.y,
        w: mark.w,
        h: mark.h,
        page: mark.page,
        mode: "Link",
        kind,
        value,
        ...dest,
      });
    } catch (e) {
      warn(e.message);
    }
  }
  return (
    <dialog
      className="linkbox"
      ref={dialog}
      aria-label="Link properties"
      onCancel={close}
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target.tagName === "INPUT") {
          e.preventDefault();
          apply();
        }
      }}
    >
      <div>
        <strong>Link properties</strong>
        <button type="button" aria-label="Cancel" onClick={close}>
          <X size={17} />
        </button>
      </div>
      {kinds.map(([k, label, hint]) => (
        <section key={k}>
          <label>
            <input
              type="radio"
              name="linkType"
              checked={kind === k}
              onChange={() => {
                setKind(k);
                warn("");
              }}
            />
            Link to {label}
          </label>
          <input
            aria-label={label}
            data-kind={k}
            placeholder={k === "page" ? "1 – " + total : hint}
            inputMode={k === "page" ? "numeric" : k === "phone" ? "tel" : k}
            value={values[k] || ""}
            onFocus={() => {
              setKind(k);
              warn("");
            }}
            onChange={(e) => {
              update({ ...values, [k]: e.target.value });
              warn("");
            }}
          />
        </section>
      ))}
      {error && <p role="alert">{error}</p>}
      <div>
        <button type="button" onClick={remove}>
          <Trash2 size={15} />
          Delete link
        </button>
        <button type="button" onClick={apply}>
          Save link
        </button>
      </div>
    </dialog>
  );
}
