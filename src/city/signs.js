// Secondary signage: ONE canvas atlas, ONE instanced box mesh; LED tickers; every marquee / fairy bulb in one Points.
import * as THREE from 'three'
import { makeRng, LIN, blocked, ADD, chunkOf } from './common.js'
import { FONT, FONTL, SHOPS } from './shops.js'

const RED = '#ff2a2a', LAV = '#cdb8f2', CY = '#35c8ff', UL = '#2b2bff', VI = '#7a3cff', CR = '#f3e6d6', WARM = '#ffd9a0', YE = '#ffd21f', CO = '#d9793f'
// [text, bg, ink, glowEdge, style] style: neon | box | tube(double outline)
const VERT = [
  ['本日主演', '#120208', RED, RED, 'neon'], ['毛茸茸外套專賣', CR, '#20111c', CR, 'box'], ['今晚不打烊', RED, '#fff4e4', RED, 'box'], ['聖誕特映', '#07051c', LAV, VI, 'neon'],
  ['メリークリスマス', '#030818', CY, CY, 'neon'], ['免費看雪', '#0b2cff', '#ffffff', UL, 'box'], ['全館滿座', '#1b0406', YE, CO, 'neon'], ['醃蘿蔔', YE, '#7a1408', YE, 'box'],
  ['貓貓毛帽', '#cdb8f2', '#25104a', LAV, 'box'], ['上映中', '#fff7ea', RED, CR, 'box'], ['WEI YU', '#0a0316', '#ff5a5a', RED, 'neonL'], ['24H 營業', '#04160f', '#9dffe0', '#35ffc0', 'neon'],
  ['WEI YU', '#fff3e0', '#141018', WARM, 'boxL'], ['NOW SHOWING', '#070420', WARM, CO, 'neonL'],
]
const HORZ = [
  ['NOW SHOWING', '#12030a', WARM, RED, 'neonL'], ['MERRY CHRISTMAS', '#050318', '#ffffff', CY, 'neonL'], ['WEI YU', RED, '#fff4e4', RED, 'boxL'], ['SOLD OUT', '#1a0206', RED, RED, 'neonL'],
  ['ADMIT ONE', CR, '#1d0f1e', WARM, 'boxL'], ['メリークリスマス', '#0a0322', LAV, VI, 'neon'], ['今晚不打烊', '#090316', YE, CO, 'neon'], ['主演 WEI YU', '#fff7ea', RED, CR, 'box'],
  ...SHOPS.map((s, i) => [s.name, i % 2 ? '#0c0714' : ['#f3e6d6', '#3a0a10', '#2a1002', '#0b1c30', '#041a18', '#f3e6d6'][i % 6], i % 2 ? s.col : (i === 0 ? '#2a1420' : s.col), s.glow, i % 2 ? 'neon' : 'box']),
]
const ICON = ['cat', 'arrow', 'star', 'radish', 'cup', 'snow', 'ticket', 'mei']

