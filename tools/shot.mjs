// node tools/shot.mjs --t 30,36 [--size 390x844] [--only city,boards] [--mode encore|lobby] [--q med] [--out .shots/name] [--eval "js run before capture"] [--wait ms] [--extra "&x=y"]
// Global lock: only 2 browsers at a time on this 4-core box (software GL!).
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')
import fs from 'node:fs'
const a = {}; process.argv.slice(2).forEach((x, i, l) => { if (x.startsWith('--')) a[x.slice(2)] = l[i + 1] })
const [w, h] = (a.size || '390x844').split('x').map(Number), out = a.out || '.shots/s', port = a.port || 5173
fs.mkdirSync(out.replace(/\/[^/]*$/, ''), { recursive: true }); fs.mkdirSync('/tmp/shotlock', { recursive: true })
let lock; for (;;) { for (const n of [0, 1]) { const p = '/tmp/shotlock/' + n; try { const pid = +fs.readFileSync(p, 'utf8'); try { process.kill(pid, 0) } catch { fs.unlinkSync(p) } } catch {} try { fs.writeFileSync(p, String(process.pid), { flag: 'wx' }); lock = p; break } catch {} } if (lock) break; await new Promise(r => setTimeout(r, 700)) }
process.on('exit', () => { try { fs.unlinkSync(lock) } catch {} })
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] })
const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: w < 700, isMobile: w < 700 })
p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader/i.test(m.text())) console.log('[' + m.type() + ']', m.text().slice(0, 1500)) }); p.on('pageerror', e => console.log('[pageerror]', e.message))
const ts = a.t ? a.t.split(',').map(Number) : [null]
const q = new URLSearchParams(); if (a.q) q.set('q', a.q); q.set('dpr', a.dpr || '1'); if (a.only) q.set('only', a.only); if (a.t) { q.set('t', ts[0]); q.set('freeze', '1') } if (a.mode) q.set('mode', a.mode)
await p.goto(`http://127.0.0.1:${port}/?${q}${a.extra || ''}`, { timeout: 90000 })
await p.waitForFunction('window.__ctx', null, { timeout: 15000 }).catch(() => { console.log('ENGINE DID NOT BOOT (syntax error or 500? check /tmp/vite.log)'); process.exit(1) })
await p.waitForFunction('window.__ready', null, { timeout: +(a.ready || 90000) }).catch(() => { console.log('NOT READY in time'); process.exit(1) })
for (const t of ts) {
  if (t != null) await p.evaluate(t => __ctx.seek(t), t)
  if (a.eval) console.log('eval ->', await p.evaluate(a.eval))
  await p.evaluate(() => new Promise(r => { let n = 0; const f = () => ++n > 3 ? r() : requestAnimationFrame(f); f() }))
  if (a.wait) await p.waitForTimeout(+a.wait)
  const f = `${out}${t != null ? '-' + t : ''}.png`; await p.screenshot({ path: f, timeout: 120000 }); console.log(f)
}
if (a.info) console.log(await p.evaluate(() => JSON.stringify(__ctx.renderer.info.render)))
await b.close()
