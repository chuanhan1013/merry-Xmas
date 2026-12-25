# 今晚，整座城市的看板都是你

一張有點太誇張的電子聖誕卡：128 秒、對拍的即時 3D 秀，加上可以一直玩的安可。

- 網站：`docs/`（GitHub Pages，由 `npm run build` 產生）
- 開發：`npm i && npm run dev`，改完文案先跑 `npm run fonts` 再 `npm run build`
- 文案、時間軸：`src/show.js`；空間與鏡頭：`src/layout.js`；引擎：`src/main.js`
- 署名：網址加 `?from=名字`，信末會出現「名字 敬上」

## 素材與授權
- 程式：three.js (MIT)、MediaPipe Tasks Vision (Apache-2.0，已移除用量回報)
- 字型：Bungee、Dela Gothic One、LXGW WenKai TC、圓體中文字型 (皆 OFL，見 `public/fonts`)
- 音樂：重新編曲自 M. Leontovych〈Shchedryk〉與英國民謠〈We Wish You a Merry Christmas〉(公有領域)；取樣 VSCO 2 CE、VCSL (CC0)、MuseScore General (MIT)
- 照片版權屬原拍攝者，請勿轉用
