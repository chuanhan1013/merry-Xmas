// The title card: WEI YU in bent glass tube on a steel truss over the street.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { STREET } from '../layout.js'
import { makeRng } from './common.js'
import { FONT } from './shops.js'

const arc = (cx, cy, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] })
// block letters, unit height. o = outline, c = centre strokes
const GLYPH = {
  W: { w: 1.16, o: [[0, 1], [.25, 1], [.345, .40], [.47, .80], [.69, .80], [.815, .40], [.91, 1], [1.16, 1], [.955, 0], [.70, 0], [.58, .40], [.46, 0], [.205, 0]], c: [[[.125, .93], [.33, .10], [.58, .70], [.83, .10], [1.035, .93]]] },
  E: { w: .70, o: [[0, 0], [0, 1], [.70, 1], [.70, .765], [.245, .765], [.245, .615], [.62, .615], [.62, .385], [.245, .385], [.245, .235], [.70, .235], [.70, 0]], c: [[[.62, .885], [.122, .885], [.122, .115], [.62, .115]], [[.21, .5], [.54, .5]]] },
  I: { w: .25, o: [[0, 0], [0, 1], [.25, 1], [.25, 0]], c: [[[.125, .92], [.125, .08]]] },
  Y: { w: .94, o: [[0, 1], [.275, 1], [.47, .655], [.665, 1], [.94, 1], [.5925, .42], [.5925, 0], [.3475, 0], [.3475, .42]], c: [[[.13, .93], [.47, .46], [.47, .08]], [[.81, .93], [.47, .46]]] },
  U: { w: .84, o: [[0, 1], [.245, 1], [.245, .40], ...arc(.42, .40, .175, Math.PI, Math.PI * 2, 6).slice(1), [.595, 1], [.84, 1], [.84, .42], ...arc(.42, .42, .42, 0, -Math.PI, 12).slice(1, -1), [0, .42]], c: [[[.122, .92], [.122, .41], ...arc(.42, .41, .298, Math.PI, Math.PI * 2, 9), [.718, .92]]] },
}
const LETTER_T = [14.33, 14.5, 14.67, 15.0, 15.33] // ignition, on the ostinato grid
export const GATE_FULL = 16

