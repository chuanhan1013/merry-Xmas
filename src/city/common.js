// Shared GLSL + helpers for the city: power logic, light field, haze, clearance test.
import * as THREE from 'three'
import { BOARDS } from '../layout.js'

export function makeRng(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
export const LIN = hex => { const c = new THREE.Color(hex); return [c.r, c.g, c.b] }

/** true if a sphere at p (radius r) would sit on a hero board or between it and the show camera */
const _q = new THREE.Vector3(), _iq = BOARDS.map(b => b.quat.clone().invert())
export function blocked(x, y, z, r = 0) {
  for (let i = 0; i < BOARDS.length; i++) {
    const b = BOARDS[i]; _q.set(x, y, z).sub(b.pos).applyQuaternion(_iq[i])
    if (_q.z < -1.9 || _q.z > 23.5) continue
    const k = Math.max(0, _q.z / 23.5), hw = b.w / 2 * (1 - k) + 2.8 * k + .7 + r, up = b.h / 2 * (1 - k) + 1.6 * k + .7 + r, dn = up + 2.2 * (1 - k)
    if (Math.abs(_q.x) < hw && _q.y < up && _q.y > -dn) return true
  }
  return false
}

export const PLAZA_Z0 = -252 // street walls end here, the plaza opens
export const LAMP0 = new THREE.Vector3(6.1, 4.3, -9) // the lonely lamp of act 1

export const GLSL = /* glsl */`
uniform float uT,uTime,uBeat,uPower,uIgnite,uPx,uGate,uLamp0;
uniform sampler2D tLM;
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float sq(float x){ return x*x; }
/* power of anything at world z. s = 0..1 per-item seed. Pure function of uT */
float cityOn(float z, float s){
  if(uT<8.) return 0.;
  if(uT<72.){
    float d=z-uIgnite-s*9.;
    if(d<0.) return 0.;
    float young=1.-smoothstep(5.,24.,d);
    float fl=step(.42,h11(floor(uT*22.)+floor(s*977.)));
    return smoothstep(7.98,8.35,uT)*mix(1.,fl*1.7,young);
  }
  if(uT<76.){
    float k=floor(clamp(abs(z+237.)/140.,0.,1.)*6.)/6.;
    float off=72.+.8*(1.-k)+s*.05;
    float e=off-uT;
    return e<0.?0.:(e<.1?step(.5,fract(e*40.))*.6:1.);
  }
  float on=76.+abs(z+236.)/190.+s*.06;
  return uT<on?0.:1.+1.5*exp(-(uT-on)*2.4);
}
float beatPhase(){ return -log(max(uBeat,.0112))/4.5; } /* 0..1 within the bar */
vec3 treeCol(float z){
  float k=fract(-z*.0082-uTime*.028+.12)*3.;
  vec3 a=vec3(.018,.028,1.),b=vec3(.21,.03,1.),c=vec3(.03,.48,1.);
  float f=smoothstep(.15,.85,fract(k));
  return k<1.?mix(a,b,f):(k<2.?mix(b,c,f):mix(c,a,f));
}
vec3 lm(float side,float y,float z){
  vec3 t=texture2D(tLM,vec2((30.-z)/320.,(side+clamp(y/40.,.012,.988))*.5)).rgb; return t*t*4.;
}
/* incoming light at a point: sign glow light-field + LED trees + gate + lonely lamp + moon */
vec3 cityLight(vec3 p, vec3 n){
  vec3 c=vec3(.060,.085,.205)*(.25+.75*max(0.,dot(n,vec3(-.33,.80,.50))));
  float on=cityOn(p.z,.5);
  if(p.z>-256.){
    float dl=max(0.,p.x+12.5),dr=max(0.,12.5-p.x);
    c+=lm(0.,p.y,p.z)*(.45+.55*max(0.,-n.x)+.2*max(0.,n.z))/(1.+dl*dl*.05)*on;
    c+=lm(1.,p.y,p.z)*(.45+.55*max(0.,n.x)+.2*max(0.,n.z))/(1.+dr*dr*.05)*on;
    float ax=abs(p.x)-7.2;
    c+=treeCol(p.z)*(.55+.25*uBeat)*exp(-sq((p.y-4.5)/6.5))/(1.+ax*ax*.10)*(.45+.55*max(0.,-n.x*sign(p.x)*sign(ax)))*on;
    float gz=(p.z+33.)/7.;
    c+=vec3(1.7,.16,.13)*uGate*(.3+.7*max(0.,n.z*sign(p.z+34.)))/(1.+gz*gz+sq((p.y-11.)/11.));
  } else {
    float d=length(p.xz-vec2(0.,-345.));
    c+=(vec3(1.,.62,.30)*.8+treeCol(p.z)*.3)*on/(1.+sq(d/26.))*(.5+.5*max(0.,dot(n,normalize(vec3(-p.x,14.,-345.-p.z)))))*exp(-p.y*.02);
    float wd=max(0.,min(45.-abs(p.x),min(p.z+412.,-p.z-250.))); c+=vec3(1.,.55,.30)*.75*on*exp(-p.y*.20)/(1.+wd*wd*.035); /* shopfronts around the square */
  }
  vec3 L=vec3(${LAMP0.x.toFixed(2)},${LAMP0.y.toFixed(2)},${LAMP0.z.toFixed(2)})-p; float l2=dot(L,L);
  c+=vec3(1.,.60,.26)*uLamp0*8.5*(.25+.75*max(0.,dot(n,L)/sqrt(l2)))/(1.+l2*.42);
  return c;
}
float hazeAmt(vec3 p){ float d=distance(p,cameraPosition); return 1.-exp(-d*mix(.0052,.0021,smoothstep(8.,40.,cameraPosition.y))*mix(1.,.55,smoothstep(0.,70.,p.y))); }
vec3 hazeCol(vec3 p){ float on=clamp(cityOn(p.z,.3),0.,1.3); return mix(vec3(.0030,.0042,.0145),mix(vec3(.052,.020,.135),treeCol(p.z)*.13+vec3(.024,.008,.03),.5)*exp(-p.y*.016),on); }
vec3 haze(vec3 c, vec3 p){ return mix(c,hazeCol(p),hazeAmt(p)); }
`

export class Common {
  constructor(ctx) {
    this.ctx = ctx
    this.lm = document.createElement('canvas'); this.lm.width = 1024; this.lm.height = 256
    const g = this.g = this.lm.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 256); g.globalCompositeOperation = 'lighter'
    this.tLM = new THREE.CanvasTexture(this.lm); this.tLM.flipY = false; this.tLM.colorSpace = THREE.NoColorSpace; this.tLM.generateMipmaps = false; this.tLM.minFilter = THREE.LinearFilter
    const { uT, uTime, uBeat, uPower, uPx } = ctx.u, uIgnite = { value: 20 } // own front: leads the shared one so the wave starts in view
    this.u = { uT, uTime, uBeat, uPower, uIgnite, uPx, uGate: { value: 0 }, uLamp0: { value: 1 }, tLM: { value: this.tLM } }
  }
  /** paint a glow into the wall light-field. side -1|1, linear rgb, radius in m */
  glow(side, z, y, r, rgb, k = 1, ry = r) {
    const g = this.g, off = side > 0 ? 128 : 0, x = (30 - z) * 3.2, yy = off + y * 3.2
    const c = rgb.map(v => Math.min(255, Math.round(Math.sqrt(Math.max(0, v * k) / 4) * 255)))
    g.save(); g.beginPath(); g.rect(0, off, 1024, 128); g.clip(); g.translate(x, yy); g.scale(r * 3.2, ry * 3.2)
    const G = g.createRadialGradient(0, 0, 0, 0, 0, 1)
    for (const [s, a] of [[0, 1], [.25, .72], [.5, .36], [.75, .12], [1, 0]]) G.addColorStop(s, `rgba(${c},${a})`)
    g.fillStyle = G; g.fillRect(-1, -1, 2, 2); g.restore()
  }
  mat(vs, fs, uniforms = {}, opts = {}) {
    return new THREE.ShaderMaterial({ uniforms: { ...this.u, ...uniforms }, vertexShader: GLSL + vs, fragmentShader: GLSL + fs, toneMapped: false, ...opts })
  }
}
/** z-chunks: everything behind the camera is dropped (the show always looks down -Z) */
export const CHUNKS = [-62, -118, -172, -226, -1e9]
export const chunkOf = (z, C = CHUNKS) => C.findIndex(c => z > c)
export const ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }
