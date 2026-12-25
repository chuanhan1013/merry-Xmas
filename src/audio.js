// AUDIO. Offline-rendered score (tools/music) + sfx sprite, played through WebAudio. Owns the show clock.
// Every file starts with a 2-sample click inside a silent lead-in; we find it after decoding, so whatever encoder
// priming a browser keeps or strips, bar 0 always lands at LEAD seconds after the click. The click is never played.
import { ACT } from './show.js'

const CLICK = .1, LEAD = .4          // click position and start of music in the encoded files (tools/music/encode.py)
const SHOW_LEN = 130.5, LOOP_LEN = 48
// sprite map: [start, duration] seconds after LEAD; arrays = variants
const SPRITE = /*SPRITE*/{tear:[[0.0,1.0]],foil:[[1.1,1.5]],whoosh:[[2.7,1.0],[3.8,1.2]],boom:[[5.1,2.4],[7.6,2.4],[10.1,2.4]],crackle:[[12.6,1.8],[14.5,1.8]],sparkle:[[16.4,1.5],[18.0,1.5]],click:[[19.6,0.12]],shutter:[[19.8,0.4]],bell:[[20.3,2.8],[23.2,2.6]],powerdown:[[25.9,1.9]]}/*END*/

const perf = () => performance.now() / 1000
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))