export function buildGate(C, kit, bulbs, tier) {
  const Z = STREET.gateZ, G = new THREE.Group(), H = 2.86, y1 = 12.32, y0 = 9.02, geos = [], faces = [], R = makeRng(9)
  const seg = tier === 'low' ? 5 : 7
  const tube = (pts, closed, rad, z, id, kind, corner = .09, seq0 = 0) => { // round the corners like a glass bender would
    const V = pts.map(p => new THREE.Vector3(p[0], p[1], z)), path = new THREE.CurvePath(), n = V.length, cut = []
    for (let i = 0; i < n; i++) { const p = V[(i - 1 + n) % n], q = V[i], s = V[(i + 1) % n]; if (!closed && (i === 0 || i === n - 1)) { cut.push([q, q]); continue } const c = Math.min(corner, q.distanceTo(p) * .45, q.distanceTo(s) * .45); cut.push([q.clone().lerp(p, c / q.distanceTo(p)), q.clone().lerp(s, c / q.distanceTo(s))]) }
    for (let i = 0; i < n; i++) { if (cut[i][0] !== cut[i][1]) path.add(new THREE.QuadraticBezierCurve3(cut[i][0], V[i], cut[i][1])); if (closed || i < n - 1) { const a = cut[i][1], b = cut[(i + 1) % n][0]; if (a.distanceTo(b) > .002) path.add(new THREE.LineCurve3(a, b)) } }
    // adaptive sampling: 1 point on lines' ends, 5 on bends
    const P = []; for (const c of path.curves) { const m = c.isLineCurve3 ? 1 : 5; for (let i = 0; i < m; i++) P.push(c.getPoint(i / m)) } if (!closed) P.push(V[n - 1].clone())
    addTube(P, closed, rad, id, kind, seq0)
  }
  const addTube = (P, closed, rad, id, kind, seq0 = 0) => {
    const pos = [], nor = [], at = [], idx = [], n = P.length, X = new THREE.Vector3(0, 0, 1); let acc = seq0
    for (let i = 0; i <= (closed ? n : n - 1); i++) { const q = P[i % n], a = P[(i - 1 + n) % n], b = P[(i + 1) % n], d = (closed || (i > 0 && i < n - 1) ? b.clone().sub(a) : i === 0 ? b.clone().sub(q) : q.clone().sub(a)).normalize(), u = d.clone().cross(X).normalize(); if (i) acc += q.distanceTo(P[(i - 1) % n])
      for (let j = 0; j < seg; j++) { const t = j / seg * 6.2832, N = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(X, Math.sin(t)); pos.push(q.x + N.x * rad, q.y + N.y * rad, q.z + N.z * rad); nor.push(N.x, N.y, N.z); at.push(id, kind, acc) }
      if (i) for (let j = 0; j < seg; j++) { const a0 = (i - 1) * seg + j, b0 = (i - 1) * seg + (j + 1) % seg; idx.push(a0, b0, a0 + seg, b0, b0 + seg, a0 + seg) } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aL', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(idx); geos.push(g)
  }
  const inset = (o, k) => { // move each vertex along the corner bisector (positive = outward for clockwise/ccw detected)
    let area = 0; o.forEach((p, i) => { const q = o[(i + 1) % o.length]; area += p[0] * q[1] - q[0] * p[1] }); const sg = area > 0 ? 1 : -1
    return o.map((p, i) => { const a = o[(i - 1 + o.length) % o.length], b = o[(i + 1) % o.length], n = (u, v) => { const x = v[0] - u[0], y = v[1] - u[1], l = Math.hypot(x, y); return [y / l * sg, -x / l * sg] }, n1 = n(a, p), n2 = n(p, b), d = 1 + n1[0] * n2[0] + n1[1] * n2[1], m = Math.min(1.8, 1 / Math.max(.3, d)); return [p[0] + (n1[0] + n2[0]) * k * m, p[1] + (n1[1] + n2[1]) * k * m] }) }
  const word = (s, y, id0) => {
    const gap = .115, total = [...s].reduce((a, c) => a + GLYPH[c].w, 0) + gap * (s.length - 1); let x = -total * H / 2, seq = 0
    ;[...s].forEach((ch, i) => { const g = GLYPH[ch], T = p => [x + p[0] * H, y + p[1] * H], id = id0 + i
      const sh = new THREE.Shape(g.o.map(p => new THREE.Vector2(...T(p)))), ex = new THREE.ExtrudeGeometry(sh, { depth: .42, bevelEnabled: false }); ex.translate(0, 0, Z); ex.deleteAttribute('uv'); ex.setAttribute('aL', new THREE.Float32BufferAttribute(new Float32Array(ex.attributes.position.count).map(() => id), 1)); faces.push(ex.toNonIndexed ? (ex.index ? ex.toNonIndexed() : ex) : ex)
      tube(inset(g.o, .030).map(T), true, .075, Z + .62, id, 0, .16)      // hot red outline, proud of the face
      tube(inset(g.o, -.040).map(T), true, .040, Z + .58, id, 1, .10)     // cream inner line
      for (const st of g.c) { const q = st.map(T); for (let k = 0; k < q.length - 1; k++) seq = bulbs.line([...q[k], Z + .52], [...q[k + 1], Z + .52], .25, .23, '#ffd9a0', 3, seq, .1 * id) }
      for (const p of inset(g.o, .030)) { const t = T(p); kit.beam([t[0], t[1], Z + .1], [t[0], t[1], Z + .60], .05, '#8d8894', { cyl: true, snow: 0 }) }
      x += (g.w + gap) * H })
    return total * H
  }
  word('WEI', y1, 0); const wu = word('YU', y0, 3)
  // ---- flanks of YU: neon snow-stars, and a cat (it is always that hat) on top of the truss
  const star = (cx, cy, r, id) => { for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + Math.PI / 6, d = [Math.cos(a), Math.sin(a)], e = s => { const b = a + s * .75, m = r * .58; return [[cx + d[0] * m, cy + d[1] * m], [cx + d[0] * m + Math.cos(b) * r * .34, cy + d[1] * m + Math.sin(b) * r * .34]] }
      addTube([new THREE.Vector3(cx + d[0] * .12, cy + d[1] * .12, Z + .45), new THREE.Vector3(cx + d[0] * r, cy + d[1] * r, Z + .45)], false, .042, id, 2); for (const s of [-1, 1]) addTube(e(s).map(p => new THREE.Vector3(p[0], p[1], Z + .45)), false, .034, id, 2) } }
  for (const s of [-1, 1]) { star(s * (wu / 2 + 1.25), y0 + H * .62, .92, 5); star(s * (wu / 2 + 2.75), y0 + H * .30, .6, 5); star(s * 4.95, y1 + H * .55, .72, 5) }
  const cat = [[-.62, 0], [-.70, .95], [-.36, .66], [.0, .72], [.36, .66], [.70, .95], [.62, 0], [.35, -.32], [-.35, -.32]].map(p => [p[0] * .9, y1 + H + 1.25 + p[1] * .9])
  tube(cat, true, .05, Z + .5, 5, 3, .28); for (const s of [-1, 1]) { tube([[s * .22 * .9, y1 + H + 1.42], [s * .22 * .9, y1 + H + 1.22]], false, .045, 5, 3, .1); for (const q of [-1, 1]) tube([[s * .36, y1 + H + 1.16 + q * .06], [s * 1.02, y1 + H + 1.16 + q * .18]], false, .025, Z + .5, 5, 3) }
  // ---- sunburst: rays of tube racing outward behind the letters on every downbeat
  const cx = 0, cy = 11.6; for (let i = 0; i < 37; i++) { const a = -.35 + (Math.PI + .7) * i / 36, d = [Math.cos(a), Math.sin(a)], r0 = 5.0 + (i % 2) * .5, r1 = Math.min(i % 2 ? 8.3 : 7.2, 9.3 / Math.max(.02, Math.abs(d[0])), d[1] < 0 ? 3.0 / -d[1] : 99); if (r1 - r0 > .6) addTube([new THREE.Vector3(cx + d[0] * r0, cy + d[1] * r0, Z - .1), new THREE.Vector3(cx + d[0] * r1, cy + d[1] * r1, Z - .1)], false, .05, 6, 4, r0) }
  // ---- steel
  const S = '#4c4858'
  for (const s of [-1, 1]) { kit.truss([s * 10.4, 0, Z - .4], [s * 10.4, 17.4, Z - .4], 1, .13, 1.15, S, [0, 0, 1]); kit.box(s * 10.4, .25, Z - .4, 1.7, .5, 1.7, '#5a5664') }
  kit.truss([-10.4, 15.95, Z - .6], [10.4, 15.95, Z - .6], .8, .11, .9, S); kit.truss([-10.4, 12.15, Z - .6], [10.4, 12.15, Z - .6], .32, .08, .7, S); kit.truss([-10.4, 8.58, Z - .6], [10.4, 8.58, Z - .6], .42, .09, .7, S)
  for (let x = -9; x <= 9; x += 3) kit.beam([x, 8.6, Z - .5], [x, 15.9, Z - .5], .09, S)
  kit.box(6.9, 9.0, Z - .5, .9, .7, .5, '#6c6874'); kit.box(-7.4, 9.0, Z - .5, .7, .9, .5, '#6c6874') // transformers
  // marquee frame
  let s = 0; for (const [p, q] of [[[-9.7, 8.52, Z], [9.7, 8.52, Z]], [[-9.7, 15.72, Z], [9.7, 15.72, Z]]]) { bulbs.line(p, q, .36, .2, '#ffd9a0', 3, 0, .6); bulbs.line([p[0], p[1] - .26, p[2]], [q[0], q[1] - .26, q[2]], .36, .15, '#ff2a2a', 3, 3, .6) }
  for (const s of [-1, 1]) for (const e of [-.5, .5]) bulbs.line([s * 10.4 + e, .8, Z + .15], [s * 10.4 + e, 17.2, Z + .15], .42, .17, e * s > 0 ? '#7a3cff' : '#35c8ff', 3, 0, .3)
  // small light box: 本日主演
  const c = document.createElement('canvas'); c.width = 512; c.height = 112; const g = c.getContext('2d'); g.fillStyle = '#fff4e2'; g.fillRect(0, 0, 512, 112); g.strokeStyle = '#ff2a2a'; g.lineWidth = 7; g.strokeRect(8, 8, 496, 96); g.fillStyle = '#e01616'; g.font = `74px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; const text = '本日主演'; for (let i = 0; i < 4; i++) g.fillText(text[i], 90 + i * 111, 60)
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4
  for (const s of [-1, 1]) { const bx = new THREE.Mesh(new THREE.PlaneGeometry(3.3, .74), C.mat(`varying vec2 vU; varying vec3 vP; void main(){ vU=uv; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`, `varying vec2 vU; varying vec3 vP; uniform sampler2D tA; void main(){ gl_FragColor=vec4(haze(texture2D(tA,vU).rgb*(1.15*min(uGate,1.15)+.012),vP),1.); }`, { tA: { value: tx } })); bx.position.set(s * 6.2 , 16.0 - 0.02, Z + .1); if (s < 0) G.add(bx) }
  G.children[0].position.x = 0; kit.box(0, 15.98, Z - .08, 3.5, .9, .3, '#3a3644')
  // ---- materials
  const LT = LETTER_T.map(t => t.toFixed(3)).join(','), on = `
    float gateOn(float id,float seq){ if(uT<14.3) return 0.; if(uT>=72.&&uT<76.) return 0.; float t0=id>5.5?${GATE_FULL.toFixed(2)}:(id>4.5?15.67:0.); float T[5]; T[0]=${LETTER_T[0].toFixed(3)};T[1]=${LETTER_T[1].toFixed(3)};T[2]=${LETTER_T[2].toFixed(3)};T[3]=${LETTER_T[3].toFixed(3)};T[4]=${LETTER_T[4].toFixed(3)};
      if(id<4.5) t0=id<.5?T[0]:(id<1.5?T[1]:(id<2.5?T[2]:(id<3.5?T[3]:T[4]))); float d=uT-t0; if(d<0.) return 0.;
      float st=d<.75?step(.45+.0*d,h11(floor(uT*20.)+id*13.))*mix(.35,1.1,d/.75):1.; float hit=uT-${GATE_FULL.toFixed(2)}; float s=hit>0.?1.+.9*exp(-hit*2.8):.8;
      float buzz=id>3.5&&id<4.5?1.-.55*step(.93,h11(floor(uTime*13.)))*step(.72,h11(floor(uTime*.7))):1.; return st*s*buzz; }`
  const tubes = new THREE.Mesh(mergeGeometries(geos), C.mat(on + `attribute vec3 aL; varying vec3 vN,vP,vL; varying float vI; void main(){ vN=normal; vP=position; vL=aL; vI=gateOn(aL.x,aL.z); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, `
    varying vec3 vN,vP,vL; varying float vI;
    void main(){ vec3 V=normalize(cameraPosition-vP), n=normalize(vN); float f=max(0.,dot(n,V)); vec3 c; float k=vL.y;
      if(k<.5) c=vec3(1.,.022,.022); else if(k<1.5) c=vec3(1.,.62,.32); else if(k<2.5) c=vec3(.05,.52,1.); else if(k<3.5) c=vec3(.62,.38,1.); else c=mix(vec3(.02,.03,1.),vec3(.25,.04,1.),.5+.5*sin(vP.x*.5));
      float I=vI; if(k>3.5){ float w=fract(vL.z*.16-beatPhase()*1.0-.1); I*=.25+1.9*pow(1.-w,3.); }
      vec3 em=c*(1.3+1.1*f)+(k<.5?vec3(1.,.30,.22):mix(c,vec3(1.),.7))*pow(f,6.)*1.1; if(k>1.5) em*=.95; if(k<1.5&&k>.5) em*=.62;
      vec3 r=reflect(-V,n); vec3 glass=vec3(.05,.05,.065)*cityLight(vP,n)*2.+vec3(.30,.34,.5)*pow(max(0.,dot(r,normalize(vec3(-.33,.8,.5)))),24.)*.35+vec3(.02,.025,.05)*pow(1.-f,3.);
      gl_FragColor=vec4(haze(glass+em*I,vP),1.); }`))
  const face = new THREE.Mesh(mergeGeometries(faces), C.mat(on + `attribute float aL; varying vec3 vN,vP; varying float vI; void main(){ vN=normal; vP=position; vI=gateOn(aL,0.); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, `
    varying vec3 vN,vP; varying float vI; void main(){ vec3 b=vN.z>.5?vec3(.16,.010,.016):vec3(.10,.09,.11); vec3 c=b*cityLight(vP,vN)*1.2; if(vN.z>.5) c+=vec3(.26,.008,.010)*vI*(.75+.25*uBeat); else c+=vec3(.30,.02,.02)*vI*.5; gl_FragColor=vec4(haze(c,vP),1.); }`, {}, { side: THREE.DoubleSide }))
  tubes.frustumCulled = face.frustumCulled = false; G.add(face, tubes)
  return G
}
/** overall gate glow for the light-field (JS mirror of the shader envelope) */
export function gateGlow(t) { if (t < LETTER_T[0] || (t >= 72 && t < 76)) return 0; let n = 0; LETTER_T.forEach((a, i) => { if (t > a) n += t - a < .75 && ((Math.sin(Math.floor(t * 20) * 12.9898 + i * 78.2) * 43758.5) % 1 + 1) % 1 < .45 ? 0 : .15 }); const h = t - GATE_FULL; return n + (h > 0 ? .25 + 1.1 * Math.exp(-h * 2.2) : 0) }
