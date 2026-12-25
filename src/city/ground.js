// Wet asphalt with a real planar reflection (low-res mirrored render, mip-blurred + vertically smeared in the shader).
import * as THREE from 'three'
import { PLAZA } from '../layout.js'
import { smooth } from '../show.js'
export const CROSS = [4, -50.5, -127.5, -204.5, -249]
export class Ground {
  constructor(ctx, C) {
    this.ctx = ctx; this.on = ctx.tier !== 'low'; this.scale = ctx.tier === 'high' ? .42 : .32
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter })
    this.cam = new THREE.PerspectiveCamera(); this.M = new THREE.Matrix4(); this.hide = []; this.was = []
    this.u = { tRef: { value: this.rt.texture }, uM: { value: this.M }, uOn: { value: this.on ? 1 : 0 } }
    const geo = new THREE.PlaneGeometry(700, 640, 1, 1); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, -270)
    const mat = C.mat(`varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, `
      varying vec3 vP; uniform sampler2D tRef; uniform mat4 uM; uniform float uOn;
      float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h12(i),h12(i+vec2(1.,0.)),f.x),mix(h12(i+vec2(0.,1.)),h12(i+vec2(1.,1.)),f.x),f.y); }
      float fb(vec2 p){ return vn(p)*.55+vn(p*2.3+7.1)*.28+vn(p*5.1+3.7)*.17; }
      float ln(float x,float w,float a){ return smoothstep(w+a,w-a,abs(x)); }
      void main(){
        vec2 p=vP.xz; float ax=abs(p.x), dist=distance(vP,cameraPosition); vec3 V=(vP-cameraPosition)/dist; vec2 fw=fwidth(p); float a=max(max(fw.x,fw.y),.004), fine=1.-smoothstep(.015,.07,a);
        float street=step(${(-252).toFixed(1)},p.y), rp=length(p-vec2(0.,${PLAZA.z.toFixed(1)}));
        float n1=fb(p*.33), n2=fb(p*1.9+4.), g=mix(.5,h12(floor(p*46.)),fine);
        float side=street*smoothstep(5.75-a,5.75+a,ax);
        /* ---- material */
        float pud=smoothstep(.47,.60,n1+.10*(n2-.5)-.06*side); vec3 alb=vec3(.026,.027,.036)*(.75+.5*g); float rough=.55;
        if(street>.5){
          float worn=smoothstep(.30,.62,n2+.18);
          float m=ln(ax-1.95,.07,a)*step(fract(p.y*.125),.55)+ln(ax-5.25,.07,a)+ln(p.x,.06,a);
          float cz=9.; ${CROSS.map(z => `cz=min(cz,abs(p.y-(${z.toFixed(1)})));`).join('')}
          m=mix(m,ln(abs(fract(p.x/1.1)-.5)-.0,.27,a/1.1),step(cz,1.9)*step(ax,5.0)); m=max(m,step(ax,5.0)*ln(cz-3.0,.17,a)*step(.0,1.));
          alb=mix(alb,vec3(.42,.43,.47),clamp(m,0.,1.)*worn*(1.-side));
          vec2 tq=p*vec2(1.,2.)/.62; tq.x+=.5*step(1.,mod(tq.y,2.)); vec2 tp=fract(tq); float j=1.-step(.03+a,tp.x)*step(.05+a*2.,tp.y); vec3 pv=vec3(.060,.056,.070)*(.72+.5*h12(floor(tq)))*(1.-.55*j*fine);
          alb=mix(alb,pv,side); 
          /* tactile strip */
          alb=mix(alb,vec3(.30,.20,.03),side*ln(ax-9.2,.16,a)*(.55+.45*step(.3,fract(p.y*6.))*fine+.2*(1.-fine)));
        } else {
          float an=atan(p.y-(${PLAZA.z.toFixed(1)}),p.x), ring=fract(rp/3.4), k=floor(rp/3.4), sp=fract(an*(6.+k*3.)*1.9099+h11(k)); float j=1.-smoothstep(0.,.02+a*.3,min(ring,1.-ring))*smoothstep(0.,.03+a/max(rp,1.)*4.,min(sp,1.-sp));
          alb=mix(vec3(.050,.046,.062),vec3(.098,.090,.108),step(.5,fract(k*.5)))*(.8+.4*g)*(1.-.5*j*(1.-smoothstep(.1,.5,a)));
          float star=smoothstep(.08+a,.08-a,abs(abs(sin(an*8.))-.98+rp*.022))*step(rp,29.)*step(17.,rp); alb=mix(alb,vec3(.28,.25,.33),star*.6);
          pud=smoothstep(.42,.60,n1);
        }
        /* ---- snow: banked at kerbs, in corners, over the plaza rim; tyre-cleared lanes */
        float bank=street*max(smoothstep(.95,.0,abs(ax-5.72)-.12*n2),max(smoothstep(1.3,0.,abs(ax-12.3)),.55*side*smoothstep(1.7,.6,abs(ax-7.2)))) + (1.-street)*(smoothstep(30.,37.,rp)*.40+.30*smoothstep(.40,.62,n1)*smoothstep(26.,34.,rp))*(1.-.92*step(-345.,p.y)*smoothstep(11.5,9.,ax+2.*(n2-.5)))*(1.-.9*smoothstep(3.4,2.2,abs(ax-abs(p.y+345.)*1.1)*.7+n2));
        float dust=.30*side+.16*street-.05*(1.-street)+.10*street*(ln(ax-1.95,.5,.4)+ln(p.x,.5,.4));
        float sn=smoothstep(.52,.66,(n2*.62+n1*.38)*.72+bank*.62+dust*.22-.06*pud+(g-.5)*.05);
        alb=mix(alb,vec3(.60,.65,.78)*(.86+.22*g),sn);
        /* ---- normal */
        vec2 e=vec2(.05,0.); vec2 nn=vec2(vn(p*9.+e.xy)-vn(p*9.-e.xy),vn(p*9.+e.yx)-vn(p*9.-e.yx))*fine*.9+(vec2(vn(p*2.6+1.),vn(p*2.6+9.))-.5)*.35;
        /* drops of melting snow: expanding rings in puddles */
        vec2 rq=p*1.15, ri=floor(rq); float rh=h12(ri); vec2 rc=rq-ri-.5-(vec2(rh,h12(ri+5.))-.5)*.4; float rt=fract(uTime*.75+rh*7.), rd=length(rc); float rp2=sin((rd-rt*.5)*46.)*smoothstep(.09,0.,abs(rd-rt*.5))*(1.-rt)*pud*fine; nn+=rc/max(rd,.02)*rp2*.9;
        float wob=mix(.62,.12,pud); nn*=wob;
        vec3 light=cityLight(vP+vec3(0.,.6,0.),vec3(0.,1.,0.));
        vec3 em=vec3(0.);
        if(street<.5){ /* lamp pools + LED rings and rays let into the paving, racing outward on the beat */
          float la=atan(-(p.y+345.),p.x), li=clamp(floor((la+.7)/.413+.5),0.,11.); float lp=-.7+li*.413; vec2 lq=vec2(cos(lp)*25.,-345.-sin(lp)*25.); float l2=dot(p-lq,p-lq); light+=vec3(1.,.58,.28)*1.5*cityOn(p.y,.4)/(1.+l2*.16);
          float on=cityOn(p.y,.3), rr=ln(rp-18.6,.09,a)+ln(rp-23.2,.07,a)+ln(rp-31.,.10,a)+ln(rp-39.,.07,a); float seg=smoothstep(.08,.16,abs(fract(la*(rp<20.?30.:(rp<25.?40.:55.))/3.14159*.5)-.5)); 
          float ry=abs(fract(la*24./6.28318)-.5)*6.28318/24.*rp; float rays=smoothstep(.055+a,.055-a,abs(ry-0.))*step(18.6,rp)*step(rp,39.); float w=fract(beatPhase()-(rp-18.)*.045); float pulse=.35+2.2*pow(1.-w,4.);
          em=treeCol(p.y*.3+rp*3.+uTime*4.)*(rr*seg*1.6+rays*.9)*pulse*on*min(1.,.12/max(a,.03)+.35)*(1.-.65*sn); }
        vec3 col=alb*light;
        /* ---- reflection */
        float cosv=max(.0,-V.y); float F=.16+.84*pow(1.-cosv,3.4); float wet=mix(.60,1.,pud)*(1.-sn*.93)*mix(1.,.72,side);
        vec3 rfl=vec3(0.), mir=vec3(0.);
        if(uOn>.001){
          vec4 q=uM*vec4(vP,1.); vec2 uv=q.xy/max(q.w,.01); float near=clamp(9./dist,.12,1.);
          uv+=vec2(nn.x*.020,nn.y*.075)*near; float sp=mix(.150,.026,pud)*mix(.55,1.,near); float jit=(h12(gl_FragCoord.xy*.73+floor(p.x*31.))-.5)*.9; float lod=mix(2.6,.4,pud); float tw=0.;
          for(int i=0;i<7;i++){ float s=(float(i)-3.+jit)/3.; float w=1.-abs(s)*.72; vec2 o=vec2(nn.y*.018*s,s*sp+abs(s)*sp*.25); mir+=clamp(textureLod(tRef,clamp(uv+o,vec2(.002),vec2(.998)),lod+abs(s)*1.2).rgb,vec3(0.),vec3(9.))*w; tw+=w; }
          mir/=tw;
        }
        if(uOn<.999){ /* cheap tier: analytic mirror of the wall light-field + stretched tree light */
          vec3 r=vec3(V.x+nn.x*.08,-V.y,V.z); float tx=(12.5-ax*sign(p.x)*sign(r.x))/max(.02,abs(r.x)); vec3 h=vP+r*tx; float sd=step(0.,r.x);
          rfl=(lm(sd,h.y,h.z)+lm(sd,h.y+4.,h.z)*.7+lm(sd,max(0.,h.y-3.),h.z)*.7)*cityOn(h.z,.5)*exp(-tx*.012)*street;
          float tt=(7.2-ax*sign(p.x)*sign(r.x))/max(.02,abs(r.x)); vec3 h2=vP+r*tt; rfl+=treeCol(h2.z)*exp(-sq((h2.y-4.)/4.5))*pow(.5+.5*cos(h2.z*.8976),3.)*1.6*cityOn(h2.z,.4)*street;
          vec3 pt=vec3(0.,18.,-345.)-vP; rfl+=vec3(1.,.55,.25)*pow(max(0.,dot(normalize(vec3(r.x,.0,r.z-1e-4)),normalize(vec3(pt.x,0.,pt.z-1e-3)))),260.)*cityOn(-345.,.2)*.9;
          rfl+=hazeCol(vec3(vP.x,10.,vP.z-60.));
          rfl=min(rfl,vec3(6.));
        }
        rfl=mix(rfl,mir,uOn);
        rfl+=mix(vec3(1.,.07,.06),vec3(1.,.45,.2),.5*smoothstep(.55,.85,vn(vec2(p.x*4.,p.y*.5+9.))))*uGate*street*exp(-sq(p.x/(4.5+.10*(p.y+34.))))*smoothstep(-35.,-29.,p.y)*exp(-max(0.,p.y+34.)/26.)*(.35+.9*vn(vec2(p.x*2.6+nn.x*3.,p.y*.35)))*.26/max(F,.2);
        col=col*(1.-.45*wet*F)+rfl*F*wet*1.55;
        col+=em;
        /* glints on wet grain and snow crystals */
        float gl=step(.9975,h12(floor(p*26.)))*fine*(.3+.7*sin(uTime*2.+p.x*40.+p.y*9.)); col+=light*gl*.9*(sn+.4);
        gl_FragColor=vec4(haze(col,vP),1.);
      }`, this.u)
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5
    ctx.bus.on('resize', () => this.resize()); this.resize()
  }
  resize() { const s = this.ctx.u.uRes.value; if (this.on) this.rt.setSize(Math.max(8, s.x * this.scale | 0), Math.max(8, s.y * this.scale | 0)) }
  render() {
    const { ctx, cam, M } = this, y = ctx.camera.position.y; this.u.uOn.value = this.on ? 1 - smooth(18, 24.5, y) : 0 // above the roofs: analytic reflection only, the target is stale
    if (this.u.uOn.value <= 0) return
    const sky = ctx.modules.sky; if (sky && !this.skyHidden) { this.skyHidden = 1; for (const m of [sky.dr?.mesh, sky.fw?.objects?.[0]]) if (m) this.hide.push(m) }
    const src = ctx.camera; cam.projectionMatrix.copy(src.projectionMatrix); cam.projectionMatrixInverse.copy(src.projectionMatrixInverse); cam.near = src.near; cam.far = src.far
    _r.extractRotation(src.matrixWorld); _p.setFromMatrixPosition(src.matrixWorld)
    _f.set(0, 0, -1).applyMatrix4(_r); _u.set(0, 1, 0).applyMatrix4(_r); _f.y *= -1; _u.y *= -1; cam.position.set(_p.x, -_p.y, _p.z); cam.up.copy(_u.negate()); _t.copy(cam.position).add(_f); cam.lookAt(_t); cam.updateMatrixWorld()
    M.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse)
    const u = ctx.u, px = u.uPx.value, rx = u.uRes.value.x, ry = u.uRes.value.y, R = ctx.renderer
    u.uPx.value = px * this.scale; u.uRes.value.set(this.rt.width, this.rt.height); this.hide.forEach((m, i) => { this.was[i] = m.visible; m.visible = false })
    const old = R.getRenderTarget(); R.setRenderTarget(this.rt); R.clear(); R.render(ctx.scene, cam); R.setRenderTarget(old)
    u.uPx.value = px; u.uRes.value.set(rx, ry); this.hide.forEach((m, i) => { m.visible = this.was[i] })
  }
}
const _r = new THREE.Matrix4(), _p = new THREE.Vector3(), _f = new THREE.Vector3(), _u = new THREE.Vector3(), _t = new THREE.Vector3()
