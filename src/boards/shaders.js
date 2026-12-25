// GLSL for the boards. All colours linear HDR; photos go through the inverse of post.js' tone curve so they arrive on screen untouched.
export const COMMON = /* glsl */`
precision highp float;
#define PI 3.14159265
float h1(float n){ return fract(sin(n*127.1)*43758.5453); }
float h2(vec2 p){ p = fract(p*vec2(.1031,.1030)); p += dot(p, p.yx+33.33); return fract((p.x+p.y)*p.x*7.13); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return vn(p)*.55+vn(p*2.1+7.)*.3+vn(p*4.3+3.)*.15; }
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }
/* inverse of ACES(x*.82): display = .78 * photo */
vec3 photo(vec3 c, float gain){
  c = c*gain; c = c/(1.+max(c-.8,0.)*.9)*.78; c = clamp(c, 0., .8);
  vec3 a = 2.51-2.43*c, b = .03-.59*c;
  return max((-b+sqrt(b*b+.56*a*c))/(2.*a)/.82, 0.);
}
/* RGB LED triads; fades itself out before it can alias */
vec3 ledMask(vec2 p, float pitch, float px){
  vec2 f = fract(p/pitch)-.5; float k = smoothstep(2.2, 5., pitch/px);
  vec3 d = abs(f.x-vec3(-.3,0.,.3)); vec3 m = smoothstep(vec3(.2),vec3(.09),d)*smoothstep(.47,.36,abs(f.y));
  return mix(vec3(1.), m*3.1, k*.85);
}
float seams(vec2 p, float px){ vec2 g = abs(fract(p/vec2(1.72,1.45)+.5)-.5)*vec2(1.72,1.45); return 1.-.35*smoothstep(.025+px,.0,min(g.x,g.y)); }
`

// shared by back wall, fx plate and cut-out: position of the reveal front
export const WIPE = /* glsl */`
uniform float uR, uS, uDur; uniform int uKind; uniform vec4 uAB; uniform vec2 uWH;
float zig(float x){ return abs(fract(x)-.5)*2.; }
float wipe(vec2 p, out float edge){
  float R=uR, d=0., W=1.; vec2 A=uAB.xy, B=uAB.zw; float r=length(p-A);
  if(R<=0.){ edge=0.; return 0.; } if(R>=1.){ edge=0.; return 1.; }
  if(uKind==0){ vec2 q=rot(-R*.75)*p; d = R*9.-max(abs(q.x)*1.25,abs(q.y)); }
  else if(uKind==1){ d = R*13.-min(length(p-A),length(p-B)); }
  else if(uKind==2){ vec2 c=floor(p/1.45); d = (R*1.35-h2(c+3.)*.55-(uWH.y-p.y)*.055)*6.; W=.1; }
  else if(uKind==3){ d = R*17.-r-fbm(p*1.1)*4.; W=.25; }
  else if(uKind==4){ d = R*13.5-(uWH.y-p.y)+sin(p.x*1.7+uS*9.)*.45; W=.8; }
  else if(uKind==5){ float a=atan(p.y-A.y,p.x-A.x); d = R*17.-r*(1.+.35*zig(a*14./6.2832)); W=.1; }
  else if(uKind==6){ float x=p.x*.85+p.y*.53, y=p.y*.85-p.x*.53; d = R*9.-abs(x+(zig(y*.45)-.5)*1.7+(zig(y*1.3)-.5)*.5); W=.12; }
  else if(uKind==7){ vec2 c=floor(p/.36); d = R*19.-(p.y+uWH.y)-h2(c)*7.; W=.6; }
  else if(uKind==8){ d = R*17.-(p.x-p.y*.35+6.5)-fbm(p*.6)*2.; W=2.6; }
  else if(uKind==9){ vec2 c=floor(p/1.22); d = R*18.-(c.y*1.22+uWH.y+1.2)-h1(c.x+2.)*5.; W=.05; }
  else if(uKind==10){ float x=p.x*.93-p.y*.37, y=p.y*.93+p.x*.37, i=floor(x/2.1+.5); float reach=smoothstep(-.1,.45,R*1.5-(6.5-y)*.05-abs(i)*.06);
     d = reach*(.18+R*R*1.5)*smoothstep(8.,2.,abs(y))*1.2-abs(x-i*2.1)+(vn(vec2(y*1.6,i))-.5)*.3; if(R>.62) d += (R-.62)*9.; W=.06; }
  else if(uKind==11){ float f=h1(floor(uS*22.)+3.); d = f<R*1.5-.2 ? 1.:-1.; W=.1; }
  else if(uKind==12){ vec2 q=p; float a=atan(q.y,q.x)+R*1.6, k=6.2832/7.; d = R*R*11.-length(q)*cos(mod(a,k)-k*.5); W=.05; }
  else if(uKind==13){ edge=0.; return 1.; }
  else { float a=atan(p.y-A.y,p.x-A.x); d = R*18.-r*(1.-.3*step(.5,fract(a*9./6.2832+uS*.1))); W=.3; }
  edge = exp(-abs(d)/(W+.12)*1.4)*(1.-smoothstep(.8,1.,R))*smoothstep(0.,.08,R);
  return smoothstep(0.,W,d);
}
uniform vec2 uCrt; // x: vertical, y: horizontal beam size (1 = normal)
uniform vec3 uTint, uAcc; uniform float uBoard, uDuo, uGain, uGainF, uTime, uBeat, uStrobe;
`

const RAY_VS = /* glsl */`varying vec3 vP; varying vec3 vE; void main(){ vP = position; vE = (inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`

export const BARS = /* glsl */`
uniform vec4 uBars; uniform float uOver, uBarOn; uniform vec2 uBarM;
float barD(vec2 p){ float o;
  if(uBarM.x>.5) o=length(p-uBars.xy*uWH)-uBars.z*uWH.x;                         // ring
  else { vec2 c=(uBars.xy+uBars.zw)*.5*uWH, h=(uBars.zw-uBars.xy)*.5*uWH; p=rot(uBarM.y)*(p-c); vec2 q=abs(p)-h; o=length(max(q,0.))+min(max(q.x,q.y),0.); }
  return abs(o+.095)-.095; }
float barFront(vec2 p){ if(uBarM.x>.5) return step(p.y,uOver*uWH.y); vec2 c=(uBars.xy+uBars.zw)*.5*uWH; float h=(uBars.w-uBars.y)*.5*uWH.y; return step((rot(uBarM.y)*(p-c)).y,-h+.195); }
const float BARZ = .22;
`

