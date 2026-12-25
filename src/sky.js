// SKY: dome, giant tree, fireworks, drone show. All show content is a pure function of t; in the encore time simply runs on past 128.
import * as THREE from 'three'
import { ACT, smooth } from './show.js'
import { makeNoise, createDome } from './sky/dome.js'
import { createFireworks } from './sky/fireworks.js'
import { createDrones } from './sky/drones.js'
import { createTree } from './sky/tree.js'

const TEXT = 'WEI YU 聖誕快樂 MERRY CHRISTMAS'

export async function create(ctx) {
  const group = new THREE.Group(), { bus, state, camera } = ctx
  let sd = 3; const rng = () => { sd = sd + 0x6D2B79F5 | 0; let t = Math.imul(sd ^ sd >>> 15, 1 | sd); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
  await Promise.all(['Bungee', 'Dela', 'Round'].map(f => document.fonts.load('900 40px ' + f, TEXT).catch(() => {})))
  const noise = makeNoise(rng)
  const fw = createFireworks(ctx, noise), dome = createDome(ctx, noise, fw.lights), tree = await createTree(ctx, noise, fw.lights), dr = createDrones(ctx)
  group.add(dome.group, tree.group, ...fw.objects, dr.mesh)
  let aspect = state.aspect; fw.layout(aspect); await dr.build(aspect)
  let timer; bus.on('resize', () => { clearTimeout(timer); timer = setTimeout(() => { const a = state.aspect; if (Math.abs(a / aspect - 1) < .04) return; aspect = a; fw.layout(a); dr.build(a) }, 180) })

  // ---- time: 0..128 follows the show, afterwards it keeps running with the encore clock
  let T = 0; const time = s => s.mode === 'encore' ? ACT.end + s.encore : s.mode === 'show' ? s.t : 0
  // ---- interaction
  const ray = new THREE.Vector3(), at = new THREE.Vector3(); let lastBoom = -9, lastCrack = -9
  const aim = (x, y, d) => { ray.set(x, y, .5).unproject(camera).sub(camera.position).normalize(); at.copy(camera.position).addScaledVector(ray, d); at.y = Math.min(135, Math.max(26, at.y)); if (at.z > -372) at.z = Math.min(at.z, -366); return at }
  const sound = (s, delay, big) => { const now = performance.now() / 1000; if (now - lastBoom < .11) return; lastBoom = now
    setTimeout(() => ctx.audio?.sfx?.('boom', { gain: big ? .8 : .5, rate: .85 + (s.seed || 0) * .4 }), delay * 1000 + 60)
    if (['crackle', 'willow', 'palm', 'mum'].includes(s.k) && now - lastCrack > .5) { lastCrack = now; setTimeout(() => ctx.audio?.sfx?.('crackle', { gain: .35, rate: .9 + (s.seed || 0) * .3 }), delay * 1000 + 900) } }
  const canPlay = () => state.cityVisible !== false && (state.mode === 'encore' || (state.mode === 'show' && state.t > ACT.drop))
  bus.on('tap', e => { if (!canPlay()) return; T = time(state); const s = fw.launch(T, aim(e.x, e.y, 150), null, 17 + 9 * Math.random()); if (state.mode === 'encore') tree.pulse(T + s.up); sound(s, s.up); ctx.audio?.sfx?.('whoosh', { gain: .18, rate: 1.5 }) })
  const barrage = () => { T = time(state); const K = ['mum', 'double', 'crackle', 'ring', 'palm', 'heart']; for (let i = 0; i < 22; i++) { const x = ((i * .618 + .13) % 1) * 1.8 - .9, y = .15 + ((i * .414) % 1) * .75, d = Math.floor(i / 3) * .36 + (i % 3) * .05, s = fw.launch(T, aim(x, y, 150 + (i % 4) * 14), i > 18 ? 'willow' : K[i % 6], i > 18 ? 30 : 17 + (i % 4) * 4, d); if (i % 3 === 0) setTimeout(() => { lastBoom = -9; sound(s, 0, true) }, (d + s.up) * 1000) } tree.pulse(T + .8) }
  let lastG = -9
  bus.on('gesture', g => { if (!canPlay()) return; const n = performance.now() / 1000; T = time(state)
    if (g.type === 'Open_Palm') dr.scatter(T)
    else if (n - lastG < 2.5) return
    else if (g.type === 'Victory') { lastG = n; barrage() } else if (g.type === 'Closed_Fist') { lastG = n; dr.next(T) } })
  // autopilot: a quiet shell now and then so the encore never stands still
  let auto = 134

  return {
    group, world: true, fw, dr, tree, barrage,
    update(s) {
      T = time(s)
      if (s.mode === 'encore') { if (T > auto + 30 || auto > T + 30) auto = T + 2; if (T > auto) { auto = T + 4.5 + 3 * rng(); const side = rng() < .5 ? -1 : 1; fw.launch(T, aim(side * (.62 + .3 * rng()), .05 + .75 * rng(), 170), ['peony', 'mum', 'ring', 'double', 'crackle', 'heart'][rng() * 6 | 0], 13 + 6 * rng(), 0) } }
      dr.update(s, T)
      const fit = dr.fit(); fw.update(s, T, camera, dr.focus(T), fit, dr.center)
      tree.update(s, T)
      const d = dome.u; d.uT2.value = T; d.uCam.value.copy(camera.position); d.uAur.value = smooth(103, 118, T) * .21; d.uCalm.value = dr.focus(T); d.uDark.value = T > 72 && T < 76 ? smooth(72, 73, T) : 0
    },
  }
}
