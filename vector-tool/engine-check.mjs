// Run with node --test engine-check.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { svg, eps } from "./src/export.js";
import { segment, trace } from "./src/engine.js";

function raster(width, height, pixel) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++)
    data.set(pixel(i % width, Math.floor(i / width)), 4 * i);
  return { width, height, data };
}

test("close inks and low opacity survive exact segmentation", () => {
  const colors = [
    [17, 33, 33, 255],
    [30, 33, 33, 255],
    [70, 20, 30, 7],
    [0, 0, 0, 0],
  ];
  const map = segment(
    raster(4, 1, (x) => colors[x]),
    3,
  );
  assert.deepEqual(
    Array.from(map.labels, (i) => map.palette[i]),
    colors,
  );
});

test("a one-pixel feature has a full square outline", () => {
  const map = segment(
    raster(1, 1, () => [255, 0, 0, 255]),
    2,
  );
  for (const detail of ["balanced", "precise"])
    assert.deepEqual(trace(map, detail).shapes[0].commands, [
      ["M", 0, 0],
      ["L", 1, 0],
      ["L", 1, 1],
      ["L", 0, 1],
      ["Z"],
    ]);
});

test("rectangular holes have opposite winding", () => {
  const map = segment(
    raster(7, 7, (x, y) =>
      x > 1 && x < 5 && y > 1 && y < 5 ? [0, 0, 0, 0] : [0, 0, 0, 255],
    ),
    2,
  );
  const { shapes } = trace(map, "balanced");
  assert.deepEqual(shapes[0].commands.slice(5), [
    ["M", 2, 2],
    ["L", 2, 5],
    ["L", 5, 5],
    ["L", 5, 2],
    ["Z"],
  ]);
});

test("gradient fits the palette budget with bounded error", () => {
  const input = raster(128, 128, (x, y) => [2 * x, 2 * y, x + y, 255]);
  const map = segment(input, 8);
  assert.equal(map.palette.length, 9);
  let error = 0;
  input.data.forEach(
    (v, i) => (error += (v - map.palette[map.labels[i >> 2]][i % 4]) ** 2),
  );
  assert.ok(Math.sqrt(error / input.data.length) < 22);
});

test("antialias coverage becomes a smooth ring with a reversed inner arc", () => {
  const input = raster(96, 96, (x, y) => {
    const d = Math.hypot(x + 0.5 - 47.3, y + 0.5 - 48.1);
    const coverage = Math.max(0, Math.min(1, 32.5 - d, d - 17.5));
    return [0, 0, 0, Math.round(255 * coverage)];
  });
  const map = segment(input, 8);
  assert.equal(map.palette.length, 2);
  const vector = trace(map);
  assert.equal(vector.shapes.length, 1);
  const commands = vector.shapes[0].commands;
  assert.equal(commands.map((c) => c[0]).join(""), "MCCCCZMCCCCZ");
  assert.ok(commands[1][2] > commands[0][2]);
  assert.ok(commands[7][2] < commands[6][2]);
  assert.ok(Math.abs(commands[0][1] - 79.3) < 0.2);
  assert.equal(eps(vector).match(/curveto/g).length, 8);
  assert.doesNotMatch(svg(vector), /NaN|Infinity|<image/);
});

test("a rounded rectangle keeps four straight sides and four smooth corners", () => {
  const input = raster(80, 48, (x, y) => {
    const dx = Math.max(0, Math.abs(x + 0.5 - 40) - 24);
    const dy = Math.max(0, Math.abs(y + 0.5 - 24) - 8);
    return Math.hypot(dx, dy) < 8 ? [8, 23, 31, 255] : [0, 0, 0, 0];
  });
  const [{ commands }] = trace(segment(input, 8)).shapes;
  assert.equal(commands.map((c) => c[0]).join(""), "MLCLCLCLCZ");
});

test("a limited palette of coverage levels does not produce a stack of fringes", () => {
  const input = raster(96, 96, (x, y) => {
    const d = Math.hypot(x + 0.5 - 48, y + 0.5 - 48);
    return [
      0,
      0,
      0,
      (Math.round(Math.max(0, Math.min(1, 31.5 - d)) * 4) * 255) / 4,
    ];
  });
  const map = segment(input, 8);
  assert.equal(map.palette.length, 2);
  assert.equal(trace(map).shapes[0].commands.length, 6);
});

