// Post chain: scene -> (MSAA HalfFloat) -> dual-filter bloom pyramid -> composite (tone map, grade, CA, vignette, grain, flash)
import * as THREE from 'three'
const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`
const tri = new THREE.BufferGeometry()
tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
tri.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2))
const mat = (fs, u, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, ...extra })

export class Post {
  constructor(renderer, shared, tier) {
    this.r = renderer; this.tier = tier; this.levels = tier === 'low' ? 4 : 5
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    this.mesh = new THREE.Mesh(tri, null); this.mesh.frustumCulled = false
    this.scene = new THREE.Scene(); this.scene.add(this.mesh)
    const opt = { type: THREE.HalfFloatType, depthBuffer: false }
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: tier === 'low' ? 0 : 4 })
    this.mips = Array.from({ length: this.levels }, () => new THREE.WebGLRenderTarget(4, 4, opt))
    this.ups = Array.from({ length: this.levels - 1 }, () => new THREE.WebGLRenderTarget(4, 4, opt))
    this.down = mat(`uniform sampler2D tD; uniform vec2 px; uniform float first; varying vec2 vUv;
      vec3 s(vec2 o){ vec3 c = min(texture2D(tD, vUv + o*px).rgb, vec3(24.)); if(first>.5){ float l = max(c.r,max(c.g,c.b)); c *= smoothstep(.62, 1.5, l); c /= 1. + l*.12; } return c; }
      void main(){ vec3 c = s(vec2(0.))*4. + s(vec2(-1.,-1.)) + s(vec2(1.,-1.)) + s(vec2(-1.,1.)) + s(vec2(1.,1.)); gl_FragColor = vec4(c/8., 1.); }`,
      { tD: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } })
    this.up = mat(`uniform sampler2D tD, tB; uniform vec2 px; uniform float k; varying vec2 vUv;
      void main(){ vec3 c = vec3(0.);
        c += texture2D(tD, vUv+vec2(-2.,0.)*px).rgb + texture2D(tD, vUv+vec2(2.,0.)*px).rgb + texture2D(tD, vUv+vec2(0.,2.)*px).rgb + texture2D(tD, vUv+vec2(0.,-2.)*px).rgb;
        c += 2.*(texture2D(tD, vUv+vec2(-1.,1.)*px).rgb + texture2D(tD, vUv+vec2(1.,1.)*px).rgb + texture2D(tD, vUv+vec2(1.,-1.)*px).rgb + texture2D(tD, vUv+vec2(-1.,-1.)*px).rgb);
        gl_FragColor = vec4(c/12.*k + texture2D(tB, vUv).rgb, 1.); }`,
      { tD: { value: null }, tB: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } })
    this.u = { tD: { value: null }, tB: { value: null }, uBloom: { value: .55 }, uCA: { value: 0 }, uVig: { value: 1 }, uSat: { value: 1.06 }, uExposure: { value: 1 },
      uFlash: shared.uFlash, uTime: shared.uTime, uRes: shared.uRes, uFade: { value: 1 }, uGrain: { value: .035 } }
    this.comp = mat(`uniform sampler2D tD, tB; uniform float uBloom,uCA,uVig,uSat,uExposure,uFlash,uTime,uFade,uGrain; uniform vec2 uRes; varying vec2 vUv;
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
      void main(){ vec2 c = vUv-.5; float r2 = dot(c,c); vec2 o = c*uCA*(.3+r2*2.);
        vec3 s = vec3(texture2D(tD,vUv-o).r, texture2D(tD,vUv).g, texture2D(tD,vUv+o).b);
        s += texture2D(tB, vUv).rgb*uBloom; s *= uExposure;
        s += vec3(1.,.93,.98)*uFlash*1.6;
        s = aces(s*.82);
        float l = dot(s, vec3(.299,.587,.114)); s = mix(vec3(l), s, uSat);
        s = mix(s, s + vec3(.0012,.0006,.0045)*(1.-l), .8);
        s *= 1.-uVig*smoothstep(.12,.75,r2)*.55;
        s = pow(max(s,0.), vec3(1./2.2));
        s += (h(floor(vUv*uRes)+fract(uTime)*91.7)-.5)*uGrain;
        gl_FragColor = vec4(s*uFade, 1.); }`, this.u)
  }
  setSize(w, h) {
    this.main.setSize(w, h); let a = w, b = h
    const cap = this.tier === 'low' ? 2 : 1 // extra shrink of first level on low
    a = w / cap; b = h / cap
    this.mips.forEach((m, i) => { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); m.setSize(a, b); if (this.ups[i]) this.ups[i].setSize(a, b) })
  }
  pass(m, target) { this.mesh.material = m; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam) }
  render(scene, camera) {
    const r = this.r; r.setRenderTarget(this.main); r.clear(); r.render(scene, camera)
    let src = this.main.texture, sw = this.main.width, sh = this.main.height
    this.mips.forEach((m, i) => { this.down.uniforms.tD.value = src; this.down.uniforms.px.value.set(1 / sw, 1 / sh); this.down.uniforms.first.value = i ? 0 : 1; this.pass(this.down, m); src = m.texture; sw = m.width; sh = m.height })
    for (let i = this.levels - 2; i >= 0; i--) {
      this.up.uniforms.tD.value = src; this.up.uniforms.tB.value = this.mips[i].texture; this.up.uniforms.px.value.set(1 / this.mips[i].width, 1 / this.mips[i].height); this.up.uniforms.k.value = .85
      this.pass(this.up, this.ups[i]); src = this.ups[i].texture
    }
    this.u.tD.value = this.main.texture; this.u.tB.value = src; this.pass(this.comp, null)
  }
}
