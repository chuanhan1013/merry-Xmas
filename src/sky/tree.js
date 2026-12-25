// THE GIANT TREE. Real boughs (instanced, alpha-cut), string lights that hang on those boughs, an LED ticker
// spiralling up, glass baubles as ray-shaded impostors, 15 framed photo ornaments, a faceted star.
import * as THREE from 'three'
import { PLAZA, BOARDS } from '../layout.js'
import { smooth, ACT } from '../show.js'

const TAU = Math.PI * 2, H = PLAZA.treeH, RT = PLAZA.treeR, Y0 = 3.2, HT = H - Y0 // needles start above a short trunk
const TIERS = 13
const env = h => RT * (.055 + .945 * Math.pow(1 - h, .86)) // outer envelope, h 0..1
const TURNS = 5.4
const wake = `uniform float uWake; // spiral front climbs the tree: s = height + a bit of angle
  float lit(vec3 p){ float a = atan(p.z, p.x)/6.2831853 + .5, s = (p.y-${Y0.toFixed(1)})/${HT.toFixed(1)}*.93 + a*.07; return smoothstep(0., .035, uWake*1.10 - s); }
  float front(vec3 p){ float a = atan(p.z, p.x)/6.2831853 + .5, s = (p.y-${Y0.toFixed(1)})/${HT.toFixed(1)}*.93 + a*.07; float x = (uWake*1.10 - s)*22.; return exp(-x*x*.6)*step(.001,uWake)*step(uWake,.999); }`
// animated colour programme of the string lights: palette A <-> B travelling waves
const palette = `uniform float uT2,uBeat; uniform vec3 uPA,uPB,uPC;
  vec3 prog(vec3 p, float r){ float a = atan(p.z,p.x), h = (p.y-${Y0.toFixed(1)})/${HT.toFixed(1)}; float w = .5+.5*sin(h*13. - uT2*1.35 + a*2.), w2 = .5+.5*sin(a*3. + h*22. + uT2*.9);
    vec3 c = mix(uPA, uPB, smoothstep(.25,.75,w)); return mix(c, uPC, smoothstep(.55, .95, w2*(.6+.6*r))); }`

