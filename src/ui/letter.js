// THE LETTER: envelope flies in, wax cracks, flap opens, folded sheet slides out and unfolds, ink arrives.
import { LETTER, CREDITS } from '../show.js'
import { el, zh, creditList, signature } from './dom.js'

const BLOB = 'M26.4 14.0L26.7 15.1L26.7 16.2L26.3 17.3L25.5 18.2L24.6 18.9L23.6 19.5L22.7 20.1L22.0 20.7L21.4 21.4L20.8 22.1L20.2 22.9L19.6 23.6L18.8 24.3L17.9 24.8L17.0 25.4L16.1 25.8L15.1 26.2L14.0 26.4L12.9 26.4L11.9 26.1L10.9 25.6L10.0 24.9L9.3 24.2L8.5 23.5L7.7 23.0L6.8 22.6L5.8 22.2L4.8 21.7L3.9 21.1L3.3 20.2L3.0 19.1L2.9 18.0L3.0 17.0L3.1 15.9L3.2 14.9L3.2 14.0L3.2 13.1L3.3 12.1L3.4 11.2L3.5 10.2L3.8 9.2L4.0 8.2L4.2 7.1L4.5 6.0L5.0 5.0L5.7 4.1L6.6 3.4L7.7 3.1L8.9 3.1L10.1 3.2L11.2 3.4L12.2 3.5L13.1 3.4L14.0 3.2L15.0 2.9L16.0 2.7L17.0 2.7L18.0 2.9L19.0 3.3L19.8 3.9L20.7 4.5L21.4 5.1L22.2 5.8L22.9 6.6L23.4 7.4L23.8 8.3L24.2 9.3L24.5 10.2L24.9 11.1L25.4 12.0L25.9 13.0Z'
const STAR = 'M14.0 8.6L15.4 12.1L19.1 12.3L16.3 14.7L17.2 18.4L14.0 16.4L10.8 18.4L11.7 14.7L8.9 12.3L12.6 12.1Z'
export const SEAL = `<svg class="seal" viewBox="0 0 28 28" aria-hidden="true"><path fill="#ff2a2a" d="${BLOB}"/><circle cx="14" cy="14" r="8.3" fill="#e01a1e"/><path fill="#ffb9ae" d="${STAR}"/></svg>`
const EASE = 'cubic-bezier(.22,.8,.2,1)', IN = 'cubic-bezier(.5,0,.8,.4)', IO = 'cubic-bezier(.6,0,.2,1)'

