// SPATIAL BIBLE (metres-ish). Street runs down -Z. +Y up. Everything reads positions from here.
import * as THREE from 'three'
import { BOARDS, ACT, smooth, lerp, clamp, easeInOut, easeOut } from './show.js'

export const STREET = {
  halfRoad: 9,          // wet ground |x| < 9 is street; facades start at |x| = 12.5
  facadeX: 12.5,
  zStart: 24, zEnd: -285, // street buildings between these
  gateZ: -34, gateY: 11,  // overhead neon gate sign "WEI YU" the camera flies under
}
export const PLAZA = { z: -345, treeH: 44, treeR: 15 } // giant tree base centre (0,0,z)
export const SKY = { x: 0, y: 84, z: -372 }           // centre of the drone formations / fireworks

export { BOARDS }
const NOMINAL_D = 20
BOARDS.forEach((b, i) => {
  b.i = i
  b.side = i % 2 ? 1 : -1
  b.w = b.landscape ? 13 : 9; b.h = b.landscape ? 9.75 : 12
  b.pos = new THREE.Vector3(b.side * (b.landscape ? 7.4 : 8), 9.6, -60 - 14 * i)
  // nominal viewing point; board normal faces it (yaw + slight pitch)
  const vx = -b.side * 1.2, vy = 6.2, dx = vx - b.pos.x, dy = vy - b.pos.y
  const dz = Math.sqrt(NOMINAL_D ** 2 - dx * dx - dy * dy)
  b.view = new THREE.Vector3(vx, vy, b.pos.z + dz)
  b.normal = b.view.clone().sub(b.pos).normalize()
  b.quat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(b.view, b.pos, new THREE.Vector3(0, 1, 0)))
})

/** LED tree positions {x,z,s}. Pre-filtered so no tree blocks a hero board. */
export const TREES = []
for (let z = 6; z > -282; z -= 7) for (const side of [-1, 1]) {
  const x = side * 7.2
  let ok = true
  for (const b of BOARDS) {
    // reject trees within 5.4 of the view->board segment (xz)
    const a = b.view, c = b.pos, L2 = (c.x - a.x) ** 2 + (c.z - a.z) ** 2
    const k = clamp(((x - a.x) * (c.x - a.x) + (z - a.z) * (c.z - a.z)) / L2, 0, 1)
    if (Math.hypot(x - lerp(a.x, c.x, k), z - lerp(a.z, c.z, k)) < 5.4 * (0.35 + .65 * k)) ok = false
  }
  if (ok) TREES.push({ x, z, s: .85 + .3 * Math.abs(Math.sin(z * 12.9 + side)) })
}

export const fovFor = aspect => aspect < 1 ? 58 : 44
const halfH = aspect => Math.tan(THREE.MathUtils.degToRad(fovFor(aspect) / 2))
/** distance at which board b fills the screen nicely, caption room included */
export function boardDistance(b, aspect) {
  const hh = halfH(aspect), hw = hh * aspect
  return Math.max(b.w * 1.14 / 2 / hw, b.h * 1.42 / 2 / hh)
}
/** Show-camera pose during the sky acts */
export const SKYCAM = { pos: new THREE.Vector3(0, 46, -236), look: new THREE.Vector3(0, 66, -372) }
/** size of the box (world units) drone formations should fill, centred on SKY */
export function skyFit(aspect) {
  const d = SKYCAM.pos.distanceTo(new THREE.Vector3(SKY.x, SKY.y, SKY.z)), hh = halfH(aspect) * d
  return { w: Math.min(hh * aspect * 2 * .84, 130), h: Math.min(hh * 2 * .42, 62) }
}
export const HOME = { pos: new THREE.Vector3(0, 9, -262), look: new THREE.Vector3(0, 38, -350) } // encore camera

// ---- DIRECTOR'S CAMERA: pure function of t ------------------------------------
const _p = new THREE.Vector3(), _l = new THREE.Vector3(), _p2 = new THREE.Vector3(), _l2 = new THREE.Vector3()
function boardPose(b, k, aspect, p, l) {
  const d = boardDistance(b, aspect)
  // slow arc + push-in so the naked-eye-3D layers separate
  const drift = (k - .5) * 5.0 * -b.side
  p.copy(b.pos).addScaledVector(b.normal, d * lerp(1.07, .95, k))
  const right = _r.set(1, 0, 0).applyQuaternion(b.quat)
  p.addScaledVector(right, drift)
  p.y = Math.max(1.6, p.y - .6 + k * 1.2)
  l.copy(b.pos); l.y -= b.h * .085
}
const _r = new THREE.Vector3()
export function showCamera(t, aspect, outPos, outLook) {
  if (t < ACT.boulevard - 1.2) {
    const k = clamp(t / (ACT.boulevard - 1.2)), e = k * k * (1.6 - .6 * k)
    outPos.set(Math.sin(t * .22) * 1.4, lerp(1.1, 7.2, smooth(6, 22, t)), lerp(20, -38, e))
    outLook.set(0, lerp(5.5, 8.5, smooth(4, 18, t)), outPos.z - 34)
    outLook.y += 4.5 * smooth(12.5, 15, t) * (1 - smooth(18, 20.5, t)) // tilt up at the gate: title card
    const j = smooth(ACT.boulevard - 5, ACT.boulevard - 1.2, t)
    if (j > 0) { boardPose(BOARDS[0], 0, aspect, _p, _l); outPos.lerp(_p, j); outLook.lerp(_l, j) }
    return
  }
  if (t < ACT.blackout) {
    let i = BOARDS.findIndex(b => t < b.t1); if (i < 0) i = BOARDS.length - 1
    const b = BOARDS[i], tr = b.dur > 2 ? 1.2 : .7 // travel into the next board during the last `tr`
    const k = (t - (b.t0 - (i ? 0 : 1.2))) / (b.t1 - b.t0)
    boardPose(b, clamp(k), aspect, outPos, outLook)
    const n = BOARDS[i + 1]
    if (n && t > b.t1 - tr) {
      const e = easeInOut(clamp((t - (b.t1 - tr)) / tr)) 
      boardPose(n, 0, aspect, _p2, _l2)
      outPos.lerp(_p2, e); outLook.lerp(_l2, e)
      outPos.y -= Math.sin(e * Math.PI) * 1.2
    }
    return
  }
  const last = BOARDS[BOARDS.length - 1]
  boardPose(last, 1, aspect, _p, _l)
  if (t < ACT.drop) { // blackout: drift back to the street axis, look down the dark street and up
    const e = smooth(ACT.blackout + .6, ACT.drop, t)
    outPos.lerpVectors(_p, _p2.set(0, 2.2, -236), e)
    outLook.lerpVectors(_l, _l2.set(0, 22, -345), e)
    return
  }
  if (t < ACT.landing) {
    const e = easeOut(clamp((t - ACT.drop) / 7))
    outPos.lerpVectors(_p2.set(0, 2.2, -236), SKYCAM.pos, e)
    outLook.lerpVectors(_l2.set(0, 22, -345), SKYCAM.look, e)
    const s = t - ACT.drop; outPos.x += Math.sin(s * .16) * 9 * e; outPos.y += Math.sin(s * .11) * 3 * e
    return
  }
  const e = easeInOut(clamp((t - ACT.landing) / 9)), s = ACT.landing - ACT.drop
  _p.copy(SKYCAM.pos); _p.x += Math.sin(s * .16) * 9; _p.y += Math.sin(s * .11) * 3
  outPos.lerpVectors(_p, HOME.pos, e); outLook.lerpVectors(SKYCAM.look, HOME.look, e)
}
