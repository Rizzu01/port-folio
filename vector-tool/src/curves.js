// All fits use the original pixel coordinate system. Only round when emitting
// the final commands, so that tangents survive at small sizes.
const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
const mul = (a, s) => ({ x: a.x * s, y: a.y * s });
const dot = (a, b) => a.x * b.x + a.y * b.y;
const cross = (a, b) => a.x * b.y - a.y * b.x;
const length = (a) => Math.sqrt(dot(a, a));
const unit = (a) => mul(a, 1 / (length(a) || 1));
const round = (n) => Math.round(n * 1000) / 1000;
const xy = (p) => [round(p.x), round(p.y)];

const line = (p) => ["L", ...xy(p)];
const move = (p) => ["M", ...xy(p)];
const curve = (a, b, c) => ["C", ...xy(a), ...xy(b), ...xy(c)];

// Small normal equations for a conic or a cubic, with partial pivoting.
function solve(rows) {
  const n = rows.length;
  for (let j = 0; j < n; j++) {
    let best = j;
    for (let k = j + 1; k < n; k++)
      if (Math.abs(rows[k][j]) > Math.abs(rows[best][j])) best = k;
    if (Math.abs(rows[best][j]) < 1e-9) return;
    [rows[j], rows[best]] = [rows[best], rows[j]];
    const d = rows[j][j];
    for (let col = j; col <= n; col++) rows[j][col] /= d;
    for (let k = 0; k < n; k++)
      if (k !== j) {
        const f = rows[k][j];
        for (let col = j; col <= n; col++) rows[k][col] -= f * rows[j][col];
      }
  }
  return rows.map((row) => row[n]);
}

function rectangle(edges) {
  const sums = [0, 0, 0, 0],
    counts = [0, 0, 0, 0];
  let turns = 0;
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    if (e.d !== edges[(i + 1) % edges.length].d && ++turns > 4) return;
    sums[e.d] += e.d % 2 ? e.x : e.y;
    counts[e.d]++;
  }
  if (turns !== 4 || counts.includes(0)) return;
  const [t, r, b, l] = sums.map((v, i) => round(v / counts[i]));
  const x = Math.min(l, r),
    X = Math.max(l, r),
    y = Math.min(t, b),
    Y = Math.max(t, b);
  if (X - x < 0.2 || Y - y < 0.2) return;
  const sides = [
    ["L", X, y],
    ["L", X, Y],
    ["L", x, Y],
  ];
  return [["M", x, y], ...(t < b ? sides : sides.reverse()), ["Z"]];
}

