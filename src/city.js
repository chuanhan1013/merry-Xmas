// CITY: the boulevard, the gate, the plaza ring, wet ground and air. See src/city/*.
import * as THREE from 'three'
import { BOARDS, STREET } from './layout.js'
import { ACT, smooth, igniteFront } from './show.js'
import { Common, blocked } from './city/common.js'
import { Kit } from './city/kit.js'
import { buildBuildings } from './city/buildings.js'
import { buildTrees } from './city/trees.js'
import { buildSigns, Bulbs } from './city/signs.js'
import { buildGate, gateGlow } from './city/gate.js'
import { Ground } from './city/ground.js'
import { buildSnow, buildStrings, buildLamps, buildLife, buildMarket } from './city/air.js'

const GLYPHS = 'WEI YU本日主演聖誕特映全館滿座上映中毛茸茸外套專賣醃蘿蔔貓貓毛帽免費看雪24H 營業今晚不打烊メリークリスマス一片也賣★◆'

function boardSupports(kit) { // lattice frame, catwalk and legs strictly BEHIND each board plane (> 0.75)
  const v = new THREE.Vector3(), S = '#474354'
  for (const b of BOARDS) {
    const P = (x, y, z) => v.set(x, y, -z).applyQuaternion(b.quat).add(b.pos).toArray(), w = b.w / 2 - .25, h = b.h / 2 - .25
    for (const y of [-h, -h / 3, h / 3, h]) for (const z of [.85, 1.75]) kit.beam(P(-w, y, z), P(w, y, z), .13, S)
    for (const x of [-w, -w / 3, w / 3, w]) { for (const z of [.85, 1.75]) kit.beam(P(x, -h, z), P(x, h, z), .13, S); for (const y of [-h, -h / 3, h / 3, h]) kit.beam(P(x, y, .85), P(x, y, 1.75), .09, S) }
    for (let i = 0; i < 3; i++) { const x0 = -w + i * w * 2 / 3, x1 = x0 + w * 2 / 3; for (let j = 0; j < 3; j++) { const y0 = -h + j * h * 2 / 3, y1 = y0 + h * 2 / 3; kit.beam((i + j) % 2 ? P(x0, y0, 1.75) : P(x1, y0, 1.75), (i + j) % 2 ? P(x1, y1, 1.75) : P(x0, y1, 1.75), .08, S) } }
    kit.box(...P(0, -h - .1, 1.4), b.w - .4, .1, 1.1, '#3a3745', { ry: new THREE.Euler().setFromQuaternion(b.quat, 'YXZ').y }) // catwalk
    // legs: outer pair on the pavement, tied back to the facade
    for (const lx of [.4, 3.5]) { const f = P(b.side * lx, -h, 1.35), g = [Math.max(6.5, Math.min(12, Math.abs(f[0]))) * b.side, 0, f[2] - .2]; kit.truss(g, f, .55, .1, 1.1, S, [0, 0, 1]); kit.box(g[0], .2, g[2], 1.1, .4, 1.1, '#5a5664') }
    for (const y of [-h * .3, h * .8]) { const f = P(b.side * w, y, 1.6); kit.beam(f, [b.side * 14.5, f[1] + .3, f[2] - 2.6], .2, S); kit.beam(P(b.side * w * .4, y, 1.75), [b.side * 14.5, f[1] + 1.4, f[2] - 5], .14, S) }
  }
}

export async function create(ctx) {
  try { await Promise.race([Promise.all([document.fonts.load('40px Dela', GLYPHS), document.fonts.load('40px Bungee', 'WEI YU NOW SHOWING')]), new Promise(r => setTimeout(r, 4000))]) } catch {}
  const g = new THREE.Group(), C = new Common(ctx), kit = new Kit(), bulbs = new Bulbs(), tier = ctx.tier
  const B = buildBuildings(C, kit), ground = new Ground(ctx, C), trees = buildTrees(C, tier, kit), signs = buildSigns(C, B.list.b, kit, bulbs, tier)
  const gate = buildGate(C, kit, bulbs, tier), wires = buildStrings(C, kit, bulbs), lamps = buildLamps(C, kit), life = buildLife(C, tier), snow = buildSnow(C, tier)
  buildMarket(kit, bulbs, tier); boardSupports(kit)
  for (const [x, y, z] of B.list.masts) bulbs.add(x, y, z, z < -400 ? 1.5 : .5, '#ff2a2a', 2, 0, Math.abs(x * .13) % 1)
  // kerb stones, plus what the ploughs left behind
  for (const s of [-1, 1]) { kit.box(s * 5.78, .06, -115, .28, .14, 278, '#6a6672', { snow: .75 }); kit.box(s * 12.1, .05, -115, .5, .1, 278, '#4a4654') }
  for (const b of BOARDS) { const t = ctx.photos?.[b.id]?.tint, c = t ? new THREE.Color(t) : new THREE.Color('#cdb8f2'); C.glow(-b.side, b.pos.z + 9, 6, 11, [c.r + .1, c.g + .1, c.b + .15], .5); C.glow(b.side, b.pos.z + 5, 4, 8, [c.r + .1, c.g + .1, c.b + .15], .5) }
  C.tLM.needsUpdate = true
  const kitG = kit.build(C), bulbsM = bulbs.build(C)
  g.add(B.sky, B.mesh, kitG, signs.mesh, signs.tick, gate, lamps.mesh, life, trees.group, ground.mesh, wires, bulbsM, lamps.halo, snow)
  ground.hide.push(ground.mesh, snow, wires, lamps.halo); g.traverse(o => { if (o.userData.noReflect && !ground.hide.includes(o)) ground.hide.push(o) })
  if (tier !== 'high') { ground.hide.push(kitG, life); trees.group.traverse(o => { if (o.isInstancedMesh && !ground.hide.includes(o)) ground.hide.push(o) }) } // small print of the mirror pass
  const chunks = []; g.traverse(o => { if (o.userData.zMin != null) chunks.push(o) })
  if (ctx.Q.has('citydebug')) console.warn(JSON.stringify({ kit: kit.count, leds: trees.count, bulbs: bulbs.count, signs: signs.count, trees: trees.spots.length }))
  return {
    group: g, world: true, C, ground,
    update(s) {
      const cz = ctx.camera.position.z + 6
      for (const m of chunks) m.visible = m.userData.zMin < cz
      gate.visible = STREET.gateZ < cz
      const t = s.t
      C.u.uGate.value = s.mode === 'encore' ? 1 : gateGlow(t)
      C.u.uLamp0.value = t < ACT.ignite ? smooth(-.2, .6, t) * (.93 + .07 * Math.sin(s.time * 9) * Math.sin(s.time * 2.3)) : t < 72 ? 1 : t < 76 ? 0 : 1
      C.u.uIgnite.value = t < 8 ? 20 : igniteFront(t) - 44 - 6 * smooth(8, 10, t)
      ground.render()
    },
  }
}
