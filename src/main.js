// ENGINE. Owns renderer, clock, camera, post, input. Modules own everything you see.
import * as THREE from 'three'
import { ACT, power, igniteFront, flash, clamp, lerp } from './show.js'
import { showCamera, fovFor, HOME, BOARDS } from './layout.js'
import { Post } from './post.js'

const Q = new URLSearchParams(location.search)
const canvas = document.getElementById('gl')
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches && !Q.has('motion')
const mobile = /iPhone|iPad|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && innerWidth < 1100)
let tier = Q.get('q') || (mobile ? ((navigator.hardwareConcurrency || 4) <= 4 && /Android/i.test(navigator.userAgent) ? 'low' : 'med') : 'high')
const maxDpr = Q.has('dpr') ? +Q.get('dpr') : { low: 1.25, med: 1.75, high: 2 }[tier]

THREE.ColorManagement.enabled = true
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false })
renderer.toneMapping = THREE.NoToneMapping // post does tone mapping; all shaders output LINEAR HDR
renderer.outputColorSpace = THREE.LinearSRGBColorSpace
renderer.setClearColor(0x04030f, 1)

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(58, 1, .1, 900)
const v = x => ({ value: x })
/** Share these OBJECTS (not values) in your ShaderMaterials: uniforms:{ uT: ctx.u.uT, ... } */
const u = {
  uT: v(0),        // show time in s (== bars). frozen at 128 in encore
  uTime: v(0),     // free-running seconds, for idle motion
  uBeat: v(0),     // 1 on every downbeat (each bar) decaying to 0
  uPower: v(0),    // city power 0..1.35
  uIgnite: v(20),  // things with world z > uIgnite are lit (act 2 wave)
  uFlash: v(0),
  uRes: v(new THREE.Vector2(1, 1)), // drawing buffer px
  uPx: v(1000),    // px size of 1 world unit at distance 1: gl_PointSize = worldSize * uPx / -mvPosition.z
}
const handlers = {}
const bus = { on: (e, f) => ((handlers[e] ||= []).push(f), bus), emit: (e, d) => { for (const f of handlers[e] || []) try { f(d) } catch (err) { console.error(e, err) } } }
let seed = 7; const rng = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }

const state = {
  mode: 'lobby',  // 'lobby' (ticket) | 'show' | 'encore'
  t: 0, dt: 0, time: 0, encore: 0, // encore = seconds since encore began
  power: 0, beat: 0, reduced,
  look: new THREE.Vector2(),     // smoothed look-around offset -1..1 from drag / gyro / mouse
  pointer: new THREE.Vector2(),  // NDC of last pointer
  aspect: 1, w: 1, h: 1, dpr: 1,
}
const loader = new THREE.TextureLoader()
const ctx = {
  THREE, renderer, scene, camera, u, bus, state, tier, mobile, reduced, rng, Q,
  modules: {}, audio: null, // audio.js fills ctx.audio
  /** promise of a photo texture. kind: file suffix, see public/photos/manifest.json */
  tex: (url, srgb = true) => loader.loadAsync(url).then(t => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; return t }),
  photos: null, // manifest.json, loaded below
  base: import.meta.env.BASE_URL,
  startShow, startEncore, seek,
}
window.__ctx = ctx
const post = new Post(renderer, u, tier); ctx.post = post

function resize() {
  const w = innerWidth, h = innerHeight
  state.w = w; state.h = h; state.aspect = w / h
  const d = state.dpr = Math.min(devicePixelRatio || 1, maxDpr) * dprScale
  renderer.setPixelRatio(d); renderer.setSize(w, h, false)
  const W = Math.floor(w * d), H = Math.floor(h * d); u.uRes.value.set(W, H); post.setSize(W, H)
  camera.aspect = w / h; camera.fov = fovFor(w / h); camera.updateProjectionMatrix()
  u.uPx.value = H / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)))
  bus.emit('resize', state)
}
let dprScale = 1
addEventListener('resize', resize)

