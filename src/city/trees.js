// Midosuji ginkgo avenue: real branch skeletons (3 variants), each limb wrapped with LEDs following a helix.
import * as THREE from 'three'
import { TREES, PLAZA } from '../layout.js'
import { makeRng, blocked, ADD, chunkOf } from './common.js'

const v3 = (x, y, z) => new THREE.Vector3(x, y, z)
/** skeleton = list of limbs {p:[Vector3], r:[radius], s0: path distance from the root at p[0], lvl} */
function skeleton(seed) {
  const R = makeRng(seed), r = (a, b) => a + (b - a) * R(), limbs = [], H = 9.1
  const limb = (from, dir, len, r0, r1, n, s0, lvl, lift) => {
    const p = [from.clone()], rad = [r0], d = dir.clone().normalize(), c = from.clone()
    for (let i = 1; i <= n; i++) { d.y += lift / n; d.x += r(-.13, .13); d.z += r(-.13, .13); d.normalize(); c.addScaledVector(d, len / n); p.push(c.clone()); rad.push(r0 + (r1 - r0) * i / n) }
    const L = { p, r: rad, s0, lvl, len }; limbs.push(L); return L
  }
  const at = (L, k) => { const f = k * (L.p.length - 1), i = Math.min(L.p.length - 2, f | 0); return { p: L.p[i].clone().lerp(L.p[i + 1], f - i), d: L.p[i + 1].clone().sub(L.p[i]).normalize(), r: L.r[i] + (L.r[i + 1] - L.r[i]) * (f - i) } }
  const trunk = limb(v3(0, 0, 0), v3(r(-.04, .04), 1, r(-.04, .04)), H * .88, .19, .035, 9, 0, 0, .1)
  let az = r(0, 6.28); const nb = 12
  for (let i = 0; i < nb; i++) {
    const k = .27 + .66 * Math.pow(i / (nb - 1), .92), a = at(trunk, k); az += 2.4 + r(-.3, .3)
    const len = (3.35 * (1 - .68 * i / nb)) * r(.86, 1.12), up = .55 + .75 * i / nb
    const B = limb(a.p, v3(Math.cos(az), up, Math.sin(az)), len, a.r * .55, .016, 6, k * H * .88, 1, .85)
    const nt = i < 8 ? 5 : 3
    for (let j = 0; j < nt; j++) {
      const kk = .24 + .64 * (j + r(0, .5)) / nt, q = at(B, kk), sd = j % 2 ? 1 : -1, side = q.d.clone().cross(v3(0, 1, 0)).normalize().multiplyScalar(sd * .85)
      const T = limb(q.p, q.d.clone().multiplyScalar(.75).add(side).add(v3(0, r(.1, .5), 0)), len * r(.30, .46) * (1.15 - kk * .5), q.r * .6, .01, 4, B.s0 + kk * len, 2, .5)
      if (T.len > .75) { const w = at(T, .5); limb(w.p, w.d.clone().add(v3(r(-.7, .7), r(.0, .7), r(-.7, .7))), T.len * .5, w.r * .7, .008, 2, T.s0 + T.len * .5, 3, .3) }
    }
  }
  return limbs
}
function tubes(limbs) {
  const P = [], N = [], S = [], I = [], X = v3(1, 0, 0)
  for (const L of limbs) { const m = L.lvl === 0 ? 7 : L.lvl === 1 ? 4 : 3; let acc = L.s0, b0 = P.length / 3
    for (let i = 0; i < L.p.length; i++) { const d = L.p[Math.min(i + 1, L.p.length - 1)].clone().sub(L.p[Math.max(0, i - 1)]).normalize(), u = d.clone().cross(X).normalize(), w = d.clone().cross(u); if (i) acc += L.p[i].distanceTo(L.p[i - 1])
      for (let j = 0; j <= m; j++) { const a = j / m * 6.2832, n = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a)); P.push(...L.p[i].clone().addScaledVector(n, L.r[i]).toArray()); N.push(n.x, n.y, n.z); S.push(acc, L.lvl === 0 ? j / m * 9 : j / m * (L.lvl === 1 ? 4 : 2), L.lvl === 0 ? 1 : L.lvl === 1 ? .8 : .5) }
      if (i) for (let j = 0; j < m; j++) { const M = m + 1, a = b0 + (i - 1) * M + j, b = a + 1; I.push(a, a + M, b, b, a + M, b + M) } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 3)); g.setIndex(I); return g
}
/** LED positions along limbs, sorted so any prefix is an even subset (distance LOD) */
function leds(limbs, count, seed) {
  const R = makeRng(seed), w = [3.1, 1.25, 1, .8], tot = limbs.reduce((s, L) => s + L.len * w[L.lvl], 0), out = []
  for (const L of limbs) { const n = Math.max(2, Math.round(count * L.len * w[L.lvl] / tot)), turn = L.lvl === 0 ? 2.39996 : 2.2, segs = L.p.length - 1
    for (let i = 0; i < n; i++) { const k = (i + .5) / n, f = k * segs, s = Math.min(segs - 1, f | 0), p = L.p[s].clone().lerp(L.p[s + 1], f - s), d = L.p[s + 1].clone().sub(L.p[s]).normalize(), u = d.clone().cross(v3(1, 0, 0)).normalize(), q = d.clone().cross(u), a = i * turn, rr = L.r[s] + (L.r[s + 1] - L.r[s]) * (f - s) + .028
      p.addScaledVector(u, Math.cos(a) * rr).addScaledVector(q, Math.sin(a) * rr); out.push({ p, s: L.s0 + k * L.len, l: L.lvl, h: R() }) } }
  for (let i = out.length - 1; i > 0; i--) { const j = R() * (i + 1) | 0;[out[i], out[j]] = [out[j], out[i]] }
  return out
}

