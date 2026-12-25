// DOM LAYER: subtitles, end credits, encore stubs, sound/skip. The letter lives in ui/letter.js, the no-WebGL page in ui/fallback.js.
// Subtitles are a pure function of state.t, so the show can be scrubbed.
import { ACT, LINES, CREDITS, clamp, smooth, easeOut } from './show.js'
import { el, zh, creditList } from './ui/dom.js'
import { createLetter, SEAL } from './ui/letter.js'

const ICON = {
  seal: SEAL,
  board: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M3.5 4.5h21v14h-21zM9 18.5V25M19 18.5V25M6.5 25h15M9.8 15.2c.5-2.3 2.1-3.4 4.2-3.4s3.7 1.1 4.2 3.4"/><circle cx="14" cy="8.7" r="1.5" class="f"/></svg>',
  hand: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M10.2 15.2 7.6 6.3a1.7 1.7 0 0 1 3.3-1l2.2 7.4M13.1 12.7l1.3-8a1.7 1.7 0 0 1 3.4.5l-1.3 8.3M16.5 13.5c.3-1.5 2.9-1.3 3 .6M19.5 14.1c.5-1.2 2.8-.9 2.8 1v2.7c0 4.2-2.9 7.4-7.3 7.4-5.3 0-8-4.7-8.6-8.3-.3-1.9 2.3-3 3.8-1.7l3.3 3"/></svg>',
  again: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M6.200 9.500A9.300 9.300 0 1 1 4.700 15M5.500 4v6h6"/></svg>',
  sound: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="f" d="M3.500 9.300h3.300L11.500 5.200v13.600l-4.700-4.100H3.500z"/><path class="on" d="M14.800 9a4.200 4.200 0 0 1 0 6M17.400 6.500a7.800 7.800 0 0 1 0 11"/><path class="off" d="m15.300 9.700 4.600 4.600M19.900 9.700l-4.600 4.600"/></svg>',
}
const TAIL = /[\uff0c\u3002\u3001]$/

