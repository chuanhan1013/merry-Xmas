// Canvas-painted shop interiors (8 rows, 1024x256 each) seen through street-level glass.
import * as THREE from 'three'
import { makeRng } from './common.js'
export const FONT = 'Dela, "Dela Gothic One", "Noto Sans TC", "PingFang TC", "Hiragino Sans", sans-serif'
export const FONTL = 'Bungee, Dela, "Arial Black", sans-serif'
export const SHOPS = [
  { name: '毛茸茸外套專賣', col: '#ffd9a0', glow: '#ffcf98' },
  { name: '貓貓毛帽', col: '#cdb8f2', glow: '#d8c4ff' },
  { name: '醃蘿蔔', col: '#ffd21f', glow: '#ffd070' },
  { name: '今晚不打烊', col: '#ff2a2a', glow: '#ff9a58' },
  { name: '本日主演', col: '#ff2a2a', glow: '#ff8c7a' },
  { name: '免費看雪', col: '#35c8ff', glow: '#7fd8ff' },
  { name: '24H 營業', col: '#7dffcf', glow: '#dffcff' },
  { name: '聖誕特映', col: '#ffd9a0', glow: '#ffb870' },
]
export function shopAtlas() {
  const W = 1024, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H * 8
  const g = c.getContext('2d'), R = makeRng(41), r = (a, b) => a + (b - a) * R()
  const base = (top, mid, bot) => { const G = g.createLinearGradient(0, 0, 0, H); G.addColorStop(0, top); G.addColorStop(.55, mid); G.addColorStop(1, bot); g.fillStyle = G; g.fillRect(0, 0, W, H) }
  const spots = (n, col, y = 0) => { for (let i = 0; i < n; i++) { const x = (i + .5) * W / n, G = g.createRadialGradient(x, y, 2, x, y + 60, 150); G.addColorStop(0, col); G.addColorStop(.12, col.replace(/[\d.]+\)$/, '.4)')); G.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = G; g.fillRect(x - 150, y, 300, 230) } }
  const row = (i, f) => { g.save(); g.translate(0, i * H); g.beginPath(); g.rect(0, 0, W, H); g.clip(); f(); g.restore() }
  const txt = (s, x, y, px, col, a = 'center') => { g.font = `${px}px ${FONT}`; g.textAlign = a; g.textBaseline = 'middle'; g.fillStyle = col; g.fillText(s, x, y) }
  const fur = (x, y, w, h, cols) => { for (let i = 0; i < w * h / 26; i++) { const a = r(0, 6.28), q = Math.sqrt(R()); g.strokeStyle = cols[R() * cols.length | 0]; g.lineWidth = r(1, 2.6); const px = x + Math.cos(a) * q * w / 2, py = y + Math.sin(a) * q * h / 2; g.beginPath(); g.moveTo(px, py); g.lineTo(px + r(-5, 5), py + r(2, 9)); g.stroke() } }
  row(0, () => { base('#e8b878', '#a8713f', '#3a2418'); spots(7, 'rgba(255,236,200,1)')
    g.fillStyle = '#5b4632'; g.fillRect(0, 74, W, 5)
    const pal = [['#fff4e4', '#e9d8c2', '#cdb79c'], ['#2a2630', '#46404e', '#15131a'], ['#d8c6f4', '#b7a0dd', '#efe6ff'], ['#fff4e4', '#f0e2cf', '#d8c3a8'], ['#c2a284', '#94765a', '#e0c4a6']]
    for (let i = 0; i < 17; i++) { const x = 34 + i * 60, p = pal[i * 7 % 5]; g.strokeStyle = '#888'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, 76); g.lineTo(x, 92); g.stroke()
      g.fillStyle = p[1]; g.beginPath(); g.roundRect(x - 21, 92, 42, 112, 14); g.fill(); fur(x, 146, 48, 116, p); fur(x - 24, 138, 15, 90, p); fur(x + 24, 138, 15, 90, p) }
    g.fillStyle = 'rgba(30,14,10,.7)'; g.fillRect(0, 226, W, 30) })
  row(1, () => { base('#cdb6f6', '#8468bd', '#2b1f4a'); for (let y = 0; y < 3; y++) { g.fillStyle = '#f7efff'; g.fillRect(0, 78 + y * 70, W, 5); g.fillStyle = 'rgba(255,245,255,.45)'; g.fillRect(0, 83 + y * 70, W, 9)
      for (let i = 0; i < 15; i++) { const x = 38 + i * 68 + r(-4, 4), Y = 78 + y * 70, col = ['#f3e6d6', '#191520', '#ff2a2a', '#cdb8f2', '#ffffff', '#7a3cff'][R() * 6 | 0]
        g.fillStyle = col; g.beginPath(); g.moveTo(x - 23, Y); g.quadraticCurveTo(x - 26, Y - 34, x - 20, Y - 48); g.lineTo(x - 9, Y - 38); g.quadraticCurveTo(x, Y - 42, x + 9, Y - 38); g.lineTo(x + 20, Y - 48); g.quadraticCurveTo(x + 26, Y - 34, x + 23, Y); g.fill()
        g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x - 23, Y - 10, 46, 10) } } })
  row(2, () => { base('#ffdf8a', '#b8742a', '#40200e'); spots(5, 'rgba(255,240,190,1)'); for (let y = 0; y < 3; y++) { g.fillStyle = '#5a3216'; g.fillRect(0, 84 + y * 68, W, 6)
      for (let i = 0; i < 22; i++) { const x = 24 + i * 46.5, Y = 84 + y * 68; g.fillStyle = y == 1 ? '#fff0b0' : '#ffd21f'; g.beginPath(); g.roundRect(x - 15, Y - 44, 30, 44, 6); g.fill(); g.fillStyle = '#ffb400'; for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(x + r(-7, 7), Y - 8 - k * 9, 9, 4, 0, 0, 7); g.fill() } g.fillStyle = '#c22'; g.fillRect(x - 15, Y - 48, 30, 7); g.fillStyle = 'rgba(255,255,255,.65)'; g.fillRect(x - 11, Y - 38, 3, 28) } } })
  row(3, () => { base('#d9793f', '#a04a20', '#2a100a'); spots(6, 'rgba(255,214,150,1)'); g.fillStyle = '#4b2412'; g.fillRect(0, 170, W, 16); g.fillStyle = '#2a120a'; g.fillRect(0, 186, W, 70)
    for (let i = 0; i < 9; i++) { const x = 60 + i * 114; g.fillStyle = '#ff3a22'; g.beginPath(); g.ellipse(x, 70, 27, 36, 0, 0, 7); g.fill(); const G = g.createRadialGradient(x, 74, 2, x, 74, 34); G.addColorStop(0, '#fff0b0'); G.addColorStop(1, 'rgba(255,90,30,0)'); g.fillStyle = G; g.fillRect(x - 40, 30, 80, 80); txt('雪', x, 71, 26, '#200') }
    for (let i = 0; i < 8; i++) { const x = r(60, 960); g.fillStyle = '#120706'; g.beginPath(); g.arc(x, 134, 15, 0, 7); g.fill(); g.beginPath(); g.roundRect(x - 26, 148, 52, 60, 18); g.fill() } })
  row(4, () => { base('#ff6a4a', '#8f1420', '#2a0510'); spots(8, 'rgba(255,230,190,1)'); for (let i = 0; i < 8; i++) { const x = 22 + i * 126; g.fillStyle = '#fff0d8'; g.fillRect(x, 48, 104, 146); const G = g.createLinearGradient(x, 52, x, 190); const p = [['#2b2bff', '#120b3a'], ['#ff2a2a', '#3a0510'], ['#cdb8f2', '#7a3cff'], ['#ffd9a0', '#d9793f']][i % 4]; G.addColorStop(0, p[0]); G.addColorStop(1, p[1]); g.fillStyle = G; g.fillRect(x + 5, 53, 94, 136); g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.arc(x + 52, 112, 20, 0, 7); g.fill(); g.beginPath(); g.roundRect(x + 20, 134, 64, 60, 24); g.fill(); txt(['WEI YU', '主演', '本日', '特映'][i % 4], x + 52, 74, 22, '#fff') } g.fillStyle = '#1a0409'; g.fillRect(0, 214, W, 42) })
  row(5, () => { base('#bdf0ff', '#3f8fc4', '#0c2440'); for (let i = 0; i < 9; i++) { const x = 6 + i * 114; g.fillStyle = '#062038'; g.fillRect(x, 34, 104, 200); g.fillStyle = ['#ff7ad0', '#7affd4', '#ffe36a', '#7ab8ff'][i % 4]; g.fillRect(x + 7, 42, 90, 100); for (let k = 0; k < 16; k++) { g.fillStyle = ['#fff4e4', '#ffd21f', '#ff2a2a', '#cdb8f2', '#222'][R() * 5 | 0]; g.beginPath(); g.arc(x + 18 + r(0, 68), 118 + r(-14, 20), r(8, 14), 0, 7); g.fill() } g.fillStyle = '#fff'; g.fillRect(x + 7, 42, 90, 9); g.fillStyle = '#ff2a2a'; g.beginPath(); g.arc(x + 32, 168, 8, 0, 7); g.fill(); g.fillStyle = '#9fe'; g.fillRect(x + 54, 162, 32, 12) } })
  row(6, () => { base('#ffffff', '#d3f0ec', '#5f8a94'); for (let y = 0; y < 5; y++) { g.fillStyle = '#eefcff'; g.fillRect(0, 64 + y * 40, W, 4); for (let x = 6; x < W; x += r(12, 20)) { const w = r(9, 15), h = r(17, 30); g.fillStyle = `hsl(${r(0, 360)},${r(40, 90)}%,${r(35, 72)}%)`; g.fillRect(x, 64 + y * 40 - h, w, h) } } g.fillStyle = '#fff'; for (let i = 0; i < 6; i++) g.fillRect(20 + i * 170, 8, 130, 10) })
  row(7, () => { base('#ffcf8f', '#9c5a2c', '#26120c'); for (let i = 0; i < 11; i++) { const x = 46 + i * 93, y = 60 + (i % 3) * 14; g.strokeStyle = '#1b0d08'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, y); g.stroke(); const G = g.createRadialGradient(x, y + 10, 2, x, y + 10, 56); G.addColorStop(0, '#fffbe6'); G.addColorStop(.25, 'rgba(255,220,150,.8)'); G.addColorStop(1, 'rgba(255,180,90,0)'); g.fillStyle = G; g.fillRect(x - 60, y - 50, 120, 120) }
    g.fillStyle = '#1c0d0a'; for (let i = 0; i < 9; i++) { const x = 40 + i * 116; g.beginPath(); g.arc(x, 142, 14, 0, 7); g.fill(); g.beginPath(); g.roundRect(x - 24, 156, 48, 70, 16); g.fill(); if (i % 2) g.fillRect(x + 26, 184, 62, 6) } g.fillRect(0, 230, W, 26) })
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.flipY = false; return t
}
