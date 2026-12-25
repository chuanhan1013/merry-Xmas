// Static geometry for all 15 boards, merged. Positions stay board-local; aI picks the matrix (0-14 base, 15-29 moving head).
import * as THREE from 'three'
import { BOARDS } from '../layout.js'
import { HOUSE, STRIP_H, win } from './assets.js'
import { CFG } from './config.js'
import { topper } from './toppers.js'

class Mesh3 {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; this.b = [] }
  geo(g, m, col, emi, idx) { // col: [r,g,b] linear, emi: 0 metal, 1 neon tube, 2 lamp lens, 3 painted bezel, 4 screen-lit metal
    const P = g.attributes.position, N = g.attributes.normal, o = this.p.length / 3, v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m)
    for (let k = 0; k < P.count; k++) { v.fromBufferAttribute(P, k).applyMatrix4(m); this.p.push(v.x, v.y, v.z); v.fromBufferAttribute(N, k).applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z); this.c.push(...col, emi); this.b.push(idx) }
    const I = g.index; if (I) for (let k = 0; k < I.count; k++) this.i.push(I.getX(k) + o); else for (let k = 0; k < P.count; k++) this.i.push(k + o)
  }
  box(w, h, d, x, y, z, col, emi, idx, rx = 0, ry = 0, rz = 0) { _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(w, h, d)); this.geo(BOX, _m, col, emi, idx) }
  bar(a, b, r, col, emi, idx, seg = 5) { const L = a.distanceTo(b); _p.addVectors(a, b).multiplyScalar(.5); _q.setFromUnitVectors(UP, _t.subVectors(b, a).normalize()); _m.compose(_p, _q, _s.set(r, L, r)); this.geo(seg === 5 ? CYL5 : CYL8, _m, col, emi, idx) }
  done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(this.c, 4)); g.setAttribute('aI', new THREE.Float32BufferAttribute(this.b, 1)); g.setIndex(this.i); return g }
}
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _t = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0)
const BOX = new THREE.BoxGeometry(1, 1, 1), CYL5 = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true), CYL8 = new THREE.CylinderGeometry(1, 1, 1, 8, 1)
const V = (x, y, z) => new THREE.Vector3(x, y, z)

/** bezel ring as a chamfered frame profile swept round the rectangle */
function ring(M, w, h, prof, col, emi, idx, dy = 0) {
  // prof: [offset outward from w/h half size, z] polyline
  const P = [], N = [], I = [], cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
  for (let s = 0; s < 4; s++) for (let k = 0; k < prof.length - 1; k++) {
    const a = cs[s], b = cs[(s + 1) % 4], [o0, z0] = prof[k], [o1, z1] = prof[k + 1], o = P.length / 3
    const q = (c, of, z) => [c[0] * (w / 2 + of), c[1] * (h / 2 + of), z]
    const A = q(a, o0, z0), B = q(b, o0, z0), C = q(b, o1, z1), D = q(a, o1, z1), n = V(D[0] - A[0], D[1] - A[1], D[2] - A[2]).cross(V(B[0] - A[0], B[1] - A[1], B[2] - A[2])).normalize()
    P.push(...A, ...B, ...C, ...D); for (let i = 0; i < 4; i++) N.push(n.x, n.y, n.z); I.push(o, o + 2, o + 1, o, o + 3, o + 2)
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I)
  M.geo(g, _m.makeTranslation(0, dy, 0), col, emi, idx)
}

