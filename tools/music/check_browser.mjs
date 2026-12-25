// node tools/music/check_browser.mjs [outdir]   headless Chromium test of src/audio.js: decode sync, clock, late join, suspend, encore, replay
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')
import fs from 'node:fs'
const out = process.argv[2] || '.'
fs.mkdirSync('/tmp/shotlock', { recursive: true })
let lock; for (;;) { for (const n of [0, 1]) { const p = '/tmp/shotlock/' + n; try { const pid = +fs.readFileSync(p, 'utf8'); try { process.kill(pid, 0) } catch { fs.unlinkSync(p) } } catch {} try { fs.writeFileSync(p, String(process.pid), { flag: 'wx' }); lock = p; break } catch {} } if (lock) break; await new Promise(r => setTimeout(r, 700)) }
process.on('exit', () => { try { fs.unlinkSync(lock) } catch {} })
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }) // autoplay policy ON: needs a real click
const boot = async (delay = 0) => {
  const p = await b.newPage({ viewport: { width: 200, height: 300 } }); p.on('pageerror', e => console.log('[pageerror]', e.message)); p.on('console', m => /audio/i.test(m.text()) && console.log('[c]', m.text()))
  await p.addInitScript(() => { const A = AudioContext; window.AudioContext = class extends A { constructor(o) { super(o); window.__ac = this } } })
  if (delay) await p.route(/audio\/show\./, async r => { await new Promise(k => setTimeout(k, delay)); r.continue().catch(() => {}) })
  await p.goto('http://127.0.0.1:5173/?only=audio&q=low&dpr=.3'); await p.waitForFunction('window.__ctx?.audio && window.__ready', null, { timeout: 60000 })
  await p.evaluate(() => { window.track = async (sec) => { const a = [], t0 = performance.now(); let prev = -1, back = 0; while (performance.now() - t0 < sec * 1000) { const t = __ctx.audio.showTime(), d = __ctx.audio._debug(), n = performance.now() / 1000; if (t < prev) back++; prev = t; a.push([n, t, d.voice ? d.voice.p0 + d.now - d.voice.c0 - d.lat : null]); await new Promise(r => setTimeout(r, 7)) }
      const off = a.map(x => x[1] - x[0]); const m = off.reduce((s, v) => s + v) / off.length; const err = a.filter(x => x[2] != null).map(x => (x[1] - x[2]) * 1000); return { n: a.length, back, from: a[0][1], to: a.at(-1)[1], jitterMs: Math.max(...off.map(v => Math.abs(v - m))) * 1000, audioErrMs: err.length ? [Math.min(...err), err.reduce((s, v) => s + v) / err.length, Math.max(...err)] : null } }
    document.body.addEventListener('click', () => { __ctx.audio.unlock(); __ctx.startShow(window.from || 0) }) })
  return p
}
const J = o => JSON.stringify(o, (k, v) => typeof v === 'number' ? +v.toFixed(4) : v)
let p = await boot()
console.log('before gesture', J(await p.evaluate(() => ({ t: __ctx.audio.showTime(), e: __ctx.audio.encoreTime(), l: __ctx.audio.level() }))))
await p.waitForFunction(() => __ctx.audio.ready.loop && __ctx.audio.ready.show, null, { timeout: 60000 })
console.log('decoded', J(await p.evaluate(() => __ctx.audio._debug())))
for (const [n, t] of [['show', 24], ['show', 120], ['loop', 40]]) { const a = await p.evaluate(([n, t]) => { const f = __ctx.audio._file(n), i = Math.round((f.zero + t) * f.buf.sampleRate); return [...f.buf.getChannelData(0).slice(i, i + 22050)] }, [n, t]); fs.writeFileSync(`${out}/br_${n}_${t}.json`, JSON.stringify(a)) }
await p.click('body', { position: { x: 5, y: 5 }, force: true })
console.log('play', J(await p.evaluate(() => track(4)))); console.log(J(await p.evaluate(() => [__ctx.audio._debug(), __ctx.audio.level(), __ctx.state.t, __ctx.audio.showTime()])))
console.log('sfx', J(await p.evaluate(async () => { const r = {}; for (const n of ['tear', 'foil', 'whoosh', 'boom', 'crackle', 'sparkle', 'click', 'shutter', 'bell', 'powerdown']) { __ctx.audio.sfx(n, { gain: 1, rate: 1 }); await new Promise(k => setTimeout(k, 90)); r[n] = __ctx.audio.level() } return r })))
console.log('hide 1.5 s', J(await p.evaluate(async () => { const a = __ctx.audio, t = a.showTime(); a.suspend(); await new Promise(r => setTimeout(r, 1500)); const u = a.showTime(); a.resume(); await new Promise(r => setTimeout(r, 60)); return { t, u, after: a.showTime() } })), J(await p.evaluate(() => track(2))))
console.log('interrupted 1.2 s by the OS', J(await p.evaluate(async () => { const t = __ctx.audio.showTime(); await __ac.suspend(); await new Promise(r => setTimeout(r, 1200)); const u = __ctx.audio.showTime(); await __ac.resume(); await new Promise(r => setTimeout(r, 200)); return { t, u, after: __ctx.audio.showTime() } })), J(await p.evaluate(() => track(1.5))))
console.log('mute', J(await p.evaluate(async () => { const a = __ctx.audio; a.muted = true; const t = a.showTime(); await new Promise(r => setTimeout(r, 500)); const d = a.showTime() - t; a.muted = false; return { d, m: a.muted } })))
await p.evaluate(() => { window.from = 126.5 }); await p.click('body', { position: { x: 5, y: 5 }, force: true })
console.log('replay from 126.5', J(await p.evaluate(() => track(1)))); await p.waitForTimeout(3500)
console.log('encore', J(await p.evaluate(() => [__ctx.state.mode, __ctx.audio.encoreTime(), __ctx.audio._debug(), __ctx.audio.level()])), J(await p.evaluate(() => track(3))))
await p.evaluate(() => { window.from = 0 }); await p.click('body', { position: { x: 5, y: 5 }, force: true }); console.log('replay', J(await p.evaluate(() => track(2))), J(await p.evaluate(() => __ctx.audio._debug())))
await p.evaluate(() => __ctx.startEncore()); await p.waitForTimeout(500); console.log('skip to encore', J(await p.evaluate(() => [__ctx.audio.encoreTime(), __ctx.audio._debug().voice])))
await p.close(); p = await boot(6000)
await p.click('body', { position: { x: 5, y: 5 }, force: true }); console.log('late file: free run', J(await p.evaluate(() => track(3)))); await p.waitForFunction(() => __ctx.audio._debug().voice, null, { timeout: 60000 }); console.log('late join', J(await p.evaluate(() => track(3))), J(await p.evaluate(() => __ctx.audio._debug())))
await b.close()
