#!/usr/bin/env python3
"""Subset the card's fonts to the characters it really uses.   python3 tools/fonts.py   (~10 s, safe to re-run any time)
needs: pip install fonttools brotli skia-pathops
Scans src/**/*.js, src/**/*.css and index.html. Writes public/fonts/*.woff2 and the block between the
`fonts:start` / `fonts:end` markers in src/ui.css. Sources are downloaded once into node_modules/.cache/xmas-fonts."""
import glob, hashlib, io, os, re, sys, time, urllib.request
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
import pathops

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE, OUT, CSS = ROOT + '/node_modules/.cache/xmas-fonts', ROOT + '/public/fonts', ROOT + '/src/ui.css'
GF = 'https://raw.githubusercontent.com/google/fonts/main/ofl/'
SRC = {
    'Bungee': 'bungee/Bungee-Regular.ttf', 'Dela': 'delagothicone/DelaGothicOne-Regular.ttf',
    'WenKai': 'lxgwwenkaitc/LXGWWenKaiTC-Regular.ttf', 'Round': 'chirongoroundtc/ChironGoRoundTC%5Bwght%5D.ttf',
    'Noto': 'notosanstc/NotoSansTC%5Bwght%5D.ttf',
}
# Noto Black outlines that stand in for glyphs Dela lacks: widened, flattened and thickened to sit in Dela's texture
FIX = dict(sx=1.0, sy=.93, bold=26)


def src(name):
    p = f'{CACHE}/{name}.ttf'
    if not os.path.exists(p):
        os.makedirs(CACHE, exist_ok=True); print('download', name)
        urllib.request.urlretrieve(GF + SRC[name], p + '.part'); os.rename(p + '.part', p)
    return p


def cut(font, chars, wght=None):
    o = subset.Options(); o.layout_features = ['kern', 'mark', 'mkmk', 'ccmp', 'locl', 'liga', 'palt']; o.hinting = False
    o.notdef_outline = True; o.name_IDs = [0, 1, 2, 13, 14]; o.drop_tables += ['vhea', 'vmtx', 'VORG', 'BASE', 'meta', 'HVAR', 'VVAR', 'MVAR']
    s = subset.Subsetter(o); s.populate(unicodes=[ord(c) for c in chars]); s.subset(font)
    if wght: font = instancer.instantiateVariableFont(font, {'wght': wght})
    return font


def save(font, name):
    b = io.BytesIO(); font.flavor = 'woff2'; font.save(b); b = b.getvalue()
    p = f'{OUT}/{name}.woff2'
    if not os.path.exists(p) or open(p, 'rb').read() != b: open(p, 'wb').write(b)
    print(f'  {name:12} {len(b) / 1024:6.0f} KB'); return hashlib.md5(b).hexdigest()[:6]


def patch_dela(dela, missing):
    """draw the glyphs Dela lacks from Noto Sans TC Black, in Dela's weight and proportions"""
    noto = cut(TTFont(src('Noto')), missing, 900); gs, cm = noto.getGlyphSet(), noto.getBestCmap()
    order = dela.getGlyphOrder(); up = dela['head'].unitsPerEm / noto['head'].unitsPerEm
    cmaps = [t for t in dela['cmap'].tables if t.isUnicode()]
    for c in missing:
        if ord(c) not in cm: print('  !! no glyph anywhere for', c); continue
        g = gs[cm[ord(c)]]; adv = g.width * up; path = pathops.Path()
        cx, cy = g.width / 2, 380  # scale around the ideographic centre
        a, d = FIX['sx'] * up, FIX['sy'] * up
        g.draw(TransformPen(path.getPen(glyphSet=gs), (a, 0, 0, d, adv / 2 - cx * a, (cy + 0) * up - cy * d)))
        path.simplify(fix_winding=True)
        if '\u4e00' <= c <= '\u9fff':
            fat = pathops.Path(path); fat.stroke(FIX['bold'], pathops.LineCap.BUTT_CAP, pathops.LineJoin.ROUND_JOIN, 4)
            fat.convertConicsToQuads()
            path = pathops.op(path, fat, pathops.PathOp.UNION, fix_winding=True)
        path.convertConicsToQuads()
        tt = TTGlyphPen(None); path.draw(Cu2QuPen(tt, 1.0, reverse_direction=True))
        n = 'fix%04X' % ord(c); order.append(n) if n not in order else None
        glyph = tt.glyph(); dela['glyf'].glyphs[n] = glyph; glyph.recalcBounds(dela['glyf'])
        dela['hmtx'].metrics[n] = (round(adv), getattr(glyph, 'xMin', 0))
        for t in cmaps:
            if t.format == 12 or ord(c) < 0x10000: t.cmap[ord(c)] = n
    dela.setGlyphOrder(order); dela['glyf'].glyphOrder = order; dela['maxp'].numGlyphs = len(order)
    return dela


