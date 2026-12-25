// Night dome (gradient, moonlit cloud, city glow, moon, aurora) + point stars. Drawn after opaque geometry at the far plane.
import * as THREE from 'three'

/** tileable 4-channel fbm, shared by dome, smoke and tree */
export function makeNoise(rng, S = 256) {
  const out = new Uint8Array(S * S * 4), acc = new Float32Array(S * S)
  for (let c = 0; c < 4; c++) {
    acc.fill(0); let amp = .5, tot = 0
    for (let o = 0, f = c === 3 ? 16 : 4; o < 5; o++, f *= 2) {
      const g = new Float32Array(f * f); for (let i = 0; i < g.length; i++) g[i] = rng()
      for (let y = 0; y < S; y++) { const v = y / S * f, y0 = v | 0, y1 = (y0 + 1) % f; let fy = v - y0; fy = fy * fy * (3 - 2 * fy)
        for (let x = 0; x < S; x++) { const u = x / S * f, x0 = u | 0, x1 = (x0 + 1) % f; let fx = u - x0; fx = fx * fx * (3 - 2 * fx)
          const a = g[y0 * f + x0], b = g[y0 * f + x1], d = g[y1 * f + x0], e = g[y1 * f + x1]; acc[y * S + x] += amp * (a + (b - a) * fx + (d - a) * fy + (a - b - d + e) * fx * fy) } }
      tot += amp; amp *= .52
    }
    let lo = 1e9, hi = -1e9; for (const v of acc) { if (v < lo) lo = v; if (v > hi) hi = v }
    for (let i = 0; i < acc.length; i++) out[i * 4 + c] = 255 * (acc[i] - lo) / (hi - lo)
  }
  const t = new THREE.DataTexture(out, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true
  return t
}

const az = d => d * Math.PI / 180
const dir = (a, e) => new THREE.Vector3(Math.sin(az(a)) * Math.cos(az(e)), Math.sin(az(e)), -Math.cos(az(a)) * Math.cos(az(e)))
export const MOON = dir(-27, 25)

export function createDome(ctx, noise, lights) {
  const group = new THREE.Group()
  const u = { tN: { value: noise }, uMoon: { value: MOON }, uPower: ctx.u.uPower, uT2: { value: 0 }, uAur: { value: 0 }, uLP: { value: lights.pos }, uLC: { value: lights.col }, uCam: { value: new THREE.Vector3() }, uDark: { value: 0 }, uCalm: { value: 0 } }
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: u,
    vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*vec4(mat3(viewMatrix)*position*500., 1.); gl_Position = p.xyww; gl_Position.z *= .99999; }`,
    fragmentShader: `uniform sampler2D tN; uniform vec3 uMoon,uCam; uniform float uPower,uT2,uAur,uDark,uCalm; uniform vec4 uLP[4]; uniform vec3 uLC[4]; varying vec3 vD;
      void main(){
        vec3 d = normalize(vD); float h = max(d.y, 0.), pw = min(uPower, 1.2);
        vec3 c = mix(vec3(.0062,.0035,.030), vec3(.0011,.0010,.0052), smoothstep(0., .55, h));
        float az = d.x/max(.25, abs(d.z));
        float hv = texture2D(tN, vec2(az*.22, .3)).g; // uneven light pollution
        c += (vec3(.012,.007,.050)*exp(-h*7.) + vec3(.060,.022,.050)*exp(-h*30.)*(.35+hv*1.1))*pw*.5;
        // moon
        float md = dot(d, uMoon), ma = acos(clamp(md,-1.,1.)); vec3 mc = vec3(.80,.86,1.);
        vec3 mt = normalize(cross(vec3(0.,1.,0.), uMoon)); vec2 mu = vec2(dot(d, mt), dot(d, cross(uMoon, mt)))/.030; float mr = length(mu);
        float disc = smoothstep(1.02, .96, mr), mz = sqrt(max(0., 1.-min(mr*mr, 1.))), lit = smoothstep(-.12, .5, mu.x*.62 + mu.y*.25 + mz*.62);
        float mar = texture2D(tN, mu*.13+.37).r; 
        // clouds: two sheared sheets on a flat ceiling
        vec2 q = d.xz/(h+.13); vec2 wp = texture2D(tN, q*.05 + 3.1).rg-.5; float n = texture2D(tN, q*vec2(.075,.15) + wp*.10 + vec2(uT2*.0011, 0.)).r*.55 + texture2D(tN, q*vec2(.26,.44) + wp*.25 - vec2(uT2*.0019, uT2*.0006)).g*.30 + texture2D(tN, q*vec2(.5,.8) + wp*.3).a*.15;
        float cl = smoothstep(.48, .74, n)*smoothstep(.0, .10, d.y), thin = smoothstep(.36, .7, n)*smoothstep(.0,.08,d.y);
        c += mc*disc*lit*(.42+.85*smoothstep(.75,.25,mar))*1.15*(1.-cl*.6);
        c += mc*(exp(-ma*26.)*.10 + exp(-ma*7.)*.020)*(.55 + cl*1.4);
        c += cl*(mc*.020*(.15 + exp(-ma*3.)*1.6) + vec3(.020,.010,.040)*pw*exp(-h*3.));
        // every burst lights the cloud ceiling and the haze around it
        for (int i=0;i<4;i++){ vec3 l = normalize(uLP[i].xyz - uCam); float x = 1.-dot(d,l); c += min(uLC[i], vec3(1.1))*(1.-.68*uCalm)*(cl*.17*exp(-x*22.) + thin*.035*exp(-x*30.) + .007*exp(-x*16.) + .012*exp(-h*9.)*exp(-x*7.)); }
        if (uAur > .001) { // curtains
          float w = texture2D(tN, vec2(az*.16 + uT2*.004, .1+uT2*.0012)).r, w2 = texture2D(tN, vec2(az*.11 - uT2*.003, .62)).b;
          float r1 = texture2D(tN, vec2(az*1.5 + w*.9, h*.05 + uT2*.012)).a, r2 = texture2D(tN, vec2(az*1.1 - w2*.8, .4 + h*.04 - uT2*.009)).a; r1 = smoothstep(.3,.8,r1); r2 = smoothstep(.3,.8,r2);
          float y1 = h - .17 - .30*w, y2 = h - .30 - .26*w2;
          float a1 = smoothstep(-.012, .02, y1)*exp(-max(y1,0.)*(5.+9.*(1.-r1)))*(.12+r1*1.5), a2 = smoothstep(-.015, .03, y2)*exp(-max(y2,0.)*(4.+8.*(1.-r2)))*(.10+r2*1.4);
          c += (mix(vec3(.02,.42,.55), vec3(.36,.16,.80), smoothstep(0., .20, y1))*a1 + mix(vec3(.30,.18,.85), vec3(.62,.30,.75), smoothstep(0., .25, y2))*a2*.8)*uAur*(1.-cl*.55);
        }
        c *= mix(.25, 1., smoothstep(-.16, .0, d.y));
        gl_FragColor = vec4(c, 1.);
      }` }))
  dome.frustumCulled = false; dome.renderOrder = 900
  // stars: real points, so they stay needle sharp. More of them come out when the city goes dark.
  const N = { low: 700, med: 1300, high: 2400 }[ctx.tier], p = new Float32Array(N * 3), a = new Float32Array(N * 3); let s = 17; const r = () => { s = Math.imul(s ^ s >>> 15, 2246822519) + 0x6D2B79F5 | 0; return ((s ^ s >>> 13) >>> 0) / 4294967296 }
  for (let i = 0; i < N; i++) { let v; const mw = i % 3 === 0; for (;;) { v = new THREE.Vector3(r() * 2 - 1, r() * 1.05 - .03, -r() * 1.1 + .25); const l = v.length(); if (l > 1 || l < .2) continue; v.divideScalar(l); if (mw && Math.abs(v.x * .64 + v.y * -.55 - v.z * -.25 + .06) > .11 * (1 + r())) continue; break } v.toArray(p, i * 3); const m = Math.pow(r(), 7); a.set([mw ? m * .6 : m, r(), r()], i * 3) }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(p, 3)); sg.setAttribute('aS', new THREE.BufferAttribute(a, 3))
  const stars = new THREE.Points(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...u, uRes: ctx.u.uRes, uTime: ctx.u.uTime },
    vertexShader: `attribute vec3 aS; uniform float uPower,uTime,uDark,uAur; uniform vec2 uRes; varying vec3 vC; void main(){ vec4 q = projectionMatrix*vec4(mat3(viewMatrix)*position*500., 1.); gl_Position = q.xyww; gl_Position.z *= .99998;
      float px = uRes.y/844., tw = .72 + .28*sin(uTime*(1.5+aS.y*3.5) + aS.z*40.), b = (.24 + 2.6*aS.x)*tw*mix(1., .42, min(uPower,1.))*(1.+uDark*1.3)*smoothstep(.0,.22,position.y);
      gl_PointSize = max(1.6, (1.5 + 2.6*aS.x)*max(px,.8)); vC = mix(vec3(.72,.80,1.), vec3(1.,.86,.72), step(.72, aS.z))*b; }`,
    fragmentShader: `varying vec3 vC; void main(){ float r = length(gl_PointCoord*2.-1.); gl_FragColor = vec4(vC*smoothstep(1.,.25,r), 1.); }` }))
  stars.frustumCulled = false; stars.renderOrder = 1
  group.add(dome, stars)
  return { group, u }
}
