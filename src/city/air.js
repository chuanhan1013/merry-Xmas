// Snow volume, fairy strings, lamps, people and cars.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { PLAZA } from '../layout.js'
import { makeRng, blocked, ADD, LAMP0, LIN } from './common.js'

export function buildSnow(C, tier) {
  const n = { low: 1100, med: 2600, high: 5200 }[tier], R = makeRng(3), p = new Float32Array(n * 3), a = new Float32Array(n * 2), g = new THREE.BufferGeometry()
  for (let i = 0; i < n; i++) { p.set([R(), R(), R()], i * 3); a[i * 2] = R(); a[i * 2 + 1] = i < n * .035 ? 2 : i < n * .40 ? 1 : 0 } // 2 bokeh, 1 mid, 0 far
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aA', new THREE.BufferAttribute(a, 2))
  const m = new THREE.Points(g, C.mat(`attribute vec2 aA; varying vec4 vC; varying float vK,vH;
    void main(){ float k=aA.y,h=aA.x; vec3 B=k>1.5?vec3(7.,6.,9.):(k>.5?vec3(26.,20.,30.):vec3(80.,46.,96.)); float sp=(k>1.5?.75:1.15)*(.7+.6*h);
      vec3 q=position*B; q.y-=uTime*sp; q.x+=uTime*.32+sin(uTime*(.5+h)+h*50.)*.35; q.z+=cos(uTime*(.4+h*.7)+h*31.)*.3;
      vec3 c=cameraPosition; vec3 F=-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]); vec3 ctr=c+F*B.z*.46; vec3 w=mod(q-ctr,B)+ctr-B*.5;
      vec4 mv=viewMatrix*vec4(w,1.); float d=max(.05,-mv.z); float size=k>1.5?.020+.022*h:(k>.5?.028+.028*h:.075+.04*h);
      float coc=k>1.5?.018*abs(1./d-1./7.)*7.:0.; float raw=(size+coc*d*.35)*uPx/d*1.6, px=clamp(raw,1.5,56.);
      vec3 L=cityLight(w,vec3(0.,.5,.866)); float vis=step(.15,w.y)*smoothstep(.5,1.4,d);
      vec3 edge=smoothstep(B*.5,B*.38,abs(w-ctr)); vis*=edge.x*edge.y*edge.z;
      float al=k>1.5?.16:.85; al*=min(1.,raw*raw/(px*px)); al*=exp(-d*.012);
      vC=vec4(L*(k>1.5?1.5:1.25)+vec3(.010,.013,.024),al)*vis; vC.rgb*=al; vK=k; vH=h;
      gl_PointSize=px; gl_Position=w.y<.15?vec4(2.,2.,2.,1.):projectionMatrix*mv; }`,
    `varying vec4 vC; varying float vK,vH; void main(){ vec2 p=gl_PointCoord*2.-1.; float d=length(p); float s;
      if(vK>1.5){ float e=.03+.05*vH; s=smoothstep(1.,1.-e*3.,d)*(.55+.45*smoothstep(.5,.95,d)); } else s=smoothstep(1.,.25,d);
      if(s<.01) discard; gl_FragColor=vec4(vC.rgb,vC.a*.8)*s; }`, {}, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }))
  m.frustumCulled = false; m.renderOrder = 20; return m
}

export function buildStrings(C, kit, bulbs) {
  const wire = [], R = makeRng(12)
  const cat = (A, B, sag, seed, mode, cols, step, size) => { const L = Math.hypot(B[0] - A[0], B[2] - A[2]), n = Math.round(L / step); let prev = null
    for (let i = 0; i <= n; i++) { const k = i / n, p = [A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k - sag * 4 * k * (1 - k), A[2] + (B[2] - A[2]) * k]; if (prev) wire.push(...prev, ...p); prev = p; bulbs.add(p[0], p[1] - .09, p[2], size, cols[i % cols.length], mode, mode === 1 ? Math.min(.999, Math.abs(k)) : i, seed) } }
  const W = ['#ffd9a0', '#ffd9a0', '#fff0d8'], M = ['#ffd9a0', '#cdb8f2', '#ffd9a0', '#35c8ff']
  // act 1: eight strings, one per second (k runs left to right, the four notes sweep across)
  for (let i = 0; i < 8; i++) { const z = 9 - i * 5.1; cat([-12.4, 9.6 + (i % 2) * .5, z], [12.4, 9.3 + ((i + 1) % 2) * .7, z - 1.6], 2.1, i, 1, i % 2 ? M : W, .5, .17) }
  // boulevard: high criss-cross above the boards' sight-lines
  for (let z = -52, i = 0; z > -246; z -= 13, i++) { const y = 21.5; cat([-13, y, z], [13, y, z - (i % 2 ? 9 : -4)], 2.2, .05 * i, 4.2, W, .62, .2); for (const s of [-1, 1]) kit.beam([s * 13.4, 15, z + (s > 0 ? -(i % 2 ? 9 : -4) : 0)], [s * 13, y + .3, z + (s > 0 ? -(i % 2 ? 9 : -4) : 0)], .1, '#4a4654') }
  // plaza: a canopy of strings from poles, open in the middle where the tree stands
  for (let i = 0; i < 14; i++) { const a = i / 14 * 6.2832 + .22, b = a + 6.2832 / 14, r = 39, P = q => [Math.cos(q) * r, 9.5, PLAZA.z + Math.sin(q) * r]; if (Math.sin(a) > .9 || Math.sin(b) > .93) continue; const p = P(a); kit.beam([p[0], 0, p[2]], [p[0], 9.7, p[2]], .16, '#4a4654', { cyl: true }); cat(p, P(b), 1.7, .07 * i, 4.2, M, .6, .2) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3))
  const m = new THREE.LineSegments(g, C.mat(`varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, `varying vec3 vP; void main(){ gl_FragColor=vec4(haze(vec3(.010,.010,.018),vP),1.); }`)); m.frustumCulled = false; m.userData.noReflect = true; return m
}

export function buildLamps(C, kit) { // Midosuji-style: slender bronze pole, inverted glass cone, metal hat
  const spots = [[LAMP0.x, LAMP0.z, 0]]; for (let z = 12, i = 1; z > -250; z -= 11.5, i++) for (const s of [-1, 1]) { const x = s * 6.1; if (Math.abs(z - LAMP0.z) < 6 && s > 0) continue; if (!blocked(x, 4.6, z, .5) && !blocked(x, 2.5, z, .4)) spots.push([x, z, i]) }
  for (let i = 0; i < 12; i++) { const a = -.7 + i * .413, r = 25; const x = Math.cos(a) * r, z = PLAZA.z - Math.sin(a) * r; if (Math.abs(x) > 8 || z < PLAZA.z) spots.push([x, z, 90 + i]) }
  const cone = new THREE.CylinderGeometry(.30, .13, .82, 12, 1, true), o = new THREE.Object3D()
  const m = new THREE.InstancedMesh(cone, C.mat(`attribute float aI; varying vec3 vP,vN; varying float vY,vO,vA; void main(){ vec4 w=instanceMatrix*vec4(position,1.); vP=w.xyz; vN=normal; vY=position.y/.82+.5; vA=uv.x; float on=cityOn(w.z,h11(aI)); vO=aI<.5?max(uLamp0*1.15,on):on*(uT<72.?1.:.9); gl_Position=projectionMatrix*viewMatrix*w; }`,
    `varying vec3 vP,vN; varying float vY,vO,vA; void main(){ vec3 V=normalize(cameraPosition-vP); float f=abs(dot(normalize(vN),V)); float rib=smoothstep(.06,.12,abs(fract(vA*6.)-.5)); vec3 e=mix(vec3(1.,.50,.17),vec3(1.,.80,.52),pow(f,2.))*(1.1+2.4*pow(f,3.)*smoothstep(1.1,.35,vY))*mix(.35,1.,rib); gl_FragColor=vec4(haze(e*vO+vec3(.02,.022,.035)*(1.3-f),vP),1.); }`, {}, { side: THREE.DoubleSide }), spots.length)
  cone.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(spots.map(s => s[2])), 1))
  spots.forEach(([x, z], i) => { o.position.set(x, LAMP0.y, z); o.updateMatrix(); m.setMatrixAt(i, o.matrix); const c = '#5a4632'; kit.cyl(x, 1.95, z, .13, 3.9, c); kit.cyl(x, .3, z, .34, .6, c); kit.cyl(x, 3.86, z, .30, .09, c); kit.cyl(x, 4.76, z, .74, .09, c); kit.cyl(x, 4.86, z, .28, .16, c) })
  m.frustumCulled = false
  // soft halo + the visible cone of light of the lonely lamp
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), C.mat(`varying vec2 vU; void main(){ vU=uv*2.-1.; vec4 mv=viewMatrix*vec4(${LAMP0.toArray().map(v => v.toFixed(2)).join(',')},1.); mv.xy+=position.xy*vec2(8.5,8.5); gl_Position=projectionMatrix*mv; }`,
    `varying vec2 vU; void main(){ float d=length(vU); float beam=exp(-abs(vU.x)/(.10+max(0.,-vU.y)*.42)*1.5)*smoothstep(.03,-.10,vU.y)*smoothstep(-1.05,-.1,vU.y); gl_FragColor=vec4(vec3(1.,.52,.20)*uLamp0*(sq(max(0.,1.-d))*.16+pow(max(0.,1.-d),7.)*.5+beam*.05*(1.-d)),1.); }`, {}, ADD)); halo.frustumCulled = false; halo.renderOrder = 15
  return { mesh: m, halo, spots }
}

const paint = (g, r, gg, b, part = 0) => { const n = g.attributes.position.count, c = new Float32Array(n * 4); for (let i = 0; i < n; i++) c.set([r, gg, b, part], i * 4); g.setAttribute('aP', new THREE.BufferAttribute(c, 4)); return g }
export function buildLife(C, tier) {
  const G = new THREE.Group(), R = makeRng(64), o = new THREE.Object3D(), N = v => (v.index ? v.toNonIndexed() : v)
  // ---- people under clear umbrellas, looking up
  const T = (g, x, y, z) => (g.translate(x, y, z), N(g)), legs = [-.1, .1].map(x => paint(T(new THREE.CylinderGeometry(.075, .06, .85, 5), x, .42, 0), .02, .02, .03))
  const coat = paint(T(new THREE.CylinderGeometry(.17, .30, .85, 8), 0, 1.12, 0), 1, 1, 1, 1), head = paint(T(new THREE.SphereGeometry(.13, 8, 6), 0, 1.70, .02), .05, .035, .03), hat = paint(T(new THREE.SphereGeometry(.145, 8, 5, 0, 6.3, 0, 1.5), 0, 1.74, -.01), 1, 1, 1, 2)
  const dome = paint(T(new THREE.SphereGeometry(.66, 10, 4, 0, 6.3, 0, 1.12), .16, 1.52, 0), 1, 1, 1, 3), stick = paint(T(new THREE.CylinderGeometry(.012, .012, .95, 4), .16, 1.65, .05), .3, .3, .35)
  const person = mergeGeometries([...legs, coat, head, hat, dome, stick]), P = [], num = { low: 26, med: 56, high: 90 }[tier]
  for (let i = 0; i < num; i++) { const pl = i % 5 === 4, s = i % 2 ? 1 : -1; let x = s * (8.6 + R() * 2.9), z = 8 - (i / num) * 262 + R() * 3; if (pl) { const a = R() * 6.28, r = 19 + R() * 9; x = Math.cos(a) * r; z = PLAZA.z + Math.sin(a) * r; if (z > PLAZA.z + 14 && Math.abs(x) < 9) x += s * 12 } if (!pl && blocked(x, 1.2, z, .5)) continue; P.push([x, z, pl ? Math.atan2(-x, PLAZA.z - z) : R() * 6.28, R()]) }
  const COL = ['#f3e6d6', '#17141d', '#cdb8f2', '#2a2f48', '#ff2a2a', '#6b5240', '#39323f'].map(LIN), pc = [], pm = new THREE.InstancedMesh(person, C.mat(`attribute vec4 aP; attribute vec4 aC; varying vec3 vC,vP; varying float vA;
    void main(){ vec3 p=position; float w0=sin(uTime*1.1+aC.w*40.); p.x+=w0*.012*p.y; vec4 w=instanceMatrix*vec4(p,1.); vP=w.xyz; vec3 n=normalize(mat3(instanceMatrix)*normal), V=normalize(cameraPosition-vP); float rim=pow(1.-abs(dot(n,V)),2.5);
      vec3 alb=aP.a<.5?aP.rgb:(aP.a<2.5?aC.rgb*.75:vec3(.5)); if(aP.a>1.5&&aP.a<2.5) alb=mix(alb.brg,alb,step(.5,aC.w))*.9; vec3 L=cityLight(w.xyz,n); vC=alb*L*(1.+rim*2.5); if(aP.a>2.5) vC=(L*(.10+.75*rim))*vec3(.8,.9,1.1)+vec3(.01,.012,.02); gl_Position=projectionMatrix*viewMatrix*w; }`,
    `varying vec3 vC,vP; void main(){ gl_FragColor=vec4(haze(vC,vP),1.); }`, {}, { side: THREE.DoubleSide }), P.length)
  P.forEach((q, i) => { o.position.set(q[0], .02, q[1]); o.rotation.set(0, q[2], 0); o.scale.setScalar(.92 + q[3] * .16); o.updateMatrix(); pm.setMatrixAt(i, o.matrix); pc.push(...COL[i * 3 % 7], q[3]) }); person.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(pc), 4)); pm.frustumCulled = false; G.add(pm)
  // ---- taxis
  const prof = [[-2.2, .32], [-2.25, .78], [-1.5, .92], [-.95, 1.42], [.75, 1.44], [1.35, .98], [2.1, .86], [2.22, .5], [2.15, .32]], sh = new THREE.Shape(prof.map(p => new THREE.Vector2(...p))), body = new THREE.ExtrudeGeometry(sh, { depth: 1.66, bevelEnabled: true, bevelSize: .05, bevelThickness: .06, bevelSegments: 1 }); body.translate(0, 0, -.83); body.rotateY(Math.PI / 2); body.deleteAttribute('uv')
  const bx = (x, y, z, a, b, c, r, g, bl, k) => { const q = new THREE.BoxGeometry(a, b, c); q.translate(x, y, z); q.deleteAttribute('uv'); return paint(N(q), r, g, bl, k) }, car = [paint(N(body), 1, 1, 1, 1)]
  for (const s of [-1, 1]) { car.push(bx(s * .885, 1.2, -.05, .05, .30, 1.75, .01, .012, .02, 0)); car.push(bx(s * .62, .70, 2.28, .42, .16, .06, 1, .02, .02, 4), bx(s * .62, .62, -2.27, .38, .17, .08, 1, .92, .78, 5)); for (const z of [-1.35, 1.35]) { const w = new THREE.CylinderGeometry(.33, .33, .2, 10); w.rotateZ(Math.PI / 2); w.translate(s * .8, .33, z); w.deleteAttribute('uv'); car.push(paint(N(w), .012, .012, .016, 0)) } }
  car.push(bx(0, 1.22, 1.22, 1.35, .34, .06, .01, .012, .02, 0), bx(0, 1.22, -1.17, 1.4, .36, .06, .01, .012, .02, 0), bx(0, 1.56, 0, .5, .16, .2, 1, .62, .25, 6)); for (const s of car) s.deleteAttribute('uv')
  const cg = mergeGeometries(car), Q = []; for (let i = 0; i < 7; i++) Q.push([i % 2 ? 2.05 : -2.05, i * 41, i % 2 ? 1 : -1, i + 20])
  const cc = [], cm = new THREE.InstancedMesh(cg, C.mat(`attribute vec4 aP,aM; varying vec3 vC,vP;
    void main(){ vec3 p=position; float dir=aM.z, z=aM.y; if(dir>.5) p.xz=-p.xz; if(abs(dir)>.5) z=30.-mod(aM.y+uTime*(dir<0.?8.5:-9.5)+aM.w*17.,284.); 
      vec4 w=vec4(p+vec3(aM.x,0.,z),1.); vP=w.xyz; vec3 n=normal; if(dir>.5) n.xz=-n.xz; vec3 V=normalize(cameraPosition-vP); float on=abs(dir)>.5?cityOn(z,.1):0.; float rim=pow(1.-abs(dot(n,V)),3.);
      vec3 alb=aP.rgb; if(aP.a>.5&&aP.a<1.5){ float h=fract(aM.w*.37); alb=h<.7?vec3(.014,.015,.022):vec3(.02,.024,.07); alb=mix(alb,vec3(.62,.68,.82),smoothstep(.7,.95,n.y)*(abs(dir)>.5?.25:.95)); }
      vC=alb*cityLight(vP,n)*(1.+rim*2.)+cityLight(vP+vec3(0.,3.,0.),reflect(-V,n))*rim*.12; if(aP.a>3.5) vC=aP.rgb*(aP.a<4.5?2.6:(aP.a<5.5?4.5:1.6))*(aP.a>5.5?cityOn(z,.2):on)+vec3(.004);
      if(uT<13.||uT>71.9) w.y-=50.; /* the street empties for the blackout */ gl_Position=projectionMatrix*viewMatrix*w; }`, `varying vec3 vC,vP; void main(){ gl_FragColor=vec4(haze(vC,vP),1.); }`, {}, { side: THREE.DoubleSide }), Q.length)
  Q.forEach(q => cc.push(...q)); cg.setAttribute('aM', new THREE.InstancedBufferAttribute(new Float32Array(cc), 4)); cm.frustumCulled = false; G.add(cm)
  return G
}

/** wooden Christmas-market huts around the plaza + ferris wheel in the far skyline */
export function buildMarket(kit, bulbs, tier) {
  const R = makeRng(31), W = '#5b3a24'
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const a = -.62 + i * .33, r = 27.5, x = s * (Math.cos(a) * r), z = PLAZA.z - Math.sin(a) * r, ry = Math.atan2(-x, PLAZA.z - z), c = Math.cos(ry), n = Math.sin(ry), at = (lx, y, lz, sx, sy, sz, col, o = {}) => kit.box(x + lx * c + lz * n, y, z - lx * n + lz * c, sx, sy, sz, col, { ry, ...o })
    at(0, .55, .9, 3, 1.1, .12, W); at(0, 1.3, -.9, 3, 2.6, .12, '#a86a34', { e: .42, snow: 0 }); at(-1.45, 1.3, 0, .12, 2.6, 1.8, W); at(1.45, 1.3, 0, .12, 2.6, 1.8, W); at(0, 1.13, 1.0, 3.1, .08, .5, '#7d5535')
    for (const q of [-1, 1]) at(0, 2.95, q * .62, 3.6, .1, 1.62, ['#8a1518', '#2b1a6b', '#8a1518'][i % 3], { rx: q * .5 }); at(0, 2.5, 1.36, 3.5, .06, .1, '#ffd9a0', { e: 2.2, snow: 0 })
    for (let k = 0; k < 7; k++) { const col = ['#ffd21f', '#ff2a2a', '#cdb8f2', '#f3e6d6'][R() * 4 | 0]; at(-1.2 + k * .4, 1.32, .95, .24, .3, .24, col, { e: .5, snow: 0 }); at(-1.2 + k * .4, 1.75, -.7, .26, .34, .2, col, { e: .5, snow: 0 }) } }
  // ferris wheel, far left behind the tree
  const n = { low: 260, med: 620, high: 1200 }[tier], hub = [-48, 38, -474]; for (let i = 0; i < n; i++) { const m = i % 10; if (m < 6) bulbs.add(...hub, .75, '#7a3cff', 4, i / n * 6.2832, .3, m < 4 ? 26 : 23.4); else { const sp = Math.floor(R() * 16); bulbs.add(...hub, .6, '#35c8ff', 4, sp * .3927, .3, 2 + R() * 21) } }
  for (let i = 0; i < 16; i++) bulbs.add(...hub, 2.2, '#ffd9a0', 4, i * .3927 + .19, .4, 27.4)
  for (const s of [-1, 1]) kit.beam([hub[0] + s * 13, 0, hub[2] - 1], [hub[0], hub[1], hub[2] - 1], .9, '#3a3650')
}
