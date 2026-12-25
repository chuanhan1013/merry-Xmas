// Photo pipeline: blobs early, bitmaps just in time, one GPU upload per frame, tiny baked relief/shadow maps for all boards.
import * as THREE from 'three'
import { BOARDS } from '../layout.js'
import { CFG, SPLIT } from './config.js'

export const HOUSE = .3            // bezel thickness around the window
export const win = b => ({ ww: b.w / 2 - .22, hh: b.h / 2 - .22 })
export const CELL = { cols: 5, rows: 3, w: 320, h: 428 }
export const STRIP_H = 2.62

/** uv -> board-local mapping for the back wall and for Wei Yu's layer. [x0,y0,sx,sy]: x = x0+u*sx, y = y0-v*sy */
export function maps(b, man, g = 0) {
  const c = CFG[b.id], { ww, hh } = win(b), ar = man.h / man.w
  const sx = Math.max(2 * ww, 2 * hh / ar) * (c.zoom || 1), sy = sx * ar
  let x0 = -(c.cx ?? .5) * sx, y0 = (c.cy ?? .5) * sy
  x0 = Math.min(-ww, Math.max(ww - sx, x0)); y0 = Math.max(hh, Math.min(sy - hh, y0))
  let { s, a, d = [0, 0], grow } = c.fg; if (g) { s += (grow[1] - s) * g; d = [d[0] + (grow[2] - d[0]) * g, d[1]] }
  const fx = x0 + a[0] * sx * (1 - s) + d[0], fy = y0 - a[1] * sy * (1 - s) + d[1]
  return { bg: [x0, y0, sx, sy], fg: [fx, fy, sx * s, sy * s] }
}

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c }
async function bitmap(blob) {
  try { return await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) }
  catch { const i = new Image(); i.src = URL.createObjectURL(blob); await i.decode(); return i }
}

function blur(src, w, h, r) { // separable box, twice
  let a = src
  for (let pass = 0; pass < 4; pass++) {
    const hor = pass % 2 === 0, L = hor ? w : h, M = hor ? h : w, st = hor ? 1 : w, ot = hor ? w : 1, o = new Float32Array(w * h)
    for (let j = 0; j < M; j++) {
      const at = i => a[j * ot + Math.min(L - 1, Math.max(0, i)) * st]; let s = 0
      for (let i = -r; i <= r; i++) s += at(i)
      for (let i = 0; i < L; i++) { o[j * ot + i * st] = s / (2 * r + 1); s += at(i + r + 1) - at(i - r) }
    }
    a = o
  }
  return a
}
const mul = (a, b) => { const o = new Float32Array(a.length); for (let i = 0; i < o.length; i++) o[i] = a[i] * b[i]; return o }
function fill(v, m, w, h) { // extend v beyond its mask m, small radius first
  const o = new Float32Array(v.length), done = new Uint8Array(v.length); let mean = 0, n = 0
  for (let i = 0; i < v.length; i++) { mean += v[i] * m[i]; n += m[i] } mean = n ? mean / n : .5; o.fill(mean)
  for (const r of [2, 5, 12]) { const a = blur(mul(v, m), w, h, r), b = blur(m, w, h, r); for (let i = 0; i < o.length; i++) if (!done[i] && b[i] > .12) { o[i] = a[i] / b[i]; done[i] = 1 } }
  return blur(o, w, h, 2)
}
function norm(v, m) { // robust 0..1
  const s = []; for (let i = 0; i < v.length; i += 3) if (m[i] > .5) s.push(v[i]); s.sort((a, b) => a - b)
  const lo = s[s.length * .04 | 0] ?? 0, hi = s[s.length * .96 | 0] ?? 1, k = hi - lo
  const o = new Float32Array(v.length); for (let i = 0; i < o.length; i++) o[i] = k < .02 ? .5 : Math.min(1, Math.max(0, (v[i] - lo) / k)); return o
}

