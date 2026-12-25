// THE SHOW BIBLE. One bar of 3/4 @180bpm = exactly 1.000 s, so "t" is both seconds and bars.
export const ACT = {
  prologue: 0,    // dark street, lone celesta
  ignite: 8,      // LED trees & neon ignite in a wave running down the street
  boulevard: 24,  // 15 billboards, all of them Wei Yu
  blackout: 72,   // the whole city loses power. one bell.
  drop: 76,       // power back x10, camera rockets up, fireworks
  drones: 84,     // drone show over the giant tree
  landing: 116,   // descend to the plaza, last chord at 124
  end: 128,       // -> encore (free play)
}
// Drone-show formations: [start, id]. Each morph takes ~2 s then holds.
export const FORMATIONS = [[84, 'tree'], [90, 'cat'], [96, 'victory'], [102, 'name'], [109, 'xmas'], [116, 'snowfall']]

// Boards in order of appearance. dur in bars. h/copy are printed on / under the board.
export const BOARDS = [
  { id: 'tilt',     src: 'cc46264b', dur: 4, copy: '構圖歪了，人沒有。', sub: '毛帽貓 首席推薦' },
  { id: 'dogs',     src: 'bd78b9ba', dur: 4, copy: '笑得比後面兩隻都開心。', sub: '臘腸狗 表示服氣' },
  { id: 'street',   src: 'b69351fa', dur: 4, copy: '只是路過，整條街變伸展台。', sub: '首爾 限定上映' },
  { id: 'bbq',      src: 'e1af10ba', dur: 4, copy: '一片醃蘿蔔，也能拍成廣告。', sub: '本片沒有浪費任何小菜' },
  { id: 'river',    src: '951e08f2', dur: 4, copy: '今晚的河景，負責當背景。', sub: '蛋糕 特別演出' },
  { id: 'shopping', src: 'f6e1f434', dur: 2, copy: '逛街是一種有氧運動。', sub: '紅色那袋 本日戰利品' },
  { id: 'pika',     src: 'fd1691f5', dur: 2, copy: '左下角那位，不要搶鏡。', sub: '皮卡丘 友情客串' },
  { id: 'midosuji', src: '38237c55', dur: 4, copy: '整條街都亮了，因為你回頭。', sub: '大阪 御堂筋' },
  { id: 'owl',      src: 'fbbaada3', dur: 4, copy: '魔法學校的信，你決定親自來拿。', sub: '貓頭鷹郵局 營業中' },
  { id: 'mario',    src: '1dc584b9', dur: 4, copy: '正在思考，先頂哪一塊問號磚。', sub: '全世界都在等你' },
  { id: 'bowser',   src: '24c082f2', dur: 2, copy: '前面這隻比較兇。', sub: '庫巴 甘拜下風' },
  { id: 'menu',     src: '40d7d7f3', dur: 2, copy: '菜還沒上，主角先到。', sub: '今日招牌', landscape: true },
  { id: 'selfie',   src: '490c2107', dur: 2, copy: '最亮的看板，在鏡頭前面。', sub: '道頓堀 實況轉播' },
  { id: 'wink',     src: 'efff9691', dur: 2, copy: '糊成這樣還好看，合理嗎？', sub: '攝影師手震 謹此致歉' },
  { id: 'glico',    src: 'ebf64dbc', dur: 4, copy: '跑跑人請假，今天由你代班。', sub: '道頓堀 年度壓軸' },
]
{ let t = ACT.boulevard; for (const b of BOARDS) { b.t0 = t; t += b.dur; b.t1 = t } }

// Subtitles (DOM, by ui.js): [in, out, text]
export const LINES = [
  [1.2, 3.4, '今晚，這條街不賣任何東西。'],
  [3.8, 6.0, '我們只是把整座城市的看板，'],
  [6.2, 8.4, '全部租了下來。'],
  [17, 21, '主演：Wei Yu'],
  [72.5, 73.8, '等等。'],
  [74.2, 75.8, '還沒完。'],
  [119, 123.5, '聖誕快樂，Wei Yu。'],
]
export const CREDITS = [
  ['領銜主演', 'Wei Yu'],
  ['友情客串', '庫巴、兩隻臘腸狗、一整間貓頭鷹'],
  ['動作指導', '皮卡丘（左下角那位）'],
  ['造型', '毛茸茸外套、貓貓毛帽'],
  ['燈光', '御堂筋的行道樹'],
  ['美術', '寫滿名字的烤肉店牆壁'],
  ['場地', '大阪、首爾、一個有河的晚上'],
  ['請假', '道頓堀的跑跑人'],
  ['音樂', 'M. Leontovych〈Shchedryk〉\n英國民謠〈We Wish You a Merry Christmas〉'],
]
export const LETTER = {
  to: 'Wei Yu：',
  body: [
    '聖誕快樂。',
    '本來只想寫張卡片，寫到一半覺得一張紙裝不下你，就順手蓋了一座城市。',
    '翻照片的時候發現，你總是站在別人的看板前面：大阪的、首爾的、河邊的。每一次，看板都輸。所以今年換它們演你。',
    '希望新的一年，你走到哪裡，哪裡就亮燈；想吃的都有位子，想去的都買得到票，拍照的人手都不會抖。',
    '燈會一直開著，想回來隨時都可以再看一次。',
  ],
  sign: '', // ?from=名字 in the URL fills this in
}

// ---- shared envelopes -------------------------------------------------------
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const lerp = (a, b, k) => a + (b - a) * k
export const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k) }
export const easeInOut = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2
export const easeOut = k => 1 - Math.pow(1 - k, 4)

/** city power 0..~1.25. Dark -> on -> blackout (72-76) -> surge */
export function power(t) {
  if (t < ACT.ignite) return 0.05
  if (t < ACT.blackout) return smooth(8, 12, t)
  if (t < ACT.blackout + .5) { const k = (t - ACT.blackout) / .5; return Math.max(0, (1 - k)) * (Math.sin(k * 60) > 0 ? 1 : .15) }
  if (t < ACT.drop) return 0
  return 1 + .35 * Math.exp(-(t - ACT.drop) * .8)
}
/** z of the ignition front: things with z > front are lit. Runs 10 -> -400 during act 2 */
export function igniteFront(t) {
  if (t < ACT.ignite) return 20
  return 10 - 420 * Math.pow(clamp((t - ACT.ignite) / 14), 1.6)
}
/** white flash used by post */
export const flash = t => (t >= ACT.drop ? Math.exp(-(t - ACT.drop) * 11) : 0) + (t >= 124 ? .35 * Math.exp(-(t - 124) * 2) : 0)
