// GLSL for the light-box gallery. Everything photographic is worked on in DISPLAY-linear space
// (what the original file looks like) and pushed through the exact inverse of post.js' tone curve at the end,
// so a photo on screen matches its file. If the curve in post.js changes, change toHDR() too.
export const TONE = `
uniform float uEV; // == post uExposure while the gallery is up
vec3 enc(vec3 c){ c = clamp(c, 0., 1.); return mix(c*12.92, 1.055*pow(max(c, vec3(1e-5)), vec3(1./2.4))-.055, step(.0031308, c)); }
vec3 toHDR(vec3 c){ // display-linear -> scene value that post maps back to c
  vec3 y = pow(enc(c), vec3(2.2)); y = clamp(y - vec3(.00096,.00048,.0036)*(1.-dot(y, vec3(.299,.587,.114))), 0., .972); // minus post's shadow lift
  vec3 a = 2.43*y-2.51, b = .59*y-.03, k = .14*y;
  return max((-b - sqrt(max(b*b-4.*a*k, 0.)))/(2.*a), 0.)/(.82*uEV);
}`
export const HASH = `
float h11(float p){ p = fract(p*.1031); p *= p+33.33; p *= p+p; return fract(p); }
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q += dot(q, q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x), mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x), f.y); }`

// ---- light boxes (instanced, also drawn mirrored as the floor reflection) ------------------------
export const boxVS = `
attribute vec4 aGeo;   // photo w,h | lit | fade
attribute vec3 aCell;  // atlas cell A, cell B, dissolve k
attribute vec3 aTint;
uniform float uMirror, uFloor, uM, uD;
varying vec3 vP, vN, vW, vTint, vCell; varying vec4 vGeo;
void main(){
  vec3 s = vec3(aGeo.xy + 2.*uM, uD); vP = position*s; vN = normal; vGeo = aGeo; vCell = aCell; vTint = aTint;
  vec4 w = modelMatrix*instanceMatrix*vec4(vP, 1.);
  if(uMirror > .5) w.y = 2.*uFloor - w.y;
  vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w;
}`
export const boxFS = `
uniform sampler2D tAtlas, tFilm; uniform float uMirror, uFloor, uM, uD, uTime;
varying vec3 vP, vN, vW, vTint, vCell; varying vec4 vGeo;
${TONE}${HASH}
vec3 cell(float id, vec2 uv, float lod){ id = floor(id+.5); vec2 g = vec2(mod(id,4.), floor(id/4.)); uv = clamp(uv, .004+.004*lod, .996-.004*lod); uv.y = 1.-uv.y;
  vec2 q = (g+uv)/4.; return textureLod(tAtlas, vec2(q.x, 1.-q.y), lod).rgb; }
void main(){
  vec2 ph = vGeo.xy, p = vP.xy; float lit = vGeo.z, fade = vGeo.w;
  if(fade < .004) discard;
  float lod = 0., m = uMirror;
  if(m > .5){ float dy = uFloor - vW.y; // 0 at the floor
    p.x += (vn(vec2(vW.x*3., vW.z*2.+dy*9.) + uTime*.25)-.5)*(.02+dy*.06); lod = 2.2+dy*1.3; }
  else { vec2 q = p/ph*vec2(320.,428.); vec2 f = fwidth(q); lod = max(0., log2(max(f.x,f.y))-.35); }
  vec3 c; vec2 a = abs(p)-ph*.5; float e = max(a.x, a.y);
  if(vN.z > .5){
    if(e < 0.){
      vec2 uv = p/ph+.5; c = cell(vCell.x, uv, lod);
      if(vCell.z > .0005){ vec2 n = vec2(34., floor(34.*ph.y/ph.x)), id = floor(uv*n); float r = h21(id+floor(vCell.x+.5))*.55+uv.y*.35; float k = smoothstep(r, r+.12, vCell.z*1.05);
        vec2 q = fract(uv*n)-.5; float dt = step(length(q), k*.75); c = mix(c, cell(vCell.y, uv, lod), dt); c += vTint*.35*dt*(1.-k); }
      c = toHDR(c*lit)*uEV/3.; if(m > .5) c *= smoothstep(0., .30, -e);
    } else if(m > .5) c = vec3(0.);
    else {
      // film rebate with edge print, light gap, aluminium lip
      float film = uM*.62, gap = uM*.76; vec3 metal = vec3(.012,.012,.02);
      if(e < film){ vec2 q = vec2((p.x/ph.x+.5), 0.); bool tb = a.y > a.x; float u = tb ? p.x : p.y, v2 = (tb ? a.y*sign(p.y) : a.x*sign(-p.x)); float v = abs(v2)/film;
        float g = m > .5 ? 0. : texture2D(tFilm, vec2(fract(u/3.2 + (tb ? .1 : .55)), (v2 > 0. ? v : 1.-v)*.5 + (vCell.x > 7.5 ? .5 : 0.))).r;
        c = vec3(.004,.003,.006) + vec3(1.,.52,.16)*g*.055*lit; }
      else if(e < gap){ float aaf = fwidth(e)+.004; c = mix(vec3(1.,.90,.78), vTint*1.4, .45)*lit*.55*smoothstep(film, film+aaf, e)*smoothstep(gap, gap-aaf, e); if(m > .5) c *= .12; }
      else { float l = smoothstep(uM, gap, e); c = metal + mix(vec3(1.,.93,.86), vTint, .4)*l*l*.07*lit; }
    }
  } else { // extruded sides catch their own light and the room
    float z = clamp(vP.z/uD+.5, 0., 1.); /* MSAA extrapolates at grazing edges */ c = vec3(.006,.006,.012) + mix(vec3(1.,.9,.8), vTint*1.5, .5)*lit*.05*pow(z, 5.); }
  if(m > .5){ float dy = uFloor - vW.y; c *= .20*exp(-dy*.75)*(.72+.56*vn(vec2(vW.x*7., dy*3.+vW.z)+uTime*vec2(.1,.3))); }
  gl_FragColor = vec4(c*fade*3./uEV, 1.);
}`

// ---- halo behind each box -------------------------------------------------------------------------
export const haloVS = `
attribute vec4 aGeo; attribute vec3 aTint; uniform float uM; varying vec2 vP, vS; varying vec3 vC;
void main(){ vS = aGeo.xy*.5+uM; vP = position.xy*(aGeo.xy+5.); vC = aTint*aGeo.z*aGeo.w; gl_Position = projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(vP, -.12, 1.); }`
export const haloFS = `
uniform float uEV; varying vec2 vP, vS; varying vec3 vC;
void main(){ vec2 q = max(abs(vP)-vS, 0.); float d = length(q); float g = exp(-d*2.0)*.010 + exp(-d*8.)*.022; g *= smoothstep(2.4, 1.2, d); gl_FragColor = vec4(vC*g*3./uEV, 1.); }`

// ---- cables ------------------------------------------------------------------------------------------
export const wireVS = `
attribute vec4 aGeo; attribute vec3 aTint; uniform float uM; varying float vY; varying vec3 vC;
void main(){ vY = uv.y; float sx = position.x < 0. ? -1. : 1.; // two strips in one geometry
  vec3 p = vec3(sx*(aGeo.x*.5-.28)+(uv.x-.5)*.016, aGeo.y*.5+uM+uv.y*14., -.02); vC = aTint*aGeo.z*aGeo.w; gl_Position = projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(p, 1.); }`
export const wireFS = `uniform float uEV; varying float vY; varying vec3 vC; void main(){ gl_FragColor = vec4(vC*(.05*exp(-vY*12.)+.006*(1.-vY))*3./uEV, 1.); }`