export async function createTree(ctx, noise, lights) {
  const tier = ctx.tier, q = { low: .55, med: 1, high: 1.7 }[tier], g = new THREE.Group(); g.position.set(0, 0, PLAZA.z)
  let sd = 33; const rnd = () => { sd = sd + 0x6D2B79F5 | 0; let t = Math.imul(sd ^ sd >>> 15, 1 | sd); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
  const U = { uWake: { value: 0 }, uT2: { value: 0 }, uBeat: ctx.u.uBeat, uTime: ctx.u.uTime, uPx: ctx.u.uPx, uPower: ctx.u.uPower, uPA: { value: new THREE.Color() }, uPB: { value: new THREE.Color() }, uPC: { value: new THREE.Color() }, uSky: { value: lights.sum }, tN: { value: noise }, uGain: { value: 1 }, uPulse: { value: -9 } }
  const Mat = (o, un = {}) => new THREE.ShaderMaterial({ uniforms: { ...U, ...un }, ...o })
  const add = (geo, mat, order = 0) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; g.add(m); return m }

  // ---- dark heart: trunk + stacked skirts, so nothing shows through -----------------------------------------
  { const pts = []; pts.push(new THREE.Vector2(1.5, 0), new THREE.Vector2(1.25, Y0 + 1)); for (let i = 0; i < TIERS; i++) { const h0 = i / TIERS, h1 = (i + 1) / TIERS; pts.push(new THREE.Vector2(env(h0) * .74, Y0 + h0 * HT + .6), new THREE.Vector2(env(h1) * .55, Y0 + h1 * HT)) } pts.push(new THREE.Vector2(0, H))
    add(new THREE.LatheGeometry(pts, 28), Mat({ side: THREE.DoubleSide, vertexShader: `${wake} ${palette} varying vec3 vP; varying float vL; void main(){ vP = position; vL = lit(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `${palette} varying vec3 vP; varying float vL; void main(){ gl_FragColor = vec4(vec3(.0012,.0018,.0045) + prog(vP,.2)*.020*vL, 1.); }` })) }

  // ---- boughs ------------------------------------------------------------------------------------------------
  const boughTex = (() => { // a fir spray: needles in a fan along a central twig, R = light, G = snow
    const W = 256, Hh = 128, c = document.createElement('canvas'); c.width = W; c.height = Hh; const x = c.getContext('2d'); x.lineCap = 'round'
    const twig = (x0, y0, x1, y1, len) => { const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 2.1), a = Math.atan2(y1 - y0, x1 - x0); x.strokeStyle = 'rgb(60,0,0)'; x.lineWidth = 2.4; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke()
      for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const k = i / n, px = x0 + (x1 - x0) * k, py = y0 + (y1 - y0) * k, b = a + s * (.95 - k * .45) + (rnd() - .5) * .3, l = len * (.75 + rnd() * .5) * (1 - k * .45), v = 80 + rnd() * 150 | 0; x.strokeStyle = `rgb(${v},${rnd() < .3 ? 170 : 30},0)`; x.lineWidth = 1.7; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(b) * l, py + Math.sin(b) * l); x.stroke() } }
    for (let i = 0; i < 6; i++) { const k = .06 + i * .13, l = 62 * (1 - k * .75); for (const s of [-1, 1]) twig(k * W, 64, k * W + l * .95, 64 + s * l * .72, 11) } twig(2, 64, 250, 64, 15)
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t
  })()
  const bough = (h, a, len, x, y) => { // point on a bough: x 0..1 along, y lateral (world), returns [px,py,pz]; must match GLSL below
    const r0 = env(h) * .97 + .35 - len, r = r0 + x * len, drop = -(x * x * .34 - x * x * x * x * .12) * len, X = Math.cos(a), Z = Math.sin(a)
    return [X * r - Z * y, Y0 + h * HT + drop + .9, Z * r + X * y]
  }
  const list = []
  for (let i = 0; i < TIERS * 2; i++) { const h = (i + .15) / (TIERS * 2) * .975, r = env(h), n = Math.max(5, Math.round((7 + r * 2.0) * (q > 1 ? 1.35 : q < 1 ? .8 : 1))), len = Math.max(1.2, r * .52 + .7); for (let j = 0; j < n; j++) list.push({ h: h + (rnd() - .5) * .014, a: (j + (i % 2) * .5 + (rnd() - .5) * .35) / n * TAU, l: len * (.88 + rnd() * .22), w: Math.max(1.0, TAU * r / n * .82 + .35), r: rnd() }) }
  { const pos = [], uv = [], ind = [], sg = 3; for (const cross of [0, 1]) for (let i = 0; i <= sg; i++) for (const e of [-1, 1]) { pos.push(i / sg, e, cross); uv.push(i / sg, e * .5 + .5) }
    for (const c of [0, 1]) for (let i = 0; i < sg; i++) { const b = c * (sg + 1) * 2 + i * 2; ind.push(b, b + 1, b + 2, b + 2, b + 1, b + 3) }
    const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ind)
    const A = new Float32Array(list.length * 4), B = new Float32Array(list.length); list.forEach((b, i) => { A.set([b.h, b.a, b.l, b.w], i * 4); B[i] = b.r }); geo.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); geo.setAttribute('iR', new THREE.InstancedBufferAttribute(B, 1)); geo.instanceCount = list.length
    const m = Mat({ side: THREE.DoubleSide, alphaToCoverage: tier !== 'low',
      vertexShader: `attribute vec4 iA; attribute float iR; ${wake} varying vec2 vU; varying vec3 vP; varying float vL,vF,vR,vX,vUp; uniform float uTime;
        void main(){ float h = iA.x, a = iA.y, len = iA.z, x = position.x, y = position.y*iA.w*.5*(position.z < .5 ? 1. : .0), up = position.z > .5 ? position.y*iA.w*.36 : 0.;
          float r = ${RT.toFixed(1)}*(.055+.945*pow(1.-h,.86))*.97 + .35 - len + x*len, drop = -(x*x*.34 - x*x*x*x*.12)*len - (position.z < .5 ? abs(position.y)*.20*len*x*(1.-x*.5) : 0.); float X = cos(a), Z = sin(a);
          vec3 p = vec3(X*r - Z*y, ${Y0.toFixed(1)} + h*${HT.toFixed(1)} + drop + .9 + up, Z*r + X*y); p.y += sin(uTime*.9 + a*3. + h*20.)*.05*x*x;
          vU = uv; vP = p; vL = lit(p); vF = front(p); vR = iR; vX = x; vUp = position.z; gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
      fragmentShader: `${palette} uniform sampler2D tB; uniform vec3 uSky; uniform float uPower; varying vec2 vU; varying vec3 vP; varying float vL,vF,vR,vX,vUp;
        void main(){ vec4 t = texture2D(tB, vU); float w = fwidth(t.a)+.001, al = clamp((t.a-.32)/w+.5, 0., 1.); if (al < .06) discard; t.rgb /= max(t.a,.2);
          float n = t.r, tip = smoothstep(.15, 1., vX), snow = t.g*smoothstep(.2,.9,vX)*(vUp<.5?1.:.55);
          vec3 col = prog(vP, vR); // needles are lit by the bulbs that sit in them
          vec3 c = vec3(.003,.006,.013)*(.4+n);  // moonlight
          c += mix(vec3(.004,.085,.062), vec3(.010,.16,.12), vR)*n*n*(.10+.90*tip)*vL*1.5;
          c += col*(n*.62+.03)*(.02+.17*tip*tip)*vL + mix(col, vec3(.9,.95,1.), .55)*snow*.15*vL;
          c += snow*vec3(.010,.012,.022) + (n*.25+snow*.35)*tip*uSky*.055 + vec3(1.,.70,.42)*vF*n*.7;
          gl_FragColor = vec4(c, al); }` }, { tB: { value: boughTex } })
    add(geo, m) }

  // ---- string lights hanging on those boughs + garland swags between tips -------------------------------------
  { const n = Math.round({ low: 3000, med: 6200, high: 11000 }[tier]), P = [], A = []
    const put = (p, size, kind) => { P.push(...p); A.push(size, rnd(), kind) }
    for (let i = 0; i < n * .62; i++) { const b = list[(rnd() * list.length) | 0], x = .28 + .74 * Math.sqrt(rnd()), y = (rnd() - .5) * b.w * .8 * (1.1 - x * .6), p = bough(b.h, b.a, b.l, x, y); p[1] += .12 + (rnd() - .3) * .25; put(p, .17 + .06 * rnd(), 0) }
    // garlands: catenaries of warm micro-lights, evenly spaced => structure the eye can follow
    const gn = Math.round(n * .30), T2 = 9; let tot = 0; for (let i = 0; i < T2; i++) tot += env((i + .5) / T2)
    for (let i = 0; i < T2; i++) { const h = (i + .55) / T2 * .95, r = env(h) + .55, m = Math.round(gn * env((i + .5) / T2) / tot), sw = Math.max(5, Math.round(r * 1.05)); for (let j = 0; j < m; j++) { const u = j / m, s = (u * sw) % 1, sag = (4 * s * (1 - s)) * (.55 + r * .085), a = u * TAU + i; put([Math.cos(a) * (r + .1), Y0 + h * HT - sag + .7, Math.sin(a) * (r + .1)], .19, 1) } }
    for (let i = 0; i < n * .08; i++) { const b = list[(rnd() * list.length) | 0], p = bough(b.h, b.a, b.l, 1.0, 0); p[1] -= .15; put(p, .46, 2) }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('aS', new THREE.Float32BufferAttribute(A, 3))
    const m = new THREE.Points(geo, Mat({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 aS; uniform float uPx,uTime,uGain,uPulse; ${wake} ${palette} varying vec3 vC;
        void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*mv; float px = uPx/max(1.,-mv.z), s = aS.x*px, sz = max(s, 1.25);
          float tw = .55 + .45*sin(uTime*(1.2+aS.y*4.) + aS.y*60.), sp = pow(max(0., sin(uTime*(.35+aS.y*.5) + aS.y*90.)), 40.);
          vec3 c = aS.z < .5 ? prog(position, aS.y) : aS.z < 1.5 ? mix(vec3(1.,.62,.27), vec3(1.,.80,.55), aS.y) : (aS.y < .28 ? vec3(1.,.035,.02) : aS.y < .62 ? vec3(1.,.52,.16) : prog(position, 1.));
          float b = (aS.z < .5 ? 1.15*tw + 3.*sp : aS.z < 1.5 ? .85 + 1.2*pow(.5+.5*sin(atan(position.z,position.x)*8. + position.y*.6 - uT2*3.), 4.) : 1.5 + .8*uBeat);
          float pr = (length(position-vec3(0.,20.,0.)) - uPulse*34.)*.32; b *= 1. + 2.2*exp(-pr*pr)*step(0., uPulse);
          float l = lit(position), f = front(position); vC = c*b*l*uGain*min(1., s/sz*s/sz + .08) + vec3(1.,.80,.55)*f*1.5;
          vC += step(.94, aS.y)*vec3(.05,.045,.14)*(.6+.4*sin(uTime*.8+aS.y*200.))*(1.-l); // standby LEDs while asleep
          // facing: lights on the far side are hidden by depth, dim those at the silhouette a little
          gl_PointSize = sz*2.9; }`,
      fragmentShader: `varying vec3 vC; void main(){ float r = length(gl_PointCoord*2.-1.); if (r > 1.) discard; float c = smoothstep(.52,.20,r), h = (1.-r)*(1.-r); float l = max(vC.r,max(vC.g,vC.b)); gl_FragColor = vec4(mix(vC, vec3(l), .10)*c*1.35 + vC*h*.10, 1.); }` })); m.frustumCulled = false; m.renderOrder = 6; g.add(m) }

  // ---- LED ticker ribbon ---------------------------------------------------------------------------------------
  { const txt = 'WEI YU ✦ 聖誕快樂 ✦ MERRY CHRISTMAS ✦ '; const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 2048; c.height = 64
    const font = '46px Bungee, Round, "WenQuanYi Zen Hei", sans-serif'; x.font = font; const w = x.measureText(txt).width; x.fillStyle = '#000'; x.fillRect(0, 0, 2048, 64); x.setTransform(2048 / w, 0, 0, 1, 0, 0); x.font = font; x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(txt, 0, 34)
    const tex = new THREE.CanvasTexture(c); tex.wrapS = THREE.RepeatWrapping; tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 8
    const S = Math.round(TURNS * 56), pos = [], uv = [], ind = []; let len = 0, px, py, pz
    for (let i = 0; i <= S; i++) { const h = -.01 + i / S * .955, a = -i / S * TURNS * TAU + 1.2, r = env(Math.max(0, h)) + 1.45, y = Y0 + h * HT, X = Math.cos(a) * r, Z = Math.sin(a) * r, wd = 1.15 * (1 - .62 * i / S); if (i) len += Math.hypot(X - px, y - py, Z - pz) / wd; px = X; py = y; pz = Z; pos.push(X * 1.012, y - wd, Z * 1.012, X * .985, y + wd, Z * .985); uv.push(len, 0, len, 1); if (i < S) { const b = i * 2; ind.push(b, b + 1, b + 2, b + 2, b + 1, b + 3) } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ind)
    const rep = 2 * 64 / w // v spans 2 units per ribbon height
    add(geo, Mat({ side: THREE.DoubleSide, vertexShader: `${wake} varying vec2 vU; varying float vL,vF; varying vec3 vP; void main(){ vU = uv; vP = position; vL = lit(position); vF = front(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform sampler2D tT; uniform float uT2,uGain; uniform vec3 uSky; varying vec2 vU; varying float vL,vF; varying vec3 vP;
        void main(){ float e = smoothstep(.0,.05,vU.y)*smoothstep(1.,.95,vU.y), rim = 1.-smoothstep(.05,.11,min(vU.y,1.-vU.y));
          float t = !gl_FrontFacing ? texture2D(tT, vec2(vU.x*${(rep / 2).toFixed(5)} + uT2*.012, (vU.y-.5)*1.12+.5)).r : 0.;
          vec3 c = vec3(.030,.0018,.0022)*1.6; c = mix(c, vec3(1.,.022,.018)*.30, vL); // red LED fabric
          c = mix(c, vec3(1.,.74,.45)*1.0, t*vL); c += vec3(1.,.42,.16)*rim*.9*vL; c *= mix(.3, 1., e); c = !gl_FrontFacing ? c : vec3(.010,.001,.001)+vec3(.09,.004,.003)*vL;
          c += vec3(1.,.8,.5)*vF*.4 + uSky*.01; gl_FragColor = vec4(c*mix(.35,1.,max(vL,vF)), 1.); }` }, { tT: { value: tex } })) }

  // ---- glass baubles: camera-facing quads, sphere shaded per pixel -----------------------------------------------
  { const n = Math.round(120 * Math.min(1.5, q)), A = [], C = [], pal = ['#b79bff', '#d9793f', '#35c8ff', '#ff2a2a', '#ffd9a0', '#7a3cff', '#f3e6d6', '#b79bff', '#ffd21f', '#35c8ff']
    for (let i = 0; i < n; i++) { const h = Math.pow((i + .5) / n, 1.12) * .93, a = i * 2.39996, r = env(h) + .02, s = (.60 + .62 * Math.pow(rnd(), 1.6)) * (1.12 - h * .5); A.push(Math.cos(a) * r, Y0 + h * HT - .45 - s * .5, Math.sin(a) * r, s); const c = new THREE.Color(pal[i % 10]); C.push(c.r, c.g, c.b, i % 9 === 4 ? 1 : 0) }
    const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); geo.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(C), 4)); geo.instanceCount = n
    add(geo, Mat({ alphaToCoverage: tier !== 'low',
      vertexShader: `attribute vec4 iA,iC; ${wake} varying vec2 vU; varying vec4 vC; varying float vL,vF; varying vec3 vP; uniform float uTime; varying mat3 vM; void main(){ vec3 p = iA.xyz; p.x += sin(uTime*.7+iA.y*3.)*.05; vec4 mv = modelViewMatrix*vec4(p,1.); mv.z += iA.w; mv.xy += position.xy*iA.w*1.04; vU = position.xy*1.04; vC = iC; vP = p; vL = lit(p); vF = front(p); vM = transpose(mat3(viewMatrix)); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D tN; uniform vec3 uSky,uPA,uPB; uniform float uT2,uPower,uTime; varying vec2 vU; varying vec4 vC; varying float vL,vF; varying vec3 vP; varying mat3 vM;
        vec3 envf(vec3 d){ // procedural night plaza seen in the glass
          vec3 c = mix(vec3(.05,.022,.12), vec3(.006,.006,.03), smoothstep(-.1,.8,d.y)); float a = atan(d.x, d.z);
          float win = step(.62, fract(a*9.))*step(.5, fract(d.y*16.))*smoothstep(.42,.0,abs(d.y-.10)); c += vec3(1.,.62,.30)*win*.9*step(.35, fract(sin(floor(a*9.)*7.1+floor(d.y*16.)*3.7)*43.7));
          c += uPA*exp(-pow((d.y+.02)*15.,2.))*1.6 + vec3(.9,.95,1.)*smoothstep(.93,.985,dot(d, normalize(vec3(-.45,.62,.64))))*4.; c += uPB*smoothstep(.90,.96,dot(d, normalize(vec3(.75,.12,.65))))*2.2;
          c += vec3(.06,.05,.09)*smoothstep(0.,-.8,d.y); return c; }
        void main(){ float r2 = dot(vU,vU), r = sqrt(r2), w = fwidth(r), al = clamp((1.-r)/w+.5,0.,1.); if (al < .05) discard; vec3 n = vec3(vU, sqrt(max(0.,1.-r2)));
          vec3 rf = vM*reflect(vec3(0.,0.,-1.), n), wn = vM*n; float fr = .16 + .84*pow(1.-n.z, 3.);
          float on = vL; vec3 e = envf(rf)*(.12 + .88*on*min(uPower,1.1)) + uSky*pow(max(0.,rf.y*.6-rf.z*.5+.3),2.)*.5;
          vec3 base = vC.rgb*(.05 + .34*pow(max(0., .35+.65*dot(wn, normalize(vec3(-.3,.5,.8)))), 2.))*on; 
          vec3 c = base + e*mix(vC.rgb*1.6, vec3(1.), fr*.7)*(.42+.95*fr); float tw = pow(max(0., sin(uTime*.6 + vP.y*5. + vP.x*3.)), 30.); 
          c += vec3(1.,.95,.9)*smoothstep(.10,.0,length(vU-vec2(-.33,.40)))*(3.+5.*tw)*on*.7;
          if (vC.a > .5) c += vec3(1.,.55,.22)*(1.-r2*.55)*1.0*on; // some are lit from inside
          float band = smoothstep(.055,.0,abs(vU.y*.96+n.z*.2-.02)); c += vC.rgb*band*.22*on; c += vF*vec3(1.,.8,.5)*.6;
          gl_FragColor = vec4(c, al); }` })) }

  // ---- 15 framed photos in slow orbit ------------------------------------------------------------------------------
  const photo = await (async () => {
    const CW = 256, CH = 320, c = document.createElement('canvas'); c.width = CW * 5; c.height = CH * 3; const x = c.getContext('2d'); x.fillStyle = '#120b3a'; x.fillRect(0, 0, c.width, c.height)
    await Promise.all(BOARDS.map(async (b, i) => { try { const url = `${ctx.base}photos/${b.id}-t.webp`, get = u => new Promise((ok, no) => { const q = new Image(); q.onload = () => ok(q); q.onerror = () => no(new Error('load failed')); q.src = u }), im = await get(url).catch(() => get(url + '?r=1')); const M = ctx.photos?.[b.id], s = Math.max(CW / im.width, CH / im.height), W = im.width * s, Hh = im.height * s, f = M?.face || [.5, .35]
      const ox = Math.min(0, Math.max(CW - W, CW / 2 - f[0] * W)), oy = Math.min(0, Math.max(CH - Hh, CH * .42 - f[1] * Hh)); x.save(); x.beginPath(); x.rect((i % 5) * CW, (i / 5 | 0) * CH, CW, CH); x.clip(); x.drawImage(im, (i % 5) * CW + ox, (i / 5 | 0) * CH + oy, W, Hh); x.restore() } catch (e) { console.warn('ornament photo ' + b.id, e.message) } }))
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
    const A = [], n = 15; for (let i = 0; i < n; i++) { const h = [.07, .31, .53, .17, .43, .10, .36, .58, .22, .48, .05, .27, .55, .14, .40][i]; A.push(h, i / n * TAU * 1.0, i, 2.5 * (1 - h * .60)) }
    const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1.22, 0, 1, -1.22, 0, 1, 1.22, 0, -1, 1.22, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); geo.instanceCount = n
    return add(geo, Mat({ side: THREE.DoubleSide, alphaToCoverage: tier !== 'low',
      vertexShader: `attribute vec4 iA; ${wake} uniform float uTime; varying vec2 vU; varying float vI,vL,vS; varying vec3 vP;
        void main(){ float h = iA.x, a = iA.y + uT2x()*.055, R = ${RT.toFixed(1)}*(.055+.945*pow(1.-h,.86)) + 2.3; float sw = sin(uTime*.8 + iA.z*2.1)*.10;
          vec2 q = position.xy; q = mat2(cos(sw),sin(sw),-sin(sw),cos(sw))*vec2(q.x, q.y-1.2) + vec2(0.,1.2); float yaw = a + sin(uTime*.5+iA.z)*.16; vec3 c = vec3(cos(a)*R, ${Y0.toFixed(1)} + h*${HT.toFixed(1)} + 1.1, sin(a)*R);
          vec3 p = c + vec3(-sin(yaw),0.,cos(yaw))*-q.x*iA.w + vec3(0.,1.,0.)*q.y*iA.w; vU = position.xy; vI = iA.z; vP = c; vL = lit(c); vS = dot(normalize(vec3(cos(yaw),0.,sin(yaw))), normalize(cameraPosition - (modelMatrix*vec4(c,1.)).xyz)); gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.); }`.replace('varying vec2 vU;', 'uniform float uT2; float uT2x(){ return uT2; } varying vec2 vU;'),
      fragmentShader: `uniform sampler2D tP; uniform vec3 uSky; uniform float uTime; varying vec2 vU; varying float vI,vL,vS; varying vec3 vP;
        float box(vec2 p, vec2 b, float r){ vec2 q = abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
        void main(){ float d = box(vU, vec2(.98,1.20), .10), w = fwidth(d), al = clamp(.5-d/w,0.,1.); if (al < .05) discard; float in1 = box(vU, vec2(.85,1.062), .05);
          vec2 u = vU/vec2(.85,1.062)*.5+.5; if (!gl_FrontFacing) u.x = 1.-u.x; vec2 cell = vec2(mod(vI,5.), 2.-floor(vI/5.+.01)); vec3 ph = texture2D(tP, (cell + clamp(u,.004,.996))/vec2(5.,3.)).rgb;
          float sheen = pow(max(0., 1.-abs(vU.x*.5+vU.y*.35 - (fract(uTime*.07 + vI*.31)*5.-2.5))), 8.);
          vec3 fr = mix(vec3(1.,.60,.24), vec3(1.,.86,.62), .5+.5*sin(vU.y*3.+vU.x*2.))*(.42 + 1.1*smoothstep(.055,.0,abs(d+.03))); // lit gold frame
          vec3 c = mix(fr, ph*1.0, smoothstep(.012,-.012,in1)); c += vec3(1.,.95,.9)*sheen*.10;
          c = c*(.02 + .98*vL) + uSky*.012; gl_FragColor = vec4(c, al); }` }, { tP: { value: t } }), 1)
  })()

  // ---- the star ----------------------------------------------------------------------------------------------------
  const star = new THREE.Group(); star.position.y = H + 2.7; g.add(star)
  { const pos = [], fac = [], R = 3.5; const v = i => { const a = Math.PI / 2 + i * TAU / 10, r = i % 2 ? R * .42 : R; return [Math.cos(a) * r, Math.sin(a) * r, 0] }
    for (const s of [1, -1]) for (let i = 0; i < 10; i++) { const a = v(i), b = v(i + 1), c = [0, 0, s * R * .34], f = s > 0 ? [a, b, c] : [b, a, c]; for (const p of f) pos.push(...p); const id = rnd(); fac.push(id, 0, i % 2 ? 1 : 0, id, i % 2 ? 0 : 0, i % 2 ? 0 : 1, id, 1, 0) }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('aF', new THREE.Float32BufferAttribute(fac, 3)); geo.computeVertexNormals()
    const m = new THREE.Mesh(geo, Mat({ vertexShader: `attribute vec3 aF; varying vec3 vN,vF,vV,vL; void main(){ vF = aF; vL = position; vec4 mv = modelViewMatrix*vec4(position,1.); vV = normalize(mv.xyz); vN = normalize(normalMatrix*normal); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform float uWake,uTime,uBeat,uT2; uniform vec3 uSky; varying vec3 vN,vF,vV,vL; void main(){ vec3 n = normalize(vN), r = reflect(normalize(vV), n); float on = smoothstep(.93,1.,uWake);
        float g1 = pow(max(0., dot(r, normalize(vec3(.3,.6,.7)))), 6.), g2 = pow(max(0., dot(r, normalize(vec3(-.7,.1,.6)))), 9.), f = .5+.5*sin(vF.x*40. + r.x*7. + r.y*5.);
        vec3 c = mix(vec3(1.,.50,.12), vec3(1.,.86,.56), f)*(.45 + .55*f + 1.6*g1 + 1.3*g2); c += vec3(.75,.6,1.)*pow(max(0.,-r.y),2.)*.35;
        float edge = 1.-smoothstep(.0,.035, vF.y*.5+0.) ; float cr = smoothstep(.92,1.,vF.y); c += vec3(1.,.9,.7)*cr*1.6; c *= 1.15 + .5*uBeat;
        c = c*on + vec3(.012,.009,.012)*(.3+f) + uSky*.03; c += (1.-on)*vec3(.5,.01,.01)*smoothstep(.6,1.,sin(uT2*2.4))*cr; gl_FragColor = vec4(c,1.); }` })); m.frustumCulled = false; star.add(m); star.mesh = m
    const gm = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), Mat({ transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vU; void main(){ vU = position.xy; vec4 mv = modelViewMatrix*vec4(0.,0.,0.,1.); mv.xyz += vec3(position.xy*17., 5.); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D tN; uniform float uWake,uTime,uBeat; varying vec2 vU; void main(){ float r = length(vU), a = atan(vU.y,vU.x); if (r > 1.) discard; float on = smoothstep(.93,1.,uWake), k = 1.-r;
        float ry = texture2D(tN, vec2(a/6.2831853*2., uTime*.010)).a*texture2D(tN, vec2(a/6.2831853*3.+.3, -uTime*.013)).a; ry = smoothstep(.22,.55,ry); // god rays
        vec2 s = abs(mat2(.9945,.1045,-.1045,.9945)*vU); float x4 = exp(-s.x*120.)*exp(-s.y*4.2) + exp(-s.y*120.)*exp(-s.x*4.2); vec2 d = abs(mat2(.7071,.7071,-.7071,.7071)*vU); x4 += .35*(exp(-d.x*130.)*exp(-d.y*9.) + exp(-d.y*130.)*exp(-d.x*9.));
        float ig = exp(-pow((uWake-1.)*14.,2.))*step(uWake,.9999); vec3 c = vec3(1.,.74,.40)*(ry*k*k*k*.34 + exp(-r*9.)*.42) + vec3(1.,.93,.82)*x4*(1.1+.7*uBeat)*k; gl_FragColor = vec4(c*(on + ig*2.), 1.); }` })); gm.frustumCulled = false; gm.renderOrder = 7; star.add(gm) }

  // ---- light climbing the tree: comet helices of sparks ----------------------------------------------------------------
  { const n = Math.round(620 * q), A = new Float32Array(n * 4); for (let i = 0; i < n; i++) A.set([i / n, rnd(), rnd(), i % 2], i * 4); const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); geo.setAttribute('aS', new THREE.BufferAttribute(A, 4))
    const m = new THREE.Points(geo, Mat({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec4 aS; uniform float uWake,uT2,uPx,uTime; varying vec3 vC; void main(){ float hd = uWake < 1. ? uWake*1.06 : fract(uT2*.085 + aS.w*.5)*1.35, lag = aS.y*aS.y*(uWake < 1. ? .22 : .34), h = hd - lag; 
        float a = -h*${(TURNS * TAU).toFixed(3)} + 1.2 + aS.w*3.14159, sp = lag*7., R = ${RT.toFixed(1)}*(.055+.945*pow(max(0.,1.-h),.86)) + 1.9; vec3 p = vec3(cos(a)*R, ${Y0.toFixed(1)}+h*${HT.toFixed(1)}, sin(a)*R); p += (vec3(aS.z, fract(aS.z*7.3), fract(aS.z*13.7))-.5)*sp; p.y -= lag*lag*18.;
        vec4 mv = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv; float on = step(0.,h)*step(h,1.02)*step(.002,uWake); if (on < .5) gl_Position = vec4(2.,2.,2.,1.); float b = pow(1.-aS.y,1.6)*(.4+.9*step(.4,fract(sin(aS.x*991.+floor(uTime*14.))*437.5)));
        gl_PointSize = max(2., (.16+.30*(1.-aS.y))*uPx/-mv.z)*2.; vC = mix(vec3(1.,.62,.28), vec3(1.,.93,.82), 1.-aS.y)*b*1.5; }`,
      fragmentShader: `varying vec3 vC; void main(){ float r = length(gl_PointCoord*2.-1.); if (r>1.) discard; gl_FragColor = vec4(vC*smoothstep(.75,.1,r), 1.); }` })); m.frustumCulled = false; m.renderOrder = 8; g.add(m) }

  // ---- presents under the tree, one of them a very red shopping bag -------------------------------------------------------
  { const bx = new THREE.BoxGeometry(1, 1, 1); bx.translate(0, .5, 0); const geo = new THREE.InstancedBufferGeometry(); geo.index = bx.index; geo.setAttribute('position', bx.attributes.position); geo.setAttribute('normal', bx.attributes.normal); geo.setAttribute('uv', bx.attributes.uv)
    const A = [], B = [], C = [], cs = ['#7a3cff', '#cdb8f2', '#2b2bff', '#f3e6d6', '#35c8ff', '#d9793f'], n = 20
    for (let i = 0; i < n; i++) { const a = i / n * TAU + .25, bag = i % 10 === 4, r = 12.2 + (i % 3) * 2.1, s = bag ? 3.3 : 2 + rnd() * 1.9; A.push(Math.cos(a) * r, 0, Math.sin(a) * r, bag ? .3 - i * .02 : a + rnd()); B.push(s, bag ? s * 1.25 : s * (.6 + rnd() * .6), bag ? s * .45 : s, bag ? 1 : 0); const c = new THREE.Color(bag ? '#ff2a2a' : cs[i % 6]); C.push(c.r, c.g, c.b) }
    geo.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); geo.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); geo.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(C), 3)); geo.instanceCount = n
    add(geo, Mat({ vertexShader: `attribute vec4 iA,iB; attribute vec3 iC; ${wake} varying vec2 vU; varying vec3 vN,vC,vP; varying float vL,vB; void main(){ vec3 p = position*iB.xyz; float c = cos(iA.w), s = sin(iA.w); mat2 R = mat2(c,s,-s,c); p.xz = R*p.xz; vN = normal; vN.xz = R*vN.xz; p += iA.xyz; vU = uv; vC = iC; vB = iB.w; vP = p; vL = smoothstep(0.,.08,uWake); gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform vec3 uSky,uPA; varying vec2 vU; varying vec3 vN,vC,vP; varying float vL,vB; void main(){ vec2 q = abs(vU-.5); float rb = 1.-smoothstep(.055,.065,min(q.x,q.y)); float ed = smoothstep(.47,.495,max(q.x,q.y));
        float up = max(0.,vN.y), side = .35+.65*max(0., dot(vN, normalize(vec3(-.35,.2,.9)))); vec3 c = vC*(side*.30+up*.5); if (vB < .5) c = mix(c, vec3(1.,.78,.48)*(.9), rb*(1.-.0)); else { c = vC*(.55+.35*side); float ho = 1.-smoothstep(.022,.032,abs(length((vU-vec2(.5,1.))*vec2(1.,1.25))-.24)); c = mix(c, vec3(1.,.85,.7)*.95, ho*(1.-up)); }
        c += vC*ed*1.6; c = c*vL + vC*.004 + uSky*.02*side; gl_FragColor = vec4(c,1.); }` })) }

  const col = h => new THREE.Color(h)
  const PAL = [['#2b2bff', '#35c8ff', '#ffffff'], ['#7a3cff', '#cdb8f2', '#ffb45a'], ['#ff9c3c', '#ffd9a0', '#ff2a2a'], ['#2b2bff', '#9a4cff', '#ff4fa0'], ['#35c8ff', '#f3e6d6', '#7a3cff']].map(a => a.map(col))
  let pulseAt = -99
  return {
    group: g,
    pulse(T) { pulseAt = T },
    update(st, T) {
      const w = T < ACT.drop ? 0 : smooth(76.15, 80, T) * .35 + .65 * Math.min(1, Math.max(0, (T - 76.15) / 3.85))
      U.uWake.value = w; U.uT2.value = T
      const k = (T - 76) / 9, i = Math.max(0, Math.floor(k)), f = smooth(.78, 1, k - i), a = PAL[i % 5], b = PAL[(i + 1) % 5]
      U.uPA.value.lerpColors(a[0], b[0], f); U.uPB.value.lerpColors(a[1], b[1], f); U.uPC.value.lerpColors(a[2], b[2], f)
      let p = T - pulseAt; if (!(p >= 0 && p < 2)) { const c = [80, 84, 90, 96, 102, 109, 124]; p = -1; for (const x of c) if (T >= x && T < x + 2) p = T - x } U.uPulse.value = p
      U.uGain.value = .52 + .20 * st.beat
      star.mesh.rotation.y = Math.sin(T * .5) * .75
    },
  }
}
