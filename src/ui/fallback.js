// STATIC VERSION. Loaded by its own <script> tag in index.html, so it works even when the engine never starts.
import { BOARDS, LETTER } from '../show.js'
import { el, zh, signature } from './dom.js'

let up = false
export async function poster() {
  if (up) return; up = true
  document.documentElement.classList.add('plain')
  const base = import.meta.env.BASE_URL
  const h = el('h1', {}, el('span', {}, '今晚\uff0c'), el('span', {}, '整座城市的'), el('span', {}, '看板都是', el('b', {}, '你')))
  const wall = el('ul', { class: 'wall' })
  const man = await fetch(base + 'photos/manifest.json').then(r => r.json()).catch(() => ({}))
  for (const b of BOARDS) {
    const m = man[b.id], img = el('img', { src: `${base}photos/${b.id}-t.webp`, alt: b.sub, loading: 'lazy', ...(m ? { width: m.w, height: m.h } : {}) })
    const li = el('li', {}, el('figure', {}, img, el('figcaption', {}, zh(b.copy)))); img.onerror = () => li.remove(); wall.append(li)
  }
  const paper = el('div', { class: 'paper', role: 'document' }, el('p', { class: 'to' }, zh(LETTER.to).replace(/:$/, '\uff1a')), ...LETTER.body.map(p => el('p', {}, zh(p))))
  const sign = signature(); if (sign) paper.append(el('p', { class: 'sign' }, sign))
  document.body.append(el('main', { class: 'poster' }, h, wall, paper))
}

function webgl2() { try { const g = document.createElement('canvas').getContext('webgl2'); if (!g) return false; g.getExtension('WEBGL_lose_context')?.loseContext(); return true } catch { return false } }
if (!webgl2()) poster()
else setTimeout(() => { if (!window.__ctx) poster() }, 8000)