// ---- hero: the opened 2.5D photograph ----------------------------------------------------------------
export const heroVS = `
uniform vec2 uSize; varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position.xy*uSize, 0., 1.); }`
export const heroFS = `
uniform sampler2D tBgA, tFgA, tAuxA, tBgB, tFgB, tAuxB; uniform vec4 uAsp; // A, B, frame, zoom
uniform float uK, uOpen, uReady, uLit, uTime, uSnow, uGlare; uniform vec2 uV; uniform vec4 uLamp; // u, v, power, cord sway
uniform vec3 uFaceA, uFaceB, uTintB; varying vec2 vUv;
${TONE}${HASH}
vec2 fit(vec2 uv, float asp){ vec2 c = uv-.5; if(asp > uAsp.z) c.x *= uAsp.z/asp; else c.y *= asp/uAsp.z; return c/uAsp.w+.5; }
const float D0 = .38;
vec2 march(sampler2D aux, vec2 uv, vec2 P){ vec2 q = uv; for(int i=0;i<4;i++){ q = uv + P*(textureLod(aux, q, 0.).r-D0); } return q; }
float flakes(vec2 p, float n, float sp, float sz, float sd){
  p.y += uTime*sp; p.x += sin(p.y*2.3+sd*4.+uTime*.35)*.035; p *= n; vec2 id = floor(p), f = fract(p)-.5, r = h22(id+sd*17.);
  if(r.x > .44) return 0.;
  vec2 o = (vec2(fract(r.x*9.7), r.y)-.5)*.6; float s = sz*(.55+.6*fract(r.y*7.3)); return smoothstep(s, s*.25, length(f-o)); }
float ledMask(vec2 uv, float order, float k){ // LED dots grow, cell by cell, in depth order
  return smoothstep(order, order+.16, k); }
void main(){
  vec2 P = uV*uOpen*.05; float A = uAsp.z; vec2 pa = vec2(vUv.x*A, vUv.y);
  vec2 ua = fit(vUv, uAsp.x), qa = march(tAuxA, ua, P); vec2 fa = ua + P*(.98-D0);
  // --- lighting by the lamp that hangs BETWEEN the layers
  vec2 lp = vec2(uLamp.x*A, uLamp.y), dl = lp-pa; float r = length(dl), lamp = uLamp.z*uOpen;
  vec4 xa = textureLod(tAuxA, qa, 0.); vec4 xf = textureLod(tAuxA, fa, 0.);
  vec3 bg = texture2D(tBgA, qa).rgb; vec4 fg = texture2D(tFgA, fa); vec3 face = uFaceA; float faceD = length((fa-face.xy)*vec2(uAsp.x,1.));
  float bd = xa.r, k1 = 0., edge = 0.; vec2 ff = fa; vec3 amb = textureLod(tBgA, vec2(.5,.55), 8.).rgb; vec2 N = xa.ba;
  if(uK > 0.){
    vec2 n = vec2(62., floor(62./A)), id = floor(vUv*n), cu = (id+.5)/n, dq = fract(vUv*n)-.5; float cr = length(dq), jit = h21(id)*.12;
    vec2 ub = fit(vUv, uAsp.y), qb = march(tAuxB, ub, P), fb = ub + P*(.98-D0); vec4 xb = textureLod(tAuxB, qb, 0.);
    float oa = textureLod(tAuxA, fit(cu, uAsp.x), 0.).r, ob = textureLod(tAuxB, fit(cu, uAsp.y), 0.).g;
    k1 = ledMask(vUv, oa*.72 + jit + .16*vn(cu*vec2(5.,6.)) + .10*cu.y - .05, uK*1.75); float m = smoothstep(k1*.86, k1*.86-.12, cr)*step(.001,k1); m = max(m, smoothstep(.93,1.,k1));
    vec3 bB = texture2D(tBgB, qb).rgb; bg = mix(bg, bB, m); edge = m*(1.-smoothstep(.7,1.,k1)); bd = mix(bd, xb.r, m); N = mix(N, xb.ba, m);
    amb = mix(amb, textureLod(tBgB, vec2(.5,.55), 8.).rgb, uK);
    // the person leaves last / arrives last, never two faces blended
    float ko = smoothstep(jit*2.+cu.y*.30, jit*2.+cu.y*.30+.22, (uK-.40)/.30*.80), ki = smoothstep(jit*2.+(1.-cu.y)*.42, jit*2.+(1.-cu.y)*.42+.24, (uK-.62)/.38);
    float mo = 1.-max(smoothstep(ko*.86, ko*.86-.12, cr)*step(.001,ko), smoothstep(.93,1.,ko)), mi = max(smoothstep(ki*.86, ki*.86-.12, cr)*step(.001,ki), smoothstep(.93,1.,ki));
    if(uK > .66 || mo < .001){ vec4 fB = texture2D(tFgB, fb); vec2 pf = fb-uFaceB.xy; if(mi > 0.){ fg = vec4(fB.rgb, fB.a*mi); edge = max(edge*(1.-fg.a), fB.a*mi*(1.-smoothstep(.6,1.,ki))); face = uFaceB; faceD = length(pf*vec2(uAsp.y,1.)); ff = fb; xf = textureLod(tAuxB, fb, 0.); } else fg.a *= mo; }
    else { fg.a *= mo; edge = max(edge*(1.-fg.a), fg.a*(1.-smoothstep(0.,.5,ko)*0.)*step(.02,ko)); }
  }
  vec3 warm = vec3(1.,.62,.30);
  // background: lambert from depth normals, inverse-square-ish falloff
  vec3 L = normalize(vec3(dl, .34)); float dif = max(dot(normalize(vec3(N, 1.)), L), 0.); float fall = 1./(1.+r*r*11.);
  float lum = dot(amb, vec3(.3,.6,.1)); float gain = mix(1.5, .16, smoothstep(.02,.30,lum));
  vec3 col = bg + bg*(1.-smoothstep(.1,.75,max(bg.r,max(bg.g,bg.b))))*warm*dif*fall*lamp*2.6*gain + warm*fall*fall*lamp*.012;
  col *= 1. - lamp*.16*smoothstep(.25,.9,r); // the room dims a touch around the lamp
  // snow behind the person, hidden by whatever in the photo is nearer than the flake
  float lit = .10+.75*smoothstep(0.,.45,lum); vec3 snowC = vec3(.80,.87,1.)*lit + warm*lamp*.95/(1.+r*r*40.); float so = uSnow*uOpen;
  if(so > 0.){
    vec2 sp = vec2((vUv.x+P.x*-.3)*A, vUv.y-P.y*.3); float s1 = flakes(sp, 27., .050, .17, 1.)*smoothstep(.34,.20,bd), s2 = flakes(sp+P*.5, 17., .080, .15, 2.)*smoothstep(.60,.44,bd), s3 = flakes(sp+P, 10.5, .12, .125, 3.)*smoothstep(.86,.70,bd);
    col = mix(col, snowC*.8, s1*.5*so); col = mix(col, snowC*.95, s2*.62*so); col = mix(col, snowC*1.1, s3*.72*so); }
  // the lamp: a bare bulb on a cord, lowered into the photograph behind the person
  vec3 hot = vec3(0.);
  if(lamp > .002){
    vec2 b = pa-lp; float cx = b.x - uLamp.w*b.y*b.y*.9; float cord = smoothstep(.0032,.0016,abs(cx))*step(.045,b.y); col = mix(col, vec3(.012,.010,.012)+warm*.35*exp(-b.y*14.)*lamp, cord*min(1.,lamp*1.5));
    float cap = max(abs(cx)-.0085, abs(b.y-.040)-.012); col = mix(col, vec3(.10,.055,.03)*(1.+cx*60.), smoothstep(.0015,-.0015,cap)*min(1.,lamp*1.5));
    float bw = length(vec2(b.x, b.y*(b.y > 0. ? .74 : 1.))), bulb = bw-.0235, gl = smoothstep(.0018,-.0018,bulb); // glass, pear-shaped towards the cap
    float fil = smoothstep(.0085,.0,length(b*vec2(1.,.55))); col = mix(col, vec3(.95,.52,.20)*(.55+.45*smoothstep(-.0235,.0,bulb)), gl*.86*min(1.,lamp*1.6));
    hot = (vec3(1.,.78,.46)*fil*2.0 + vec3(1.,.66,.30)*exp(-bw*bw*5200.)*.9)*lamp; // HDR, blooms
    col += warm*(.10*exp(-r*7.)+.22*exp(-r*26.))*lamp*min(1.,gain); hot *= mix(.55,1.,min(1.,gain)); }
  // the person: colours untouched except a soft warm lift and a rim on the edge that faces the lamp
  float fa1 = textureLod(tFgA, fa, 0.).a; if(fg.a > .003){
    float inFace = smoothstep(face.z*1.9*max(uAsp.x,.75), face.z*.9*max(uAsp.x,.75), faceD);
    vec2 e = vec2(.012/A,.012); vec2 g; 
    if(uK > .66) g = vec2(textureLod(tFgB, ff+vec2(e.x,0.),3.).a-textureLod(tFgB, ff-vec2(e.x,0.),3.).a, textureLod(tFgB, ff+vec2(0.,e.y),3.).a-textureLod(tFgB, ff-vec2(0.,e.y),3.).a);
    else g = vec2(textureLod(tFgA, ff+vec2(e.x,0.),3.).a-textureLod(tFgA, ff-vec2(e.x,0.),3.).a, textureLod(tFgA, ff+vec2(0.,e.y),3.).a-textureLod(tFgA, ff-vec2(0.,e.y),3.).a);
    float rim = clamp(-dot(g, dl/max(r,.02)), 0., 1.)*fall*lamp;
    float wrap = max(dot(normalize(vec3(xf.ba*(1.-inFace*.75), 1.)), normalize(vec3(dl,.5))), 0.)*fall*lamp;
    vec3 f = fg.rgb*(1. + warm*wrap*mix(.65,.18,inFace)*gain) + (fg.rgb*.8+.05)*warm*rim*mix(1.5,.5,inFace)*min(1.,gain*1.4);
    col = mix(col, f, fg.a); hot *= 1.-fg.a; }
  col += (uTintB*.5+vec3(.25,.3,.45))*edge*.55;
  if(so > 0.){ float keep = 1.-smoothstep(face.z*2.4, face.z*1.2, faceD); vec2 sp = vec2(vUv.x*A, vUv.y)+P*1.9; float s4 = flakes(sp, 6.5, .19, .075, 4.), s5 = flakes(sp+P*1.5, 3.1, .28, .085, 5.);
    col = mix(col, snowC*1.1, s4*.7*so*keep); col = mix(col, snowC, s5*.20*so*keep); }
  float gl = vUv.x*.9+vUv.y*.6-.75+uGlare; col += vec3(.8,.88,1.)*(.006+.012*smoothstep(.05,.3,lum))*(smoothstep(.10,.0,abs(gl))+.6*smoothstep(.03,.0,abs(gl-.17)))*uOpen;
  gl_FragColor = vec4(toHDR(col*uLit)+hot*uLit/uEV*2.2, uReady);
}`