// ---- clock: audio is master when available --------------------------------------
let base = 0, frozen = Q.has('freeze'), encoreAt = 0
const now = () => performance.now() / 1000
function clock() {
  if (frozen) return base
  if (ctx.audio?.showTime) { const a = ctx.audio.showTime(); if (a != null) return a }
  return now() - base
}
function startShow(from = 0) { state.mode = 'show'; state.t = from; base = now() - from; ctx.audio?.playShow?.(from); bus.emit('mode', 'show') }
function startEncore() { state.mode = 'encore'; state.t = ACT.end; encoreAt = state.time; bus.emit('mode', 'encore') }
function seek(t) { frozen = true; base = t; state.mode = t >= ACT.end ? 'encore' : 'show'; state.t = t; bus.emit('mode', state.mode) }

// ---- input -----------------------------------------------------------------------
const target = new THREE.Vector2(), drag = { on: false, x: 0, y: 0, moved: 0, t: 0 }
canvas.addEventListener('pointerdown', e => { drag.on = true; drag.x = e.clientX; drag.y = e.clientY; drag.moved = 0; drag.t = e.timeStamp; setPtr(e); bus.emit('pointerdown', { x: state.pointer.x, y: state.pointer.y, e }) })
addEventListener('pointermove', e => { setPtr(e)
  if (drag.on) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy); target.x = clamp(target.x - dx / state.w * 2.2, -1, 1); target.y = clamp(target.y + dy / state.h * 2.2, -1, 1) }
  else if (e.pointerType === 'mouse') target.set((e.clientX / state.w * 2 - 1) * .5, -(e.clientY / state.h * 2 - 1) * .5)
  bus.emit('pointermove', { x: state.pointer.x, y: state.pointer.y, down: drag.on, e }) })
const upEv = e => { if (!drag.on) return; drag.on = false; bus.emit('pointerup', { x: state.pointer.x, y: state.pointer.y, e }); if (drag.moved < 14 && e.timeStamp - drag.t < 700) bus.emit('tap', { x: state.pointer.x, y: state.pointer.y, e }) }
addEventListener('pointerup', upEv); addEventListener('pointercancel', () => { drag.on = false })
const setPtr = e => state.pointer.set(e.clientX / state.w * 2 - 1, -(e.clientY / state.h * 2 - 1))
/** call from inside a user gesture (ticket tear) */
ctx.enableGyro = async () => { try {
  const D = window.DeviceOrientationEvent; if (!D) return
  if (D.requestPermission && await D.requestPermission() !== 'granted') return
  let g0 = null
  addEventListener('deviceorientation', e => { if (e.gamma == null || drag.on) return; g0 ||= { b: e.beta, g: e.gamma }
    g0.b += (e.beta - g0.b) * .004; g0.g += (e.gamma - g0.g) * .004
    target.set(clamp((e.gamma - g0.g) / 24, -1, 1), clamp(-(e.beta - g0.b) / 24, -1, 1)) })
} catch {} }

