import { traceContours } from "./contours.js";
import { denoise, mergeSpecks } from "./cleanup.js";

const clear = [0, 0, 0, 0];

// Compare premultiplied colors, keeping opacity as a separate dimension.
function point(r, g, b, a) {
  return [(r * a) / 255, (g * a) / 255, (b * a) / 255, a];
}

function distance(a, b) {
  return (
    (a[0] - b[0]) ** 2 +
    (a[1] - b[1]) ** 2 +
    (a[2] - b[2]) ** 2 +
    (a[3] - b[3]) ** 2
  );
}

function nearest(p, centers) {
  let best = 0,
    error = Infinity;
  for (let j = 0; j < centers.length; j++) {
    const d = distance(p, centers[j]);
    if (d < error) {
      error = d;
      best = j;
    }
  }
  return best;
}

// A pixel between two inks measures coverage. In premultiplied space this
// also works for the transition between an ink and a transparent background.
function fraction(p, a, b) {
  let product = 0,
    norm = 0;
  for (let j = 0; j < 4; j++) {
    const v = b[j] - a[j];
    product += (p[j] - a[j]) * v;
    norm += v * v;
  }
  return norm ? Math.max(0, Math.min(1, product / norm)) : 0;
}

function mixError(p, a, b, t) {
  let error = 0;
  for (let j = 0; j < 4; j++) error += (p[j] - a[j] - t * (b[j] - a[j])) ** 2;
  return error;
}

function read(data, i) {
  const k = 4 * i;
  return point(data[k], data[k + 1], data[k + 2], data[k + 3]);
}

const rgba = ([r, g, b, a]) =>
  a
    ? [(r * 255) / a, (g * 255) / a, (b * 255) / a, a].map((v) =>
        Math.min(255, Math.round(v)),
      )
    : clear;

// Look for flat interiors before spending palette entries on edge blends.
// Requiring support in two dimensions rejects most one-pixel AA bands.
function interiors({ data, width, height }, maxColors) {
  const pixels = new Uint32Array(data.buffer, data.byteOffset, width * height);
  const counts = new Map();
  let flat = 0,
    total = 0;
  for (let i = 0; i < pixels.length; i++) {
    if (!data[i * 4 + 3]) continue;
    total++;
    if (i < width || i % width === 0) continue;
    const key = pixels[i];
    if (
      key !== pixels[i - 1] ||
      key !== pixels[i - width] ||
      key !== pixels[i - width - 1]
    )
      continue;
    flat++;
    let entry = counts.get(key);
    if (!entry) {
      if (counts.size > 4096) return;
      entry = { p: read(data, i), count: 0 };
      counts.set(key, entry);
    }
    entry.count++;
  }
  if (!flat || flat < total * 0.18) return;
  const modes = [...counts.values()].sort((a, b) => b.count - a.count);
  const centers = [],
    support = [];
  let represented = 0;
  for (const mode of modes) {
    const j = nearest(mode.p, centers);
    if (
      centers.length &&
      distance(centers[j], mode.p) <= 25 &&
      mode.count < support[j] * 0.04
    ) {
      represented += mode.count;
      continue;
    }
    if (centers.length === maxColors) break;
    centers.push(mode.p);
    support.push(mode.count);
    represented += mode.count;
  }
  if (represented < flat * 0.97) return;
  return centers;
}

