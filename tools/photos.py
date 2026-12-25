#!/usr/bin/env python3
"""Photo assets for the billboards: public/photos/<id>{,-t,-fg,-bg,-d}.webp + manifest.json (contract in BRIEF.md).

  python3 tools/photos.py matte|crop|depth|alpha|bg|pack [ids...]     (in that order; each step caches in $WORK)

Models (in $WORK/m, all run locally, nothing leaves the machine):
  birefnet.onnx  github.com/danielgatis/rembg  v0.0.0  BiRefNet-portrait-epoch_150.onnx   (MIT)
  dav2s.onnx     github.com/fabio-sim/Depth-Anything-ONNX v2.0.0 depth_anything_v2_vits.onnx (Apache-2.0)
  lama.pt        github.com/Sanster/models add_big_lama big-lama.pt (Apache-2.0; `bg` needs torch)
Needs numpy pillow opencv-python-headless onnxruntime pymatting (+ torch for bg).
Nothing here alters face or body: `TONE` is a global curve on the darkest photos, everything else is matte/depth/inpaint.
"""
import json, os, re, sys, time
import cv2, numpy as np
from PIL import Image, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = ROOT + '/public/photos/'
SRC = os.environ.get('SRC', '/root/.claude/uploads/19af7386-2cb0-5010-b280-b3dc82dd64cf/')
WORK = os.environ.get('WORK', '/tmp/claude-0/s/247682014865/scratchpad/photo') + '/'
W_ = WORK + 'w/'
BOARDS = dict(re.findall(r"id: '(\w+)',\s+src: '(\w+)'", open(ROOT + '/src/show.js').read()))
LONG = 1280

# face = (u, v, r/width), by eye
FACE = dict(tilt=(.405, .215, .08), dogs=(.51, .553, .07), street=(.56, .53, .05), bbq=(.563, .488, .07), river=(.565, .67, .09),
    shopping=(.268, .39, .06), pika=(.35, .385, .14), midosuji=(.472, .58, .045), owl=(.447, .492, .065), mario=(.474, .667, .075),
    bowser=(.534, .677, .055), menu=(.515, .487, .07), selfie=(.427, .412, .13), wink=(.563, .547, .07), glico=(.493, .58, .06))
TINT = dict(tilt='#f0ddb8', dogs='#cfe2f7', street='#ffd84a', bbq='#ff9a5c', river='#4fc3ff', shopping='#ff4a4a', pika='#ffd94d',
    midosuji='#4a5cff', owl='#ffc36b', mario='#6fc4ff', bowser='#c07cff', menu='#ff9d70', selfie='#ff5a4a', wink='#ffd27a', glico='#ff5f7e')
# global shadow lift for the genuinely dark ones: v' = v + k*v*(1-v)^p on luma, hue kept
TONE = dict(river=(.9, 2.2), wink=(.55, 2.2), midosuji=(.9, 2.4), owl=(.7, 2.4))
# second matting pass on this crop (u0,v0,u1,v1): finer hair than the full-frame pass
CROP = dict(dogs=(.12, .40, .80, 1), street=(.28, .42, .84, 1), bbq=(.10, .30, .82, .88), river=(.08, .42, 1, 1), shopping=(0, .24, .62, 1),
    midosuji=(.18, .46, .70, 1), owl=(0, .32, .75, 1), mario=(.08, .47, .80, 1), bowser=(.2, .54, .92, 1), menu=(.2, .2, .82, 1),
    glico=(.22, .46, .84, 1), tilt=(0, 0, .95, .72), wink=(.18, .42, .98, 1))
# hand-drawn corrections, uv polygons: things held that the net dropped / strangers it kept
ADD, CUT = {}, {}
AGREE = ('bbq', 'river')   # crop pass also grabbed a stranger behind: only trust where both passes agree
_loc = lambda pts, u0, v0, u1, v1, w, h=760: [(u0 + x / w * (u1 - u0), v0 + y / h * (v1 - v0)) for x, y in pts]
ADD['bbq'] = [
    _loc([(410, 185), (414, 158), (428, 147), (446, 150), (460, 168), (470, 205), (469, 235), (446, 234), (425, 216)], .2, .4, .5, .65, 684),
    _loc([(462, 178), (449, 180), (398, 246), (330, 336), (236, 440), (256, 450), (334, 352), (420, 236)], .2, .4, .5, .65, 684)]
