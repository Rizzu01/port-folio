export type Row = { description: string; price: string; qty: string };
export type Fields = Record<string, string>;
const hundredths = (v: string) => Math.round((Number(v) || 0) * 100);
export const amount = (row: Row) =>
  Math.round((hundredths(row.price) * hundredths(row.qty)) / 100);
export function totals(rows: Row[], rate: string) {
  const subtotal = rows.reduce((sum, row) => sum + amount(row), 0);
  const tax = Math.round((subtotal * hundredths(rate)) / 10000);
  return { subtotal, tax, total: subtotal + tax };
}
export function formatter(currency: string) {
  const fmt = new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return (n: number) => fmt.format(n / 100).replace(/\.00$/, "");
}
function date(value: string) {
  return value
    ? new Date(value + "T12:00").toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";
}

// Draw preview and export from the same A4 artwork, including the browser's currency glyphs.
export function draw(
  f: Fields,
  rows: Row[],
  logo: HTMLImageElement | null,
  scale: number,
) {
  const pages: HTMLCanvasElement[] = [];
  const money = formatter(f.currency);
  const { subtotal, tax, total } = totals(rows, f.tax);
  const ink = "#151514",
    accent = "#ff9100";
  let c: CanvasRenderingContext2D;
  let y = 0;
  function label(
    value: string,
    x: number,
    top: number,
    size: number,
    width: number,
    bold = false,
    right = false,
  ) {
    c.font =
      (bold ? "700 " : "400 ") +
      size +
      "px " +
      getComputedStyle(document.body).fontFamily;
    c.textAlign = right ? "right" : "left";
    c.fillStyle = ink;
    c.fillText(value, x, top, width);
  }
  function bar(top: number, h: number) {
    c.fillStyle = accent;
    c.fillRect(80, top, 840, h);
  }
  function wrap(value: string, width: number, size: number, bold = false) {
    c.font =
      (bold ? "700 " : "400 ") +
      size +
      "px " +
      getComputedStyle(document.body).fontFamily;
    const lines: string[] = [];
    for (const para of value.split("\n").filter((line) => line.trim())) {
      let line = "";
      for (const word of para.trim().split(/\s+/)) {
        if (line && c.measureText(line + " " + word).width > width) {
          lines.push(line);
          line = "";
        }
        if (line) line += " ";
        for (const ch of word) {
          if (c.measureText(line + ch).width > width) {
            lines.push(line);
            line = "";
          }
          line += ch;
        }
      }
      lines.push(line);
    }
    return lines;
  }
  function start() {
    const canvas = document.createElement("canvas");
    pages.push(canvas);
    canvas.width = 1000 * scale;
    canvas.height = 1414 * scale;
    c = canvas.getContext("2d")!;
    c.scale(scale, scale);
    c.fillStyle = "white";
    c.fillRect(0, 0, 1000, 1414);
    c.textBaseline = "middle";
    c.letterSpacing = "-6px";
    label("Invoice", 87, 112, 104, 338, true);
    c.letterSpacing = "0px";
    c.font = "700 42px Arial";
    const id = "#" + (f.number.trim().replace(/^#/, "") || "—");
    const w = Math.min(242, c.measureText(id).width + 30);
    c.fillStyle = accent;
    c.fillRect(446, 79, w, 68);
    label(id, 461, 115, 42, w - 30, true);
    label("Issued: " + date(f.issued), 910, 97, 21, 207, false, true);
    label("Due: " + date(f.due), 910, 126, 21, 207, false, true);
    y = 220;
  }
  function header() {
    bar(y, 62);
    label("Description", 100, y + 32, 23, 356, true);
    label("Price", 633, y + 32, 23, 155, true, true);
    label("Qty", 717, y + 32, 23, 74, true, true);
    label("Subtotal", 900, y + 32, 23, 169, true, true);
    y += 78;
  }
  start();
  y = 272;
  label("Billed to", 94, y, 25, 360, true);
  let left = y + 45;
  for (const part of [
    f.client || "Client name",
    f.company,
    f.address,
    f.contact,
  ].filter(Boolean)) {
    for (const line of wrap(part, 365, 23)) {
      label(line, 94, left, 23, 365);
      left += 32;
    }
  }
  let right = y;
  if (logo) {
    const ratio = Math.min(370 / logo.width, 125 / logo.height);
    c!.drawImage(
      logo,
      906 - logo.width * ratio,
      right - 14,
      logo.width * ratio,
      logo.height * ratio,
    );
    right += logo.height * ratio + 22;
  }
  const size = logo ? 31 : f.business?.length > 30 ? 38 : 54;
  for (const line of wrap(f.business || "Your business", 415, size, true)) {
    label(line, 906, right + size / 3, size, 415, true, true);
    right += size * 1.08;
  }
  right += 12;
  for (const part of [f.sender, f.location, f.email].filter(Boolean)) {
    for (const line of wrap(part, 410, 21)) {
      label(line, 906, right, 21, 410, false, true);
      right += 29;
    }
  }
  y = Math.max(560, left + 70, right + 70);
  if (y > 1180) start();
  header();
  for (const row of rows) {
    const lines = wrap(row.description || "Item description", 360, 22);
    const height = lines.length * 30 + 32;
    if (y + height > 1334) {
      start();
      header();
    }
    lines.forEach((line, i) => label(line, 100, y + 18 + i * 30, 22, 360));
    label(money(hundredths(row.price)), 633, y + 18, 22, 160, false, true);
    label(row.qty || "0", 717, y + 18, 22, 72, false, true);
    label(money(amount(row)), 900, y + 18, 22, 170, false, true);
    y += height;
  }
  if (y + 210 > 1334) start();
  y = Math.max(1140, y + 45);
  label("Subtotal", 100, y, 24, 420, true);
  label(money(subtotal), 900, y, 24, 350, true, true);
  label("Tax (" + (Number(f.tax) || 0) + "%)", 100, y + 51, 24, 420, true);
  label(money(tax), 900, y + 51, 24, 350, true, true);
  bar(y + 86, 66);
  label("Total", 100, y + 120, 27, 420, true);
  label(money(total), 900, y + 120, 27, 360, true, true);
  if (pages.length > 1)
    pages.forEach((page, i) => {
      c = page.getContext("2d")!;
      label(i + 1 + " / " + pages.length, 900, 1370, 17, 130, false, true);
    });
  return pages;
}