// JPEG compression often removes every exact repeat of a dark ink. Gather
// modes from locally flat 3x3 windows, leaving the blurred edge colors out.
function compressedInks(
  { data, width, height },
  maxColors,
  colors,
  transparent,
) {
  const modes = new Map();
  let visible = 0;
  for (let y = 1; y < height - 1; y++) {
    windowLoop: for (let i = y * width + 1; i < (y + 1) * width - 1; i++) {
      const k = 4 * i;
      if (!data[k + 3]) continue;
      visible++;
      for (let dy = -width; dy <= width; dy += width)
        for (let dx = -1; dx <= 1; dx++) {
          const j = k + 4 * (dx + dy);
          for (let c = 0; c < 4; c++)
            if (Math.abs(data[j + c] - data[k + c]) > 15) continue windowLoop;
        }
      const p = read(data, i);
      const key = p.reduce((v, c) => v * 17 + Math.round(c / 16), 0);
      let m = modes.get(key);
      if (!m) {
        m = { count: 0, p: [0, 0, 0, 0] };
        modes.set(key, m);
      }
      m.count++;
      for (let c = 0; c < 4; c++) m.p[c] += p[c];
    }
  }
  const groups = [];
  let covered = 0;
  for (const m of [...modes.values()].sort((a, b) => b.count - a.count)) {
    if (m.count < 3) break;
    const p = m.p.map((v) => v / m.count);
    let group = groups.find((g) => distance(g.seed, p) < 34 ** 2);
    if (!group) {
      if (groups.length === maxColors || m.count < 10) continue;
      group = { seed: p, sum: [0, 0, 0, 0], count: 0 };
      groups.push(group);
    }
    for (let c = 0; c < 4; c++) group.sum[c] += m.p[c];
    group.count += m.count;
    covered += m.count;
  }
  if (!groups.length || covered < visible * 0.4) return;
  const centers = groups.map((g) => g.sum.map((v) => v / g.count));
  // Smooth parts of a photograph also have low local variance. A printed
  // palette must account for the actual colors, even away from those parts.
  let solid = 0,
    total = 0;
  for (const { p, count } of colors) {
    total += count;
    if (distance(p, centers[nearest(p, centers)]) < 13 ** 2) solid += count;
  }
  if (solid < 0.72 * total) return;

  // Thin lettering can have no flat 3x3 samples. Recover a strong missing
  // hue from the histogram only if existing ink pairs cannot explain it.
  const inks = transparent ? [clear, ...centers] : centers.slice();
  const residual = colors.map(({ p, count }) => ({
    p,
    count,
    error: Infinity,
  }));
  let start = 0;
  for (;;) {
    let best,
      score = 0,
      missing = 0;
    for (const bin of residual) {
      const { p, count } = bin;
      if (bin.error < 60 ** 2) continue;
      for (let a = start; a < inks.length; a++) {
        bin.error = Math.min(bin.error, distance(p, inks[a]));
        for (let b = 0; b < a && bin.error >= 60 ** 2; b++) {
          const t = fraction(p, inks[a], inks[b]);
          bin.error = Math.min(bin.error, mixError(p, inks[a], inks[b], t));
        }
      }
      if (bin.error < 60 ** 2) continue;
      missing += count;
      const weight = bin.error * Math.sqrt(count);
      if (count >= 10 && weight > score) {
        best = bin;
        score = weight;
      }
    }
    if (!best || centers.length === maxColors) {
      if (missing > total * 0.025 || inks.length < 2) return;
      return centers;
    }
    start = inks.length;
    inks.push(best.p);
    centers.push(best.p);
  }
}

