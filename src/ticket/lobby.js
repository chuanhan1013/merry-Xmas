// Everything around the ticket: velvet dark, out-of-focus Midosuji, the light behind the tear, rays, paper bits, foil shards, the caption.
import * as THREE from 'three'
import { GLSL_DEFORM, GLSL_SPECTRAL, HB, HS } from './mesh.js'
import { COPY } from './art.js'
const v = x => ({ value: x })
const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); return g }
const mesh = (g, m, ro) => { const x = new THREE.Mesh(g, m); x.frustumCulled = false; x.renderOrder = ro; return x }
const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }

export function createLobby(ctx, paper) {
  const R = (s => () => { s = Math.imul(s ^ s >>> 15, 1 | s) + 0x6D2B79F5 | 0; const t = Math.imul(s ^ s >>> 7, 61 | s) ^ s; return ((t ^ t >>> 14) >>> 0) / 4294967296 })(1225)
  const n = { low: [48, 14, 22, 200], med: [84, 22, 40, 420], high: [150, 34, 64, 800] }[ctx.tier] || [84, 22, 40, 420], group = new THREE.Group()
  const u = { ...paper.u, uFade: v(1), uAspect: v(1), uBurst: paper.u.uBurst }

  // ---- bokeh: two receding rows of LED trees, thrown far out of focus -----------------------
  { const g = quad(), a = [], c = [], pal = ['#2b2bff', '#2b2bff', '#7a3cff', '#35c8ff', '#4a49ff', '#cdb8f2', '#ffd9a0'].map(h => new THREE.Color(h)), red = new THREE.Color('#ff2a2a')
    const T = 14; for (let i = 0; i < n[0]; i++) { // 2 x 7 trees; the odd ones out are car lamps down the street
      const k = i % T, s = k % 2 ? 1 : -1, d = (k >> 1) / 6, z = -1.6 - 13 * Math.pow(d, 1.4), low = i % 15 === 7, an = R() * 6.28, rr = Math.sqrt(R()) * .95
      a.push(s * (low ? .5 + R() * .5 : 1.55 + Math.cos(an) * rr * .62), low ? -1.25 - R() * .2 : .55 + Math.sin(an) * rr * 1.15 + d * .3, z, .045 + Math.pow(R(), 1.7) * .15 + d * .05)
      const q = low ? (R() < .6 ? red : pal[6]) : R() < .62 ? pal[(k * 3 + 1) % 5] : pal[(R() * pal.length) | 0], b = (.05 + Math.pow(R(), 2.2) * .40) * (1 - d * .3); c.push(q.r * b, q.g * b, q.b * b, R()) }
    for (let i = 0; i < n[1]; i++) { a.push((R() - .5) * 3.2, R() * 5 - 2.5, -1.4 + R() * 2.4, .008 + Math.pow(R(), 3) * .03); c.push(.5, .5, .62, 2 + R()) }
    g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(c), 4)); g.instanceCount = a.length / 4
    group.add(mesh(g, new THREE.ShaderMaterial({ ...ADD, uniforms: u, vertexShader: `attribute vec4 aP,aC; uniform float uTime,uAspect,uFade; varying vec2 v; varying vec4 c; varying float snow;
      void main(){ v = position.xy; vec3 p = aP.xyz; snow = step(1.5,aC.a); float r = fract(aC.a);
        p.x *= mix(.72+.55*min(uAspect,2.), 1.+max(uAspect-1.,0.)*1.6, snow);
        if(snow>.5){ p.y = mod(p.y-uTime*(.09+.1*r)+2.5,5.)-2.5; p.x += .12*sin(uTime*.4+r*40.); } else p += .06*vec3(sin(uTime*.13+r*30.),cos(uTime*.11+r*50.),0.);
        c = aC; c.rgb *= uFade*(snow>.5 ? .8 : .8+.2*sin(uTime*(.5+r)+r*60.)); vec4 m = viewMatrix*vec4(p,1.); m.xy += position.xy*aP.w; gl_Position = projectionMatrix*m; }`,
      fragmentShader: `varying vec2 v; varying vec4 c; varying float snow; void main(){ float r = length(v); if(r>1.) discard; float disc = smoothstep(1.,.9,r)*(.55+.45*smoothstep(.55,.95,r)), fl = pow(1.-r,1.5); gl_FragColor = vec4(c.rgb*mix(disc,fl,snow),1.); }` }), -5)) }

  // ---- things that live in tear space
  const plane = (s0, s1, n0, n1, z) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([s0, n0, z, s1, n0, z, s0, n1, z, s1, n1, z], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); return g }
  const tv = `varying vec2 q; ${GLSL_DEFORM} void main(){ q = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(place(position),1.); }`
  const shadow = mesh(plane(-.5, 1.5, -HB - .45, HS + .5, -.32), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: tv, fragmentShader: `varying vec2 q; void main(){ vec2 d = vec2(abs(q.x-.5)-.42, abs(q.y+.525)-1.0); float k = length(max(d,0.))+min(max(d.x,d.y),0.); gl_FragColor = vec4(0.,0.,.004, .88*smoothstep(.42,-.06,k)); }` }), -4)
  const NOISE = `uniform sampler2D tNoise; uniform float uPulse, uFade;`
  const glow = mesh(plane(-.7, 1.7, -.9, .9, -.045), new THREE.ShaderMaterial({ ...ADD, uniforms: u, side: THREE.DoubleSide, vertexShader: tv, fragmentShader: `varying vec2 q; uniform float uP,uDir,uTime; ${NOISE}
    void main(){ float sd = uDir<0. ? 1.-q.x : q.x, f = uP*1.06-.03, o = smoothstep(f+.01, f-.22, sd)*smoothstep(0.,.05,uP), an = abs(q.y);
      float inr = smoothstep(-.02-.25*uP,.03,sd)*smoothstep(1.02+.25*uP*uP,.97,sd), nz = texture2D(tNoise, vec2(q.x*.035+uTime*.0004,.3)).r;
      vec3 c = mix(vec3(.16,.2,2.4), vec3(1.5,.32,2.2), smoothstep(.35,.65,nz)); c = mix(c, vec3(2.6,1.6,.9), smoothstep(.62,.8,texture2D(tNoise, vec2(q.x*.027,.7)).g));
      float idle = exp(-an/.02)*(.45+uPulse*2.2*exp(-pow((sd-uPulse*0.-fract(uTime*.32)*1.5+.25)/.09,2.)));
      // beyond the gap: the lit avenue, out of focus
      vec3 bk = vec3(0.); for(int k=0;k<2;k++){ float sc = k==0 ? 9. : 17.; vec2 g = q*sc+float(k)*3.7; g.y += .5*mod(floor(g.x),2.); vec2 id = floor(g); vec4 h = texture2D(tNoise, (id+.5)/61.); vec2 dd = fract(g)-.5-(h.rg-.5)*.7; float rr = .30+.16*h.b;
        bk += (h.a>.62 ? vec3(2.4,1.5,.8) : h.a>.5 ? vec3(.5,1.5,2.4) : h.a>.4 ? vec3(1.6,.5,2.4) : vec3(.25,.3,2.6))*smoothstep(rr,rr-.07,length(dd))*(.6+.4*sin(uTime*1.7+h.g*40.)); }
      float gap = smoothstep(.06+.14*o,.0,an);
      vec3 r = c*idle*(1.-o) + (bk*.42*gap + c*.20*exp(-an/.07) + vec3(1.3,1.0,1.6)*exp(-an/.010))*o;
      gl_FragColor = vec4(r*inr*uFade, 1.); }` }), 3)
  const rays = mesh(plane(-.9, 1.9, -1.5, 1.2, .16), new THREE.ShaderMaterial({ ...ADD, depthTest: false, side: THREE.DoubleSide, uniforms: u, vertexShader: tv, fragmentShader: `varying vec2 q; uniform float uP,uDir,uTime; ${NOISE}
    void main(){ float sd = uDir<0. ? 1.-q.x : q.x, f = clamp(uP*1.06-.03,0.,1.), an = abs(q.y), a = (sd-f*.45)/(an+.30);
      float n = texture2D(tNoise, vec2(a*.055+uTime*.0012,.21+sign(q.y)*.2)).r*texture2D(tNoise, vec2(a*.021-uTime*.0008,.62)).g; n = smoothstep(.2,.55,n);
      float win = smoothstep(-.12-an*.5,.06,sd)*smoothstep(f+an*.55+.05,f-.12,sd), k = smoothstep(0.,.25,uP);
      vec3 c = mix(vec3(.24,.28,1.5), vec3(1.1,.45,1.35), smoothstep(-1.,1.,a));
      gl_FragColor = vec4(c*k*win*uFade*(n*.34*exp(-an*2.8)*smoothstep(0.,.10,an)), 1.); }` }), 6)
  group.add(shadow); paper.root.add(glow, rays)

  // ---- paper bits, thrown as the tear front passes them
  const birth = new Float32Array(n[2]).fill(-99), pos = new Float32Array(n[2]); let bits
  { const g = quad(), a = []; for (let i = 0; i < n[2]; i++) { pos[i] = (i + R()) / n[2]; a.push(pos[i], R(), R(), R()) } g.setAttribute('aR', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); const b = new THREE.InstancedBufferAttribute(birth, 1); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aB', b); g.instanceCount = n[2]
    bits = mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...u, uNow: v(0) }, vertexShader: `attribute vec4 aR; attribute float aB; uniform float uNow; varying vec3 c; ${GLSL_DEFORM}
      void main(){ float t = uNow-aB, life = step(0.,t)*smoothstep(2.6,1.6,t); vec3 p = place(vec3(uDir<0.?1.-aR.x:aR.x, 0., .03)); p += vec3((aR.y-.5)*.75,(aR.z-.25)*.75,.15+aR.w*.7)*(1.-exp(-t*2.6))*.62; p.y -= .16*t*t; p.x += .03*sin(t*7.+aR.w*20.);
        float a = t*(5.+9.*aR.y)+aR.z*6., b = t*(4.+8.*aR.z); vec3 X = vec3(cos(a),sin(a),0.), Y = vec3(-sin(a)*cos(b),cos(a)*cos(b),sin(b)); float s = (.0035+.007*aR.w)*life;
        c = mix(vec3(.62,.54,.7), vec3(.9,.03,.05), step(.6,aR.y))*(.45+.75*abs(cos(b+.6)));
        gl_Position = projectionMatrix*modelViewMatrix*vec4(p+(X*position.x*(.6+aR.y)+Y*position.y)*s,1.); }`, fragmentShader: `varying vec3 c; void main(){ gl_FragColor = vec4(c,1.); }` }), 5); paper.root.add(bits) }

  // ---- foil shatters into light
  let shards
  { const g = quad(), a = [], b = []; for (let i = 0; i < n[3]; i++) { a.push(R(), -Math.pow(R(), .85) * (HB - .05), R(), R()); b.push(R() - .5, R() - .5, R(), R()) } g.setAttribute('aR', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); g.setAttribute('aV', new THREE.InstancedBufferAttribute(new Float32Array(b), 4)); g.instanceCount = n[3]
    shards = mesh(g, new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide, uniforms: u, vertexShader: `attribute vec4 aR,aV; uniform float uBurst,uFade; varying vec3 c; varying vec2 v; ${GLSL_DEFORM} ${GLSL_SPECTRAL}
      void main(){ v = position.xy; float t = max(uBurst-aR.z*.22,0.), e = 1.-exp(-t*3.4); vec3 p = place(vec3(aR.xy,.02)); vec3 dir = normalize(vec3(p.x*.9+aV.x*1.5, (p.y+.25)*.6+aV.y*1.4, .25+aV.z*1.3)); p += dir*e*(.5+1.7*aR.w) + .10*vec3(sin(t*5.+aR.w*30.),cos(t*4.+aR.z*30.),0.)*e;
        float a = aV.w*6.28+t*(6.*aV.x), b = aR.w*6.28+t*(9.+14.*aV.z); vec3 X = vec3(cos(a),sin(a),0.), Y = vec3(-sin(a)*cos(b),cos(a)*cos(b),sin(b)); float s = (.006+.017*aV.w*aV.w)*step(1e-4,t);
        float fl = pow(abs(cos(b)),6.); c = (vec3(.18,.16,.3)+(spectral(.4+.3*fract(b*.35+aR.x*2.))*1.7+.5)*fl*2.6)*smoothstep(1.25,.45,t)*uFade;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(p+(X*position.x*.7+Y*position.y)*s,1.); }`, fragmentShader: `varying vec3 c; varying vec2 v; void main(){ if(abs(v.x)+abs(v.y)*.6>1.) discard; gl_FragColor = vec4(c,1.); }` }), 7); shards.visible = false; paper.root.add(shards) }

  // ---- caption, pinned to the lens
  const cv = document.createElement('canvas'), tex = new THREE.CanvasTexture(cv); cv.width = 1024; cv.height = 160; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter
  const cap = mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { tMap: v(tex), uA: v(0), uTime: ctx.u.uTime, uBar: v(-1) }, vertexShader: `varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D tMap; uniform float uA,uTime,uBar; varying vec2 v; void main(){ float m = texture2D(tMap,v).r, s = exp(-pow((v.x-fract(uTime*.16)*1.8+.4)/.07,2.)); vec3 c = mix(vec3(.60,.47,.86), vec3(1.1,1.05,1.2), s);
      if(uBar>=0.){ float x = (v.x-.3)/.4, y = abs(v.y-.12); if(x>0.&&x<1.&&y<.014){ float on = step(x,uBar); m = max(m, on+.18); c = mix(c, vec3(1.7,.9,.4), on*step(y,1.)); } } gl_FragColor = vec4(c, m*uA); }` }), 20)
  let capKey = ''
  function caption(mode, force) {
    if (mode === capKey && !force) return; capKey = mode; const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 160); g.fillStyle = g.strokeStyle = '#fff'; g.textBaseline = 'middle'; g.lineCap = 'round'
    const f = (s, w) => `${w} ${s}px Round, "PingFang TC", "Noto Sans TC", sans-serif`, ls = x => { try { g.letterSpacing = x + 'px' } catch {} }
    if (mode === 'dim') { g.textAlign = 'center'; g.font = f(50, 700); ls(14); g.fillText(COPY.dim, 519, 72) } else {
      g.textAlign = 'left'; g.font = f(54, 700); ls(9); const a = g.measureText(COPY.hint).width; g.font = f(42, 500); ls(5); const b = g.measureText(COPY.sound).width, tot = a + 52 + 62 + b, x = (1024 - tot) / 2
      g.font = f(54, 700); ls(9); g.fillText(COPY.hint, x, 80); g.globalAlpha = .45; g.fillRect(x + a + 21, 58, 2.5, 44); g.globalAlpha = .82
      const sx = x + a + 52, y = 79; g.beginPath(); g.moveTo(sx, y - 7); g.lineTo(sx + 9, y - 7); g.lineTo(sx + 21, y - 18); g.lineTo(sx + 21, y + 18); g.lineTo(sx + 9, y + 7); g.lineTo(sx, y + 7); g.closePath(); g.fill(); g.lineWidth = 3.6; for (const r of [11, 21]) { g.beginPath(); g.arc(sx + 24, y, r, -.75, .75); g.stroke() }
      g.font = f(42, 500); ls(5); g.fillText(COPY.sound, sx + 62, 80); g.globalAlpha = 1 }
    ls(0); tex.needsUpdate = true
  }
  const black = mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { uK: v(0), uW: v(0), uLand: paper.u.uLand }, vertexShader: `varying vec2 v; void main(){ v = position.xy*2.; gl_Position = vec4(v,0.,1.); }`, fragmentShader: `uniform float uK,uW,uLand; varying vec2 v; void main(){ float g = clamp(uW*1.45*exp(-pow(abs(mix(v.y,v.x,uLand))*(5.2-3.7*uW),2.)-.35*pow(mix(v.x,v.y,uLand),2.)),0.,1.); vec3 c = mix(vec3(.5,.3,2.6), vec3(2.6,2.2,3.), g*g*g); gl_FragColor = vec4(c*g, max(uK,g)); }` }), 30)
  group.add(black)
  return { group, u, cap, caption, black, shards, bits, glow, rays, shadow,
    resetBits() { birth.fill(-99); bits.geometry.attributes.aB.needsUpdate = true },
    passBits(f, now) { let ch = 0; for (let i = 0; i < birth.length; i++) if (birth[i] < 0 && pos[i] < f) { birth[i] = now; ch = 1 } if (ch) bits.geometry.attributes.aB.needsUpdate = true },
  }
}
