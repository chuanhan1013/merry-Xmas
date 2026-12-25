// One instanced box + one instanced cylinder draw everything hard: ledges, trusses, tanks, poles, stalls. Snow settles on up-facing sides.
import * as THREE from 'three'
import { LIN, CHUNKS, chunkOf } from './common.js'
const cache = {}, lin = c => typeof c === 'string' ? (cache[c] ||= LIN(c)) : c
const o = new THREE.Object3D(), a = new THREE.Vector3(), b = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0, 1, 0)

export class Kit {
  constructor() { this.b = { m: [], c: [], e: [] }; this.c = { m: [], c: [], e: [] } }
  push(k, col, e, snow) { o.updateMatrix(); for (const v of o.matrix.elements) k.m.push(v); k.c.push(...lin(col), snow); k.e.push(e) }
  /** box by centre + size. e = emissive multiplier (follows city power) */
  box(x, y, z, sx, sy, sz, col = '#2a2836', { ry = 0, rx = 0, rz = 0, e = 0, snow = 1 } = {}) {
    o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(sx, sy, sz); this.push(this.b, col, e, snow)
  }
  beam(p, q, t, col = '#3a3848', { cyl = false, e = 0, snow = .6 } = {}) {
    a.set(...p); b.set(...q); const L = a.distanceTo(b); o.position.copy(a).add(b).multiplyScalar(.5); b.sub(a).normalize()
    if (cyl) { o.quaternion.setFromUnitVectors(Y, b); o.scale.set(t, L, t); this.push(this.c, col, e, snow) }
    else { o.quaternion.setFromUnitVectors(Z, b); o.scale.set(t, t, L); this.push(this.b, col, e, snow) }
  }
  cyl(x, y, z, d, h, col = '#2a2836', { e = 0, snow = 1, rx = 0, rz = 0 } = {}) { o.position.set(x, y, z); o.rotation.set(rx, 0, rz); o.scale.set(d, h, d); this.push(this.c, col, e, snow) }
  /** box-lattice beam between two points (4 chords + zigzag lacing) */
  truss(p, q, s, t, step, col, upv = [0, 1, 0]) {
    const A = new THREE.Vector3(...p), B = new THREE.Vector3(...q), d = B.clone().sub(A), L = d.length(); d.normalize()
    const U = new THREE.Vector3(...upv).addScaledVector(d, -new THREE.Vector3(...upv).dot(d)).normalize(), V = d.clone().cross(U)
    const P = (k, i, j) => A.clone().addScaledVector(d, k).addScaledVector(U, i * s / 2).addScaledVector(V, j * s / 2).toArray()
    for (const i of [-1, 1]) for (const j of [-1, 1]) this.beam(P(0, i, j), P(L, i, j), t, col)
    const n = Math.max(1, Math.round(L / step))
    for (let k = 0; k < n; k++) { const a0 = L * k / n, a1 = L * (k + 1) / n, f = k % 2 ? 1 : -1
      this.beam(P(a0, f, 1), P(a1, -f, 1), t * .6, col); this.beam(P(a0, f, -1), P(a1, -f, -1), t * .6, col)
      this.beam(P(a0, 1, f), P(a1, 1, -f), t * .6, col); this.beam(P(a0, -1, f), P(a1, -1, -f), t * .6, col) }
  }
  build(C) {
    const g = new THREE.Group()
    const mat = C.mat(`
      attribute vec4 aC; attribute float aE; varying vec3 vC; varying vec3 vP;
      void main(){
        mat3 m=mat3(instanceMatrix); vec4 w=instanceMatrix*vec4(position,1.); vP=w.xyz;
        vec3 n=normalize(m*(normal/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]))));
        float sn=smoothstep(.55,.85,n.y)*aC.w;
        vec3 alb=mix(aC.rgb,vec3(.62,.68,.82),sn*.9);
        vec3 v=normalize(cameraPosition-w.xyz);
        float rim=pow(1.-abs(dot(n,v)),3.);
        vC=alb*cityLight(w.xyz,n)*(1.+rim*.8);
        vC+=aC.rgb*aE*(aE>9.?1.:cityOn(w.z,h12(floor(w.xz*.2))));
        gl_Position=projectionMatrix*viewMatrix*w; }`,
      `varying vec3 vC; varying vec3 vP; void main(){ gl_FragColor=vec4(haze(vC,vP),1.); }`)
    const one = (base, k, zMin) => { const n = k.e.length; if (!n) return; const geo = base.clone(), im = new THREE.InstancedMesh(geo, mat, 1); im.count = n; im.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(k.m), 16)
      geo.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(k.c), 4)); geo.setAttribute('aE', new THREE.InstancedBufferAttribute(new Float32Array(k.e), 1)); im.frustumCulled = false; im.userData.zMin = zMin; g.add(im) }
    const mk = (geo, k) => { const b = CHUNKS.map(() => ({ m: [], c: [], e: [], z: 1e9 })); for (let i = 0; i < k.e.length; i++) { const z = k.m[i * 16 + 14], q = b[chunkOf(z)]; for (let j = 0; j < 16; j++) q.m.push(k.m[i * 16 + j]); q.c.push(k.c[i * 4], k.c[i * 4 + 1], k.c[i * 4 + 2], k.c[i * 4 + 3]); q.e.push(k.e[i]); const ext = Math.abs(k.m[i * 16 + 2]) + Math.abs(k.m[i * 16 + 6]) + Math.abs(k.m[i * 16 + 10]); q.z = Math.min(q.z, z - ext / 2) } b.forEach(q => one(geo, q, q.z)) }
    mk(new THREE.BoxGeometry(1, 1, 1), this.b); if (this.c.e.length) mk(new THREE.CylinderGeometry(.5, .5, 1, 9), this.c)
    this.count = this.b.e.length + this.c.e.length
    return g
  }
}