// Fit Ax² + 2Bxy + Cy² + Dx + Ey = 1 around the bounding box center.
// Reject non-ellipses using geometric (normal-direction) residuals.
function ellipse(edges) {
  if (edges.length < 16) return;
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity,
    area = 0;
  for (let i = 0; i < edges.length; i++) {
    const p = edges[i];
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    y0 = Math.min(y0, p.y);
    y1 = Math.max(y1, p.y);
    area += cross(p, edges[(i + 1) % edges.length]);
  }
  const origin = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 },
    s = Math.max(x1 - x0, y1 - y0) / 2;
  if (Math.abs(area) < 0.3 * (x1 - x0) * (y1 - y0) || s < 1.5) return;
  const rows = Array.from({ length: 5 }, () => new Float64Array(6));
  for (const p of edges) {
    const x = (p.x - origin.x) / s,
      y = (p.y - origin.y) / s;
    const basis = [x * x, 2 * x * y, y * y, x, y, 1];
    for (let i = 0; i < 5; i++)
      for (let j = 0; j <= 5; j++) rows[i][j] += basis[i] * basis[j];
  }
  const coeff = solve(rows);
  if (!coeff) return;
  const [a, b, c, d, e] = coeff,
    det = a * c - b * b;
  if (det <= 0 || a <= 0) return;
  const u = (b * e - c * d) / (2 * det),
    v = (b * d - a * e) / (2 * det);
  const f = 1 - (d * u + e * v) / 2;
  const h = Math.hypot(a - c, 2 * b);
  let rx = s * Math.sqrt((2 * f) / (a + c + h)),
    ry = s * Math.sqrt((2 * f) / (a + c - h));
  if (!(rx > 1.2 && ry < s * 1.5)) return;
  const center = add(origin, { x: s * u, y: s * v });
  let angle = Math.atan2(2 * b, a - c) / 2;
  if (ry - rx < 0.32) {
    rx = ry = (rx + ry) / 2;
    angle = 0;
  }
  const axis = { x: Math.cos(angle), y: Math.sin(angle) };
  let sum = 0;
  for (const p of edges) {
    const q = sub(p, center);
    const x = dot(q, axis) / rx,
      y = cross(axis, q) / ry;
    const err =
      Math.abs(x * x + y * y - 1) / (2 * Math.hypot(x / rx, y / ry) || 1e-9);
    if (err > 0.69) return;
    sum += err * err;
  }
  if (sum > edges.length * 0.31 ** 2) return;
  const X = mul(axis, rx),
    Y = mul({ x: -axis.y, y: axis.x }, Math.sign(area) * ry);
  const axes = [X, Y, mul(X, -1), mul(Y, -1)];
  const k = (4 * (Math.SQRT2 - 1)) / 3;
  const result = [move(add(center, X))];
  for (let i = 0; i < 4; i++) {
    const p = axes[i],
      q = axes[(i + 1) % 4];
    result.push(
      curve(
        add(center, add(p, mul(q, k))),
        add(center, add(q, mul(p, k))),
        add(center, q),
      ),
    );
  }
  return [...result, ["Z"]];
}

// Test a common-radius rounded box against the whole boundary. A fit must
// explain the straight sides as well as the four circular corners.
function roundedBox(edges) {
  if (edges.length < 24) return;
  let x = Infinity,
    y = Infinity,
    X = -Infinity,
    Y = -Infinity,
    area = 0;
  for (let i = 0; i < edges.length; i++) {
    const p = edges[i];
    x = Math.min(x, p.x);
    y = Math.min(y, p.y);
    X = Math.max(X, p.x);
    Y = Math.max(Y, p.y);
    area += cross(p, edges[(i + 1) % edges.length]);
  }
  const limit = Math.min(X - x, Y - y) * 0.5;
  if (limit < 2) return;
  let r = limit;
  for (const p of edges) {
    const a = Math.min(p.x - x, X - p.x),
      b = Math.min(p.y - y, Y - p.y);
    r = Math.min(r, (a + b) / (2 - Math.SQRT2));
  }
  for (let pass = 0; pass < 4; pass++) {
    let total = 0,
      n = 0;
    for (const p of edges) {
      const a = Math.min(p.x - x, X - p.x),
        b = Math.min(p.y - y, Y - p.y);
      if (a > r * 0.73 || b > r * 0.73) continue;
      total += a + b + Math.sqrt(2 * a * b);
      n++;
    }
    if (!n) return;
    r = Math.min(limit, total / n);
  }
  if (r < 1.4) return;
  let sum = 0;
  for (const p of edges) {
    const a = r - Math.min(p.x - x, X - p.x),
      b = r - Math.min(p.y - y, Y - p.y);
    const err = (a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b)) - r;
    if (Math.abs(err) > 0.57) return;
    sum += err * err;
  }
  if (sum / edges.length > 0.18 ** 2) return;
  const k = ((4 * (Math.SQRT2 - 1)) / 3) * r;
  const origin = { x: (x + X) / 2, y: (y + Y) / 2 };
  const axes = [
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: -1, y: 0 },
    { x: 0, y: -1 },
  ];
  if (area < 0) axes.reverse();
  const extent = (d) => (d.x ? X - x : Y - y) * 0.5;
  const out = [];
  for (let j = 0; j < 4; j++) {
    const normal = axes[j],
      dir = axes[(j + 1) % 4];
    const mid = add(origin, mul(normal, extent(normal)));
    const offset = mul(dir, extent(dir) - r);
    const a = add(mid, offset),
      b = add(a, mul(sub(dir, normal), r));
    if (!j) out.push(move(sub(mid, offset)));
    if (length(offset) > 0.001) out.push(line(a));
    out.push(curve(add(a, mul(dir, k)), add(b, mul(normal, k)), b));
  }
  return [...out, ["Z"]];
}