export function createLetter(ctx, sfx, onClose) {
  const reduced = ctx.reduced
  const dlg = el('dialog', { class: 'letter', 'aria-label': '給 Wei Yu 的信' })
  const stage = el('div', { class: 'stage' })
  // envelope: four layers with one geometry, so the sheet can slide between back and pocket
  const layer = (...k) => el('div', { class: 'env', 'aria-hidden': 'true' }, ...k), flap = el('div', { class: 'env-flap' })
  const wax = el('div', { class: 'wax' }); wax.innerHTML = SEAL + SEAL
  const envs = [layer(el('div', { class: 'env-back' })), layer(el('div', { class: 'env-front' })), layer(flap), layer(wax)], lid = envs[2]
  // folded sheet: three panels, the outer two swing towards the viewer
  const fold = el('div', { class: 'fold', 'aria-hidden': 'true' })
  const panel = c => el('div', { class: 'panel ' + c }, el('i', { class: 'face' }), el('i', { class: 'rear' }))
  const top = panel('p-top'), mid = panel('p-mid'), bot = panel('p-bot'); fold.append(mid, bot, top)
  // the real, readable sheet
  const sheet = el('div', { class: 'sheet' }), page = el('div', { class: 'page', tabindex: '0', role: 'document' })
  sheet.append(page)
  const bar = el('div', { class: 'bar' })
  const swap = el('button', { type: 'button' }, '片尾名單'), shut = el('button', { type: 'button' }, '收起來')
  bar.append(swap, shut)
  stage.append(...envs, fold, sheet); dlg.append(stage, bar)
  document.getElementById('ui').append(dlg)

  // ---- content -------------------------------------------------------------
  const sign = signature()
  function lines() { const l = [['to', zh(LETTER.to).replace(/:$/, '\uff1a')], ...LETTER.body.map(p => ['p', zh(p)])]; if (sign) l.push(['sign', sign]); return l }
  function writeLetter(ink) {
    page.textContent = ''; page.className = 'page' + (ink ? ' inking' : ''); let d = 0
    for (const [cls, text] of lines()) {
      const p = el('p', { class: cls })
      if (!ink) p.textContent = text
      else { // characters stay inline, so line breaking is identical to the plain text
        p.append(el('span', { class: 'sr' }, text)); const vis = el('span', { 'aria-hidden': 'true' })
        for (const c of text) { const s = el('span', {}, c); s.style.animationDelay = d.toFixed(2) + 's'; d += /[\uff0c\u3001\uff1b]/.test(c) ? .16 : /[\u3002\uff1a]/.test(c) ? .3 : .034; vis.append(s) }
        p.append(vis); d += .12
      }
      page.append(p)
    }
    clearTimeout(writeLetter.id); if (ink) writeLetter.id = setTimeout(() => writeLetter(false), d * 1000 + 700)
    page.scrollTop = 0; edge()
  }
  let credits = false
  function flip() {
    credits = !credits; sfx('foil', { gain: .5 }); swap.textContent = credits ? '回到信' : '片尾名單'
    const go = () => { if (credits) { clearTimeout(writeLetter.id); page.className = 'page'; page.replaceChildren(el('h2', {}, '片尾名單'), creditList(CREDITS)); page.scrollTop = 0; edge() } else writeLetter(false) }
    if (reduced) return go()
    page.animate({ opacity: [1, 0] }, { duration: 160, fill: 'forwards' }).finished.then(a => { go(); a.cancel(); page.animate({ opacity: [0, 1] }, 260) })
  }
  const edge = () => sheet.classList.toggle('more', page.scrollHeight - page.clientHeight - page.scrollTop > 8)
  page.addEventListener('scroll', edge, { passive: true }); ctx.bus.on('resize', () => dlg.open && edge())

  // ---- choreography ----------------------------------------------------------
  let anims = [], timers = [], busy = false, seen = false, live = false
  const play = (node, frames, duration, delay = 0, easing = EASE) => { const a = node.animate(frames, { duration, delay, easing, fill: 'both' }); anims.push(a); return a }
  const at = (ms, f) => timers.push(setTimeout(f, ms))
  const reset = () => { anims.forEach(a => a.cancel()); anims = []; timers.forEach(clearTimeout); timers = []; dlg.classList.remove('flat', 'flying'); lid.classList.remove('up'); fold.style.zIndex = ''; fold.classList.remove('in') }
  function settle(ink) { reset(); dlg.classList.add('flat'); writeLetter(ink); busy = false; page.focus({ preventScroll: true }) }

  function open() {
    if (live) return
    live = true
    reset(); credits = false; swap.textContent = '片尾名單'
    dlg.showModal ? dlg.showModal() : dlg.setAttribute('open', '')
    if (reduced) { settle(false); play(sheet, { opacity: [0, 1] }, 300); return }
    busy = true; dlg.classList.add('flying'); page.textContent = ''
    const H = fold.offsetHeight / 3, q = seen ? .62 : 1, T = ms => ms * q; seen = true // later openings are brisker
    at(T(1100), () => fold.classList.add('in'))
    const eh = lid.offsetHeight
    sfx('whoosh', { gain: .5 })
    for (const e of envs) play(e, { transform: ['translate(-50%,-50%) translateY(90vh) rotateX(50deg) rotateZ(-14deg)', 'translate(-50%,-50%) rotateX(0) rotateZ(0)'] }, T(900))
    // wax: a press, then it snaps along the middle
    const [l, r] = wax.children
    play(wax, { transform: ['translate(-50%,-50%) scale(1)', 'translate(-50%,-50%) scale(.9)', 'translate(-50%,-50%) scale(1)'] }, T(280), T(980), 'ease-in-out')
    at(T(1230), () => sfx('tear', { gain: .6, rate: 1.3 }))
    play(l, { transform: ['none', 'translate(-46%,190%) rotate(-70deg)'], opacity: [1, 1, 0] }, T(620), T(1240), IN)
    play(r, { transform: ['none', 'translate(52%,230%) rotate(95deg)'], opacity: [1, 1, 0] }, T(700), T(1240), IN)
    // flap
    play(flap, { transform: ['rotateX(0deg)', 'rotateX(180deg)'] }, T(620), T(1420), IO)
    at(T(1420 + 310), () => lid.classList.add('up'))
    // sheet slides out from behind the pocket, then steps in front while the envelope leaves
    const folded = 'translate(-50%,-50%)', up = `translate(-50%,-50%) translateY(${-(eh * .5 + H * .56)}px)`
    play(fold, { transform: [folded + ' scale(.9)', up + ' scale(.9)'] }, T(720), T(1960), IO)
    at(T(1980), () => sfx('foil', { gain: .4 }))
    at(T(2680), () => { fold.style.zIndex = 6 })
    for (const e of envs) play(e, { transform: ['translate(-50%,-50%)', 'translate(-50%,-50%) translateY(100vh) rotateZ(5deg)'] }, T(620), T(2640), IN).effect.updateTiming({ fill: 'forwards' })
    play(fold, { transform: [up + ' scale(.9)', folded] }, T(640), T(2700), IO).effect.updateTiming({ fill: 'forwards' })
    // unfold: top leaf first, then the bottom one
    play(top, { transform: ['rotateX(-179deg)', 'rotateX(0deg)'] }, T(760), T(3080), IO)
    play(bot, { transform: ['rotateX(178deg)', 'rotateX(0deg)'] }, T(760), T(3420), IO)
    for (const [p, d] of [[top, 3080], [bot, 3420]]) play(p.firstChild, { filter: ['brightness(.62)', 'brightness(1)'] }, T(760), T(d), 'ease-out')
    at(T(3100), () => sfx('foil', { gain: .5, rate: .9 }))
    at(T(4200), () => settle(true))
  }
  function close() {
    if (!live || dlg.classList.contains('closing')) return
    clearTimeout(writeLetter.id); dlg.classList.add('closing'); if (!reduced) sfx('whoosh', { gain: .3, rate: 1.2 })
    const done = () => { dlg.close ? dlg.close() : dlg.removeAttribute('open'); finish() }
    if (reduced) return done()
    play(stage, { transform: ['none', 'translateY(24vh) rotateX(-24deg) scale(.86)'], opacity: [1, 0] }, 340, 0, IN)
    setTimeout(done, 340)
  }
  function finish() { if (!live) return; live = busy = false; clearTimeout(writeLetter.id); reset(); dlg.classList.remove('closing'); onClose() }
  dlg.addEventListener('cancel', e => { e.preventDefault(); close() })
  dlg.addEventListener('close', finish)
  dlg.addEventListener('click', e => { // tap to hurry: first the unfolding, then the ink. A tap on the dark closes it.
    if (e.target.closest('.bar')) return
    if (busy) return settle(true)
    if (page.classList.contains('inking') && sheet.contains(e.target)) return writeLetter(false)
    if (!sheet.contains(e.target)) close()
  })
  swap.onclick = () => { if (busy) settle(false); flip() }
  shut.onclick = close
  return { open, close, skip: () => settle(false) }
}
