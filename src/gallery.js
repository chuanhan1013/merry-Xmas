// 「看板相簿」: exclusive scene. Physical carousel on drag / flick, depth-ordered LED dissolve on buttons / keys / gestures.
import * as THREE from 'three'
import { BOARDS, clamp } from './show.js'
import { Photos } from './gallery/photos.js'
import { Stage, EV, mod } from './gallery/stage.js'

const CSS = `
.gal-on #ui{visibility:hidden}
.gal-root{position:fixed;inset:0;z-index:60;color:#f3e6d6;font-family:Round,"PingFang TC","Noto Sans TC",sans-serif;opacity:0;visibility:hidden;transition:opacity .3s,visibility 0s .3s;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
.gal-root.gal-in{opacity:1;visibility:visible;transition:opacity .6s .35s,visibility 0s}
.gal-root:focus{outline:none}
.gal-stage{position:absolute;inset:0;touch-action:none;cursor:grab;outline:none}.gal-stage.gal-drag{cursor:grabbing}
.gal-cap{position:absolute;pointer-events:none;margin:0}
.gal-copy{margin:0;font-family:Dela,"PingFang TC","Noto Sans TC",sans-serif;font-weight:400;line-height:1.28;color:#fff;text-wrap:balance;text-shadow:0 2px 18px #04030f,0 0 2px #04030f}
.gal-copy span{display:inline-block}.gal-copy i{font-style:normal;display:inline-block;animation:gal-strike .52s both;animation-delay:calc(var(--i)*26ms)}
.gal-sub{margin:.6em 0 0;font-size:15px;line-height:1.5;color:var(--gal-tint,#cdb8f2);transition:color .6s;text-shadow:0 1px 10px #04030f}
@keyframes gal-strike{0%{opacity:0}18%{opacity:.9;filter:brightness(1.6)}26%{opacity:.12}44%{opacity:1}56%{opacity:.4}100%{opacity:1;filter:none}}
.gal-btn{position:absolute;width:52px;height:52px;padding:0;border:0;border-radius:4px;background:#f3e6d6;color:#0a0618;display:grid;place-items:center;cursor:pointer;touch-action:manipulation;transition:transform .15s,background .15s;box-shadow:0 0 0 2px #04030f,0 0 0 3px rgba(243,230,214,.55)}
.gal-btn svg{width:26px;height:26px;display:block;fill:none;stroke:currentColor;stroke-width:3.4;stroke-linecap:square;stroke-linejoin:miter}
@media(hover:hover){.gal-btn:hover{background:#fff;transform:scale(1.06)}}.gal-btn:active{transform:scale(.93)}
.gal-btn:focus-visible{outline:3px solid #35c8ff;outline-offset:5px}
.gal-close{background:#120b3a;color:#f3e6d6}@media(hover:hover){.gal-close:hover{background:#ff2a2a;color:#fff}}
.gal-lamps{position:absolute;display:flex;gap:6px;align-items:center;justify-content:space-between;pointer-events:none}
.gal-lamps b{width:4px;height:4px;background:#5a4f8c;transition:background .3s,height .3s,box-shadow .3s}.gal-lamps b.gal-cur{height:16px;background:#ffd9a0;box-shadow:0 0 10px #ffb45c}
.gal-hint{position:absolute;left:0;right:0;text-align:center;font-size:14px;color:#ffd9a0;pointer-events:none;opacity:0;transition:opacity .5s;text-shadow:0 0 8px #04030f,0 0 3px #04030f}
.gal-hint.gal-show{opacity:1}
@media(prefers-reduced-motion:reduce){.gal-copy span{display:inline-block}.gal-copy i{animation:none}.gal-btn,.gal-lamps b{transition:none}}
`
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`

export async function create(ctx) {
  import('./gestures.js').then(m => m.register(ctx)).catch(e => console.error('[gestures]', e))
  const { bus, state } = ctx, n = BOARDS.length, touchy = matchMedia('(pointer:coarse)').matches
  const ph = new Photos(ctx, BOARDS); let stage = null
  // ---- DOM
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st)
  const root = document.createElement('div'); root.className = 'gal-root'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', '看板相簿'); root.inert = true; root.tabIndex = -1
  root.innerHTML = `<div class="gal-stage"></div>
