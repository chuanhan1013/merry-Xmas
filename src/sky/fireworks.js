// FIREWORKS. Every star is a streak (ribbon) whose head and tail are evaluated analytically:
// p(a) = p0 + v(1-e^-ka)/k  -  terminal-velocity gravity.  One draw call for all shells, one for flashes, one for smoke.
import * as THREE from 'three'
import { ACT, clamp, smooth } from '../show.js'
import { showCamera, fovFor, SKY, PLAZA } from '../layout.js'
import { CAT, polyline } from './shapes.js'

const TAU = Math.PI * 2, SEG = 5
const L = h => new THREE.Color(h)
const P = { gold: L('#ffb347'), warm: L('#ffd9a0'), white: L('#fff2e0'), red: L('#ff2a2a'), ultra: L('#3b3bff'), vio: L('#8a4cff'), cyan: L('#35c8ff'), lav: L('#c9a8ff'), copper: L('#ff7a32'), yel: L('#ffd21f'), pink: L('#ff5a9e') }
// kind: row = star layout, drag, g = terminal fall speed, life, trail seconds, glitter 0..1, crackle 0/1, frac = share of stars used
const K = {
  peony:  { row: 0, k: 2.0, g: 5, life: 2.3, tr: .22, gl: .1, cr: 0 },
  mum:    { row: 0, k: 1.5, g: 6, life: 2.9, tr: .62, gl: .55, cr: 0 },
  crackle:{ row: 0, k: 1.9, g: 5, life: 2.7, tr: .30, gl: .3, cr: 1 },
  willow: { row: 0, k: 1.15, g: 9, life: 5.6, tr: 1.35, gl: 1, cr: 0 },
  ring:   { row: 1, k: 2.0, g: 4, life: 2.4, tr: .22, gl: .1, cr: 0 },
  double: { row: 2, k: 2.0, g: 5, life: 2.6, tr: .26, gl: .1, cr: 0 },
  heart:  { row: 3, k: 2.4, g: 2.6, life: 3.0, tr: .13, gl: 0, cr: 0 },
  cat:    { row: 4, k: 2.6, g: 2.0, life: 3.6, tr: .10, gl: 0, cr: 0 },
  mine:   { row: 5, k: 1.1, g: 13, life: 2.0, tr: .34, gl: .5, cr: 0 },
  palm:   { row: 6, k: 1.4, g: 8, life: 3.4, tr: .95, gl: .8, cr: 0 },
}
const ROWS = 7