export const WINDOW = { vs: RAY_VS, fs: COMMON + WIPE + BARS + /* glsl */`
uniform sampler2D tBg, tBk; uniform vec4 uBg, uFg; uniform float uD, uRel, uPop, uBlur, uTexW, uFrame; uniform vec4 uClip;
varying vec3 vP, vE;
float gPx;
vec2 bgUv(vec2 p){ return vec2((p.x-uBg.x)/uBg.z, (uBg.y-p.y)/uBg.w); }
vec2 fgUv(vec2 p){ return vec2((p.x-uFg.x)/uFg.z, (uFg.y-p.y)/uFg.w); }
float shA(vec2 p, float wide){ vec2 uv=fgUv(p); vec2 e=smoothstep(vec2(-.02),vec2(.02),uv)*smoothstep(vec2(1.04),vec2(1.),uv); vec4 s=texture2D(tBk, clamp(uv,0.,1.)); return mix(s.r,s.b,wide)*e.x*(uClip.w>.5?smoothstep(-.02,.02,uv.y):e.y); }
vec3 bgTex(vec2 p, float lod){
  vec2 uv = bgUv(p); float ex=0.;
  if(uKind==1){ // the two dachshunds nod on the beat, alternating
    float ph=fract(uS*.5)*2., b0=exp(-fract(ph*.5)*2.*4.)*step(ph,1.), b1=exp(-fract(ph)*4.)*step(1.,ph);
    vec2 a=(p-uAB.xy)/vec2(1.5,2.1), b=(p-uAB.zw)/vec2(1.75,2.5);
    uv.y += (b0*.022+sin(uTime*2.2)*.003)*smoothstep(1.25,.45,length(a)) + (b1*.026-sin(uTime*2.2)*.003)*smoothstep(1.25,.5,length(b));
  } else if(uKind==4){ // only the river moves
    float w=smoothstep(.05,.1,uv.y)*smoothstep(.36,.3,uv.y); uv.x += w*(sin(uv.y*170.+uTime*2.6)*.0045+sin(uv.y*61.-uTime*1.7)*.005); ex=w;
  }
  vec3 c = textureLod(tBg, clamp(uv,.002,.998), lod+uBlur).rgb;
  if(uKind==2){ float n=smoothstep(.25,.6,min(c.r,c.g)-c.b); c += c*n*(.8+.8*step(.12,fract(uTime*.7))*step(.3,h1(floor(uTime*13.)))); }
  if(uKind==4) c += c*ex*(1.2+1.2*sin(uv.x*90.+uTime*3.)*sin(uv.y*230.-uTime*2.));
  if(uKind==7){ float b=smoothstep(.12,.45,c.b-c.r*.75); vec2 g=floor(uv*vec2(110.,146.)); float tw=pow(.5+.5*sin(uTime*(2.+5.*h2(g))+h2(g+9.)*40.),3.); float run=smoothstep(.12,.0,abs(fract(uv.y*.8+uS*.5)-.5)); c += c*b*(tw*3.4+run*3.+uBeat*1.); }
  if(uKind==8){ float w=smoothstep(.35,.7,c.r); c += c*w*.35*sin(uTime*1.3+uv.y*6.)*sin(uTime*.9); }
  if(uKind==11){ float w=smoothstep(.5,.0,length((uv-vec2(.46,.07))*vec2(1.6,1.6))); c += c*w*(.35+.25*sin(uTime*3.)); }
  return c;
}
vec3 scene3(vec2 p, float lod){
  vec3 rd=vec3(p,0.)-vE; vec2 k=rd.xy/max(-rd.z,1e-3); float D=uD, z=D, dep;
  vec2 q=p+k*D; for(int i=0;i<4;i++){ dep=texture2D(tBk, clamp(bgUv(q),.01,.99)).g; z=D*(1.-uRel*dep); q=p+k*z; }
  vec2 lim=uWH; vec3 col; vec2 ov=abs(q)-lim; float s=0.;
  if(max(ov.x,ov.y)<0.){
    col = photo(bgTex(q,lod), uGain);
    vec2 so = vec2(.42,-.34)*uPop*(.6+z*.5);
    s = shA(q-so,1.)*.62; col *= 1.-s*smoothstep(.05,.5,uPop);
    vec2 e=smoothstep(vec2(1.1),vec2(0.),-ov); col *= 1.-.42*max(e.x,e.y)*min(D,1.);
    float bs = 1.-smoothstep(.0,.42,barD(q-vec2(.16,-.16)*min(D,1.))); col *= 1.-bs*.5*uBarOn;
  } else { // lacquered side walls reflect the picture, with light strips
    vec2 w=(sign(k)*lim-p)/(k+sign(k)*1e-5); float d=min(w.x,w.y), al=clamp(d/D,0.,1.); vec2 h=p+k*d, n=w.x<w.y?vec2(sign(k.x),0.):vec2(0.,sign(k.y));
    col = photo(bgTex(h-n*(1.-al)*1.6, lod+2.5), uGain)*(.1+.42*al);
    float ln = smoothstep(.05,.0,abs(al-.5))+smoothstep(.05,.0,abs(al-.98)); col += uTint*ln*.9;
  }
  // white frame bars float just behind the glass
  vec2 b=p+k*BARZ; float bd=barD(b); float aa=max(gPx,.008), bm=(1.-smoothstep(-aa,aa*.2,bd-.0))*uBarOn*step(max(abs(b.x)-uWH.x,abs(b.y)-uWH.y),0.);
  if(bm>0.){ float sh=shA(b-vec2(.2,-.2)*uPop,.35)*(1.-barFront(b)); vec3 w=photo(vec3(.93,.94,.97)*(.86+.14*smoothstep(-uWH.y,uWH.y,b.y)),1.); w*=1.-.72*sh*smoothstep(.1,.6,uPop); col=mix(col,w,bm); }
  return col;
}
void main(){
  vec2 p=vP.xy; gPx=max(fwidth(p.x),fwidth(p.y));
  p /= max(uCrt.yx,vec2(1e-3)); if(max(abs(p.x)-uWH.x,abs(p.y)-uWH.y)>0.){ gl_FragColor=vec4(0.,0.,0.,1.); return; }
  float lod=log2(max(gPx/uBg.z*uTexW,.01))-.35, e, M=wipe(p,e); vec3 c;
  if(uKind==5&&uR<1.) p += normalize(p-uAB.xy)*e*.25;
  if(M<.995){
    float pitch=mix(.105,.2,uDuo); vec2 q=(floor(p/pitch)+.5)*pitch; vec3 a=scene3(q, max(lod,log2(pitch/uBg.z*uTexW)-.6));
    float l=dot(a,vec3(.3,.55,.15)); vec3 duo=mix(uTint*.02,uTint*1.5,smoothstep(.0,.9,l))+smoothstep(.55,1.1,l)*.35; a=mix(a,duo,uDuo);
    a*=ledMask(p,pitch,gPx)*seams(p,gPx)*1.05; a*=1.+.35*smoothstep(.2,.0,abs(fract(p.y*.045+uTime*.6)-.5)*2.);
    if(uKind==2&&uDuo>.5){ float f=fract(p.y/1.45); a*=.55+.45*smoothstep(0.,.05,abs(f-.5)); }
    c = M>.005? mix(a,scene3(p,lod),M) : a;
  } else c=scene3(p,lod);
  if(uKind==2&&uR>0.&&uR<1.){ // split flaps drop shut
    vec2 cel=floor(p/1.45), f=fract(p/1.45); float g=(uR*1.35-h2(cel+3.)*.55-(uWH.y-p.y)*.055)*4.; float fl=clamp(g,0.,1.); float fold=abs(fl*2.-1.); c*=mix(1.,.25+.75*fold,step(.01,fl)*step(fl,.99)); c*=1.-.7*smoothstep(.03,.0,abs(f.y-.5))*(1.-smoothstep(.8,1.,uR)); }
  if(uKind==5){ // comic red burst behind, everything else stays
    vec2 q=p-uAB.xy; float a=atan(q.y,q.x), ray=smoothstep(.46,.5,zig(a*18./6.2832+uS*.12)), env=smoothstep(-.1,.15,uS)*(1.-smoothstep(.55,1.1,uS)); c=mix(c, uAcc*0.+vec3(1.,.02,.015)*(.55+.5*ray), env*ray*.75*smoothstep(1.5,5.,length(q))); }
  if(uKind==6){ float fl=exp(-max(uS,0.)*5.)*step(0.,uS)+exp(-abs(uS-1.)*9.)*.5; c+=uTint*fl*.25*uStrobe; }
  if(uKind==12){ c+=vec3(1.)*exp(-max(uS-.12,0.)*7.)*step(.12,uS)*1.4*uStrobe; }
  if(uKind==14){ vec2 q=p-uAB.xy; float a=atan(q.y,q.x), ray=smoothstep(.3,.7,zig(a*12./6.2832+uS*.06)); float env=smoothstep(0.,.6,uS)*(.5+.5*uBeat); c+=mix(uTint,vec3(1.),.3)*ray*.10*env*smoothstep(1.,7.,length(q)); }
  if(uKind==11&&uR<1.) c*=mix(.12,1.,M);
  vec3 ec = uKind==3?vec3(3.2,1.1,.2):uKind==6?vec3(3.,2.7,1.4):uKind==10?vec3(2.6,.8,.25):uKind==8?vec3(1.9,1.2,.55):uTint*2.2+.35; c+=ec*e*(uKind==8?.55:1.);
  c+=uTint*(1.-min(uCrt.x,uCrt.y))*2.5+vec3(1.)*(1.-uCrt.x)*(uCrt.x<.98?3.:0.);
  gl_FragColor=vec4(c*uBoard,1.);
}` }

// plate at the bezel face: drop shadow onto the housing + light drawings around the frame (behind Wei Yu)
export const FX = { vs: RAY_VS, fs: COMMON + WIPE + /* glsl */`
uniform sampler2D tBk; uniform vec4 uFg, uClip; uniform float uPop; varying vec3 vP, vE;
float seg(vec2 p, vec2 a, vec2 b){ vec2 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.)); }
float rbox(vec2 p, vec2 b, float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
void main(){
  vec2 p=vP.xy, uv=vec2((p.x-.22*uPop-uFg.x)/uFg.z,(uFg.y-p.y-.2*uPop)/uFg.w); float in01=step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);
  float win=max(abs(p.x)-uWH.x,abs(p.y)-uWH.y), bez=step(0.,win)*step(max(abs(p.x)-uWH.x,abs(p.y)-uWH.y),.3);
  float sh=texture2D(tBk,clamp(uv,0.,1.)).r*in01*bez*.75*smoothstep(.1,.7,uPop); vec3 c=vec3(0.); float s=uS, on=step(-.2,s)*step(s,uDur+.4);
  if(uKind==6&&on>.5){ // lightning crawls round the frame
    float T=floor(uTime*17.); float env=exp(-max(s,0.)*2.6)*step(0.,s)+exp(-max(s-1.,0.)*4.)*step(1.,s)*.8;
    float n=(vn(p*1.3+T*7.1)-.5)*.9+(vn(p*4.+T*3.7)-.5)*.35, d=abs(rbox(p,uWH+.34,.6)+n); float gate=smoothstep(.3,.65,vn(vec2(atan(p.y,p.x)*2.2,T*1.7)));
    c+=(vec3(1.,.93,.6)*.045/(d+.02)+uTint*.035/(d+.09))*gate*env*smoothstep(1.35,.6,win);
    vec2 A=uAB.xy; for(int i=0;i<3;i++){ float f=float(i); vec2 e=A+vec2(cos(1.2+f*.9),sin(1.2+f*.9))*9.; vec2 q=p+(vec2(vn(p*1.1+T+f*9.),vn(p.yx*1.1-T-f*5.))-.5)*1.5; c+=vec3(1.,.9,.5)*.02/(seg(q,A,e)+.015)*env*step(.35,h1(T+f*13.))*.6; }
  } else if(uKind==11&&on>.5){ // neon outline strikes, buzzes
    float T=floor(uTime*24.), st=s<.55?step(.45,h1(T)):1.; st*=1.-.35*step(.93,h1(T+5.)); float a=atan(p.y,p.x)/6.2832+.5; float grow=step(a,s*2.2+.4);
    float d=abs(rbox(p,uWH-vec2(.38),.8)), d2=abs(rbox(p,uWH-vec2(.62),.6)); c+=(vec3(1.,.55,.4)*smoothstep(.05,.02,d)*2.6+uTint*.035/(d*d+.03))*st*grow+(uAcc*smoothstep(.04,.015,d2)*1.8+uAcc*.012/(d2*d2+.03))*st*step(.12,s); c*=step(win,.02);
  } else if(uKind==12&&on>.5){ // viewfinder
    vec2 q=abs(p); vec2 m=uWH-vec2(.62,.62); float L=1.25; float k=min(max(abs(q.x-m.x),max(q.y-m.y,m.y-L-q.y)),max(abs(q.y-m.y),max(q.x-m.x,m.x-L-q.x)));
    float vis=smoothstep(.2,.35,s); c+=vec3(1.)*smoothstep(.05,.02,k)*vis*1.1; vec2 r=p-vec2(-m.x+.45,m.y-.45); c+=vec3(3.,.05,.05)*smoothstep(.17,.13,length(r))*vis*step(.5,fract(s*2.));
    vec2 f=p-uAB.zw; float fs=mix(2.9,2.1,smoothstep(.1,.35,s)); vec2 g=abs(f)-fs; float fd=max(g.x,g.y), cor=step(fs*.62,min(abs(f.x),abs(f.y))); c+=vec3(1.,.8,.1)*smoothstep(.05,.02,abs(fd))*cor*smoothstep(.05,.15,s)*(s<.4?step(.4,fract(s*9.)):1.)*.0;
  } else if(uKind==13&&on>.5){ float d=abs(length(p-uAB.zw)-mix(4.2,3.0,smoothstep(-.1,.35,s))); c+=vec3(1.)*smoothstep(.04,.015,d)*smoothstep(-.1,.1,s)*(1.-smoothstep(.5,.75,s))*.8*step(win,0.); }
  else if(uKind==14&&on>.5){ float a=atan(p.y,p.x), run=pow(zig(a/6.2832*3.-s*.7),8.); c+=mix(uTint,vec3(1.),.4)*run*.05/(abs(rbox(p,uWH+.42,.6))+.03)*smoothstep(0.,.3,s)*smoothstep(1.25,.5,win); }
  else if(uKind==5&&on>.5){ float a=atan(p.y-uAB.y,p.x-uAB.x), ray=smoothstep(.3,.5,zig(a*18./6.2832+s*.12)), env=exp(-max(s,0.)*3.)*step(0.,s); c+=vec3(2.,.05,.03)*ray*env*step(0.,win)*smoothstep(1.4,.2,win)*.8; }
  float e, M=wipe(p,e); c+=uTint*e*step(0.,win)*smoothstep(1.2,.1,win)*1.2;
  c*=min(uCrt.x,uCrt.y)*uBoard; if(max(sh,max(c.r,max(c.g,c.b)))<.003) discard;
  gl_FragColor=vec4(c,sh*uBoard);
}` }

