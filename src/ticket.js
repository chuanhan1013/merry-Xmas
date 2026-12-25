// THE TICKET. First thing anyone sees: a holographic ADMIT ONE for Wei Yu. Tear it along the dotted line and the show starts.
// Test hooks: ?tear=0.5 poses the tear, __ctx.modules.ticket.{tearTo,auto,reset}
import * as THREE from 'three'
import { drawArt, drawHolo, loadFonts } from './ticket/art.js'
import { createPaper, HB, HS } from './ticket/mesh.js'
import { createLobby } from './ticket/lobby.js'
import { clamp, lerp, smooth } from './show.js'

export async function create(ctx) {
  const { state, bus, Q, u: gu, reduced, tier } = ctx
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, .01, 60); scene.background = new THREE.Color('#030209'); scene.add(camera)
  const pose = Q.has('tear') ? clamp(+Q.get('tear') || 0) : null
  const tex = { ink: { value: null }, mask: { value: null }, holo: { value: null } }
  const paper = createPaper(ctx, tex), lobby = createLobby(ctx, paper), P = paper.u; scene.add(paper.root, lobby.group); camera.add(lobby.cap)

  // ---- plates -------------------------------------------------------------------
  let plateKey = '', fonts = false, artOK = false
  const gpu = (canvas, srgb, rep) => { const t = new THREE.CanvasTexture(canvas); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy()); if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.onUpdate = () => { t.onUpdate = null; if (!rep) canvas.width = canvas.height = 1 }; return t }
  function drop() { for (const k in tex) { tex[k].value?.dispose(); tex[k].value = null } plateKey = '' }
  function plates() {
    const land = P.uLand.value, key = land + '|' + fonts; if (key === plateKey) return; plateKey = key
    const k = { low: .8, med: 1.05, high: 1.5 }[tier] || 1.05, a = drawArt(!!land, k); P.uTexel.value.set(1 / (land ? 2150 : 1000), 1 / (land ? 1000 : 2150))
    tex.ink.value?.dispose(); tex.mask.value?.dispose(); tex.ink.value = gpu(a.ink, true); tex.mask.value = gpu(a.mask, false); tex.holo.value ||= gpu(drawHolo(), false, true); artOK = true
  }

  // ---- layout ---------------------------------------------------------------------
  let dist = 5, lift = 0
  function layout() {
    const a = state.w / state.h, land = a > 1.05; P.uLand.value = land ? 1 : 0; camera.aspect = a; lobby.u.uAspect.value = a
    const tw = land ? 2.15 : 1, th = land ? 1 : 2.15, fw = land ? (a > 2 ? .80 : .74) : .84, fh = land ? .76 : .79, t = Math.tan(camera.fov * Math.PI / 360)
    dist = Math.max(th / (2 * t * fh), tw / (2 * t * a * fw)); const vh = 2 * t * dist; lift = (1 - th / vh) * vh * (land ? .10 : .13)
    camera.updateProjectionMatrix()
    // caption: centred in the space under the ticket, never wider than the screen
    const px = 2 * t / state.h, w = Math.min(state.w * .94, 330 * clamp(state.h / 700, .86, 1.12)), free = (state.h - th / vh * state.h) / 2 + lift / vh * state.h
    lobby.cap.scale.set(w * px, w * .15625 * px, 1); lobby.cap.position.set(0, -t + (free * .5 + (land ? 0 : 4)) * px, -1)
    if (artOK && active) plates()
  }

  // ---- state ------------------------------------------------------------------------
  let active = !Q.has('t') && Q.get('mode') !== 'encore', phase = 'rest', tear = 0, goal = 0, out = 0, fly = 0, hold = 0, prog = 0, progT = 0, t0 = -1, calm = 0, pull = 0, focus = 0, lastTick = 0, rest = 0, handoff = -1, holdBar = 0
  let armed = false, gyro = false, gyroAsked = false, down = false, grab = null, freeAt = 0
  function reset() {
    phase = 'rest'; tear = goal = out = fly = hold = calm = pull = lastTick = rest = 0; t0 = -1; down = false; grab = null; P.uP.value = P.uBurst.value = P.uHold.value = P.uLift.value = 0; paper.stub.position.set(0, 0, 0); paper.stub.rotation.set(0, 0, 0); paper.stub.visible = true; P.uDir.value = P.uLand.value ? -1 : 1
    lobby.resetBits(); lobby.shards.visible = false; lobby.black.material.uniforms.uK.value = lobby.black.material.uniforms.uW.value = 0; lobby.u.uFade.value = 1
    if (pose != null) { tear = goal = pose; t0 = -100; lobby.passBits(pose, -.55 + state.time) }
  }
  /** must run synchronously inside a user gesture: unlock audio, ask iOS for the gyroscope */
  function arm() {
    try { ctx.audio?.unlock?.() } catch (e) { console.warn(e) }
    armed = true; if (gyroAsked) return; gyroAsked = true
    const done = () => { gyro = true }; Promise.resolve(ctx.enableGyro?.()).then(done, done); setTimeout(done, 9000)
  }
  const buzz = p => { try { navigator.vibrate?.(p) } catch {} }
  const sfx = (n, o) => { try { ctx.audio?.sfx?.(n, o) } catch {} }
  function finish() { if (phase === 'out') return; phase = 'out'; goal = 1; out = fly = 0; grab = null; freeAt = state.time; buzz([18, 30, 60]); sfx('whoosh', { gain: .7 }) }
  function auto() { if (phase !== 'rest' || !active) return; phase = 'auto'; grab = null; if (tear < .02) P.uDir.value = P.uLand.value ? -1 : 1; sfx('tear', { gain: .8 }) }

  // ---- hands --------------------------------------------------------------------------
  const ray = new THREE.Raycaster(), inv = new THREE.Matrix4(), o = new THREE.Vector3(), d = new THREE.Vector3()
  function toTear(e) { // pointer -> (s, n) on the flat ticket
    ray.setFromCamera(e, camera); inv.copy(paper.root.matrixWorld).invert(); o.copy(ray.ray.origin).applyMatrix4(inv); d.copy(ray.ray.direction).transformDirection(inv); const k = -o.z / d.z, x = o.x + d.x * k, y = o.y + d.y * k
    return P.uLand.value ? { s: y + .5, n: x - .525 } : { s: x + .5, n: -.525 - y }
  }
  const usable = () => active && (phase === 'rest')
  bus.on('pointerdown', e => {
    if (!active) return; down = true; if (!usable()) return
    const q = toTear(e); if (q.n < -.42 || q.n > 1.2 || q.s < -.6 || q.s > 1.6) return // the upper body only turns the ticket
    if (tear < .03) P.uDir.value = q.s > .5 ? -1 : 1
    if (tear < .03 && Math.abs(q.s - .5) < .22) P.uDir.value = 0.001 // decided by the first movement
    grab = { s: q.s, n: q.n, base: goal, got: goal }
  })
  bus.on('pointermove', e => {
    if (!grab || !e.down || !usable()) return; const q = toTear(e)
    if (Math.abs(P.uDir.value) < .5) { const ds = q.s - grab.s; if (Math.abs(ds) + Math.abs(q.n - grab.n) < .02) return; P.uDir.value = Math.abs(ds) < .02 ? (P.uLand.value ? -1 : 1) : Math.sign(ds) }
    const along = (q.s - grab.s) * P.uDir.value, across = Math.max(0, q.n - grab.n), start = P.uDir.value > 0 ? clamp(grab.s, 0, .3) : clamp(1 - grab.s, 0, .3)
    const g = grab.base + (grab.base < .03 ? start * smooth(0, .12, along) : 0) + Math.max(0, along) * 1.05 + across * .9
    grab.got = Math.max(grab.got, g); goal = clamp(Math.max(goal, grab.got)); pull = clamp(across * 1.4 + Math.max(0, along) * .3)
    if (goal > .93) finish()
  })
  bus.on('pointerup', () => { if (!active) { down = false; return } down = false; arm(); if (grab && phase === 'rest' && goal > .5) { phase = 'auto' } grab = null })
  bus.on('tap', () => { if (active) { arm(); auto() } })
  addEventListener('pointercancel', () => { down = false; if (grab && goal > .5 && phase === 'rest') phase = 'auto'; grab = null })
  // the first touch end is the one iOS accepts for audio; keep trying until the show runs
  addEventListener('touchend', () => { if (active) { try { ctx.audio?.unlock?.() } catch {} } }, { passive: true })
  addEventListener('keydown', e => { if (!active || (e.key !== 'Enter' && e.key !== ' ')) return; const el = document.activeElement; if (el && el !== btn && /^(BUTTON|A|INPUT|TEXTAREA)$/.test(el.tagName)) return; e.preventDefault(); arm(); auto() })

  const btn = document.createElement('button'); btn.type = 'button'; btn.textContent = '撕票入場'; btn.id = 'ticket-enter'
  btn.style.cssText = 'position:fixed;left:50%;bottom:0;width:1px;height:1px;margin:0;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap;opacity:.01;pointer-events:none'
  btn.addEventListener('click', () => { if (active) { arm(); auto() } }); btn.addEventListener('focus', () => { focus = 1 }); btn.addEventListener('blur', () => { focus = 0 })
  const mount = () => { const ui = document.getElementById('ui') || document.body; if (!btn.isConnected) ui.appendChild(btn); btn.hidden = !active }

  bus.on('progress', p => { prog = p }); bus.on('ready', () => { prog = 1; mount() }); bus.on('resize', layout)
  bus.on('mode', m => { if (m === 'lobby') { active = true; layout(); plates(); reset() } else { active = false; setTimeout(() => { if (!active) { drop(); artOK = false } }, 1500) } mount() })

  function go() { active = false; handoff = reduced ? -1 : 0; if (handoff === 0) ctx.post.u.uFade.value = 0; ctx.startShow(0) }

  // ---- frame ------------------------------------------------------------------------------
  function update(st) {
    if (handoff >= 0) { handoff += st.dt; const k = clamp(handoff / 1.1); ctx.post.u.uFade.value = k * k * (3 - 2 * k); if (k >= 1) { ctx.post.u.uFade.value = 1; handoff = -1 } }
    if (!active) return
    if (!artOK) { layout(); plates() }
    const t = st.time, dt = st.dt; if (t0 === -1) t0 = t
    const intro = reduced ? 1 : clamp((t - t0) / 2.2); P.uIntro.value = intro
    // tear
    if (phase === 'auto') { goal = Math.min(1, goal + dt * (.35 + .75 * smooth(0, .4, goal)) * (.75 + .5 * Math.sin(goal * 47))); pull += (.35 - pull) * Math.min(1, dt * 3); if (goal >= 1) finish() }
    const prev = tear; tear += (goal - tear) * (1 - Math.exp(-dt * (phase === 'out' ? 22 : 16))); if (goal - tear < .0004) tear = goal
    if (!grab && phase === 'rest') pull += (0 - pull) * Math.min(1, dt * 4)
    if (tear > lastTick + .045) { lastTick = tear; buzz(5); sfx('tear', { gain: .35 + Math.random() * .3, rate: .85 + Math.random() * .4 }) }
    if (tear > prev) lobby.passBits(tear, t); lobby.bits.material.uniforms.uNow.value = t
    P.uP.value = tear; P.uLift.value = pull * .55 + .05 * Math.sin(t * 1.3) * smooth(0, .2, tear)
    rest = phase === 'rest' && tear < .5 && !grab ? rest + dt : 0; P.uPulse.value = clamp((rest - (pose != null ? 0 : 1.6)) * .8) * (.55 + focus * .6) * (1 - tear)

    // attitude: gyro / mouse / drag plus a slow float so the foil never sits still
    calm += ((tear > .02 || phase !== 'rest' ? 1 : 0) - calm) * Math.min(1, dt * 5); const L = 1 - calm * .62, id = reduced ? .3 : 1, land = P.uLand.value, r = paper.root
    const lx = st.look.x * L, ly = st.look.y * L
    r.rotation.set(-ly * (land ? .62 : .5) + (.05 * Math.sin(t * .53) + .03) * id * L - calm * .10 * (1 - land), lx * (land ? .5 : .68) + .11 * Math.sin(t * .41 + .6) * id * L, .012 * Math.sin(t * .37) * id + (1 - intro) * (1 - intro) * .05)
    r.position.set(0, lift + .012 * Math.sin(t * .8) * id - Math.pow(1 - intro, 3) * .22, 0); P.uBend.value.set(.10 + lx * .14 + .03 * Math.sin(t * .6), .06 + ly * .12)
    lobby.shadow.position.set(r.position.x - .03, r.position.y - .05, 0); lobby.shadow.rotation.copy(r.rotation)

    // flourish
    camera.position.set(lx * -.10, ly * -.08, dist); camera.rotation.set(0, 0, 0); let look = 0, white = 0, dark = 0
    if (phase === 'out') {
      fly += dt; const can = ctx.ready && armed && gyro && !(down && t - freeAt < 3), gate = .42
      out += dt; if (!can && out > gate) out = gate
      hold += ((!can && fly > .8 ? 1 : 0) - hold) * Math.min(1, dt * (can ? 14 : 4)); progT += (prog - progT) * Math.min(1, dt * 2.5)
      const f = fly, s = paper.stub, e = f * f, dir = P.uDir.value; s.visible = f < 2.2
      if (land) { s.position.set(.25 * f + 2.6 * e, -.3 * f - 1.1 * e, .5 * f + .5 * e); s.rotation.set(-.5 * f * 2, .5 * e, -1.1 * f * -dir * .6) } else { s.position.set(.45 * f * dir + .4 * e * dir, -.35 * f - 2.4 * e, .5 * f + .6 * e); s.rotation.set(-1.0 * e, .5 * f * dir, -.75 * f * dir) }
      const b = Math.max(0, out - gate); if (b > 0) { if (!lobby.shards.visible) { lobby.shards.visible = true; sfx('foil', { gain: .9 }); sfx('sparkle', { gain: .6 }); buzz([10, 20, 10, 20, 30]) } P.uBurst.value = b
        const k = clamp(b / .95), z = reduced ? 0 : k * k * k * (1.6 - .6 * k), lx2 = land ? .525 : 0, ly2 = (land ? 0 : -.525) + lift
        camera.position.x = lerp(camera.position.x, lx2, smooth(0, .7, k)); camera.position.y = lerp(camera.position.y, ly2, smooth(0, .7, k)); camera.position.z = lerp(dist, .02, z); if (!reduced) camera.rotation.z = -.10 * z * (land ? -1 : 1)
        white = smooth(.52, .86, k) * (reduced ? 0 : 1); dark = smooth(reduced ? .3 : .84, 1, k); if (k >= 1) { go(); return } }
    } else { hold = 0; progT = prog }
    P.uHold.value = hold; P.uProg.value = progT; lobby.u.uFade.value = 1 - hold * .8
    const B = lobby.black.material.uniforms; B.uW.value = white * (1 - dark); B.uK.value = dark; lobby.black.visible = white > 0 || dark > 0
    const c = lobby.cap.material.uniforms, wantDim = phase === 'out'; if (wantDim) { if (hold > .05) lobby.caption('dim'); c.uA.value = hold * (dark > 0 ? 0 : 1); c.uBar.value = progT } else { lobby.caption('hint'); c.uBar.value = -1; const w = smooth(.55, 1, intro) * (phase === 'auto' ? 0 : 1 - smooth(.05, .35, tear)); c.uA.value += (w - c.uA.value) * Math.min(1, dt * 6) }
  }

  // ---- boot: draw with whatever type is there after a moment, redraw when the real fonts land ------
  layout()
  const f = loadFonts().then(ok => { fonts = true; return ok }).catch(() => { fonts = true })
  await Promise.race([f, new Promise(r => setTimeout(r, 1500))])
  if (active) { plates(); reset() } mount()
  if (plateKey.endsWith('false')) f.then(() => { if (active) { plates(); lobby.caption('hint', true) } })
  lobby.caption('hint', true)
  if (active) try { ctx.renderer.compile(scene, camera) } catch {} // shards and veil too, so the finale does not hitch

  return { exclusive: true, get active() { return active }, set active(x) { active = x }, scene, camera, update, reset, auto() { arm(); auto() }, tearTo(x) { goal = tear = x }, get phase() { return phase }, get tear() { return tear } }
}
