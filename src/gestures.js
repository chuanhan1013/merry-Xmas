// 「手勢魔法」: on-device hand gestures. Camera -> self-hosted MediaPipe (patched, no telemetry) -> bus 'gesture' / 'tap'.
const CSS = `
.gal-cam{position:fixed;z-index:70;right:calc(14px + env(safe-area-inset-right));top:calc(14px + env(safe-area-inset-top));width:176px;box-sizing:border-box;padding:8px;background:#07051a;border:2px solid #2a1f6b;border-radius:4px;color:#f3e6d6;font:14px/1.45 Round,"PingFang TC","Noto Sans TC",sans-serif;box-shadow:0 0 0 2px #04030f;opacity:0;transform:translateY(-10px);transition:opacity .3s,transform .3s;pointer-events:none}
.gal-cam.gal-in{opacity:1;transform:none;pointer-events:auto}
.gal-on .gal-cam{right:auto;left:calc(14px + env(safe-area-inset-left))}
.gal-cam canvas{display:block;width:100%;aspect-ratio:4/3;background:#04030f}
.gal-cam ul{list-style:none;margin:8px 0 0;padding:0}
.gal-cam li{display:flex;gap:7px;align-items:baseline;padding:2px 4px;color:#bdb0e6;transition:background .5s,color .5s}
.gal-cam li b{font-weight:400;color:#ffd9a0;flex:none;min-width:3em}
.gal-cam li.gal-hot{background:#ff2a2a;color:#fff;transition:none}.gal-cam li.gal-hot b{color:#fff}
.gal-cam p{margin:6px 4px 0;font-size:12px;line-height:1.5;color:#a99fd0}
.gal-cam .gal-msg{color:#ffd9a0;font-size:14px}
.gal-cam button{width:100%;min-height:44px;margin-top:8px;border:0;border-radius:3px;background:#f3e6d6;color:#0a0618;font:inherit;cursor:pointer}
.gal-cam button:focus-visible{outline:3px solid #35c8ff;outline-offset:2px}
.gal-cam [hidden]{display:none}
@media(max-height:520px){.gal-cam{width:300px;display:grid;grid-template-columns:128px 1fr;column-gap:8px}.gal-cam canvas{grid-row:1/4}.gal-cam ul{margin:0}.gal-cam button{margin-top:4px}}
@media(min-width:900px) and (min-height:521px){.gal-cam{width:236px;font-size:15px}}
`
const COLS = 44, ROWS = 33, CELL = 7
const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]]
const NEED = 3, COOL = 1200, EVERY = 1000 / 15
// a held pose: V keeps firing, the others act once until the hand changes
const REPEAT = { Victory: 1700, Pointing_Up: 1200, Open_Palm: Infinity, Closed_Fist: Infinity }
const TEXT = {
  cam: '請允許使用鏡頭,魔法才看得到你的手。', load: '正在喚醒魔法', ready: '準備好了,對鏡頭比個手勢。',
  denied: '鏡頭沒有開。想玩的話,到瀏覽器設定允許鏡頭,再按一次。', none: '這台裝置找不到鏡頭,手勢魔法先休息。', busy: '鏡頭正被別的程式用著,關掉它再試一次。',
  app: '這裡的瀏覽器打不開鏡頭。請改用 Safari 或 Chrome 開啟。', old: '這個瀏覽器版本比較舊,施展不了手勢魔法。', fail: '魔法沒有載入成功。檢查網路,再按一次試試。',
}
const simd = () => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])) } catch { return false } }
const inApp = () => /\bLine\/|FBAN|FBAV|Instagram|MicroMessenger/i.test(navigator.userAgent)

