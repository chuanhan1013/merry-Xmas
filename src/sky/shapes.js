// Turns canvas-drawn silhouettes into evenly spaced drone positions.
// Method: mask -> signed distance field -> concentric iso-contours (marching squares) resampled at constant
// spacing. Rows of drones follow the letter outlines exactly, so edges stay crisp with few points.

const G = 256 // field resolution on the long side

/** draw(ctx2d) paints in world units (y up handled here) inside a w x h box centred on 0,0 -> field */
export function field(w, h, draw) {
  const pad = 6, s = G / Math.max(w, h), W = Math.ceil(w * s) + pad * 2, H = Math.ceil(h * s) + pad * 2
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d', { willReadFrequently: true })
  g.setTransform(s, 0, 0, s, W / 2, H / 2); g.fillStyle = g.strokeStyle = '#fff'; g.lineCap = g.lineJoin = 'round'
  draw(g)
  const px = g.getImageData(0, 0, W, H).data, n = W * H, a = new Float32Array(n), b = new Float32Array(n)
  for (let i = 0; i < n; i++) { const v = px[i * 4 + 3] / 255; const o = v > .5; a[i] = o ? 0 : 1e9; b[i] = o ? 1e9 : 0 }
  edt(a, W, H); edt(b, W, H)
  const d = new Float32Array(n)
  for (let i = 0; i < n; i++) d[i] = (Math.sqrt(b[i]) - Math.sqrt(a[i]) + (a[i] > 0 ? .5 : -.5)) / s
  // light blur removes staircase
  const o = d.slice(); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; d[i] = (o[i] * 4 + (o[i - 1] + o[i + 1] + o[i - W] + o[i + W]) * 2 + o[i - W - 1] + o[i - W + 1] + o[i + W - 1] + o[i + W + 1]) / 16 }
  const at = (x, y) => { const u = Math.round(x * s + W / 2 - .5), v = Math.round(-y * s + H / 2 - .5); return u < 0 || v < 0 || u >= W || v >= H ? -99 : d[v * W + u] }
  return { W, H, s, d, at, toX: u => (u + .5 - W / 2) / s, toY: v => -(v + .5 - H / 2) / s, w, h }
}
function edt(f, W, H) { // Felzenszwalb squared distance transform
  const m = Math.max(W, H), v = new Int32Array(m), z = new Float32Array(m + 1), q = new Float32Array(m)
  const run = (o, st, n) => {
    for (let i = 0; i < n; i++) q[i] = f[o + i * st]
    let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20
    for (let i = 1; i < n; i++) {
      let s; do { const r = v[k]; s = (q[i] + i * i - q[r] - r * r) / (2 * i - 2 * r) } while (s <= z[k] && --k > -1)
      k++; v[k] = i; z[k] = s; z[k + 1] = 1e20
    }
    k = 0; for (let i = 0; i < n; i++) { while (z[k + 1] < i) k++; const r = v[k]; f[o + i * st] = (i - r) * (i - r) + q[r] }
  }
  for (let x = 0; x < W; x++) run(x, W, H)
  for (let y = 0; y < H; y++) run(y * W, 1, W)
}

/** closed loops [[x,y,...]] of the iso line d == iso, in world units */
export function contours(F, iso) {
  const { W, H, d } = F, next = new Int32Array(W * H * 2).fill(-1), starts = []
  // edge ids: 2*i = horizontal edge i->i+1, 2*i+1 = vertical edge i->i+W
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
    const i = y * W + x, a = d[i] > iso, b = d[i + 1] > iso, c = d[i + W + 1] > iso, e = d[i + W] > iso
    const k = a | b << 1 | c << 2 | e << 3; if (!k || k === 15) continue
    const T = 2 * i, R = 2 * (i + 1) + 1, B = 2 * (i + W), L = 2 * i + 1
    const seg = (p, q) => { next[p] = q; starts.push(p) }
    switch (k) { // inside on the same hand everywhere, so chains are consistent
      case 1: seg(T, L); break; case 2: seg(R, T); break; case 4: seg(B, R); break; case 8: seg(L, B); break
      case 3: seg(R, L); break; case 6: seg(B, T); break; case 12: seg(L, R); break; case 9: seg(T, B); break
      case 14: seg(L, T); break; case 13: seg(T, R); break; case 11: seg(R, B); break; case 7: seg(B, L); break
      case 5: seg(T, L); seg(B, R); break; case 10: seg(R, T); seg(L, B); break
    }
  }
  const pt = e => { const i = e >> 1, x = i % W, y = (i / W) | 0, j = e & 1 ? i + W : i + 1, k = (iso - d[i]) / (d[j] - d[i] || 1e-9); return e & 1 ? [F.toX(x), F.toY(y + k)] : [F.toX(x + k), F.toY(y)] }
  const out = []
  for (const s of starts) { if (next[s] < 0) continue; const P = []; let e = s; while (e >= 0 && next[e] >= 0) { const n = next[e]; next[e] = -1; const p = pt(e); P.push(p[0], p[1]); e = n } if (P.length > 6) out.push(P) }
  return out
}
function resample(P, sp, cb, closed = true) {
  const n = P.length / 2; let L = 0; const seg = []
  for (let i = 0; i < (closed ? n : n - 1); i++) { const j = (i + 1) % n, l = Math.hypot(P[j * 2] - P[i * 2], P[j * 2 + 1] - P[i * 2 + 1]); seg.push(l); L += l }
  if (L < sp * 1.2 && closed) { if (L > sp * .5) { let x = 0, y = 0; for (let i = 0; i < n; i++) { x += P[i * 2]; y += P[i * 2 + 1] } cb(x / n, y / n) } return }
  const m = Math.max(1, Math.round(L / sp)), st = L / m; let i = 0, acc = 0
  for (let k = 0; k < (closed ? m : m + 1); k++) { const t = Math.min(k * st, L - 1e-6); while (i < seg.length - 1 && acc + seg[i] < t) acc += seg[i++]; const f = Math.min(1, (t - acc) / (seg[i] || 1)), j = (i + 1) % n; cb(P[i * 2] + (P[j * 2] - P[i * 2]) * f, P[i * 2 + 1] + (P[j * 2 + 1] - P[i * 2 + 1]) * f) }
}
export const polyline = (P, sp, cb) => resample(P, sp, cb, false)

