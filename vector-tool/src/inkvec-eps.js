import svgpath from "svgpath";

const num = (n) => Number(n.toFixed(5));
const attr = (node, name, fallback = 0) =>
  node.hasAttribute(name) ? Number(node.getAttribute(name)) : fallback;

function drawingPath(node) {
  const n = (name) => attr(node, name);
  if (node.localName === "path") return node.getAttribute("d");
  if (node.localName === "polygon" || node.localName === "polyline")
    return (
      "M" +
      node.getAttribute("points") +
      (node.localName === "polygon" ? "Z" : "")
    );
  if (node.localName === "line")
    return `M${n("x1")} ${n("y1")}L${n("x2")} ${n("y2")}`;
  if (node.localName === "rect") {
    const x = n("x"),
      y = n("y"),
      w = n("width"),
      h = n("height");
    const rx = Math.min(attr(node, "rx", n("ry")), w / 2),
      ry = Math.min(attr(node, "ry", rx), h / 2);
    if (!rx || !ry) return `M${x} ${y}h${w}v${h}h${-w}Z`;
    return `M${x + rx} ${y}h${w - 2 * rx}a${rx} ${ry} 0 0 1 ${rx} ${ry}v${h - 2 * ry}a${rx} ${ry} 0 0 1 ${-rx} ${ry}h${2 * rx - w}a${rx} ${ry} 0 0 1 ${-rx} ${-ry}v${2 * ry - h}a${rx} ${ry} 0 0 1 ${rx} ${-ry}Z`;
  }
  const cx = n("cx"),
    cy = n("cy"),
    rx = attr(node, "rx", n("r")),
    ry = attr(node, "ry", n("r"));
  return `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;
}

function pathCommands(d) {
  const path = svgpath(d).abs().unshort().unarc();
  if (path.err) throw new Error(path.err);
  const lines = ["newpath"];
  path.iterate(([op, ...p], index, x, y) => {
    if (op === "M" || op === "L")
      lines.push(p.map(num).join(" ") + (op === "M" ? " moveto" : " lineto"));
    else if (op === "H") lines.push(num(p[0]) + " " + num(y) + " lineto");
    else if (op === "V") lines.push(num(x) + " " + num(p[0]) + " lineto");
    else if (op === "C") lines.push(p.map(num).join(" ") + " curveto");
    else if (op === "Q") {
      const [a, b, c, d] = p;
      lines.push(
        [
          x + (2 * (a - x)) / 3,
          y + (2 * (b - y)) / 3,
          c + (2 * (a - c)) / 3,
          d + (2 * (b - d)) / 3,
          c,
          d,
        ]
          .map(num)
          .join(" ") + " curveto",
      );
    } else if (op.toUpperCase() === "Z") lines.push("closepath");
    else throw new Error("Unsupported curve " + op);
  });
  return lines.join("\n");
}

// EPS has no alpha channel. Composite each ink or gradient stop onto white.
function color(hex, alpha) {
  if (!/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex))
    throw new Error("Unsupported EPS color");
  const full =
    hex.length === 4
      ? [...hex.slice(1)].map((c) => c + c).join("")
      : hex.slice(1);
  return full
    .match(/../g)
    .map((c) => num(1 - alpha + (alpha * parseInt(c, 16)) / 255))
    .join(" ");
}
function gradientShading(g, alpha) {
  const stops = [...g.querySelectorAll("stop")].map((s) => {
    const off = s.getAttribute("offset") || "0";
    return {
      offset: parseFloat(off) / (off.endsWith("%") ? 100 : 1),
      rgb: color(
        s.getAttribute("stop-color"),
        alpha * attr(s, "stop-opacity", 1),
      ),
    };
  });
  if (!stops.length) throw new Error("Empty gradient");
  if (stops[0].offset > 0) stops.unshift({ ...stops[0], offset: 0 });
  if (stops.at(-1).offset < 1) stops.push({ ...stops.at(-1), offset: 1 });
  const fn = (a, b) =>
    `<< /FunctionType 2 /Domain [0 1] /C0 [${a.rgb}] /C1 [${b.rgb}] /N 1 >>`;
  const intervals = stops
    .slice(1)
    .flatMap((stop, i) =>
      stop.offset > stops[i].offset
        ? [{ end: stop.offset, func: fn(stops[i], stop) }]
        : [],
    );
  const functionPS =
    intervals.length < 2
      ? intervals[0]?.func || fn(stops[0], stops[0])
      : `<< /FunctionType 3 /Domain [0 1] /Functions [${intervals.map((s) => s.func).join(" ")}] /Bounds [${intervals
          .slice(0, -1)
          .map((s) => num(s.end))
          .join(" ")}] /Encode [${intervals.map(() => "0 1").join(" ")}] >>`;
  const radial = g.localName === "radialGradient";
  const coords = radial
    ? [
        attr(g, "fx", attr(g, "cx")),
        attr(g, "fy", attr(g, "cy")),
        attr(g, "fr"),
        attr(g, "cx"),
        attr(g, "cy"),
        attr(g, "r"),
      ]
    : ["x1", "y1", "x2", "y2"].map((k) => attr(g, k));
  return `<< /ShadingType ${radial ? 3 : 2} /ColorSpace /DeviceRGB /Coords [${coords.map(num).join(" ")}] /Function ${functionPS} /Extend [true true] >> shfill`;
}
function transform(node, property) {
  const list = node[property]?.baseVal;
  // Consolidation mutates only the temporary export document.
  const m = list?.numberOfItems && list.consolidate()?.matrix;
  return m
    ? "[" + [m.a, m.b, m.c, m.d, m.e, m.f].map(num).join(" ") + "] concat"
    : "";
}
export function toPostScript(root) {
  const [x, y, w, h] = root
    .getAttribute("viewBox")
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const lines = [
    "%!PS-Adobe-3.0 EPSF-3.0",
    "%%BoundingBox: 0 0 " + Math.ceil(w) + " " + Math.ceil(h),
    "%%LanguageLevel: 3",
    "%%EndComments",
    "gsave",
    `0 ${h} translate 1 -1 scale ${-x} ${-y} translate`,
    `${x} ${y} ${w} ${h} rectclip`,
  ];
  function draw(node, inherited) {
    if (
      ![
        "g",
        "path",
        "rect",
        "circle",
        "ellipse",
        "polygon",
        "polyline",
        "line",
      ].includes(node.localName)
    )
      return;
    const style = { ...inherited };
    for (const name of Object.keys(style))
      if (node.hasAttribute(name)) style[name] = node.getAttribute(name);
    style.opacity = inherited.opacity * attr(node, "opacity", 1);
    lines.push("gsave", transform(node, "transform"));
    if (node.localName === "g") {
      for (const child of node.children) draw(child, style);
    } else {
      const path = pathCommands(drawingPath(node));
      if (style.fill !== "none") {
        const even = style["fill-rule"] === "evenodd",
          alpha = style.opacity * style["fill-opacity"];
        const id = /^url\(#([^)]+)\)$/.exec(style.fill)?.[1];
        if (id) {
          const g = root.ownerDocument.getElementById(id);
          if (!g || g.getAttribute("gradientUnits") !== "userSpaceOnUse")
            throw new Error("Unsupported EPS gradient");
          lines.push(
            "gsave",
            path,
            even ? "eoclip" : "clip",
            transform(g, "gradientTransform"),
            gradientShading(g, alpha),
            "grestore",
          );
        } else
          lines.push(
            color(style.fill, alpha) + " setrgbcolor",
            path,
            even ? "eofill" : "fill",
          );
      }
      if (style.stroke !== "none") {
        const caps = { butt: 0, round: 1, square: 2 },
          joins = { miter: 0, round: 1, bevel: 2 };
        lines.push(
          color(style.stroke, style.opacity * style["stroke-opacity"]) +
            " setrgbcolor",
          num(Number(style["stroke-width"])) + " setlinewidth",
          caps[style["stroke-linecap"]] + " setlinecap",
          joins[style["stroke-linejoin"]] + " setlinejoin",
          path,
          "stroke",
        );
      }
    }
    lines.push("grestore");
  }
  const defaults = {
    fill: "#000",
    stroke: "none",
    opacity: 1,
    "fill-opacity": 1,
    "stroke-opacity": 1,
    "stroke-width": 1,
    "fill-rule": "nonzero",
    "stroke-linecap": "butt",
    "stroke-linejoin": "miter",
  };
  for (const node of root.children) draw(node, defaults);
  return lines
    .concat("grestore", "showpage", "%%EOF")
    .filter(Boolean)
    .join("\n");
}