// A least-squares direction is much less sensitive to staircase pixels
// than the direction of the two samples immediately beside a corner.
function support(points, start, count, wrap = false) {
  let x = 0,
    y = 0,
    u = 0,
    v = 0;
  for (let j = 0; j < count; j++) {
    const p =
      points[wrap ? (start + j + points.length) % points.length : start + j];
    const w = j - (count - 1) * 0.5;
    x += p.x;
    y += p.y;
    u += w * p.x;
    v += w * p.y;
  }
  return { center: { x: x / count, y: y / count }, dir: unit({ x: u, y: v }) };
}
function intersect(a, b) {
  const det = cross(a.dir, b.dir);
  if (Math.abs(det) < 0.04) return;
  return add(a.center, mul(a.dir, cross(sub(b.center, a.center), b.dir) / det));
}

// A narrow letter stem can have two true corners just two samples apart.
// Test the straight portions independently before using a wider window.
function axisTip(points, i, closed) {
  const n = points.length;
  if (points[(i + n - 1) % n].d === points[i].d) return;
  function run(start, step) {
    const d = points[(start + n) % n].d;
    let sum = 0,
      min = Infinity,
      max = -Infinity,
      count = 0,
      skipped = false;
    for (let j = start; count < 7; j += step) {
      if (!closed && (j < 0 || j >= n)) break;
      const p = points[(j + n) % n];
      if (p.d !== d) break;
      const v = d % 2 ? p.x : p.y;
      if (count === 1 && Math.abs(v - sum) > 0.2) {
        // A corner pixel measures two edges. Let the next samples
        // determine the position of this side.
        min = max = sum = v;
        skipped = true;
      }
      if (count && (v < min - 0.2 || v > max + 0.2)) break;
      min = Math.min(min, v);
      max = Math.max(max, v);
      sum += v;
      count++;
    }
    return { v: sum / count, count: skipped && count === 2 ? 1 : count };
  }
  const a = run(i - 1, -1),
    b = run(i, 1);
  if (Math.min(a.count, b.count) < 2 || a.count + b.count < 6) return;
  return points[i].d % 2 ? { x: b.v, y: a.v } : { x: a.v, y: b.v };
}

// Locate persistent turns, then recover the tip by intersecting the two
// supports. A circular arc turns gradually as the window grows.
function corners(points, closed, options) {
  const n = points.length;
  const candidates = [];
  if (n < 7) return candidates;
  for (let i = 0; i < n; i++) {
    const rightAngle =
      closed && !options.texture ? axisTip(points, i, closed) : null;
    if (rightAngle) {
      candidates.push({ i, p: rightAngle, score: 5, axis: true });
      continue;
    }
    const count = Math.min(7, closed ? n >> 1 : Math.min(i, n - i));
    if (count < 3) continue;
    const a = support(points, i - count, count, closed),
      b = support(points, i, count, closed);
    const angle = Math.acos(Math.max(-1, Math.min(1, dot(a.dir, b.dir))));
    if (angle < Math.min(options.corner, 0.5)) continue;
    const k = count < 7 ? 3 : 4;
    const l = support(points, i - k, k, closed),
      r = support(points, i, k, closed);
    const near = Math.acos(Math.max(-1, Math.min(1, dot(l.dir, r.dir))));
    const straight =
      Math.max(
        Math.abs(a.dir.x),
        Math.abs(a.dir.y),
        Math.abs(b.dir.x),
        Math.abs(b.dir.y),
      ) > 0.999;
    const linear = dot(a.dir, l.dir) > 0.999 && dot(b.dir, r.dir) > 0.999;
    // JPEG ringing can make the bend in a small glyph look like a
    // sequence of corners. Require the turn to persist at both scales.
    const fuzzy = options.compressed && n < 180 && angle < 1.3;
    const threshold =
      linear || (straight && !options.texture && !fuzzy)
        ? Math.min(options.corner, 0.5)
        : fuzzy
          ? options.corner + 0.16
          : options.corner;
    if (
      angle < threshold ||
      near < threshold * 0.84 ||
      near < angle * (fuzzy ? 0.82 : 0.73) ||
      (count < 7 && angle < 1.0)
    )
      continue;
    const p = intersect(a, b);
    if (!p) continue;
    const before = points[(i + n - 1) % n],
      after = points[i];
    const gap = length(sub(p, before)) + length(sub(p, after));
    if (gap > 5) continue;
    const score = angle + near * 0.65 - 0.28 * gap;
    candidates.push({ i, p, score });
  }
  const blocked = new Uint8Array(n);
  const found = [];
  for (const tip of candidates.sort((a, b) => b.score - a.score)) {
    if (blocked[tip.i] && !tip.axis) continue;
    found.push(tip);
    const space = 4;
    for (let j = tip.i - space; j <= tip.i + space; j++) {
      if (closed) blocked[(j + n) % n] = 1;
      else if (j >= 0 && j < n) blocked[j] = 1;
    }
  }
  return found.sort((a, b) => a.i - b.i);
}