export function treeSpots() {
  const l = TREES.filter(t => t.z > -250).map(t => ({ ...t }))
  // the avenue opens around the plaza: a horseshoe of trees leaves the camera axis free
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const a = -.95 + i * .27, R = 33; l.push({ x: s * (Math.cos(a) * R + 1), z: PLAZA.z - Math.sin(a) * R, s: 1.02 + .14 * ((i * 5) % 3 - 1), plaza: 1 }) }
  return l.filter(t => !(t.plaza && blocked(t.x, 5, t.z, 2)))
}

export function buildTrees(C, tier, kit) {
  const spots = treeSpots(), g = new THREE.Group(), V = 3, per = { low: 210, med: 470, high: 800 }[tier], R = makeRng(77)
  const sk = [101, 202, 303].map(skeleton), pts = sk.map((s, i) => leds(s, per, 900 + i)), o = new THREE.Object3D()
  const F = []
  // fit each street tree so that no twig crosses a hero board's sight-line: try rotations, then smaller trees
  spots.forEach((t, i) => { t.ry = R() * 6.28; if (t.plaza) return; const L = pts[i % V], ry0 = t.ry; let best = null
    for (const k of [1, .88, .76, .62, .5]) { for (let a = 0; a < 8 && !best; a++) { const ry = ry0 + a * .785, c = Math.cos(ry), s = Math.sin(ry), q = t.s * k; let bad = 0
      for (let j = 0; j < L.length && !bad; j += 2) { const p = L[j].p; if (blocked(t.x + (p.x * c + p.z * s) * q, .12 + p.y * q, t.z + (p.z * c - p.x * s) * q, -.5)) bad++ } if (!bad) best = [ry, q] } if (best) break }
    if (best) [t.ry, t.s] = best; else t.skip = 1 })
  const bark = C.mat(`
    attribute vec3 aS; varying vec3 vC,vP,vE,vS;
    void main(){ vec4 w=instanceMatrix*vec4(position,1.); vP=w.xyz; vec3 n=normalize(mat3(instanceMatrix)*normal); vec3 b=instanceMatrix[3].xyz; float sd=h12(b.xz);
      float on=cityOn(b.z,sd); vec3 v=normalize(cameraPosition-w.xyz);
      vec3 L=cityLight(w.xyz,n); float snow=smoothstep(.45,.8,n.y);
      vC=mix(vec3(.11,.075,.055),vec3(.6,.66,.8),snow*.75)*L*(1.+2.*pow(1.-abs(dot(n,v)),2.));
      /* light thrown on the bark by its own string: brighter along the wrap */
      float ph=beatPhase()*13.-aS.x-1.; float ch=exp(-max(0.,ph)*.7)*step(0.,ph);
      vE=treeCol(b.z+position.y*2.2)*(1.+ch*1.6)*on*(.75+.25*pow(abs(dot(n,v)),1.)); vS=vec3(aS.xy,sd);
      gl_Position=projectionMatrix*viewMatrix*w; }`,
    `varying vec3 vC,vP,vE,vS;
    void main(){ /* the LED string itself: a tight helix of dots, resolved up close, a glowing band further out */
      float row=vS.x*8.5+vS.y*.11; float r=floor(row), a=fwidth(row); vec2 q=vec2(fract(vS.y+r*.37+.0)-.5,(fract(row)-.5)); float h=h12(vec2(floor(vS.y+r*.37),r)+floor(vS.z*50.));
      float d=length(q*vec2(1.,1.)), dots=smoothstep(.24,.08,d)*5.5+smoothstep(.55,.1,d)*.55; float tw=.6+.6*sin(uTime*(1.5+h*3.)+h*60.); float m=mix(dots*tw,.85,smoothstep(.45,1.2,a));
      vec3 c=vC+vE*(.10+m)+vec3(dot(vE,vec3(.33)))*smoothstep(.13,.04,d)*3.*(1.-smoothstep(.3,.9,a))*tw;
      gl_FragColor=vec4(haze(c,vP),1.); }`, {}, { side: THREE.DoubleSide })
  const TC = [-100, -225, -1e9], chunk = TC.map(() => ({ P: [], A: [] }))
  for (let k = 0; k < V; k++) for (let ci = 0, geo = tubes(sk[k]); ci < TC.length; ci++) {
    const mine = spots.filter((t, i) => i % V === k && !t.skip && chunkOf(t.z, TC) === ci); if (!mine.length) continue; const { P, A } = chunk[ci], im = new THREE.InstancedMesh(geo, bark, mine.length)
    mine.forEach((t, i) => {
      o.position.set(t.x, .12, t.z); o.rotation.set(0, t.ry, 0); o.scale.setScalar(t.s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); const sd = R(), q = v3(0, 0, 0)
      pts[k].forEach((l, j) => { q.copy(l.p).applyMatrix4(o.matrix); P.push(q.x, q.y, q.z); A.push(l.s, l.h, j / pts[k].length, sd) })
      for (let j = 0; j < 9; j++) { const l = pts[k][(j * 37 + i * 11) % pts[k].length]; if (l.l) { q.copy(l.p).applyMatrix4(o.matrix); F.push([q.x, q.y - .08, q.z]) } }
      for (let j = 0; j < 5; j++) F.push([t.x + (R() - .5) * 2.6, .16, t.z + (R() - .5) * 2.6, 1])
      // planter with snow + steel ring
      kit.cyl(t.x, .16, t.z, 2, .32, '#2b2833'); kit.cyl(t.x, .3, t.z, 1.75, .12, '#cfd6e6')
    })
    im.frustumCulled = false; im.userData.zMin = Math.min(...mine.map(t => t.z)) - 3; g.add(im)
  }
  const ledMat = C.mat(`
    attribute vec4 aA; varying vec3 vC; varying float vS;
    void main(){
      vec4 mv=modelViewMatrix*vec4(position,1.); float dist=max(.1,-mv.z), on=cityOn(position.z,fract(aA.w+aA.y*.25));
      /* distance LOD: keep a prefix of LEDs, enlarge the survivors */
      float keep=clamp(34./dist,.34,1.); if(aA.z>keep||on<=0.||dist>330.){ gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=0.; return; }
      float raw=(.185/sqrt(keep))*uPx/dist, px=clamp(raw,1.6,64.);
      float tw=.62+.38*sin(uTime*(1.4+aA.y*4.)+aA.y*62.); float fl=step(.93,fract(aA.y*13.7)); tw+=fl*2.4*pow(max(0.,sin(uTime*2.6+aA.y*171.)),14.);
      float ph=beatPhase()*13.-aA.x-abs(position.z-cameraPosition.z)*.012-1.; float ch=exp(-max(0.,ph)*.75)*step(0.,ph);
      float young=uT<72.?1.-smoothstep(0.,40.,position.z-uIgnite):0.;
      vec3 c=treeCol(position.z+position.y*2.2); vec3 hot=mix(c,vec3(.62,.86,1.),.72);
      c=mix(c,hot,clamp(ch*.75+fl*.8+young*.35,0.,1.));
      c*=(tw*1.0+ch*2.3+young*1.1)*on*(1.+.12*uBeat);
      vC=c*3.0*min(1.,raw*raw/(px*px))*exp(-dist*.0042)*(1.-smoothstep(30.,64.,raw)*.8); vS=clamp(px/22.,0.,1.);
      gl_PointSize=px; gl_Position=projectionMatrix*mv; }`, `
    varying vec3 vC; varying float vS;
    void main(){ vec2 p=gl_PointCoord*2.-1.; float d=length(p); if(d>1.) discard;
      float core=smoothstep(.42,.12,d), halo=sq(1.-d)*.30; vec3 c=vC*(core+halo)+vec3(1.)*dot(vC,vec3(.3))*smoothstep(.24,.05,d)*.5;
      gl_FragColor=vec4(c,1.); }`, {}, ADD)
  let count = 0; for (const { P, A } of chunk) { if (!P.length) continue; const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('aA', new THREE.Float32BufferAttribute(A, 4)); const m = new THREE.Points(geo, ledMat); let z = 1e9; for (let i = 2; i < P.length; i += 3) z = Math.min(z, P[i]); m.userData.zMin = z; m.frustumCulled = false; g.add(m); count += P.length / 3 }
  // ginkgo leaves that refused to fall
  const fan = new THREE.BufferGeometry(), fp = [0, -.5, 0], fi = []; for (let i = 0; i <= 6; i++) { const a = -.95 + i * .3167, rr = i === 3 ? .72 : 1; fp.push(Math.sin(a) * rr * .62, Math.cos(a) * rr - .5, Math.abs(i - 3) * .05); if (i) fi.push(0, i, i + 1) }
  fan.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fan.setIndex(fi)
  const lf = new THREE.InstancedMesh(fan, C.mat(`varying vec3 vC,vP; void main(){ vec3 b=instanceMatrix[3].xyz; float h=h12(b.xz); vec3 p=position; float a=b.y>.5?sin(uTime*(1.5+h*2.)+h*40.)*.35:0.; p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz; vec4 w=instanceMatrix*vec4(p,1.); vP=w.xyz;
      vec3 n=normalize(instanceMatrix[2].xyz); vC=vec3(1.,.56,.03)*(cityLight(w.xyz,n)*.9+vec3(.16)*cityOn(b.z,h))*(.8+.5*h); gl_Position=projectionMatrix*viewMatrix*w; }`,
    `varying vec3 vC,vP; void main(){ gl_FragColor=vec4(haze(vC,vP),1.); }`, {}, { side: THREE.DoubleSide }), F.length)
  F.forEach((f, i) => { o.position.set(f[0], f[1], f[2]); o.rotation.set(f[3] ? -1.57 : R() * .8 - .4 + Math.PI, R() * 6.28, R() * 1.2 - .6); if (f[3]) o.rotation.set(-1.57, 0, R() * 6.28); o.scale.setScalar(.085 + R() * .05); o.updateMatrix(); lf.setMatrixAt(i, o.matrix) })
  lf.frustumCulled = false; lf.userData.noReflect = true; g.add(lf)
  return { group: g, spots, count }
}
