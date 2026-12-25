// Neon crowns. Every board gets its own silhouette. line(points, colour, group, closed): colour 1 = tint, 2 = accent, or hex; group = chase phase.
// Coordinates: x centred, y up from the top edge of the housing. Returns the half-width to keep clear of spotlights.
const arc = (cx, cy, r, a0, a1, n = 14, sy = 1) => Array.from({ length: n + 1 }, (_, k) => { const a = (a0 + (a1 - a0) * k / n) * Math.PI / 180; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r * sy] })
const wave = (x0, x1, y, A, L, ph, n = 40) => Array.from({ length: n + 1 }, (_, k) => { const x = x0 + (x1 - x0) * k / n; return [x, y + Math.sin((x / L + ph) * 6.2832) * A] })
const star = (cx, cy, R, r = R * .42) => Array.from({ length: 10 }, (_, k) => { const a = (90 + k * 36) * Math.PI / 180, q = k % 2 ? r : R; return [cx + Math.cos(a) * q, cy + Math.sin(a) * q] })
const move = (p, x, y, r = 0, s = 1) => p.map(([a, b]) => [x + (a * Math.cos(r) - b * Math.sin(r)) * s, y + (a * Math.sin(r) + b * Math.cos(r)) * s])
const WHITE = '#fff1dc'