export function register(ctx) {
  const { bus } = ctx; let run = null, ui = null, cache = null
  const status = s => bus.emit('gesture:status', s)
  bus.on('gesture:start', start).on('gesture:stop', stop); addEventListener('pagehide', stop)
  const abs = f => new URL(`${ctx.base}mediapipe/${f}`, document.baseURI).href

  function panel() {
    if (ui) return ui
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st)
    const e = document.createElement('section'); e.className = 'gal-cam'; e.setAttribute('aria-label', '手勢魔法')
    e.innerHTML = `<canvas width="${COLS * CELL}" height="${ROWS * CELL}" aria-hidden="true"></canvas>
<ul><li data-g="Victory"><b>比 V</b>滿天煙火</li><li data-g="Open_Palm"><b>張開手</b>無人機散開</li><li data-g="Closed_Fist"><b>握拳</b>換下一個隊形</li><li data-g="Pointing_Up"><b>食指</b>指哪炸哪</li></ul>
<p class="gal-msg" hidden></p><p class="gal-priv">畫面只在你的手機裡處理,不會上傳</p><button type="button">收起鏡頭</button>`
    document.body.append(e); const cv = e.querySelector('canvas'), g = cv.getContext('2d')
    const lo = document.createElement('canvas'); lo.width = COLS; lo.height = ROWS; const lg = lo.getContext('2d', { willReadFrequently: true })
    const mask = document.createElement('canvas'); mask.width = cv.width; mask.height = cv.height; const mg = mask.getContext('2d'); mg.fillStyle = '#fff'; mg.beginPath()
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { mg.moveTo((x + 1) * CELL, (y + .5) * CELL); mg.arc((x + .5) * CELL, (y + .5) * CELL, CELL * .41, 0, 7) } mg.fill()
    e.querySelector('button').onclick = () => bus.emit('gesture:stop')
    return ui = { e, g, lo, lg, mask, cv, msg: e.querySelector('.gal-msg'), ul: e.querySelector('ul'), priv: e.querySelector('.gal-priv'), btn: e.querySelector('button'), li: Object.fromEntries([...e.querySelectorAll('li')].map(l => [l.dataset.g, l])) }
  }
  const put = () => { const { g, lo, mask, cv } = ui; g.globalCompositeOperation = 'copy'; g.imageSmoothingEnabled = false; g.drawImage(lo, 0, 0, cv.width, cv.height); g.globalCompositeOperation = 'destination-in'; g.drawImage(mask, 0, 0); g.globalCompositeOperation = 'source-over' }
  function bar(p) { const { lg } = ui; lg.fillStyle = '#0c0830'; lg.fillRect(0, 0, COLS, ROWS); lg.fillStyle = '#2b2bff'; lg.fillRect(4, 15, COLS - 8, 3); lg.fillStyle = '#ffd9a0'; lg.fillRect(4, 15, Math.round((COLS - 8) * p), 3); put() }
  /** camera -> violet/cyan LED dots, mirrored like a mirror; the hand skeleton burns red-hot on top */
  function dots(video, hand) {
    const { lg } = ui, vw = video.videoWidth || 4, vh = video.videoHeight || 3, s = Math.min(vw / COLS, vh / ROWS), sw = COLS * s, sh = ROWS * s, sx = (vw - sw) / 2, sy = (vh - sh) / 2
    lg.save(); lg.translate(COLS, 0); lg.scale(-1, 1); lg.imageSmoothingEnabled = true; lg.drawImage(video, sx, sy, sw, sh, 0, 0, COLS, ROWS); lg.restore()
    const im = lg.getImageData(0, 0, COLS, ROWS), d = im.data
    for (let i = 0; i < d.length; i += 4) { const l = Math.pow((d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) / 255, 1.25), q = Math.round(l * 6) / 6; d[i] = 14 + q * q * 175; d[i + 1] = 9 + q * q * 165; d[i + 2] = 42 + q * 213 }
    lg.putImageData(im, 0, 0)
    if (hand) { const X = p => ((1 - p.x) * vw - sx) / s, Y = p => (p.y * vh - sy) / s; lg.fillStyle = '#ff3a2a'
      for (const [a, b] of BONES) { const x0 = X(hand[a]), y0 = Y(hand[a]), x1 = X(hand[b]), y1 = Y(hand[b]), n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) || 1; for (let i = 0; i <= n; i++) lg.fillRect(Math.floor(x0 + (x1 - x0) * i / n), Math.floor(y0 + (y1 - y0) * i / n), 1, 1) }
      lg.fillStyle = '#ffe9b0'; for (const t of [4, 8, 12, 16, 20]) lg.fillRect(Math.floor(X(hand[t])), Math.floor(Y(hand[t])), 1, 1) }
    put()
  }
  function fail(key) {
    stop(); bus.emit('gesture:stop'); status(TEXT[key]); const u = panel(), line = /\bLine\//i.test(navigator.userAgent)
    if (key !== 'app') return
    u.cv.hidden = u.ul.hidden = u.priv.hidden = true; u.msg.hidden = false; u.msg.textContent = TEXT.app; u.btn.textContent = line ? '用瀏覽器開啟' : '知道了'
    u.btn.onclick = () => { u.e.classList.remove('gal-in'); if (line) { const l = new URL(location.href); l.searchParams.set('openExternalBrowser', '1'); location.href = l.href } } // LINE's own switch to Safari / Chrome
    u.e.inert = false; u.e.classList.add('gal-in')
  }
  async function start() {
    if (run) return; const me = run = { live: true, stream: null, video: null, rec: null, raf: 0 }
    if (!navigator.mediaDevices?.getUserMedia) return fail(inApp() || isSecureContext === false ? 'app' : 'old')
    if (!simd()) return fail('old')
    const u = panel(); u.cv.hidden = u.ul.hidden = u.priv.hidden = false; u.msg.hidden = false; u.msg.textContent = TEXT.cam; u.btn.textContent = '收起鏡頭'; u.btn.onclick = () => bus.emit('gesture:stop'); u.e.inert = false; u.e.classList.add('gal-in'); bar(0); status(TEXT.cam)
    const cam = navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 }, frameRate: { ideal: 24, max: 30 } } }) // first thing in the tap
    try { me.stream = await cam } catch (e) { if (me.live) fail(e?.name === 'NotFoundError' || e?.name === 'OverconstrainedError' ? 'none' : e?.name === 'NotReadableError' ? 'busy' : inApp() ? 'app' : 'denied'); return }
    if (!me.live) return kill(me)
    const video = me.video = document.createElement('video'); video.muted = true; video.playsInline = true; video.setAttribute('playsinline', ''); video.srcObject = me.stream; video.style.cssText = 'position:fixed;width:2px;height:2px;left:0;top:0;opacity:0;pointer-events:none'; document.body.append(video)
    me.stream.getVideoTracks()[0]?.addEventListener('ended', () => { if (me.live) bus.emit('gesture:stop') })
    try { await video.play() } catch {}
    try {
      let said = -1; const [V, wasm, model] = await assets(p => { if (!me.live) return; u.msg.textContent = `${TEXT.load} ${Math.round(p * 100)}%`; if (!me.rec && !me.shown) { dots(video, null); u.lg.fillStyle = '#120b3a'; u.lg.fillRect(3, ROWS - 6, COLS - 6, 3); u.lg.fillStyle = '#ffd9a0'; u.lg.fillRect(3, ROWS - 6, Math.round((COLS - 6) * p), 3); put() } const q = Math.floor(p * 4); if (q !== said) { said = q; status(`${TEXT.load} ${Math.round(p * 100)}%`) } })
      if (!me.live) return kill(me)
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
      const make = delegate => V.GestureRecognizer.createFromOptions({ wasmLoaderPath: abs('vision_wasm_internal.js'), wasmBinaryPath: wasm }, { baseOptions: { modelAssetBuffer: new Uint8Array(model), delegate }, runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: .55, minTrackingConfidence: .5, cannedGesturesClassifierOptions: { scoreThreshold: .5 } })
      let rec; try { rec = await make(ios || ctx.Q?.has('cpu') ? 'CPU' : 'GPU') } catch (e) { console.warn('[gestures] GPU delegate unavailable, using CPU', e?.message); rec = await make('CPU') } // iOS: CPU keeps the GPU free for the city
      me.rec = rec; if (!me.live) return kill(me)
    } catch (e) { console.warn('[gestures]', e); if (me.live) fail('fail'); return }
    u.msg.hidden = true; status(TEXT.ready); loop(me)
  }
  /** module + wasm + model, with real download progress; kept for the next start */
  function assets(cb) {
    const files = [['vision_wasm_internal.wasm', 13793926], ['gesture_recognizer.task', 8373440]], got = [0, 0], tot = files[0][1] + files[1][1]
    if (cache) { cb(1); return cache }
    const dl = async ([f], i) => { const r = await fetch(abs(f)); if (!r.ok) throw Error(f + ' ' + r.status); if (!r.body?.getReader) { const b = await r.arrayBuffer(); got[i] = files[i][1]; return [b] }
      const rd = r.body.getReader(), parts = []; let last = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got[i] += value.length; const t = performance.now(); if (t - last > 90) { last = t; cb(Math.min(.99, (got[0] + got[1]) / tot)) } } return parts }
    cache = Promise.all([import('./gallery/vision/tasks-vision.js'), dl(files[0], 0).then(p => URL.createObjectURL(new Blob(p, { type: 'application/wasm' }))), dl(files[1], 1).then(p => new Blob(p).arrayBuffer())])
    cache.catch(() => { cache = null }); return cache
  }
  function loop(me) {
    let next = 0, lastFrame = -1, name = '', count = 0, fired = 0, held = '', gap = EVERY, stamp = 0
    const step = t => {
      if (!me.live) return; me.raf = requestAnimationFrame(step); const v = me.video
      if (t < next || document.hidden || v.readyState < 2 || v.currentTime === lastFrame) return
      next = t + gap - 4; lastFrame = v.currentTime; const a = performance.now(); let r
      try { r = me.rec.recognizeForVideo(v, stamp = Math.max(stamp + 1, a)) } catch (e) { console.warn('[gestures] frame', e?.message); return }
      const cost = performance.now() - a; gap = Math.max(EVERY, Math.min(400, gap * .8 + cost * 3.5 * .2)); me.cost = cost // never take more than about a third of the frame budget
      const hand = r.landmarks?.[0], g = r.gestures?.[0]?.[0], c = g && g.score >= .5 && REPEAT[g.categoryName] ? g.categoryName : ''
      dots(v, hand); if (c === name) count++; else { name = c; count = 1 }
      if (count >= NEED && !c) held = ''
      if (!c || count < NEED || !hand || a - fired < COOL || (held === c && a - fired < REPEAT[c])) return
      fired = a; held = c; const p = c === 'Pointing_Up' ? hand[8] : hand[9], x = (1 - p.x) * 2 - 1, y = 1 - p.y * 2
      for (const k in ui.li) ui.li[k].classList.toggle('gal-hot', k === c); setTimeout(() => ui.li[c].classList.remove('gal-hot'), 650)
      bus.emit('gesture', { type: c, x, y }); if (c === 'Pointing_Up' && ctx.state.cityVisible !== false) bus.emit('tap', { x, y })
    }
    me.raf = requestAnimationFrame(step); bus.emit('gesture:ready')
  }
  function kill(me) { me.live = false; cancelAnimationFrame(me.raf); me.stream?.getTracks().forEach(t => t.stop()); if (me.video) { me.video.pause(); me.video.srcObject = null; me.video.remove() } try { me.rec?.close() } catch {} me.stream = me.video = me.rec = null }
  function stop() { if (!run) return; const me = run; run = null; kill(me); if (ui) { ui.e.classList.remove('gal-in'); ui.e.inert = true } }
  ctx.gestures = { get running() { return !!run?.rec }, get cost() { return run?.cost }, start, stop }
}
