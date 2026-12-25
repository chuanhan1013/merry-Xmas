// Per-board art direction. uv = photo coords, origin top-left. Board-local units: window is ~8.6 x 11.6, +z towards the viewer.
//  k     reveal / gag kind (see shaders.js)
//  tint  signage colour   acc  second colour
//  zoom,cx,cy   crop of the photo on the back wall (cover fit, centred on cx,cy)
//  fg    { s: scale vs. background, a:[u,v] anchor that stays put, d:[dx,dy] offset in units,
//          grow: [t, s2, dx2] later step forward } fgain  exposure of the cut-out (defaults to gain)
//  bars  inner white frame rect [x0,y0,x1,y1] in window units -1..1 (outside ±1 = that bar does not exist)
//  barM  [1,0] = ring: bars = [cx, cy, radius] | [0, angle] = rotated rect
//  over  (rings only; rects put just their bottom bar in front) the ring pass IN FRONT of Wei Yu below this y (window units -1..1), behind above it
//  clip  photo edges where the cut-out is cropped: the layer is pinned flush to the frame there
//  pin   photo v where the cut-out meets a table: stays glued to the picture there
//  pop   how far Wei Yu leans out (units)   D  depth of the box behind the glass  rel  background relief
//  a,b   gag anchor points in photo uv; aFg/bFg = true when the point sits on Wei Yu's layer
export const CFG = {
  tilt:     { k: 0,  tint: '#ffcf8a', acc: '#cdb8f2', bars: [-.86, -.9, .86, .9], over: -.5, clip: 'LB', pop: 1.5, D: 2.2, fg: { s: 1.08, a: [0, .85] }, a: [.82, .06], aFg: 1, b: [.4, .2], bFg: 1 },
  dogs:     { k: 1,  tint: '#8fc4ff', acc: '#ff2a2a', bars: [-.6, -1.4, .74, 1.4], over: -.62, clip: 'B', pop: 1.7, D: 2.0, fg: { s: 1.2, a: [.48, 1], d: [-1.75, 0] }, a: [.535, .47], b: [.835, .5] },
  street:   { k: 2,  tint: '#ffd21f', acc: '#ff5a2a', bars: [-1.4, -.8, 1.4, .56], over: -.7, clip: 'B', pop: 1.8, D: 2.8, fg: { s: 1.95, a: [.56, 1], d: [-.5, 0] }, a: [.96, .42], b: [.55, .53] },
  bbq:      { k: 3,  tint: '#ff8a3c', acc: '#ffd21f', bars: [-.74, -.86, .74, .82], over: -.4, clip: '', pin: .8, rel: .85, pop: 1.5, D: 2.4, fg: { s: 1.12, a: [.55, .8] }, a: [.13, .93], b: [.392, .487], bFg: 1 },
  river:    { k: 4,  tint: '#35c8ff', acc: '#7a3cff', bars: [.12, .24, .8, 0], barM: [1, 0], over: -0.2, clip: 'B', pop: 1.7, D: 2.8, gain: 1.35, fg: { s: 1.42, a: [.5, 1], d: [-.3, 0] }, a: [.5, .22], b: [.68, .87], bFg: 1 },
  shopping: { k: 5,  tint: '#ff2a2a', acc: '#ffd9a0', bars: [-.72, -1.4, .42, 1.4], over: -.75, clip: 'B', pop: 1.7, D: 2.0, fg: { s: 1.44, a: [.2, 1], d: [-.1, 0] }, a: [.15, .86], aFg: 1, b: [.27, .39], bFg: 1 },
  pika:     { k: 6,  tint: '#ffd21f', acc: '#fff3b0', bars: [-.9, -.86, .84, .62], over: -.7, clip: 'LB', pop: 1.8, D: 1.8, fg: { s: 1.33, a: [0, 1] }, a: [.24, .93], aFg: 1, b: [.24, .93], bFg: 1 },
  midosuji: { k: 7,  tint: '#3b46ff', acc: '#35c8ff', bars: [-.86, -.84, .5, .62], over: -.7, clip: 'B', gain: 1.12, fgain: 1.4, pop: 1.8, D: 3.0, fg: { s: 2.08, a: [.46, 1], d: [-.9, -.75] }, a: [.6, .3], b: [.47, .58] },
  owl:      { k: 8,  tint: '#ffb45a', acc: '#f3e6d6', bars: [.12, .34, .8, 0], barM: [1, 0], over: 0.27, clip: 'B', fgain: 1.45, pop: 1.7, D: 2.6, gain: 1.12, fg: { s: 1.64, a: [.36, 1], d: [-.1, 0] }, a: [.82, .5], b: [.45, .49] },
  mario:    { k: 9,  tint: '#4fb4ff', acc: '#ffd21f', bars: [-.8, -.86, .8, .84], over: -.72, clip: 'B', pop: 1.7, D: 3.0, fg: { s: 1.7, a: [.45, 1] }, a: [.2, .3], b: [.8, .3] },
  bowser:   { k: 10, tint: '#b45cff', acc: '#ff7a2a', bars: [-.8, -.84, .8, .84], barM: [0, -.1], over: -.74, clip: 'B', fgain: 1.35, pop: 1.8, D: 2.6, gain: 1.08, fg: { s: 1.55, a: [.54, 1] }, a: [.45, .3], b: [.55, .67] },
  menu:     { k: 11, tint: '#ff6a3c', acc: '#ff9ad0', bars: [-1.4, -.72, 1.4, .5], over: -.3, clip: '', pin: .86, rel: .85, pop: 1.4, D: 2.2, fg: { s: 1.14, a: [.5, .86] }, a: [.46, .06], b: [.5, .5] },
  selfie:   { k: 12, tint: '#ff3a3a', acc: '#35c8ff', bars: [-.8, -.84, .8, .66], barM: [0, .16], over: -.8, clip: 'RB', pop: 2.0, D: 2.6, fg: { s: 1.3, a: [1, 1] }, a: [.43, .41], b: [.43, .41] },
  wink:     { k: 13, tint: '#ffd9a0', acc: '#cdb8f2', bars: [.1, .2, .8, 0], barM: [1, 0], over: 0.05, clip: 'B', pop: 1.6, D: 2.8, gain: 1.25, fg: { s: 1.5, a: [.6, 1] }, a: [.55, .2], b: [.56, .55] },
  glico:    { k: 14, tint: '#ff2f4f', acc: '#35c8ff', bars: [-.74, -.86, .76, .56], over: -.72, clip: 'B', pop: 2.1, D: 3.0, fg: { s: 1.5, a: [.52, 1], d: [-.7, 0], grow: [1.95, 2.12, .1] }, a: [.6, .3], b: [.5, .58] },
}
// copy strip line breaks (comma kept as full-width)
export const SPLIT = {
  dogs: ['笑得比後面兩隻', '都開心。'], shopping: ['逛街是一種', '有氧運動。'], bowser: ['前面這隻', '比較兇。'], wink: ['糊成這樣還好看', '合理嗎\uff1f'],
}
