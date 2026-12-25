// Lazy photo store: a 4x4 thumb atlas for every print, full layer sets (bg, fg, depth-derived aux) only near the front.
import * as THREE from 'three'
const CW = 320, CH = 428
const img = async url => { const i = new Image(); i.decoding = 'async'; i.src = url; await i.decode(); return i }

export class Photos {
  constructor(ctx, boards) {
    this.ctx = ctx; this.b = boards; this.sets = new Map(); this.queue = []
    this.url = (id, k) => `${ctx.base}photos/${id}${k}.webp`
    this.meta = boards.map(b => { const m = ctx.photos?.[b.id] || {}, w = m.w || 3, h = m.h || 4
      return { asp: w / h, face: new THREE.Vector3(m.face?.[0] ?? .5, 1 - (m.face?.[1] ?? .3), m.face?.[2] ?? .08), box: m.box || [.2, .3, .8, 1], tint: new THREE.Color(m.tint || '#cdb8f2') } })
    const c = this.cv = document.createElement('canvas'); c.width = CW * 4; c.height = CH * 4
    this.g = c.getContext('2d', { alpha: false }); this.g.fillStyle = '#0b0818'; this.g.fillRect(0, 0, c.width, c.height)
    this.atlas = new THREE.CanvasTexture(c); this.atlas.colorSpace = THREE.SRGBColorSpace; this.atlas.anisotropy = 4
    const one = (r, g, b, a) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.needsUpdate = true; return t }
    this.blank = { bg: one(0, 0, 0, 255), fg: one(0, 0, 0, 0), aux: one(90, 90, 0, 0) }
  }
  async thumbs(first = 0) {
    if (this._th) return this._th
    const n = this.b.length, order = [...Array(n).keys()].sort((a, b) => ring(a - first, n) - ring(b - first, n))
    let left = n, due = 0
    return this._th = Promise.all(order.map(async (i, rank) => {
      try { const im = await img(this.url(this.b[i].id, '-t')); this.g.drawImage(im, (i % 4) * CW, (i >> 2) * CH, CW, CH); due++ } catch {}
      left--; if (due && (rank < 3 || due > 4 || !left)) { this.atlas.needsUpdate = true; due = 0 }
    }))
  }
  get(i) { return this.sets.get(i)?.ready || null }
  want(i) {
    if (this.sets.has(i)) return this.sets.get(i).p
    const s = { ready: null, dead: false }; this.sets.set(i, s)
    return s.p = this.load(i, s).catch(e => { console.warn('gallery photo', this.b[i].id, e?.message || e); return null })
  }
  async load(i, s) {
    const id = this.b[i].id
    let [bg, fg, d] = await Promise.all(['-bg', '-fg', '-d'].map(k => img(this.url(id, k)).catch(() => null)))
    if (!bg || !fg) { bg = await img(this.url(id, '')); fg = null } // layers missing: show the plain photo
    if (s.dead) return null
    const tex = im => { const t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t }
    const r = { bg: tex(bg), fg: fg ? tex(fg) : this.blank.fg, aux: d ? auxTex(d, fg, this.meta[i]) : this.blank.aux, own: [] }
    r.own = [r.bg, fg && r.fg, d && r.aux].filter(Boolean)
    for (const t of r.own) { await new Promise(f => requestAnimationFrame(f)); if (s.dead) break; this.ctx.renderer.initTexture(t) } // one upload per frame
    if (s.dead) { r.own.forEach(t => t.dispose()); return null }
    r.born = performance.now(); return s.ready = r
  }
  keep(list) { for (const [i, s] of this.sets) if (!list.includes(i)) { s.dead = true; s.ready?.own.forEach(t => t.dispose()); this.sets.delete(i) } }
  release() { this.keep([]) }
}
const ring = (d, n) => { d = ((d % n) + n) % n; return Math.min(d, n - d) }

/** RGBA16F, small and smooth: R background depth with the person in-painted away, G full depth, BA = normal.xy.
 *  Low resolution on purpose: the relight has to be soft and flattering. */