export const CUT = { vs: COMMON + /* glsl */`
uniform vec4 uFg, uClip; uniform vec2 uWH, uCrt; uniform sampler2D tBk; uniform float uPop, uRelF, uTime; uniform vec2 uPin; varying vec2 vUv; varying vec3 vP, vE; varying float vZ;
void main(){ vUv=vec2(uv.x,1.-uv.y); float r=textureLod(tBk,vUv,0.).a; vec3 p=vec3(uFg.x+vUv.x*uFg.z, uFg.y-vUv.y*uFg.w, 0.);
  float k=1.; if(uClip.x>.5) k*=smoothstep(0.,3.4,p.x+uWH.x); if(uClip.y>.5) k*=smoothstep(0.,3.4,uWH.x-p.x); k*=smoothstep(0.,uPin.y,p.y-uPin.x);
  p.z=.03+uPop*k*(1.+uRelF*(r-.5)+.03*sin(uTime*.9)); vZ=p.z; p.xy*=uCrt.yx; vP=p; vE=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
fs: COMMON + WIPE + BARS + /* glsl */`
uniform sampler2D tFg, tBk; uniform vec4 uFg, uClip; uniform float uPop, uBlur, uTexW; varying vec2 vUv; varying vec3 vP, vE; varying float vZ;
void main(){
  vec3 rd=vP-vE; vec2 k=rd.xy/max(-rd.z,1e-3), p0=vP.xy+k*vP.z; float px=max(fwidth(vP.x),fwidth(vP.y));
  if(uClip.x>.5&&vP.x<-uWH.x||uClip.y>.5&&vP.x>uWH.x||uClip.z>.5&&vP.y<-uWH.y) discard;
  vec2 b=p0+k*BARZ; float inw=step(max(abs(b.x)-uWH.x,abs(b.y)-uWH.y),0.), front=barFront(b)*uBarOn*inw, bd=barD(b); float hole=front*(1.-smoothstep(-px*.3,px*.9,bd)); if(hole>.99) discard;
  float lod=log2(max(px/uFg.z*uTexW,.01))-.35, e, M=wipe(vP.xy,e); { float q=smoothstep(.2,.5,uR); M=max(M,q); e*=1.-q*.8; }
  vec4 t=textureLod(tFg,vUv,lod+uBlur); vec3 c=photo(t.rgb,uGainF); float a=t.a;
  if(M<.995){ float pitch=mix(.105,.2,uDuo); vec2 q=(floor(vP.xy/pitch)+.5)*pitch, uq=vec2((q.x-uFg.x)/uFg.z,(uFg.y-q.y)/uFg.w); vec4 t2=textureLod(tFg,uq,max(lod,log2(pitch/uFg.z*uTexW)-.6)); vec3 d=photo(t2.rgb,uGainF);
    float l=dot(d,vec3(.3,.55,.15)); vec3 duo=mix(uTint*.02,uTint*1.5,smoothstep(.0,.9,l))+smoothstep(.55,1.1,l)*.35; d=mix(d,duo,uDuo)*ledMask(vP.xy,pitch,px)*seams(vP.xy,px)*1.05; c=mix(d,c,M); a=mix(max(t2.a,t.a*.0),a,M); }
  a*=1.-hole; if(a<.02) discard;
  float wr=texture2D(tBk,vUv).b; c*=1.-.35*front*(1.-smoothstep(0.,.3,bd));                 // contact shadow of the bar in front
  c+=uTint*(1.-smoothstep(.35,.95,wr))*.07*smoothstep(.2,1.,uPop)*(1.-uDuo);               // a breath of sign light on the outline only
  if(uKind==12) c+=vec3(1.)*exp(-max(uS-.12,0.)*9.)*step(.12,uS)*.5*uStrobe;
  float cl=min(uCrt.x,uCrt.y); c+=(uTint+1.)*(1.-cl)*2.; c+=uTint*e*.6*(uKind==11?0.:1.);
  gl_FragColor=vec4(c*uBoard,a);
}` }

// gag objects (instanced). premultiplied: additive glows output alpha 0
export const GAG = { vs: COMMON + /* glsl */`
attribute vec4 aS; attribute float aN, aPart; uniform float uS, uDur, uTime, uPop, uBeat; uniform int uKind; uniform vec4 uAB, uFace; uniform vec2 uWH; uniform vec3 uTint, uAcc;
varying vec2 vUv; varying vec4 vC; varying vec3 vN, vL; varying float vSh; 
void main(){
  vUv=uv*2.-1.; float s=uS, i=aN, part=0., sh=0., sz=0., ax=0., ay=0., az=0., asp=1.; vec3 c=vec3(0.), col=uTint; float al=0.; vec2 A=uAB.xy, B=uAB.zw; float side=aS.x<.5?-1.:1.;
  if(uKind==0){ float l=fract(aS.x+s*.14); c=vec3((aS.y-.5)*11.,mix(-7.,8.,l),1.+aS.z*4.); sz=(.03+.05*aS.w)*step(i,40.); al=sin(l*PI)*1.6; col=mix(uTint,uAcc,aS.w); }
  else if(uKind==1){ float l=fract(aS.x+s*.12); c=vec3((aS.y-.5)*11.,mix(-7.,8.,l),1.+aS.z*4.); sz=(.03+.05*aS.w)*step(i,30.); al=sin(l*PI)*1.3; col=mix(vec3(1.),uTint,aS.w); }
  else if(uKind==2){ // flaps shed by the split-flap board
    float t0=aS.x*.6, l=(s-t0+.1)/1.6; float o=step(0.,l)*step(l,1.)*step(i,44.); vec2 p=(aS.yz-.5)*2.*uWH; c=vec3(p.x*(1.+l*.5),p.y+l*1.5-l*l*9.,.5+l*5.5); sz=.34*o*(1.-l*.4); sh=1.; asp=1.45; ax=l*9.*(aS.w+.4); ay=l*5.*side; al=o; col=aS.w>.75?uTint:aS.w>.6?vec3(.9):vec3(.03,.03,.045); }
  else if(uKind==3){ if(i<16.){ float l=fract(aS.x+s*.2); c=vec3(A.x+sin(l*5.+aS.y*9.)*.5*l+(aS.z-.4)*l*3.,A.y+.6+l*7.5,.6+l*2.); sz=.7+l*1.9; sh=5.; al=sin(l*PI)*.11*step(-.2,s); col=vec3(.75,.6,.5); az=aS.w*6.; }
    else if(i<17.){ c=vec3(B,uPop+.5); sz=.7+.1*uBeat; sh=0.; al=.3*smoothstep(.5,1.,s); col=vec3(1.,.5,.04); } else if(i<18.){ c=vec3(B+vec2(.12,.14),uPop+.6); sz=.5*(.7+.5*uBeat); sh=6.; al=1.5*smoothstep(.6,1.,s); col=vec3(1.,.85,.35); az=s*.4; }
    else { float l=fract(aS.x+s*(.22+aS.y*.2)); c=vec3(A.x+(aS.z-.5)*3.+sin(l*7.+aS.w*9.)*.9+l*(aS.y-.3)*5.,A.y+l*13.,.4+l*4.5); sz=(.03+.04*aS.w)*(1.-l*.6); al=3.5*(1.-l)*step(-.3,s); col=vec3(1.,.32,.06); } }
  else if(uKind==4){ float l=fract(aS.x+s*.1); c=vec3((aS.y-.5)*12.,mix(-6.,8.5,l),1.+aS.z*4.5+l); sz=.05+.16*aS.w*aS.w; sh=aS.w>.6?7.:0.; al=sin(l*PI)*(aS.w>.6?.16:1.4); col=aS.y<.35?vec3(1.,.15,.55):aS.y<.7?uTint:uAcc; }
  else if(uKind==5){ // ribbons thrown out of the red bag
    float l=clamp((s-aS.x*.18)/1.7,0.,1.); float an=mix(.15,2.6,aS.y); vec2 v=vec2(cos(an),sin(an))*(6.+9.*aS.z); c=vec3(A+v*l*(1.-l*.25)+vec2(0.,-9.*l*l),.8+uPop*.5+l*(2.+4.5*aS.w)); sz=(.1+.09*aS.w)*step(.001,l)*(1.-smoothstep(.85,1.,l)); asp=.45; sh=2.; ax=l*14.*aS.w+aS.x*6.; ay=l*11.; al=1.; col=aS.z<.6?vec3(1.,.02,.02):aS.z<.8?vec3(.95):uAcc; }
  else if(uKind==6){ float n=mod(i,2.), l=(s-n)/.7; float o=step(0.,l)*step(l,1.), an=aS.x*6.283; vec2 v=vec2(cos(an),sin(an))*(3.+8.*aS.y); c=vec3(A+v*(1.-exp(-l*3.)),uPop*.6+l*3.*aS.z); sz=(.2+.35*aS.w)*(1.-l)*o; asp=.12; sh=4.; az=-an; al=4.*(1.-l)*o; col=mix(uTint,vec3(1.),.4); }
  else if(uKind==7){ // the LEDs in the photo spill into the street
    float l=fract(aS.x+s*.16); vec2 p=vec2((aS.y-.35)*9.,mix(0.,uWH.y,aS.z)); c=vec3(p*(1.+l*.55)+vec2(sin(l*6.+i)*.4,-l*l*3.),-.5+l*8.); sz=.05+.075*aS.w; al=smoothstep(0.,.12,l)*(1.-l)*6.*smoothstep(-.2,.6,s)*(.6+.4*sin(uTime*6.+i)); col=aS.w>.7?uAcc:vec3(.12,.18,1.); }
  else if(uKind==8){ if(i<18.){ float t0=i*.17, l=(s-t0+.15)/2.6, o=step(0.,l)*step(l,1.); float an=mix(-.5,3.6,aS.x), R=l*(4.5+3.5*aS.y); c=vec3(A.x*.6+cos(an)*R+sin(l*7.+i)*.4,A.y+sin(an)*R*.8+l*2.2+sin(l*9.+i*2.)*.3,-.4+l*(5.+4.*aS.z)); sz=.52*o*smoothstep(0.,.12,l)*(1.-smoothstep(.85,1.,l)*.99); asp=1.5; sh=3.; ax=sin(l*6.+i)*.6; ay=sin(l*8.+i*3.)*.9; az=(aS.w-.5)*2.+l*2.*side; al=o; col=vec3(.86,.76,.58); }
    else { float l=fract(aS.x+s*.09); c=vec3((aS.y-.5)*11.,mix(-6.5,7.5,l)+sin(l*9.+i)*.3,.5+aS.z*5.); sz=.025+.045*aS.w; al=sin(l*PI)*1.8; col=uTint; } }
  else if(uKind==9){ if(i<5.){ part=1.; vec2 h=i<1.?vec2(-3.4,4.9):i<2.?vec2(-2.1,4.9):i<3.?vec2(3.3,3.4):i<4.?vec2(-3.6,-.6):vec2(3.7,-2.6); float t0=i*.09, p=clamp((s-t0+.05)*2.2,0.,1.), k=1.-pow(1.-p,3.)*cos(p*7.); float hit=(i<3.)?exp(-fract(s-i*.333)*5.)*step(1.,s)*step(fract((floor(s-i*.333))*.3333+i*.3333),.1):0.; c=vec3(h.x,h.y+hit*.55+sin(uTime*1.4+i*2.)*.1,mix(-1.,2.1+i*.18,k)); sz=.56*step(.001,p); ay=(1.-k)*3.+sin(uTime*.8+i)*.42; ax=.18+sin(uTime*.7+i*2.)*.12; al=1.; col=mod(i,2.)<1.?vec3(1.,.42,.02):vec3(.75,.13,.03); sh=mod(i,2.)<1.?8.:9.; }
    else if(i<30.){ part=2.; float q=mod(i,3.), beat=floor((i-5.)/3.)*.42+.75+q*.333, l=(s-beat)/.9, o=step(0.,l)*step(l,1.); vec2 h=q<1.?vec2(-3.4,4.9):q<2.?vec2(-2.1,4.9):vec2(3.3,3.4); c=vec3(h.x+(aS.x-.5)*2.*l,h.y+.7+l*4.6-l*l*5.5,2.2+q*.18+l*2.2); sz=.36*o*(1.-smoothstep(.8,1.,l)); ay=l*13.+i; al=o; col=vec3(1.,.62,.06); sh=10.; } }
  else if(uKind==10){ float l=clamp((s-aS.x*.12)/1.5,0.,1.), an=aS.y*6.283; vec2 v=vec2(cos(an),sin(an)*.8+.5)*(5.+7.*aS.z); c=vec3(vec2(0.,-1.)+v*(1.-exp(-l*2.4)),.5+l*6.*aS.w); sz=(.03+.06*aS.w)*step(.001,l)*(1.-l); al=5.*(1.-l); col=aS.z>.6?uTint*1.3:uAcc; }
  else if(uKind==11){ if(i<14.){ float l=fract(aS.x+s*.22); c=vec3((aS.y-.5)*7.+sin(l*5.+i)*.4,-3.4+l*6.5,.8+aS.z); c.x+=sign(c.x)*2.2; sz=.6+l*1.5; sh=5.; al=sin(l*PI)*.07; col=vec3(.9,.75,.75); az=aS.w*6.; } else { float l=clamp((s-aS.x*.7)/.7,0.,1.); vec2 e=aS.y<.5?vec2(side*uWH.x,(aS.z-.5)*2.*uWH.y):vec2((aS.z-.5)*2.*uWH.x,side*uWH.y); c=vec3(e+vec2((aS.w-.5)*3.,1.5)*l+vec2(0.,-5.*l*l),.4+l*2.); sz=.045*(1.-l)*step(.001,l); al=5.; col=mix(uTint,uAcc,aS.w); } }
  else if(uKind==12){ float l=fract(aS.x+s*.12); c=vec3((aS.y-.5)*13.,(aS.z-.5)*17.+l*1.,2.+aS.w*4.); sz=.12+.3*aS.w*aS.w; sh=7.; al=.13*sin(l*PI); float q=fract(aS.x*7.); col=q<.35?uTint:q<.6?uAcc:q<.8?vec3(1.,.8,.2):vec3(.9); }
  else if(uKind==13){ float f=1.-smoothstep(-.3,.45,s); c=vec3((aS.y-.5)*12.,(aS.z-.35)*15.,1.+aS.w*4.); sz=mix(.05+.05*aS.x,.55+.5*aS.x,f); sh=mix(0.,7.,step(.25,f)); al=mix(1.4*(.6+.4*sin(uTime*3.+i)),.16,f)*step(i,46.); col=aS.x<.6?uTint:aS.x<.85?uAcc:vec3(.3,.7,1.); }
  else if(uKind==14){ float t0=aS.x*.5+(i<70.?0.:1.5+aS.y*.6), l=(s-t0)/2.6, o=step(0.,l)*step(l,1.); vec2 v=vec2(side*(1.5+4.5*aS.y),9.+8.*aS.z); vec2 st=vec2(-side*uWH.x*1.05,-uWH.y); st.x=side*uWH.x*-.98; float dr=1.-exp(-l*2.6*1.4); c=vec3(st+vec2(v.x*1.1,v.y)*dr*vec2(1.,1.)+vec2(sin(l*9.+i)*.5,-l*l*11.),.7+l*(1.+5.*aS.w)); sz=(.13+.1*aS.w)*o; asp=.6; sh=2.; ax=l*16.*(aS.z+.3)+i; ay=l*12.+i; al=1.; float q=fract(aS.z*9.7); col=q<.4?uTint:q<.62?vec3(.95):q<.82?uAcc:vec3(.6,.45,.95); }
  // keep the face clear
  float fd=length(c.xy-uFace.xy)/uFace.z; if(sh==3.) fd-=.9/uFace.z; float keep=smoothstep(1.,1.5,fd); if(sh<4.5||sh>7.5||sh==0.) sz*=keep; else al*=keep; if(uKind==3&&i>15.&&i<18.){ sz=max(sz,.45); al=max(al,.25*smoothstep(.5,1.,s)); }
  if(abs(aPart-part)>.5||al<=.001||sz<=0.) { gl_Position=vec4(2.,2.,2.,1.); vC=vec4(0.); vSh=0.; vN=vec3(0.); vL=vec3(0.); return; }
  vec3 p=position; vec3 n=normal; p.x*=asp; if(sh==3.){ p.z-=.0; }
  if(part>1.5||sh==3.||sh==2.||sh==1.||part>.5){ p.yz=rot(ax)*p.yz; n.yz=rot(ax)*n.yz; p.xz=rot(ay)*p.xz; n.xz=rot(ay)*n.xz; } p.xy=rot(az)*p.xy; n.xy=rot(az)*n.xy;
  vL=position; vN=n; vC=vec4(col,al); vSh=sh; gl_Position=projectionMatrix*modelViewMatrix*vec4(c+p*sz,1.);
}`, fs: COMMON + /* glsl */`
uniform float uBoard; uniform vec3 uTint; varying vec2 vUv; varying vec4 vC; varying vec3 vN, vL; varying float vSh;
void main(){ vec3 c=vC.rgb; float a=vC.a, r=length(vUv); int sh=int(vSh+.5); vec3 n=normalize(vN+vec3(0.,0.,1e-4)); if(!gl_FrontFacing&&sh>0&&sh<4) n=-n;
  vec3 L=normalize(vec3(-.4,.7,.8)); float df=max(dot(n,L),0.), sp=pow(max(dot(n,normalize(L+vec3(0.,0.,1.))),0.),24.);
  if(sh==0){ float g=exp(-r*r*4.)-.018; if(g<0.) discard; gl_FragColor=vec4(c*a*g*uBoard,0.); return; }
  if(sh==4){ float g=smoothstep(1.,0.,abs(vUv.y))*smoothstep(1.,.2,abs(vUv.x)); gl_FragColor=vec4(c*a*g*g*uBoard,0.); return; }
  if(sh==5){ float g=smoothstep(1.,.1,r)*(.4+.6*fbm(vUv*2.+vC.xy*9.)); gl_FragColor=vec4(c*a*g*uBoard,a*g*.5); return; }
  if(sh==6){ vec2 q=abs(vUv); float g=.018/(q.x*q.y*14.+.012)*smoothstep(1.,.0,r)*.45; gl_FragColor=vec4(c*a*g*uBoard,0.); return; }
  if(sh==7){ float g=smoothstep(1.,.94,r)*(.65+.35*smoothstep(.6,.95,r)); gl_FragColor=vec4(c*a*g*uBoard,0.); return; }
  if(sh==1){ c*=.35+df*.9; c+=sp*.3; c*=.5+.5*smoothstep(0.,.06,abs(vUv.y)); }
  else if(sh==2){ c*=.35+df*.85; c+=sp*.7; }
  else if(sh==3){ vec2 u=vUv*vec2(1.5,1.); float flap=abs(vUv.y-(1.-abs(vUv.x)*1.15)*.0-abs(vUv.x)*1.05+.12); c*=.34+df*.75; if(vUv.y>-.2) c*=1.-.45*smoothstep(.06,.0,abs(vUv.y-abs(vUv.x)*1.05+.05)); float se=length(u-vec2(0.,.0)); c=mix(c,vec3(.55,.02,.03)*(.4+df),smoothstep(.27,.24,se)); c*=1.-.25*smoothstep(.2,.24,se)*smoothstep(.3,.26,se); }
  else if(sh==8){ vec2 q=abs(vUv); float bd=max(q.x,q.y); c*=.28+df*.8; c*=1.-.45*smoothstep(.8,.86,bd)*step(bd,.9); vec2 z=abs(q-.72); c*=1.-.6*smoothstep(.09,.06,length(z)); // star mark, own design
     float an=atan(vUv.x,vUv.y), st=cos(floor(.5+an/1.2566)*1.2566-an)*r; float s5=smoothstep(.44,.41,mix(st,r,.35)*1.12); c=mix(c,vec3(1.1,.95,.7)*(.4+df*.6),s5); c+=sp*.4; }
  else if(sh==9){ vec2 u=vUv*vec2(1.5,2.); u.x+=step(1.,mod(u.y+2.,2.))*.5; vec2 f=abs(fract(u)-.5); c*=(.3+df*.8)*(1.-.6*smoothstep(.42,.47,max(f.x,f.y))); }
  else if(sh==10){ float R=length(vL.xy); c*=.35+df*.8+.25*smoothstep(.72,.78,R); c*=1.-.35*smoothstep(.06,.02,abs(R-.72))*step(.5,abs(vN.z)); c+=vec3(1.,.8,.4)*sp*1.4; }
  gl_FragColor=vec4(c*uBoard,1.); }` }

const MATS = /* glsl */`uniform mat4 uM[30]; uniform float uOn[15]; uniform vec3 uTints[15];`
export const FRAME = { vs: MATS + /* glsl */`
attribute vec4 aC; attribute float aI; varying vec3 vN, vW, vT, vL; varying vec4 vC; varying float vO, vH;
void main(){ int m=int(aI+.5), b=m>14?m-15:m; mat4 M=uM[m]; vec4 w=M*vec4(position,1.); vW=w.xyz; vN=mat3(M)*normal; vC=aC; vT=uTints[b]; vO=uOn[b]; vL=position; vH=aI>14.5?1.:0.; gl_Position=projectionMatrix*viewMatrix*w; }`,
fs: COMMON + /* glsl */`
uniform float uClock, uTime; varying vec3 vN, vW, vT, vL; varying vec4 vC; varying float vO, vH;
void main(){ int k=int(vC.a+.5); vec3 n=normalize(vN), v=normalize(cameraPosition-vW); if(dot(n,v)<0.) n=-n; vec3 c=vC.rgb; float fr=pow(1.-max(dot(n,v),0.),4.);
  if(k==1){ float core=max(dot(n,v),0.); gl_FragColor=vec4(mix(vT*1.5,vT*.9+.75,core*core)*vO+vT*.02,1.); return; }
  if(k==2){ gl_FragColor=vec4(c*(2.6*vO+.03),1.); return; }
  if(k==5){ float core=max(dot(n,v),0.), g=fract(vC.a)*10.; g=g>8.?0.:g; float br=.45+.75*pow(1.-fract(uClock-g*.34),1.4); gl_FragColor=vec4(mix(c*1.9,c*1.1+.75,core*core)*vO*br+c*.03,1.); return; }
  vec3 amb=vec3(.10,.09,.22)*(.6+.4*n.y)+vec3(.05,.05,.1);
  vec3 o=c*amb*2.2; float lit=vO;
  if(k==4){ o+=c*0.+vT*(.10+.55*fr)*lit*(n.z>-.2?1.:.3)+vec3(.02); }
  else if(k==3){ float g=.5+.5*sin(vL.x*3.+vL.y*2.); o=vT*vT*(.05+.02*g)*(.15+lit)+vec3(.5)*fr*.2*lit; }
  else { float under=smoothstep(-9.,-2.,vL.y); o+=vT*lit*(.035+.22*fr)*smoothstep(-6.,0.,vL.z); o+=vec3(1.,.8,.5)*lit*.03*max(n.y,0.); }
  gl_FragColor=vec4(o,1.); }` }

export const BULB = { vs: MATS + /* glsl */`
attribute vec3 aP; attribute vec2 aK; uniform float uChase, uClock; uniform vec2 uHero; varying vec2 vQ; varying vec3 vT; varying float vB; uniform float uPxW;
void main(){ int b=int(aK.y+.5); float hero=max(step(abs(aK.y-uHero.x),.1),step(abs(aK.y-uHero.y),.1)), id=aK.x; float ph=fract(id/6.-uClock*(aK.y>13.5?2.:1.)+aK.y*.17); float ch=pow(1.-ph,2.2); float alt=step(.5,fract(id*.5+.25+floor(uClock*2.)*.5)); float br=mix(ch,alt,step(.5,fract(aK.y*.333+.1)));
  vB=(.18+br*1.15)*uOn[b]; vT=uTints[b]; vQ=position.xy; gl_Position=projectionMatrix*viewMatrix*uM[b+15]*vec4(aP+vec3(position.xy*.105,.03),1.); }`,
fs: /* glsl */`precision highp float; varying vec2 vQ; varying vec3 vT; varying float vB; void main(){ float r=length(vQ); if(r>1.) discard; vec3 w=mix(vec3(1.,.86,.62),vT,.35); float core=smoothstep(1.,.1,r); vec3 c=w*(core*core*2.6+.25)*vB+vec3(.03,.026,.03)*(1.2-r)+vec3(.12)*smoothstep(.3,.0,length(vQ-vec2(-.3,.35)))*.4; gl_FragColor=vec4(c,1.); }` }

export const FAR = { vs: MATS + /* glsl */`
attribute float aI; attribute vec4 aL; uniform float uHide[15]; varying vec4 vL; varying vec3 vT; varying float vO, vI; varying vec2 vS;
void main(){ int b=int(aI+.5); vL=aL; vT=uTints[b]; vO=uOn[b]*(1.-uHide[b]); vI=aI; gl_Position=uHide[b]>.5?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*uM[b+15]*vec4(position,1.); }`,
fs: COMMON + /* glsl */`
uniform sampler2D tA; uniform vec4 uCells[15]; uniform float uChorus, uClock, uTime; uniform vec2 uCrt; varying vec4 vL; varying vec3 vT; varying float vO, vI;
vec3 pic(float i, vec2 u){ // cover-fit cell i
  vec4 c=uCells[int(i+.5)];
  float ar=(vL.z/vL.w)/(c.z/c.w); vec2 q=u-.5; if(ar<1.) q.x*=ar; else q.y/=ar; q+=.5; q=clamp(q,.01,.99);
  return textureGrad(tA,(c.xy+vec2(q.x,1.-q.y)*c.zw)/vec2(1600.,1284.),dFdx(vL.xy)*c.zw/vec2(1600.,1284.),dFdy(vL.xy)*c.zw/vec2(1600.,1284.)).rgb; }
void main(){ vec2 u=(vL.xy-.5)/max(uCrt.yx,vec2(.001))+.5, p=(u-.5)*vL.zw; if(max(abs(u.x-.5),abs(u.y-.5))>.5){ gl_FragColor=vec4(.002,.002,.004,1.); return; }
  float px=max(fwidth(p.x),fwidth(p.y)), i=vI; vec3 c;
  if(uChorus>.5){ float t=uClock+vI*.07, n=floor(t), f=fract(t), y=smoothstep(0.,.22,f); float a=mod(vI+n*4.,15.), b=mod(vI+n*4.-4.,15.); c=u.y<1.-y?photo(pic(b,vec2(u.x,u.y+y)),1.):photo(pic(a,vec2(u.x,u.y-1.+y)),1.); c*=1.+.5*exp(-f*5.); c=mix(c,vT*1.4*dot(c,vec3(.4)),exp(-f*3.)*.35); }
  else c=photo(pic(vI,u),1.);
  c*=ledMask(p,.105,px)*seams(p,px); c*=1.+.3*smoothstep(.12,.0,abs(fract(p.y*.045+uTime*.6)-.5)*2.);
  c+=(vT+1.)*(1.-min(uCrt.x,uCrt.y))*1.5;
  gl_FragColor=vec4(c*vO+vec3(.004,.004,.009),1.); }` }

export const STRIP = { vs: MATS + /* glsl */`
attribute float aI; attribute vec4 aL; uniform vec4 uTyp; varying vec2 vUv; varying vec4 vL; varying vec3 vT; varying float vO, vR, vHe;
void main(){ int b=int(aI+.5); vUv=uv; vL=aL; vT=uTints[b]; vO=uOn[b]; vR=2.; vHe=0.; if(abs(aI-uTyp.x)<.1){ vR=uTyp.y; vHe=1.; } if(abs(aI-uTyp.z)<.1){ vR=uTyp.w; vHe=1.; } gl_Position=projectionMatrix*viewMatrix*uM[b]*vec4(position,1.); }`,
fs: COMMON + /* glsl */`
uniform sampler2D tS; uniform float uTime; varying vec2 vUv; varying vec4 vL; varying vec3 vT; varying float vO, vR, vHe;
void main(){ vec2 p=vL.xy*vL.zw; float px=max(fwidth(p.x),fwidth(p.y)); vec3 t=texture2D(tS,vUv).rgb; float band=vL.z>11.?.3:.235, inB=step(vL.y,band);
  float x=vL.x, head=vR*1.15; // main copy types on left to right by columns, band slides in
  float sw=step(floor(x*24.)/24.,head-(1.-vL.y)*.12); float bl=clamp((vR-.35)*2.4,0.,1.); float bs=step(abs(x-.5)*2.,bl); float m=mix(sw,bs,inB);
  vec3 c=t*m*mix(.78,.6,inB); float edge=exp(-abs(x-head+(1.-vL.y)*.12)*26.)*step(vR,1.1)*step(0.,vR)*(1.-inB); c+=(vT+.25)*edge*1.4;
  vec3 g=mix(vec3(1.),ledMask(p,.07,px*1.4),.4); c*=g*mix(.62,1.,vHe); c+=vT*.022+vec3(.006); c*=1.-.25*smoothstep(.02+px,0.,abs(vL.y-band)*vL.w);
  gl_FragColor=vec4(c*vO+vec3(.003,.003,.006),1.); }` }

export const SPILL = { vs: /* glsl */`
uniform float uOn[15]; uniform vec3 uTints[15]; attribute float aI; varying vec2 vQ; varying vec3 vT; void main(){ int b=int(aI+.5); vQ=uv*2.-1.; vT=uTints[b]*uOn[b]; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
fs: /* glsl */`precision highp float; varying vec2 vQ; varying vec3 vT; void main(){ float r=length(vQ); float g=pow(max(1.-r,0.),2.2); if(g<.004) discard; gl_FragColor=vec4(vT*g*.32,0.); }` }