function smooth(points, radius, closed) {
  const n = points.length;
  return points.map((p, i) => {
    const k = closed ? radius : Math.min(radius, i, n - 1 - i);
    if (!k) return p;
    let x = 0,
      y = 0,
      sum = 0;
    for (let j = -k; j <= k; j++) {
      const q = points[(i + j + n) % n],
        w = k + 1 - Math.abs(j);
      x += q.x * w;
      y += q.y * w;
      sum += w;
    }
    return { x: x / sum, y: y / sum };
  });
}

// Fit handle lengths along required tangents. At an actual corner the
// handle is free in both coordinates. The split tangent is shared by both
// child curves, so subdividing a smooth arc doesn't introduce a kink.
const axes = [
  { x: 1, y: 0 },
  { x: 0, y: 1 },
];
function handles(points, lo, hi, t, left, right) {
  const a = points[lo],
    d = points[hi];
  const first = left ? [left] : axes,
    second = right ? [mul(right, -1)] : axes;
  const basis = first.concat(second),
    n = basis.length;
  const rows = Array.from({ length: n }, () => new Float64Array(n + 1));
  for (let i = lo + 1; i < hi; i++) {
    const v = t[i - lo],
      u = 1 - v,
      b = 3 * u * u * v,
      c = 3 * u * v * v;
    const residual = sub(
      points[i],
      add(mul(a, u * u * u + b), mul(d, v * v * v + c)),
    );
    for (let j = 0; j < n; j++) {
      const weight = j < first.length ? b : c;
      rows[j][n] += weight * dot(residual, basis[j]);
      for (let k = 0; k < n; k++)
        rows[j][k] +=
          weight * (k < first.length ? b : c) * dot(basis[j], basis[k]);
    }
  }
  const x = solve(rows);
  const span = length(sub(d, a));
  function handle(origin, start, dirs, other) {
    const fallback = dirs.length === 1 ? dirs[0] : unit(sub(other, origin));
    if (!x || (dirs.length === 1 && x[start] <= 0))
      return add(origin, mul(fallback, span / 3));
    let offset = { x: 0, y: 0 };
    for (let j = 0; j < dirs.length; j++)
      offset = add(offset, mul(dirs[j], x[start + j]));
    if (length(offset) > span * 1.1)
      return add(origin, mul(fallback, span / 3));
    return add(origin, offset);
  }
  return [handle(a, 0, first, d), handle(d, first.length, second, a)];
}