export function topper(b, line, box) {
  const post = (x, h) => box(.09, h, .09, x, h / 2 - .1, -.06)
  switch (b.id) {
    case 'tilt': { // a spirit level. the bubble disagrees.
      const w = 1.9, r = .36, y = .75; line([...arc(w - r, y, r, -90, 90, 8), ...arc(-w + r, y, r, 90, 270, 8)], 1, 0, true); line(arc(-.95, y, .2, 0, 360, 10), 2, 1, true, .045)
      line([[-.4, y + .36], [-.4, y - .36]], WHITE, 0); line([[.4, y + .36], [.4, y - .36]], WHITE, 0); post(-1.2, .5); post(1.2, .5); return 2 }
    case 'dogs': { // a bone, obviously
      const e = 1.35, y = .85; line([...arc(e, y + .26, .33, 200, -60, 9), ...arc(e, y - .26, .33, 60, -200, 9), ...arc(-e, y - .26, .33, 20, -240, 9), ...arc(-e, y + .26, .33, 240, -20, 9)], WHITE, 0, true, .06); line(move([[-.7, 0], [.7, 0]], 0, y), 2, 1); post(-.8, .7); post(.8, .7); return 2.1 }
    case 'street': { // arrow swooping in
      const p = [...arc(1.2, -1.9, 3.3, 62, 128, 16)]; line(p, 1, 0, false, .065); line(arc(1.2, -1.9, 3.0, 62, 125, 16), 2, 1); const [x, y] = p[p.length - 1]; line([[x + .1, y + .62], [x - .42, y - .38], [x + .66, y - .32]], 1, 2, true, .065); post(1.2, 1.2); post(2.2, 1); return 3 }
    case 'bbq': { // three flames
      const f = (x, s, c, g) => line(move([[0, 0], [.42, .3], [.36, .72], [.12, .98], [.14, 1.42], [-.22, 1.05], [-.44, .62], [-.36, .2]], x, .12, 0, s), c, g, true, .055); f(0, 1.05, 1, 0); f(0, .55, 2, 1); f(-1.15, .75, 1, 1); f(1.15, .75, 1, 2); return 1.9 }
    case 'river': [0, 1, 2].forEach(k => line(wave(-3.4 + k * .3, 3.4 - k * .3, .4 + k * .42, .15, 1.7, k * .22), k === 1 ? 2 : 1, k)); post(-2, .6); post(2, .6); return 5
    case 'shopping': { // gift bow
line(Array.from({ length: 30 }, (_, k) => { const a = k / 30 * 6.2832; return [1.75 * Math.sin(a), .8 + .62 * Math.sin(2 * a) * Math.abs(Math.sin(a)) ** .35] }), 1, 0, true, .065); line(arc(0, .74, .24, 0, 360, 9), WHITE, 1, true); line([[.15, .6], [.45, .3], [1.1, .08]], 1, 2, false, .06); line([[-.15, .6], [-.45, .3], [-1.1, .08]], 1, 2, false, .06); return 2 }
    case 'pika': for (const s of [-1, 1]) line([[3.2, .15], [2.72, .95], [3.12, .95], [2.75, 1.75], [3.75, .75], [3.32, .75], [3.7, .15]].map(([x, y]) => [x * s, y]), 1, s + 1, true, .06); return 9
    case 'midosuji': for (let k = -3; k <= 3; k++) { const h = 1.55 - Math.abs(k) * .2, x = k * 1.12; line([[x, .1], [x, .3], [x - .42, .3], [x - .2, .3 + h * .33], [x - .32, .3 + h * .33], [x, .3 + h], [x + .32, .3 + h * .33], [x + .2, .3 + h * .33], [x + .42, .3], [x, .3]], k % 2 ? 2 : 1, Math.abs(k) % 3, false, .045) } return 9
    case 'owl': { // post-office gable with a moon
      line([[-3.6, .12], [0, 1.65], [3.6, .12]], 1, 0, false, .06); line([[-2.7, .14], [0, 1.28], [2.7, .14]], WHITE, 1, false, .04); line([...arc(0, .62, .34, 60, 300, 12), ...arc(.17, .62, .26, 285, 75, 10)], 1, 2, true, .04); return 9 }
    case 'mario': [-3.3, -2.2, -1.1, 0, 1.1, 2.2, 3.3].forEach((x, k) => { const h = k % 2 ? .55 : 1.0; box(.86, h, .4, x, h / 2, -.25); line([[x - .4, .1], [x - .4, h], [x + .4, h], [x + .4, .1]], k % 2 ? 2 : 1, k % 3, false, .045) }); return 9
    case 'bowser': for (const s of [-1, 1]) { line([[1.7, .1], [2.5, .5], [3.0, 1.1], [3.05, 1.8], [3.75, 1.1], [3.9, .5], [3.7, .1]].map(([x, y]) => [x * s, y]), 1, 0, false, .065); line([[2.3, .1], [2.9, .55], [3.3, 1.1], [3.45, .5], [3.3, .1]].map(([x, y]) => [x * s, y]), 2, 1, false, .045) } return 9
    case 'menu': [-1.1, 0, 1.1].forEach((x, k) => line(Array.from({ length: 13 }, (_, i) => [x + Math.sin(i / 12 * 7 + k) * .22, .15 + i * .11]), k === 1 ? WHITE : 1, k, false, .055)); line([...arc(0, .12, 2.1, 0, 180, 2, .001)], 2, 0); return 1.9
    case 'selfie': for (let k = 0; k <= 8; k++) { const a = (18 + k * 18) * Math.PI / 180, r0 = .7, r1 = k % 2 ? 1.25 : 1.7; line([[Math.cos(a) * r0 * 1.5, Math.sin(a) * r0], [Math.cos(a) * r1 * 1.5, Math.sin(a) * r1]], k % 2 ? WHITE : 1, k % 3, false, .055) } return 2.6
    case 'wink': line(arc(0, .85, .72, 0, 360, 22), 1, 0, true); line(arc(0, .85, .42, 0, 360, 16), 2, 1, true, .04); for (const s of [-1, 1]) line([[s * .95, .85], [s * 1.6, .85]], WHITE, 2); post(0, .3); return 1.8
    case 'glico': { // finale: sunrise arches and three stars
      [2.3, 1.95, 1.6].forEach((r, k) => line(arc(0, .05, r, 0, 180, 22, .8), k === 1 ? WHITE : k ? 2 : 1, k, false, .06)); line(star(0, .68, .6), 1, 0, true, .05); for (const s of [-1, 1]) { line(star(s * 3.1, .65, .52), WHITE, 1, true, .045); post(s * 3.1, .3) } return 9 }
  }
  return 0
}