// ---- room -------------------------------------------------------------------------------------------
export const backVS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }`
export const backFS = `
uniform float uTime, uOn, uWide, uEV; uniform vec3 uTint; varying vec2 vUv; ${HASH}
vec3 pal(float x){ return x < .34 ? vec3(.03,.035,1.) : x < .56 ? vec3(.20,.05,1.) : x < .72 ? vec3(.04,.6,1.) : x < .93 ? vec3(1.,.55,.2) : vec3(1.,.03,.03); }
vec3 disc(vec2 p, float n, float rad, float sd, float soft){ p *= n; vec2 id = floor(p), f = fract(p)-.5, r = h22(id+sd); if(r.x > .42) return vec3(0.);
  vec2 o = (h22(id+sd+9.)-.5)*(1.-2.*rad); float d = length(f-o), s = rad*(.5+.5*r.y); float m = smoothstep(s, s*(1.-soft), d)*(.55+.45*smoothstep(s*.5, s, d)); return pal(h21(id+sd+3.))*m*(.55+.45*sin(uTime*(.3+r.y)+r.x*60.)); }
void main(){ vec2 p = (vUv-.5)*vec2(uWide, 1.)*9.; float y = vUv.y; // horizon ~ .36
  float band = exp(-pow((y-.44)/.10, 2.));
  vec3 c = vec3(.0003,.0002,.0012) + vec3(.0006,.0004,.0032)*exp(-pow((y-.42)/.13,2.)) + uTint*.0006*band;
  c += (disc(p, .9, .30, 1., .25)*.0055 + disc(p+3.7, 1.7, .32, 5., .22)*.011 + disc(p+8.1, 3.1, .30, 11., .3)*.016)*band;
  gl_FragColor = vec4(c*uOn*3./uEV, 1.); }`
export const floorVS = `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`
export const floorFS = `
uniform float uTime, uOn, uEV; uniform vec3 uTint; varying vec3 vW; ${HASH}
void main(){ // wet black stage: only the ripple highlights and the pool of light under the hero are added on top of the mirrored boxes
  vec2 p = vW.xz; float n = vn(p*vec2(5.,2.2)+uTime*vec2(.12,.05))*vn(p*vec2(11.,4.)-uTime*.08);
  float d = length((p-vec2(0.,.7))*vec2(.42,.55)); vec3 c = (uTint+.35)*(.009*exp(-d*d*1.4)*(.35+1.3*n));
  gl_FragColor = vec4(c*uOn*3./uEV, 1.); }`

// ---- snow in the room ---------------------------------------------------------------------------------
export const snowVS = `
attribute vec4 aR; uniform float uTime, uPx, uFloor, uMaxPx; uniform vec3 uBox, uHeroTint; varying float vA; varying vec3 vC;
void main(){ vec3 p = vec3((aR.x-.5)*uBox.x, 0., 0.); p.z = mix(-uBox.z, 5.5, aR.z); float sp = .35+.5*aR.w; p.y = uFloor + mod(aR.y*uBox.y - uTime*sp, uBox.y);
  p.x += sin(uTime*.5*sp+aR.x*40.)*.35; p.z += cos(uTime*.4+aR.y*30.)*.2; vec4 mv = viewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv;
  float s = (.020+.030*aR.w*aR.w)*uPx/-mv.z; float near = smoothstep(9., 3.5, -mv.z); s *= 1.+near*2.2; vA = (.55-.42*near)*smoothstep(uFloor, uFloor+.5, p.y)*min(1., s/1.6); gl_PointSize = clamp(s, 1.6, uMaxPx);
  float g = exp(-dot(p.xy*vec2(.33,.28),p.xy*vec2(.33,.28)))*smoothstep(-3.,1.,p.z); vC = vec3(.10,.13,.30)+(uHeroTint*.5+.45)*g; }`
export const snowFS = `uniform float uOn, uEV; varying float vA; varying vec3 vC; void main(){ float d = length(gl_PointCoord-.5); float a = smoothstep(.5,.12,d)*vA; gl_FragColor = vec4(vC*a*.96/uEV*uOn, 1.); }`
