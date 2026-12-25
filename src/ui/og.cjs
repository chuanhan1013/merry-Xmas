// node src/ui/og.cjs  -> public/og.jpg, public/icon-180.png   (playwright must be resolvable, e.g. NODE_PATH=$(npm root -g))
const { chromium } = require('playwright'), path = require('path'), fs = require('fs'), pub = path.join(__dirname, '../../public/')
;(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 630 } })
  await p.goto('file://' + path.join(__dirname, 'og.html')); await p.waitForFunction('document.title==="done"'); await p.screenshot({ path: pub + 'og.jpg', type: 'jpeg', quality: 86 })
  await p.setViewportSize({ width: 180, height: 180 })
  await p.setContent('<style>body{margin:0;background:#0b0726}svg{display:block;width:180px;height:180px}</style>' + fs.readFileSync(pub + 'icon.svg', 'utf8').replace(/rx="14"/, 'rx="0"')); await p.screenshot({ path: pub + 'icon-180.png' })
  await b.close() })()