test("paint and undo invalidate and restore the original edge offsets", () => {
  const image = raster(60, 60, (x, y) => [
    0,
    0,
    0,
    255 * Math.max(0, Math.min(1, 20.5 - Math.hypot(x - 30, y - 30))),
  ]);
  const map = segment(image, 8);
  const before = svg(trace(map));
  const saved = map.labels.slice();
  map.labels.fill(0);
  map.labels[10 * 60 + 30] = 1;
  assert.deepEqual(trace(map).shapes[0].commands, [
    ["M", 30, 10],
    ["L", 31, 10],
    ["L", 31, 11],
    ["L", 30, 11],
    ["Z"],
  ]);
  map.labels = saved;
  assert.equal(svg(trace(map)), before);
});

test("transparent and translucent regions do not acquire an opaque underlay", () => {
  const input = raster(20, 20, (x, y) =>
    x < 1
      ? [0, 0, 0, 0]
      : x > 5 && x < 12 && y > 5 && y < 12
        ? [200, 0, 0, 128]
        : [240, 240, 240, 255],
  );
  const output = trace(segment(input, 8));
  assert.equal(output.shapes.length, 2);
  assert.equal(output.shapes[0].commands.filter((c) => c[0] === "M").length, 2);
  assert.match(svg(output), /fill-opacity="0.5020"/);
});

test("a one-pixel diagonal is a continuous stroke, not a row of disconnected squares", () => {
  const image = raster(96, 96, (x, y) => [
    0,
    0,
    0,
    x >= 5 && x < 90 ? 255 * (1 - Math.abs(y - x) / Math.SQRT2) : 0,
  ]);
  const { shapes } = trace(segment(image, 8));
  assert.equal(shapes.length, 1);
  assert.ok(shapes[0].commands.length < 12);
});

test("grain between two similar inks is removed without losing an isolated highlight", () => {
  const image = raster(256, 160, (x, y) => {
    const grain = ((x * 137 + y * 71) % 9) - 4;
    const spot = (x - 110) ** 2 + (y - 75) ** 2 < 16;
    const box = x >= 32 && x < 220 && y >= 20 && y < 140;
    const core = x >= 46 && x < 195 && y >= 32 && y < 126;
    const shade = spot ? 225 : !box ? 248 : core ? 43 : 6;
    const v = core && (x * 71 + y * 183) % 197 === 0 ? 5 : shade + grain;
    return [v, v + 1, v + 3, 255];
  });
  const map = segment(image, 8);
  const ink = (x, y) => map.labels[y * image.width + x];
  assert.equal(
    new Set([ink(10, 10), ink(35, 25), ink(50, 40), ink(110, 75)]).size,
    4,
  );
  const { shapes } = trace(map);
  assert.equal(shapes.length, 4);
  assert.ok(
    shapes.some(
      (s) => s.label === ink(110, 75) && s.commands.some((c) => c[0] === "C"),
    ),
  );
});

test("textured gradients keep their color range without a cloud of tiny paths", () => {
  const image = raster(320, 152, (x, y) => {
    const noise = ((x * 113 + y * 593 + x * y * 35) % 47) - 23;
    const t = x / 320;
    return [
      220 - 160 * t + noise,
      35 + 180 * t + noise,
      75 + 120 * t + noise,
      255,
    ];
  });
  const map = segment(image, 8);
  const { shapes } = trace(map);
  assert.equal(new Set(shapes.map((s) => s.label)).size, 8);
  assert.ok(shapes.length < 30);
  let error = 0;
  for (let i = 0; i < image.data.length; i++)
    error += Math.abs(map.palette[map.labels[i >> 2]][i % 4] - image.data[i]);
  assert.ok(error / image.data.length < 11);
  assert.equal(shapes[0].commands.map((c) => c[0]).join(""), "MLLLZ");
});

test("a multicolor cutout retains the transparent center and outer silhouette", () => {
  const image = raster(90, 90, (x, y) => {
    const d = Math.hypot(x - 45, y - 45);
    if (d < 11 || d > 35) return [0, 0, 0, 0];
    const n = (x * 113 + y * 53) % 17;
    return [35 + x * 2 + n, 150 + y * 0.6, 145 - y + n, 255];
  });
  const map = segment(image, 8);
  for (let i = 0; i < map.labels.length; i++)
    assert.equal(map.palette[map.labels[i]][3], image.data[i * 4 + 3]);
  const paths = trace(map).shapes;
  assert.ok(paths.length <= 12);
  assert.equal(paths[0].commands.filter((c) => c[0] === "M").length, 2);
});
