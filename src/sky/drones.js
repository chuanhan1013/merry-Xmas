// DRONE SHOW. N drones, every position a pure function of (T, formation pair, start time) in the vertex shader.
import * as THREE from 'three'
import { FORMATIONS, ACT, smooth } from '../show.js'
import { SKY, PLAZA, skyFit } from '../layout.js'
import { field, rowsAt, fitCount, hexFill, dotText, hilbert, polyline, CAT } from './shapes.js'

const ID = { ground: 0, lattice: 1, tree: 2, cat: 3, victory: 4, name: 5, xmas: 6, snowfall: 7 }, NF = 7, TW = 128
const TAU = Math.PI * 2
const L = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b] }
const C = { white: L('#f4f1ff'), lav: L('#b79bff'), vio: L('#7a3cff'), ultra: L('#3a3cff'), cyan: L('#35c8ff'), cream: L('#ffe2b8'), warm: L('#ffb75a'), red: L('#ff2a2a'), yel: L('#ffd21f'), copper: L('#ff8a3c') }
let SP = .8 // closest allowed spacing between two drones (world units): each one must stay a separate light
const fitN = (n, fn) => fitCount(n, fn, SP, 6)
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]

// ---- formation builders: return [{x,y,z,tag,c,b}] in a w x h box centred on the origin -------------------
const B = {
  tree(n, w, h, rng) {
    const o = [], R = Math.min(w * .43, h * .4), y0 = -h * .43, H = h * .82, put = (x, y, z, c, b, tag = 0) => o.push({ x, y, z, c, b, tag })
    const at = t => R * Math.pow(1 - t, .92) + .5
    const nStar = Math.round(n * .085), nBall = Math.round(n * .16), nRing = Math.round(n * .05), nHel = n - nStar - nBall - nRing
    // star: two mirrored faces of a five-pointed star, points along concentric outlines
    const sr = R * .27, sy = y0 + H + sr * .72
    for (let i = 0; i < nStar; i++) { const ring = i % 4, k = (Math.floor(i / 4) / Math.ceil(nStar / 4)) * 10, e = Math.floor(k), f = k - e, s = [1, .78, .52, .26][ring]
      const r0 = e % 2 ? .42 : 1, r1 = e % 2 ? 1 : .42, a0 = Math.PI / 2 + e * TAU / 10, a1 = a0 + TAU / 10
      put((Math.cos(a0) * r0 * (1 - f) + Math.cos(a1) * r1 * f) * sr * s, sy + (Math.sin(a0) * r0 * (1 - f) + Math.sin(a1) * r1 * f) * sr * s, (1 - s) * sr * .5 * (i & 4 ? 1 : -1), C.yel, 1.5, 5) }
    // three intertwined light ribbons, 3 drones wide
    const S = 3, rows = 3, turns = 2.35, cols = [C.cyan, C.lav, C.ultra]
    const len = []; let acc = 0; for (let i = 0; i <= 400; i++) { const t = i / 400; len.push(acc); acc += Math.hypot(at(t) * turns * TAU, H) / 400 }
    const per = Math.min(Math.floor(nHel / S / rows), Math.floor(len[400] / (SP * 1.25)))
    const inv = u => { const q = u * len[400]; let lo = 0, hi = 400; while (hi - lo > 1) { const m = (lo + hi) >> 1; len[m] <= q ? lo = m : hi = m } return (lo + (q - len[lo]) / (len[hi] - len[lo] || 1)) / 400 }
    for (let s = 0; s < S; s++) for (let r = 0; r < rows; r++) for (let i = 0; i < per; i++) { const t = inv((i + (r % 2) * .5) / per), a = t * turns * TAU + s * TAU / S, q = at(t) + (r === 1 ? .25 : 0)
      put(Math.cos(a) * q, y0 + t * H + (r - 1) * 1.15 * (1 - t * .5), Math.sin(a) * q, mix(cols[s], C.white, r === 1 ? .45 : 0), r === 1 ? 1.15 : .7, 6) }
    const balls = 22, pb = Math.floor(nBall / balls)
    for (let j = 0; j < balls; j++) { const t = Math.pow((j + .5) / balls, .8) * .9, a = j * 2.399 + 1, q = at(t) * .97, c = [C.warm, C.red, C.cream, C.copper][j % 4], br = 1.75 * (1 - t * .45) * R / 25
      for (let i = 0; i < pb; i++) { const v = 1 - 2 * (i + .5) / pb, p = i * 2.399, s = Math.sqrt(1 - v * v); put(Math.cos(a) * q + Math.cos(p) * s * br, y0 + t * H + v * br, Math.sin(a) * q + Math.sin(p) * s * br, c, 1.05, 7) } }
    for (let i = 0; i < nRing; i++) { const a = i * 2.399, q = R * (1.08 + .1 * (i % 3)); put(Math.cos(a) * q, y0 - 1 - (i % 3) * .5, Math.sin(a) * q, C.vio, .7) }
    return o
  },
  // the knitted beanie: ribs + cuff in dim warm wool, the embroidered cat in bright light on top, all on a curved surface
  cat(n, w, h, rng) {
    const s = Math.min(w, h * 1.12) / 2, o = [], fs = s * .76, fy = s * .0, ky = 1.02
    const bulge = (x, y) => -((x / s) ** 2) * s * .42 - (y / s) ** 2 * s * .1
    const F = field(s * 2, s * 1.9, g => {
      const P = (a, lw) => { g.lineWidth = lw * fs; g.beginPath(); for (let i = 0; i < a.length; i += 2) g[i ? 'lineTo' : 'moveTo'](a[i] * fs, -(a[i + 1] * ky * fs + fy)); g.stroke() }
      P(CAT.ears, .105)
      for (const q of CAT.whisk) { P(q, .085); P(q.map((v, i) => i % 2 ? v : -v), .085) }
    })
    const E = CAT.eyes.map(([ex, ey]) => ({ x: ex * fs, y: ey * ky * fs + fy }))
    const EF = field(s * .5, s * .8, g => { g.beginPath(); g.ellipse(0, 0, CAT.eyeR[0] * fs * 1.35, CAT.eyeR[1] * ky * fs, 0, 0, TAU); g.fill() })
    const nFace = Math.round(n * .60)
    const face = fitN(nFace, sp => { const e = rowsAt(EF, sp * .92); const r = rowsAt(F, sp).map(p => ({ ...p, tag: Math.abs(p.x) > fs * .62 && p.y < fy - fs * .5 ? 2 : 0 })); for (let y = -.8; y <= .8; y += sp / (CAT.eyeR[1] * ky * fs)) e.push({ x: 0, y: y * CAT.eyeR[1] * ky * fs })
      E.forEach((c, i) => e.forEach(p => r.push({ x: p.x + c.x, y: p.y + c.y, tag: i ? 1 : 3 })))
      for (const w of CAT.whisk) for (const m of [-1, 1]) polyline([m * w[0] * fs, w[1] * ky * fs + fy, m * w[2] * fs, w[3] * ky * fs + fy], sp, (x, y) => r.push({ x, y, tag: 2 })); return r })
    for (const p of face.r) o.push({ x: p.x, y: p.y, z: bulge(p.x, p.y) + 1.4, tag: p.tag, c: p.tag === 2 ? C.cyan : p.tag ? C.white : mix(C.lav, C.white, .35), b: p.tag === 2 ? 1.1 : 1.35 })
    // wool: one soft silhouette, fold line and ribs, all kept clear of the embroidery
    const bot = -s * .97, cuffY = s * .27, top = s * .98, wid = s, dw = s * .90, rest = n - o.length, lines = []
    const rr = s * .13, cuff = []; for (const [cx, cy, a0] of [[wid - rr, cuffY - rr, 0], [-wid + rr, cuffY - rr, 1], [-wid + rr * 1.3, bot + rr, 2], [wid - rr * 1.3, bot + rr, 3]]) for (let i = 0; i <= 8; i++) { const a = (a0 + i / 8) * Math.PI / 2; cuff.push(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr) } cuff.push(cuff[0], cuff[1])
    const dome = []; for (let i = 0; i <= 60; i++) { const a = Math.PI * i / 60, c = Math.cos(a); dome.push(Math.sign(c) * Math.pow(Math.abs(c), .86) * dw, cuffY + Math.pow(Math.sin(a), .92) * (top - cuffY)) }
    const ribs = []; for (let i = -8; i <= 8; i++) { const u = i / 9, p = [], q = []; for (let j = 1; j <= 14; j++) { const a = j / 14 * 1.42; p.push(Math.sin(u * Math.PI / 2) * dw * Math.cos(a), cuffY + Math.sin(a) * (top - cuffY)) } for (let j = 0; j <= 8; j++) q.push(Math.sin(u * 1.45) * wid * .985, bot + s * .05 + (cuffY - bot - s * .1) * j / 8); ribs.push(p, q) }
    const clear = (x, y, m) => F.at(x, y) < -m && E.every(e => Math.hypot((x - e.x), (y - e.y) * .45) > fs * .17)
    const wool = fitN(rest, sp => { const q = []; for (const z of [0, 1]) { const f = 1 - z * sp / s; polyline(cuff, sp, (x, y) => q.push({ x: x * f, y: (y + s * .35) * f - s * .35, z: -z, k: 0 })); polyline(dome, sp, (x, y) => q.push({ x: x * f, y: y - (1 - f) * s * (y > cuffY + sp * 2 ? 1 : 0), z: -z - 1, k: 0 })) }
      for (const l of ribs) polyline(l, sp * 1.5, (x, y) => { if (clear(x, y, fs * .10)) q.push({ x, y, k: 1 }) })
      return q })
    for (const p of wool.r) o.push({ x: p.x, y: p.y, z: bulge(p.x, p.y) + (p.z || 0), tag: 4, c: p.k ? C.copper : C.warm, b: p.k ? .30 : .62 })
    B.eye = { x: E[1].x, y: E[1].y, w: CAT.eyeR[1] * fs * .9 }
    return o
  },
  // V sign, palm to the viewer: stacked silhouettes, each layer hides the outline of the ones below => clean line art
  victory(n, w, h, rng) {
    const S = Math.min(h / 136, w / 106), o = [], X = x => (x - 52) * S, Y = y => (y - 69) * S
    const cap = (g, x0, y0, x1, y1, r) => { g.lineWidth = r * 2 * S; g.beginPath(); g.moveTo(X(x0), Y(y0)); g.lineTo(X(x1), Y(y1)); g.stroke() }
    const box = [106 * S, 138 * S]
    const layers = [
      { c: C.cream, f: g => { cap(g, 39, 74, 24, 13, 8.2); cap(g, 57, 72, 72, 11, 8.4)
        g.beginPath(); g.moveTo(X(30), Y(74)); g.quadraticCurveTo(X(48), Y(56), X(66), Y(72)); g.lineTo(X(84), Y(78)); g.quadraticCurveTo(X(88), Y(100), X(74), Y(116)); g.lineTo(X(71), Y(137)); g.lineTo(X(41), Y(137)); g.lineTo(X(40), Y(118)); g.quadraticCurveTo(X(25), Y(100), X(30), Y(74)); g.fill() } },
      { c: C.cream, f: g => cap(g, 82, 76, 78, 93, 6.6) },
      { c: C.cream, f: g => cap(g, 69, 72, 66, 92, 7.6) },
      { c: C.cream, f: g => { g.lineWidth = 15 * S; g.beginPath(); g.moveTo(X(33), Y(106)); g.quadraticCurveTo(X(37), Y(92), X(62), Y(86)); g.stroke() } },
    ]
    const FF = layers.map(l => field(box[0], box[1], l.f)), all = field(box[0], box[1], g => layers.forEach(l => l.f(g)))
    // little "ta-da" strokes round the finger tips
    const rays = [[8, 6, 3, -1], [3, 17, -4, 15], [48, 17, 48, 6], [40, 22, 38, 14], [56, 22, 58, 14], [88, 4, 93, -3], [92, 15, 100, 13]]
    const line = fitN(Math.round(n * .60), sp => { const q = []
      FF.forEach((F, i) => { for (const p of rowsAt(F, sp, 3, .5, 1)) { let ok = true; for (let j = i + 1; j < FF.length; j++) if (FF[j].at(p.x, p.y) > -sp * (.5)) ok = false; if (ok) q.push(p) } })
      for (const r of rays) for (const e of [-.45, .45]) polyline([X(r[0]) + e * sp, -Y(r[1]), X(r[2]) + e * sp, -Y(r[3])], sp, (x, y) => q.push({ x, y, k: 0, ray: 1 })); return q })
    const puff = (x, y) => Math.sqrt(Math.max(0, all.at(x, y)) * 9 * S * 1.6)
    for (const p of line.r) o.push({ x: p.x, y: p.y, z: p.ray ? 0 : puff(p.x, p.y) * .8 + .6, tag: p.ray ? 8 : 0, c: p.ray ? C.yel : p.k === 1 ? C.white : C.cream, b: p.ray ? 1.2 : p.k === 1 ? 1.25 : .9 })
    const fill = fitN(n - o.length, sp => hexFill(all, sp, sp * .4, rng).filter(p => { for (const F of FF) { const d = Math.abs(F.at(p.x, p.y) - line.sp); if (d < line.sp * 2.6 && FF.indexOf(F) === FF.findLastIndex(q => q.at(p.x, p.y) > -line.sp * 1.6)) return false } return true }))
    for (const p of fill.r) { o.push({ x: p.x, y: p.y, z: puff(p.x, p.y) * .8, tag: 0, c: mix(C.vio, C.lav, .3 + .4 * (p.y / box[1] + .5)), b: .36 }) }
    return o
  },
  name(n, w, h, rng, port) {
    const lines = port ? ['WEI', 'YU'] : ['WEI YU'], fam = '100px Bungee, Dela, "Arial Black", sans-serif', gap = h * .055
    const F = field(w, h, g => {
      g.font = fam; g.textBaseline = 'alphabetic'
      const m = lines.map(l => { const q = g.measureText(l); return { w: q.actualBoundingBoxRight + q.actualBoundingBoxLeft, l: q.actualBoundingBoxLeft, a: q.actualBoundingBoxAscent, h: q.actualBoundingBoxAscent + q.actualBoundingBoxDescent } })
      const hh = (h * .99 - gap * (lines.length - 1)) / lines.length; let y = 0; const T = m.map(q => ({ sx: w * .985 / q.w, sy: Math.min(hh / q.h, w * .985 / q.w * 1.35) }))
      const tot = m.reduce((a, q, i) => a + q.h * T[i].sy, 0) + gap * (lines.length - 1); y = -tot / 2
      const base = g.getTransform()
      lines.forEach((l, i) => { g.setTransform(base); g.translate(-w * .985 / 2, y + m[i].a * T[i].sy); g.scale(T[i].sx, T[i].sy); g.fillText(l, m[i].l, 0); y += m[i].h * T[i].sy + gap })
    })
    return extrude(F, n, .70, 7, (p, k) => k === 0 ? { c: C.white, b: 1.2, tag: 9 } : { c: C.lav, b: .62, tag: 10 }, { c: C.ultra, b: .30 })
  },
  xmas(n, w, h, rng, port) {
    const small = port ? [dotText('MERRY', w, w / 58), dotText('CHRISTMAS', w * .80)] : [dotText('MERRY CHRISTMAS', w * .82)]
    const sh = small.reduce((a, q) => a + q.h, 0) + (small.length - 1) * h * .045, gap = h * .06, H = (h - sh - gap) * (port ? 1.1 : 1), rows = port ? ['聖誕', '快樂'] : ['聖誕快樂'], o = []
    const top = h / 2 - H / 2
    let y = h / 2 - H - gap
    for (const q of small) { for (const p of q.pts) o.push({ x: p.x, y: y - q.h / 2 + p.y, z: 1, tag: 11, c: C.red, b: 1.5 }); y -= q.h + h * .045 }
    const F = field(w, H, g => {
      const cw = Math.min(w / rows[0].length, H / rows.length); g.font = `900 ${cw * .98}px Round, "Noto Sans TC", "WenQuanYi Zen Hei", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'
      rows.forEach((r, j) => [...r].forEach((ch, i) => { const m = g.measureText(ch), cy = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2; g.fillText(ch, (i - (r.length - 1) / 2) * cw, (j - (rows.length - 1) / 2) * cw + cy) }))
    })
    const e = extrude(F, n - o.length, .84, 3.2, (p, k) => ({ c: k ? C.warm : C.cream, b: k ? .85 : 1.05, tag: 12 }), { c: C.red, b: .22 })
    for (const p of e) { p.y += top; o.push(p) }
    if (port) for (const p of o) p.y += h * .15 // keep CHRISTMAS clear of the tree star
    return o
  },
}
function extrude(F, n, front, D, style, side) {
  const o = [], f = fitN(Math.round(n * front), sp => rowsAt(F, sp))
  for (const p of f.r) o.push({ x: p.x, y: p.y, z: D / 2, ...style(p, p.k) })
  const lv = D > 5 ? [-.5, -.1] : [-.5], s = fitN(n - o.length, sp => { const q = []; for (const z of lv) for (const p of rowsAt(F, sp, 1, .3)) q.push({ ...p, z: z * D }); return q })
  for (const p of s.r) o.push({ x: p.x, y: p.y, z: p.z, tag: 13, ...side })
  return o
}

export function createDrones(ctx) {
  SP = { low: .92, med: .80, high: .62 }[ctx.tier]; const N = { low: 1800, med: 3500, high: 6000 }[ctx.tier], R = Math.ceil(N / TW), H = R * NF
  const pos = new Float32Array(TW * H * 4), col = new Float32Array(TW * H * 4)
  const mk = d => { const t = new THREE.DataTexture(d, TW, H, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t }
  const tP = mk(pos), tC = mk(col)
  let fit = null, port = null
  const rnd = (() => { let s = 91; return () => ((s = Math.imul(s ^ s >>> 15, 2246822519) + 0x6D2B79F5 | 0) >>> 0) / 4294967296 })()
  const write = (f, a, w, h, sort = true) => {
    if (sort) { for (const p of a) p.o = hilbert(p.x / w * .98 + .5, p.y / h * .98 + .5); a.sort((p, q) => p.o - q.o) }
    if (a.length > N) a.length = N
    for (let i = 0; i < N; i++) { const p = a[i] || a[(i * 7919) % a.length], j = (f * R * TW + i) * 4, dim = a[i] ? 1 : 0; pos[j] = p.x; pos[j + 1] = p.y; pos[j + 2] = p.z; pos[j + 3] = p.tag || 0; col[j] = p.c[0]; col[j + 1] = p.c[1]; col[j + 2] = p.c[2]; col[j + 3] = p.b * dim }
  }
  let buildId = 0
  async function build(aspect) {
    const id = ++buildId; fit = skyFit(aspect); port = aspect < 1
    const { w, h } = fit, yieldUI = () => new Promise(r => setTimeout(r, 0))
    { // plaza parking grid (annulus round the tree) & rising lattice
      const g = []; let s = 1.1; const cells = []
      for (;;) { cells.length = 0; for (let x = -52; x <= 52; x += s) for (let z = -52; z <= 58; z += s) { const r = Math.hypot(x, z); if (r > 19 && r < 52) cells.push([x, z]) } if (cells.length <= N) break; s *= 1.02 }
      for (let i = 0; i < N; i++) { const c = cells[i % cells.length]; g.push({ x: c[0], y: .35 + (i >= cells.length ? .5 : 0), z: PLAZA.z + c[1], tag: 0, c: i % 2 ? C.cyan : C.lav, b: .5, a: Math.atan2(c[1], c[0]) }) }
      g.sort((a, b) => hilbert(a.x / 104 + .5, (a.z - PLAZA.z) / 110 + .5) - hilbert(b.x / 104 + .5, (b.z - PLAZA.z) / 110 + .5)); write(0, g, 1, 1, false)
      const l = [], nx = Math.round(Math.sqrt(N / 5 * w / (h * .8))), ny = Math.ceil(N / 5 / nx); for (let i = 0; i < N; i++) { const z = i % 5, q = (i / 5) | 0, X = q % nx, Y = (q / nx) | 0; l.push({ x: (X / (nx - 1) - .5) * w, y: (Y / (ny - 1) - .5) * h * .8, z: (z - 2) * 6, tag: 14, c: [C.ultra, C.vio, C.lav, C.cyan, C.white][z], b: .75 }) } write(1, l, w, h)
    }
    for (const k of ['tree', 'cat', 'victory', 'name', 'xmas']) { await yieldUI(); if (id !== buildId) return; write(ID[k], B[k](N, w, h, rnd, port), w, h) }
    mat.uniforms.uEye.value.set(B.eye.x, B.eye.y, B.eye.w)
    tP.needsUpdate = tC.needsUpdate = true
  }
  const geo = new THREE.BufferGeometry(), idx = new Float32Array(N); for (let i = 0; i < N; i++) idx[i] = i
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); geo.setAttribute('aI', new THREE.BufferAttribute(idx, 1))
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { tP: { value: tP }, tC: { value: tC }, uA: { value: 0 }, uB: { value: 1 }, uS: { value: 0 }, uDur: { value: 1.7 }, uStag: { value: .9 }, uTT: { value: 0 }, uHold: { value: 0 }, uMA: { value: new THREE.Matrix4() }, uMB: { value: new THREE.Matrix4() },
      uEye: { value: new THREE.Vector3() }, uWink: { value: 0 }, uVis: { value: 0 }, uScat: { value: 0 }, uScatA: { value: 0 }, uC: { value: new THREE.Vector3() }, uPx: ctx.u.uPx, uTime: ctx.u.uTime, uBeat: ctx.u.uBeat, uW: { value: 60 }, uSz: { value: 1 } },
    vertexShader: `
      attribute float aI; uniform sampler2D tP, tC; uniform float uA,uB,uS,uDur,uStag,uTT,uHold,uWink,uVis,uScat,uScatA,uPx,uTime,uBeat,uW,uSz; uniform mat4 uMA,uMB; uniform vec3 uEye,uC; varying vec3 vC; varying float vK;
      float h1(float n){ return fract(sin(n*12.9898)*43758.5453); }
      ivec2 at(float f){ int i = int(aI+.5); return ivec2(i - (i/${TW})*${TW}, i/${TW} + int(f+.5)*${R}); }
      // formation-specific life: wink, colour waves, glints
      void fx(float f, inout vec4 p, inout vec4 c){
        float tg = p.w;
        if (f < 1.5) { if (f > .5) { p.y += sin(p.x*.16 + uTT*2.2)*1.8 + cos(p.z*.3 - uTT*1.7)*1.2; c.a *= .55 + .7*pow(.5+.5*sin(p.x*.22 + p.y*.18 - uTT*5.), 3.); } }
        else if (f < 2.5) { if (tg > 5.5 && tg < 6.5) c.a *= .62 + 1.1*pow(.5+.5*sin(p.y*.42 - uTT*4.2), 6.); else if (tg > 6.5) c.a *= .8 + .35*sin(uTT*3. + p.y); else if (tg > 4.5) c.a *= 1. + .5*uBeat; }
        else if (f < 3.5) {
          if (tg > .5 && tg < 1.5) { float x = p.x-uEye.x, y = p.y-uEye.y; float a = y/uEye.z; // the eye unrolls into a smiling arc
            vec2 arc = vec2(a*uEye.z*.62, uEye.z*(.32 - a*a*.62) + x*.5); p.xy = uEye.xy + mix(vec2(x,y), arc, uWink); c.a *= 1. + uWink*.5; }
          else if (tg > 2.5 && tg < 3.5) c.a *= 1.; else if (tg > 1.5 && tg < 2.5) p.y += sin(uTT*7.)*.018*(abs(p.x)-uEye.z)*uWink*3.; }
        else if (f < 4.5) { if (tg > 7.5) c.a *= .45 + 1.1*uBeat; }
        else if (f < 5.5) { float w = p.x/uW*6.; float a = .5+.5*sin(w*1.1 - uTT*2.1 + p.y*.05), b = .5+.5*sin(w*.7 + uTT*1.3 + 2.);
            vec3 q = mix(mix(vec3(.06,.10,1.), vec3(.035,.58,1.), a), vec3(.62,.22,1.), b*.75); if (tg > 9.5 && tg < 10.5) c.rgb = q; else if (tg < 9.5) c.rgb = mix(vec3(1.), q, .22);
            float s = (p.x + p.y*.45)/uW + .85 - fract((uHold-1.9)/3.2)*2.2; c.a *= 1. + (tg < 10.5 ? 1.9 : .8)*exp(-s*s*260.); }
        else { if (tg > 11.5 && tg < 12.5) { float s = p.x*.7 + p.y - fract(uHold*.42)*130. + 65.; c.a *= .92 + 1.*exp(-s*s*.012); } else if (tg < 11.5) c.a *= .85 + .4*uBeat; }
      }
      void main(){
        float r1 = h1(aI+.7), r2 = h1(aI*1.37+3.1), r3 = h1(aI*2.11+9.4), dl = (r1*.65 + aI/${N}.*.35)*uStag;
        vec4 a = texelFetch(tP, at(uA), 0), b, ca = texelFetch(tC, at(uA), 0), cb; fx(uA, a, ca);
        vec3 A = (uMA*vec4(a.xyz,1.)).xyz, P; vec4 col; float fly = 0.;
        if (uB > 6.5) { // let go: the formation snows onto the plaza
          b = texelFetch(tP, at(0.), 0); float q = max(0., uS - .25 - r1*2.1), v = 7.8 + 3.*r2, T = A.y/v;
          float y = A.y - v*(q - (1.-exp(-q*1.1))/1.1), g = smoothstep(0., T, q);
          P = vec3(mix(A.xz, b.xz, g*.85), 0.).xzy; float sw = min(q*.8, 2.2)*(1.-smoothstep(T*.8, T+1., q));
          P.x += sin(uTT*(.7+r2) + aI)*sw; P.z += cos(uTT*(.6+r3) + aI*1.7)*sw; P.y = max(y, .25);
          float land = smoothstep(3., 0., y); col = vec4(mix(ca.rgb, mix(vec3(.62,.74,1.), vec3(1.,.86,.66), step(.8, r3)), smoothstep(0., .8, q)), mix(ca.a, .30 + .30*sin(uTT*3.*(.6+r2)+aI), smoothstep(0., 1.6, q)));
          col.a = max(col.a, 0.)*mix(1., .35, land);
        } else {
          b = texelFetch(tP, at(uB), 0); cb = texelFetch(tC, at(uB), 0); fx(uB, b, cb);
          vec3 Q = (uMB*vec4(b.xyz,1.)).xyz; float k = clamp((uS - dl)/uDur, 0., 1.), kk = min(1., k*1.2), e = kk*kk*kk*(kk*(kk*6.-15.)+10.); e += .022*sin(3.14159*clamp((k-.833)/.167, 0., 1.));
          vec3 D = Q - A; float len = length(D), s = sin(3.14159*kk); s *= s;
          P = A + D*e; vec3 n = vec3(-D.y, D.x, 0.)/(len+.001);
          P += (n*len*.16*(r2 > .5 ? 1. : -1.)*(.4+r3) + vec3(0., 0., (r1-.5)*34.*min(1., len/20.)))*s;
          P += (sin(P.yzx*.11 + uTT*.8 + r1*2.) + .5*sin(P.zxy*.23 - uTT*1.1))*2.4*s*min(1., len/14.);
          fly = smoothstep(.02, .15, k)*(1.-smoothstep(.72, .95, k))*min(1., len/6.); col = mix(ca, cb, smoothstep(.3, .9, k));
        }
        // open palm: the swarm is stirred into a vortex and re-forms
        if (uScat > .001) { vec3 d = P - uC; float ang = uScatA*(1.2 + 1.6*r1)*(18./(8.+length(d.xy))); float cs = cos(ang), sn = sin(ang); d.xy = mat2(cs,sn,-sn,cs)*d.xy; d *= 1. + uScat*(.35 + .9*r2); d.z += (r3-.5)*46.*uScat; P = uC + d; fly = max(fly, uScat*.55); }
        P += vec3(sin(uTime*1.1 + aI), cos(uTime*1.3 + aI*1.9), sin(uTime*.9 + aI*2.7))*.075;
        float nav = step(.86, fract(uTime*1.35 + r2)); vec3 navC = r1 > .5 ? vec3(1.,.05,.05) : vec3(.05,1.,.25);
        col.rgb = mix(col.rgb*col.a, col.rgb*.26 + navC*nav*1.2, fly);
        vec4 mv = viewMatrix*vec4(P, 1.); gl_Position = projectionMatrix*mv;
        float px = uPx/max(1., -mv.z), ws = .36*uSz, core = clamp(ws*px, 1.45, 7.);
        gl_PointSize = core*3.6; vK = 1.; vC = col.rgb*uVis*min(1.3, (ws*px)/core)*(1. - smoothstep(-14., -4., mv.z)); 
        if (uVis < .001) gl_Position = vec4(2.,2.,2.,1.);
      }`,
    fragmentShader: `varying vec3 vC; varying float vK;
      void main(){ float r = length(gl_PointCoord*2.-1.); if (r > 1.) discard; float core = smoothstep(.40, .18, r), h = (1.-r); h = h*h*h;
        float l = max(vC.r, max(vC.g, vC.b)); gl_FragColor = vec4(mix(vC, vec3(l), .16)*core*1.75 + vC*h*.16, 1.); }`,
  })
  const mesh = new THREE.Points(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 30

  // ---- schedule ------------------------------------------------------------------------------------------
  const U = mat.uniforms, m1 = new THREE.Matrix4(), e1 = new THREE.Euler(), q1 = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3()
  const center = new THREE.Vector3(SKY.x, SKY.y, SKY.z)
  const steps = [[79.6, 'lattice'], ...FORMATIONS.map(([t, id]) => [id === 'snowfall' ? t : t - .35, id])]
  const LOOP = ['name', 'cat', 'victory', 'xmas', 'tree']; const T0 = 131, HOLD = 12
  // encore bookkeeping: `ev` = [startT, id] list, extended lazily; gestures may cut it short
  let ev = null, scatAt = -99
  const reset = () => { ev = [[T0, LOOP[0]]] }
  function place(f, T, hold, out, enc, aspect) {
    if (f === ID.ground) return out.identity()
    // enc: 0 = show framing, 1 = seen from the plaza (closer, below) -> smaller, tilted down towards the viewer
    const s = 1 - enc * (aspect < 1 ? .35 : .45), y = SKY.y + enc * (aspect < 1 ? 7 : -5)
    let ry = 0, rz = 0
    if (f === ID.tree) ry = T * .55; else if (f === ID.lattice) ry = Math.sin(T * .8) * .25
    else if (f === ID.cat) { ry = Math.sin(hold * .85) * .42; rz = Math.sin(hold * Math.PI / 2) * .05 } else if (f === ID.victory) { ry = Math.sin(hold * .8 + .4) * .45; rz = -.12 + Math.sin(hold * Math.PI * .666) * .10 }
    else ry = Math.sin(hold * .75 - .6) * .34
    e1.set(.13 + enc * .42, ry, rz, 'XYZ'); q1.setFromEuler(e1); v1.set(SKY.x, y, SKY.z); v2.set(s, s, s)
    return out.compose(v1, q1, v2)
  }
  function update(st, T) {
    const encore = st.mode === 'encore', aspect = st.aspect
    if (Math.abs(T - U.uTT.value) > 60 || !encore) if (ev && !encore) ev = null
    mesh.visible = T > 76; if (!mesh.visible) return
    let a, b, ts, pts
    if (T < T0) { let i = steps.findLastIndex(s => T >= s[0]); if (i < 0) { a = b = ID.ground; ts = 0; pts = 0 } else { b = ID[steps[i][1]]; ts = steps[i][0]; a = i ? ID[steps[i - 1][1]] : ID.ground; pts = i ? steps[i - 1][0] : 0 } }
    else {
      if (!ev) { reset(); if (T - T0 > HOLD * 40) ev[0][0] = T - 4 } // (frozen previews far into the encore)
      while (T - ev[ev.length - 1][0] > HOLD) { const l = ev[ev.length - 1]; ev.push([l[0] + HOLD, LOOP[(LOOP.indexOf(l[1]) + 1) % LOOP.length]]); if (ev.length > 4) ev.shift() }
      const l = ev[ev.length - 1], p = ev[ev.length - 2]; b = ID[l[1]]; ts = l[0]; a = p ? ID[p[1]] : ID.ground; pts = p ? p[0] : ts
    }
    const enc = smooth(ACT.landing + 8, T0, T), hold = T - ts
    U.uA.value = a; U.uB.value = b; U.uS.value = b === a ? 0 : T - ts; U.uTT.value = T; U.uHold.value = hold; U.uW.value = fit ? fit.w : 60; U.uSz.value = (1 - enc * .30) * (b === ID.snowfall ? 1 - .25 * smooth(0, 3, T - ts) : 1)
    const lift = a === ID.ground; U.uDur.value = lift ? 2.7 : 1.75; U.uStag.value = lift ? 1.3 : .75
    place(a, T, T - pts, U.uMA.value, enc, aspect); place(b, T, hold, U.uMB.value, enc, aspect)
    const wk = (c, d) => smooth(c, c + .12, hold) * (1 - smooth(c + d, c + d + .16, hold)); U.uWink.value = Math.min(1, wk(3, .55) + wk(4.5, .3) + wk(7.5, .5))
    U.uVis.value = (T > T0 ? 1 : smooth(77.6, 79.4, T)) * (T < 79.6 ? .5 : 1)
    const q = T - scatAt; U.uScat.value = q > 0 && q < 5 ? smooth(0, .7, q) * (1 - smooth(1.7, 3.6, q)) : 0; U.uScatA.value = q > 0 && q < 5 ? Math.sin(smooth(0, 3.6, q) * Math.PI) * 5 : 0
    U.uC.value.set(SKY.x, SKY.y, SKY.z)
    center.setFromMatrixPosition(U.uMB.value)
  }
  return {
    mesh, build, update, center, N,
    /** 0..1: how much a formation is being held (fireworks behind it are dimmed) */
    focus: T => T > 81 && T < 116.5 ? smooth(82, 85, T) * (1 - smooth(115.5, 116.5, T)) : T > T0 ? .8 : 0,
    fit: () => fit, isPort: () => port,
    scatter(T) { if (Math.abs(T - scatAt) > 2.2) scatAt = T },
    next(T) { if (T < T0) return; if (!ev) reset(); const l = ev[ev.length - 1]; if (T - l[0] < 2.6) return; ev.push([T, LOOP[(LOOP.indexOf(l[1]) + 1) % LOOP.length]]); if (ev.length > 4) ev.shift() },
  }
}