def zh_punct(font):
    """half-width , : ; ? ! directly after a Han character render as their full-width forms (DOM and canvas alike)"""
    cm = font.getBestCmap(); han = sorted({cm[c] for c in cm if 0x4E00 <= c <= 0x9FFF or c in (0x300D, 0x3009, 0x300F)})
    rules = '\n'.join(f'sub @han {cm[ord(a)]}\' by {cm[ord(b)]};' for a, b in zip(',:;?!', '\uff0c\uff1a\uff1b\uff1f\uff01') if ord(a) in cm and ord(b) in cm)
    add = lambda f, tag: addOpenTypeFeaturesFromString(f, f'languagesystem DFLT dflt; languagesystem latn dflt; languagesystem hani dflt; @han=[{" ".join(han)}]; feature {tag} {{ {rules} }} {tag};', tables=['GSUB'])
    if 'GSUB' in font: del font['GSUB']
    add(font, 'calt'); return font


def main():
    t0 = time.time(); os.makedirs(OUT, exist_ok=True)
    files = glob.glob(ROOT + '/src/**/*.js', recursive=True) + glob.glob(ROOT + '/src/**/*.css', recursive=True) + [ROOT + '/index.html']
    text = ''.join(open(f, encoding='utf8').read() for f in files) + ''.join(sys.argv[1:])
    ascii_ = ''.join(map(chr, range(32, 127)))
    always = ascii_ + '\u3000\uff0c\u3002\u3001\uff1a\uff1b\uff1f\uff01\uff08\uff09\uff0f\uff0b\uff0d\uff5e\u300c\u300d\u300e\u300f\u3008\u3009\u300a\u300b\u3010\u3011\u00b7\u30fb\u2026\u2013\u2018\u2019\u201c\u201d\u00d7\u00b0\u2116\u2605\u2606\u25cf\u25cb\u25c6\u2192\u2190\u2191\u2193\u00a9'
    want = set(always) | {c for c in text if ord(c) > 0x2000 and c.isprintable() and not 0xFE00 <= ord(c) <= 0xFE0F}
    print(len(want), 'characters from', len(files), 'files'); faces = []

    def face(family, name, h, weight='400', extra=''):
        faces.append(f"@font-face{{font-family:'{family}';src:url('/fonts/{name}.woff2?v={h}') format('woff2');font-weight:{weight};font-display:block{extra}}}")

    # letter signatures (?from=...) can hold any name: common-use Han in lazy slices, fetched only when a character needs one
    big5 = sorted(bytes([a, b]).decode('big5', 'ignore') for a in range(0xA4, 0xC7) for b in [*range(0x40, 0x7F), *range(0xA1, 0xFF)])
    big5 = [c for c in big5 if c and '\u4e00' <= c <= '\u9fff']; N = 14; step = -(-len(big5) // N)
    for i in range(N):
        s = big5[i * step:(i + 1) * step]; name = f'wenkai-{i:02d}'
        if not os.path.exists(f'{OUT}/{name}.woff2'): save(cut(TTFont(src('WenKai'), lazy=True), s), name)
        face('WenKai', name, 1, '400', f';unicode-range:U+{ord(s[0]):X}-{ord(s[-1]):X}')

    face('Bungee', 'bungee', save(cut(TTFont(src('Bungee')), {c for c in want if ord(c) < 0x3000}), 'bungee'))
    dela = TTFont(src('Dela')); miss = sorted(c for c in want if ord(c) not in dela.getBestCmap())
    print('  Dela lacks', ''.join(miss)); dela = cut(dela, want)
    face('Dela', 'dela', save(zh_punct(patch_dela(dela, miss) if miss else dela), 'dela'))
    face('Round', 'round', save(zh_punct(cut(TTFont(src('Round')), want, (400, 900))), 'round'), '400 900')
    face('WenKai', 'wenkai', save(zh_punct(cut(TTFont(src('WenKai')), want)), 'wenkai'))

    css = open(CSS, encoding='utf8').read(); block = '/* fonts:start  generated by tools/fonts.py */\n' + '\n'.join(faces) + '\n/* fonts:end */'
    new = re.sub(r'/\* fonts:start.*?fonts:end \*/', lambda _: block, css, flags=re.S) if 'fonts:start' in css else block + '\n' + css
    if new != css: open(CSS, 'w', encoding='utf8').write(new)
    print(f'done in {time.time() - t0:.1f} s')


main()