export async function create(ctx) {
  const AC = window.AudioContext || window.webkitAudioContext
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext
  if (!AC) return null
  const dir = ctx.base + 'audio/'
  let ac = null, out, mus, fxBus, an, anBuf
  let muted = false, unlocked = false, hidden = false

  // ---- files: fetch + decode during the lobby. Decoding on an OfflineAudioContext needs no gesture. ------------
  const aac = document.createElement('audio').canPlayType('audio/mp4; codecs="mp4a.40.2"')
  const exts = aac ? ['m4a', 'mp3'] : ['mp3', 'm4a']
  const decode = data => new Promise((ok, no) => {
    const c = OAC ? new OAC(2, 1, 44100) : ac
    if (!c) return no(new Error('no decoder'))
    const p = c.decodeAudioData(data, ok, no); p?.then?.(ok, no) // callback form for old Safari
  })
  function findClick(buf) {
    const d = buf.getChannelData(0), n = Math.min(d.length, Math.floor(buf.sampleRate * .3)); let m = 0, k = -1
    for (let i = 0; i < n; i++) { const a = Math.abs(d[i]); if (a > m) { m = a; k = i } }
    return m > .05 ? k / buf.sampleRate : CLICK
  }
  async function load(name) {
    let err
    for (const ext of exts) for (let tries = 0; tries < 2; tries++) try {
      const r = await fetch(`${dir}${name}.${ext}`); if (!r.ok) throw new Error(r.status + ' ' + name + '.' + ext)
      const buf = await decode(await r.arrayBuffer())
      return { buf, zero: findClick(buf) + (LEAD - CLICK), ext }
    } catch (e) { err = e; if (!(e instanceof TypeError)) break } // retry only network errors
    console.warn('[audio]', name, err); return null
  }
  const files = {}
  const get = name => files[name] ||= load(name).then(f => { api.ready[name] = !!f; got[name] = f; if (!f) delete files[name]; kick(); return f })
  const got = {}

  // ---- graph ------------------------------------------------------------------------------------------------------
  function ensure() {
    if (ac) return
    try { ac = new AC({ latencyHint: 'interactive' }) } catch { ac = new AC() }
    out = ac.createGain(); out.gain.value = muted ? 0 : 1; out.connect(ac.destination)
    mus = ac.createGain(); mus.connect(out)
    an = ac.createAnalyser(); an.fftSize = 512; anBuf = new Float32Array(an.fftSize); mus.connect(an)
    const c = ac.createDynamicsCompressor(); c.threshold.value = -8; c.ratio.value = 8; c.attack.value = .002; c.release.value = .15
    fxBus = ac.createGain(); fxBus.gain.value = .8; fxBus.connect(c); c.connect(out); fxBus.connect(an)
    ac.addEventListener?.('statechange', kick)
  }
  const running = () => ac && ac.state === 'running'

  // ---- one timeline for show + encore. It always runs once started; audio (when audible) disciplines it. ----------
  const tl = { on: false, t0: 0, last: 0, at: 0, frozen: null }   // position = perf() - t0
  let lat = 0
  function latency() { // Safari lacks outputLatency on older versions; bluetooth can report 150+ ms
    const l = clamp(ac.outputLatency || ac.baseLatency || 0, 0, .4); lat += (l - lat) * (lat ? .05 : 1); return lat
  }
  function pos() {
    const n = perf()
    if (!tl.on) return null
    if (tl.frozen != null) return tl.frozen
    if (voice && running()) {
      const heard = voice.p0 + (ac.currentTime - voice.c0) - latency()
      if (ac.currentTime > voice.c0) {
        const err = heard - (n - tl.t0), dt = clamp(n - tl.at, 0, .1)
        if (Math.abs(err) > .25) rejoin()                          // audio was interrupted (call, device change): restart it at the picture
        else tl.t0 -= err * (1 - Math.exp(-dt * 3))                // currentTime moves in steps: slew smoothly
      }
    }
    tl.at = n
    const p = n - tl.t0
    return tl.last = Math.max(p, tl.last)                            // never run backwards
  }
  let rj = 0
  const rejoin = () => { if (!rj) rj = setTimeout(() => { rj = 0; kick() }, 0) }
  const set = p => { tl.on = true; tl.t0 = perf() - p; tl.last = Math.max(0, p); tl.at = perf(); tl.frozen = null }

  // ---- voices -----------------------------------------------------------------------------------------------------
  let voice = null, voices = [], want = null // want: 'show' | 'loop'
  function fade(v, sec) {
    if (!v || v.dead) return; v.dead = true
    const g = v.g.gain, t = ac.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + sec)
    try { v.src.stop(t + sec + .05) } catch {}
  }
  function start(kind, p, fadeIn) {
    const f = got[kind === 'loop' ? 'loop' : 'show']; if (!f) return false
    const src = ac.createBufferSource(), g = ac.createGain(); src.buffer = f.buf; src.connect(g); g.connect(mus)
    // sound leaves the speaker `lat` after the graph: at the very start delay the clock by that (keep the first note whole),
    // anywhere else start the audio early by the same amount
    const c0 = ac.currentTime + .03; lat = 0; latency(); let p0 = p + .03 + lat, off
    if (kind === 'show' && p < .1) { p0 = 0; tl.t0 = perf() + .03 + lat; tl.last = 0 }
    if (kind === 'loop') { src.loop = true; src.loopStart = f.zero; src.loopEnd = f.zero + LOOP_LEN; off = (((p0 - ACT.end) % LOOP_LEN) + LOOP_LEN) % LOOP_LEN }
    else { off = p0; if (off > SHOW_LEN) return true }
    g.gain.setValueAtTime(fadeIn ? 0 : 1, c0); if (fadeIn) g.gain.linearRampToValueAtTime(1, c0 + fadeIn)
    src.start(c0, f.zero + off)
    const v = { kind, src, g, c0, p0 }; voices.push(v); src.onended = () => { v.ended = true; voices = voices.filter(x => x !== v); g.disconnect() }
    voice = v; return true
  }
  /** make reality match `want`: called whenever a buffer lands, the context changes state, or the mode changes */
  function kick() {
    if (!want || !tl.on || tl.frozen != null || !running()) return
    const p = pos()
    if (voice && voice.kind === want && !voice.dead && !voice.ended) {
      const real = voice.p0 + ac.currentTime - voice.c0 - lat
      if (Math.abs(real - p) < .12) return
      fade(voice, .05); voice = null
    }
    const old = voice
    if (start(want, p, want === 'loop' ? 2.5 : p < .05 ? 0 : .12) && old && !old.dead && old !== voice) fade(old, p < 131 ? 2.6 : 1.2)
  }

  // ---- sfx --------------------------------------------------------------------------------------------------------
  let nfx = 0
  function sfx(name, { gain = 1, rate = 1 } = {}) {
    const f = got.sfx, m = SPRITE[name]; if (!f || !m || !running() || nfx > 14) return
    const [o, d] = m[Math.floor(Math.random() * m.length)]
    const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = f.buf; s.playbackRate.value = rate; g.gain.value = gain; s.connect(g); g.connect(fxBus)
    s.start(0, f.zero + o, d); nfx++; s.onended = () => { nfx--; g.disconnect() }
  }

  const resumeCtx = () => { if (ac && !running() && ac.state !== 'closed' && !hidden) try { ac.resume()?.catch?.(() => {}) } catch {} }
  // iOS may refuse resume() outside a gesture (after a call, Siri, app switch): any later touch brings sound back in sync
  for (const e of ['pointerdown', 'touchend', 'keydown']) addEventListener(e, () => { if (unlocked || want) resumeCtx() }, { passive: true, capture: true })

  const api = {
    ready: {},
    /** call synchronously inside the user gesture */
    unlock() {
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback' } catch {} // ignore the ringer switch
      ensure(); unlocked = true; resumeCtx()
      try { const s = ac.createBufferSource(); s.buffer = ac.createBuffer(1, 1, 22050); s.connect(ac.destination); s.start(0) } catch {}
      get('show'); get('sfx')
    },
    playShow(from = 0) {
      ensure(); resumeCtx()
      for (const v of voices) fade(v, .08)
      voice = null; want = 'show'; set(from); get('show'); get('loop'); kick()
    },
    /** show time in s as heard right now. null before the show; free-runs smoothly if audio is late, blocked or missing */
    showTime() { return tl.on ? pos() : null },
    encoreTime() { return want === 'loop' && tl.on ? Math.max(0, pos() - ACT.end) : null },
    sfx,
    get muted() { return muted },
    set muted(v) { muted = !!v; if (ac) { const t = ac.currentTime; out.gain.cancelScheduledValues(t); out.gain.setTargetAtTime(muted ? 0 : 1, t, .03) } },
    suspend() { // page hidden: freeze the timeline together with the audio clock
      if (hidden) return; hidden = true
      if (tl.on) tl.frozen = pos()
      if (ac && ac.state === 'running') try { ac.suspend()?.catch?.(() => {}) } catch {}
    },
    resume() {
      if (!hidden) return; hidden = false
      const go = () => { if (tl.frozen != null) { const p = tl.frozen; set(p) } kick() }
      if (!ac || !unlocked && !want) return go()
      let done = false; const once = () => { if (!done && !hidden) { done = true; go() } }
      try { ac.resume()?.then?.(once, once) } catch {}
      setTimeout(once, 400) // resume refused: carry on silently, a touch will rejoin
    },
    level() {
      if (!an || !running()) return 0
      an.getFloatTimeDomainData ? an.getFloatTimeDomainData(anBuf) : anBuf.fill(0)
      let s = 0; for (let i = 0; i < anBuf.length; i++) s += anBuf[i] * anBuf[i]
      return clamp(Math.sqrt(s / anBuf.length) * 2.6, 0, 1)
    },
    _file: n => got[n],
    _debug: () => ({ state: ac?.state, lat, want, voice: voice && { kind: voice.kind, p0: voice.p0, c0: voice.c0 }, now: ac?.currentTime, ready: { ...api.ready }, ext: got.show?.ext, zero: got.show?.zero, zeroLoop: got.loop?.zero }),
  }
  ctx.audio = api

  ctx.bus.on('mode', m => {
    if (m === 'encore') {
      if (!ac && !unlocked) return               // frozen screenshots etc.: stay silent
      const p = pos(); get('loop')
      if (p == null || p < ACT.end - .5 || p > ACT.end + 4) { for (const v of voices) fade(v, 1.2); voice = null; set(ACT.end) } // skipped ahead
      want = 'loop'; kick()
    } else if (m === 'lobby') { want = null; tl.on = false; if (ac) for (const v of voices) fade(v, .6); voice = null }
  })

  get('show').then(() => get('sfx')).then(() => get('loop')) // in order of need; the lobby gives us a few seconds
  return {}
}