function auxTex(d, fg, meta) {
  const L = meta.asp > 1, W = L ? 224 : 168, H = L ? 168 : 224, n = W * H
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true })
  const read = im => { g.clearRect(0, 0, W, H); g.drawImage(im, 0, 0, W, H); return g.getImageData(0, 0, W, H).data }
  const pd = read(d), full = new Float32Array(n); for (let i = 0; i < n; i++) full[i] = pd[i * 4] / 255
  const bg = new Float32Array(full)
  if (fg) { const pa = read(fg), hole = new Uint8Array(n), al = new Float32Array(n); for (let i = 0; i < n; i++) al[i] = pa[i * 4 + 3] / 255
    blur(al, W, H, 3); for (let i = 0; i < n; i++) hole[i] = al[i] > .04 ? 1 : 0 // dilated person mask
    pushPull(bg, hole, W, H) }
  blur(bg, W, H, 2)
  const s1 = new Float32Array(full); blur(s1, W, H, 2)
  const s2 = new Float32Array(full); blur(s2, W, H, 7)
  const out = new Uint16Array(n * 4), hf = THREE.DataUtils.toHalfFloat, fx = meta.face.x * W, fy = (1 - meta.face.y) * H, fr = meta.face.z * W * 1.5
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, x0 = Math.max(0, x - 1), x1 = Math.min(W - 1, x + 1), y0 = Math.max(0, y - 1), y1 = Math.min(H - 1, y + 1)
    const S = Math.hypot(x - fx, y - fy) < fr ? s2 : s1 // broad form only on the face
    const nx = -(S[y * W + x1] - S[y * W + x0]) * 26, ny = (S[y1 * W + x] - S[y0 * W + x]) * 26, l = Math.max(1, Math.hypot(nx, ny) / 1.1)
    const o = ((H - 1 - y) * W + x) * 4 // flip: v up
    out[o] = hf(bg[i]); out[o + 1] = hf(full[i]); out[o + 2] = hf(nx / l); out[o + 3] = hf(ny / l)
  }
  const t = new THREE.DataTexture(out, W, H, THREE.RGBAFormat, THREE.HalfFloatType)
  t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t
}
function blur(a, W, H, r) { const b = new Float32Array(a.length), k = 1 / (2 * r + 1)
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < H; y++) { let s = 0; for (let x = -r; x <= r; x++) s += a[y * W + Math.min(W - 1, Math.max(0, x))]; for (let x = 0; x < W; x++) { b[y * W + x] = s * k; s += a[y * W + Math.min(W - 1, x + r + 1)] - a[y * W + Math.max(0, x - r)] } }
    for (let x = 0; x < W; x++) { let s = 0; for (let y = -r; y <= r; y++) s += b[Math.min(H - 1, Math.max(0, y)) * W + x]; for (let y = 0; y < H; y++) { a[y * W + x] = s * k; s += b[Math.min(H - 1, y + r + 1) * W + x] - b[Math.max(0, y - r) * W + x] } }
  } }
function pushPull(a, hole, W, H) { // fill holes from their surroundings, coarse to fine
  const lv = [{ a, w: W, h: H, k: Float32Array.from(hole, v => 1 - v) }]
  while (lv.at(-1).w > 2 && lv.at(-1).h > 2) { const p = lv.at(-1), w = Math.ceil(p.w / 2), h = Math.ceil(p.h / 2), q = { a: new Float32Array(w * h), k: new Float32Array(w * h), w, h }
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) { const i = y * p.w + x, j = (y >> 1) * w + (x >> 1); q.a[j] += p.a[i] * p.k[i]; q.k[j] += p.k[i] }
    for (let j = 0; j < w * h; j++) if (q.k[j] > 0) { q.a[j] /= q.k[j]; q.k[j] = Math.min(1, q.k[j]) }
    lv.push(q) }
  for (let l = lv.length - 2; l >= 0; l--) { const p = lv[l], q = lv[l + 1]
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) { const i = y * p.w + x; if (p.k[i] >= 1) continue
      const fx = Math.min(q.w - 1, Math.max(0, x / 2 - .25)), fy = Math.min(q.h - 1, Math.max(0, y / 2 - .25)), x0 = fx | 0, y0 = fy | 0, x1 = Math.min(q.w - 1, x0 + 1), y1 = Math.min(q.h - 1, y0 + 1), u = fx - x0, v = fy - y0
      const s = (q.a[y0 * q.w + x0] * (1 - u) + q.a[y0 * q.w + x1] * u) * (1 - v) + (q.a[y1 * q.w + x0] * (1 - u) + q.a[y1 * q.w + x1] * u) * v
      p.a[i] = p.a[i] * p.k[i] + s * (1 - p.k[i]); p.k[i] = 1 } }
}
