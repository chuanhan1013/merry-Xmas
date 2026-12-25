# 團隊簡報 / TEAM BRIEF — read fully before writing anything

**What**: an absurdly over-the-top, technically dazzling web Christmas card for one person, **Wei Yu**. Static site on GitHub Pages. Opened mostly on an iPhone (Safari / LINE in-app browser), portrait. Desktop must also look great.

**Concept: 「今晚,整座城市的看板都是你」.** In the photos Wei Yu keeps posing in front of other people's billboards (Dotonbori, Seoul). So this year we rented every billboard in a night city and put Wei Yu on all of them. A 128-second music-synced real-time 3D show, then a free-play encore.
Flow: holographic ADMIT ONE ticket (drag to tear) → dark snowy street → a wave of light ignites the LED trees and neon → fly past 15 giant "naked-eye 3D" LED billboards → total blackout → everything explodes back, rocket above the rooftops, fireworks → 5,000-drone show above a giant tree → land in the plaza → encore: fireworks by tap, letter, photo gallery, hand-gesture magic.

**Tone**: showbiz grandiosity + dry humour + real warmth. Taiwan Traditional Chinese. Address Wei Yu as 「你」; never 她/他, never imply a relationship. No emoji in UI. Use the copy that is in src/show.js; do not invent facts about Wei Yu.

**Art direction** (taken from the photos themselves, NOT generic red/green/gold Christmas, NOT beige editorial):
- Night: `#04030f` black-indigo, `#120b3a` deep violet. Midosuji LED trees: ultramarine `#2b2bff`, violet `#7a3cff`, ice cyan `#35c8ff`.
- Lavender (phone case, bag): `#cdb8f2`. Cream plush coat: `#f3e6d6`. Warm lamp `#ffd9a0`. BBQ-pipe copper `#d9793f`. ONE hot accent, the red shopping bag: `#ff2a2a`. Pikachu yellow `#ffd21f` sparingly.
- Dense, layered, signage-heavy, wet reflections, real light falloff. Saturated light sources on real black. Avoid: flat purple fog everywhere, uniform glow on everything, washed-out bloom, generic particle soup, glassmorphism cards, clip-art shapes.
- Fonts (self-hosted by the UI team, families): `Bungee` (Latin signage), `Dela` (Dela Gothic One, heavy zh/ja display), `Round` (rounded zh UI text), `WenKai` (letter). Before drawing to a canvas: `await document.fonts.load('40px Dela', text)`. All glyphs used must appear literally in src/*.js or index.html (subsetter scans them).

**Code contracts**: READ src/show.js (timeline), src/layout.js (space), src/main.js (engine), src/post.js. Plain JS ES modules + three r188 (`WebGLRenderer`, WebGL2/GLSL). Your module exports `async create(ctx)` → `{ group?, world?:true, update(state)?, exclusive?, active?, scene?, camera? }`.
- `world: true` modules live in the shared scene and are skipped while an exclusive scene (ticket / gallery) is up.
- Everything visible must be a **pure function of `state.t`** (scrubbable: `?t=43&freeze=1`), plus idle motion from `uTime`. No accumulated simulation state for show content. Seeks may jump backwards.
- Share uniform OBJECTS from `ctx.u` (uT,uTime,uBeat,uPower,uIgnite,uFlash,uRes,uPx). Shaders output **linear HDR**; post does tone-map+gamma (don't include tonemapping/colorspace chunks). Bloom threshold ≈ 0.6–1.5 linear: lit bulbs 2–6, sign faces 0.8–1.6, photos ≤ 1.0 so faces never bloom out.
- sRGB hex → use `new THREE.Color('#..')` (already linearised) or textures tagged sRGB.
- Respect lights: brightness × uPower; and in act 2 only if world z > uIgnite (front runs toward −Z), with a flicker as it passes.
- Budgets for `tier` med (iPhone): whole scene ≤ 90 draw calls, ≤ 350k triangles, ≤ 40k additive points; keep additive overdraw low. Use InstancedMesh/merged geometry. low = about half, high = about double. No per-frame allocations. GLSL must compile on ANGLE-Metal / Mali: highp floats, no dynamic sampler indexing, loops with const bounds.
- No runtime network calls to other origins; everything self-hosted.
- bus events: `mode`('lobby'|'show'|'encore') `ready` `progress`(0..1) `resize` `tap`{x,y NDC} `pointerdown/move/up` · `gallery:open`{id?} `gallery:close` · `letter:open` · `gesture:start` `gesture:stop` `gesture:status`(string) `gesture`{type:'Victory'|'Open_Palm'|'Closed_Fist'|'Pointing_Up', x,y NDC}
- audio API (audio.js sets `ctx.audio`): `unlock()` (sync, inside gesture) `playShow(from)` `showTime()` `encoreTime()` `sfx(name, {gain,rate})` names: tear, foil, whoosh, boom, crackle, sparkle, click, shutter, bell, powerdown · `muted` get/set · `suspend/resume` · `level()` 0..1.
- photo assets (photo team): `public/photos/manifest.json` = `{ "<board id>": { "w":px,"h":px, "face":[u,v,r], "box":[u0,v0,u1,v1], "tint":"#hex" } }` (uv origin TOP-left, face r relative to width; box = bounds of Wei Yu). Files per id: `<id>.webp` full photo · `<id>-bg.webp` background with Wei Yu in-painted away · `<id>-fg.webp` RGBA cut-out of Wei Yu, same framing · `<id>-d.webp` lossless 8-bit depth, white=near · `<id>-t.webp` 320px-wide thumb.

**Rules**
- Edit ONLY your own files (listed in your assignment). Shared files (show/layout/main/post/index.html) belong to the director: if you need a change, put it in your final report (exact patch). Do not git commit. Do not npm install into the project without saying so in the report.
- The photos show a real person: never alter face or body, never upload anywhere, never send any name/photo to a web service. Effects are light, depth, framing and LED treatment around an intact photo.
- Dev server already runs at http://127.0.0.1:5173 (no HMR). Don't start or kill others. Screenshot: `node tools/shot.mjs --only city,boards --t 26,30 --size 390x844 --out .shots/<team>-x` (see header for options), contact sheet: `python3 tools/sheet.py out.png 480 files...`, then LOOK at it with the Read tool. This box has 4 cores and software GL shared by 8 people: use `--only` with just your modules, few frames, wrap in `timeout 120`. If a shot takes >60 s your shader is too heavy: fix that.
- Iterate visually: look, criticise harshly as an art director ("would this win Site of the Day, or does it look like a three.js demo?"), improve; at least 4 real rounds. Check 390x844 AND 1440x810.
- Scratch dir: /tmp/claude-0/s/247682014865/scratchpad/<team>.
- Final report ≤ 25 lines: what exists, how verified, known weaknesses, requested patches to shared files. Be honest about anything not verified.
