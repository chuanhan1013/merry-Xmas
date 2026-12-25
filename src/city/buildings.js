// Street walls, plaza ring and far skyline. One merged mesh for detailed facades, one InstancedMesh for the skyline.
import * as THREE from 'three'
import { STREET, BOARDS } from '../layout.js'
import { makeRng, LIN, blocked, PLAZA_Z0 } from './common.js'
import { shopAtlas, SHOPS } from './shops.js'

const WALLS = ['#3b3444', '#2c2f42', '#4a3c3e', '#262433', '#57504f', '#34303c', '#413848', '#2a3040', '#5a4640']

export function buildBuildings(C, kit) {
  const R = makeRng(20261225), r = (a, b) => a + (b - a) * R(), pick = l => l[R() * l.length | 0]
  const P = [], N = [], U = [], B = [], W = [], K = [], I = []
  /** quad: origin o, axis a (world vec, width w), up height h, normal n */
  const quad = (o, ax, w, y0, h, n, info) => {
    const b = P.length / 3, { seed, style, lit, shop, col, cw, ch } = info, cols = Math.max(1, Math.round(w / cw))
    for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { P.push(o[0] + ax[0] * w * i, y0 + h * j, o[2] + ax[2] * w * i); N.push(...n); U.push(w * i, y0 + h * j); B.push(seed, style, lit, shop); W.push(w / cols, ch, w, y0 + h); K.push(...col) }
    I.push(b, b + 1, b + 2, b, b + 2, b + 3)
  }
  const top = (x0, x1, z0, z1, y, info) => { const b = P.length / 3; for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) { P.push(x, y, z); N.push(0, 1, 0); U.push(x, z); B.push(info.seed, 9, 0, -1); W.push(1, 1, 1, y); K.push(...info.col) } I.push(b, b + 1, b + 2, b, b + 2, b + 3) }
  /** volume with z0<z1. shopDir: which face gets shops: '+x','-x','+z' */
  const vol = (x0, x1, z0, z1, y0, y1, info, front) => {
    const h = y1 - y0, S = f => ({ ...info, shop: f === front && y0 === 0 ? info.shop : -1, seed: info.seed + ({ '+x': 0, '-x': 0, '+z': 3.1, '-z': 5.7 })[f], lit: f === front ? info.lit : info.lit * .55 })
    quad([x1, 0, z1], [0, 0, -1], z1 - z0, y0, h, [1, 0, 0], S('+x')); quad([x0, 0, z0], [0, 0, 1], z1 - z0, y0, h, [-1, 0, 0], S('-x'))
    quad([x0, 0, z1], [1, 0, 0], x1 - x0, y0, h, [0, 0, 1], S('+z')); quad([x1, 0, z0], [-1, 0, 0], x1 - x0, y0, h, [0, 0, -1], S('-z'))
    top(x0, x1, z1, z0, y1, info)
  }
  const STY = [ // cell width, floor height, lit ratio
    { cw: 1.7, ch: 3.5, lit: .55 }, { cw: 2.5, ch: 3.1, lit: .5 }, { cw: 1.5, ch: 3.7, lit: .6 }, { cw: 3.2, ch: 3.4, lit: .82 }, { cw: 1.25, ch: 3.6, lit: .3 }]
  const list = []
  const roofKit = (x0, x1, z0, z1, y, big) => {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, wall = '#35323f'
    for (const s of [-1, 1]) { kit.box(cx, y + .4, cz + s * (d / 2 - .12), w, .8, .24, wall); kit.box(cx + s * (w / 2 - .12), y + .4, cz, .24, .8, d, wall) }
    kit.box(cx + r(-1, 1) * w * .2, y + 1.3, cz + r(-1, 1) * d * .25, r(2.4, 4), 2.6, r(2.2, 3.4), '#3c3846') // stair house
    const tx = cx + r(-.3, .3) * w, tz = cz + r(-.3, .3) * d
    if (R() < .7) { for (const i of [-1, 1]) for (const j of [-1, 1]) kit.beam([tx + i * .8, y, tz + j * .8], [tx + i * .8, y + 1.7, tz + j * .8], .12, '#55505a'); kit.cyl(tx, y + 2.8, tz, 2.3, 2.2, '#6a6672'); kit.cyl(tx, y + 4, tz, 1.4, .3, '#6a6672') }
    for (let i = 0; i < 4; i++) { const ax = x0 + r(1, w - 1), az = z0 + r(1, d - 1); kit.box(ax, y + .6, az, 1.3, 1.1, .8, '#77737c'); kit.cyl(ax, y + 1.2, az, .8, .1, '#1c1a22', { snow: 0 }) }
    if (R() < .7 && big) { const mx = cx + r(-.2, .2) * w, mz = cz + r(-.2, .2) * d, H = r(3, 5); kit.beam([mx, y, mz], [mx, y + H, mz], .1, '#6d6a74'); for (let k = 0; k < 4; k++) kit.box(mx, y + H - .3 - k * .5, mz, 1.6 - k * .25, .05, .05, '#8a8790', { snow: .4 }); list.masts.push([mx, y + H + .1, mz]) }
  }
  list.masts = []; list.b = []
  // ---- street walls
  for (const side of [-1, 1]) {
    let z = STREET.zStart, i = 0, last = -1
    while (z > PLAZA_Z0) {
      let w = r(7.5, 14); if (z - w < PLAZA_Z0 + 6) w = z - PLAZA_Z0
      const z1 = z, z0 = z - w, near = z < -205, narrow = w < 9.5
      let style = pick(narrow ? [3, 3, 1, 4] : [0, 1, 2, 3, 0, 4]); if (style === last) style = (style + 2) % 5; last = style
      const h = near ? r(17, 25) : Math.min(34, narrow ? r(19, 33) : r(15, 32)), S = STY[style], shop = (i * 3 + (side > 0 ? 1 : 0)) % 8
      const info = { seed: R() * 90 + 5, style, lit: S.lit, cw: S.cw, ch: S.ch, shop, col: LIN(pick(WALLS)) }
      const f = STREET.facadeX + pick([0, 0, .35, .8]), back = 27, sb = h > 23 && R() < .6 ? r(1.8, 3.6) : 0, hb = sb ? 5 + S.ch * Math.floor((h * .62 - 5) / S.ch) : h
      const X = (a, b) => side > 0 ? [a, b] : [-b, -a], fr = side > 0 ? '-x' : '+x'
      vol(...X(f, back), z0 + .05, z1 - .05, 0, hb, info, fr)
      if (sb) { vol(...X(f + sb, back), z0 + .6, z1 - .6, hb, h, info, fr); roofKit(...X(f + .3, f + sb), z0 + .5, z1 - .5, hb - .35, false) }
      roofKit(...X(f + sb, back), z0 + .5, z1 - .5, h, !near)
      const cz = (z0 + z1) / 2, dk = '#4b4656'
      // canopy, fascia box, cornices, pilasters
      for (let q = 0; q < 6; q++) { const zq = z0 + .15 + (q + .5) * (w - .3) / 6; if (!blocked(side * (f - 1), 4.35, zq, -.3)) kit.box(side * (f - .55), 4.35, zq, 1.1, .16, (w - .3) / 6, '#56505e') } kit.box(side * (f - .25), 5.75, cz, .5, .14, w - .2, dk); kit.box(side * (f - .18), hb + .1, cz, .6, .5, w, dk)
      for (const s of [-1, 1]) kit.box(side * (f - .12), hb / 2, cz + s * (w / 2 - .22), .34, hb, .4, dk, { snow: .4 })
      const floors = Math.floor((hb - 6) / S.ch)
      for (let k = 1; k <= floors; k++) { const y = 5.75 + k * S.ch - .1
        if (style === 1) { kit.box(side * (f - .5), y, cz, 1, .14, w - 1, dk); kit.box(side * (f - .96), y + .55, cz, .07, .9, w - 1, '#6b6675', { snow: .5 }); if (R() < .8) kit.box(side * (f - .5), y + .5, cz + r(-.35, .35) * w, .5, .7, .9, '#8b8892') }
        else if (style === 3) kit.box(side * (f - .14), y, cz, .4, .55, w - .8, dk)
        else if (k % 2 === 0) kit.box(side * (f - .1), y, cz, .32, .22, w - .5, dk) }
      if (style === 4) for (let q = 1; q < w / 2.4; q++) kit.box(side * (f - .16), (hb + 6) / 2, z0 + q * 2.4, .4, hb - 6.4, .14, '#514c66', { snow: .3 })
      // awnings
      if (R() < .75) { const n = 3, aw = (w - 1.6) / n, col = pick(['#ff2a2a', '#7a3cff', '#2b2bff', '#f3e6d6', '#d9793f']); for (let q = 0; q < n * 3; q++) if (!blocked(side * (f - 1.8), 3.4, z0 + .8 + (q + .5) * aw / 3, 0)) kit.box(side * (f - 1.0), 3.72, z0 + .8 + (q + .5) * aw / 3, 1.9, .05, aw / 3, q % 2 ? '#e8dfd2' : col, { rz: side * .38, snow: .55 }) }
      list.b.push({ side, f, z0, z1, w, cz, h, hb, sb, style, shop, i: i++ })
      z = z0
    }
  }
  // ---- plaza ring (faces the giant tree). Streets radiate out between blocks.
  const ring = (x0, x1, z0, z1, h, front) => {
    const style = [4, 2, 0, 4, 1, 2, 3][list.rn = (list.rn || 0) + 1, list.rn % 7], S = STY[style], info = { seed: R() * 90 + 5, style, lit: S.lit * .95, cw: S.cw * .85, ch: S.ch * .92, shop: R() * 8 | 0, col: LIN(pick(WALLS)) }
    vol(x0, x1, z0, z1, 0, h * .8, info, front); const k = 2.5; vol(x0 + k, x1 - k, z0 + k, z1 - k, h * .8, h, info, front)
    roofKit(x0 + k, x1 - k, z0 + k, z1 - k, h, true)
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2
    const ec = ['#ffd9a0', '#7a3cff', '#ffd9a0', '#35c8ff', '#fff0d8'][list.rn % 5], eo = { e: list.rn % 5 % 2 ? 1.7 : 1.0, snow: 0 }, full = list.rn % 4 === 1
    if (front === '+z') { kit.box(cx, h * .8 - .35, z1 + .42, x1 - x0, .16, .12, ec, eo); kit.box(cx, h - .2, z1 - k + .1, x1 - x0 - 2 * k, .16, .12, ec, eo); if (full) for (const q of [x0, x1]) kit.box(q, h * .4 + 3, z1 + .1, .14, h * .8 - 6, .14, ec, eo) }
    else { const s = front === '+x' ? 1 : -1, xf = s > 0 ? x1 : x0; kit.box(xf + s * .42, h * .8 - .35, cz, .12, .16, z1 - z0, ec, eo); kit.box(xf - s * (k - .1), h - .2, cz, .12, .16, z1 - z0 - 2 * k, ec, eo); if (full) for (const q of [z0, z1]) kit.box(xf + s * .1, h * .4 + 3, q, .14, h * .8 - 6, .14, ec, eo) }
    if (front === '+z') { kit.box(cx, 5, z1 + .5, x1 - x0, .3, 1, '#4b4656'); kit.box(cx, h * .8 + .2, z1, x1 - x0, .7, .8, '#4b4656') }
    else { const s = front === '+x' ? 1 : -1, xf = s > 0 ? x1 : x0; kit.box(xf + s * .5, 5, cz, 1, .3, z1 - z0, '#4b4656'); kit.box(xf, h * .8 + .2, cz, .8, .7, z1 - z0, '#4b4656') }
    list.b.push({ ring: true, front, x0, x1, z0, z1, h, hb: h * .8 })
  }
  for (const s of [-1, 1]) for (let i = 0, z = -258; i < 6; i++) { const w = 21, a = 45 + Math.max(0, Math.abs(i - 2.5) - 1.5) * -2, x = s > 0 ? [a, a + 20] : [-a - 20, -a]; ring(...x, z - w, z, 24 + ((i * 7 + (s > 0 ? 3 : 0)) % 5) * 4.2, s > 0 ? '-x' : '+x'); z -= w + 4.5 }
  for (let i = 0; i < 6; i++) { const w = 17, x = -57 + i * 19.6; ring(x, x + w, -432, -412 - Math.abs(i - 2.5) * -1.5, [19, 27, 34, 30, 36, 25][i], '+z') }

  const geo = new THREE.BufferGeometry(), f = (n, a, s) => geo.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), s))
  f('position', P, 3); f('normal', N, 3); f('uv', U, 2); f('aB', B, 4); f('aW', W, 4); f('aK', K, 3); geo.setIndex(I)
  const mat = C.mat(`
    attribute vec4 aB,aW; attribute vec3 aK; varying vec2 vU; varying vec3 vP,vN; varying vec3 vK; varying vec4 vB,vW;
    void main(){ vU=uv; vP=position; vN=normal; vB=aB; vW=aW; vK=aK; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, `
    uniform sampler2D tShop; varying vec2 vU; varying vec3 vP,vN; varying vec3 vK; varying vec4 vB,vW;
    float bx(vec2 p,vec2 h,float a){ vec2 d=smoothstep(h+a,h-a,abs(p)); return d.x*d.y; }
    void main(){
      vec3 V=normalize(vP-cameraPosition), n=vN; float seed=floor(vB.x*13.)*.37, style=floor(vB.y+.5);
      vec3 light=cityLight(vP,n), wall=vK;
      if(style>8.){ float s=h12(floor(vU*1.4)); gl_FragColor=vec4(haze(vec3(.42,.47,.60)*(.85+.15*s)*light,vP),1.); return; }
      vec3 T=abs(n.x)>.5?vec3(0.,0.,-n.x):vec3(n.z,0.,0.);
      float floorY=5.9; vec2 cs=vW.xy; vec3 col; vec3 em=vec3(0.);
      /* cladding: tiles + grime */
      vec2 tl=vU*vec2(1.7,3.3); vec2 tf=fract(tl); float px=max(fwidth(vU.x),fwidth(vU.y));
      float joint=(1.-bx(tf-.5,vec2(.47,.45),.03))*(1.-smoothstep(.03,.12,px));
      float grime=h12(vec2(floor(vU.x*3.),seed)); grime=mix(.75,1.08,mix(grime,h12(floor(tl)),.35));
      wall*=grime*(1.-.35*joint)*(.72+.28*smoothstep(0.,9.,vU.y));
      col=wall*light;
      float glassK=0.; vec3 rf=reflect(V,n);
      vec3 env=vec3(.012,.018,.050)*(.6+rf.y);
      if(abs(n.x)>.5&&vP.z>-252.){ vec2 pn=vec2(h12(floor(vU/cs)+seed),h12(floor(vU/cs)+seed+9.))-.5; vec3 r2=normalize(rf+vec3(0.,pn.x*.16,pn.y*.22)); float tx=25./max(.12,abs(r2.x)); vec3 h=vP+r2*tx; float sd=step(0.,n.x); float k=exp(-tx*.012)*cityOn(clamp(h.z,-250.,20.),.4);
        env+=(lm(sd,h.y,h.z)*.75+treeCol(h.z)*.22*exp(-sq((h.y-4.)/5.)))*k*step(h.y,34.)*step(0.,h.y); }
      else env+=(vec3(.30,.15,.07)*.25+treeCol(vP.z+rf.x*20.)*.05)*cityOn(vP.z,.4)*exp(-sq((vP.y+rf.y*30.)/22.));
      float fres=.10+.75*pow(1.-abs(dot(V,n)),4.);
      if(vU.y<4.25 && vB.w>-.5){ /* ---- shopfront */
        float w=vW.z, u=vU.x/w; vec2 par=vec2(dot(V,T),V.y)/max(.12,-dot(V,n));
        vec2 s=vec2(vU.x+par.x*1.1, vU.y+par.y*1.1); vec2 suv=vec2(clamp(s.x/w,.004,.996),clamp(1.-s.y/4.1,.02,.98));
        vec3 t=texture2D(tShop,vec2(suv.x,(vB.w+suv.y)/8.)).rgb;
        float on=cityOn(vP.z,fract(seed*3.7)), a=px*1.2;
        float bay=w/max(2.,floor(w/2.6)), fx=abs(fract(vU.x/bay)-.5)*bay;
        float fr=max(smoothstep(bay*.5-.07-a,bay*.5-.07+a,fx),max(smoothstep(.36+a,.36-a,vU.y),smoothstep(.035+a,.035-a,abs(vU.y-3.1))));
        em=t*t*mix(1.5,1.1,t.g)*on*(1.-fr); env*=.35; col=mix(env*.6+vec3(.004,.005,.012)*light*8.,wall*.35*light,fr)+em*(1.-fres*.55)+env*fres*(1.-fr);
      } else if(vU.y>floorY-.2 && vU.y<vW.w-.5){
        vec2 q=vec2(vU.x/cs.x,(vU.y-floorY)/cs.y), id=floor(q), p=fract(q); vec2 fw=vec2(px)/cs;
        vec2 ho,ce=vec2(.5,.5); if(style<.5){ho=vec2(.485,.31);ce.y=.52;} else if(style<1.5){ho=vec2(.34,.33);ce.y=.45;} else if(style<2.5){ho=vec2(.475,.44);} else if(style<3.5){ho=vec2(.46,.33);ce.y=.55;} else {ho=vec2(.20,.42);}
        float topCut=step((id.y+1.)*cs.y+floorY,vW.w-.3);
        float win=bx(p-ce,ho,max(fw.x,fw.y)*.8)*topCut;
        float hs=h12(id+seed*17.3), h2=h12(id*1.7+seed*3.1+7.), h3=h12(vec2(id.y,seed)+3.3);
        float litP=vB.z*(style<.5||style>1.5&&style<2.5?mix(.35,1.45,step(.35,h3)):1.);
        float lit=step(hs,litP), on=cityOn(vP.z,fract(hs*7.3+.2));
        float stay=step(.965,h2)*(uT<8.?.10*step(h12(id+3.),.6):0.); /* a few insomniacs before the show */
        vec3 cool=vec3(.80,.90,1.),warm=vec3(1.,.66,.33),tint=mix(warm,cool,step(style<.5?.25:(style<1.5?.82:.55),h2));
        if(style>2.5&&style<3.5){ float k=h3*5.; tint=k<1.?vec3(1.,.28,.42):(k<2.?vec3(.35,.75,1.):(k<3.?vec3(1.,.62,.25):(k<4.?vec3(.75,.45,1.):vec3(.9,.95,1.)))); lit=step(h3*.4+hs*.6,litP); }
        /* interior mapping */
        float lod=smoothstep(.10,.32,max(fw.x,fw.y));
        vec3 room=vec3(cs,3.6), d=vec3(dot(V,T),V.y,max(.05,-dot(V,n))); vec2 o=p*cs;
        vec3 tt=vec3((d.x>0.?room.x-o.x:-o.x)/(d.x>0.?max(d.x,1e-3):min(d.x,-1e-3)),(d.y>0.?room.y-o.y:-o.y)/(d.y>0.?max(d.y,1e-3):min(d.y,-1e-3)),room.z/d.z);
        vec3 ic; vec3 hit=vec3(o,0.)+d*min(tt.x,min(tt.y,tt.z)); vec2 hb=hit.xy/cs; float dz=hit.z/room.z;
        if(tt.z<tt.x&&tt.z<tt.y){ vec2 sh=vec2(hb.x*5.,hb.y*4.); float book=h12(floor(sh*vec2(3.,1.))+id*5.); float shelf=step(.12,fract(sh.y))*step(h2,.55); ic=mix(vec3(.50)*(.45+.75*hb.y),vec3(.10+.62*book*book),shelf*step(.18,hb.y)*step(hb.y,.8)); }
        else if(tt.y<tt.x){ if(d.y>0.){ float st=step(.72,fract(hit.x*.8+.3))*step(fract(hit.z*.6),.62); ic=vec3(.40)+st*3.4; } else ic=vec3(.16,.13,.11)*(1.+.8*step(.5,fract(hit.x*.7))*step(.4,fract(hit.z*.5))); }
        else ic=vec3(.42)*(1.1-dz*.4);
        ic*=mix(1.15,.6,dz);
        /* furniture / someone at the window */
        vec2 zq=o+d.xy/d.z*1.3; float px0=cs.x*(.3+.4*h2); float body=smoothstep(.06,.0,length((zq-vec2(px0,1.62))*vec2(1.,.85))-.16)+smoothstep(.05,0.,max(abs(zq.x-px0)-.27,zq.y-1.36));
        ic*=1.-.86*clamp(body,0.,1.)*step(.80,h12(id+seed+11.));
        /* curtains */
        float cur=step(h12(id+21.+seed),style<1.5&&style>.5?.75:.22); float open=.08+.40*h12(id+31.); float ex=abs(p.x-.5);
        float cm=cur*smoothstep(open-fw.x,open+fw.x,ex); vec3 cc=vec3(.40,.29,.22)*(.62+.38*sin(p.x*cs.x*26.+sin(p.y*3.)*.8))*(1.1-.5*p.y); 
        float blind=step(h12(id+41.+seed),.35)*step(style,.5)*smoothstep(.0,.02,p.y-(.4+.5*h12(id+51.))); cc=mix(cc,vec3(.27)*(.55+.45*step(.4,fract(p.y*cs.y*7.))),blind); cm=max(cm,blind);
        ic=mix(ic,cc,cm); ic=mix(ic,vec3(.46),lod);
        float br=.22+1.25*pow(h12(id+61.+seed),1.6);
        em=ic*tint*br*max(lit*on,stay);
        if(style>3.5){ em*=.6; }
        vec3 glass=env*(.35+fres)+vec3(.010,.013,.03)*light*2.+em*(1.-fres*.5);
        /* mullion */
        float mu=style<2.5&&style>1.5?0.:smoothstep(.02+fw.x,.02-fw.x,abs(p.x-.5))*.7; glass*=1.-mu*(1.-lod);
        col=mix(col,glass,win);
        if(style>3.5){ /* department store: vertical LED fins breathing with the beat */
          float gx=abs(p.x-.02)*cs.x, wv=fract((vU.y-6.)*.045-beatPhase()*.5+h12(vec2(id.x,seed))*.0+vU.x*.02);
          float ln=smoothstep(.05+px,.02,gx)*min(1.,.07/max(px,.03)); vec3 lc=treeCol(vP.z+vU.y*1.6); 
          col+=lc*ln*(.35+2.6*pow(wv,5.)+uBeat*.4)*cityOn(vP.z,fract(id.x*.13));
          col+=lc*.12*(.4+pow(wv,3.))*wall*6.*cityOn(vP.z,.2); }
      }
      gl_FragColor=vec4(haze(col,vP),1.);
    }`, { tShop: { value: shopAtlas() } })
  mat.side = THREE.DoubleSide
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false
  for (const b of list.b) if (!b.ring) { // light spill of the shop + lit floors
    const g = LIN(SHOPS[b.shop].glow); C.glow(b.side, b.cz, 2, b.w * .62, g, 1.5, 5.5)
    if (b.style === 3) C.glow(b.side, b.cz, 14, b.w * .6, [.8, .3, .7], .25, 10)
  }
  return { mesh, list, sky: skyline(C, R, list) }
}

function skyline(C, R, list) {
  const r = (a, b) => a + (b - a) * R(), o = new THREE.Object3D(), M = [], S = []
  const put = (x, z, w, d, h, k = 0) => { o.position.set(x, h / 2, z); o.scale.set(w, h, d); o.updateMatrix(); M.push(...o.matrix.elements); S.push(R() * 100, k, 0) }
  // second row behind the street walls
  for (const s of [-1, 1]) for (let z = 15; z > -250; z -= r(17, 25)) { const h = z < -190 ? r(18, 27) : r(28, 52); put(s * r(36, 42), z - 8, r(12, 18), r(12, 18), h, R() < .3 ? 1 : 0) }
  for (const s of [-1, 1]) for (let z = -235; z > -440; z -= r(17, 24)) for (let q = 0; q < 3; q++) put(s * (74 + q * 27 + r(0, 10)), z, r(12, 20), r(12, 18), r(22, 40) + q * 7, R() < .25 ? 1 : 0)
  // far city: rows beyond the plaza, a skyline with a shape (low in the middle so the drones own the sky)
  for (let row = 0; row < 7; row++) { const z = -462 - row * 34; for (let x = -270; x < 270; x += r(16, 28)) { const c = Math.min(1, Math.abs(x) / 170), spike = R() < .13 ? r(12, 34) : 0; put(x + r(-4, 4), z + r(-8, 8), r(11, 21), r(11, 18), r(20, 40) + row * 3 + c * 16 + spike * (.35 + c), R() < .28 ? 1 : 0)
      if (R() < .4) { const { x: X, z: Z } = o.position, { x: w, y: h, z: d } = o.scale; o.position.set(X, h + h * .09, Z); o.scale.set(w * .6, h * .18, d * .6); o.updateMatrix(); M.push(...o.matrix.elements); S.push(R() * 100, 0, 0); o.position.set(X, h, Z); o.scale.set(w, h * 1.18, d) }
      if (spike > 18 || R() < .05) { const h = o.scale.y; list.masts.push([o.position.x, h + 1.2, o.position.z, 1]) } } }
  const g = new THREE.BoxGeometry(1, 1, 1), n = M.length / 16
  g.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(S), 3))
  const m = new THREE.InstancedMesh(g, C.mat(`
    attribute vec3 aS; varying vec3 vP,vN,vS; varying vec2 vU; varying float vH;
    void main(){ vec3 sc=vec3(instanceMatrix[0].x,instanceMatrix[1].y,instanceMatrix[2].z); vN=normal; vS=aS; vec4 w=instanceMatrix*vec4(position,1.); vP=w.xyz; vH=sc.y;
      vU=vec2(abs(normal.x)>.5?(position.z+.5)*sc.z:(position.x+.5)*sc.x, w.y); gl_Position=projectionMatrix*viewMatrix*w; }`, `
    varying vec3 vP,vN,vS; varying vec2 vU; varying float vH;
    void main(){
      float moon=max(0.,dot(vN,vec3(-.33,.8,.5))); vec3 col=vec3(.016,.017,.034)*(.35+moon*.9);
      float on=cityOn(vP.z-abs(vP.x)*.25,fract(vS.x));
      if(vN.y>.5){ col=vec3(.05,.06,.10)*(.6+on*.5); }
      else {
        vec2 cs=vec2(1.25+fract(vS.x*3.3)*1.1,2.9), q=vU/cs, id=floor(q), p=fract(q); vec2 fw=fwidth(q); float lod=smoothstep(.45,1.1,max(fw.x,fw.y));
        float h=h12(id+floor(vS.x*7.)), fl=h12(vec2(id.y,floor(vS.x*3.))); float lit=step(h,.30+.4*step(.86,fl)+.2*step(.6,fract(vS.x*5.1)));
        float w=smoothstep(.40+fw.x,.40-fw.x,abs(p.x-.5))*smoothstep(.27+fw.y,.27-fw.y,abs(p.y-.5));
        vec3 t=mix(vec3(1.,.62,.30),vec3(.72,.86,1.),step(.55,h12(id+9.)*.5+fract(vS.x*2.3)*.5));
        float br=pow(h12(id+5.),2.)*1.5+.25;
        col+=t*mix(w*lit*br*1.25,.16,lod)*on*step(vU.y,vH-1.6);
        col+=t*w*step(h,.012)*.12*(uT<8.||uT>72.&&uT<76.?1.:0.);
        if(vS.y>.5){ float e=abs(vU.y-vH+.8)*1.8; vec3 lc=treeCol(vP.z*.6+vP.x*.9+vS.x*40.); col+=lc*smoothstep(.7+fw.y*3.4,.25,e)*1.5*on*(.7+.3*uBeat);
          float vv=abs(p.x-.5)*cs.x; col+=lc*step(fract(vS.x*9.1),.5)*step(mod(id.x,3.),.5)*smoothstep(.25+fw.x*cs.x,.05,vv)*(.15+1.4*pow(fract(vU.y/vH*.8-uTime*.12+vS.x),6.))*on; }
        /* street canyon glow rising between the blocks */
        col+=(treeCol(vP.z+vP.x)*.16+vec3(.30,.11,.05))*exp(-vU.y*.065)*on;
      }
      gl_FragColor=vec4(haze(col,vP),1.);
    }`), n)
  m.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(M), 16); m.frustumCulled = false
  return m
}
