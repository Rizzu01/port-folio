export const pathData = (commands) =>
  commands.map((command) => command.join(" ")).join(" ");
export function svg(vector) {
  const { width, height, shapes, palette } = vector;
  const paths = shapes.map(({ label, commands }) => {
    const [r, g, b, a] = palette[label];
    return (
      '<path fill="rgb(' +
      [r, g, b].join(",") +
      ')" fill-opacity="' +
      (a / 255).toFixed(4) +
      '" d="' +
      pathData(commands) +
      '"/>'
    );
  });
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    width +
    '" height="' +
    height +
    '" viewBox="0 0 ' +
    width +
    " " +
    height +
    '">' +
    paths.join("\n") +
    "</svg>"
  );
}

export async function pdf({ width, height, shapes, palette }) {
  const { PDFDocument, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const page = doc.addPage([width, height]);
  for (const { label, commands } of shapes) {
    const [r, g, b, opacity] = palette[label].map((v) => v / 255);
    page.drawSvgPath(pathData(commands), {
      x: 0,
      y: height,
      color: rgb(r, g, b),
      opacity,
    });
  }
  return doc.save();
}

export function eps({ width, height, shapes, palette }) {
  const out = [
    "%!PS-Adobe-3.0 EPSF-3.0",
    "%%BoundingBox: 0 0 " + width + " " + height,
    "%%EndComments",
    "gsave",
    "0 " + height + " translate 1 -1 scale",
  ];
  for (const { label, commands } of shapes) {
    const color = palette[label];
    const alpha = color[3] / 255;
    out.push(
      color
        .slice(0, 3)
        .map((v) => ((v * alpha + 255 * (1 - alpha)) / 255).toFixed(5))
        .join(" ") + " setrgbcolor",
      "newpath",
    );
    let x, y;
    for (const [op, a, b, c, d, e, f] of commands) {
      if (op === "Z") {
        out.push("closepath");
        continue;
      }
      if (op === "C") {
        out.push([a, b, c, d, e, f].join(" ") + " curveto");
        x = e;
        y = f;
      } else if (op === "Q") {
        const cubic = [
          x + (2 / 3) * (a - x),
          y + (2 / 3) * (b - y),
          c + (2 / 3) * (a - c),
          d + (2 / 3) * (b - d),
          c,
          d,
        ];
        out.push(cubic.map((n) => +n.toFixed(4)).join(" ") + " curveto");
        x = c;
        y = d;
      } else {
        out.push([a, b, op === "M" ? "moveto" : "lineto"].join(" "));
        x = a;
        y = b;
      }
    }
    out.push("fill");
  }
  return out.concat("grestore", "showpage", "%%EOF").join("\n");
}
