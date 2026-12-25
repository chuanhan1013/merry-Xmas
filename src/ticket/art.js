// The printed design. 1000 units = length of the perforation. Two plates are drawn in register:
//  ink  : sRGB print (under foil it is the tint of the metal)
//  mask : R = foil, G = emboss height, B = spot varnish (additive, straight from the painter, no pixel read-back)
export const COPY = {
  name: ['WEI', 'YU'], admit: 'ADMIT ONE', show: '聖誕特映', seal: '全城聯映', line: '今晚,整座城市的看板都是你',
  fields: [['日期', '12.25'], ['開演', '天黑以後'], ['座位', '正中央'], ['片長', '128 秒'], ['票價', '微笑一次']],
  serial: '№ 1225-0001', stub: '副券', valid: '撕下才有效', hint: '沿虛線撕開', sound: '請開聲音', dim: '場燈暗下中',
  small: '本場限定一位,就是你', micro: 'WEI YU · ADMIT ONE · 12.25 · 整座城市的看板都是你 · ',
}
const C = { night: '#0a0626', violet: '#120b3a', deep: '#1a1056', blue: '#2b2bff', vio: '#7a3cff', cyan: '#35c8ff', lav: '#cdb8f2', cream: '#f6ebdd', stock: '#efe4f3', warm: '#ffd9a0', red: '#ff2a2a', ink: '#150c48' }
const TAU = Math.PI * 2
const F = { b: s => `${s}px Bungee, Impact, sans-serif`, d: s => `${s}px Dela, "Noto Sans TC", "PingFang TC", sans-serif`, r: (s, w = 800) => `${w} ${s}px Round, "PingFang TC", "Noto Sans TC", sans-serif` }
export const loadFonts = () => { const t = JSON.stringify(COPY); return Promise.all([document.fonts.load('40px Bungee', 'WEI YU ADMIT ONE 0123456789'), document.fonts.load('40px Dela', t), document.fonts.load('800 40px Round', t)]).then(a => a.every(x => x.length)) }
const mulberry = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }

export function drawArt(landscape, k) {
  const W = landscape ? 2150 : 1000, H = landscape ? 1000 : 2150
  const mk = () => { const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k); const x = c.getContext('2d', { alpha: false }); x.scale(c.width / W, c.height / H); x.lineJoin = 'round'; x.lineCap = 'round'; return x }
  const g = mk(), m = mk(), R = mulberry(25)
  m.fillStyle = '#000'; m.fillRect(0, 0, W, H); m.globalCompositeOperation = 'lighter'
  const plate = { foil: '#f00', up: '#0f0', uv: '#00f', fu: '#ff0', all: '#fff', uu: '#0ff', us: '#02f' }
  /** run a drawing on the ink plate in colour c and on the mask plate in plate p; knock = wipe the mask first */
  const both = (fn, c, p, knock) => {
    if (c) { g.fillStyle = g.strokeStyle = c; fn(g) }
    if (knock) { m.globalCompositeOperation = 'source-over'; m.fillStyle = m.strokeStyle = '#000'; fn(m); m.globalCompositeOperation = 'lighter' }
    if (p) { m.fillStyle = m.strokeStyle = plate[p]; fn(m) }
  }
  const text = (s, x, y, font, c, p, o = {}) => { for (const q of [g, m]) { q.font = font; q.textAlign = o.align || 'left'; q.textBaseline = 'alphabetic'; try { q.letterSpacing = (o.ls || 0) + 'px' } catch {} } both(q => q.fillText(s, x, y, o.max), c, p, o.knock); for (const q of [g, m]) try { q.letterSpacing = '0px' } catch {} }
  const width = (s, font) => { g.font = font; return g.measureText(s).width }
  const fit = (s, f, w, cap = 999) => Math.min(cap, 100 * w / width(s, f(100)))
  const line = (x0, y0, x1, y1, w, c, p) => both(q => { q.lineWidth = w; q.beginPath(); q.moveTo(x0, y0); q.lineTo(x1, y1); q.stroke() }, c, p)
  const rect = (x, y, w, h, lw, c, p) => both(q => { q.lineWidth = lw; q.strokeRect(x, y, w, h) }, c, p)
  /** plaque with bitten corners */
  const plaque = (q, x, y, w, h, r) => { q.beginPath(); q.arc(x, y, r, Math.PI / 2, 0, true); q.arc(x + w, y, r, Math.PI, Math.PI / 2, true); q.arc(x + w, y + h, r, -Math.PI / 2, Math.PI, true); q.arc(x, y + h, r, 0, -Math.PI / 2, true); q.closePath() }

  // ---- stock -----------------------------------------------------------------
  { const gr = landscape ? g.createLinearGradient(0, 0, W, 0) : g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#e9dcfa'); gr.addColorStop(.35, '#fbf1e2'); gr.addColorStop(.7, '#fbeedd'); gr.addColorStop(.8, '#dccbf6'); gr.addColorStop(1, '#e6d9f8'); g.fillStyle = gr; g.fillRect(0, 0, W, H) }

  // ---- security printing -------------------------------------------------------
  function rosette(cx, cy, r, n, a, b, col, lw = .9, p) {
    both(q => { q.lineWidth = lw; for (let j = 0; j < n; j++) { q.beginPath(); for (let i = 0; i <= 360; i++) { const t = i / 360 * TAU, f = j / n * TAU, rr = r * (.66 + .2 * Math.sin(a * t + f) + .14 * Math.cos(b * t - f)); q.lineTo(cx + Math.cos(t) * rr, cy + Math.sin(t) * rr) } q.stroke() } }, col, p)
  }
  function braid(x0, y0, x1, y1, amp, n, freq, col, lw = .9, p) { // guilloche band between two points
    const L = Math.hypot(x1 - x0, y1 - y0), dx = (x1 - x0) / L, dy = (y1 - y0) / L, st = Math.ceil(L / 3)
    both(q => { q.lineWidth = lw; for (let j = 0; j < n; j++) { q.beginPath(); for (let i = 0; i <= st; i++) { const s = i / st * L, f = j / n * Math.PI, o = amp * Math.sin(s * freq + f * 2) * (.55 + .45 * Math.cos(s * freq * .5 + f)); q.lineTo(x0 + dx * s - dy * o, y0 + dy * s + dx * o) } q.stroke() } }, col, p)
  }
  /** line-screen whose wave is displaced by a hidden picture: the "relief" print of banknotes */
  function relief(x, y, w, h, gap, col, paint, lw = 1.1) {
    const c = document.createElement('canvas'), sw = c.width = Math.ceil(w / 4), sh = c.height = Math.ceil(h / 4), q = c.getContext('2d', { willReadFrequently: true })
    q.fillStyle = '#000'; q.fillRect(0, 0, sw, sh); q.fillStyle = '#fff'; q.strokeStyle = '#fff'; q.scale(.25, .25); paint(q, w, h)
    const s = document.createElement('canvas'); s.width = sw; s.height = sh; const z = s.getContext('2d', { willReadFrequently: true }); z.globalAlpha = .12; for (let i = 0; i < 9; i++) z.drawImage(c, (i % 3 - 1) * 2, ((i / 3 | 0) - 1) * 2)
    const d = z.getImageData(0, 0, sw, sh).data
    g.strokeStyle = col; g.lineWidth = lw
    for (let yy = y + gap; yy < y + h; yy += gap) { g.beginPath(); for (let xx = 0; xx <= w; xx += 4) { const i = (Math.min(sh - 1, (yy - y) / 4 | 0) * sw + Math.min(sw - 1, xx / 4 | 0)) * 4; g.lineTo(x + xx, yy + 2.2 * Math.sin(xx * .021 + yy * .013) - d[i] / 255 * gap * 1.15) } g.stroke() }
  }
  const catHead = (q, x, y, r) => { q.beginPath(); q.moveTo(x - r * .95, y - r * 1.25); q.quadraticCurveTo(x - r * .5, y - r * 1.1, x - r * .32, y - r * .78); q.quadraticCurveTo(x, y - r * .88, x + r * .32, y - r * .78); q.quadraticCurveTo(x + r * .5, y - r * 1.1, x + r * .95, y - r * 1.25); q.bezierCurveTo(x + r * 1.35, y - r * .2, x + r * 1.1, y + r * .85, x, y + r * .85); q.bezierCurveTo(x - r * 1.1, y + r * .85, x - r * 1.35, y - r * .2, x - r * .95, y - r * 1.25); q.closePath() }
  const flake = (q, x, y, r, lw) => { q.lineWidth = lw; q.beginPath(); for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + .52, c = Math.cos(a), s = Math.sin(a), L = (u, v) => [x + (c * u - s * v) * r, y + (s * u + c * v) * r]; q.moveTo(x, y); q.lineTo(...L(1, 0)); for (const u of [.42, .68]) { const e = .3 * (1.2 - u); q.moveTo(...L(u + e, e)); q.lineTo(...L(u, 0)); q.lineTo(...L(u + e, -e)) } } q.stroke() }
  const star = (q, x, y, r, n = 5, inn = .45, rot = -Math.PI / 2) => { q.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + i * Math.PI / n, d = i % 2 ? r * inn : r; q.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d) } q.closePath() }
  function micro(x0, y0, x1, y1, s, col) { // microprinted rule
    const L = Math.hypot(x1 - x0, y1 - y0); g.save(); g.translate(x0, y0); g.rotate(Math.atan2(y1 - y0, x1 - x0)); g.font = F.r(s, 800); g.fillStyle = col; g.textAlign = 'left'; g.textBaseline = 'middle'
    const w = g.measureText(COPY.micro).width, n = Math.max(1, Math.round(L / w)); g.scale(L / (n * w), 1); for (let i = 0; i < n; i++) g.fillText(COPY.micro, i * w, 0); g.restore()
  }

  // ---- hero: a line-engraved Midosuji under the biggest name in town ------------------
  function hero(x, y, w, h) {
    const cx = x + w * .5, hy = y + h * (landscape ? .79 : .755), foc = w * .8, eye = 1.6
    const P = (X, Y, Z) => [cx + X / Z * foc, hy - (Y - eye) / Z * foc]
    for (const q of [g, m]) { q.save(); plaque(q, x, y, w, h, 30); q.clip() }
    const sky = g.createRadialGradient(cx, hy, 10, cx, hy, h * .85); sky.addColorStop(0, '#6a39ff'); sky.addColorStop(.16, '#3a22cf'); sky.addColorStop(.42, '#1d1270'); sky.addColorStop(1, '#0b0630'); g.fillStyle = sky; g.fillRect(x, y, w, h)
    // rays
    for (let i = 0; i < 44; i++) { const a = Math.PI + i / 44 * Math.PI, b = a + Math.PI / 88; g.fillStyle = i % 2 ? 'rgba(122,60,255,.16)' : 'rgba(53,200,255,.07)'; g.beginPath(); g.moveTo(cx, hy); g.lineTo(cx + Math.cos(a) * 1600, hy + Math.sin(a) * 1600); g.lineTo(cx + Math.cos(b) * 1600, hy + Math.sin(b) * 1600); g.fill() }
    both(q => { q.lineWidth = .9; q.beginPath(); for (let i = 1; i < 88; i++) { const a = Math.PI + i / 88 * Math.PI, r0 = 60 + (i % 4) * 26; q.moveTo(cx + Math.cos(a) * r0, hy + Math.sin(a) * r0); q.lineTo(cx + Math.cos(a) * 1500, hy + Math.sin(a) * 1500) } q.stroke() }, 'rgba(205,184,242,.32)', null)
    // buildings with billboards, far to near
    const poly = (q, p) => { q.beginPath(); p.forEach(a => q.lineTo(...a)); q.closePath() }
    const signs = [C.blue, C.vio, C.cyan, C.cream, C.red, C.lav, C.warm]
    for (let i = 11; i >= 0; i--) for (const s of [-1, 1]) {
      const z0 = 9.5 + i * 7, z1 = z0 + 6.4, X = s * 12.5, top = 13 + R() * 26 + i * .9
      const wall = [P(X, 0, z0), P(X, top, z0), P(X, top, z1), P(X, 0, z1)]
      g.fillStyle = `rgba(${16 + i * 5},${9 + i * 3},${62 + i * 13},1)`; poly(g, wall); g.fill(); both(q => { q.fill() }, null); m.globalCompositeOperation = 'source-over'; m.fillStyle = '#000'; poly(m, wall); m.fill(); m.globalCompositeOperation = 'lighter'
      g.strokeStyle = C.lav; g.lineWidth = Math.max(.8, 2.2 - i * .15); poly(g, wall); g.stroke()
      g.lineWidth = .8; g.globalAlpha = .55; g.beginPath(); for (let f = 3; f < top; f += 2.1) { g.moveTo(...P(X, f, z0)); g.lineTo(...P(X, f, z1)) } g.stroke(); g.globalAlpha = 1
      if (i < 9) for (let b = 0, by = 4 + R() * 2; b < 3 && by < top - 5; b++) { const bh = 4 + R() * 5, za = z0 + .5 + R(), zb = z1 - .4 - R(), c = signs[(R() * 7) | 0], q4 = [P(X, by, za), P(X, by + bh, za), P(X, by + bh, zb), P(X, by, zb)]
        both(q => { poly(q, q4); q.fill() }, c, R() < .6 ? 'fu' : 'uv')
        g.strokeStyle = C.night; g.lineWidth = Math.max(.7, 2.4 - i * .2); poly(g, q4.map(([a, bb]) => [a * .93 + (q4[0][0] + q4[2][0]) * .035, bb * .93 + (q4[0][1] + q4[2][1]) * .035])); g.stroke(); by += bh + 1.6 }
    }
    // wet road
    { const gr = g.createLinearGradient(0, hy, 0, y + h); gr.addColorStop(0, '#5a36ff'); gr.addColorStop(.25, '#1c1170'); gr.addColorStop(1, '#0a0530'); const rd = [P(-10.5, 0, 200), P(10.5, 0, 200), P(10.5, 0, 4), P(-10.5, 0, 4)]; g.fillStyle = gr; poly(g, rd); g.fill(); m.globalCompositeOperation = 'source-over'; m.fillStyle = '#000'; poly(m, rd); m.fill(); m.globalCompositeOperation = 'lighter' }
    for (let i = 0; i < 150; i++) { const z = 5 + Math.pow(R(), 1.6) * 40, [a, b] = P((R() - .5) * 18, 0, z), l = 60 / z * (1 + R() * 3); both(q => { q.lineWidth = 14 / z + .5; q.beginPath(); q.moveTo(a, b); q.lineTo(a, b + l * 2.4); q.stroke() }, [C.blue, C.vio, C.cyan, C.lav, C.warm][(R() * 5) | 0], R() < .5 ? 'foil' : null) }
    for (let z = 60; z > 11; z -= 3.4) for (const X of [-3, 3]) { const p = [P(X - .12, 0, z), P(X + .12, 0, z), P(X + .12, 0, z - 1.7), P(X - .12, 0, z - 1.7)]; g.fillStyle = C.cream; poly(g, p); g.fill() }
    for (let i = -8; i < 8; i++) { const p = [P(i * 1.25, 0, 9.4), P(i * 1.25 + .72, 0, 9.4), P(i * 1.25 + .72, 0, 6.6), P(i * 1.25, 0, 6.6)]; both(q => { poly(q, p); q.fill() }, C.cream, 'uu') }
    // LED trees
    const tree = (X, Z, H0, col) => {
      const s = foc / Z, base = P(X, 0, Z), lw = Math.max(.7, .1 * s), dots = []
      const seg = (px, py, a, len, d) => {
        const qx = px + Math.cos(a) * len, qy = py + Math.sin(a) * len
        g.strokeStyle = d > 4 ? '#b9a4ff' : col; g.lineWidth = Math.max(.6, lw * Math.pow(.62, 6 - d)); g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo((px + qx) / 2 + (R() - .5) * len * .2, (py + qy) / 2, qx, qy); g.stroke()
        const n = d > 5 ? 5 : 3; for (let i = 1; i <= n; i++) dots.push([px + (qx - px) * i / n + (R() - .5) * s * .12, py + (qy - py) * i / n + (R() - .5) * s * .12])
        if (d > (Z > 30 ? 3 : 1)) { const b = d === 6 ? 4 : 2; for (let i = 0; i < b; i++) seg(qx, qy, a + (b === 4 ? (i - 1.5) * .3 : (i ? 1 : -1) * (.2 + R() * .3)) + (R() - .5) * .1, len * (d === 6 ? .72 : .74 + R() * .12), d - 1) }
      }
      seg(base[0], base[1], -Math.PI / 2, H0 * s * .24, 6)
      const r = Math.max(.7, .055 * s)
      both(q => { q.beginPath(); for (const [a, b] of dots) { q.moveTo(a + r, b); q.arc(a, b, r, 0, TAU) } q.fill() }, '#d9f1ff', 'fu')
    }
    const tc = [C.blue, C.vio, C.cyan, '#5a5aff']; let n = 0
    for (let z = 74; z >= 13; z -= z > 30 ? 9 : 6.4) for (const s of [-1, 1]) tree(s * 7.4, z, 9.5, tc[n++ % 4])
    // someone crossing the street, seen from behind: cream coat, cat-ear beanie, one red bag
    { const [fx, fy] = P(.4, 0, 9.4), u = foc / 9.4 * 1.62
      g.fillStyle = C.ink; g.fillRect(fx - u * .1, fy - u * .26, u * .075, u * .26); g.fillRect(fx + u * .025, fy - u * .26, u * .075, u * .26)
      both(q => { q.beginPath(); q.moveTo(fx - u * .12, fy - u * .8); q.quadraticCurveTo(fx, fy - u * .87, fx + u * .12, fy - u * .8); q.quadraticCurveTo(fx + u * .21, fy - u * .5, fx + u * .19, fy - u * .24); q.quadraticCurveTo(fx, fy - u * .19, fx - u * .19, fy - u * .24); q.quadraticCurveTo(fx - u * .21, fy - u * .5, fx - u * .12, fy - u * .8); q.fill() }, C.cream, 'uu', 1)
      both(q => { q.beginPath(); q.ellipse(fx, fy - u * .9, u * .098, u * .11, 0, 0, TAU); q.moveTo(fx - u * .1, fy - u * .93); q.lineTo(fx - u * .09, fy - u * 1.07); q.lineTo(fx - u * .01, fy - u); q.moveTo(fx + u * .1, fy - u * .93); q.lineTo(fx + u * .09, fy - u * 1.07); q.lineTo(fx + u * .01, fy - u); q.fill() }, C.lav, 'uu', 1)
      both(q => { q.beginPath(); q.rect(fx + u * .2, fy - u * .36, u * .2, u * .25); q.fill() }, C.red, 'uu', 1); g.strokeStyle = C.red; g.lineWidth = u * .02; g.beginPath(); g.arc(fx + u * .3, fy - u * .36, u * .06, Math.PI, 0); g.stroke() }
    // stars & snow in the sky
    for (let i = 0; i < 90; i++) { const a = x + R() * w, b = y + R() * h * .62, r = 1 + R() * 2.6; both(q => { if (i % 9 === 0) flake(q, a, b, 13 + R() * 9, 1.5); else { q.beginPath(); q.arc(a, b, r, 0, TAU); q.fill() } }, C.cream, 'foil') }

    // ---- the name. extruded, foiled, embossed
    const f1 = fit('WEI', F.b, w * .885), cap = f1 * .72, y1 = y + h * .055 + cap, y2 = y1 + cap * 1.1, x1 = x + w * .052
    const ext = (s, X, Y) => { g.font = F.b(f1); g.textAlign = 'left'; g.textBaseline = 'alphabetic'
      g.strokeStyle = '#07031f'; g.lineWidth = 26; for (let i = 0; i <= 26; i += 2) g.strokeText(s, X + i, Y + i)
      m.font = F.b(f1); m.textAlign = 'left'; m.textBaseline = 'alphabetic'; m.globalCompositeOperation = 'source-over'; m.strokeStyle = m.fillStyle = '#000'; m.lineWidth = 26; for (let i = 0; i <= 26; i += 6) { m.strokeText(s, X + i, Y + i) } m.fillText(s, X, Y); m.globalCompositeOperation = 'lighter'
      for (let i = 26; i > 0; i--) { g.fillStyle = i > 13 ? '#b3102a' : C.red; g.fillText(s, X + i, Y + i) }
      m.fillStyle = '#006'; m.fillText(s, X + 24, Y + 24); m.globalCompositeOperation = 'source-over'; m.fillStyle = '#000'; m.fillText(s, X, Y); m.globalCompositeOperation = 'lighter'
      const gr = g.createLinearGradient(0, Y - cap, 0, Y); gr.addColorStop(0, '#ffffff'); gr.addColorStop(.5, '#efe2ff'); gr.addColorStop(1, '#cdb8f2'); g.fillStyle = gr; g.fillText(s, X, Y); m.fillStyle = '#ff0'; m.fillText(s, X, Y)
      g.strokeStyle = C.ink; g.lineWidth = 2.4; g.strokeText(s, X, Y) }
    ext('WEI', x1, y1); ext('YU', x1, y2)
    // red seal, right of YU
    const wy = width('YU', F.b(f1)), sr = Math.min((x + w - (x1 + wy)) * .5 - 14, cap * .56), sx = x1 + wy + 22 + (x + w - x1 - wy - 30) * .5, sy = y2 - cap * .5 + 4
    both(q => { star(q, sx, sy, sr, 28, .9); q.fill() }, C.red, 'uu', 1)
    both(q => { q.lineWidth = 3; q.beginPath(); q.arc(sx, sy, sr * .82, 0, TAU); q.stroke() }, C.cream, 'fu')
    const fz = fit(COPY.seal.slice(0, 2), F.d, sr * 1.02); text(COPY.seal.slice(0, 2), sx, sy - sr * .06, F.d(fz), '#fff', 'up', { align: 'center' }); text(COPY.seal.slice(2), sx, sy - sr * .06 + fz * .98, F.d(fz), '#fff', 'up', { align: 'center' })
    for (const q of [g, m]) q.restore()
    both(q => { q.lineWidth = 5; plaque(q, x, y, w, h, 30); q.stroke() }, C.lav, 'fu', 1); both(q => { q.lineWidth = 1.6; plaque(q, x + 11, y + 11, w - 22, h - 22, 30); q.stroke() }, C.lav, 'foil')
  }

  const clip = (x, y, w, h, fn) => { for (const q of [g, m]) { q.save(); q.beginPath(); q.rect(x, y, w, h); q.clip() } fn(); for (const q of [g, m]) q.restore() }
  // ---- small parts ---------------------------------------------------------------------------
  function field(x, y, [k, v], size, col = C.ink) {
    const kw = width(k, F.r(27)); both(q => { q.beginPath(); q.roundRect ? q.roundRect(x, y - 31, kw + 20, 39, 6) : q.rect(x, y - 31, kw + 20, 39); q.fill() }, col === C.ink ? C.ink : col, 'uv'); text(k, x + 10, y - 1, F.r(27), C.cream)
    const num = /^[\d.]+$/.test(v), mm = v.match(/^([\d.]+)\s*(.*)$/)
    if (mm) { const a = F.b(size * 1.22); text(mm[1], x - 2, y + size * 1.17 + 12, a, num ? C.red : C.ink, 'us'); if (mm[2]) text(mm[2], x + width(mm[1], a) + 8, y + size * 1.17 + 12, F.d(size * .8), C.ink, 'us') } else text(v, x - 2, y + size * 1.1 + 12, F.d(size), C.ink, 'us')
  }
  function barcode(x, y, w, h, vertical) {
    const r = mulberry(1225), L = vertical ? h : w; let p = 0; g.fillStyle = C.ink
    while (p < L - 4) { const b = 3 + (r() * 4 | 0) * 3, s = 3 + (r() * 3 | 0) * 3; const bb = Math.min(b, L - p); vertical ? g.fillRect(x, y + p, w, bb) : g.fillRect(x + p, y, bb, h); p += b + s }
  }
  function frame(x, y, w, h) {
    both(q => { q.lineWidth = 3; plaque(q, x, y, w, h, 46); q.stroke() }, C.ink, 'uv')
    const i = 9; micro(x + 52, y + i + 3, x + w - 52, y + i + 3, 10, C.ink); micro(x + w - 52, y + h - i - 3, x + 52, y + h - i - 3, 10, C.ink); micro(x + w - i - 3, y + 52, x + w - i - 3, y + h - 52, 10, C.ink); micro(x + i + 3, y + h - 52, x + i + 3, y + 52, 10, C.ink)
  }
  const arrows = (x, y, n, s, col, vert) => both(q => { q.lineWidth = s * .28; q.beginPath(); for (let i = 0; i < n; i++) { const o = i * s * 1.05; if (vert) { q.moveTo(x - s * .45, y + o); q.lineTo(x, y + o + s * .5); q.lineTo(x + s * .45, y + o) } else { q.moveTo(x + o, y - s * .45); q.lineTo(x + o + s * .5, y); q.lineTo(x + o, y + s * .45) } } q.stroke() }, col, 'uu')
  function redField(x, y, w, h) {
    for (const q of [g, m]) { q.save(); plaque(q, x, y, w, h, 28); q.clip() }
    const gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, '#ff3a30'); gr.addColorStop(1, '#ea1230'); g.fillStyle = gr; g.fillRect(x, y, w, h); m.fillStyle = '#003'; m.fillRect(x, y, w, h)
    rosette(x + w * .5, y + h * .42, Math.max(w, h) * .62, 26, 14, 9, 'rgba(255,235,220,.2)', 1.2); rosette(x + w * .5, y + h * .42, Math.max(w, h) * .4, 18, 10, 6, 'rgba(120,0,40,.32)', 1.2)
  }
  const endField = (x, y, w, h) => { for (const q of [g, m]) q.restore(); both(q => { q.lineWidth = 4; plaque(q, x, y, w, h, 28); q.stroke() }, C.cream, 'fu', 1) }

  if (!landscape) {
    frame(30, 30, 940, 1548)
    // header
    text(COPY.show, 78, 142, F.d(80), C.red, 'uu'); { const a = fit(COPY.admit, F.b, 400); text(COPY.admit, 922, 113, F.b(a), C.ink, 'uu', { align: 'right' }) }
    text(COPY.small, 922, 146, F.r(25), C.ink, null, { align: 'right' })
    hero(58, 172, 884, 962)
    // tagline
    const f = fit(COPY.line, F.d, 872); text(COPY.line, 500, 1214, F.d(f), C.ink, 'us', { align: 'center' })
    braid(62, 1247, 938, 1247, 12, 11, .045, 'rgba(43,43,255,.6)', 1.1)
    relief(60, 1266, 880, 284, 7, 'rgba(122,60,255,.36)', (q, w, h) => { catHead(q, w * .83, h * .54, 100); q.fill(); q.font = F.b(240); q.fillText('25', 40, h * .84) })
    clip(60, 1266, 880, 288, () => rosette(790, 1420, 190, 22, 12, 7, 'rgba(43,43,255,.4)', 1))
    const fd = COPY.fields; field(74, 1312, fd[0], 72); field(400, 1312, fd[1], 60); field(722, 1312, fd[2], 64); field(74, 1457, fd[3], 60); field(400, 1457, fd[4], 60)
    text(COPY.serial, 928, 1540, F.b(27), C.red, 'us', { align: 'right' })
    line(376, 1274, 376, 1550, 1.5, C.ink); line(698, 1274, 698, 1550, 1.5, C.ink); line(66, 1415, 934, 1415, 1.5, C.ink)
    // stub
    const X = 40, Y = 1646, SW = 920, SH = 464
    text(COPY.hint, 84, 1637, F.r(25), C.red); arrows(84 + width(COPY.hint, F.r(25)) + 18, 1628, 8, 17, C.red); text(COPY.stub + ' · ' + COPY.valid, 916, 1637, F.r(25), C.ink, null, { align: 'right' })
    redField(X, Y, SW, SH)
    const a = fit(COPY.admit, F.b, 838), by = Y + 44 + a * .72
    for (let i = 9; i > 0; i--) { g.fillStyle = '#7c0524'; g.font = F.b(a); g.textAlign = 'center'; g.fillText(COPY.admit, 500 + i, by + i) }
    text(COPY.admit, 500, by, F.b(a), '#fff4e8', 'fu', { align: 'center', knock: 1 })
    const ly = by + 34, lh = Y + SH - ly - 34
    both(q => { plaque(q, 82, ly, 836, lh, 18); q.fill() }, C.cream, null, 1)
    barcode(116, ly + 24, 420, lh - 78); text(COPY.serial, 326, ly + lh - 18, F.b(28), C.ink, null, { align: 'center' })
    line(566, ly + 20, 566, ly + lh - 20, 1.5, C.ink); field(592, ly + 56, fd[2], 82); text(COPY.show, 892, ly + 54, F.d(33), C.red, 'us', { align: 'right' })
    text('12.25', 892, ly + lh - 22, F.b(44), C.red, 'us', { align: 'right' }); micro(594, ly + lh - 40, 730, ly + lh - 40, 9, C.ink); micro(594, ly + lh - 28, 730, ly + lh - 28, 9, C.ink)
    endField(X, Y, SW, SH)
  } else {
    frame(30, 30, 1546, 940)
    hero(58, 58, 900, 884)
    const x = 996, r = 1548
    text(COPY.show, x - 4, 150, F.d(fit(COPY.show, F.d, 400)), C.red, 'uu'); arrows(1432, 118, 5, 20, C.red)
    { const a = fit(COPY.admit, F.b, r - x); text(COPY.admit, x, 238, F.b(a), C.ink, 'uu') } text(COPY.small, x, 286, F.r(28), C.ink); text(COPY.serial, r, 286, F.b(26), C.red, 'us', { align: 'right' })
    braid(x, 312, r, 312, 9, 9, .05, 'rgba(43,43,255,.55)', 1)
    const [p, q] = [COPY.line.slice(0, 3), COPY.line.slice(3)], f = fit(q.slice(0, 5), F.d, r - x, 112), ty = 316
    relief(x - 6, 332, r - x + 12, 606, 7, 'rgba(122,60,255,.32)', (z, w, h) => { catHead(z, w * .74, h * .22, 100); z.fill(); z.font = F.b(250); z.fillText('25', 20, h * .92) })
    text(p, x, ty + f * .9, F.d(f * .82), C.red, 'uu'); text(q.slice(0, 5), x, ty + f * 1.88, F.d(f), C.ink, 'uu'); text(q.slice(5), x, ty + f * 2.88, F.d(f), C.ink, 'uu')
    const y = 706, fd = COPY.fields, dy = 128, c1 = x + 196, c2 = x + 374
    clip(x - 6, y - 38, r - x + 12, 270, () => rosette(1446, y + dy + 6, 150, 20, 12, 7, 'rgba(43,43,255,.42)', 1))
    line(x, y - 40, r, y - 40, 1.5, C.ink); line(x, y + dy - 37, r, y + dy - 37, 1.5, C.ink)
    field(x, y, fd[0], 50); field(c1 + 14, y, fd[1], 39); field(c2 + 14, y, fd[2], 50); field(x, y + dy, fd[3], 46); field(c1 + 14, y + dy, fd[4], 39)
    line(c1, y - 32, c1, 932, 1.5, C.ink); line(c2, y - 32, c2, 932, 1.5, C.ink)
    // stub
    const X = 1650, Y = 40, SW = 460, SH = 920
    g.save(); g.translate(1617, 80); g.rotate(Math.PI / 2); g.textBaseline = 'alphabetic'; g.font = F.r(25); g.fillStyle = C.red; g.textAlign = 'left'; g.fillText(COPY.hint, 0, 0); const hw = g.measureText(COPY.hint).width; g.fillStyle = C.ink; g.textAlign = 'right'; g.fillText(COPY.stub + ' · ' + COPY.valid, 840, 0); g.restore(); arrows(1625, 80 + hw + 18, 8, 17, C.red, 1)
    redField(X, Y, SW, SH)
    let yy = Y + 40
    for (const s of ['ADMIT', 'ONE']) { const a = fit(s, F.b, 384); yy += a * .72; for (let i = 9; i > 0; i--) { g.fillStyle = '#7c0524'; g.font = F.b(a); g.textAlign = 'center'; g.fillText(s, X + SW / 2 + i, yy + i) } text(s, X + SW / 2, yy, F.b(a), '#fff4e8', 'fu', { align: 'center', knock: 1 }); yy += 30 }
    const lh = Y + SH - yy - 36
    both(q => { plaque(q, X + 36, yy, SW - 72, lh, 18); q.fill() }, C.cream, null, 1)
    field(X + 66, yy + 56, fd[2], 92); text('12.25', X + SW - 62, yy + 54, F.b(38), C.red, 'us', { align: 'right' })
    line(X + 60, yy + 190, X + SW - 60, yy + 190, 1.5, C.ink); text(COPY.show, X + SW / 2, yy + 244, F.d(46), C.red, 'us', { align: 'center' })
    barcode(X + 66, yy + 268, SW - 132, lh - 340); text(COPY.serial, X + SW / 2, yy + lh - 26, F.b(32), C.ink, null, { align: 'center' })
    endField(X, Y, SW, SH)
  }
  return { ink: g.canvas, mask: m.canvas }
}

