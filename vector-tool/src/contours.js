import { fitBoundary, fitJunction } from "./curves.js";

// A padded frame makes the outside distinct from the transparent ink.
function grid(map, rank) {
  const { width, height, labels, crossings } = map;
  const stride = width + 2;
  const ink = new Uint8Array(stride * (height + 2)).fill(255);
  for (let y = 0; y < height; y++)
    ink.set(labels.subarray(y * width, (y + 1) * width), (y + 1) * stride + 1);
  const across = [-stride, 1, stride, -1];
  const forward = [1, stride, -1, -stride];
  const seen = new Uint8Array(ink.length);
  const active = new Uint8Array(ink.length);

  // A repaired pixel also changes the coverage estimate for its neighbors.
  // Derive the mask each trace so undo recovers the original crossings.
  const otherStep = [-width, 1, width, -1];
  let changed;
  if (crossings) {
    for (let k = 0; k < labels.length; k++) {
      if (labels[k] === crossings.source[k]) continue;
      changed ??= new Uint8Array(labels.length);
      changed[k] = 1;
      if (k % width) changed[k - 1] = 1;
      if (k % width < width - 1) changed[k + 1] = 1;
      if (k >= width) changed[k - width] = 1;
      if (k + width < labels.length) changed[k + width] = 1;
    }
  }
  function sample(i, d) {
    const x = (i % stride) - 1,
      y = Math.floor(i / stride) - 1;
    const j = i + across[d];
    let shift = 0;
    if (crossings && ink[i] !== 255 && ink[j] !== 255) {
      const k = y * width + x,
        other = k + otherStep[d];
      if (!changed || (!changed[k] && !changed[other])) {
        shift = (d % 2 ? crossings.dx : crossings.dy)[Math.max(k, other)] / 200;
      }
    }
    const vx = x + Number(d === 1 || d === 2),
      vy = y + Number(d >= 2);
    return {
      x: d % 2 ? vx + shift : x + 0.5,
      y: d % 2 ? y + 0.5 : vy + shift,
      vx,
      vy,
      d,
      pair: ink[i] * 256 + ink[j],
    };
  }

  const origin = [0, -1, -1 - stride, -stride];
  function junction({ vx, vy }) {
    const key = (vy + 1) * stride + vx + 1;
    const arms = [];
    for (let d = 0; d < 4; d++) {
      let p = key,
        dir = d;
      const a = ink[p + origin[d]],
        b = ink[p + origin[d] + across[d]];
      if (a === b) continue;
      const arm = [];
      for (let k = 0; k < 8; k++) {
        arm.push(sample(p + origin[dir], dir));
        p += forward[dir];
        let next = -1;
        for (let j = 0; j < 4; j++) {
          const i = p + origin[j];
          if (ink[i] === a && ink[i + across[j]] === b) {
            if (next !== -1) {
              next = -1;
              break;
            }
            next = j;
          }
        }
        if (next < 0) break;
        dir = next;
      }
      arms.push(arm);
    }
    const point = { x: vx, y: vy };
    if (arms.length !== 3) return point;
    const refined = fitJunction(point, arms);
    if (!vx || vx === width) refined.x = vx;
    if (!vy || vy === height) refined.y = vy;
    return refined;
  }

  // Resolve diagonal contacts only along continuing one-pixel strokes.
  // The more prominent background keeps four-way connectivity.
  const diagonal = [-stride - 1, 1 - stride, stride + 1, stride - 1];
  function connects(p, step) {
    const q = p + step,
      l = ink[p];
    if (ink[q] !== l) return false;
    const dx = step === 1 - stride || step === stride + 1 ? 1 : -1;
    const back = ink[p + dx];
    if (back !== ink[q - dx] || rank[l] <= rank[back]) return false;
    const before = Number(ink[p - dx] === l) + Number(ink[p - step + dx] === l);
    const after = Number(ink[q + dx] === l) + Number(ink[q + step - dx] === l);
    // A curved hairline (such as a serif counter) can step diagonally
    // between two horizontal runs without three collinear pixels.
    if (crossings && !map.continuous && (before || after))
      return before < 2 || after < 2;
    return (ink[p - step] === l || ink[q + step] === l) && (!before || !after);
  }

  // Follow unit edges clockwise around a region, keeping its ink to the
  // right. At diagonal contacts turn right to keep the two islands apart.
  function walk(start) {
    const edges = [];
    let i = start,
      d = 0;
    do {
      seen[i] |= 1 << d;
      const f = i + forward[d],
        g = f + across[d];
      const edge = sample(i, d);
      const bridge = !active[f] && active[g] && connects(i, g - i);
      edge.pinch = !active[f] && active[g] && !bridge;
      edges.push(edge);
      if (!active[f] && !bridge) d = (d + 1) % 4;
      else if (!active[g]) i = f;
      else {
        i = g;
        d = (d + 3) % 4;
      }
    } while (i !== start || d !== 0);
    return edges;
  }
  return {
    ink,
    stride,
    seen,
    active,
    across,
    walk,
    junction,
    diagonal,
    connects,
  };
}