/** rows of points parallel to the outline. rows = max number of rows (Infinity = full fill). returns [{x,y,k,d}] */
export function rowsAt(F, sp, rows = Infinity, first = .45, gap = 1) {
  const out = []; let max = 0; for (const v of F.d) if (v > max) max = v
  for (let k = 0; k < rows; k++) { const iso = sp * (first + k * gap); if (iso > max) break; for (const c of contours(F, iso)) resample(c, sp, (x, y) => out.push({ x, y, k, d: iso })) }
  return out
}
/** choose spacing so that fn(sp).length ~= n, then trim/pad to exactly n */
export function fitCount(n, fn, lo = .12, hi = 3) {
  const tight = fn(lo); if (tight.length <= n) return { r: tight, sp: lo } // room for everybody at the closest spacing
  let best = null; hi = Math.min(hi, lo * Math.max(1.3, tight.length / n * 1.25))
  for (let i = 0; i < 7; i++) { const m = Math.sqrt(lo * hi), r = fn(m); if (r.length > n) lo = m; else { hi = m; if (!best || r.length > best.r.length) best = { r, sp: m } } if (r.length <= n && r.length > n * .985) break }
  best ||= { r: fn(hi).slice(0, n), sp: hi }
  return best
}
export function hexFill(F, sp, min, rng, jit = 0) {
  const out = [], hw = F.w / 2, hh = F.h / 2, dy = sp * .866; let row = 0
  for (let y = -hh; y < hh; y += dy, row++) for (let x = -hw + (row & 1 ? sp / 2 : 0); x < hw; x += sp) { const X = x + (rng() - .5) * jit * sp, Y = y + (rng() - .5) * jit * sp, d = F.at(X, Y); if (d > min) out.push({ x: X, y: Y, k: 9, d }) }
  return out
}
// 5x7 dot matrix, only the glyphs we need: one drone = one dot
const DOTS = { M: '10001 11011 10101 10101 10001 10001 10001', E: '11111 10000 10000 11110 10000 10000 11111', R: '11110 10001 10001 11110 10100 10010 10001', Y: '10001 10001 01010 00100 00100 00100 00100', C: '01110 10001 10000 10000 10000 10001 01110', H: '10001 10001 10001 11111 10001 10001 10001', I: '111 010 010 010 010 010 111', S: '01111 10000 10000 01110 00001 00001 11110', T: '11111 00100 00100 00100 00100 00100 00100', A: '01110 10001 10001 11111 10001 10001 10001', ' ': '00 00 00 00 00 00 00' }
export function dotText(str, width, maxDot = 9) {
  const gl = [...str].map(c => DOTS[c].split(' ')); const cols = gl.reduce((a, g) => a + g[0].length + 1, -1), p = Math.min(maxDot, width / (cols - 1)), out = []; let cx = 0
  for (const g of gl) { g.forEach((r, y) => [...r].forEach((b, x) => { if (b === '1') out.push({ x: (cx + x - (cols - 1) / 2) * p, y: (3 - y) * p }) })); cx += g[0].length + 1 }
  return { pts: out, h: 6 * p, p }
}
/** Hilbert index of a point in the unit square, used to pair up formations without crossing chaos */
export function hilbert(x, y, n = 64) {
  x = Math.min(n - 1, Math.max(0, x * n | 0)); y = Math.min(n - 1, Math.max(0, y * n | 0)); let d = 0
  for (let s = n / 2; s > 0; s >>= 1) { const rx = (x & s) > 0 ? 1 : 0, ry = (y & s) > 0 ? 1 : 0; d += s * s * ((3 * rx) ^ ry); if (!ry) { if (rx) { x = n - 1 - x; y = n - 1 - y } const t = x; x = y; y = t } }
  return d
}
// Cat face as embroidered on the beanie (measured from the photo, mirrored where the mirror frame hides it).
// unit: half width = 1, y up. ears line, eyes, whiskers
export const CAT = {
  ears: [-.81, -.36, -.57, .22, -.17, -.05, .17, -.06, .57, .23, .81, -.38],
  eyes: [[-.22, -.44], [.22, -.44]], eyeR: [.062, .2],
  whisk: [[.64, -.52, .94, -.68], [.67, -.80, .97, -.92], [.68, -1.04, 1.0, -1.14]],
}