/** tileable hologram master: R = groove angle / PI, G = groove pitch, B = motif */
export function drawHolo() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const q = c.getContext('2d', { alpha: false }), R = mulberry(9), TAU2 = Math.PI * 2
  q.fillStyle = 'rgb(128,128,0)'; q.fillRect(0, 0, S, S)
  const col = (a, p = 128) => `rgb(${(((a % 1) + 1) % 1) * 254 | 0},${p},255)`, wrap = (x, y, fn) => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { q.save(); q.translate(x + dx, y + dy); fn(); q.restore() } }
  const star = r => { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, b = a + Math.PI / 5, ra = i % 2 ? r * .45 : r, rb = i % 2 ? r : r * .45; q.fillStyle = col(i * .137 + .05, 90 + i * 14); q.beginPath(); q.moveTo(0, 0); q.lineTo(Math.cos(a) * ra, Math.sin(a) * ra); q.lineTo(Math.cos(b) * rb, Math.sin(b) * rb); q.fill() } }
  const cat = r => {
    for (const s of [-1, 1]) { q.fillStyle = col(.5 + s * .22, 170); q.beginPath(); q.moveTo(s * r * .98, -r * 1.12); q.lineTo(s * r * .12, -r * .55); q.lineTo(s * r * .98, r * .05); q.fill() }
    for (let i = 0; i < 6; i++) { const a = i * TAU2 / 6 - Math.PI / 2; q.fillStyle = col(.08 + i * .16, 90 + i * 20); q.beginPath(); q.moveTo(0, r * .08); q.ellipse(0, r * .08, r * 1.04, r * .74, 0, a, a + TAU2 / 6 + .02); q.fill() }
    q.strokeStyle = q.fillStyle = 'rgb(128,128,0)'; q.lineWidth = r * .09; q.lineCap = 'round'
    for (const s of [-1, 1]) { q.beginPath(); q.ellipse(s * r * .44, r * .02, r * .1, r * .15, 0, 0, TAU2); q.fill(); q.beginPath(); q.arc(s * r * .13, r * .3, r * .13, 0, Math.PI); q.stroke(); for (const k of [0, 1]) { q.beginPath(); q.moveTo(s * r * .72, r * (.26 + k * .16)); q.lineTo(s * r * 1.22, r * (.2 + k * .26)); q.stroke() } }
  }
  const flake = r => { q.lineWidth = r * .15; q.lineCap = 'round'; for (let i = 0; i < 6; i++) { q.save(); q.rotate(i * TAU2 / 6); q.strokeStyle = col(i / 6 + .08, 110 + i * 18); q.beginPath(); q.moveTo(r * .08, 0); q.lineTo(r, 0); q.moveTo(r * .75, r * .28); q.lineTo(r * .48, 0); q.lineTo(r * .75, -r * .28); q.stroke(); q.restore() } }
  const f = [star, cat, flake]; let n = 0
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const px = (x + (y % 2 ? .75 : .25)) * 128, py = (y + .5) * 128; wrap(px, py, () => { q.rotate(((n * 37) % 11 - 5) * .06); f[(x + y * 2) % 3](40) }); n++ }
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const px = (x + (y % 2 ? .25 : .75)) * 128, py = (y + .5) * 128, a = R(); wrap(px, py, () => { q.fillStyle = col(a, 200); q.beginPath(); q.arc(0, 0, 9, 0, TAU2); q.fill(); for (let i = 0; i < 4; i++) { q.fillStyle = col(a + i * .25, 60); q.beginPath(); q.arc(Math.cos(i * TAU2 / 4) * 21, Math.sin(i * TAU2 / 4) * 21, 4, 0, TAU2); q.fill() } }) }
  return c
}