function fit(points, lo, hi, left, right, options, result, depth = 0) {
  const a = points[lo],
    d = points[hi],
    chord = sub(d, a),
    span = length(chord),
    dir = unit(chord);
  const n = hi - lo;
  if (n <= 1) {
    result.push(line(d));
    return;
  }
  let deviation = 0;
  const t = new Float64Array(n + 1);
  for (let j = 1; j <= n; j++) {
    const p = points[lo + j],
      q = sub(p, a);
    deviation = Math.max(
      deviation,
      Math.abs(cross(dir, q)),
      -dot(dir, q),
      dot(dir, q) - span,
    );
    t[j] = t[j - 1] + length(sub(p, points[lo + j - 1]));
  }
  const aligned = (tangent) => !tangent || dot(dir, tangent) > 0.997;
  if (
    span > 0.01 &&
    deviation <= options.error &&
    (n <= 3 || (aligned(left) && aligned(right)))
  ) {
    result.push(line(d));
    return;
  }
  let split = lo + Math.floor(n / 2);
  if (span > t[n] * 0.52 && n >= 3) {
    for (let j = 1; j <= n; j++) t[j] /= t[n];
    let last = Infinity,
      best;
    for (let pass = 0; pass < 14; pass++) {
      const [b, c] = handles(points, lo, hi, t, left, right);
      let worst = 0,
        at = split;
      // Re-project the samples onto the candidate instead of requiring a
      // uniform speed along the cubic. Keep their order on the curve.
      for (let j = 1; j < n; j++) {
        const v = t[j],
          u = 1 - v;
        const ab = add(mul(a, u), mul(b, v)),
          bc = add(mul(b, u), mul(c, v)),
          cd = add(mul(c, u), mul(d, v));
        const p = add(mul(ab, u), mul(bc, v)),
          q = add(mul(bc, u), mul(cd, v));
        const delta = sub(add(mul(p, u), mul(q, v)), points[lo + j]);
        const vel = mul(sub(q, p), 3),
          speed = dot(vel, vel);
        const err = dot(delta, delta);
        if (err > worst) {
          worst = err;
          at = lo + j;
        }
        if (speed > 1e-8)
          t[j] = Math.max(
            t[j - 1],
            Math.min(t[j + 1], v - dot(delta, vel) / speed),
          );
      }
      if (worst >= last * 0.999) break;
      split = at;
      last = worst;
      if (worst <= options.error ** 2) {
        best = curve(b, c, d);
        if (pass >= 5 || worst < 0.06 ** 2) break;
      }
    }
    if (best) {
      result.push(best);
      return;
    }
  }
  if (n < 4) {
    result.push(line(d));
    return;
  }
  const guard =
    depth > 16 ? Math.floor(n / 2) : Math.max(2, Math.floor(n * 0.15));
  split = Math.max(lo + guard, Math.min(hi - guard, split));
  const r = Math.min(4, split - lo, hi - split);
  const tangent = support(points, split - r, r * 2 + 1).dir;
  fit(points, lo, split, left, tangent, options, result, depth + 1);
  fit(points, split, hi, tangent, right, options, result, depth + 1);
}

function chain(raw, start, end, options) {
  const closed = !start;
  if (closed && !options.texture && raw.length < 130)
    options = { ...options, radius: 1, error: options.error * 0.77 };
  if (!closed && raw.length > 6) {
    // Omit ambiguous mixture samples right at the junction.
    let a = 1,
      b = raw.length - 1;
    while (a + 3 < b && length(sub(raw[a], start)) < 1.9) a++;
    while (a + 3 < b && length(sub(raw[b - 1], end)) < 1.9) b--;
    raw = raw.slice(a, b);
  }
  const tips = corners(raw, closed, options);
  if (!closed) {
    tips.unshift({ i: 0, p: start });
    tips.push({ i: raw.length, p: end });
  }
  if (!tips.length) {
    const pts = smooth(raw, options.radius, true);
    const tangent = support(pts, -3, 7, true).dir;
    const result = [move(pts[0])];
    pts.push(pts[0]);
    fit(pts, 0, pts.length - 1, tangent, tangent, options, result);
    return result;
  }
  if (closed) tips.push({ ...tips[0], i: tips[0].i + raw.length });
  const result = [move(tips[0].p)];
  for (let j = 1; j < tips.length; j++) {
    const a = tips[j - 1],
      b = tips[j];
    const pts = [a.p];
    if (
      a.axis &&
      b.axis &&
      (Math.abs(a.p.x - b.p.x) < 0.28 || Math.abs(a.p.y - b.p.y) < 0.28) &&
      b.i - a.i <= length(sub(a.p, b.p)) + 2
    ) {
      result.push(line(b.p));
      continue;
    }
    for (let k = a.i; k < b.i; k++) pts.push(raw[k % raw.length]);
    pts.push(b.p);
    const left = a.p.tangents?.get(raw[0].pair);
    const right = b.p.tangents?.get(raw[raw.length - 1].pair);
    fit(
      smooth(pts, options.radius, false),
      0,
      pts.length - 1,
      left,
      right,
      options,
      result,
    );
  }
  return result;
}