/** RGBA8 map in photo uv: R tight shadow, G background depth (Wei Yu removed), B wide shadow, A Wei Yu's relief */
function bake(b, man, fgImg, dImg) {
  const W = 96, H = Math.round(W * man.h / man.w), c = canvas(W, H), x = c.getContext('2d', { willReadFrequently: true })
  x.imageSmoothingQuality = 'high'
  x.drawImage(fgImg, 0, 0, W, H); const A = x.getImageData(0, 0, W, H).data
  x.clearRect(0, 0, W, H); x.drawImage(dImg, 0, 0, W, H); const Dp = x.getImageData(0, 0, W, H).data
  const N = W * H, al = new Float32Array(N), d = new Float32Array(N), solid = new Float32Array(N), away = new Float32Array(N)
  for (let i = 0; i < N; i++) { al[i] = A[i * 4 + 3] / 255; d[i] = Dp[i * 4] / 255; solid[i] = al[i] > .7 ? 1 : 0 }
  const wide = blur(al, W, H, 2); for (let i = 0; i < N; i++) away[i] = wide[i] < .03 ? 1 : 0
  let rel = norm(fill(d, solid, W, H), solid); const bg = norm(fill(d, away, W, H), away)
  // the head is one gently curved, nearly rigid piece: blend relief to the face's own mean
  const [fu, fv, fr] = man.face, R = fr * W * 1.7; let m = 0, n = 0
  const each = f => { for (let y = 0; y < H; y++) for (let X = 0; X < W; X++) f(y * W + X, Math.hypot(X - fu * W, y - fv * H) / R) }
  each((i, k) => { if (k < .7) { m += rel[i]; n++ } }); m = n ? m / n : .5
  each((i, k) => { const q = Math.min(1, Math.max(0, (1.45 - k) / .75)), s = q * q * (3 - 2 * q); rel[i] += (m + .06 * (1 - k * k) - rel[i]) * s })
  rel = blur(rel, W, H, 2)
  const s1 = blur(al, W, H, 1), s2 = blur(al, W, H, 5), out = new Uint8Array(N * 4)
  for (let i = 0; i < N; i++) { out[i * 4] = s1[i] * 255; out[i * 4 + 1] = Math.min(1, Math.max(0, bg[i])) * 255; out[i * 4 + 2] = s2[i] * 255; out[i * 4 + 3] = Math.min(1, Math.max(0, rel[i])) * 255 }
  const t = new THREE.DataTexture(out, W, H, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true
  return t
}

export class Assets {
  constructor(ctx) {
    this.ctx = ctx; this.man = ctx.photos || {}
    this.list = BOARDS.map(b => ({ b, blobs: null, bake: null, tex: null, state: 0 })) // state 0 none 1 decoding 2 uploading 3 ready
    this.atlasC = canvas(CELL.cols * CELL.w, CELL.rows * CELL.h); this.ax = this.atlasC.getContext('2d')
    this.atlas = new THREE.CanvasTexture(this.atlasC); this.atlas.colorSpace = THREE.SRGBColorSpace; this.atlas.flipY = false; this.atlas.anisotropy = 4
    this.up = []; this.dirty = false
  }
  url(b, k) { return this.ctx.base + 'photos/' + b.id + k + '.webp' }
  async blob(u) { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.blob() }
  drawCell(b, layers) {
    const { x0, y0 } = { x0: b.i % CELL.cols * CELL.w, y0: (b.i / CELL.cols | 0) * CELL.h }, { ww, hh } = win(b), x = this.ax, c = CFG[b.id]
    const k = Math.min(CELL.w / (2 * ww), CELL.h / (2 * hh)) // landscape boards letterbox inside their cell
    const X = v => x0 + (v + ww) * k, Y = v => y0 + (hh - v) * k
    x.save(); x.beginPath(); x.rect(x0, y0, 2 * ww * k, 2 * hh * k); x.clip(); x.fillStyle = '#000'; x.fillRect(x0, y0, CELL.w, CELL.h); x.imageSmoothingQuality = 'high'
    for (const [img, m, isFg] of layers) {
      if (isFg) { x.fillStyle = '#fff'; const [a, d, e, f] = c.bars, t = .19 // bars go behind Wei Yu
        x.strokeStyle = '#fff'; x.lineWidth = t * k; const [mode, ang] = c.barM || [0, 0]; x.save()
        if (mode) { x.beginPath(); x.arc(X(a * ww), Y(d * hh), (e * ww - t / 2) * k, 0, 7); x.stroke() }
        else { x.translate(X((a + e) / 2 * ww), Y((d + f) / 2 * hh)); x.rotate(-ang * -1); const w = (e - a) * ww * k - t * k, h = (f - d) * hh * k - t * k; x.strokeRect(-w / 2, -h / 2, w, h) } x.restore() }
      x.drawImage(img, X(m[0]), Y(m[1]), m[2] * k, m[3] * k)
    }
    x.restore(); this.dirty = true
    return [x0, y0, 2 * ww * k, 2 * hh * k]
  }
  async thumbs() { await Promise.all(this.list.map(async e => { try { e.cell = this.drawCell(e.b, [[await bitmap(await this.blob(this.url(e.b, '-t'))), maps(e.b, this.man[e.b.id]).bg]]) } catch (x) { console.warn('thumb', e.b.id, x.message) } })) }
  /** download + low-res bakes. Run in the lobby for every board. */
  async prepare(i) {
    const e = this.list[i], b = e.b, man = this.man[b.id]; if (!man) return
    const [bg, fg, d] = await Promise.all(['-bg', '-fg', '-d'].map(k => this.blob(this.url(b, k)))); e.blobs = { bg, fg }
    const [B, F, D] = await Promise.all([bg, fg, d].map(bitmap)), m = maps(b, man)
    this.drawCell(b, [[B, m.bg], [F, m.fg, 1]]); const t = bake(b, man, F, D); this.ctx.renderer.initTexture(t)
    for (const q of [B, F, D]) q.close?.(); e.bake = t
  }
  want(i) { // decode off-thread, queue uploads
    const e = this.list[i]; if (!e || e.state || !e.blobs || !e.bake) return
    e.state = 1
    Promise.all([bitmap(e.blobs.bg), bitmap(e.blobs.fg)]).then(im => {
      const mk = I => { const t = new THREE.Texture(I); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.premultiplyAlpha = false; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t }
      e.tex = { bg: mk(im[0]), fg: mk(im[1]) }; e.state = 2; this.up.push([e, e.tex.bg, im[0]], [e, e.tex.fg, im[1], 1])
    }).catch(x => { console.warn('photo', e.b.id, x.message); e.state = 0; e.blobs = null })
  }
  drop(i) { const e = this.list[i]; if (e.state === 3) { e.tex.bg.dispose(); e.tex.fg.dispose(); e.tex = null; e.state = 0 } }
  step() { // at most one upload per frame
    const u = this.up.shift(); if (u) { this.ctx.renderer.initTexture(u[1]); u[2].close?.(); if (u[3]) u[0].state = 3; return }
    if (this.dirty) { this.dirty = false; this.atlas.needsUpdate = true; this.ctx.renderer.initTexture(this.atlas) }
  }
}

/** LED copy strips, 2 columns x 8 rows */
export async function stripAtlas(ctx) {
  const CW = 1024, CH = 300, c = canvas(CW * 2, CH * 8), x = c.getContext('2d')
  const all = BOARDS.map(b => b.copy + b.sub).join('') 
  try { await Promise.race([document.fonts.load('40px Dela', all), new Promise(r => setTimeout(r, 6000))]) } catch {}
  x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.textBaseline = 'alphabetic'
  const uv = BOARDS.map((b, i) => {
    const X = (i % 2) * CW, Y = (i >> 1) * CH, h = Math.min(CH, CW * STRIP_H / b.w), w = CW, C = CFG[b.id], F = (s, f = 'Dela') => { x.font = `${s}px ${f}, "Noto Sans TC", sans-serif` }
    const copy = b.copy
    let lines = SPLIT[b.id] || copy.replace(/\uff0c/, '\uff0c|').split('|'); if (b.landscape) lines = [copy]
    lines = lines.map(s => s.replace(/\uff0c$/, ''))
    const band = h * (b.landscape ? .3 : .235), pad = 22, top = h - band - 8
    let size = b.landscape ? 104 : 112; F(size)
    const wide = Math.max(...lines.map(s => x.measureText(s).width)); size = Math.min(size, size * (w - pad * 2) / wide); F(size)
    x.fillStyle = '#fff'; const lh = Math.min(top / lines.length, size * 1.12), y0 = (top - lh * lines.length) / 2
    lines.forEach((s, j) => { const m = x.measureText(s).width, r = lines.length > 1 && j ? w - pad - m : lines.length > 1 ? pad : (w - m) / 2
      x.fillText(s, X + r, Y + y0 + lh * (j + .5) + size * .36) })
    const col = '#' + new THREE.Color(C.tint).getHexString(); x.fillStyle = col; x.fillRect(X, Y + h - band, w, band)
    const lum = new THREE.Color(C.tint), dark = lum.r * .3 + lum.g * .6 + lum.b * .1 > .36; x.fillStyle = dark ? '#0a0610' : '#fff'
    let s2 = band * .68; F(s2); x.textAlign = 'center'; const sw = x.measureText(b.sub).width; if (sw > w - 80) { s2 *= (w - 80) / sw; F(s2) }
    x.fillText(b.sub, X + w / 2, Y + h - band / 2 + s2 * .36); x.textAlign = 'left'
    return [X / c.width, Y / c.height, w / c.width, h / c.height]
  })
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  return { tex: t, uv }
}