const luma = ([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b;

function histogram(data) {
  const bins = new Map();
  for (let k = 0; k < data.length; k += 4) {
    const r = data[k],
      g = data[k + 1],
      b = data[k + 2],
      a = data[k + 3];
    if (!a) continue;
    const key = ((r >> 4) << 12) | ((g >> 4) << 8) | ((b >> 4) << 4) | (a >> 4);
    let bin = bins.get(key);
    if (!bin) {
      bin = { sum: [0, 0, 0, 0], count: 0, error: Infinity };
      bins.set(key, bin);
    }
    bin.count++;
    bin.sum[0] += r * a;
    bin.sum[1] += g * a;
    bin.sum[2] += b * a;
    bin.sum[3] += a * 255;
  }
  const colors = [...bins.values()].sort((a, b) => b.count - a.count);
  for (const bin of colors) bin.p = bin.sum.map((v) => v / (255 * bin.count));
  return colors;
}

// Thin strokes may have no 2x2 core. Add unrepresented hues, skipping
// samples that can be explained by two existing inks.
function completeInks(centers, colors, transparent, maxColors) {
  const inks = transparent ? [clear, ...centers] : centers.slice();
  let residual = 0;
  for (const { p, count } of colors) {
    if (distance(p, inks[nearest(p, inks)]) < 16 ** 2) continue;
    let mixed = false;
    for (let a = 0; a < inks.length && !mixed; a++)
      for (let b = 0; b < a; b++) {
        if (
          mixError(p, inks[a], inks[b], fraction(p, inks[a], inks[b])) <
          16 ** 2
        ) {
          mixed = true;
          break;
        }
      }
    if (mixed) continue;
    if (centers.length >= maxColors) {
      residual += count;
      if (residual > 32) return false;
      continue;
    }
    centers.push(p);
    inks.push(p);
  }
  return true;
}

function quantize(colors, maxColors) {
  const centers = [];
  let seed = colors[0];
  while (seed && centers.length < maxColors) {
    const center = seed.p;
    centers.push(center);
    seed = undefined;
    let highest = 0;
    for (const bin of colors) {
      bin.error = Math.min(bin.error, distance(bin.p, center));
      const score = bin.error * Math.sqrt(bin.count);
      if (score > highest) {
        highest = score;
        seed = bin;
      }
    }
  }
  // Refine the seeds on the bounded histogram, then classify full-resolution pixels.
  for (let pass = 0; pass < 10; pass++) {
    const sums = centers.map(() => [0, 0, 0, 0, 0]);
    let changed = false;
    for (const bin of colors) {
      const j = nearest(bin.p, centers);
      if (bin.label !== j) changed = true;
      bin.label = j;
      for (let c = 0; c < 4; c++) sums[j][c] += bin.sum[c];
      sums[j][4] += bin.count;
    }
    if (!changed) break;
    sums.forEach((sum, j) => {
      if (sum[4]) centers[j] = sum.slice(0, 4).map((v) => v / (255 * sum[4]));
    });
  }
  return centers;
}

// For a blended pixel near a third ink, prefer the actual pair on either
// side of the edge. Use a snapshot so traversal order cannot move the edge.
function resolveBlends({ data, width, height }, labels, inks, compressed) {
  const src = labels.slice();
  const offsets = [1, width, width + 1, width - 1];
  for (let y = 1; y < height - 1; y++)
    for (let i = y * width + 1; i < (y + 1) * width - 1; i++) {
      const p = read(data, i);
      let best = distance(p, inks[src[i]]);
      if (best <= 4) continue;
      for (const d of offsets) {
        const a = src[i - d],
          b = src[i + d];
        if (a === b || a === src[i] || b === src[i]) continue;
        const t = fraction(p, inks[a], inks[b]);
        const err = mixError(p, inks[a], inks[b], t);
        if (err < best && err < (compressed ? 52 : 12) ** 2) {
          const y0 = luma(inks[a]),
            y1 = luma(inks[b]);
          const coverage =
            compressed && Math.abs(y0 - y1) > 70
              ? (luma(p) - y0) / (y1 - y0)
              : t;
          labels[i] = coverage < 0.5 ? a : b;
          best = err;
        }
      }
    }
}

// Estimate subpixel crossings by integrating the two adjacent coverages.
// Quantize to 1/200 px. Recheck edited neighborhoods when tracing.
function crossings({ data, width }, labels, inks, compressed) {
  const dx = new Int8Array(labels.length),
    dy = new Int8Array(labels.length);
  function offset(i, j) {
    const a = inks[labels[i]],
      b = inks[labels[j]];
    const p = read(data, i),
      q = read(data, j);
    // JPEG stores luminance at higher resolution than chroma.
    if (compressed && Math.abs(luma(a) - luma(b)) > 70) {
      const t = (luma(p) + luma(q) - 2 * luma(a)) / (luma(b) - luma(a));
      return Math.round(200 * Math.max(-0.5, Math.min(0.5, 1 - t)));
    }
    const s = fraction(p, a, b),
      t = fraction(q, a, b);
    if (
      s > 0.55 ||
      t < 0.45 ||
      mixError(p, a, b, s) + mixError(q, a, b, t) > 24 ** 2
    )
      return 0;
    return Math.round(200 * (1 - s - t));
  }
  for (let i = 0; i < labels.length; i++) {
    if (i % width && labels[i] !== labels[i - 1]) dx[i] = offset(i - 1, i);
    if (i >= width && labels[i] !== labels[i - width])
      dy[i] = offset(i - width, i);
  }
  return { dx, dy, source: labels.slice() };
}

// A small palette can still include edge-only colors: for example, a PNG
// with a few fixed opacity levels. Keep tiny intentional marks unless the
// pixels are consistently explained by adjacent solid regions.
function edgeInks(map) {
  const { labels, palette, width, height } = map;
  if (palette.length <= 2 || width < 3 || height < 3) return;
  const inks = palette.map((p) => point(...p));
  const core = new Set([0]);
  for (let i = width + 1; i < labels.length; i++) {
    if (
      i % width &&
      labels[i] === labels[i - width] &&
      labels[i] === labels[i - 1] &&
      labels[i] === labels[i - width - 1]
    )
      core.add(labels[i]);
  }
  if (core.size === 1) {
    // Sub-two-pixel diagonal strokes need not contain any 2x2 block.
    const strongest = inks.reduce((a, p, j) => (p[3] > inks[a][3] ? j : a), 0);
    core.add(strongest);
  }
  if (core.size === palette.length) return;
  const count = new Uint32Array(inks.length),
    blended = new Uint32Array(inks.length);
  const steps = [1, width, width - 1, width + 1];
  for (let i = 0; i < labels.length; i++) {
    const l = labels[i];
    if (core.has(l)) continue;
    count[l]++;
    if (
      i < width ||
      i >= labels.length - width ||
      i % width === 0 ||
      i % width === width - 1
    )
      continue;
    for (const step of steps) {
      const a = labels[i - step],
        b = labels[i + step];
      if (!core.has(a) || !core.has(b) || a === b) continue;
      const t = fraction(inks[l], inks[a], inks[b]);
      if (mixError(inks[l], inks[a], inks[b], t) <= 4 ** 2) {
        blended[l]++;
        break;
      }
    }
  }
  const keep = inks
    .slice(1)
    .filter(
      (p, j) =>
        core.has(j + 1) ||
        count[j + 1] < 3 ||
        blended[j + 1] < count[j + 1] * 0.75,
    );
  if (keep.length < inks.length - 1) return keep;
}

// Consolidate unstable one-pixel decisions in continuous-tone images. A
// pair of neighbors on opposite sides protects narrow strokes. Operate on
// the initial segmentation only, never on the user's repaired region map.
function regularize({ data, width, height }, labels, inks, compressed) {
  const votes = new Uint8Array(inks.length);
  const passes = compressed ? 1 : 2;
  for (let pass = 0; pass < passes; pass++) {
    const src = labels.slice();
    for (let y = 1; y < height - 1; y++)
      for (let i = y * width + 1; i < (y + 1) * width - 1; i++) {
        const l = src[i];
        if (
          !l ||
          (l === src[i - 1] && l === src[i + 1]) ||
          (l === src[i - width] && l === src[i + width])
        )
          continue;
        votes.fill(0);
        let winner = l;
        for (let dy = -width; dy <= width; dy += width)
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const j = src[i + dx + dy];
            votes[j] += dx && dy ? 1 : 2;
            if (votes[j] > votes[winner]) winner = j;
          }
        if (!winner || votes[l] >= (compressed ? 4 : 5) || winner === l)
          continue;
        if (compressed) {
          // Keep a diagonal step on a strong stroke even if the surrounding
          // background wins the local vote.
          const threshold =
            votes[l] >= 3
              ? Math.max(25 ** 2, 0.15 * distance(inks[l], inks[winner]))
              : 25 ** 2;
          if (distance(read(data, i), inks[l]) > threshold) labels[i] = winner;
        } else if (votes[winner] > votes[l]) labels[i] = winner;
      }
  }
}

export function segment(image, maxColors = 16) {
  const { width, height, data } = image;
  const labels = new Uint8Array(width * height);
  const palette = [clear];
  const map = { width, height, labels, palette };
  const exact = new Map();
  const packed = new Uint32Array(data.buffer, data.byteOffset, labels.length);
  let transparent = false;
  for (let i = 0; i < labels.length; i++) {
    if (!data[4 * i + 3]) {
      transparent = true;
      continue;
    }
    if (exact.size > maxColors) continue;
    const key = packed[i];
    if (!exact.has(key))
      exact.set(
        key,
        palette.push(Array.from(data.subarray(i * 4, i * 4 + 4))) - 1,
      );
    labels[i] = exact.get(key);
  }
  let centers;
  if (exact.size <= maxColors) {
    centers = edgeInks(map);
    if (!centers) return map;
  }
  const colors = histogram(data);
  // An anti-aliased line or small type may have no flat interior at all.
  // Test whether all samples are coverage levels of one translucent ink.
  if (!centers && transparent) {
    const solid = colors.reduce(
      (m, bin) => (bin.p[3] > m[3] ? bin.p : m),
      clear,
    );
    if (
      colors.every(
        ({ p }) => mixError(p, clear, solid, p[3] / solid[3]) <= 5 ** 2,
      )
    )
      centers = [solid];
  }
  let compressed = false;
  if (!centers) {
    centers = interiors(image, maxColors);
    const crisp =
      centers && completeInks(centers, colors, transparent, maxColors);
    // Closely clustered core colors are a sign of compression noise.
    // Respect separate inks on clean flat art regardless of the budget.
    const fragmented = centers?.some((p, i) =>
      centers.some((q, j) => i !== j && distance(p, q) < 12 ** 2),
    );
    if (!crisp || fragmented) {
      const modes = compressedInks(image, maxColors, colors, transparent);
      if (modes) {
        centers = modes;
        compressed = true;
      }
    }
    if (!crisp && !compressed) centers = null;
  }
  const artwork = !!centers;
  const filtered = artwork && !compressed ? image : denoise(image, artwork);
  if (!artwork) centers = quantize(histogram(filtered.data), maxColors);
  palette.length = 1;
  for (const p of centers) palette.push(rgba(p));
  const inks = [clear, ...centers];
  const candidates = transparent ? inks : centers;
  for (let i = 0; i < labels.length; i++) {
    labels[i] = data[i * 4 + 3]
      ? nearest(read(filtered.data, i), candidates) + (transparent ? 0 : 1)
      : 0;
  }
  resolveBlends(image, labels, inks, compressed || !artwork);
  if (!artwork || compressed) {
    regularize(filtered, labels, inks, compressed);
    mergeSpecks(map, inks, compressed);
  }
  map.crossings = crossings(
    artwork ? image : filtered,
    labels,
    inks,
    compressed,
  );
  map.continuous = !artwork;
  map.compressed = compressed;
  return map;
}

export function trace(map, detail = "balanced") {
  return traceContours(map, detail);
}