ADD['river'] = [_loc([(476, 255), (180, 487), (330, 759), (560, 759), (745, 597)], .5, .75, .9, 1, 911)]
ADD['owl'] = [[(0.2402, 0.6336), (0.2396, 0.6193), (0.2418, 0.6122), (0.2504, 0.6081), (0.2599, 0.6002), (0.2631, 0.5971), (0.2726, 0.5974), (0.2790, 0.5950), (0.2885, 0.5990), (0.2949, 0.6062), (0.2955, 0.6110), (0.2901, 0.6145), (0.2790, 0.6169), (0.2647, 0.6153), (0.2583, 0.6193), (0.2551, 0.6277), (0.2631, 0.6241), (0.2790, 0.6210), (0.2860, 0.6224), (0.2895, 0.6312), (0.2854, 0.6396), (0.2784, 0.6515), (0.2599, 0.6503), (0.2472, 0.6455)],
    [(0.1677, 0.7600), (0.1693, 0.7540), (0.1804, 0.7469), (0.1868, 0.7433), (0.1915, 0.7445), (0.1985, 0.7469), (0.1985, 0.7612), (0.1804, 0.7635)],
    [(0.1804, 0.6598), (0.1788, 0.6670), (0.1820, 0.6718), (0.1915, 0.6732), (0.1979, 0.6739), (0.1995, 0.6610)]]
ADD['wink'] = [[(0.8538, 0.9486), (0.8601, 0.9429), (0.8678, 0.9438), (0.8741, 0.9471), (0.9009, 0.9619), (0.9200, 0.9742), (0.9404, 0.9885), (0.9468, 0.9951), (0.9474, 1.0018), (0.9022, 1.0018), (0.8805, 0.9908), (0.8639, 0.9794), (0.8461, 0.9657), (0.8455, 0.9600), (0.8480, 0.9543)],
    [(0.8448, 0.9657), (0.8461, 0.9657), (0.8639, 0.9794), (0.8576, 0.9818), (0.8525, 0.9913), (0.8487, 1.0018), (0.8397, 1.0018)],
    [(0.8767, 0.9200), (0.8818, 0.9200), (0.8780, 0.9324), (0.8729, 0.9448), (0.8659, 0.9443)]]
ADD['bowser'] = [[(0.7795, 0.9173), (0.7917, 0.9179), (0.8018, 0.9240), (0.8049, 0.9335), (0.8031, 0.9430), (0.7942, 0.9383), (0.7830, 0.9335)],
    [(0.7459, 0.9516), (0.7840, 0.9516), (0.7967, 0.9621), (0.8361, 0.9888), (0.8349, 1.0040), (0.8145, 1.0040), (0.7764, 0.9716), (0.7612, 0.9621), (0.7459, 0.9554)]]
ADD['midosuji'] = [[(.527, .963), (.561, .9665), (.561, 1.01), (.529, 1.01)]]
_px = lambda pts, w, h: [(x / w, y / h) for x, y in pts]
CUT['midosuji'] = [
    _px([(1075, 1310), (1097, 1365), (1107, 1420), (1118, 1550), (1138, 1650), (1160, 1700), (1188, 1770), (1207, 1860), (1208, 1950), (1180, 2005), (1150, 2068),
         (1105, 2085), (1065, 2105), (1050, 2150), (1052, 2200), (1130, 2300), (1900, 2300), (1900, 1310)], 1920, 2560),
    _loc([(0, 0), (232, 0), (225, 110), (205, 118), (165, 92), (118, 103), (112, 130), (125, 165), (0, 180)], .26, .75, .62, 1, 820),
    _loc([(20, 280), (125, 280), (118, 360), (108, 425), (88, 425), (72, 440), (75, 465), (20, 465)], .25, .5, .7, 1, 512),
    _loc([(100, 340), (119, 340), (118, 397), (100, 400)], .25, .48, .7, 1, 494)]
CUT['bbq'] = [_loc([(436, 385), (474, 390), (438, 440), (418, 500), (414, 545), (420, 572), (446, 600), (409, 700), (386, 630), (364, 585), (344, 540), (340, 490), (352, 440), (370, 400)], .2, .4, .5, .65, 684)]
CUT['shopping'] = [[(.41, .25), (.41, .36), (.44, .45), (.47, .6), (.6, .6), (.6, .25)]]


