// Paper. Everything is modelled in tear space: s 0..1 along the perforation, n across it (body < 0 < stub), z towards the viewer.
import * as THREE from 'three'
export const HB = 1.6, HS = .55, TH = .011

export const GLSL_DEFORM = /* glsl */`
uniform float uP, uDir, uLand, uLift, uTime; uniform vec2 uBend;
vec2 toXY(vec2 q){ return mix(vec2(q.x-.5, -.525-q.y), vec2(q.y+.525, q.x-.5), uLand); }
vec3 place(vec3 q){ return vec3(toXY(q.xy), q.z); }
float front(){ return uP*1.06-.03; }
/* developable peel: paper on the torn side of an oblique axis through the tear front wraps on a cylinder */
vec3 peel(vec2 q, float a, float R, float mx, float sgn){
  vec2 O = vec2(front(), 0.), M = vec2(-cos(a), sin(a)); float d = dot(q-O, M); if(d <= 0.) return vec3(q, 0.);
  float ph = min(d/R, mx), rest = d - R*ph; vec2 b = q - M*d;
  return vec3(b + M*(R*sin(ph) + rest*cos(ph)), sgn*(R*(1.-cos(ph)) + rest*sin(ph)));
}
vec3 deform(vec2 q, float stub){
  vec2 p = q; if(uDir < 0.) p.x = 1.-p.x;
  float k = smoothstep(0., .06, uP), away = max(front()-p.x, 0.); vec3 r;
  if(stub > .5){
    r = peel(p, mix(-1.0, .12, uP*uP), mix(.105, .27, uP*uP), (mix(1.7, 2.3, smoothstep(0.,.4,uP))-uP*.62+uLift)*k, 1.);
    r.y += away*away*.14*k + away*.02;
  } else {
    r = peel(vec2(p.x, -p.y), mix(-.85, -.35, uP), .75, .34*k*uP, -1.); r.y = -r.y; r.y -= away*away*.03;
  }
  if(uDir < 0.) r.x = 1.-r.x;
  vec2 c = vec2(q.x-.5, (q.y+.525)*.5);
  r.z += -uBend.x*c.x*c.x*1.1 - uBend.y*c.y*c.y*.9 + .016*sin(c.y*5.+uTime*.7)*c.x*2. + .008*sin(c.x*6.-uTime*.9+c.y*3.);
  return r;
}
void frameAt(vec2 q, float stub, out vec3 P, out vec3 Ds, out vec3 Dn, out vec3 N){
  const float e = .012; P = place(deform(q, stub)); Ds = (place(deform(q+vec2(e,0.), stub))-P)/e; Dn = (place(deform(q+vec2(0.,e), stub))-P)/e; N = normalize(cross(Dn, Ds));
}`

const VS = /* glsl */`
attribute vec3 aOut; uniform float uStub, uBack; varying vec2 vQ; varying vec3 vN, vT, vB, vW; varying float vSide;
${GLSL_DEFORM}
void main(){
  vec3 P, Ds, Dn, N; frameAt(position.xy, uStub, P, Ds, Dn, N); vQ = position.xy;
  #ifdef EDGE
    P -= N*aOut.z*${TH.toFixed(3)}; vN = normalize(mat3(modelMatrix)*(Ds*aOut.x + Dn*aOut.y)); vSide = aOut.z; vT = vB = vec3(0.);
  #else
    P -= N*uBack*${TH.toFixed(3)}; vN = mat3(modelMatrix)*N; vT = mat3(modelMatrix)*normalize(mix(Ds, Dn, uLand)); vB = mat3(modelMatrix)*normalize(mix(-Dn, Ds, uLand)); vSide = 0.;
  #endif
  vec4 w = modelMatrix*vec4(P, 1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w;
}`

export const GLSL_SPECTRAL = /* glsl */`
vec3 spectral(float um){ float x = (um-.4)/.3; if(x<=0.||x>=1.) return vec3(0.);
  vec3 y = vec3(3.5458,2.8667,2.2942)*(x-vec3(.6955,.4942,.2827)); return clamp(1.-y*y-vec3(.0232,.1594,.5352), 0., 1.)*vec3(1.05,1.,1.5); }`