export function createFireworks(ctx, noise) {
  const NS = { low: 120, med: 250, high: 440 }[ctx.tier], SLOTS = { low: 14, med: 24, high: 34 }[ctx.tier], SMOKE = { low: 6, med: 12, high: 18 }[ctx.tier]
  let sd = 5; const rnd = () => { sd = sd + 0x6D2B79F5 | 0; let t = Math.imul(sd ^ sd >>> 15, 1 | sd); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
  // ---- star layouts (unit velocities) ----
  const lay = new Float32Array(NS * ROWS * 4), put = (r, i, x, y, z, w) => lay.set([x, y, z, w], (r * NS + i) * 4)
  for (let i = 0; i < NS; i++) {
    const v = 1 - 2 * (i + .5) / NS, a = i * 2.39996, s = Math.sqrt(1 - v * v), j = .93 + rnd() * .12, q = rnd()
    put(0, i, Math.cos(a) * s * j, v * j, Math.sin(a) * s * j, q)
    if (i % 4) { const b = i / NS * TAU, e = .98 + rnd() * .04; put(1, i, Math.cos(b) * e, (rnd() - .5) * .03, Math.sin(b) * e, 0) } else put(1, i, Math.cos(a) * s * .42, v * .42, Math.sin(a) * s * .42, 1)
    const inn = i % 5 < 2, m = inn ? .5 : 1; put(2, i, Math.cos(a) * s * m * j, v * m * j, Math.sin(a) * s * m * j, inn ? 1 : 0)
    const t = i / NS * TAU, l = i % 5 === 0 ? .55 : 1; put(3, i, Math.pow(Math.sin(t), 3) * l, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2.5) / 16 * l, 0, l < 1 ? 1 : 0)
    const c = Math.sqrt(rnd()) * .30, sp = .45 + rnd() * .75; put(5, i, Math.cos(a) * c * sp, sp, Math.sin(a) * c * sp, q)
    const arm = i % 13, sub = Math.floor(i / 13) / Math.ceil(NS / 13), av = 1 - 1.5 * (arm + .5) / 13, aa = arm * 2.39996, as = Math.sqrt(1 - av * av), ln = .72 + .3 * sub; put(6, i, Math.cos(aa) * as * ln + (rnd() - .5) * .05, av * ln + (rnd() - .5) * .05, Math.sin(aa) * as * ln + (rnd() - .5) * .05, sub)
  }
  { const pts = [], add = sp => { pts.length = 0; const f = (x, y) => pts.push([x, y * 1.15 + .42]); polyline(CAT.ears, sp, f); for (const q of CAT.whisk) { polyline(q, sp, f); polyline(q.map((v, i) => i % 2 ? v : -v), sp, f) }
      for (const [ex, ey] of CAT.eyes) { const n = Math.round(1.0 / sp); for (let i = 0; i < n; i++) { const a = i / n * TAU; f(ex + Math.cos(a) * CAT.eyeR[0] * .8, ey + Math.sin(a) * CAT.eyeR[1]) } } return pts.length }
    let sp = .01; while (add(sp) > NS) sp *= 1.03; for (let i = 0; i < NS; i++) { const p = pts[i]; p ? put(4, i, p[0], p[1], 0, 0) : put(4, i, 0, 0, 0, -9) } }
  const tL = new THREE.DataTexture(lay, NS, ROWS, THREE.RGBAFormat, THREE.FloatType); tL.needsUpdate = true
  const TX = 6, dat = new Float32Array(TX * SLOTS * 4), tD = new THREE.DataTexture(dat, TX, SLOTS, THREE.RGBAFormat, THREE.FloatType); tD.needsUpdate = true

  // ---- streak geometry ----
  const vps = (SEG + 1) * 2, attr = new Uint16Array(SLOTS * NS * vps * 4), ind = new Uint32Array(SLOTS * NS * SEG * 6); let o = 0, p = 0
  for (let s = 0; s < SLOTS; s++) for (let i = 0; i < NS; i++) { const b = o / 4; for (let k = 0; k <= SEG; k++) for (const e of [0, 1]) { attr[o++] = s; attr[o++] = i; attr[o++] = k; attr[o++] = e } for (let k = 0; k < SEG; k++) { const q = b + k * 2; ind.set([q, q + 1, q + 2, q + 2, q + 1, q + 3], p); p += 6 } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('aS', new THREE.BufferAttribute(attr, 4)); geo.setAttribute('position', new THREE.BufferAttribute(new Uint8Array(o / 4 * 4), 4)); geo.setIndex(new THREE.BufferAttribute(ind, 1)); geo.setDrawRange(0, 0)
  const DATA = `uniform sampler2D tD, tL; uniform float uPx, uT2; uniform vec2 uRes; uniform vec4 uMask; vec4 D(float s, int i){ return texelFetch(tD, ivec2(i, int(s+.5)), 0); }`
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { tD: { value: tD }, tL: { value: tL }, uPx: ctx.u.uPx, uRes: ctx.u.uRes, uT2: { value: 0 }, uMask: { value: new THREE.Vector4(0, 0, 1, 1) }, uMaskK: { value: 0 } },
    vertexShader: `attribute vec4 aS; ${DATA} uniform float uMaskK; varying vec3 vC; varying vec3 vK;
      float h1(float n){ return fract(sin(n*78.233)*43758.5453); }
      vec4 d0,d1,d2,d3,d4,d5,st; float R;
      vec3 burst(float a){ float k = d4.y, g = d4.z, e = (1.-exp(-k*a))/k; vec3 v = st.xyz; float cy = cos(d5.x), sy = sin(d5.x), cx = cos(d5.y), sx = sin(d5.y);
        v.yz = mat2(cx,sx,-sx,cx)*v.yz; v.xz = mat2(cy,sy,-sy,cy)*v.xz; vec3 q = d0.xyz + v*R*k*e; q.y -= g*(a - e); q.x += .5*a*smoothstep(.4, 3., a); return q; }
      vec3 rise(float q){ float e = 1.-pow(1.-clamp(q,0.,1.), 1.9); vec3 r = mix(d1.xyz, d0.xyz, vec3(q,e,q)); r.x += sin(q*21.+d3.w*9.)*.28*(1.-q); return r; }
      void main(){
        float s = aS.x, id = aS.y, al = aS.z/${SEG}., sd = aS.w*2.-1.; d0=D(s,0); d1=D(s,1); d2=D(s,2); d3=D(s,3); d4=D(s,4); d5=D(s,5);
        float age = d0.w, r1 = h1(id*.317 + d3.w), r2 = h1(id*.711 + d3.w*1.7); st = texelFetch(tL, ivec2(int(id+.5), int(d4.x+.5)), 0); R = d2.w;
        gl_Position = vec4(2.,2.,2.,1.); vC = vec3(0.); vK = vec3(sd, al, 0.);
        vec3 P, Q; vec3 col; float b, wd = .42;
        if (age < 0.) { // rising comet: star 0 is the head, the rest are sparks it sheds
          float q = 1. + age/d1.w; if (q < 0. || id > 26.5) return;
          if (id < .5) { P = rise(q - al*.24); Q = rise(q - al*.24 - .02); b = 2.2*(1.-al)*(1.-.6*q); wd = .55; col = mix(vec3(1.,.72,.38), d2.rgb, .25); if (q - al*.24 < 0.) b = 0.; }
          else { float lag = fract(id/26. + q*2.)*.34, a = lag*d1.w; if (q - lag < 0.) return; P = rise(q-lag); P += vec3(r1-.5, -.4-1.6*a, r2-.5)*a*2.2; P.y += al*.7; Q = P + vec3(0.,.3,0.); b = 1.3*(1.-lag/.34)*(1.-al)*step(.35, h1(id+floor(uT2*24.))); wd = .26; col = vec3(1.,.55,.2); }
        } else {
          if (st.w < -5.) return;
          float life = d3.w > -1. ? d4.w*(.72 + .28*r1) : d4.w, a = age - al*d5.z*min(1., age*1.4+.12); if (a < 0.) a = 0.;
          if (age > life + d5.z*.4) return;
          P = burst(a); Q = burst(a + .03);
          float f = clamp(1. - a/life, 0., 1.), fh = clamp(1. - age/life, 0., 1.);
          col = mix(d2.rgb, d3.rgb, clamp(st.w, 0., 1.)*step(.5, st.w)); // two-colour layouts carry the mix in w
          col = mix(vec3(1.,.93,.82), col, smoothstep(0., .38, age));
          b = pow(f, .75)*(1.35 + 3.4*exp(-age*4.5)) * pow(1.-al, 1.35);
          b *= mix(.22, 1., smoothstep(.05, .5, 1.-exp(-d4.y*a))); // thin out the core so big shells never clip
          float gl = floor(d5.w)/10., cr = step(.05, fract(d5.w)); // glitter, crackle
          float tw = step(.45, h1(id*3.1 + floor(uT2*(11.+r2*9.) + r1*7.) + aS.z*gl*5.)); b *= mix(1., .25 + 1.5*tw, max(gl*.8, smoothstep(.55, .2, fh)*.9));
          if (cr > .5) { float pop = smoothstep(.95, 1.25, age + r2*.5); float on = step(.80, h1(id + floor(uT2*17.)*1.37)); b *= mix(1., on*4.2, pop); vec3 jit = vec3(h1(id+floor(uT2*17.)), h1(id*2.+floor(uT2*17.)), h1(id*3.+floor(uT2*17.)))-.5; P += jit*3.2*pop*on; Q += jit*3.2*pop*on; col = mix(col, vec3(1.,.86,.62), pop*.8); }
        }
        vec4 c0 = projectionMatrix*viewMatrix*vec4(P,1.), c1 = projectionMatrix*viewMatrix*vec4(Q,1.); if (c0.w < 1.) return;
        vec2 t = (c1.xy/c1.w - c0.xy/c0.w)*uRes; t = length(t) > .001 ? normalize(t) : vec2(0.,1.); vec2 n = vec2(-t.y, t.x);
        float px = wd*uPx/c0.w*(1.-al*.55), w = max(px, 1.15); b *= px/w; if (aS.z < .5) c0.xy += t*w/uRes*c0.w*1.2; // round the head
        c0.xy += n*sd*w/uRes*c0.w; gl_Position = c0;
        // keep the sky behind a drone formation calm so it stays readable
        vec2 m = abs(c0.xy/c0.w - uMask.xy)/uMask.zw; b *= mix(1., .16 + .84*smoothstep(.82, 1.25, max(m.x, m.y)), uMaskK);
        vC = col*b; vK = vec3(sd, al, 1.);
      }`,
    fragmentShader: `varying vec3 vC; varying vec3 vK; void main(){ float s = 1.-vK.x*vK.x; gl_FragColor = vec4(vC*s*s*1.25, 1.); }`,
  })
  const streaks = new THREE.Mesh(geo, mat); streaks.frustumCulled = false; streaks.renderOrder = 20

  // ---- flash sprites ----
  const fg = new THREE.BufferGeometry(), fi = new Float32Array(SLOTS * 3); for (let i = 0; i < SLOTS; i++) fi[i * 3] = i; fg.setAttribute('position', new THREE.BufferAttribute(fi, 3)); fg.setDrawRange(0, 0)
  const flashM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: mat.uniforms,
    vertexShader: `${DATA} uniform float uMaskK; varying vec3 vC; void main(){ vec4 a = D(position.x, 0), c = D(position.x, 2); float t = a.w, e = t < 0. ? 0. : exp(-t*7.5); vec4 mv = viewMatrix*vec4(a.xyz,1.); gl_Position = projectionMatrix*mv; if (e < .02 || mv.z > -1.) gl_Position = vec4(2.,2.,2.,1.);
      vec2 m = abs(gl_Position.xy/gl_Position.w - uMask.xy)/uMask.zw; float k = mix(1., .2 + .8*smoothstep(.7, 1.2, max(m.x,m.y)), uMaskK);
      gl_PointSize = min(420., c.w*1.5*uPx/max(1.,-mv.z)); vC = mix(c.rgb, vec3(1.,.9,.78), .5)*e*k; }`,
    fragmentShader: `varying vec3 vC; void main(){ float r = length(gl_PointCoord*2.-1.); if (r>1.) discard; float h = 1.-r; gl_FragColor = vec4(vC*(h*h*h*.55 + 3.*smoothstep(.09,0.,r)), 1.); }` })
  const flashes = new THREE.Points(fg, flashM); flashes.frustumCulled = false; flashes.renderOrder = 21

  // ---- smoke, lit by whatever bursts nearby ----
  const sg = new THREE.InstancedBufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); sg.setIndex([0, 1, 2, 0, 2, 3])
  const sA = new THREE.InstancedBufferAttribute(new Float32Array(SMOKE * 4), 4), sB = new THREE.InstancedBufferAttribute(new Float32Array(SMOKE * 4), 4); sA.setUsage(THREE.DynamicDrawUsage); sB.setUsage(THREE.DynamicDrawUsage)
  sg.setAttribute('iA', sA); sg.setAttribute('iB', sB); sg.instanceCount = 0
  const smoke = new THREE.Mesh(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { tN: { value: noise } },
    vertexShader: `attribute vec4 iA, iB; varying vec2 vU; varying vec4 vB; varying float vS; void main(){ vec4 mv = viewMatrix*vec4(iA.xyz,1.); mv.xy += position.xy*iA.w; vU = position.xy; vB = iB; vS = fract(iA.w*.37 + iA.x*.013); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform sampler2D tN; varying vec2 vU; varying vec4 vB; varying float vS; void main(){ float r = length(vU), n = texture2D(tN, vU*.16 + vS).r, m = texture2D(tN, vU*.38 + vS*2.3).g; float d = smoothstep(1., .15, r + (n-.5)*1.1)*smoothstep(1., .72, r)*(.35+.9*m)*vB.a; gl_FragColor = vec4(vB.rgb*d, d*.35); }` }))
  smoke.frustumCulled = false; smoke.renderOrder = 10

  // ---- choreography ----------------------------------------------------------------------------------------
  // [t, kind, nx, ny, r, colourA, colourB, depth]  nx,ny = screen position (-1..1) from the show camera at that moment
  const S = [], add = (t, k, x, y, r, a, b = a, d = 190) => S.push({ t, k, x, y, r, a, b, d })
  // 76 the lights come back
  add(76, 'willow', 0, .52, 40, P.gold, P.white, 200)
  add(76.05, 'mum', -.62, .30, 24, P.cyan, P.white); add(76.05, 'mum', .62, .30, 24, P.vio, P.white)
  add(76.33, 'peony', -.92, .62, 22, P.lav); add(76.33, 'peony', .92, .62, 22, P.lav)
  for (const s of [-1, 1]) { add(76, 'mine', s * .3, -9, 34, P.gold, P.white, 118); add(76.66, 'mine', s * .62, -9, 28, P.cyan, P.white, 122) }
  add(77, 'double', -.35, .55, 24, P.red, P.warm); add(77.33, 'double', .38, .42, 22, P.ultra, P.lav); add(77.66, 'crackle', 0, .78, 22, P.warm)
  add(78, 'palm', 0, .36, 36, P.gold, P.white, 205); add(78, 'ring', -.72, .5, 20, P.cyan, P.red); add(78, 'ring', .72, .5, 20, P.cyan, P.red); add(78.66, 'peony', -.45, .74, 18, P.pink); add(79, 'peony', .46, .72, 18, P.vio); add(79.33, 'crackle', -.8, .25, 16, P.lav)
  add(80, 'mum', -.5, .62, 28, P.red, P.warm, 215); add(80, 'mum', .5, .62, 28, P.ultra, P.cyan, 215); add(80, 'double', 0, .86, 20, P.warm, P.red, 225); add(81, 'ring', 0, .98, 20, P.lav, P.yel, 225); add(81.5, 'crackle', .82, .34, 16, P.warm)
  add(82, 'willow', -.62, .72, 30, P.gold, P.white, 225); add(82, 'willow', .62, .72, 30, P.gold, P.white, 225); add(83, 'peony', -.9, .1, 15, P.cyan); add(83, 'peony', .9, .1, 15, P.vio)
  // 84-102 supporting shells low at the sides, one on every third bar, never behind the picture
  ;[[86, 'peony', -.78, -.16, 13, P.vio], [87, 'peony', .78, -.14, 13, P.cyan], [89, 'crackle', -.84, -.12, 12, P.warm], [89, 'crackle', .84, -.12, 12, P.warm], [92, 'ring', .80, -.18, 12, P.lav, P.red], [94, 'peony', -.80, -.16, 13, P.cyan], [95, 'crackle', .82, -.12, 12, P.lav], [95.5, 'crackle', -.82, -.12, 12, P.lav], [98, 'double', -.80, -.15, 13, P.red, P.warm], [100, 'double', .80, -.15, 13, P.ultra, P.cyan], [101, 'mum', -.84, -.1, 14, P.gold, P.white], [101, 'mum', .84, -.1, 14, P.gold, P.white]].forEach(a => add(...a))
  // 102-108 finale: the frame around the name burns
  const fin = [P.gold, P.red, P.cyan, P.vio, P.lav, P.warm, P.pink, P.ultra]
  for (let i = 0; i < 6; i++) { const t = 102 + i, a = fin[(i * 3) % 8], b = fin[(i * 5 + 1) % 8], y = .86 - (i % 2) * .06
    add(t, ['mum', 'double', 'crackle'][i % 3], -.56, y, 21, a, b, 215); add(t, ['mum', 'double', 'crackle'][i % 3], .56, y, 21, a, b, 215); add(t + .5, 'crackle', (i % 2 ? .1 : -.1), .95, 18, P.warm, P.white, 225)
    add(t, 'mine', -.44 - .1 * (i % 3), -9, 24, a, P.white, 122); add(t, 'mine', .44 + .1 * (i % 3), -9, 24, a, P.white, 122)
    add(t + .33, 'peony', -.9, -.02 - .16 * (i % 2), 14, b); add(t + .66, 'peony', .9, -.02 - .16 * (i % 2), 14, b) }
  add(108, 'palm', -.7, .82, 28, P.gold, P.white, 220); add(108, 'palm', .7, .82, 28, P.gold, P.white, 220)
  // 109 the last chorus
  for (const [x, y, k, a, b] of [[-.55, .9, 'willow', P.gold, P.white], [.55, .9, 'willow', P.gold, P.white], [0, 1.0, 'mum', P.red, P.warm], [-.95, .35, 'mum', P.cyan, P.white], [.95, .35, 'mum', P.vio, P.white], [-.8, -.12, 'crackle', P.warm, P.white], [.8, -.12, 'crackle', P.warm, P.white]]) add(109, k, x, y, k === 'willow' ? 30 : 22, a, b, 225)
  for (const s of [-1, 1]) { add(109, 'mine', s * .4, -9, 30, P.gold, P.white, 118); add(109.5, 'mine', s * .75, -9, 28, P.red, P.white, 122); add(111, 'peony', s * .84, -.1, 14, P.lav); add(112, 'ring', s * .8, .9, 16, P.cyan, P.red); add(113.5, 'crackle', s * .82, -.14, 12, P.warm); add(115, 'mum', s * .6, .9, 20, P.gold, P.white, 215) }
  add(118, 'heart', -.55, .62, 15, P.red, P.pink, 170); add(120, 'cat', .5, .66, 17, P.white, P.cyan, 170); add(122, 'heart', -.45, .72, 13, P.pink, P.red, 170)
  // 124 last chord: one enormous golden willow behind the tree
  add(124, 'willow', 0, .56, 46, P.gold, P.warm, 165)
  S.forEach((s, i) => { s.seed = (i * .37 + .11) % 1 })
  S.sort((a, b) => a.t - b.t)
  // resolve screen placement -> world, for the current aspect
  const cp = new THREE.Vector3(), cl = new THREE.Vector3(), M = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3()
  function layout(aspect) {
    const hh = Math.tan(THREE.MathUtils.degToRad(fovFor(aspect) / 2)), wide = aspect >= 1
    for (const s of S) {
      showCamera(Math.min(127.9, s.t + (s.t < 80 ? .9 : .5)), aspect, cp, cl); M.lookAt(cp, cl, up)
      const mine = s.k === 'mine'
      v.set(s.x * hh * aspect * s.d * (wide ? .82 : 1), (mine ? 0 : s.y) * hh * s.d, -s.d).applyMatrix4(M).add(cp); if (mine) v.y = 1; else v.y = Math.max(v.y, 16)
      s.p = v.clone(); s.l = new THREE.Vector3(v.x * .86, 0, v.z + 6); s.R = s.r * (wide ? 1.05 : .86); s.up = mine ? .01 : s.t === 76 ? 1.15 : .95 + .25 * s.seed
    }
  }
  // ---- live shells (taps, gestures, encore autopilot) ---------------------------------------------------------
  const live = [], POOL = 12, KINDS = ['mum', 'peony', 'double', 'crackle', 'ring', 'palm', 'heart', 'willow', 'cat'], COLS = [P.cyan, P.gold, P.red, P.lav, P.vio, P.pink, P.warm, P.ultra]; let nLive = 0
  function launch(T, pos, kind, r, delay = 0, a, b, upT) {
    const i = nLive++, u = upT || .75; if (live.length >= POOL + (delay ? 16 : 0)) live.shift()
    const s = { t: T + delay + u, k: kind || KINDS[i % KINDS.length], p: pos.clone(), l: new THREE.Vector3(pos.x * .8, 0, pos.z + 8), R: r, a: a || COLS[(i * 3) % 8], b: b || COLS[(i * 5 + 2) % 8], up: u, seed: (i * .618) % 1 }
    if (s.k === 'cat') { s.a = P.white } if (s.k === 'heart') { s.a = P.red; s.b = P.pink } if (s.k === 'willow' || s.k === 'palm') { s.a = P.gold; s.b = P.white }
    live.push(s); return s
  }

  // ---- per frame ----------------------------------------------------------------------------------------------
  const lights = { pos: Array.from({ length: 4 }, () => new THREE.Vector4()), col: Array.from({ length: 4 }, () => new THREE.Vector3()), sum: new THREE.Color(0, 0, 0) }
  const act = [], sm = []
  const eOf = a => a < 0 ? 0 : Math.exp(-a * 1.7) + 1.2 * Math.exp(-a * 9)
  function update(st, T, cam, focus, fitBox, center) {
    act.length = 0; sm.length = 0
    const scan = s => { const a = T - s.t, k = K[s.k]; if (a < -s.up || a > 7.5) return; s.age = a; s.e = eOf(a) * s.R / 26; if (a < k.life + .8) act.push(s); if (a > .12 && s.k !== 'mine') sm.push(s) }
    if (T > 74 && T < 134) for (const s of S) scan(s)
    for (let i = live.length - 1; i >= 0; i--) { const s = live[i]; if (T - s.t > 8 || T - s.t < -30) live.splice(i, 1) }
    for (const s of live) scan(s)
    const n = Math.min(act.length, SLOTS), off = act.length - n // drop the oldest first
    for (let i = 0; i < n; i++) { const s = act[off + i], k = K[s.k], j = i * TX * 4, flat = s.k === 'heart' || s.k === 'cat'
      dat[j] = s.p.x; dat[j + 1] = s.p.y; dat[j + 2] = s.p.z; dat[j + 3] = s.age
      dat[j + 4] = s.l.x; dat[j + 5] = s.l.y; dat[j + 6] = s.l.z; dat[j + 7] = s.up
      dat[j + 8] = s.a.r; dat[j + 9] = s.a.g; dat[j + 10] = s.a.b; dat[j + 11] = s.R
      dat[j + 12] = s.b.r; dat[j + 13] = s.b.g; dat[j + 14] = s.b.b; dat[j + 15] = s.seed
      dat[j + 16] = k.row; dat[j + 17] = k.k; dat[j + 18] = k.g; dat[j + 19] = k.life
      dat[j + 20] = flat || s.k === 'mine' ? (s.seed - .5) * .3 : s.seed * 6.28; dat[j + 21] = s.k === 'ring' ? .5 + s.seed * .8 : flat ? .1 : s.k === 'mine' ? 0 : s.seed * 2; dat[j + 22] = k.tr; dat[j + 23] = Math.round(k.gl * 10) + (k.cr ? .5 : 0) }
    if (n) tD.needsUpdate = true
    geo.setDrawRange(0, n * NS * SEG * 6); fg.setDrawRange(0, n); streaks.visible = n > 0; flashes.visible = n > 0 && !st.reduced
    mat.uniforms.uT2.value = T % 1000
    // calm window behind the drones, in NDC
    mat.uniforms.uMaskK.value = focus; if (focus > 0 && fitBox) { v.copy(center).project(cam); const z = cam.position.distanceTo(center), hh = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * z; const enc = T > ACT.end ? .68 : 1; mat.uniforms.uMask.value.set(v.x, v.y, fitBox.w * .5 * enc / (hh * cam.aspect), fitBox.h * .5 * enc / hh) }
    // four brightest bursts light clouds, smoke and glass
    lights.sum.setRGB(0, 0, 0); const li = act; for (let i = 0; i < 4; i++) { lights.pos[i].w = 0; lights.col[i].set(0, 0, 0) }
    for (const s of li) { if (s.age < 0) continue; lights.sum.r += s.a.r * s.e; lights.sum.g += s.a.g * s.e; lights.sum.b += s.a.b * s.e
      let m = 0; for (let i = 1; i < 4; i++) if (lights.pos[i].w < lights.pos[m].w) m = i
      if (s.e > lights.pos[m].w) { lights.pos[m].set(s.p.x, s.p.y, s.p.z, s.e); lights.col[m].set(s.a.r, s.a.g, s.a.b).multiplyScalar(s.e) } }
    // smoke
    const ns = Math.min(sm.length, SMOKE), so = sm.length - ns
    for (let i = 0; i < ns; i++) { const s = sm[so + i], a = s.age, g = 1 - Math.exp(-a * 1.2), fade = smooth(.1, .7, a) * (1 - smooth(3, 7.2, a)); let r = .010, gg = .008, b = .022
      for (let q = 0; q < 4; q++) { const l = lights.pos[q]; if (!l.w) continue; const f = .10 / (1 + ((l.x - s.p.x) ** 2 + (l.y - s.p.y) ** 2 + (l.z - s.p.z) ** 2) / 900); r += lights.col[q].x * f; gg += lights.col[q].y * f; b += lights.col[q].z * f }
      sA.setXYZW(i, s.p.x + a * 1.4, s.p.y - 2 + a * .3, s.p.z - 6, s.R * (.55 + .75 * g)); const vis = 1 - focus * .55; sB.setXYZW(i, r * vis, gg * vis, b * vis, fade) }
    sg.instanceCount = ns; smoke.visible = ns > 0; if (ns) { sA.needsUpdate = sB.needsUpdate = true }
  }
  return { objects: [smoke, streaks, flashes], update, layout, launch, lights, KINDS, P }
}