function atlas() {
  const S = 2048, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), uv = { v: [], h: [], i: [] }
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S)
  const cell = (x, y, w, h, [text, bg, ink, edge, style], vert) => {
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y)
    const neon = style.startsWith('neon'), L = style.endsWith('L')
    const G = g.createLinearGradient(0, 0, vert ? w : 0, vert ? 0 : h); G.addColorStop(0, bg); G.addColorStop(1, bg); g.fillStyle = G; g.fillRect(0, 0, w, h)
    if (!neon) { const q = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * .6); q.addColorStop(0, 'rgba(255,255,255,.22)'); q.addColorStop(1, 'rgba(0,0,0,.34)'); g.fillStyle = q; g.fillRect(0, 0, w, h) }
    const ch = [...text].filter(s => vert ? s !== ' ' : 1), pad = Math.min(w, h) * .13
    // tube frame
    g.lineJoin = 'round'; g.strokeStyle = neon ? edge : ink; g.lineWidth = neon ? 5 : 4; if (neon) { g.shadowColor = edge; g.shadowBlur = 16 } g.beginPath(); g.roundRect(9, 9, w - 18, h - 18, neon ? 16 : 5); g.stroke(); if (neon) g.stroke()
    g.textAlign = 'center'; g.textBaseline = 'middle'
    const draw = (s, px, X, Y) => { g.font = `${px}px ${L ? FONTL : FONT}`
      if (!neon) { g.shadowBlur = 0; g.fillStyle = ink; g.fillText(s, X, Y); return }
      g.shadowColor = edge; g.shadowBlur = px * .32; g.fillStyle = edge; g.globalAlpha = .55; g.fillText(s, X, Y); g.globalAlpha = 1
      g.shadowBlur = px * .16; g.shadowColor = ink; g.strokeStyle = ink; g.lineWidth = Math.max(3, px * .055); g.fillStyle = ink; g.fillText(s, X, Y); g.shadowBlur = 0; g.fillText(s, X, Y)
      g.shadowBlur = 0; g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = Math.max(1, px * .012); g.strokeText(s, X, Y) }
    if (vert) { let step = (h - pad * 2) / ch.length, px = Math.min(w * .74, step * .93); step = Math.min(step, px * 1.22); const y0 = h / 2 - step * (ch.length - 1) / 2
      ch.forEach((s, i) => { if (s === 'ー') { g.save(); g.translate(w / 2, y0 + i * step); g.rotate(Math.PI / 2); draw(s, px, 0, 0); g.restore() } else draw(s, px, w / 2, y0 + i * step + px * .03) }) }
    else { let px = h * .62; g.font = `${px}px ${L ? FONTL : FONT}`; const m = g.measureText(text).width; if (m > w - pad * 2.4) px *= (w - pad * 2.4) / m; draw(text, px, w / 2, h / 2 + px * .04) }
    g.restore()
  }
  VERT.forEach((d, i) => { const w = 146, h = 860, x = i * 146; cell(x, 0, w, h, d, true); uv.v.push([(x + 1) / S, 1 / S, (x + w - 1) / S, (h - 1) / S, d]) })
  HORZ.forEach((d, i) => { const w = 680, h = 150, x = (i % 3) * 682, y = 868 + (i / 3 | 0) * 152; cell(x, y, w, h, d, false); uv.h.push([(x + 1) / S, (y + 1) / S, (x + w - 1) / S, (y + h - 1) / S, d]) })
  ICON.forEach((n, i) => { const w = 252, x = i * 255, y = 1790; g.save(); g.translate(x + w / 2, y + w / 2); const col = [LAV, YE, WARM, YE, CO, CY, CR, RED][i], P = f => { g.beginPath(); f(); for (const [lw, a, st, b] of [[13, .5, col, 24], [7, 1, col, 9], [2.5, .9, '#fff', 0]]) { g.shadowColor = col; g.shadowBlur = b; g.globalAlpha = a; g.strokeStyle = st; g.lineWidth = lw; g.stroke() } g.globalAlpha = 1 }
    g.beginPath(); g.rect(-w / 2, -w / 2, w, w); g.clip(); g.lineCap = g.lineJoin = 'round'; g.fillStyle = '#05030f'; g.fillRect(-w / 2, -w / 2, w, w)
    P(() => g.arc(0, 0, 108, 0, 6.3))
    if (n === 'cat') P(() => { g.moveTo(-58, 20); g.lineTo(-62, -58); g.lineTo(-26, -30); g.quadraticCurveTo(0, -36, 26, -30); g.lineTo(62, -58); g.lineTo(58, 20); g.quadraticCurveTo(50, 62, 0, 62); g.quadraticCurveTo(-50, 62, -58, 20); g.moveTo(-26, 2); g.lineTo(-26, 12); g.moveTo(26, 2); g.lineTo(26, 12); g.moveTo(-14, 30); g.quadraticCurveTo(-7, 40, 0, 30); g.quadraticCurveTo(7, 40, 14, 30) })
    if (n === 'arrow') P(() => { g.moveTo(-60, -20); g.lineTo(8, -20); g.lineTo(8, -56); g.lineTo(70, 0); g.lineTo(8, 56); g.lineTo(8, 20); g.lineTo(-60, 20); g.closePath() })
    if (n === 'star') P(() => { for (let k = 0; k <= 10; k++) { const a = k * .6283 - 1.5708, q = k % 2 ? 32 : 78; g[k ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q) } })
    if (n === 'radish') { P(() => { g.arc(0, 8, 56, 0, 6.3); g.moveTo(40, 8); g.arc(0, 8, 40, 0, 6.3) }); P(() => { for (let k = 0; k < 9; k++) { const a = k * .7; g.moveTo(Math.cos(a) * 12, 8 + Math.sin(a) * 12); g.lineTo(Math.cos(a) * 28, 8 + Math.sin(a) * 28) } }) }
    if (n === 'cup') P(() => { g.moveTo(-46, -14); g.lineTo(-36, 56); g.lineTo(30, 56); g.lineTo(40, -14); g.closePath(); g.moveTo(41, 0); g.quadraticCurveTo(76, 6, 34, 34); for (const x of [-22, 0, 22]) { g.moveTo(x, -30); g.quadraticCurveTo(x + 14, -46, x, -62) } })
    if (n === 'snow') P(() => { for (let k = 0; k < 6; k++) { const a = k * 1.0472, X = Math.cos(a), Y = Math.sin(a); g.moveTo(0, 0); g.lineTo(X * 80, Y * 80); for (const s of [-1, 1]) { g.moveTo(X * 48, Y * 48); g.lineTo(X * 48 + Math.cos(a + s * .8) * 26, Y * 48 + Math.sin(a + s * .8) * 26) } } })
    if (n === 'ticket') P(() => { g.moveTo(-70, -36); g.lineTo(70, -36); g.lineTo(70, -12); g.arc(70, 0, 12, -1.57, 1.57, true); g.lineTo(70, 36); g.lineTo(-70, 36); g.lineTo(-70, 12); g.arc(-70, 0, 12, 1.57, -1.57, true); g.closePath(); g.moveTo(30, -30); g.lineTo(30, 30) })
    if (n === 'mei') { g.font = `130px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = RED; g.shadowBlur = 26; g.fillStyle = RED; g.fillText('映', 0, 6); g.shadowBlur = 0; g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 2.5; g.strokeText('映', 0, 6) }
    g.restore(); uv.i.push([(x + 2) / S, (y + 2) / S, (x + w - 2) / S, (y + w - 2) / S, ['', '', '', col]]) })
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; return { t, uv }
}

/** every small bulb in the city. mode 0 marquee chase · 1 act-1 fairy string · 2 aviation beacon · 3 gate · 4 festoon/ferris wheel (pos = hub, extra = radius, angle) */
export class Bulbs {
  constructor() { this.p = []; this.a = []; this.c = [] }
  add(x, y, z, size, col, mode, seq, seed, e = 0) { this.p.push(x, y, z); this.a.push(mode, seq, seed, size); this.c.push(...(typeof col === 'string' ? (this['_' + col] ||= LIN(col)) : col), e) }
  line(p, q, step, size, col, mode, seq0, seed) { const L = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), n = Math.max(1, Math.round(L / step)); for (let i = 0; i < n; i++) { const k = i / n; this.add(p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k, size, col, mode, seq0 + i, seed) } return seq0 + n }
  /** rectangle outline in plane spanned by axis a (world, unit) and Y */
  rect(cx, cy, cz, a, w, h, step, size, col, mode, seed) { const P = (i, j) => [cx + a[0] * w / 2 * i, cy + h / 2 * j, cz + a[2] * w / 2 * i]; let s = 0; s = this.line(P(-1, -1), P(1, -1), step, size, col, mode, s, seed); s = this.line(P(1, -1), P(1, 1), step, size, col, mode, s, seed); s = this.line(P(1, 1), P(-1, 1), step, size, col, mode, s, seed); this.line(P(-1, 1), P(-1, -1), step, size, col, mode, s, seed) }
  build(C) {
    const mat = C.mat(`attribute vec4 aA,aC; varying vec3 vC;
      void main(){ vec3 p=position; float mode=aA.x, I, h=h11(aA.y*1.37+aA.z*91.);
        if(mode>3.5){ float a=aA.y+uTime*.045; p.xy+=aC.w*vec2(cos(a),sin(a)); }
        vec4 mv=modelViewMatrix*vec4(p,1.); float dist=max(.1,-mv.z); vec3 c=aC.rgb;
        if(mode<.5){ float s=fract(aA.y/4.-uTime*1.35+aA.z); I=cityOn(p.z,aA.z)*(.42+1.9*pow(1.-s,2.5)); }
        else if(mode<1.5){ /* one string per second, four segments = the four notes of the ostinato */
          float st=aA.z, seg=floor(aA.y*4.), n=st+(seg<.5?0.:(seg<1.5?.3333:(seg<2.5?.5:.6667))); float on=step(n,uT)*step(uT,72.+fract(aA.y*7.)*.4)+step(76.05,uT);
          I=on*(.55+2.6*exp(-max(0.,uT-n)*2.6)*step(uT,20.)+.25*sin(uTime*1.7+h*40.)*(.4)+ (uT>8.?.25*uBeat+.35:0.)); }
        else if(mode<2.5) I=pow(max(0.,sin(uTime*1.9+aA.z*6.28)),6.)*1.3*(uT<8.?.45:1.);
        else if(mode<3.5){ float s=fract(aA.y/6.-uTime*1.1); I=uGate*(.35+2.1*pow(1.-s,2.)+uBeat*.5); }
        else { float w=fract(aA.y*.9549-beatPhase()+aC.w*.02); I=cityOn(p.z,.3)*(.5+1.5*pow(w,3.)); c=mix(c,treeCol(p.z+aC.w*4.+uTime*6.),.75); }
        float raw=aA.w*uPx/dist, px=clamp(raw,1.7,70.);
        vC=(I>.002&&dist<900.)?c*I*2.6*min(1.,raw*raw/(px*px))*exp(-dist*.0030)*(1.-smoothstep(34.,70.,raw)*.85):vec3(0.);
        gl_PointSize=I>.002?px:0.; gl_Position=I>.002?projectionMatrix*mv:vec4(2.,2.,2.,1.); }`,
      `varying vec3 vC; void main(){ float d=length(gl_PointCoord*2.-1.); if(d>1.) discard; gl_FragColor=vec4(vC*(smoothstep(.46,.20,d)+sq(1.-d)*.32)+vec3(dot(vC,vec3(.33)))*smoothstep(.28,.05,d)*.7,1.); }`, {}, ADD), G = new THREE.Group(), TC = [-62, -150, -245, -1e9], b = TC.map(() => ({ p: [], a: [], c: [], z: 1e9 })); this.count = this.p.length / 3
    for (let i = 0; i < this.count; i++) { const q = b[chunkOf(this.p[i * 3 + 2], TC)]; for (let j = 0; j < 3; j++) q.p.push(this.p[i * 3 + j]); for (let j = 0; j < 4; j++) { q.a.push(this.a[i * 4 + j]); q.c.push(this.c[i * 4 + j]) } q.z = Math.min(q.z, this.p[i * 3 + 2]) }
    for (const q of b) { if (!q.p.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q.p, 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(q.a, 4)); g.setAttribute('aC', new THREE.Float32BufferAttribute(q.c, 4)); const m = new THREE.Points(g, mat); m.frustumCulled = false; m.userData.zMin = q.z; G.add(m) } return G
  }
}

export function buildSigns(C, blds, kit, bulbs, tier) {
  const R = makeRng(555), r = (a, b) => a + (b - a) * R(), A = atlas(), o = new THREE.Object3D(), M = [], UV = [], ED = [], ST = [], T = [], TU = [], TI = []
  /** sign box: centre, size, yaw, uv rect, seed, mode (0 steady 1 beat 2 shine 3 buzz), gain */
  const sign = (x, y, z, w, h, d, ry, u, mode = 0, gain = 1) => {
    o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.set(w, h, d); o.updateMatrix(); M.push(...o.matrix.elements); UV.push(u[0], u[1], u[2], u[3]); ED.push(...LIN(u[4][3])); ST.push(R(), mode, gain)
    const s = Math.sign(x) || 1; if (z > -252) C.glow(s, z, Math.min(38, y), Math.max(w, h) * .62 + 2.4, LIN(u[4][3]), .62)
  }
  const ticker = (side, f, z0, z1, y, h, row) => { // LED strip on the canopy lip
    const x = side * f, w = z1 - z0, b = T.length / 3, zz = side > 0 ? [z0, z1] : [z1, z0]; for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { T.push(x, y + h * j, zz[i]); TU.push(i * w / h, j, row, (z0 + z1) / 2) } TI.push(b, b + 1, b + 2, b, b + 2, b + 3); C.glow(side, (z0 + z1) / 2, y, w * .5, [1, .35, .12], .22, 2.5)
  }
  let vi = 0, hi = 0, ii = 0
  blds.forEach((b, n) => {
    if (b.ring) { // plaza blocks: crown sign + a couple of facade boxes
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, front = b.front === '+z', s = b.front === '+x' ? 1 : -1, xf = s > 0 ? b.x1 : b.x0, w = 9.5 + (n % 3) * 1.6
      const put = (u, y, sw, sh, off, mode) => front ? sign(cx + off, y, b.z1 + .7, sw, sh, .5, 0, u, mode) : sign(xf + s * .7, y, cz + off, sw, sh, .5, s * Math.PI / 2, u, mode)
      put(A.uv.h[[1, 2, 0, 5, 7, 4, 6, 3][hi++ % 8]], b.hb - 2.4, w, w * .22, 0, n % 3 ? 2 : 1); put(A.uv.v[(vi += 3) % 14], b.hb * .5 + 1, 1.75, 10.3, (n % 2 ? 1 : -1) * 6.6, 0); put(A.uv.h[8 + n % 8], 4.6 + .9, 7, 1.5, 0, 0)
      return
    }
    const { side, f, z0, z1, w, cz, h, hb } = b, face = side > 0 ? -Math.PI / 2 : Math.PI / 2, ok = (y, z, x, q) => !blocked(side * x, y, z, q)
    // fascia over the shop
    if (ok(5.1, cz, f - .4, 0)) sign(side * (f - .36), 5.02, cz, Math.min(w - 1, 6.2), Math.min(w - 1, 6.2) * .2, .3, face, A.uv.h[8 + b.shop], 0, 1.05)
    if (n % 2 === 0) { let a = z1 - .3; while (a > z0 + 1 && blocked(side * (f - 1.12), 4.5, a, -.2)) a -= .5; let e = a; while (e > z0 + .3 && !blocked(side * (f - 1.12), 4.5, e, -.2)) e -= .5; if (a - e > 4) ticker(side, f - 1.12, Math.max(e, z0 + .3), a, 4.24, .52, n % 4) }
    // blade signs, projecting into the street
    for (const e of [0, 1, 2]) { const z = [z1 - .7, z0 + .9, cz][e]; let y = 6.6; if (e === 2 && w < 11) continue
      while (y < hb - 2) { const u = A.uv.v[(vi++ * 5) % 14], bw = r(1.15, 1.9), bh = Math.min(bw * 5.9, hb - y), x = f - .45 - bw / 2; if (bh < 4) break
        if (ok(y + bh * .2, z, x, .9) && ok(y + bh * .5, z, x, .9) && ok(y + bh * .85, z, x, .9)) { sign(side * x, y + bh / 2, z, bw, bh, .34, 0, u, R() < .2 ? 3 : R() < .3 ? 1 : 0, 1.05); for (const q of [.15, .85]) kit.beam([side * f, y + bh * q, z], [side * (x + bw / 2 - .05), y + bh * q, z], .09, '#4a4654'); if (R() < .35) for (const s of [-1, 1]) bulbs.rect(side * x, y + bh / 2, z + s * .2, [1, 0, 0], bw + .12, bh + .12, .34, .13, WARM, 0, R()); y += bh + r(.4, 1.1) }
        else y += 2.2 } }
    // icon roundels on arms
    for (const y of [6.2, 13, 18.5]) { const z = z1 - w * .33, x = f - 1.15; if (y < hb - 1 && R() < .6 && ok(y, z, x, .9)) sign(side * x, y, z, 1.5, 1.5, .2, 0, A.uv.i[ii++ % 8], ii % 3, 1.15) }
    // flush facade box
    if (w > 9.5 && ok(hb - 2.2, cz, f - .4, .5)) { const u = A.uv.h[(hi++ * 3) % 8], sw = Math.min(w - 2, 9.4); sign(side * (f - .42), hb - 1.9, cz, sw, sw * .22, .4, face, u, 2, 1.1); bulbs.rect(side * (f - .66), hb - 1.9, cz, [0, 0, 1], sw + .3, sw * .22 + .3, .4, .15, WARM, 0, R()) }
    // rooftop billboard on a scaffold, seen while flying down the avenue
    if (n % 3 === 1 || h < 19) { const u = A.uv.h[[1, 2, 5, 0, 7, 3][n % 6]], sw = 9.6, sh = 2.12, x = side * (f + (b.sb || 0) + 5.4), y = h + 3.1, z = z1 - 1.5; sign(x, y, z, sw, sh, .4, 0, u, 1, 1.25); bulbs.rect(x, y, z + .25, [1, 0, 0], sw + .5, sh + .5, .42, .19, n % 2 ? WARM : LAV, 0, R())
      for (const q of [-4, -1.3, 1.3, 4]) { kit.beam([x + q, h, z - .3], [x + q, y + 1.4, z - .3], .13, '#4a4654'); kit.beam([x + q, h, z - 2.4], [x + q, y + .8, z - .4], .1, '#4a4654') } kit.beam([x - 4.8, y - 1.4, z - .3], [x + 4.8, y - 1.4, z - .3], .13, '#4a4654') }
  })
  const g = new THREE.BoxGeometry(1, 1, 1), I = (a, s) => new THREE.InstancedBufferAttribute(new Float32Array(a), s)
  g.setAttribute('aU', I(UV, 4)); g.setAttribute('aD', I(ED, 3)); g.setAttribute('aS', I(ST, 3))
  const mesh = new THREE.InstancedMesh(g, C.mat(`attribute vec4 aU; attribute vec3 aD,aS; varying vec2 vT,vL; varying vec3 vP,vD,vI; varying float vF;
    void main(){ vec4 w=instanceMatrix*vec4(position,1.); vP=w.xyz; vL=uv; vT=vec2(mix(aU.x,aU.z,uv.x),mix(aU.w,aU.y,uv.y)); vF=abs(normal.z); vD=aD;
      vec3 b=instanceMatrix[3].xyz; float on=cityOn(b.z,aS.x), f=1.;
      if(aS.y>.5&&aS.y<1.5) f=.82+.45*uBeat; else if(aS.y>2.5) f=step(.16,h11(floor(uTime*17.)+floor(aS.x*500.)))*.45+.6;
      vI=vec3(on*f*aS.z,aS.y,on); vec3 n=normalize(mat3(instanceMatrix)*normal); vD=vF>.5?cityLight(w.xyz,n):aD; gl_Position=projectionMatrix*viewMatrix*w; }`, `
    varying vec2 vT,vL; varying vec3 vP,vD,vI; varying float vF; uniform sampler2D tA;
    void main(){ vec3 c; if(vF>.5){ vec3 t=texture2D(tA,vT).rgb; float sh=0.; if(vI.y>1.5&&vI.y<2.5){ float s=fract(beatPhase()+floor(uTime)*0.)*1.5-.25; sh=smoothstep(.16,0.,abs(vL.x-vL.y*.12-s)); }
        c=t*(1.45*vI.x)/(1.+.75*min(t.r,min(t.g,t.b))+.12*t.g)*(1.+sh*1.3)+t*vD*.09+vec3(.006,.006,.012)*vD; }
      else { float e=smoothstep(.5,.2,abs(vL.x-.5)); c=vD*(.10+.65*e)*vI.x+vec3(.002,.002,.005); }
      gl_FragColor=vec4(haze(c,vP),1.); }`, { tA: { value: A.t } }), M.length / 16)
  mesh.instanceMatrix = I(M, 16); mesh.frustumCulled = false
  // tickers
  const ROWS = 24, tc = document.createElement('canvas'); tc.width = 1024; tc.height = ROWS * 4; const tg = tc.getContext('2d'); tg.fillStyle = '#000'; tg.fillRect(0, 0, 1024, 96)
  const msg = ['本日主演 WEI YU ★ 全館滿座 ★ SOLD OUT ★ 今晚不打烊 ★ ', '免費看雪 ★ 24H 營業 ★ メリークリスマス ★ 上映中 ★ ', 'NOW SHOWING ◆ WEI YU ◆ 聖誕特映 ◆ ADMIT ONE ◆ ', '毛茸茸外套專賣 ◆ 貓貓毛帽 ◆ 醃蘿蔔 一片也賣 ◆ '], mc = ['#ff5a2a', '#58d0ff', '#ffb648', '#ff7ad8']
  msg.forEach((s, i) => { tg.save(); tg.beginPath(); tg.rect(0, i * ROWS, 1024, ROWS); tg.clip(); tg.font = `20px ${FONT}`; tg.textBaseline = 'middle'; tg.fillStyle = mc[i]; const w = tg.measureText(s).width, n = Math.max(1, Math.round(1024 / w)); tg.translate(0, i * ROWS + 12.5); tg.scale(1024 / (w * n), 1); for (let k = 0; k < n; k++) tg.fillText(s, k * w, 0); tg.restore() })
  const tt = new THREE.CanvasTexture(tc); tt.colorSpace = THREE.SRGBColorSpace; tt.flipY = false; tt.wrapS = THREE.RepeatWrapping; tt.generateMipmaps = false; tt.minFilter = THREE.LinearFilter
  const tgeo = new THREE.BufferGeometry(); tgeo.setAttribute('position', new THREE.Float32BufferAttribute(T, 3)); tgeo.setAttribute('aT', new THREE.Float32BufferAttribute(TU, 4)); tgeo.setIndex(TI)
  const tick = new THREE.Mesh(tgeo, C.mat(`attribute vec4 aT; varying vec4 vT; varying vec3 vP; void main(){ vT=aT; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    `varying vec4 vT; varying vec3 vP; uniform sampler2D tT; void main(){ vec2 g=vec2(vT.x,1.-vT.y)*${ROWS}.; g.x+=floor(uTime*13.+vT.w*3.); vec2 q=floor(g)+.5; float a=fwidth(vT.x)*${ROWS}.; float d=length(fract(g)-.5); float dot_=mix(smoothstep(.46,.22,d)*1.9,.62,smoothstep(.25,.7,a));
      vec3 t=texture2D(tT,vec2(q.x/1024.,(floor(vT.z+.5)*${ROWS}.+q.y)/${ROWS * 4}.)).rgb; vec3 c=(t*2.3+vec3(.012,.004,.004))*dot_*cityOn(vT.w,.35); gl_FragColor=vec4(haze(c+vec3(.0015),vP),1.); }`, { tT: { value: tt } }, { side: THREE.DoubleSide }))
  tick.frustumCulled = false
  return { mesh, tick, count: M.length / 16 }
}