def load(i, tone=True):
    """source photo at output size, sRGB float RGB 0..1"""
    im = ImageOps.exif_transpose(Image.open(SRC + BOARDS[i] + '-image.jpg')).convert('RGB')
    im.thumbnail((LONG, LONG), Image.LANCZOS)
    a = np.asarray(im, np.float32) / 255
    if tone and i in TONE:
        k, p = TONE[i]
        l = (a @ np.float32([.299, .587, .114]))[..., None]
        a = np.clip(a * (1 + k * (1 - l) ** p * smooth(.0, .06, l)), 0, 1)
    return a

def smooth(a, b, x):
    k = np.clip((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k)

def poly(W, H, ps, blur=.8):
    m = np.zeros((H, W), np.uint8)
    for p in ps: cv2.fillPoly(m, [np.round(np.array(p) * [W * 16, H * 16]).astype(np.int32)], 255, cv2.LINE_AA, 4)
    return cv2.GaussianBlur(m, (0, 0), blur).astype(np.float32) / 255

def gray(p): return cv2.imread(p, 0).astype(np.float32) / 255
def put(p, a): cv2.imwrite(p, np.round(np.clip(a, 0, 1) * 255).astype(np.uint8))

def session(n):
    import onnxruntime as ort
    o = ort.SessionOptions(); o.intra_op_num_threads = 2; o.enable_cpu_mem_arena = False
    s = ort.InferenceSession(WORK + f'm/{n}.onnx', o, providers=['CPUExecutionProvider'])
    M, D = np.float32([.485, .456, .406]), np.float32([.229, .224, .225])
    def run(im, n):
        x = ((np.asarray(im.resize((n, n), Image.LANCZOS), np.float32) / 255 - M) / D).transpose(2, 0, 1)[None]
        return s.run(None, {s.get_inputs()[0].name: x})[0].squeeze().astype(np.float32)
    return run

def original(i): return ImageOps.exif_transpose(Image.open(SRC + BOARDS[i] + '-image.jpg')).convert('RGB')
def size(i): return load(i, False).shape[1::-1]

def matte(ids):
    run = session('birefnet')
    for i in ids: put(W_ + f'{i}-birefnet.png', cv2.resize(1 / (1 + np.exp(-run(original(i), 1024))), size(i), interpolation=cv2.INTER_CUBIC))

def crop(ids):
    run = session('birefnet')
    for i in ids:
        if i not in CROP: continue
        im, (W, H), b = original(i), size(i), CROP[i]; w, h = im.size
        y = 1 / (1 + np.exp(-run(im.crop((round(b[0] * w), round(b[1] * h), round(b[2] * w), round(b[3] * h))), 1024)))
        x0, y0, x1, y1 = round(b[0] * W), round(b[1] * H), round(b[2] * W), round(b[3] * H)
        o = np.zeros((H, W), np.float32); o[y0:y1, x0:x1] = cv2.resize(y, (x1 - x0, y1 - y0), interpolation=cv2.INTER_AREA)
        put(W_ + f'{i}-crop.png', o)

def depth(ids):
    run = session('dav2s')
    for i in ids:
        im = original(i); np.save(W_ + f'{i}-d.npy', (run(im, 518) + run(ImageOps.mirror(im), 518)[:, ::-1]) / 2)

def alpha(ids):
    """fuse the passes, apply corrections, keep only the component(s) attached to Wei Yu"""
    for i in ids:
        W, H = size(i); a = gray(W_ + f'{i}-birefnet.png')
        if i in CROP and os.path.exists(W_ + f'{i}-crop.png'):
            c, b = gray(W_ + f'{i}-crop.png'), CROP[i]; k = np.zeros((H, W), np.float32); e = 24
            # cross-fade at crop borders that are inside the frame
            k[(0 if b[1] <= 0 else round(b[1] * H) + e):(H if b[3] >= 1 else round(b[3] * H) - e),
              (0 if b[0] <= 0 else round(b[0] * W) + e):(W if b[2] >= 1 else round(b[2] * W) - e)] = 1
            if i in AGREE: c = np.minimum(a, c)
            k = cv2.GaussianBlur(k, (0, 0), e / 3); a = a * (1 - k) + c * k
        a = np.clip((a - .03) / .94, 0, 1)
        if i in CUT: a = a * (1 - poly(W, H, CUT[i], 1.2))
        if i in ADD: a = np.maximum(a, poly(W, H, ADD[i], 3 if i == 'wink' else .8))
        n, lab, st, _ = cv2.connectedComponentsWithStats((a > .12).astype(np.uint8), connectivity=8)
        f = FACE[i]; main = lab[round(f[1] * H), round(f[0] * W)]
        keep = np.zeros((H, W), np.uint8)
        for c in range(1, n):
            if c == main: keep[lab == c] = 1
        a *= cv2.GaussianBlur(cv2.dilate(keep, np.ones((7, 7))).astype(np.float32), (0, 0), 1.2)
        # pinholes inside the body
        n, lab, st, _ = cv2.connectedComponentsWithStats((a < .5).astype(np.uint8), connectivity=4)
        for c in range(1, n):
            if st[c, 4] < 60: a[cv2.dilate((lab == c).astype(np.uint8), np.ones((3, 3))) > 0] = 1
        a[a < .012] = 0; put(W_ + f'{i}-final.png', a)

def bg(ids):
    """LaMa on the dilated matte, at ~960 px; pasted back only under the hole"""
    import torch
    torch.set_num_threads(2); net = torch.jit.load(WORK + 'm/lama.pt', map_location='cpu').eval()
    for i in ids:
        t = time.time(); im = load(i); H, W = im.shape[:2]; a = gray(W_ + f'{i}-final.png')
        r = max(9, round(.012 * W)); hole = cv2.dilate((a > .02).astype(np.uint8), cv2.getStructuringElement(2, (2 * r + 1, 2 * r + 1)))
        for p in BGCUT.get(i, []): hole |= (poly(W, H, [p], .1) > .5).astype(np.uint8)
        k = BGSCALE.get(i, .5); w, h = round(W * k / 8) * 8, round(H * k / 8) * 8
        x = cv2.resize(im, (w, h), interpolation=cv2.INTER_AREA)
        m = (cv2.resize(hole.astype(np.float32), (w, h), interpolation=cv2.INTER_AREA) > .01).astype(np.float32)
        def lama(x, m):
            with torch.no_grad():
                y = net(torch.from_numpy(x.transpose(2, 0, 1)[None].copy()), torch.from_numpy(m[None, None].copy()))
            return np.clip(y[0].numpy().transpose(1, 2, 0), 0, 1)
        y = lama(x, m)                                                 # coarse: global structure
        up = cv2.resize(y, (W, H), interpolation=cv2.INTER_CUBIC)
        # fine: re-inpaint only a rim (the part parallax can reveal) at full res, with the coarse result as context
        core = cv2.erode(hole, cv2.getStructuringElement(2, (2 * RIM + 1, 2 * RIM + 1)), borderValue=1) if FINE else hole
        if FINE:
            w, h = W // 8 * 8, H // 8 * 8; xx = np.where(hole[..., None] > 0, up, im); mm = (hole * (1 - core)).astype(np.float32)
            y = cv2.resize(lama(cv2.resize(xx, (w, h)), cv2.resize(mm, (w, h), interpolation=cv2.INTER_NEAREST)), (W, H))
            c = cv2.GaussianBlur(core.astype(np.float32), (0, 0), 10)[..., None]; up = y * (1 - c) + up * c
        s = cv2.GaussianBlur(hole.astype(np.float32), (0, 0), 1.5)[..., None] * (hole[..., None] > 0) if 0 else cv2.GaussianBlur(cv2.dilate(hole, np.ones((5, 5))).astype(np.float32), (0, 0), 1.5)[..., None]
        g = np.random.default_rng(7).normal(0, 1, (H, W, 1)).astype(np.float32)      # match sensor grain so the fill doesn't look airbrushed
        ring = (cv2.dilate(hole, np.ones((41, 41))) > 0) & (hole == 0); hp = im - cv2.GaussianBlur(im, (0, 0), 1.2)
        sig = float(np.median(np.abs(hp[ring])) * 1.2) if ring.any() else 0
        np.save(W_ + f'{i}-bg.npy', np.clip(im * (1 - s) + (up + g * min(sig, .02)) * s, 0, 1).astype(np.float16)); print(i, round(time.time() - t, 1), flush=True)
FINE, RIM = True, 110
BGSCALE = {}
_box = lambda a, b, c, d: [(a, b), (c, b), (c, d), (a, d)]
# extra areas to inpaint: flyaway hairs on the wall; a sentence Wei Yu covers half of (would come back as gibberish)
BGCUT = dict(pika=[[(.02, .13), (.56, .13), (.56, .34), (.02, .34)]], glico=[_box(.495, .51, .675, .58)], tilt=[_box(.165, .28, .215, .325)])
WISP = dict(pika=.34)   # plain wall behind: recover flyaways by difference matting against the inpainted wall, above v

def guided(I, p, r, e):
    b = lambda x: cv2.boxFilter(x, -1, (2 * r + 1, 2 * r + 1), borderType=cv2.BORDER_REFLECT)
    mi, mp = b(I), b(p); A = (b(I * p) - mi * mp) / (b(I * I) - mi * mi + e); return b(A) * I + b(mp - A * mi)

def fg_colour(im, a):
    """true foreground colour under partial alpha; extended outwards so texture filtering never picks up a halo"""
    from pymatting import estimate_foreground_ml
    F = np.clip(estimate_foreground_ml(im.astype(np.float64), a.astype(np.float64)), 0, 1).astype(np.float32)
    # very low alpha: colour is unreliable, take it from the nearest solid pixels
    s = (a > .75).astype(np.float32); num, den = np.zeros_like(im), np.zeros(a.shape, np.float32)
    for r in (2, 5, 12, 30, 80):
        w = 1 / r ** 3; num += w * cv2.GaussianBlur(im * s[..., None], (0, 0), r); den += w * cv2.GaussianBlur(s, (0, 0), r)
    E = num / np.maximum(den, 1e-6)[..., None]; mean = im[a > .9].mean(0); E = np.where(den[..., None] > 1e-6, E, mean)
    k = smooth(.05, .55, a)[..., None]; F = F * k + E * (1 - k)
    k = smooth(.9, 1, a)[..., None]; return im * k + F * (1 - k)

# strangers whose face is recognisable: (u, v, ru, rv, disc radius px at 960 wide). Printed adverts are left alone.
DEFOCUS = dict(
    bbq=[(.822, .454, .023, .026, 8.5), (.419, .431, .023, .02, 7.5)],
    owl=[(.081, .407, .023, .03, 8), (.241, .517, .013, .016, 5)],
    shopping=[(.514, .36, .022, .028, 8)],
    midosuji=[(.396, .546, .024, .019, 8.5), (.599, .57, .021, .019, 8), (.571, .523, .017, .014, 6), (.739, .531, .016, .014, 5.5),
              (.643, .539, .015, .014, 5), (.456, .531, .015, .014, 6), (.355, .531, .014, .011, 4.5), (.105, .53, .11, .014, 5)],
    street=[(.363, .434, .012, .011, 4.2), (.434, .424, .012, .011, 4.2)],
    bowser=[(.268, .486, .012, .012, 4.5)], selfie=[(.233, .724, .02, .021, 6.5)],
    river=[(.405, .407, .015, .017, 5), (.304, .402, .012, .014, 5)])

GAM = 1.5
def defocus(x, spots):
    """growing lens blur (disc kernel; gamma 1.5 so lights glow a little without eating heads) towards each spot; returns blurred image and where it applies"""
    H, W = x.shape[:2]; v, u = np.mgrid[0:H, 0:W].astype(np.float32); u = (u + .5) / W; v = (v + .5) / H
    M = np.zeros((H, W), np.float32); lin = x ** GAM
    for a, b, ru, rv, r in spots:
        m = 1 - smooth(1, 1.8, np.sqrt(((u - a) / ru) ** 2 + ((v - b) / rv) ** 2)); r *= W / 960; lv = [lin]
        for k in (.33, .66, 1):
            n = int(np.ceil(r * k)); yy, xx = np.mgrid[-n:n + 1, -n:n + 1]; K = np.clip(r * k + .5 - np.hypot(xx, yy), 0, 1).astype(np.float32)
            lv.append(cv2.GaussianBlur(cv2.filter2D(lin, -1, K / K.sum(), borderType=cv2.BORDER_REFLECT), (0, 0), max(.3, r * k * .28)))
        t = m[..., None] * 3; lin = sum(l * np.clip(1 - np.abs(t - j), 0, 1) for j, l in enumerate(lv)); M = np.maximum(M, m)
    return np.clip(lin, 0, 1) ** (1 / GAM), M[..., None]

def pack(ids):
    mf = OUT + 'manifest.json'; man = json.load(open(mf)) if os.path.exists(mf) else {}
    for i in ids:
        im = load(i); H, W = im.shape[:2]; a = gray(W_ + f'{i}-final.png')
        if i in WISP:
            lum = lambda x: cv2.GaussianBlur(x @ np.float32([.299, .587, .114]), (0, 0), .6)
            B, L = lum(np.load(W_ + f'{i}-bg.npy').astype(np.float32)), lum(im)
            near = cv2.GaussianBlur(cv2.dilate((a > .5).astype(np.uint8), cv2.getStructuringElement(2, (121, 121))).astype(np.float32), (0, 0), 12)
            near[round(WISP[i] * H):] = 0
            w = np.clip((B - L - .07) / (B - .2), 0, 1) * near; a = np.maximum(a, np.where(L < B, w, 0))
        I8 = lambda x: Image.fromarray(np.round(np.clip(x, 0, 1) * 255).astype(np.uint8))
        F, B = fg_colour(im, a), np.load(W_ + f'{i}-bg.npy').astype(np.float32); out = im
        if i in DEFOCUS:  # blur the scene without Wei Yu, then put the untouched cut-out back over it: nothing bleeds either way
            A = a[..., None]; near = cv2.dilate(a, np.ones((5, 5)))[..., None] > 0
            clean = np.where(near, B, im); blur, M = defocus(clean, DEFOCUS[i])
            out = np.where((M > 0) & (A < 1), im * (1 - np.minimum(1, M * 3)) + (F * A + blur * (1 - A)) * np.minimum(1, M * 3), im)
            B, _ = defocus(B, DEFOCUS[i])
        full = I8(out); full.save(OUT + i + '.webp', quality=Q['full'], method=6)
        full.resize((320, round(320 * H / W)), Image.LANCZOS).save(OUT + i + '-t.webp', quality=76, method=6)
        rgba = np.dstack([F, a]); I8(rgba).save(OUT + i + '-fg.webp', quality=Q['fg'], alpha_quality=90, method=6, exact=True)
        I8(B).save(OUT + i + '-bg.webp', quality=Q['bg'], method=6)
        # depth: robust normalise, snap to photo edges, and keep Wei Yu cleanly separated along the matte
        d = np.load(W_ + f'{i}-d.npy'); lo, hi = np.percentile(d, (.5, 99.7)); d = np.clip((d - lo) / (hi - lo), 0, 1)
        k = 480 / max(W, H); w, h = round(W * k), round(H * k); d = cv2.resize(d, (w, h), interpolation=cv2.INTER_CUBIC)
        g = cv2.cvtColor(cv2.resize(im, (w, h), interpolation=cv2.INTER_AREA), cv2.COLOR_RGB2GRAY); m = cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA)
        def side(sel):  # depth of one side only, extrapolated under the other, so the edge is not smeared
            s = cv2.erode(sel.astype(np.uint8), np.ones((5, 5))).astype(np.float32); n, q = np.zeros((h, w), np.float32), np.zeros((h, w), np.float32)
            for r in (1.2, 3, 8, 20, 60): c = 1 / r ** 3; n += c * cv2.GaussianBlur(d * s, (0, 0), r); q += c * cv2.GaussianBlur(s, (0, 0), r)
            x = np.where(s > 0, d, n / np.maximum(q, 1e-7)); return guided(g, cv2.medianBlur(x.astype(np.float32), 5), 5, 1.2e-2)
        d = np.clip(side(m > .5) * m + side(m <= .5) * (1 - m), 0, 1)
        Image.fromarray(np.round(d * 255).astype(np.uint8), 'L').convert('RGB').save(OUT + i + '-d.webp', lossless=True, quality=100, method=6)
        ys, xs = np.where(a > .3)
        man[i] = dict(w=W, h=H, face=list(FACE[i]), box=[round(float(v), 4) for v in (xs.min() / W, ys.min() / H, (xs.max() + 1) / W, (ys.max() + 1) / H)], tint=TINT[i])
    json.dump({i: man[i] for i in BOARDS if i in man}, open(mf, 'w'), indent=1)
Q = dict(full=84, bg=78, fg=88)

if __name__ == '__main__':
    os.makedirs(W_, exist_ok=True); step, ids = sys.argv[1], sys.argv[2:] or list(BOARDS)
    dict(matte=matte, crop=crop, depth=depth, alpha=alpha, bg=bg, pack=pack)[step](ids)