// ---- frame -----------------------------------------------------------------------
const pos = new THREE.Vector3(), look = new THREE.Vector3(), right = new THREE.Vector3()
let last = now(), slow = 0, fast = 0, avg = 16
function placeCamera() {
  if (state.mode === 'encore') {
    const s = state.time * .05; pos.copy(HOME.pos); look.copy(HOME.look)
    pos.x += Math.sin(s) * 7 + state.look.x * 26; pos.y += 1.5 + Math.sin(s * 1.7) + Math.max(0, state.look.y) * 16
    look.x += state.look.x * -6; look.y += state.look.y * 22
  } else {
    showCamera(state.t, state.aspect, pos, look)
    // parallax look-around: translate the eye, keep the target => naked-eye 3D works
    right.subVectors(look, pos).cross(camera.up).normalize()
    const k = state.t > ACT.drop ? 10 : 2.6
    pos.addScaledVector(right, state.look.x * k); pos.y += state.look.y * k * .5
  }
  camera.position.copy(pos); camera.lookAt(look)
  // handheld breathing + downbeat nudge
  if (!reduced) { const a = state.time; camera.rotateZ(Math.sin(a * .31) * .006 + (state.mode === 'show' && state.t > ACT.drop && state.t < ACT.landing ? state.beat * .004 : 0)) }
  camera.updateMatrixWorld()
}
function frame() {
  const n = now(); let dt = Math.min(.1, n - last); last = n
  if (!frozen) { state.time += dt; governor(dt * 1000) } else state.time = base + 100
  state.dt = dt
  if (state.mode === 'show') { state.t = Math.max(0, clock()); if (state.t >= ACT.end && !frozen) startEncore() }
  if (state.mode === 'encore') { state.t = ACT.end; state.encore = state.time - encoreAt }
  const t = state.t, bt = state.mode === 'encore' ? (ctx.audio?.encoreTime?.() ?? state.time) : t
  state.beat = state.mode === 'lobby' ? 0 : Math.exp(-(bt % 1) * 4.5)
  state.power = state.mode === 'encore' ? 1 : state.mode === 'lobby' ? 0 : power(t)
  u.uT.value = t; u.uTime.value = state.time; u.uBeat.value = state.beat; u.uPower.value = state.power
  u.uIgnite.value = igniteFront(t); u.uFlash.value = state.mode === 'show' ? flash(t) * (reduced ? .25 : 1) : 0
  state.look.lerp(target, 1 - Math.exp(-dt * 5)); if (!drag.on && state.mode === 'show') target.multiplyScalar(1 - dt * .4)
  placeCamera()
  post.u.uCA.value = reduced ? 0 : .0018 + u.uFlash.value * .03 + (state.mode === 'show' && t > ACT.drop ? state.beat * .0015 : 0)
  // an "exclusive" module (ticket lobby, gallery) replaces the city while active: {active, scene, camera}
  let S = scene, C = camera
  for (const k in ctx.modules) { const m = ctx.modules[k]; if (m.exclusive && m.active) { S = m.scene; C = m.camera } }
  const city = S === scene; state.cityVisible = city
  for (const k in ctx.modules) { const m = ctx.modules[k]; if (m.world && !city) continue; try { m.update?.(state) } catch (e) { if (!m._err) { m._err = 1; console.error('update ' + k, e) } } }
  post.render(S, C)
}
// Frame-rate governor with hysteresis: step resolution down when slow; only step up once.
let ups = 0
function governor(ms) {
  if (ms > 90) return; avg += (ms - avg) * .05
  if (avg > 24) { if (++slow > 50 && dprScale > .55) { dprScale *= .85; slow = 0; avg = 17; resize() } } else slow = 0
  if (avg < 12 && dprScale < 1 && ups < 1) { if (++fast > 400) { dprScale = Math.min(1, dprScale * 1.12); ups++; fast = 0; resize() } } else fast = 0
}

// ---- boot ------------------------------------------------------------------------
const MODULES = {
  city: () => import('./city.js'), boards: () => import('./boards.js'), sky: () => import('./sky.js'),
  ticket: () => import('./ticket.js'), gallery: () => import('./gallery.js'), audio: () => import('./audio.js'), ui: () => import('./ui.js'),
}
const only = Q.get('only')?.split(',')
async function boot() {
  resize()
  ctx.photos = await fetch(ctx.base + 'photos/manifest.json').then(r => r.json()).catch(() => null)
  const names = Object.keys(MODULES).filter(k => !only || only.includes(k))
  let done = 0
  const load = async k => { try { const m = await MODULES[k](); const inst = await m.create(ctx); if (inst) { inst.name = k; ctx.modules[k] = inst; if (inst.group) scene.add(inst.group) } } catch (e) { console.error('[module ' + k + ']', e) } bus.emit('progress', ++done / names.length) }
  // ui + audio + ticket first so something is on screen fast
  await Promise.all(names.filter(k => ['ui', 'audio', 'ticket'].includes(k)).map(load))
  if (!Q.has('t') && !Q.has('mode')) { bus.emit('mode', 'lobby') }
  renderer.setAnimationLoop(frame)
  for (const k of names.filter(k => !['ui', 'audio', 'ticket'].includes(k))) await load(k)
  // precompile everything so the first show frames do not hitch
  try { showCamera(30, state.aspect, pos, look); await renderer.compileAsync(scene, camera) } catch {}
  ctx.ready = true; bus.emit('ready')
  if (Q.has('t')) { const t = +Q.get('t'); frozen ? seek(t) : startShow(t) }
  if (Q.get('mode') === 'encore') { frozen = false; startEncore() }
  requestAnimationFrame(() => requestAnimationFrame(() => { window.__ready = true }))
}
document.addEventListener('visibilitychange', () => { document.hidden ? ctx.audio?.suspend?.() : ctx.audio?.resume?.(); if (!document.hidden) last = now() })
boot()