const FS = /* glsl */`
precision highp float;
uniform sampler2D tInk, tMask, tHolo, tNoise; uniform float uP, uDir, uLand, uTime, uStub, uBack, uIntro, uHold, uProg, uBurst, uPulse, uShift; uniform vec2 uTexel;
varying vec2 vQ; varying vec3 vN, vT, vB, vW; varying float vSide;
${GLSL_SPECTRAL}
float h1(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
/* studio: one big overhead softbox, two neon strips, a low warm bounce, and a dim face-on fill */
vec3 env(vec3 r){
  vec3 c = vec3(.05,.045,.13);
  c += vec3(1.15,1.08,1.2)*smoothstep(.62,.42,abs(r.x+.16))*smoothstep(.16,.24,r.y)*smoothstep(.86,.7,r.y);
  c += vec3(.35,.5,2.4)*smoothstep(.07,.03,abs(r.x-.52-r.y*.25)) + vec3(1.7,.4,2.6)*smoothstep(.08,.04,abs(r.x+.56-r.y*.2));
  c += vec3(1.5,.85,.5)*smoothstep(.09,.03,abs(r.y+.46))*smoothstep(.75,.5,abs(r.x));
  c += vec3(.62,.58,.78)*exp(7.*(r.z-1.)); c += vec3(.9)*smoothstep(.035,.0,abs(r.x-.2+r.y*.5));
  return c;
}
vec3 grating(vec3 V, vec3 t, vec3 b, float pitch){
  vec3 c = vec3(0.);
  for(int i=0;i<4;i++){
    vec3 L = i==0 ? vec3(-.48,.62,.62) : i==1 ? vec3(.78,.18,.60) : i==2 ? vec3(-.15,-.72,.68) : vec3(.12,.36,.925);
    vec3 S = L+V; float u = abs(dot(S,t))*pitch, v = dot(S,b); float w = exp(-v*v*3.2);
    c += (spectral(u) + spectral(u*.5)*.8 + spectral(u*.3333)*.55)*w;
  }
  return c;
}
float flakes(vec2 uv, vec3 N, vec3 T, vec3 B, vec3 V, float sc){
  vec2 g = uv*sc; g.x += .5*mod(floor(g.y),2.); vec2 id = floor(g); float a = h1(id), b = h1(id+17.3); vec2 o = fract(g)-.5;
  vec3 n = normalize(N + T*(a-.5)*.75 + B*(b-.5)*.75); vec3 r = reflect(-V, n);
  float s = pow(max(dot(r, vec3(-.40,.52,.755)),0.), 420.) + pow(max(dot(r, vec3(.66,.15,.736)),0.), 420.) + pow(max(dot(r, vec3(-.12,-.58,.806)),0.), 420.);
  return s*smoothstep(.48,.12,length(o))*step(.42,h1(id+3.1))*1.4;
}
void main(){
  #ifdef EDGE
    vec3 N = normalize(vN), V = normalize(cameraPosition-vW);
    float lit = .35+.75*max(dot(N, normalize(vec3(-.4,.8,.5))),0.)+.5*max(dot(N, normalize(vec3(.9,.1,.4))),0.);
    gl_FragColor = vec4(vec3(1.,.024,.045)*lit*(.55+.45*vSide)*uIntro*(1.-.8*uHold), 1.);
  #else
  vec2 q = vQ; vec2 xy = mix(vec2(q.x-.5, -.525-q.y), vec2(q.y+.525, q.x-.5), uLand), size = mix(vec2(1.,2.15), vec2(2.15,1.), uLand);
  vec2 uv = xy/size+.5; float sd = uDir<0. ? 1.-q.x : q.x, fr = uP*1.06-.03, torn = smoothstep(fr+.004, fr-.012, sd);
  // ---- die-cut outline, perforation, and the fibre edge ----
  float px = max(length(vec2(dFdx(q.x),dFdy(q.x))), length(vec2(dFdx(q.y),dFdy(q.y))));
  float d = 1e3;
  { vec2 a = vec2(min(q.x,1.-q.x), 0.); float top = q.y+${HB.toFixed(2)}, bot = ${HS.toFixed(2)}-q.y; d = min(a.x, min(top,bot)); d = min(d, length(vec2(a.x,min(top,bot)))-.05); d = min(d, length(vec2(a.x,q.y))-.03); }
  vec4 nz = texture2D(tNoise, vec2(q.x*2.1, .13)), nf = texture2D(tNoise, vec2(q.x*9.7, q.y*3.+.4)), nh = texture2D(tNoise, q*vec2(23.,7.)+.2);
  float cut = (nz.r-.5)*.016+(nf.g-.5)*.010, rim = (.004+.020*nf.b*nh.r)*torn, e = uStub>.5 ? q.y-cut+rim : cut-q.y+rim+(1.-torn)*.004;
  d = min(d, e);
  float hole = length(vec2(mod(q.x,.02857)-.014285, q.y))-.0082; d = min(d, hole);
  float al = smoothstep(-.5*px, .5*px, d);
  #ifdef HARD
    if(al<.5) discard; al = 1.;
  #else
    if(al<.03) discard;
  #endif
  float core = torn*smoothstep(rim+.0035, rim*.2, uStub>.5 ? q.y-cut+rim : cut-q.y+rim); // bare white core of the paper
  vec3 T = normalize(vT), B = normalize(vB), N = normalize(vN), V = normalize(cameraPosition-vW);
  vec4 fib = texture2D(tNoise, xy*6.), fib2 = texture2D(tNoise, xy*vec2(17.,3.)+fib.rg*.05);
  vec4 holo = texture2D(tHolo, xy*2.05+.25*uBack);
  vec3 col; vec3 ink; vec3 mk;
  if(uBack > .5){ N = -N; T = -T; ink = mix(vec3(.012,.007,.07), vec3(.06,.03,.42), .35+.5*fib.r); mk = vec3(holo.b*.9,0.,.4); ink = mix(ink, vec3(.5,.42,.95), holo.b*.75); }
  else { ink = texture2D(tInk, uv).rgb; mk = texture2D(tMask, uv).rgb;
    vec2 o = uTexel*2.; float hx = texture2D(tMask, uv+vec2(o.x,0.), 1.).g-texture2D(tMask, uv-vec2(o.x,0.), 1.).g, hy = texture2D(tMask, uv+vec2(0.,o.y), 1.).g-texture2D(tMask, uv-vec2(0.,o.y), 1.).g;
    N = normalize(N - (T*hx + B*hy)*.62); }
  float foil = mk.r*(1.-core); 
  if(uBurst>0.){ float gone = smoothstep(-.05,.05, uBurst*2.4-fib.r-.5*nz.b-abs(q.y)*.35); foil *= 1.-gone; ink = mix(ink, ink*.35, gone*mk.r); }
  vec3 Np = normalize(N + (T*(fib.g-.5)+B*(fib2.b-.5))*.16*(1.-foil)*(1.-mk.b*.7));
  // ---- paper ----
  float key = max(dot(Np, normalize(vec3(-.42,.66,.62))),0.), side = max(dot(Np, normalize(vec3(.85,.1,.5))),0.);
  ink *= .93+.12*fib2.r; ink = mix(ink, vec3(.80,.76,.84)*(.75+.5*nh.g), core);
  col = ink*(vec3(.205,.195,.225)+key*vec3(.70,.655,.57)+side*vec3(.03,.04,.13));
  vec3 R = reflect(-V, Np); float fre = pow(1.-max(dot(Np,V),0.),5.);
  col += env(normalize(R+Np*.25))*(.012+.05*fre); 
  col += env(reflect(-V,N))*mk.b*(1.-foil)*(.04+.5*fre);                       // spot varnish
  // ---- hologram ----
  float motif = smoothstep(.45,.7,holo.b); vec2 cd = xy-mix(vec2(.0,.42),vec2(-.62,.05),uLand); float ga = atan(cd.y,cd.x)+.5*sin(length(cd)*5.);
  ga = mix(ga, holo.r*3.14159, motif); vec3 gt = T*cos(ga)+B*sin(ga), gb = normalize(cross(N,gt)); gt = normalize(gt-N*dot(gt,N));
  float pitch = mix(1.25+.35*sin(length(cd)*7.), .8+1.5*holo.g, motif);
  vec3 rb = grating(V, gt, gb, pitch);
  float fl = flakes(xy, N, T, B, V, 150.) + .8*flakes(xy+3.7, N, T, B, V, 88.);
  vec3 Rf = reflect(-V, normalize(N+(T*(fib.g-.5)+B*(fib.b-.5))*.05)); vec3 e0 = env(Rf);
  vec3 lum = e0/(1.+.55*e0), rs = max(rb-dot(rb,vec3(.33))*.42, 0.);
  vec3 metal = ink*lum*(.16+rs*.95) + ink*e0*.10 + rs*(.10+.34*ink)*(.7+.7*motif) + ink*vec3(.050,.045,.075) + fl*(vec3(.5)+rs*2.2)*3.;
  col = mix(col, metal, foil);
  col += (1.-foil)*rb*(motif*.105+.012)*(1.-core)*(1.-.4*mk.b) + (1.-foil)*fl*motif*.8;  // clear holographic laminate over the print
  // ---- city light coming through the tear ----
  float aw = max(fr-sd,0.), open = torn*smoothstep(0.,.3,aw); vec3 city = mix(vec3(.35,.42,2.6), vec3(2.2,.75,2.2), .5+.5*sin(q.x*7.+1.));
  col += city*open*exp(-abs(q.y)/.05)*(uBack>.5?.5:.16)*(.3+ink) + core*city*.22*smoothstep(0.,.1,aw);
  float tip = length(vec2(sd-fr, q.y)); col += vec3(2.4,1.9,2.6)*smoothstep(0.,.04,uP)*smoothstep(1.,.9,uP)*exp(-tip/.02)*.6;
  col += (ink*.8+.06)*vec3(.55,.6,1.6)*uPulse*exp(-abs(q.y)/.02)*(1.-torn)*.5;
  // ---- house lights ----
  float sweep = exp(-pow((xy.x*.5+xy.y-1.6+uIntro*3.4)/.16,2.))*(1.-uIntro);
  col = col*mix(.02,1.,smoothstep(.25,1.,uIntro)) + (foil*1.6+.25)*sweep*(ink+.1);
  if(uHold>0.){ float y = mix(uv.y, uv.x, uLand), lv = mix(-.02,1.02,uProg), w = lv+.006*sin((uv.x+uv.y)*22.+uTime*2.), on = smoothstep(w+.004,w-.004,y);
    vec3 dim = col*mix(.10,.34,on) + foil*ink*(on*(.55+.25*sin(uTime*2.+y*9.))*vec3(1.,.82,.62)+ exp(-abs(y-w)/.012)*vec3(3.,2.,1.2)) + exp(-abs(y-w)/.006)*vec3(.30,.18,.12); col = mix(col, dim, uHold); }
  gl_FragColor = vec4(min(col, vec3(7.)), al);
  #endif
}`