const presets = {
  smooth: { error: 0.74, radius: 3, corner: 0.94 },
  balanced: { error: 0.42, radius: 2, corner: 0.74 },
  precise: { error: 0.26, radius: 1, corner: 0.63 },
};

export function traceContours(map, detail) {
  const { width, height, palette, labels } = map;
  const preset = presets[detail] || presets.balanced;
  const options = map.continuous
    ? {
        ...preset,
        texture: true,
        error: preset.error * 1.45,
        radius: preset.radius + 1,
        corner: preset.corner + 0.22,
      }
    : map.compressed
      ? { ...preset, compressed: true }
      : preset;

  const counts = new Uint32Array(palette.length);
  for (const l of labels) counts[l]++;
  const order = palette
    .map((_, i) => i)
    .filter((i) => i && counts[i])
    .sort((a, b) => counts[b] - counts[a]);
  const rank = new Uint8Array(256);
  order.forEach((label, index) => (rank[label] = index + 1));
  const {
    ink,
    stride,
    seen,
    active,
    across,
    walk,
    junction,
    diagonal,
    connects,
  } = grid(map, rank);
  const shapes = [];
  const queue = new Int32Array(labels.length);

  // Underpaint opaque illustrations, from large fills to small accents.
  // Grow only components containing this ink. Transparent holes stay empty
  // and translucent artwork is kept on disjoint layers to avoid darkening.
  const stack = order.every((i) => palette[i][3] === 255);
  for (const label of order) {
    seen.fill(0);
    active.fill(0);
    for (let seed = stride + 1; seed < ink.length - stride; seed++) {
      if (ink[seed] !== label || active[seed]) continue;
      let end = 1,
        top = seed;
      queue[0] = seed;
      active[seed] = 1;
      for (let k = 0; k < end; k++) {
        const p = queue[k];
        if (p < top) top = p;
        for (const step of diagonal) {
          const q = p + step;
          if (!active[q] && connects(p, step)) {
            active[q] = 1;
            queue[end++] = q;
          }
        }
        for (const step of across) {
          const q = p + step;
          if (
            !active[q] &&
            (ink[q] === label || (stack && rank[ink[q]] > rank[label]))
          ) {
            active[q] = 1;
            queue[end++] = q;
          }
        }
      }
      const commands = fitBoundary(walk(top), options, junction);
      // Every interior loop also has at least one eastbound edge.
      for (let k = 0; k < end; k++) {
        const p = queue[k];
        if (!active[p - stride] && !(seen[p] & 1)) {
          const hole = fitBoundary(walk(p), options, junction);
          for (const command of hole) commands.push(command);
        }
      }
      shapes.push({ label, commands });
    }
  }
  return { width, height, palette, shapes };
}
