// The room: an arch of hanging light-box prints over a wet black floor, and the hero print that opens into depth.
import * as THREE from 'three'
import * as S from './shaders.js'
const N = 11, HALF = 5, M = .15, DEEP = .13 // instances, film+frame margin, box depth
const EV = 5 // post exposure while open: photos live at 1/5 linear, below the bloom knee, so whites never glow
// |d| -> x, y, z, yaw, light. d = distance of a print from the front, in prints.
const flip = A => A.map(r => r.map((v, k) => k === 0 || k === 3 ? -v : v))
const TALL = [[0, 0, 0, 0, 1], [3.0, .6, -3.6, -.46, .36], [2.75, 5.5, -15, -.24, .30], [7.0, 9.0, -20, -.3, .16], [9, 12, -24, -.3, .06], [9, 14, -27, -.3, 0]]
const ARCH = { // [prints to come (d>0), prints already seen (d<0)]
  tall: [TALL, flip(TALL)],
  wide: [[[0, 0, 0, 0, 1], [4.0, .22, -2.8, -.52, .44], [6.9, 1.2, -6.2, -.6, .32], [9.6, 2.9, -11, -.6, .22], [10.6, 5.4, -16, -.5, .12], [10, 8.4, -21, -.4, 0]],
    [[0, 0, 0, 0, 1], [-4.7, 1.95, -6, .36, .34], [-9.7, 2.6, -10, .42, .24], [-9.4, 6.0, -15.5, .3, .15], [-15, 7.4, -20, .3, .08], [-16, 9, -24, .3, 0]]], // leaves the lower left black for the words
}
const cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)
const mod = (a, n) => ((a % n) + n) % n
export { EV, M, mod }