export function buildStatic(low) {
  const M = new Mesh3(), dark = [.018, .02, .03], steel = [.06, .065, .085], paint = [.03, .025, .04]
  const bulbs = [] // x,y,z, index along the loop, board
  for (const b of BOARDS) {
    const { ww, hh } = win(b), i = b.i, H = 15 + i, W = 2 * ww, Hh = 2 * hh, O = HOUSE, ow = W + O * 2, oh = Hh + O * 2
    // head: bezel profile inner lip -> face -> outer chamfer -> side -> back
    ring(M, W, Hh, [[0, -.05], [.03, .22], [.07, .28]], paint, 4, H)
    ring(M, W, Hh, [[.07, .28], [O - .06, .28]], paint, 3, H)
    ring(M, W, Hh, [[O - .06, .28], [O, .22], [O, -.5], [O - .12, -.55], [O - .12, -2.1]], dark, 0, H)
    M.box(W + .3, Hh + .3, .1, 0, 0, -2.12, dark, 0, H)
    for (const y of [-.5, 0, .5]) M.box(ow + .1, .18, .5, 0, y * Hh * .7, -1.5, steel, 0, H)  // stiffening belts seen from the side
    // neon tube, rounded corners, hugging the outer edge
    const r = .5, X = ow / 2 + .1, Y = oh / 2 + .1, z = .12, tr = .055, pts = []
    for (const [cx, cy, a0] of [[X - r, Y - r, 0], [-X + r, Y - r, 90], [-X + r, -Y + r, 180], [X - r, -Y + r, 270]]) for (let k = 0; k <= 4; k++) { const a = (a0 + k * 22.5) * Math.PI / 180; pts.push(V(cx + Math.cos(a) * r, cy + Math.sin(a) * r, z)) }
    pts.forEach((p, k) => M.bar(p, pts[(k + 1) % pts.length], tr, [1, 1, 1], 1, H))
    // gooseneck spotlights over the top edge
    const cx = topper(b, (p, col, g, closed, r = .05) => { const c = col === 1 ? CFG[b.id].tint : col === 2 ? CFG[b.id].acc : col, k = new THREE.Color(c); for (let q = 0; q < p.length - (closed ? 0 : 1); q++) { const a = p[q], d = p[(q + 1) % p.length]; M.bar(V(a[0], a[1] + oh / 2, a[2] ?? .05), V(d[0], d[1] + oh / 2, d[2] ?? .05), r, [k.r, k.g, k.b], 5 + g * .1, H) } }, (w, h, d, x, y, z) => M.box(w, h, d, x, y + oh / 2, z, steel, 0, H))
    const nl = b.landscape ? 5 : 4
    for (let k = 0; k < nl; k++) { const x = ((k + .5) / nl - .5) * W * .98, y = oh / 2; if (Math.abs(x) < cx) continue
      M.bar(V(x, y - .1, -.3), V(x, y + .62, .1), .035, steel, 0, H); M.bar(V(x, y + .62, .1), V(x, y + .7, .95), .035, steel, 0, H)
      M.bar(V(x, y + .74, .9), V(x, y + .5, 1.12), .14, steel, 0, H, 8); M.bar(V(x, y + .5, 1.12), V(x, y + .485, 1.134), .12, [1, .93, .8], 2, H, 8) }
    // base: copy strip housing, catwalk, legs, braces
    const sy = -b.h / 2 - .32 - STRIP_H / 2, sw = b.w + .24
    M.box(sw, STRIP_H + .2, .5, 0, sy, -.12, dark, 0, i)
    ring(M, b.w, STRIP_H, [[0, .1], [.03, .2], [.12, .2], [.12, .1]], paint, 4, i, sy)
    const cy = -b.h / 2 - .32 - STRIP_H - .18, gy = -b.pos.y - .6
    M.box(sw + .5, .07, 1.0, 0, cy, .25, steel, 4, i)
    for (const s of [-1, 1]) {
      const lx = s * b.w * .36
      M.box(.34, b.h + STRIP_H + 3, .34, lx, gy / 2 - 1.2, -2.45, steel, 0, i)
      M.bar(V(lx, b.h * .3, -2.45), V(lx, b.h * .12, -6), .1, steel, 0, i); M.bar(V(lx, -b.h * .3, -2.45), V(lx, -b.h * .45, -6), .1, steel, 0, i)
      M.bar(V(lx, -b.h * .4, -2.4), V(-lx, sy - .8, -2.4), .06, steel, 0, i)
      M.box(.05, .9, .05, s * (sw / 2 + .22), cy + .45, .72, steel, 4, i); M.box(.05, .9, .05, s * (sw / 2 + .22), cy + .45, -.2, steel, 4, i); M.box(.05, .05, .95, s * (sw / 2 + .22), cy + .9, .26, steel, 4, i)
    }
    // marquee bulbs in the middle of the bezel face
    const bx = W / 2 + O * .55, by = Hh / 2 + O * .55, step = low ? .62 : .44, nx = Math.round(2 * bx / step), ny = Math.round(2 * by / step); let id = 0
    for (let k = 0; k < nx; k++) bulbs.push([-bx + 2 * bx * k / nx, by, .3, id++, i]); for (let k = 0; k < ny; k++) bulbs.push([bx, by - 2 * by * k / ny, .3, id++, i])
    for (let k = 0; k < nx; k++) bulbs.push([bx - 2 * bx * k / nx, -by, .3, id++, i]); for (let k = 0; k < ny; k++) bulbs.push([-bx, -by + 2 * by * k / ny, .3, id++, i])
  }
  const bg = new THREE.InstancedBufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); bg.setIndex([0, 1, 2, 0, 2, 3])
  bg.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(bulbs.flatMap(q => q.slice(0, 3))), 3)); bg.setAttribute('aK', new THREE.InstancedBufferAttribute(new Float32Array(bulbs.flatMap(q => q.slice(3))), 2)); bg.instanceCount = bulbs.length
  return { frame: M.done(), bulbs: bg }
}

/** one quad per board, with board index; size(b) -> [w,h,cy,z] ; uv(b) -> [x,y,w,h] in atlas (y down) */
export function quads(size, uv) {
  const P = [], U = [], I = [], K = [], L = []
  for (const b of BOARDS) { const [w, h, cy, z] = size(b), [u, v, du, dv] = uv(b), o = P.length / 3
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(x * w / 2, cy + y * h / 2, z); U.push(u + du * (x + 1) / 2, v + dv * (1 - (y + 1) / 2)); K.push(b.i); L.push((x + 1) / 2, (y + 1) / 2, w, h) }
    I.push(o, o + 1, o + 2, o, o + 2, o + 3) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aI', new THREE.Float32BufferAttribute(K, 1)); g.setAttribute('aL', new THREE.Float32BufferAttribute(L, 4)); g.setIndex(I); return g
}

/** gag instances: a card, a cube and a disc folded into one geometry; aPart selects, the vertex shader collapses the others */
export function gagGeometry(n, rng) {
  const g = new THREE.InstancedBufferGeometry(), parts = [new THREE.PlaneGeometry(2, 2, 2, 2), new THREE.BoxGeometry(2, 2, 2), new THREE.CylinderGeometry(1, 1, .22, 14).rotateX(Math.PI / 2)]
  const P = [], N = [], U = [], K = [], I = []
  parts.forEach((q, k) => { const o = P.length / 3; P.push(...q.attributes.position.array); N.push(...q.attributes.normal.array); U.push(...q.attributes.uv.array); for (let i = 0; i < q.attributes.position.count; i++) K.push(k); for (const i of q.index.array) I.push(i + o) })
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(I)
  const S = new Float32Array(n * 4), J = new Float32Array(n); for (let i = 0; i < n; i++) { J[i] = i; for (let k = 0; k < 4; k++) S[i * 4 + k] = rng() }
  g.setAttribute('aS', new THREE.InstancedBufferAttribute(S, 4)); g.setAttribute('aN', new THREE.InstancedBufferAttribute(J, 1)); g.instanceCount = n
  return g
}