export function fitBoundary(edges, options, junction) {
  const rect = rectangle(edges);
  if (rect) return rect;
  const cuts = [];
  for (let i = 0; i < edges.length; i++) {
    const prev = edges[(i + edges.length - 1) % edges.length];
    if (edges[i].pair !== prev.pair || prev.pinch) cuts.push(i);
  }
  if (!cuts.length) {
    const oval = ellipse(edges) || roundedBox(edges);
    if (oval) return oval;
    return [...chain(edges, null, null, options), ["Z"]];
  }
  // Lock junctions. The same samples between two junctions are reused on
  // every layer, including where an upper fill meets the silhouette.
  const result = [];
  const joins = cuts.map((i) => junction(edges[i]));
  joins.push(joins[0]);
  cuts.push(cuts[0] + edges.length);
  for (let j = 1; j < cuts.length; j++) {
    const a = cuts[j - 1],
      b = cuts[j];
    const raw = [];
    for (let k = a; k < b; k++) raw.push(edges[k % edges.length]);
    const start = joins[j - 1],
      end = joins[j];
    const section = chain(raw, start, end, options);
    for (let k = j === 1 ? 0 : 1; k < section.length; k++)
      result.push(section[k]);
  }
  result.push(["Z"]);
  return result;
}

// Least-squares intersection of the incident boundaries. Use the same
// vertex on all layers, even if one of them doesn't touch the third ink.
export function fitJunction(point, arms) {
  const rows = [
    [0.08, 0, 0],
    [0, 0.08, 0],
  ];
  let n = 0;
  for (const arm of arms) {
    if (arm.length < 4) continue;
    const { center, dir } = support(arm, 1, arm.length - 1);
    const normal = [-dir.y, dir.x],
      gap = cross(dir, sub(center, point));
    for (let j = 0; j < 2; j++) {
      rows[j][0] += normal[j] * normal[0];
      rows[j][1] += normal[j] * normal[1];
      rows[j][2] += normal[j] * gap;
    }
    n++;
  }
  if (n < 2) return point;
  const [x, y] = solve(rows);
  const v = { x, y };
  const joined = add(point, mul(v, Math.min(1, 2.5 / (length(v) || 1))));
  if (arms.some((a) => a.length < 6)) return joined;
  const dirs = arms.map((arm) => support(arm, 1, arm.length - 1).dir);
  let match = -0.9,
    axis;
  for (let i = 0; i < 3; i++) {
    const a = dirs[i],
      b = dirs[(i + 1) % 3];
    if (dot(a, b) < match) {
      match = dot(a, b);
      axis = unit(sub(a, b));
    }
  }
  if (axis) {
    joined.tangents = new Map();
    for (let i = 0; i < 3; i++) {
      const align = dot(dirs[i], axis);
      if (Math.abs(align) < 0.88) continue;
      const tangent = mul(axis, Math.sign(align));
      const pair = arms[i][0].pair;
      joined.tangents.set(pair, tangent);
      joined.tangents.set((pair % 256) * 256 + (pair >> 8), mul(tangent, -1));
    }
  }
  return joined;
}
