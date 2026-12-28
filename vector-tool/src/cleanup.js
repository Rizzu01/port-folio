// A separable bilateral filter averages similar neighbors, stopping at
// boundaries. Use a wider support for smooth gradients and textured images.
// The original alpha and full-resolution source for subpixel fits survive.
export function denoise({ width, height, data }, artwork) {
  const radius = artwork ? 2 : 8;
  const weights = Float32Array.from({ length: 4096 }, (_, i) =>
    Math.exp(-i / 900),
  );
  function pass(input, step, size) {
    const out = input.slice();
    for (let k = 0; k < input.length; k += 4) {
      if (!input[k + 3]) continue;
      const pos = Math.floor(k / step) % size;
      let r = 0,
        g = 0,
        b = 0,
        sum = 0;
      for (
        let i = Math.max(-radius, -pos);
        i <= Math.min(radius, size - 1 - pos);
        i++
      ) {
        const j = k + i * step;
        const d =
          (input[k] - input[j]) ** 2 +
          (input[k + 1] - input[j + 1]) ** 2 +
          (input[k + 2] - input[j + 2]) ** 2 +
          (input[k + 3] - input[j + 3]) ** 2;
        if (d >= weights.length || !input[j + 3]) continue;
        const w = weights[d] * (radius + 1 - Math.abs(i));
        sum += w;
        r += input[j] * w;
        g += input[j + 1] * w;
        b += input[j + 2] * w;
      }
      out[k] = r / sum;
      out[k + 1] = g / sum;
      out[k + 2] = b / sum;
    }
    return out;
  }
  return { width, height, data: pass(pass(data, 4, width), 4 * width, height) };
}

// Merge small islands into the adjacent ink with the best combination
// of color agreement and shared border. Work only on the initial map.
// Never fill a transparent hole, erase a silhouette or join across a gap.
export function mergeSpecks({ width, labels }, inks, artwork) {
  const distances = inks.map((p) =>
    inks.map((q) =>
      Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2], p[3] - q[3]),
    ),
  );
  // Store all components as consecutive runs in one queue. Compare
  // areas before recoloring so two adjacent flecks cannot swap colors.
  const areas = new Uint16Array(labels.length);
  const queue = new Uint32Array(labels.length);

  const contact = new Uint32Array(inks.length);
  const limit = Math.min(
    48,
    Math.max(10, Math.round(Math.sqrt(labels.length) / 40)),
  );
  const bySize = Array.from({ length: limit * 6 + 1 }, () => []);
  let end = 0;
  function neighbors(k, visit) {
    const x = k % width;
    if (x) visit(k - 1);
    if (x + 1 < width) visit(k + 1);
    if (k >= width) visit(k - width);
    if (k + width < labels.length) visit(k + width);
  }
  for (let seed = 0; seed < labels.length; seed++) {
    const ink = labels[seed];
    if (!ink || areas[seed]) continue;
    const start = end;
    areas[seed] = 1;
    queue[end++] = seed;
    function visit(i) {
      if (labels[i] === ink && !areas[i]) {
        queue[end++] = i;
        areas[i] = 1;
      }
    }
    for (let i = start; i < end; i++) neighbors(queue[i], visit);
    const area = end - start;
    for (let k = start; k < end; k++) areas[queue[k]] = Math.min(area, 65535);
    if (area < bySize.length) bySize[area].push(start);
  }
  // Always merge toward larger neighbors. Process those first so every
  // smaller island inherits a surviving color even along a noisy boundary.
  for (let area = bySize.length - 1; area >= 1; area--)
    for (const start of bySize[area]) {
      const seed = queue[start],
        ink = labels[seed];
      let min = width,
        max = 0,
        bottom = 0;
      contact.fill(0);
      function count(i) {
        if (areas[i] > area) contact[labels[i]]++;
      }
      for (let i = start; i < start + area; i++) {
        const k = queue[i],
          x = k % width;
        min = Math.min(min, x);
        max = Math.max(max, x);
        bottom = Math.max(bottom, k);
        neighbors(k, count);
      }
      let best = 0,
        score = 0;
      for (let j = 1; j < contact.length; j++) {
        const weight = contact[j] / (20 + distances[ink][j]);
        if (weight > score) {
          score = weight;
          best = j;
        }
      }
      if (!best) continue;
      const contrast = distances[ink][best];
      // A straight one-pixel rule can be lighter than its surroundings.
      const rows = Math.floor(bottom / width) - Math.floor(seed / width) + 1;
      if (area >= 8 && (rows === 1 || min === max)) continue;
      // Low-contrast JPEG flecks often cover several pixels. Retain small
      // high-contrast accents, including dots and counters in small type.
      if (contrast >= 56) {
        if (area > (artwork ? 2 : limit)) continue;
        if (max - min >= 6 || rows > 6) continue;
        // A fine diagonal stroke can consist entirely of corner contacts.
        const continuing = (d) =>
          labels[seed + d] === ink && labels[seed + 2 * d] === ink;
        if (
          (min >= 2 && (continuing(-width - 1) || continuing(width - 1))) ||
          (max + 2 < width && (continuing(1 - width) || continuing(width + 1)))
        )
          continue;
      }
      for (let i = start; i < start + area; i++) labels[queue[i]] = best;
    }
}