export class Stage {
  constructor(ctx, photos) {
    this.ctx = ctx; this.ph = photos; this.n = photos.b.length
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(34, 1, .5, 80)
    this.scene.add(this.camera)
    const v = x => ({ value: x }), u = this.u = { uEV: v(EV), uM: v(M), uD: v(DEEP), uFloor: v(-2.42), uTime: v(0), uOn: v(0), uTint: v(new THREE.Color('#cdb8f2')), tAtlas: v(photos.atlas), tFilm: v(this.filmTex()), uPx: v(1000), uMaxPx: v(60), uWide: v(1), uBox: v(new THREE.Vector3(15, 13, 16)) }
    const pick = (...k) => Object.fromEntries(k.map(x => [x, u[x]]))
    const mk = (vs, fs, un, ex) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: un, toneMapped: false, ...ex })
    const add = { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }
    // instanced print data shared by boxes, reflections, halos and cables
    const geo = this.aGeo = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), cell = this.aCell = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3), tint = this.aTint = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3)
    const inst = (g, m, order) => { g.setAttribute('aGeo', geo); g.setAttribute('aCell', cell); g.setAttribute('aTint', tint); const o = new THREE.InstancedMesh(g, m, N); o.frustumCulled = false; o.renderOrder = order; if (this.mats) o.instanceMatrix = this.mats; else this.mats = o.instanceMatrix; this.scene.add(o); return o }
    const box = () => new THREE.BoxGeometry(1, 1, 1), bu = pick('uEV', 'uM', 'uD', 'uFloor', 'uTime', 'tAtlas', 'tFilm')
    const back = this.back = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mk(S.backVS, S.backFS, pick('uTime', 'uOn', 'uTint', 'uWide', 'uEV'), { depthWrite: false })); back.renderOrder = -5; this.camera.add(back)
    inst(box(), mk(S.boxVS, S.boxFS, { ...bu, uMirror: v(1) }, { side: THREE.BackSide }), 0)
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(40, 26).rotateX(-Math.PI / 2), mk(S.floorVS, S.floorFS, pick('uTime', 'uOn', 'uTint', 'uEV'), add)); fl.position.set(0, -2.42, -6); fl.renderOrder = 1; this.floor = fl; this.scene.add(fl)
    inst(new THREE.PlaneGeometry(1, 1), mk(S.haloVS, S.haloFS, pick('uEV', 'uM'), add), 2)
    inst(box(), mk(S.boxVS, S.boxFS, { ...bu, uMirror: v(0) }), 0)
    const a = new THREE.PlaneGeometry(1, 1), b = a.clone(); a.translate(-1, 0, 0); b.translate(1, 0, 0)
    inst(merge(a, b), mk(S.wireVS, S.wireFS, pick('uM', 'uEV'), add), 2)
    // two opened prints at most: the one in front and the one arriving / leaving
    this.hero = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mk(S.heroVS, S.heroFS, {
      uEV: u.uEV, uTime: u.uTime, tBgA: v(photos.blank.bg), tFgA: v(photos.blank.fg), tAuxA: v(photos.blank.aux), tBgB: v(photos.blank.bg), tFgB: v(photos.blank.fg), tAuxB: v(photos.blank.aux),
      uAsp: v(new THREE.Vector4(.75, .75, .75, 1)), uSize: v(new THREE.Vector2(3, 4)), uK: v(0), uOpen: v(0), uReady: v(0), uLit: v(1), uSnow: v(1), uGlare: v(0), uV: v(new THREE.Vector2()), uLamp: v(new THREE.Vector4(.7, .8, 0, 0)), uFaceA: v(new THREE.Vector3()), uFaceB: v(new THREE.Vector3()), uTintB: v(new THREE.Color()) }, { transparent: true }))
      m.matrixAutoUpdate = false; m.frustumCulled = false; m.renderOrder = 3; m.visible = false; this.scene.add(m); return m })
    const cnt = { low: 260, med: 520, high: 900 }[ctx.tier] || 520, r = new Float32Array(cnt * 4); for (let i = 0; i < r.length; i++) r[i] = mod(Math.sin(i * 127.1 + 3.7) * 43758.5453, 1)
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cnt * 3), 3)); sg.setAttribute('aR', new THREE.BufferAttribute(r, 4))
    const sn = new THREE.Points(sg, mk(S.snowVS, S.snowFS, { ...pick('uTime', 'uPx', 'uFloor', 'uMaxPx', 'uBox', 'uOn', 'uEV'), uHeroTint: u.uTint }, add)); sn.frustumCulled = false; sn.renderOrder = 6; this.scene.add(sn)
    this.slots = Array.from({ length: N }, () => ({ d: 0, i: 0, mat: new THREE.Matrix4(), w: 3, h: 4 }))
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1); this._c = new THREE.Color(); this._k = [0, 0, 0, 0, 0]
    this.size = photos.meta.map(m => m.asp > 1 ? [3.42, 3.42 / m.asp] : [4 * m.asp, 4])
  }
  filmTex() { // edge print on the film rebate
    const c = document.createElement('canvas'); c.width = 1024; c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 64); g.fillStyle = '#fff'; g.textBaseline = 'middle'
    const row = (y, t, n) => { g.font = '20px Bungee, sans-serif'; g.fillText(t, 24, y); g.fillText(n, 620, y); g.beginPath(); g.moveTo(700, y - 8); g.lineTo(716, y); g.lineTo(700, y + 8); g.fill(); for (let i = 0; i < 12; i++) if ([1, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 1][i]) g.fillRect(800 + i * 12, y - 9, 7, 18) }
    row(17, 'WEI YU  NIGHT CHROME 5000K', '24'); row(49, 'WEI YU  NIGHT CHROME 5000K', '25A')
    const t = this._film = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; this._filmRow = row; this._filmCv = c; return t
  }
  /** hero rect in css px -> camera */
  layout(w, h, r) {
    const wide = this.wide = w / h > 1.05, cam = this.camera; cam.fov = wide ? 30 : 34; cam.aspect = w / h
    const hh = 4 + 2 * M, ww = 3 + 2 * M, unit = Math.min(r.h / hh, r.w / ww) // px per world unit on the hero plane
    this.dist = h / unit / 2 / Math.tan(cam.fov * Math.PI / 360); this.unit = unit
    cam.setViewOffset(w, h, w / 2 - r.x, h / 2 - r.y, w, h); cam.updateProjectionMatrix()
    const D = 40, bh = 2 * D * Math.tan(cam.fov * Math.PI / 360) * 1.7; this.back.position.set(0, 0, -D); this.back.scale.set(bh * Math.max(1, w / h) * 1.15, bh, 1); this.u.uWide.value = Math.max(1, w / h) * 1.15
    this.u.uFloor.value = -2.42; this.arch = wide ? ARCH.wide : ARCH.tall
    this.u.uBox.value.set(wide ? 24 : 13, wide ? 10 : 15, 16)
  }
  key(d0) { const A = this.arch[d0 < 0 ? 1 : 0], O = this.arch[d0 < 0 ? 0 : 1], ad = Math.min(5, Math.abs(d0)), i = Math.min(4, Math.floor(ad)), t = ad - i, a = i ? A[i - 1] : O[1], b = A[i], c = A[i + 1], d = A[Math.min(5, i + 2)]; for (let k = 0; k < 5; k++) this._k[k] = cr(a[k], b[k], c[k], d[k], t); return this._k }
  /** everything for one frame. o = {s, shift, k, vel, look:{x,y}, lamp:{x,y,p,sway}, open, lights, time, snow, still} */
  update(o) {
    const u = this.u, n = this.n, near = Math.round(o.s); u.uTime.value = o.time; u.uOn.value = o.on
    u.uPx.value = o.bufH / (2 * Math.tan(this.camera.fov * Math.PI / 360)); u.uMaxPx.value = o.bufH * .03
    const cam = this.camera; cam.position.set(o.look.x * .75, .12 + o.look.y * .4, this.dist * (1 + (1 - o.arrive) * .16)); cam.lookAt(0, 0, 0)
    const cur = this.ph.meta[mod(near + (o.k > .5 ? o.shift : 0), n)].tint; u.uTint.value.lerp(cur, o.still ? 1 : .06)
    for (let j = 0; j < N; j++) {
      const sl = this.slots[j], idx = near + j - HALF, d = idx - o.s, ad = Math.min(5, Math.abs(d)), k = this.key(d)
      const A = mod(idx, n), B = mod(idx + o.shift, n), kk = o.k, e = kk * kk * (3 - 2 * kk), sA = this.size[A], sB = this.size[B]
      const w = sl.w = sA[0] + (sB[0] - sA[0]) * e, h = sl.h = sA[1] + (sB[1] - sA[1]) * e
      const sway = o.still ? 0 : Math.sin(o.time * .7 + A * 2.1) * .012 * Math.min(1, ad), y = k[1] + (1 - o.arrive) * (1.2 + ad) * .8
      this._e.set(o.still ? 0 : -Math.abs(o.vel) * .012, k[3] + o.look.x * .10 * Math.max(0, 1 - ad), -o.vel * .035 + sway); this._q.setFromEuler(this._e)
      sl.mat.compose(this._p.set(k[0], y, k[2]), this._q, this._s); sl.d = d; sl.i = A; sl.b = B
      this.mats.array.set(sl.mat.elements, j * 16)
      const strike = o.lights(ad, j), lit = Math.max(0, k[4] + (ad > .02 ? Math.min(1, ad * 2) * o.wake * .42 * (1 - ad / 5) : 0)) * strike, fade = Math.min(1, Math.max(0, (4.9 - ad) * 1.6))
      this.aGeo.setXYZW(j, w, h, lit, fade); this.aCell.setXYZ(j, A, B, kk > 0 ? kk : 0)
      const c = this._c.copy(this.ph.meta[A].tint); if (kk > 0) c.lerp(this.ph.meta[B].tint, e); this.aTint.setXYZ(j, c.r, c.g, c.b); sl.lit = lit
    }
    this.mats.needsUpdate = this.aGeo.needsUpdate = this.aCell.needsUpdate = this.aTint.needsUpdate = true
    // heroes: the two prints nearest to the front
    const side = o.s >= near ? 1 : -1
    for (let q = 0; q < 2; q++) {
      const m = this.hero[q], sl = this.slots[HALF + (q ? side : 0)], ad = Math.abs(sl.d), set = this.ph.get(sl.i), U = m.material.uniforms
      const B0 = this.ph.blank; U.tBgB.value = B0.bg; U.tFgB.value = B0.fg; U.tAuxB.value = B0.aux // never keep a disposed texture bound: three would silently upload it again
      if (!set || ad > .97 || (q && o.k > 0)) { m.visible = false; U.tBgA.value = B0.bg; U.tFgA.value = B0.fg; U.tAuxA.value = B0.aux; continue }
      m.visible = true; m.matrix.copy(sl.mat); this._m.makeTranslation(0, 0, DEEP / 2 + .004); m.matrix.multiply(this._m); m.matrixWorldNeedsUpdate = true
      const age = o.still ? 1 : Math.min(1, (performance.now() - set.born) / 450), op = Math.max(0, 1 - ad * 2.4), open = op * op * (3 - 2 * op) * o.open * age
      const setB = o.k > 0 ? this.ph.get(sl.b) : null, k = setB ? o.k : 0
      U.tBgA.value = set.bg; U.tFgA.value = set.fg; U.tAuxA.value = set.aux; U.uFaceA.value.copy(this.ph.meta[sl.i].face)
      if (setB) { U.tBgB.value = setB.bg; U.tFgB.value = setB.fg; U.tAuxB.value = setB.aux; U.uFaceB.value.copy(this.ph.meta[sl.b].face); U.uTintB.value.copy(this.ph.meta[sl.b].tint) }
      U.uAsp.value.set(this.ph.meta[sl.i].asp, this.ph.meta[sl.b].asp, sl.w / sl.h, 1 + .045 * open); U.uSize.value.set(sl.w, sl.h); U.uK.value = k; U.uOpen.value = open; U.uReady.value = Math.min(1, (1 - ad) * 3) * age; U.uLit.value = sl.lit
      U.uV.value.set(o.look.x, o.look.y); U.uLamp.value.set(o.lamp.x, o.lamp.y, o.lamp.p, o.lamp.sway); U.uSnow.value = o.snow; U.uGlare.value = o.look.x * -.5 + .1
    }
  }
  /** drop every photo reference (main.js still draws this scene once in the frame that closes it) */
  blank() { const B = this.ph.blank; for (const m of this.hero) { m.visible = false; const U = m.material.uniforms; U.tBgA.value = U.tBgB.value = B.bg; U.tFgA.value = U.tFgB.value = B.fg; U.tAuxA.value = U.tAuxB.value = B.aux } }
  /** css-px pointer -> {slot offset, u, v} of the print under it, front first */
  hit(nx, ny) {
    const R = this._ray ||= new THREE.Raycaster(), inv = this._inv ||= new THREE.Matrix4(), o = this._o ||= new THREE.Vector3(), d = this._d ||= new THREE.Vector3()
    // the view offset is baked into the projection matrix, so NDC works as is
    this.camera.updateMatrixWorld(); o.set(nx, ny, .5).unproject(this.camera); const eye = this.camera.position; d.copy(o).sub(eye).normalize()
    let best = null
    for (const sl of this.slots) { if (Math.abs(sl.d) > 3.5) continue; inv.copy(sl.mat).invert(); const a = R.ray.origin.copy(eye).applyMatrix4(inv), b = R.ray.direction.copy(d).transformDirection(inv); if (b.z >= 0) continue
      const t = -a.z / b.z, x = a.x + b.x * t, y = a.y + b.y * t, hx = sl.w / 2 + M, hy = sl.h / 2 + M; if (Math.abs(x) < hx && Math.abs(y) < hy && (!best || t < best.t)) best = { t, d: sl.d, u: x / sl.w + .5, v: y / sl.h + .5 } }
    return best
  }
  /** pointer -> photo uv on the hero plane, unclamped */
  uv(nx, ny, out) { const o = this._o ||= new THREE.Vector3(), e = this.camera.position; o.set(nx, ny, .5).unproject(this.camera).sub(e); const t = -e.z / o.z, sl = this.slots[HALF]; out.x = (e.x + o.x * t) / sl.w + .5; out.y = (e.y + o.y * t) / sl.h + .5; return out }
}
function merge(a, b) { const g = new THREE.BufferGeometry(), na = a.attributes.position.count; for (const k of ['position', 'uv']) { const A = a.attributes[k], B = b.attributes[k], f = new Float32Array(A.array.length + B.array.length); f.set(A.array); f.set(B.array, A.array.length); g.setAttribute(k, new THREE.BufferAttribute(f, A.itemSize)) } g.setIndex([...a.index.array, ...[...b.index.array].map(i => i + na)]); return g }