export async function create(ctx) {
  const { bus, state } = ctx, root = document.getElementById('ui')
  const reduced = ctx.reduced
  const sfx = (n, o) => { try { ctx.audio?.sfx?.(n, o) } catch {} }

  // ---- build ---------------------------------------------------------------
  const live = el('p', { class: 'sr', 'aria-live': 'polite' })
  const scrim = el('div', { class: 'scrim' })
  const cover = el('div', { class: 'cover' })
  const line = el('div', { class: 'line', 'aria-hidden': 'true' })

  const sound = el('button', { class: 'corner corner-l', type: 'button', 'aria-label': '\u8072\u97f3' }); sound.innerHTML = ICON.sound
  const skip = el('button', { class: 'corner corner-r', type: 'button' }, '跳到最後')

  const roll = el('div', { class: 'roll', 'aria-hidden': 'true' }), reel = el('div', { class: 'reel' }, creditList(CREDITS))
  roll.append(reel)
  const rollSkip = el('button', { class: 'corner corner-r', type: 'button' }, '略過片尾')

  const hud = el('div', { class: 'hud', role: 'group', 'aria-label': '加演' })
  const stub = (icon, label, cls = '') => { const b = el('button', { class: 'stub ' + cls, type: 'button' }); b.innerHTML = ICON[icon]; b.append(el('span', {}, label)); return b }
  const bLetter = stub('seal', '拆信', 'stub-letter'), bBoards = stub('board', '看板相簿'), bHand = stub('hand', '手勢魔法'), bAgain = stub('again', '再看一次')
  hud.append(bLetter, bBoards, bHand, bAgain)
  const note = el('p', { class: 'note', role: 'status' })

  root.append(live, cover, scrim, line, roll, note, hud, sound, skip, rollSkip)

  // ---- state ---------------------------------------------------------------
  let gallery = false, letterOpen = false, gesture = false, rolled = false, rolling = false, rollH = 0
  let hinted = false, noteUntil = 0, wake = 0
  const clock = () => performance.now() / 1000
  const vis = (node, on) => { if (node._on !== on) { node._on = on; node.classList.toggle('on', on); node.inert = !on } }
  const say = (text, secs) => { note.textContent = zh(text); noteUntil = clock() + secs; note.classList.add('on') }

  const refocus = b => requestAnimationFrame(() => requestAnimationFrame(() => b.focus({ preventScroll: true }))) // after the row is live again
  const letter = createLetter(ctx, sfx, () => { letterOpen = false; stir(); bus.emit('letter:close'); refocus(bLetter) })

  // ---- actions -------------------------------------------------------------
  const setSound = () => { const m = !!ctx.audio?.muted; sound.classList.toggle('muted', m); sound.setAttribute('aria-pressed', String(!m)) }
  sound.onclick = () => { if (ctx.audio) ctx.audio.muted = !ctx.audio.muted; setSound(); stir() }
  skip.onclick = () => { sfx('click'); state.t < ACT.landing ? ctx.startShow(ACT.landing) : ctx.startEncore() }
  rollSkip.onclick = () => { sfx('click'); endRoll() }
  bLetter.onclick = () => bus.emit('letter:open')
  bBoards.onclick = () => { sfx('click'); bus.emit('gallery:open') }
  bHand.onclick = () => { sfx('click'); bus.emit(gesture ? 'gesture:stop' : 'gesture:start') }
  bAgain.onclick = () => { sfx('click'); if (gesture) bus.emit('gesture:stop'); ctx.startShow(0) }

  bus.on('letter:open', () => { if (letterOpen) return; letterOpen = true; endRoll(); bLetter.classList.add('read'); letter.open() })
  bus.on('gallery:open', () => { gallery = true; endRoll() })
  bus.on('gallery:close', () => { gallery = false; stir(); refocus(bBoards) })
  const hand = on => { gesture = on; bHand.classList.toggle('active', on); bHand.setAttribute('aria-pressed', String(on)); bHand.lastChild.textContent = on ? '收起魔法' : '手勢魔法' }
  bus.on('gesture:start', () => hand(true)); bus.on('gesture:stop', () => { hand(false); noteUntil = Math.min(noteUntil, clock() + 2.5) })
  bus.on('gesture:status', s => { if (s) say(String(s), 9) })
  bus.on('tap', () => { if (state.mode === 'encore' && !gallery) { hinted = true; if (!gesture) noteUntil = 0 } })
  bus.on('mode', m => { if (m === 'encore') { stir(); if (!rolled) { rolled = rolling = true; rollH = 0 } } else rolling = false; setSound() })
  function endRoll() { if (rolling) { rolling = false; stir() } }

  // the row dims when nobody needs it, and comes back on any touch
  const stir = () => { wake = clock() }
  for (const e of ['pointerdown', 'pointermove', 'keydown', 'focusin']) addEventListener(e, stir, { passive: true })

  // ---- subtitles -----------------------------------------------------------
  let cur = -1, chars = [], settled = false
  function setLine(i) {
    cur = i; settled = false; line.textContent = ''; chars = []
    if (i < 0) return
    const [t0, , raw] = LINES[i], text = zh(raw)
    const cut = t0 >= ACT.blackout && t0 < ACT.drop, star = /^主演/.test(text), fin = t0 >= ACT.landing
    line.className = 'line ' + (cut ? 'cut' : star ? 'star' : fin ? 'fin' : 'sub'); line._kind = cut ? 'cut' : star ? 'star' : 'sub'
    const put = (s, to) => { for (const c of s) { const n = el('span', {}, c === ' ' ? '\u00a0' : c); to.append(n); chars.push(n) } }
    if (star) {
      const [role, name] = text.split('\uff1a'), r = el('small', {}, role), b = el('b'); line.append(r, b); put(name.trim(), b)
    } else { put(text, line); if (TAIL.test(text)) chars[chars.length - 1].className = 'tail'; for (const n of chars) if (n.textContent === '\uff0c' && !n.className) { n.className = 'pun'; if (fin) n.after(el('br')) } }
    live.textContent = text
  }
  const cuts = LINES.filter(([a]) => a >= ACT.blackout && a < ACT.drop), blackIn = cuts.length ? cuts[0][0] - .15 : 1e9
  function subtitles() {
    const black = state.mode === 'show' && state.t >= blackIn && state.t < ACT.drop // words alone on black, until the drop
    if (black !== cover._on) { cover._on = black; cover.style.display = black ? 'block' : 'none' }
    const t = state.t; let i = -1
    if (state.mode === 'show') i = LINES.findIndex(([a, b], k) => t >= a && t < b + (LINES[k + 1] && LINES[k + 1][0] < b + .4 ? LINES[k + 1][0] - b : .4))
    if (i !== cur) setLine(i)
    let dark = 0
    if (i >= 0) {
      const [a, b] = LINES[i], kind = line._kind, s = t - a
      if (kind === 'cut') { const on = t < b; line.style.opacity = on ? 1 : 0 } // deadpan: hard cut in, hard cut out
      else {
        const out = 1 - smooth(b - .05, b + .3, t); line.style.opacity = out; dark = Math.min(smooth(0, .6, s), out)
        const step = kind === 'star' ? .05 : .055, len = kind === 'star' ? 1.5 : .5, off = kind === 'star' ? .25 : 0
        if (!settled) {
          const mid = (chars.length - 1) / 2; let done = true
          chars.forEach((n, j) => {
            const k = clamp((s - off - (reduced ? 0 : j * step)) / len); if (k < 1) done = false
            n.style.opacity = kind === 'star' ? smooth(0, .5, k) : smooth(0, 1, k)
            n.style.transform = reduced || k === 1 ? 'none' : kind === 'star' ? `translateX(${((j - mid) * .42 * (1 - easeOut(k))).toFixed(3)}em)` : `translateY(${(.42 * (1 - easeOut(k))).toFixed(3)}em)`
          })
          settled = done && !ctx.Q.has('freeze')
        }
      }
    }
    const tall = rolling && state.mode === 'encore' && !letterOpen && !gallery
    if (tall !== scrim._t) { scrim._t = tall; scrim.classList.toggle('tall', tall) }
    scrim.style.opacity = rolling && state.mode === 'encore' ? 1 : dark
  }

  // ---- end credits: roll over the lower part of the first encore, HUD waits for them
  function credits() {
    if (!rolling || state.mode !== 'encore') return
    if (!rollH) { rollH = reel.offsetHeight; roll._h = roll.offsetHeight }
    const s = state.encore - .8, speed = clamp(roll._h * .19, 44, 74)
    const y = reduced ? 0 : roll._h - s * speed
    if (!reduced) reel.style.transform = `translate3d(0,${y.toFixed(1)}px,0)`
    if (reduced ? s > 12 : y < -rollH - 6) endRoll()
  }
  bus.on('resize', () => { rollH = 0 })

  let hudAt = 0
  function update() {
    const m = state.mode, enc = m === 'encore' && !gallery && !letterOpen, n = clock()
    subtitles(); credits()
    vis(roll, enc && rolling); vis(rollSkip, enc && rolling)
    const h = enc && !rolling
    if (h && !hud._on) hudAt = n
    vis(hud, h); vis(sound, (m === 'show' || enc)); vis(skip, m === 'show')
    const idle = n - wake > (m === 'show' ? 3 : 7)
    root.classList.toggle('idle', idle && !(h && n - hudAt < 12) && !gesture)
    if (h && !hinted && !gesture && n > noteUntil && n - hudAt > 1.4) { hinted = true; say('點天空,放煙火', 7) }
    if (note.classList.contains('on') && (n > noteUntil || !h)) note.classList.remove('on')
  }
  for (const n of [hud, sound, skip, roll, rollSkip]) n.inert = true
  setSound()
  return { update, letter }
}