<div class="gal-cap" aria-live="polite"><h2 class="gal-copy"></h2><p class="gal-sub"></p></div>
<p class="gal-hint">${touchy ? '按住照片,提著燈到處照照看' : '移動滑鼠,把燈提進照片裡'}</p>
<button class="gal-btn gal-prev" type="button" aria-label="上一張">${svg('M15 4 7 12l8 8')}</button>
<div class="gal-lamps" aria-hidden="true">${'<b></b>'.repeat(n)}</div>
<button class="gal-btn gal-next" type="button" aria-label="下一張">${svg('m9 4 8 8-8 8')}</button>
<button class="gal-btn gal-close" type="button" aria-label="關閉相簿">${svg('M5 5l14 14M19 5 5 19')}</button>`
  document.body.append(root)
  const $ = c => root.querySelector('.gal-' + c), el = { stage: $('stage'), cap: $('cap'), copy: $('copy'), sub: $('sub'), hint: $('hint'), prev: $('prev'), next: $('next'), close: $('close'), lamps: $('lamps') }, ticks = [...el.lamps.children]

  // ---- state (interactive scene, so this one IS simulated)
  const inst = { exclusive: true, active: false, scene: null, camera: null, update }
  let s = 0, vel = 0, goal = 0, k = 0, shift = 0, hold = false, phase = 0, on = 0, t0 = 0, shown = -1, lastTick = 0, back = null, pending = 0, hinted = false, lastFocus = null
  const drag = { on: false, id: 0, mode: '', x: 0, y: 0, x0: 0, y0: 0, t: 0, s0: 0, v: 0, lt: 0, px: 0, py: 0 }
  const rest = new THREE.Vector2(), look = new THREE.Vector2(), mouse = new THREE.Vector2(), lamp = { x: .7, y: .8, p: 0, sway: 0, vx: 0, vy: 0, tx: .7, ty: .8, tp: 0, seen: -9 }, tmp = { x: 0, y: 0 }
  const o = { s: 0, shift: 0, k: 0, vel: 0, look, lamp, open: 0, wake: 0, on: 0, arrive: 0, time: 0, snow: 1, bufH: 800, still: false, lights: ad => strike((on - .15 - ad * .16) / .9) }
  const strike = x => x <= 0 ? 0 : x >= 1 ? 1 : (x < .12 ? .8 : x < .2 ? .05 : x < .34 ? .7 : x < .42 ? .2 : .75 + .25 * x) // fluorescent tube start
  const cur = () => mod(Math.round(s) + (k > .5 ? shift : 0), n)
  const inset = () => { const c = getComputedStyle(root); return ['Top', 'Right', 'Bottom', 'Left'].map(x => parseFloat(c['padding' + x]) || 0) }
  root.style.padding = 'env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'

  let fitCopy = () => {}
  function layout() {
    if (!stage) return
    const w = state.w, h = state.h, [it, ir, ib, il] = inset(), set = (e, p) => { for (const q of ['left', 'right', 'top', 'bottom', 'width']) e.style[q] = q in p ? (typeof p[q] === 'number' ? p[q] + 'px' : p[q]) : '' }
    if (w / h > 1.05) { // landscape: words left, picture right of centre
      const small = h < 520, mg = small ? 22 : h * .085, L = Math.max(small ? 24 : w * .06, il + 20), H = h - mg * 2 - it - ib - (small ? 6 : 24), cx = w * (small ? .63 : .605), colW = cx - H * .4 - L - (small ? 18 : 40)
      stage.layout(w, h, { x: cx, y: it + mg + H / 2, w: H, h: H })
      fitCopy = i => { el.copy.style.fontSize = clamp(Math.min(colW / (Math.max(...BOARDS[i].copy.split('\uff0c').map(c => c.length)) + .4), h * .085), 20, 76) + 'px' }; fitCopy(cur()); el.sub.style.fontSize = (small ? 15 : 19) + 'px'; el.cap.style.textAlign = 'left'
      const by = small ? ib + 18 : h * .12
      set(el.prev, { left: L, bottom: by }); set(el.next, { left: L + 68, bottom: by }); set(el.lamps, { left: L + 144, width: Math.min(220, Math.max(110, colW - 160)), bottom: by + 18 })
      set(el.cap, { left: L, width: Math.max(200, colW), bottom: by + (small ? 72 : 100) }); set(el.close, { right: ir + (small ? 18 : 32), top: it + (small ? 16 : 32) }); set(el.hint, small ? { left: L, width: 260, top: it + 14 } : { left: cx - 220, width: 440, bottom: ib + 20 }); el.hint.style.textAlign = small ? 'left' : 'center'
    } else {
      const top = it + 78, bottom = ib + clamp(h * .235, 176, 230), H = h - top - bottom, W = w * .80, r = { x: w / 2, y: 0, w: W, h: H }, uh = Math.min(H, W * 4.3 / 3.3); r.y = top + uh / 2 + Math.max(0, H - uh) * .5
      stage.layout(w, h, r); const cy = r.y + uh / 2 + 18
      fitCopy = () => { el.copy.style.fontSize = clamp(w * .068, 22, 44) + 'px' }; fitCopy(); el.sub.style.fontSize = clamp(w * .039, 14, 20) + 'px'; el.cap.style.textAlign = 'center'
      set(el.cap, { left: 22, width: w - 44, top: cy }); const by = ib + 20
      set(el.prev, { left: 20, bottom: by }); set(el.next, { right: 20, bottom: by }); set(el.lamps, { left: w / 2 - Math.min(110, w / 2 - 100), width: Math.min(220, w - 200), bottom: by + 18 })
      set(el.close, { right: 16 + ir, top: it + 14 }); el.hint.style.textAlign = 'center'; set(el.hint, { left: 0, width: w, bottom: by + 62 })
      if (h - cy - ib < 236) el.hint.style.bottom = h - top + 8 + 'px'
    }
  }
  function caption(i) {
    if (i === shown) return; shown = i; fitCopy(i); const b = BOARDS[i]; let j = 0
    el.copy.setAttribute('aria-label', b.copy); el.copy.replaceChildren(...[...b.copy].reduce((a, c) => { // clauses stay together; closing punctuation stays glued to its character
      const seg = a.at(-1); if (/[\uff0c,。\uff1f?!、]/.test(c)) { seg.lastChild.textContent += c; a.push(document.createElement('span')) } else { const e = document.createElement('i'); e.style.setProperty('--i', j++); e.textContent = c; seg.append(e) } return a }, [document.createElement('span')]).filter(x => x.firstChild).map(x => (x.setAttribute('aria-hidden', 'true'), x)))
    el.sub.textContent = b.sub; el.cap.style.setProperty('--gal-tint', '#' + ph.meta[i].tint.clone().lerp(new THREE.Color('#fff'), .35).getHexString())
    ticks.forEach((t, q) => t.classList.toggle('gal-cur', q === i))
  }
  const near = () => { const c = Math.round(s), g = Math.round(goal), l = [g, g + 1, g - 1, c].map(x => mod(x, n)); if (k > 0) l.push(mod(c + shift, n)); ph.keep(l); for (const x of l) ph.want(x) }

  // ---- navigation
  /** in-place depth-ordered dissolve: far layers swap first, the person last */
  function go(dir) {
    if (!inst.active || phase !== 1) return
    if (k > 0) { pending = clamp(pending + dir, -3, 3); return }
    if (Math.abs(vel) > .6 || drag.on) { goal = Math.round(goal) + dir; hold = false; near(); return }
    s = goal = Math.round(s); vel = 0; shift = dir; hold = true; near(); const at = s
    const p = ph.want(mod(s + dir, n)); Promise.race([p, new Promise(r => setTimeout(r, 1800))]).then(() => { if (!hold || goal !== at || !inst.active) return; hold = false; k = 1e-4; ctx.audio?.sfx?.('shutter', { gain: .35 }) })
  }
  const settle = () => { s = goal = Math.round(s) + shift; k = 0; shift = 0; near(); if (pending) { const d = Math.sign(pending); pending -= d; go(d) } }
  function open(d) {
    if (inst.active && phase !== 2) return
    if (!stage) { stage = new Stage(ctx, ph); inst.scene = stage.scene; inst.camera = stage.camera; document.fonts?.load?.('20px Bungee', 'WEI YU').then(() => { const g = stage._filmCv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 64); g.fillStyle = '#fff'; stage._filmRow(17, 'WEI YU  NIGHT CHROME 5000K', '24'); stage._filmRow(49, 'WEI YU  NIGHT CHROME 5000K', '25A'); stage._film.needsUpdate = true }).catch(() => {}) }
    const i = BOARDS.findIndex(b => b.id === d?.id); if (i >= 0) s = i; s = goal = Math.round(s); vel = k = shift = pending = 0; hold = false; shown = -1
    const P = ctx.post?.u; if (P && !back) back = { uBloom: P.uBloom.value, uExposure: P.uExposure.value, uSat: P.uSat.value, uVig: P.uVig.value, uGrain: P.uGrain.value }
    if (P) { P.uBloom.value = .32; P.uExposure.value = EV; P.uSat.value = 1; P.uVig.value = .4; P.uGrain.value = .018 }
    ph.thumbs(mod(s, n)); near(); layout(); inst.active = true; phase = 1; on = 0; t0 = 0
    lastFocus = document.activeElement; root.inert = false; root.classList.add('gal-in'); document.body.classList.add('gal-on'); caption(cur()); root.focus({ preventScroll: true }); ctx.audio?.sfx?.('powerdown', { gain: .25, rate: 1.6 })
    if (!hinted) { hinted = true; setTimeout(() => el.hint.classList.add('gal-show'), 2600); setTimeout(() => el.hint.classList.remove('gal-show'), 7600) }
  }
  let selfClose = false
  function close() {
    if (!inst.active || phase !== 1) return
    phase = 2; t0 = 0; drag.on = false; root.classList.remove('gal-in'); root.inert = true; document.body.classList.remove('gal-on'); el.hint.classList.remove('gal-show')
    if (!selfClose) { selfClose = true; bus.emit('gallery:close'); selfClose = false }
  }
  function finish() {
    inst.active = false; phase = 0; const P = ctx.post?.u; if (P && back) { for (const q in back) P[q].value = back[q]; back = null }
    stage.blank(); ph.release(); lastFocus?.focus?.({ preventScroll: true })
  }
  bus.on('gallery:open', open).on('gallery:close', () => { if (!selfClose) { selfClose = true; close(); selfClose = false } }).on('resize', layout)
  bus.on('mode', m => { if (m === 'encore') setTimeout(() => ph.thumbs(0), 4000); else if (inst.active) close() })
  bus.on('gesture', g => { if (inst.active && g.type === 'Closed_Fist') go(1) })
  el.prev.onclick = () => go(-1); el.next.onclick = () => go(1); el.close.onclick = close
  addEventListener('keydown', e => { if (!inst.active || phase !== 1) return
    if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'Escape') close()
    else if (e.key === 'Tab') { const f = [el.prev, el.next, el.close], i = f.indexOf(document.activeElement); f[mod(i + (e.shiftKey ? -1 : 1), 3)].focus() } else return
    e.preventDefault(); e.stopPropagation() }, true)
  let wheel = 0, wheelT = 0
  el.stage.addEventListener('wheel', e => { e.preventDefault(); const t = performance.now(); if (t - wheelT > 220) wheel = 0; wheelT = t; wheel += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if (Math.abs(wheel) > 90 && k === 0 && !hold) { go(Math.sign(wheel)); wheel = -1e4 * Math.sign(wheel) } }, { passive: false })

  // ---- pointer: quick sideways = flick the carousel, hold or move up/down = carry the lamp
  const span = () => stage.wide ? stage.unit * 3.4 : state.w * .72, nx = x => x / state.w * 2 - 1, ny = y => 1 - y / state.h * 2
  const aim = (x, y, lift) => { stage.uv(nx(x), ny(y - lift), tmp); lamp.tx = clamp(tmp.x, .03, .97); lamp.ty = clamp(tmp.y, .04, .93); lamp.seen = state.time; lamp.tp = tmp.x > -.25 && tmp.x < 1.25 && tmp.y > -.2 && tmp.y < 1.2 ? 1 : 0 }
  el.stage.addEventListener('pointerdown', e => { if (phase !== 1 || drag.on || e.button > 0) return
    try { el.stage.setPointerCapture(e.pointerId) } catch {}
    Object.assign(drag, { on: true, id: e.pointerId, mode: '', x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), lt: performance.now(), s0: s, v: 0 }); if (k === 0 && !hold) goal = s })
  el.stage.addEventListener('pointermove', e => {
    if (!stage || phase !== 1) return; const m = e.pointerType === 'mouse'
    if (m) { mouse.set(nx(e.clientX), ny(e.clientY)); if (!drag.on || drag.mode !== 'swipe') aim(e.clientX, e.clientY, 0) }
    if (!drag.on || e.pointerId !== drag.id) return
    const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0
    if (!drag.mode) { if (Math.abs(dx) > 9 && Math.abs(dx) > Math.abs(dy) * .8) { drag.mode = 'swipe'; drag.x0 = e.clientX; el.stage.classList.add('gal-drag'); if (k > 0) { if (k > .5) s = Math.round(s) + shift; k = 0; shift = 0; pending = 0 } hold = false; drag.s0 = s } else if (!m && Math.abs(dy) > 9) drag.mode = 'lamp' }
    if (drag.mode === 'swipe') { const t = performance.now(), dt = Math.max(1, t - drag.lt) / 1000, v = -(e.clientX - drag.x) / span() / dt; drag.v += (v - drag.v) * Math.min(1, dt * 28); drag.lt = t; s = drag.s0 - (e.clientX - drag.x0) / span(); vel = drag.v }
    else if (drag.mode === 'lamp' && !m) aim(e.clientX, e.clientY, 46)
    drag.x = e.clientX; drag.y = e.clientY })
  const up = e => { if (!drag.on || e.pointerId !== drag.id) return; drag.on = false; el.stage.classList.remove('gal-drag'); const t = performance.now()
    if (drag.mode === 'swipe') { vel = t - drag.lt > 90 ? 0 : clamp(drag.v, -9, 9); goal = Math.round(s + vel * .22); if (Math.abs(vel) > .5 && goal === Math.round(drag.s0)) goal += Math.sign(vel); goal = clamp(goal, Math.round(drag.s0) - 4, Math.round(drag.s0) + 4); near() }
    else if (!drag.mode && t - drag.t < 350 && e.type === 'pointerup') { stage.scene.updateMatrixWorld(); const h = stage.hit(nx(e.clientX), ny(e.clientY)); goal = Math.round(s); if (h && Math.abs(h.d) > .5 && k === 0) { goal = Math.round(s + h.d); near() } }
    else goal = Math.round(s)
    if (e.pointerType !== 'mouse') lamp.seen = state.time }
  el.stage.addEventListener('pointerup', up); el.stage.addEventListener('pointercancel', up); el.stage.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !drag.on) lamp.tp = 0 })

  // ---- frame
  function update(S) {
    if (!inst.active) return
    const dt = Math.min(.05, S.dt), P = ctx.post?.u; if (P) P.uCA.value = 0
    t0 += dt
    if (phase === 2) { on = Math.max(0, on - dt * 4); if (t0 > .34) { finish(); return } } else on += dt
    if (drag.on && !drag.mode && performance.now() - drag.t > 190 && touchy) { drag.mode = 'lamp'; aim(drag.x, drag.y, 46) }
    // carousel: critically damped spring to the chosen print
    if (!(drag.on && drag.mode === 'swipe') && k === 0) { for (let i = 0; i < 2; i++) { const h = dt / 2, a = (goal - s) * 62 - vel * 14.5; vel += a * h; s += vel * h } if (Math.abs(goal - s) < .0006 && Math.abs(vel) < .004) { s = goal; vel = 0 } }
    else if (drag.on) vel *= Math.exp(-dt * 6)
    if (k > 0) { k += dt / (S.reduced ? .5 : 1.7); if (k >= 1) settle() }
    const r = Math.round(s); if (r !== lastTick) { lastTick = r; if (drag.on || Math.abs(vel) > .5) ctx.audio?.sfx?.('click', { gain: .25 }) }
    const c = cur(); if (c !== shown) { caption(c); near() }
    // look: gyro / drag / mouse, re-centred slowly on touch so a swipe never leaves the view stuck at an angle
    if (touchy) { rest.lerp(S.look, 1 - Math.exp(-dt * .5)); tmpv.copy(S.look).sub(rest) } else tmpv.copy(mouse).multiplyScalar(.8)
    if (drag.on && drag.mode === 'lamp') { tmpv.x += nx(drag.x) * .6; tmpv.y += ny(drag.y) * .4 }
    if (!S.reduced) { tmpv.x += Math.sin(S.time * .43) * .26; tmpv.y += Math.sin(S.time * .31 + 1) * .16 }
    tmpv.x = clamp(tmpv.x + clamp(vel, -3, 3) * .08, -1, 1); tmpv.y = clamp(tmpv.y, -1, 1); look.lerp(tmpv, 1 - Math.exp(-dt * 5))
    // the lamp hangs on a spring; left alone it wanders on the side away from the face
    const idle = S.time - lamp.seen > (touchy ? 2.2 : 5) || lamp.tp === 0, f = ph.meta[c].face
    if (idle && !(drag.on && drag.mode === 'lamp')) { const sx = f.x > .5 ? .22 : .78; lamp.tx = sx + Math.sin(S.time * .37) * .07; lamp.ty = clamp(f.y + .14, .45, .8) + Math.sin(S.time * .29) * .05 }
    const want = (idle ? .42 : 1) * (Math.abs(goal - s) < .2 ? 1 : 0) * (k > 0 ? .55 : 1), ax = (lamp.tx - lamp.x) * 60 - lamp.vx * 9, ay = (lamp.ty - lamp.y) * 60 - lamp.vy * 11
    lamp.vx += ax * dt; lamp.vy += ay * dt; lamp.x += lamp.vx * dt; lamp.y += lamp.vy * dt; lamp.p += (want - lamp.p) * (1 - Math.exp(-dt * 5)); lamp.sway += (clamp(lamp.vx * .5, -.6, .6) - lamp.sway) * (1 - Math.exp(-dt * 8))
    const oe = clamp((on - .9) / 1.1), dbg = inst.debug
    o.wake += ((drag.on && drag.mode === 'swipe' || Math.abs(goal - s) > .3 ? 1 : 0) - o.wake) * (1 - Math.exp(-dt * 4)); o.s = s; o.shift = shift; o.k = k; o.vel = vel; o.on = phase === 2 ? on : clamp(on / 1.2); o.arrive = 1 - Math.pow(1 - clamp(on / 1.5), 4); o.open = oe * oe * (3 - 2 * oe); o.time = S.time; o.bufH = ctx.renderer.domElement.height; o.snow = 1; o.still = false
    if (phase === 2) on = Math.min(on, 1.0)
    if (dbg) { if (dbg.k != null) { o.k = dbg.k; o.shift = dbg.dir || 1 } if (dbg.look) look.set(...dbg.look); if (dbg.lamp) { lamp.x = dbg.lamp[0]; lamp.y = dbg.lamp[1]; lamp.p = dbg.lamp[2] ?? 1; lamp.vx = lamp.vy = 0 } if (dbg.s != null) o.s = dbg.s; if (dbg.plain) { o.snow = 0; lamp.p = 0; o.open = 0; look.set(0, 0) } o.on = o.arrive = 1; if (!dbg.plain) o.open = 1; on = 9; o.still = !!dbg.still }
    stage.update(o)
  }
  const tmpv = new THREE.Vector2()
  inst.go = go; inst.close = close; inst.peek = () => ({ s, goal, vel, k, shift, cur: BOARDS[cur()].id, sets: [...ph.sets.keys()], phase }); inst.stage = () => stage
  return inst
}
