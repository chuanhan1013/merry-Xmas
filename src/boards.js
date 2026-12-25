// 15 naked-eye-3D billboards. Far away: one merged quad sampling a thumbnail atlas. Current ±1: full stack
// (parallax box window + frame-breaking relief cut-out + fx plate + instanced gag). See boards/*.js
import * as THREE from 'three'
import { BOARDS, ACT, clamp, smooth } from './show.js'
import { CFG } from './boards/config.js'
import { Assets, stripAtlas, maps, win, HOUSE, STRIP_H } from './boards/assets.js'
import { buildStatic, quads, gagGeometry } from './boards/build.js'
import * as S from './boards/shaders.js'

const N = BOARDS.length, C = h => new THREE.Color(h)
const back = k => { const c = 1.9; k = clamp(k); return 1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2 }
const ignAt = z => ACT.ignite + 14 * Math.pow(clamp((10 - z) / 420), 1 / 1.6) // inverse of show.igniteFront
const hash = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s) }

export async function create(ctx) {
  const { u, tier } = ctx, low = tier === 'low', group = new THREE.Group(); group.name = 'boards'
  const A = new Assets(ctx)
  const [strip] = await Promise.all([stripAtlas(ctx), A.thumbs()])

  // ---- shared per-board uniforms -------------------------------------------------
  const base = BOARDS.map(b => new THREE.Matrix4().compose(b.pos, b.quat, new THREE.Vector3(1, 1, 1)))
  const M = [...base.map(m => m.clone()), ...base.map(m => m.clone())]
  const uM = { value: M }, uOn = { value: new Array(N).fill(0) }, uOnS = { value: new Array(N).fill(0) }, uHide = { value: new Array(N).fill(0) }
  const uTints = { value: BOARDS.map(b => { const c = C(CFG[b.id].tint); return new THREE.Vector3(c.r, c.g, c.b) }) }
  const uCrt = { value: new THREE.Vector2(1, 1) }, uClock = { value: 0 }, uChorus = { value: 0 }
  const mat = (s, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: s.vs, fragmentShader: s.fs, uniforms, toneMapped: false, ...o })
  const PRE = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }
  const add = (g, m, order = 0) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; o.matrixAutoUpdate = false; group.add(o); return o }

  const st = buildStatic(low)
  add(st.frame, mat(S.FRAME, { uM, uOn, uTints, uClock, uTime: u.uTime }))
  const uHero = { value: new THREE.Vector2(-9, -9) }
  add(st.bulbs, mat(S.BULB, { uM, uOn, uTints, uClock, uHero }))
  const cells = BOARDS.map(b => { const { ww, hh } = win(b), k = Math.min(320 / (2 * ww), 428 / (2 * hh)); return new THREE.Vector4(b.i % 5 * 320, (b.i / 5 | 0) * 428, 2 * ww * k, 2 * hh * k) })
  add(quads(b => { const w = win(b); return [w.ww * 2, w.hh * 2, 0, 0] }, () => [0, 0, 1, 1]), mat(S.FAR, { uM, uOn: uOnS, uTints, uHide, tA: { value: A.atlas }, uCells: { value: cells }, uChorus, uClock, uTime: u.uTime, uCrt }))
  const uTyp = { value: new THREE.Vector4(-9, 2, -9, 2) }
  add(quads(b => [b.w, STRIP_H, -b.h / 2 - .32 - STRIP_H / 2, .14], b => strip.uv[b.i]), mat(S.STRIP, { uM, uOn: uOnS, uTints, uTyp, tS: { value: strip.tex }, uTime: u.uTime }))
  { // light spilled on the wet street
    const g = quads(() => [1, 1, 0, 0], () => [0, 0, 1, 1]), p = g.attributes.position
    for (const b of BOARDS) for (let k = 0; k < 4; k++) { const o = b.i * 4 + k, x = p.getX(o), y = p.getY(o); p.setXYZ(o, b.pos.x + b.normal.x * 5 + x * b.w * 1.9, .05, b.pos.z + b.normal.z * 6 - y * 20) }
    add(g, mat(S.SPILL, { uOn: uOnS, uTints }, { ...PRE, side: THREE.DoubleSide }), -2)
  }

  // ---- hero slots ---------------------------------------------------------------
  const plane = new THREE.PlaneGeometry(1, 1, low ? 28 : 44, low ? 38 : 60), quad = new THREE.PlaneGeometry(1, 1), gag = gagGeometry(low ? 70 : tier === 'high' ? 190 : 130, ctx.rng)
  const v = value => ({ value })
  const slots = [0, 1].map(() => {
    const s = {
      uKind: v(0), uR: v(0), uS: v(0), uDur: v(4), uAB: v(new THREE.Vector4()), uWH: v(new THREE.Vector2()), uCrt, uTint: v(new THREE.Vector3()), uAcc: v(new THREE.Vector3()), uBoard: v(0), uStrobe: v(ctx.reduced ? .2 : 1), uDuo: v(0), uGain: v(1), uGainF: v(1), uTime: u.uTime, uBeat: u.uBeat,
      uBars: v(new THREE.Vector4()), uOver: v(0), uPin: v(new THREE.Vector2()), uBarM: v(new THREE.Vector2()), uBarOn: v(1), tBg: v(null), tFg: v(null), tBk: v(null), uBg: v(new THREE.Vector4()), uFg: v(new THREE.Vector4()), uClip: v(new THREE.Vector4()), uD: v(0), uRel: v(.45), uRelF: v(.5), uPop: v(0), uBlur: v(0), uTexW: v(960), uFace: v(new THREE.Vector3()),
    }
    const g = new THREE.Group(); g.matrixAutoUpdate = false; g.visible = false; group.add(g)
    const mk = (geo, m, order) => { const o = new THREE.Mesh(geo, m); o.frustumCulled = false; o.renderOrder = order; g.add(o); return o }
    const w = mk(quad.clone(), mat(S.WINDOW, s), 0), fx = mk(quad.clone(), mat(S.FX, s, PRE), 10)
    mk(plane, mat(S.CUT, s, { transparent: true, side: THREE.DoubleSide }), 11); mk(gag, mat(S.GAG, s, { ...PRE, side: THREE.DoubleSide }), 12)
    const setQuad = (o, x, y, z) => { const p = o.geometry.attributes.position; for (let k = 0; k < 4; k++) p.setXYZ(k, (k % 2 ? 1 : -1) * x, (k < 2 ? 1 : -1) * y, z); p.needsUpdate = true }
    return { u: s, g, i: -1, w, fx, setQuad }
  })
  function assign(sl, i) {
    const b = BOARDS[i], c = CFG[b.id], man = A.man[b.id], m = maps(b, man), { ww, hh } = win(b), s = sl.u, e = A.list[i], P = ([x, y], q) => [q[0] + x * q[2], q[1] - y * q[3]]
    sl.i = i; sl.b = b; sl.c = c
    s.uKind.value = c.k; s.uDur.value = b.dur; s.uWH.value.set(ww, hh); s.uTint.value.copy(uTints.value[i]); { const a = C(c.acc); s.uAcc.value.set(a.r, a.g, a.b) }
    const a = P(c.a, c.aFg ? m.fg : m.bg), d = P(c.b, c.bFg ? m.fg : m.bg), f = P(man.face, m.fg); s.uAB.value.set(...a, ...d)
    s.uFace.value.set(f[0], f[1], man.face[2] * m.fg[2] * 1.35)
    s.uBars.value.fromArray(c.bars); s.uOver.value = c.over; s.uPin.value.set(c.pin ? P([0, c.pin], m.fg)[1] : -hh, c.pin ? 3.2 : 4.6); s.uBarM.value.set(...(c.barM || [0, 0])); s.uGain.value = c.gain || 1; s.uGainF.value = c.fgain || c.gain || 1; s.uRel.value = c.rel ?? .45; s.uRelF.value = c.relF ?? .5
    s.uBg.value.fromArray(m.bg); s.uFg.value.fromArray(m.fg); s.uClip.value.set(+c.clip.includes('L'), +c.clip.includes('R'), +c.clip.includes('B'), 0)
    s.tBg.value = e.tex.bg; s.tFg.value = e.tex.fg; s.tBk.value = e.bake; s.uTexW.value = man.w
    sl.setQuad(sl.w, ww + .06, hh + .06, 0); sl.setQuad(sl.fx, ww + HOUSE + 1.1, hh + HOUSE + 1.1, .32)
  }

  // ---- choreography: everything below is a pure function of t ---------------------
  const _r = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3()
  function headPose(i, t) {
    const b = BOARDS[i], s = t - b.t0, k = CFG[b.id].k; let rz = 0, sc = 1, x = 0, y = 0
    if (k === 0) { // the frame admits it was crooked: clunk, overshoot, settle
      const a = s - .95; if (a > 0) { const e = 1 - Math.exp(-a * 5.2) * Math.cos(a * 11); rz = .45 * e; sc = 1 - .17 * Math.min(1, e); y = .25 * e; x = .22 * e }
    } else if (k === 10) { const a = s; if (a > 0 && a < 1.2) { const d = Math.exp(-a * 5) * (ctx.reduced ? .15 : 1); x = Math.sin(a * 71) * .16 * d; y = Math.sin(a * 57 + 1) * .12 * d; rz = Math.sin(a * 63) * .014 * d } }
    if (rz || x || y || sc !== 1) { _r.compose(_p.set(x, y, 0), _q.setFromEuler(_e.set(0, 0, rz)), _s.setScalar(sc)); M[15 + i].multiplyMatrices(base[i], _r) } else M[15 + i].copy(base[i])
  }
  // little live sound cues on top of the score (skipped when scrubbing)
  const at = (id, d) => BOARDS.find(b => b.id === id).t0 + d
  const CUES = [[at('tilt', .97), 'click', .7], [at('street', 0), 'click', .4], [at('pika', 0), 'crackle', .6], [at('midosuji', .1), 'sparkle', .5], [at('owl', .1), 'whoosh', .4], [at('bowser', 0), 'boom', .35], [at('menu', .05), 'crackle', .3], [at('selfie', .12), 'shutter', .8], [at('glico', .05), 'sparkle', .5]]
  let prev = 0
  function cues(state) { const t = state.t; if (state.mode === 'show' && t > prev && t - prev < .3) for (const c of CUES) if (c[0] > prev && c[0] <= t) ctx.audio?.sfx?.(c[1], { gain: c[2] }); prev = t }
  const heroOK = i => i >= 0 && i < N && A.list[i].state === 3
  function update(state) {
    const t = state.t, enc = state.mode === 'encore'; cues(state)
    // power: screens collapse like a CRT, bulbs just die
    for (let i = 0; i < N; i++) {
      let on = 1
      if (!enc && t < ACT.boulevard) { const a = t - ignAt(BOARDS[i].pos.z); on = a < 0 ? 0 : a < .55 ? (hash(Math.floor(a * 26) + i * 7) < .35 + a ? 1.25 : .08) : 1 + .5 * Math.exp(-(a - .55) * 3) }
      uOn.value[i] = on * (enc ? 1 : t < ACT.boulevard ? 1 : Math.min(1.25, state.power))
      uOnS.value[i] = !enc && t >= ACT.blackout + .5 && t < ACT.drop ? 0 : on * (t >= ACT.drop && !enc ? 1 + .25 * Math.exp(-(t - ACT.drop) * 2) : 1)
    }
    let cx = 1, cy = 1
    if (!enc && t >= ACT.blackout && t < ACT.drop) { const a = t - ACT.blackout; cx = 1 - smooth(.02, .2, a) * .994; cy = 1 - smooth(.2, .46, a) }
    else if (!enc && t >= ACT.drop && t < ACT.drop + .4) { const a = t - ACT.drop; cy = smooth(0, .08, a); cx = .006 + .994 * smooth(.06, .24, a) }
    uCrt.value.set(cx, cy)
    uClock.value = enc ? state.time : t; uChorus.value = enc || t >= ACT.drop + 1 ? 1 : 0

    // which boards are "now"
    let i = -1; if (!enc && t < ACT.drones) { if (t >= ACT.blackout) i = N - 1; else if (t >= 20.5) { i = 0; while (t >= BOARDS[i].t1) i++ } }
    const pre = enc ? -9 : i < 0 ? 0 : i
    for (let k = 0; k < N; k++) { if (k >= pre && k <= pre + 2) A.want(k); else if (k !== pre - 1 || enc) A.drop(k) }
    A.step()
    uHide.value.fill(0); uHero.value.set(i, i + 1); uTyp.value.set(-9, 2, -9, 2)
    for (let k = 0; k < N; k++) headPose(k, enc ? -9 : t)
    for (let k = 0; k < 2; k++) {
      const n = i < 0 ? -1 : (i % 2 === k ? i : i + 1), sl = slots[k]
      if (n >= 0 && n < N) { const s = t - BOARDS[n].t0, r = s < -.95 ? 2 : s < -.3 ? 0 : s < .35 ? (s + .3) / .65 * 1.1 : 2; if (k) uTyp.value.z = n, uTyp.value.w = r; else uTyp.value.x = n, uTyp.value.y = r }
      if (!heroOK(n)) { sl.g.visible = false; continue }
      if (sl.i !== n || sl.u.tBg.value !== A.list[n].tex.bg) assign(sl, n)
      const s = t - sl.b.t0, long = sl.b.dur > 2, q = sl.u
      sl.g.visible = true; uHide.value[n] = 1; sl.g.matrix.copy(M[15 + n]); sl.g.matrixWorldNeedsUpdate = true
      q.uS.value = s; q.uR.value = clamp((s + .2) / (long ? .95 : .62)); q.uDuo.value = smooth(-1.25, -.75, s)
      const pop = s < 0 ? 0 : back(s / .62), glow = cx * cy
      q.uPop.value = sl.c.pop * pop * (cx < .9 ? 0 : 1) * (state.reduced ? .8 : 1); q.uD.value = .02 + sl.c.D * smooth(-.25, .45, s)
      q.uBarOn.value = 1; q.uBoard.value = uOnS.value[n] * (glow > 0 ? 1 : 0)
      const gr = sl.c.fg.grow; if (gr) { // the runner is on leave: Wei Yu steps up into the empty spot
        const g = back((s - gr[0]) / .6) * (s > gr[0] ? 1 : 0), m = maps(sl.b, A.man[sl.b.id], g || 1e-6), f = A.man[sl.b.id].face; q.uFg.value.fromArray(m.fg)
        q.uFace.value.set(m.fg[0] + f[0] * m.fg[2], m.fg[1] - f[1] * m.fg[3], f[2] * m.fg[2] * 1.35) }
      q.uBlur.value = sl.c.k === 13 ? 5 * (1 - smooth(-.25, .42, s)) + (s < .42 ? Math.sin(clamp((s - .1) / .32) * Math.PI) * .8 : 0) : 0
    }
  }

  // ---- loading: first boards before "ready", the rest quietly in the lobby --------
  const prep = async i => { for (let n = 0; n < 4; n++) try { return await A.prepare(i) } catch (e) { if (n === 3) console.warn('board', BOARDS[i].id, e.message); await new Promise(r => setTimeout(r, 400 * 3 ** n)) } }
  await Promise.all([0, 1, 2].map(prep))
  const rest = (async () => { for (let i = 3; i < N; i++) { await prep(i); await new Promise(r => setTimeout(r, 0)) } })()
  if (ctx.Q.has('freeze')) await rest
  ctx.renderer.initTexture(strip.tex); ctx.renderer.initTexture(A.atlas); for (let i = 0; i < 3; i++) A.want(i)
  return { group, world: true, update, assets: A, busy: () => A.up.length || A.list.some(e => e.state === 1 || e.state === 2) }
}