function grid(n0, n1, ns, nn) {
  const g = new THREE.BufferGeometry(), p = new Float32Array((ns + 1) * (nn + 1) * 3), id = []; let k = 0
  for (let j = 0; j <= nn; j++) for (let i = 0; i <= ns; i++) { p[k++] = i / ns; p[k++] = n0 + (n1 - n0) * j / nn; p[k++] = 0 }
  for (let j = 0; j < nn; j++) for (let i = 0; i < ns; i++) { const a = i + j * (ns + 1), c = a + 1, b = a + ns + 1, d = b + 1; id.push(a, b, c, c, b, d) }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(id); return g
}
/** the painted edge: a ribbon round the die-cut outline */
function ribbon(far) { // far: -HB for the body, HS for the stub
  const pts = [], sg = Math.sign(far), rc = .05, rn = .03, L = Math.abs(far), arc = (cx, cy, r, a0, a1, n) => { for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, -Math.cos(a), -Math.sin(a)]) } }
  const run = (x0, y0, x1, y1, nx, ny, n) => { for (let i = 0; i <= n; i++) pts.push([x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, nx, ny]) }
  arc(0, 0, rn, 0, Math.PI / 2, 5); run(0, rn, 0, L - rc, -1, 0, 26); arc(0, L, rc, -Math.PI / 2, 0, 7); run(rc, L, 1 - rc, L, 0, 1, 20); arc(1, L, rc, Math.PI, Math.PI * 1.5, 7); run(1, L - rc, 1, rn, 1, 0, 26); arc(1, 0, rn, Math.PI / 2, Math.PI, 5)
  const p = [], o = [], id = []; pts.forEach(([x, y, nx, ny], i) => { for (const z of [0, 1]) { p.push(x, y * sg, 0); o.push(nx, ny * sg, z) } if (i) { const a = i * 2 - 2; id.push(a, a + 1, a + 2, a + 2, a + 1, a + 3) } })
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aOut', new THREE.Float32BufferAttribute(o, 3)); g.setIndex(id); return g
}
export function noiseTexture() { // RGBA value noise with mips, tileable
  const n = 256, d = new Uint8Array(n * n * 4); let s = 77; const r = () => (s = Math.imul(s ^ s >>> 13, 1597334677) + 12345 | 0, (s >>> 8 & 255))
  for (let i = 0; i < d.length; i++) d[i] = r()
  const o = new Uint8Array(d.length); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 4; c++) { let a = 0; for (let v = 0; v < 2; v++) for (let u = 0; u < 2; u++) a += d[(((y + v) % n) * n + (x + u) % n) * 4 + c]; o[(y * n + x) * 4 + c] = Math.max(0, Math.min(255, (a / 4 - 128) * 1.6 + 128)) }
  const t = new THREE.DataTexture(o, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t
}

export function createPaper(ctx, tex) {
  const v = x => ({ value: x })
  const u = { uP: v(0), uDir: v(1), uLand: v(0), uLift: v(0), uTime: ctx.u.uTime, uBend: v(new THREE.Vector2(.1, .06)), tInk: tex.ink, tMask: tex.mask, tHolo: tex.holo, tNoise: v(noiseTexture()), uTexel: v(new THREE.Vector2(1 / 1000, 1 / 2150)), uIntro: v(0), uHold: v(0), uProg: v(0), uBurst: v(0), uPulse: v(0) }
  const hard = ctx.tier === 'low', mat = (stub, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { ...u, uStub: v(stub), uBack: v(o.back ? 1 : 0) }, side: o.back ? THREE.BackSide : o.edge ? THREE.DoubleSide : THREE.FrontSide, defines: { ...(o.edge ? { EDGE: 1 } : {}), ...(hard ? { HARD: 1 } : {}) }, alphaToCoverage: !hard && !o.edge })
  const nsub = ctx.tier === 'low' ? 32 : 48, add = (g, m, parent, ro) => { const x = new THREE.Mesh(g, m); x.frustumCulled = false; x.renderOrder = ro; parent.add(x); return x }
  const root = new THREE.Group(), body = new THREE.Group(), stub = new THREE.Group(); root.add(body, stub)
  const gs = grid(-.035, HS, nsub, 26), gb = grid(-HB, .035, nsub, 46)
  add(gb, mat(0), body, 1); add(ribbon(-HB), mat(0, { edge: 1 }), body, 2)
  add(gs, mat(1), stub, 1); add(gs, mat(1, { back: 1 }), stub, 1); add(ribbon(HS), mat(1, { edge: 1 }), stub, 2)
  return { root, body, stub, u }
}
