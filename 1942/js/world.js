// 세계: 지형(CDLOD), 바다, 숲, 도시, 도로, 활주로, 구름
import * as T from '../lib/three.js?v=ea5a7a49';
import {U,GL,patch} from './atmo.js?v=ea5a7a49';
export const W=8192,N=2048,S=4;
const A='assets/';
let HD,MK,WD; // height Float32, mask bytes, world json
export let world=null;
const clamp=(x,a,b)=>x<a?a:x>b?b:x,ss=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)};
export const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
export function height(x,z){const u=(x+W/2)/S,v=(z+W/2)/S;if(u<0||v<0||u>=N-1||v>=N-1)return -60;const i=u|0,j=v|0,f=u-i,g=v-j,o=j*N+i;return (HD[o]*(1-f)+HD[o+1]*f)*(1-g)+(HD[o+N]*(1-f)+HD[o+N+1]*f)*g}
export const ground=(x,z)=>Math.max(0,height(x,z));
export function maskAt(x,z,c){const i=clamp((x+W/2)/S+.5|0,0,N-1),j=clamp((z+W/2)/S+.5|0,0,N-1);return MK[(j*N+i)*4+c]/255}
async function bmp(n,raw){const b=await(await fetch(A+n)).blob();return createImageBitmap(b,raw?{colorSpaceConversion:'none',premultiplyAlpha:'none'}:{premultiplyAlpha:'none'})}
function pixels(b){const c=document.createElement('canvas');c.width=b.width;c.height=b.height;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(b,0,0);return x.getImageData(0,0,b.width,b.height).data}
export function tex(b,o={}){const t=new T.Texture(b);t.flipY=false;t.wrapS=t.wrapT=o.clamp?T.ClampToEdgeWrapping:T.RepeatWrapping;t.colorSpace=o.srgb?T.SRGBColorSpace:T.NoColorSpace;t.anisotropy=o.an||1;t.generateMipmaps=!o.nomip;t.minFilter=o.nomip?T.LinearFilter:T.LinearMipmapLinearFilter;t.premultiplyAlpha=false;t.needsUpdate=true;return t}
export const loadTex=async(n,o)=>tex(await bmp(n,!(o&&o.srgb)),o);
export const TX={};
export async function loadWorld(prog,Q){
  const [hb,mb,cb,db,dn,tr,tn,fb,fm,xb]=await Promise.all([bmp('height.png',1),bmp('mask.jpg',1),bmp('color.webp'),bmp('det.webp',1),bmp('detn.webp',1),bmp('tree.webp'),bmp('tree_n.webp',1),bmp('facade.webp'),bmp('facade_m.webp',1),bmp('fxm.jpg',1)].map(async p=>{const r=await p;prog();return r}));
  WD=world=await(await fetch(A+'world.json')).json();prog();
  const px=pixels(hb),fi=new Uint8Array(N*N);HD=new Float32Array(N*N);const hf=new Uint16Array(N*N*2),th=T.DataUtils.toHalfFloat;const cache=new Uint16Array(4096),c2=new Uint16Array(1024);for(let i=0;i<4096;i++)cache[i]=th(i*16-64);for(let i=0;i<1024;i++)c2[i]=th(i/16);
  // PNG는 B=0,G=low,R=high (cv2 BGR 기준)
  for(let i=0;i<N*N;i++){fi[i]=px[i*4+2];const q=px[i*4]*256+px[i*4+1];HD[i]=q/16-64;hf[i*2]=cache[q>>8];hf[i*2+1]=c2[q&255]}
  {const t=new T.DataTexture(fi,N,N,T.RedFormat);t.needsUpdate=true;UT.uFi.value=t}const ht=new T.DataTexture(hf,N,N,T.RGFormat,T.HalfFloatType);ht.magFilter=ht.minFilter=T.LinearFilter;ht.needsUpdate=true;TX.h=ht;
  MK=pixels(mb);
  const nm=new Uint8Array(N*N*4);const lo=blurH();
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const o=j*N+i,l=HD[i?o-1:o],r=HD[i<N-1?o+1:o],u=HD[j?o-N:o],d=HD[j<N-1?o+N:o];let gx=(r-l)/8,gz=(d-u)/8;const q=1/Math.sqrt(gx*gx+gz*gz+1);nm[o*4]=127.5-127.5*gx*q;nm[o*4+1]=127.5-127.5*gz*q;const dh=lo[(j>>3)*256+(i>>3)]-HD[o];nm[o*4+2]=255*clamp(1-Math.max(0,dh)*.020,.38,1);nm[o*4+3]=255}
  const nt=new T.DataTexture(nm,N,N,T.RGBAFormat);nt.magFilter=T.LinearFilter;nt.minFilter=T.LinearMipmapLinearFilter;nt.generateMipmaps=true;nt.anisotropy=4;nt.needsUpdate=true;TX.n=nt;
  TX.x=tex(xb,{clamp:1});UT.uX.value=TX.x;TX.c=tex(cb,{srgb:1,clamp:1,an:4});TX.m=tex(mb,{clamp:1,an:4});TX.d=tex(db,{an:Q.an});TX.dn=tex(dn,{an:Q.an});TX.t=tex(tr,{srgb:1,clamp:1,an:2});TX.tn=tex(tn,{clamp:1});
  // facade -> 텍스처 배열
  const f=pixels(fb),m=pixels(fm),L=6,Z=512,ar=new Uint8Array(Z*Z*L*4);for(let l=0;l<L;l++)for(let y=0;y<Z;y++)for(let x=0;x<Z;x++){const a=(y*Z*L+l*Z+x)*4,o=(l*Z*Z+y*Z+x)*4;ar[o]=f[a];ar[o+1]=f[a+1];ar[o+2]=f[a+2];ar[o+3]=m[a]}
  const fa=new T.DataArrayTexture(ar,Z,Z,L);fa.format=T.RGBAFormat;fa.colorSpace=T.SRGBColorSpace;fa.wrapS=fa.wrapT=T.RepeatWrapping;fa.magFilter=T.LinearFilter;fa.minFilter=T.LinearMipmapLinearFilter;fa.generateMipmaps=true;fa.anisotropy=Q.an;fa.needsUpdate=true;TX.f=fa;
}
function blurH(){const o=new Float32Array(65536),b=new Float32Array(65536);for(let j=0;j<256;j++)for(let i=0;i<256;i++){let s=0;for(let a=0;a<8;a+=2)for(let c=0;c<8;c+=2)s+=Math.max(0,HD[(j*8+a)*N+i*8+c]);o[j*256+i]=s/16}
  for(let p=0;p<3;p++){for(let j=0;j<256;j++)for(let i=0;i<256;i++){let s=0,n=0;for(let a=-2;a<3;a++)for(let c=-2;c<3;c++){const y=j+a,x=i+c;if(x<0||y<0||x>255||y>255)continue;s+=o[y*256+x];n++}b[j*256+i]=s/n}o.set(b)}return o}
// 해 방향에 따른 산 그림자
export function bakeShadow(){const M=1024,s=U.uSun.value,out=new Uint8Array(M*M),sp=W/M,l=Math.hypot(s.x,s.z)||1e-3,dx=s.x/l,dz=s.z/l,tan=s.y/l;const D=new Float32Array(M*M).fill(-1e9);
  const xs=dx>0?[M-1,-1,-1]:[0,M,1],zs=dz>0?[M-1,-1,-1]:[0,M,1],maj=Math.abs(dx)>Math.abs(dz);const ax=maj?Math.sign(dx):dx/Math.abs(dz||1e-6),az=maj?dz/Math.abs(dx||1e-6):Math.sign(dz),step=Math.hypot(ax,az)*sp*tan;
  const go=(i,j)=>{const o=j*M+i,h=Math.max(0,HD[(j*2)*N+i*2]);const u=i+ax,v=j+az;let t=-1e9;if(u>=0&&v>=0&&u<=M-1&&v<=M-1){const i0=Math.floor(u),j0=Math.floor(v),f=u-i0,g=v-j0,i1=Math.min(M-1,i0+1),j1=Math.min(M-1,j0+1);const q=(D[j0*M+i0]*(1-f)+D[j0*M+i1]*f)*(1-g)+(D[j1*M+i0]*(1-f)+D[j1*M+i1]*f)*g;t=q-step}
    out[o]=255*(1-ss(0,14,t-h));D[o]=Math.max(t,h)};
  if(maj)for(let i=xs[0];i!==xs[1];i+=xs[2])for(let j=0;j<M;j++)go(i,j);else for(let j=zs[0];j!==zs[1];j+=zs[2])for(let i=0;i<M;i++)go(i,j);
  if(!TX.s){TX.s=new T.DataTexture(out,M,M,T.RedFormat);TX.s.magFilter=T.LinearFilter;TX.s.minFilter=T.LinearFilter;UT.uShd.value=TX.s}else TX.s.image.data.set(out);TX.s.needsUpdate=true}
export const UT={uX:{value:null},uFi:{value:null},uLv:{value:1},uPS:{value:new T.Vector2()},uH:{value:null},uN:{value:null},uC:{value:null},uM:{value:null},uD:{value:null},uDn:{value:null},uShd:{value:null},uTreeR:{value:2000},uWave:{value:null},uJet:{value:new T.Vector4()},uJetD:{value:new T.Vector2(0,1)},uSp:{value:Array.from({length:8},()=>new T.Vector4())}};
const TG=`uniform sampler2D uH,uN,uC,uM,uD,uDn,uShd,uWave,uX;uniform float uTreeR;
#define WS ${W.toFixed(1)}
vec2 wuv(vec2 p){return (p+WS*.5)/WS+.5/${N}.;}
float hgt(vec2 uv){vec2 h=texture2D(uH,uv).rg;return h.x+h.y;}
`;
const JS=`uniform vec4 uJet;uniform vec2 uJetD;float jsh(vec2 p){if(uJet.w<=0.)return 1.;vec2 js=p-uJet.xy;vec2 q=vec2(dot(js,vec2(-uJetD.y,uJetD.x)),dot(js,uJetD))/uJet.z;if(dot(q,q)>1.4)return 1.;float s=.03;float x=abs(q.x),y=q.y;
 float b=(1.-smoothstep(.17-s,.17+s,x+max(0.,y-.25)*.22))*(1.-smoothstep(.93-s,.93+s,abs(y+.0)));float w=(1.-smoothstep(-s,s,y-(.13-(x-.2)*.95)))*smoothstep(-s,s,y+.37)*(1.-smoothstep(.64-s,.64+s,x));float t=(1.-smoothstep(-s,s,y-(-.48-(x-.15)*.95)))*smoothstep(-s,s,y+.82+.0*x)*(1.-smoothstep(.46-s,.46+s,x));return 1.-uJet.w*clamp(max(b,max(w,t)),0.,1.);}
`;
/* ---------- 지형 ---------- */
export class Terrain{
  constructor(scene){Object.assign(UT.uH,{value:TX.h});UT.uN.value=TX.n;UT.uC.value=TX.c;UT.uM.value=TX.m;UT.uD.value=TX.d;UT.uDn.value=TX.dn;
    const G=32,p=[],ix=[];for(let j=0;j<=G;j++)for(let i=0;i<=G;i++)p.push(i/G,0,j/G);for(let j=0;j<G;j++)for(let i=0;i<G;i++){const a=j*(G+1)+i;ix.push(a,a+G+1,a+1,a+1,a+G+1,a+G+2)}
    const g=this.g=new T.InstancedBufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);this.at=new T.InstancedBufferAttribute(new Float32Array(3000*4),4);this.at.setUsage(T.DynamicDrawUsage);g.setAttribute('nd',this.at);
    const m=this.m=new T.ShaderMaterial({uniforms:{...U,...UT},vertexShader:`attribute vec4 nd;varying vec3 vW;`+TG+`uniform vec3 uCam;void main(){vec2 g=position.xz;vec2 q=nd.xy+g*nd.z;float d=distance(vec3(q.x,hgt(wuv(q)),q.y),uCam);float k=smoothstep(nd.w*.70,nd.w*.96,d);
      vec2 o=fract(g*16.)/16.;g-=o*k;q=nd.xy+g*nd.z;float h=textureLod(uH,wuv(q),0.).r+textureLod(uH,wuv(q),0.).g;vW=vec3(q.x,h,q.y);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
      fragmentShader:GL+TG+JS+`varying vec3 vW;uniform float uLv;uniform sampler2D uFi;
      void main(){float h=vW.y;if(h<-.05)discard;vec2 uv=wuv(vW.xz)+((texture2D(uD,vW.xz/29.+.2).rg-.5)*11.+(texture2D(uD,vW.xz/8.3).gr-.5)*4.5)/WS;float d=distance(vW,uCam);
       vec3 nt=texture2D(uN,uv).rgb;vec3 n;n.xz=nt.rg*2.-1.;n.y=sqrt(max(.02,1.-dot(n.xz,n.xz)));n=normalize(n);
       vec3 mk=texture2D(uM,uv).rgb;vec3 c=texture2D(uC,uv).rgb;float fo=mk.r,ro=mk.g;
       vec2 p=vW.xz;float mac=texture2D(uD,p/611.).r*.6+texture2D(uD,p/1733.+.3).r*.4;c*=.80+mac*.40;c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,mix(.84,1.,fo))*mix(.82,1.,fo);
       float g1=texture2D(uD,p/9.).r,g2=texture2D(uD,p/61.+.37).r;float nr=1.-smoothstep(500.,1500.,d);float gd=mix(g2,g1*.6+g2*.4,nr);
       float g3=texture2D(uD,p/21.+.61).r,g4=texture2D(uD,p/233.+.13).r;float mr=1.-smoothstep(900.,4200.,d);gd=mix(g4,gd*.62+g3*.38,mr);float gk=clamp((gd-.5)*2.9+.5,0.,1.4);float fd_=texture2D(uFi,uv).r;if(fd_>.05){float k=floor(fd_*255./28.+.5);float a=k*.785+.35;vec2 dr=vec2(cos(a),sin(a));float ph=dot(p,dr)+(g3-.5)*1.2;float w=k<4.5?3.1:4.6;float rw=.5+.5*sin(ph*6.2832/w);float fw=fwidth(ph)/w;float kk=1.-smoothstep(.22,.6,fw);c*=mix(1.,.72+.50*smoothstep(.15,.85,rw),kk);c=mix(c,c*vec3(1.22,.92,.66),(1.-smoothstep(.0,.4,rw))*kk*.55);}{float sd_=smoothstep(.30,.55,dot(c,vec3(.33)))*(1.-ro)*(1.-fo);float rp=.5+.5*sin(p.x*.9+p.y*1.7+g3*9.+g2*5.);c*=1.+(rp-.5)*.16*sd_*step(fd_,.05);c*=1.-.5*sd_*smoothstep(.70,.80,texture2D(uD,p/17.+.7).g)*step(fd_,.05);}vec3 cg=c*(.40+1.18*gk);cg=mix(cg,cg*vec3(.80,.98,.74),smoothstep(.52,.62,g4+(g3-.5)*.6)*.7);
       // 바위: 삼면 투영
       vec3 w=pow(abs(n),vec3(4.));w/=w.x+w.y+w.z;float r1=texture2D(uD,vec2(p.y,-h)/83.).g*w.x+texture2D(uD,p/83.).g*w.y+texture2D(uD,vec2(p.x,-h)/83.).g*w.z;float r2=texture2D(uD,vec2(p.y,-h)/290.).g*w.x+texture2D(uD,p/290.).g*w.y+texture2D(uD,vec2(p.x,-h)/290.).g*w.z;
       float rk=smoothstep(.25,.75,ro+(r2-.5)*.55-.45*smoothstep(.95,.995,n.y));float hs=h+(r2-.5)*26.+(g2-.5)*9.;float st=texture2D(uD,vec2(hs/64.,(p.x+p.y)/700.)).g;float r3=(texture2D(uD,vec2(p.y,-h)/27.).g*w.x+texture2D(uD,p/27.).g*w.y+texture2D(uD,vec2(p.x,-h)/27.).g*w.z);float rd=1.-smoothstep(900.,2600.,d);float rh=r1*.62+r2*.38;
       vec3 cr=c*clamp(.08+.95*r1+.55*r2+(r3-.5)*.55*rd+(st-.5)*.45,.10,1.7);cr*=mix(vec3(1.10,.97,.84),vec3(.88,.98,1.08),clamp(r2*1.3-.15,0.,1.));cr=mix(cr,cr*vec3(.62,.74,.46),smoothstep(.55,.75,g2+(n.y-.6)*.5)*.55);c=mix(cg,cr,rk);
       // 숲 지붕(먼 거리) / 숲 바닥(가까운 거리)
       float far=smoothstep(uTreeR*.62,uTreeR*.97,d);float cv=texture2D(uD,p/190.).b*1.33;float cv2=texture2D(uD,p/467.+.21).b*1.33;vec3 cn=texture2D(uDn,p/190.).rgb;float fm=smoothstep(.30,.62,fo+(cv-.5)*.35);
       float cm=mix(cv,cv*.55+cv2*.45,.6);vec3 cf=c*(.25+1.35*cm);vec3 fl=c*(.50+.35*g1);
       c=mix(c,mix(fl,cf,far),fm);vec3 cnn=normalize(n+vec3((cn.r-.5)*1.7,0.,(cn.g-.5)*1.7)*(1.-smoothstep(5000.,12000.,d)*.6));n=normalize(mix(n,cnn,fm*far));
       {float rb=rk*smoothstep(1.,.90,n.y);vec2 e=vec2(1.6,0.);float h0=r2*8.+r1*3.4+r3*1.1;float hx=texture2D(uD,(p+e)/290.).g*8.+texture2D(uD,(p+e)/83.).g*3.4+texture2D(uD,(p+e)/27.).g*1.1,hz=texture2D(uD,(p+e.yx)/290.).g*8.+texture2D(uD,(p+e.yx)/83.).g*3.4+texture2D(uD,(p+e.yx)/27.).g*1.1;float hc=texture2D(uD,p/290.).g*8.+texture2D(uD,p/83.).g*3.4+texture2D(uD,p/27.).g*1.1;n=normalize(n-vec3(hx-hc,0.,hz-hc)*rb*mix(.10,.42,smoothstep(.35,.65,texture2D(uD,p/410.+.3).r*.6+g4*.4)));c*=mix(1.,mix(.72,1.28,smoothstep(.38,.62,texture2D(uD,p/137.+.8).r)),rk);}
       n=normalize(n+vec3((g1-.5)*.5*nr,0.,(g2-.5)*.25)*(1.-fm)+vec3(0.));
       float wt=1.-smoothstep(.2,2.2,h+(g2-.5)*1.2);c*=1.-.45*wt;
       float sh=texture2D(uShd,vW.xz/WS+.5).r*cloudSh(vW);sh=mix(sh,.5+.5*sh,uGl);
       // 플레이어 그림자
       sh*=jsh(p);
       float nl=max(dot(n,uSun),0.);vec3 V=normalize(uCam-vW);float bk=pow(max(dot(-V,uSun),0.),3.)*fm*.35;
       vec3 amb=mix(uAmbH*.50,uAmb*1.12,n.y*.5+.5)*nt.b;vec3 L=uSunCol*(nl+bk)*sh/PI*1.05+amb/PI*.95+uAmb*.05*(1.-fm)*max(0.,.6-n.y);
       vec3 o=c*L;
       float lv=texture2D(uX,uv).r;if(lv>.02){float a1=texture2D(uD,p/170.+vec2(uTime*.0014,uTime*.0026),2.2).g,a2=texture2D(uD,p/61.-vec2(uTime*.0030,uTime*.0014),1.6).g,a3=texture2D(uD,p/29.+uTime*.003).r;float core=smoothstep(.2,.8,lv);float q=a1*.62+a2*.38;float rg=1.-smoothstep(0.,.05,abs(q-.5));float rg2=1.-smoothstep(0.,.028,abs(a2-.53));float pl=smoothstep(.40,.62,q);float ht=clamp(core*(.13+.62*rg+.30*rg2+.22*pl+(a3-.5)*.34),0.,1.);vec3 crust=vec3(.022,.017,.016)*(uSunCol*nl*sh+uAmb)/PI*3.;o=mix(o,crust,smoothstep(.12,.4,lv));o+=vec3(1.,.17,.016)*pow(ht,1.4)*1.7*uLv+vec3(1.,.50,.10)*pow(ht,5.)*2.2*uLv+vec3(1.,.16,.03)*smoothstep(.02,.35,lv)*(1.-core)*.35*uLv;}
       float sw=.5+.5*sin(uTime*.5+p.x*.021+p.y*.017);float fo2=smoothstep(.75+sw*.7,.05,h)*smoothstep(.35,.62,texture2D(uD,p/13.+uTime*.01).r+.12);o=mix(o,(uSunCol*.24*sh*max(uSun.y,.1)+uAmb*.26),fo2*.20*smoothstep(.4,.6,g3));
       gl_FragColor=vec4(aerial(o,vW),1.);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
      }`});
    this.mesh=new T.Mesh(g,m);this.mesh.frustumCulled=false;this.mesh.renderOrder=-10;scene.add(this.mesh);
    // 노드별 높이 범위
    this.lv=6;this.mm=[];const base=N/32; // 320 m leaves = 32 texels
    let mn=new Float32Array(base*base),mx=new Float32Array(base*base);for(let j=0;j<base;j++)for(let i=0;i<base;i++){let a=1e9,b=-1e9;for(let y=0;y<=32;y++)for(let x=0;x<=32;x++){const v=HD[Math.min(N-1,j*32+y)*N+Math.min(N-1,i*32+x)];if(v<a)a=v;if(v>b)b=v}mn[j*base+i]=a;mx[j*base+i]=b}
    this.mm.push([mn,mx,base]);for(let l=1;l<this.lv;l++){const [a,b,n]=this.mm[l-1],m2=n/2,c=new Float32Array(m2*m2),d=new Float32Array(m2*m2);for(let j=0;j<m2;j++)for(let i=0;i<m2;i++){const o=(j*2)*n+i*2;c[j*m2+i]=Math.min(a[o],a[o+1],a[o+n],a[o+n+1]);d[j*m2+i]=Math.max(b[o],b[o+1],b[o+n],b[o+n+1])}this.mm.push([c,d,m2])}
    this.fr=new T.Frustum();this.pm=new T.Matrix4();this.bx=new T.Box3();this.k=7}
  update(cam){this.pm.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);this.fr.setFromProjectionMatrix(this.pm);this.c=0;const C=cam.position,a=this.at.array;
    const rec=(l,i,j)=>{const [mn,mx,n]=this.mm[l],o=j*n+i;if(mx[o]<-.05)return;const sz=128*(1<<l),x=-W/2+i*sz,z=-W/2+j*sz;this.bx.min.set(x,Math.max(-1,mn[o]),z);this.bx.max.set(x+sz,mx[o],z+sz);if(!this.fr.intersectsBox(this.bx))return;
      const d=this.bx.distanceToPoint(C),R=sz*this.k;if(l>0&&d<R*.5){for(let q=0;q<4;q++)rec(l-1,i*2+(q&1),j*2+(q>>1));return}
      if(this.c>=3000)return;const k=this.c++*4;a[k]=x;a[k+1]=z;a[k+2]=sz;a[k+3]=R};
    for(let j=0;j<2;j++)for(let i=0;i<2;i++)rec(this.lv-1,i,j);this.at.needsUpdate=true;this.g.instanceCount=this.c}}
/* ---------- 바다 ---------- */
export class Ocean{
  constructor(scene,r){
    const M=44,R=rng(5),wv=[];for(let i=0;i<M;i++){const lam=4.2*Math.pow(24,Math.pow(i/(M-1),.85)),k=2*Math.PI/lam,th=.6+(R()+R()+R()-1.5)*(lam<22?2.3:1.2);let kx=Math.round(k*Math.cos(th)*256/(2*Math.PI)),kz=Math.round(k*Math.sin(th)*256/(2*Math.PI));if(!kx&&!kz)kx=1;const kk=Math.hypot(kx,kz)*2*Math.PI/256,w=Math.sqrt(9.81*kk),amp=.0225*Math.pow(1/kk,.62)*Math.exp(-.0028/(kk*kk))*(.7+.6*R());wv.push(new T.Vector4(kx,kz,w,amp),);wv.ph=wv.ph||[];wv.ph.push(R()*6.283)}
    this.rt=new T.WebGLRenderTarget(256,256,{type:T.HalfFloatType,format:T.RGBAFormat,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping,generateMipmaps:true,depthBuffer:false,anisotropy:8});
    this.ws=new T.Scene();this.wc=new T.OrthographicCamera(-1,1,1,-1,0,1);this.wm=new T.ShaderMaterial({uniforms:{w:{value:wv},ph:{value:wv.ph},t:{value:0}},depthTest:false,depthWrite:false,vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:`precision highp float;varying vec2 v;uniform vec4 w[${M}];uniform float ph[${M}];uniform float t;void main(){vec2 s=vec2(0.);float h=0.,J=0.;for(int i=0;i<${M};i++){vec4 a=w[i];float p=6.2831853*(dot(a.xy,v))-mod(a.z*t,6.2831853)+ph[i];float k=length(a.xy)*6.2831853/256.;float c=cos(p),q=sin(p);
        float cr=exp(q*.55-.55);h+=a.w*q;s+=a.xy/length(a.xy)*k*a.w*c*(1.+q*.5);J+=k*a.w*q;}gl_FragColor=vec4(s,dot(s,s),J);}`});
    this.ws.add(new T.Mesh(new T.PlaneGeometry(2,2),this.wm));UT.uWave.value=this.rt.texture;
    const pos=[0,0,0],ix=[],SG=96,RG=64;for(let r=1;r<=RG;r++){const q=r/RG,rad=4*q+90000*Math.pow(q,4.2);for(let i=0;i<SG;i++){const a=i/SG*Math.PI*2;pos.push(Math.cos(a)*rad,0,Math.sin(a)*rad)}}
    for(let i=0;i<SG;i++)ix.push(0,1+(i+1)%SG,1+i);for(let r=0;r<RG-1;r++)for(let i=0;i<SG;i++){const a=1+r*SG+i,b=1+r*SG+(i+1)%SG;ix.push(a,b,a+SG,b,b+SG,a+SG)}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(ix);
    this.m=new T.ShaderMaterial({uniforms:{...U,...UT},depthTest:false,depthWrite:false,side:T.DoubleSide,vertexShader:`varying vec3 vW;uniform vec3 uCam;void main(){vW=position+vec3(uCam.x,0.,uCam.z);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
      fragmentShader:GL+TG+`uniform vec4 uJet;uniform vec4 uSp[8];varying vec3 vW;
      vec4 wv(vec2 p,float L,float a){float c=cos(a),s=sin(a);mat2 m=mat2(c,-s,s,c);vec4 t=texture2D(uWave,m*p/L,L<20.?.6:0.);t.xy=t.xy*m;return t;}
      void main(){vec3 V=uCam-vW;float d=length(V);V/=d;vec2 p=vW.xz;
       vec2 uv0=wuv(p),uv=uv0+((texture2D(uD,p/27.).rg-.5)*13.+(texture2D(uD,p/9.7+.4).gr-.5)*5.)/WS;vec2 e=smoothstep(vec2(.5),vec2(.485),abs(p/WS));float in_=e.x*e.y;float h=in_>0.?hgt(uv):-60.;if(in_>.99&&hgt(uv0)>5.){gl_FragColor=vec4(0.,0.,0.,1.);return;}float dep=mix(60.,max(-h,0.),in_);vec3 mk=texture2D(uM,uv).rgb;float sd=in_>0.?(1.-mk.b)*220.:220.;
       float big=texture2D(uD,p/3900.+uTime*.0004).r;float gust=texture2D(uD,p/1100.-uTime*.0012+.4).r*.55+big*.45;float calm=mix(.62,1.18,smoothstep(.40,.60,gust));float sheltered=mix(.55,1.,smoothstep(0.,120.,sd));calm*=sheltered*(in_>0.?mix(1.,.34,texture2D(uX,uv).g):1.);
       vec4 a=wv(p,256.,0.),b=wv(p+31.,97.,1.9),c=wv(p+77.,1130.,-.7),q=wv(p+5.,41.,.8);float fd=1.-smoothstep(150.,900.,d);
       vec4 q2=texture2D(uWave,mat2(.35,.94,-.94,.35)*p/19.+uTime*.004,.2);float fn=1.-smoothstep(60.,330.,d);vec2 s=(a.xy*.62+b.xy*.55+c.xy*.42+q.xy*.42*fd+vec2(q2.x*.35-q2.y*.94,q2.x*.94+q2.y*.35)*.34*fn)*calm;
       float v2=.0035+calm*calm*(max(a.z-dot(a.xy,a.xy),0.)*.38+max(b.z-dot(b.xy,b.xy),0.)*.30+max(c.z-dot(c.xy,c.xy),0.)*.18+max(q.z-dot(q.xy,q.xy),0.)*.12*fd+.010*(1.-fd));
       vec3 n=normalize(vec3(-s.x,1.,-s.y));
       float csh=cloudSh(vW);float lsh=in_>0.?texture2D(uShd,p/WS+.5).r:1.;float sh=csh*mix(1.,lsh,.9);
       // 프레넬(거칠기 보정)
       float nv=max(dot(n,V),.0);float fr=.02+.98*pow(1.-nv,5.*exp(-1.1*sqrt(v2)))/(1.+13.*pow(v2,.75));
       vec3 r=reflect(-V,n);r.y=abs(r.y)+sqrt(v2)*.42;r=normalize(r);vec3 sk=skyCol(r);{vec2 cp=(p+r.xz/max(r.y,.09)*1500.+uWind)/8192.+.5;float cc=texture2D(uCloudSh,cp,1.).r;sk=mix(sk,uSunCol*.055+uAmbH*.24,cc*.55*smoothstep(.03,.25,r.y));}
       // 물속: 깊이에 따른 흡수 + 산란
       vec3 sunIn=uSunCol*max(uSun.y,.08)*sh,ambIn=uAmb;vec3 E=(sunIn+ambIn)/PI;
       vec3 K=vec3(.36,.088,.062);vec3 tr=exp(-dep*K*1.75);vec3 bot=texture2D(uC,uv).rgb*mix(.75,1.15,texture2D(uD,p/37.).r);vec3 deep=mix(vec3(.0035,.030,.062),vec3(.012,.032,.043),uGl);vec3 turq=vec3(.012,.115,.125);
       float tb=in_>0.?texture2D(uX,uv).g:0.;{float tn=clamp(tb*(.75+.7*texture2D(uD,p/170.+uTime*.0022).r),0.,1.);deep=mix(deep,vec3(.036,.042,.021),tn*.92);turq=mix(turq,vec3(.052,.052,.026),tn*.92);tr=mix(tr,exp(-dep*vec3(1.3,1.15,1.7)-.35),tn);}
       {float cl=1.-tb;float co=smoothstep(.53,.68,texture2D(uD,p/47.+.13).r*.6+texture2D(uD,p/15.).g*.4)*smoothstep(.42,.60,texture2D(uD,p/310.+.5).r)*smoothstep(.5,1.6,dep)*smoothstep(12.,5.,dep)*cl;bot=mix(bot,bot*vec3(.34,.42,.36),co*.85);float ca=1.-abs(texture2D(uD,p/21.+uTime*vec2(.010,.006)).r-.5+texture2D(uD,p/33.-uTime*vec2(.007,.009)).r-.5)*7.;bot*=1.+max(ca,0.)*.30*exp(-dep*.25)*cl;}
       float sss=max(0.,a.w*.8+b.w*.4)*.5*calm;vec3 sc=mix(turq,deep,smoothstep(1.5,20.,dep))*(1.+sss*1.6+dot(s,uSun.xz)*1.3);vec3 wat=E*(bot*tr*.85+sc*(1.-tr));
       vec3 o=mix(wat,sk,fr);
       // 해 반짝임(미세 경사 분포)
       vec3 H=normalize(V+uSun);vec2 hs=-H.xz/max(H.y,.05)-s;float P=exp(-dot(hs,hs)/(2.*v2))/(2.*PI*v2);float F=.02+.98*pow(1.-max(dot(H,V),0.),5.);o+=.44*uSunCol*sh*min(P*F/(4.*max(nv,.12)*pow(max(H.y,.05),4.)),40.)*smoothstep(-.02,.16,P*F);
       // 흰 물결
       float fx=texture2D(uD,p/23.+uTime*vec2(.004,.003)).r,fy=texture2D(uD,p/71.-uTime*.003).b*1.33;float cap=smoothstep(.40,.74,(a.w*.9+b.w*.35)*calm+(fx-.5)*.5-.02)*smoothstep(.52,.70,gust)*.55*smoothstep(3.,25.,dep);cap*=mix(1.,.35,smoothstep(300.,2500.,d));
       // 해안 파도: 해안선을 따라 불규칙하게 밀려오는 줄
       float ex=smoothstep(.40,.60,texture2D(uD,p/970.+.7).r*.65+texture2D(uD,p/310.).b*.46);float wob=(texture2D(uD,p/230.+.2).r-.5)*30.+(fy-.5)*16.;float ph=(sd+wob)/21.+uTime*.14;float ln=fract(ph),id=floor(ph);float gap=texture2D(uD,p/140.+id*.37).r;float bn=smoothstep(.0,.07,ln)*smoothstep(.75,.10,ln);
       float zone=smoothstep(15.+34.*ex,3.+7.*ex,sd)*in_;float surf=bn*zone*smoothstep(.40-.10*ex,.62,gap)*smoothstep(.28,.74,fx*.60+fy*.40+zone*.10+bn*.12);float edge=smoothstep(5.+9.*ex,0.,sd+(fx-.5)*14.)*in_*smoothstep(.30,.62,fy+.02+ex*.15)*smoothstep(.34,.62,texture2D(uD,p/83.+uTime*.004).r+ex*.10);float lace=zone*ex*smoothstep(.52,.68,fy*.55+fx*.5)*.35;
       float wk=0.,aer=0.;for(int i=0;i<8;i++){vec4 S=uSp[i];float L=abs(S.w);if(L<1.)continue;vec2 q=p-S.xy;if(dot(q,q)>280000.)continue;vec2 dr=vec2(-sin(S.z),-cos(S.z));float u=-dot(q,dr),v=dot(q,vec2(dr.y,-dr.x)),Wd=L*.155;
        float w1=texture2D(uD,vec2(v/33.,u/61.-uTime*.09)).r,w2=texture2D(uD,vec2(v/11.,u/29.-uTime*.13)+.3).g,w3=texture2D(uD,vec2(v/90.,u/170.-uTime*.03)+.6).r;v=abs(v+(w3-.5)*Wd*.8*smoothstep(L,L*1.6,u));float n0=w1*.55+w2*.45;
        float hull=1.-smoothstep(0.,4.,max(abs(u)-L*.99,v-Wd*.95*clamp((u+L)/(L*.6),.12,1.)*(1.-.62*smoothstep(L*.45,L,u)))+(n0-.5)*7.);hull*=smoothstep(.40,.66,n0+.08);if(S.w<0.){wk=max(wk,hull*.5);continue;}
        float st=u-L*.93,k=step(0.,st);float hw=Wd*.40+st*.045+(w1-.5)*(5.+st*.10);float core=k*exp(-st/(L*.75))*(1.-smoothstep(hw*.35,hw*1.05,v));float tr=core*smoothstep(.30,.62,n0+.30*exp(-st/(L*.3)))+k*exp(-st/(L*2.2))*(1.-smoothstep(hw*.7,hw*1.5,v))*smoothstep(.50,.70,n0)*.55;
        aer=max(aer,k*exp(-st/(L*1.7))*(1.-smoothstep(hw*.6,hw*1.9,v)));float fb=u+L;float arm=step(0.,fb)*exp(-fb/(L*.95))*(1.-smoothstep(.6+fb*.012,3.+fb*.05,abs(v-(1.+fb*.25)+(w1-.5)*(4.+fb*.05))))*smoothstep(.46,.66,n0);wk=max(wk,max(hull*.7,max(tr*.95,arm*.55)));}o=mix(o,E*vec3(.10,.33,.36),aer*.55);float foam=clamp(max(max(max(surf,edge),lace),wk)+cap,0.,1.);o=mix(o,E*vec3(.78,.82,.84),foam*.9);
       o=aerial(o,vW);gl_FragColor=vec4(o,1.);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
      }`});
    this.mesh=new T.Mesh(g,this.m);this.mesh.frustumCulled=false;this.mesh.renderOrder=-50;scene.add(this.mesh)}
  update(r,t){this.wm.uniforms.t.value=t;const o=r.getRenderTarget(),tm=r.toneMapping;r.toneMapping=T.NoToneMapping;r.setRenderTarget(this.rt);r.render(this.ws,this.wc);r.setRenderTarget(o);r.toneMapping=tm}}
/* ---------- 투영 그림자: 실제 형상을 해 방향으로 땅에 눕혀 그립니다 ---------- */
export function shadowMat(kind){const m=new T.ShaderMaterial({uniforms:{...U,...UT,uT:{value:TX.t},uSh:{value:.66}},defines:{[kind]:1},transparent:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-30,
  vertexShader:TG+`uniform vec3 uCam,uSun;uniform vec2 uPS;varying vec3 vW;varying vec2 vU;varying float vF;
  #ifdef TREE
  attribute vec4 tr;
  #endif
  #ifdef CITY
  attribute float by;
  #endif
  void main(){float ct=min(length(uSun.xz)/max(uSun.y,.05),
  #ifdef TREE
   1.7
  #else
   3.2
  #endif
  );vec2 sd=-normalize(uSun.xz);vec3 w;vF=1.;
  #ifdef TREE
   float k=floor(tr.w),r=fract(tr.w)*1.0204,sp=floor(k/64.),sc=mod(k,64.)/63.*.75+.62;float S=(sp<.5?13.5:sp<1.5?11.5:sp<2.5?17.5:12.5)*sc;float d=distance(tr.xyz,uCam);vF=smoothstep(uTreeR*.48,uTreeR*.36,d);S*=step(.01,vF);
   vec2 p=tr.xz+sd*position.y*S*ct*.98+vec2(sd.y,-sd.x)*(position.x-.5)*S*1.05;w=vec3(p.x,hgt(wuv(p))+.25,p.y);float e=ct<.55?2.:ct<1.2?1.:0.;vU=vec2((e*2.+step(.5,fract(r*37.7))+clamp(position.x,.01,.99))/8.,(sp+clamp(1.-position.y,.01,.99))/4.);
  #endif
  #ifdef CITY
   float h=max(0.,position.y-by-.6);vec2 p=position.xz+sd*h*ct;w=vec3(p.x,hgt(wuv(p))+.45,p.y);
  #endif
  #ifdef PLANE
   vec4 q=modelMatrix*vec4(position,1.);vec2 o=modelMatrix[3].xz;vec2 c0=o+uPS;float b=max(max(hgt(wuv(c0)),hgt(wuv(c0+9.))),max(hgt(wuv(c0-9.)),0.))+7.;w=vec3(q.x+uPS.x,b,q.z+uPS.y);
  #endif
  #ifdef PROP
   vec4 q=modelMatrix*vec4(position,1.);vec2 o=modelMatrix[3].xz;float b=max(hgt(wuv(o)),0.);float h=max(0.,q.y-b);vec2 p=q.xz+sd*h*ct;w=vec3(p.x,b+.42,p.y);
  #endif
   vW=w;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
  fragmentShader:TG+`uniform vec3 uCam;uniform sampler2D uT;uniform float uSh,uNight;varying vec3 vW;varying vec2 vU;varying float vF;void main(){float a=uSh*vF*mix(1.,.6,uNight);
  #ifdef TREE
   float ta=texture2D(uT,vU).a;if(ta<.22)discard;a*=.72*smoothstep(.15,.75,ta);
  #endif
  #if !defined(PROP)&&!defined(PLANE)
   if(hgt(wuv(vW.xz))<.3)discard;
  #endif
   a*=texture2D(uShd,vW.xz/WS+.5).r*exp(-distance(vW,uCam)/9000.);if(a<.02)discard;gl_FragColor=vec4(.012,.016,.028,a);}`});
  m.stencilWrite=true;m.stencilFunc=T.NotEqualStencilFunc;m.stencilRef=1;m.stencilZPass=T.ReplaceStencilOp;return m}
let plS;export function planeShadow(geo){if(!plS){plS=shadowMat('PLANE');plS.depthTest=false;plS.uniforms.uSh={value:.5}}const s=new T.Mesh(geo,plS);s.renderOrder=6;s.frustumCulled=false;return s}
let propS;export function castShadow(o,sc){propS??=shadowMat('PROP');o.updateMatrixWorld(true);const L=[];o.traverse(m=>{if(m.isMesh&&!m.material.transparent)L.push(m)});for(const m of L){const s=new T.Mesh(m.geometry,propS);s.renderOrder=-7;s.frustumCulled=false;s.isSh=1;m.add(s)}}
/* ---------- 숲 ---------- */
export class Forest{
  constructor(scene,R,dens){this.R=R;UT.uTreeR.value=R;this.ch=new Map();this.sc=scene;this.C=128;this.sp=9.2/Math.sqrt(dens);this.pool=[];this.q=[];
    const g=this.q0=new T.PlaneGeometry(1,1);
    this.m=new T.ShaderMaterial({uniforms:{...U,...UT,uT:{value:TX.t},uTn:{value:TX.tn}},alphaToCoverage:true,side:T.DoubleSide,vertexShader:`attribute vec4 tr;varying vec2 vU,vU2;varying float vQ,vM;varying vec3 vW,vR,vUp,vF;varying vec2 vK;uniform vec3 uCam;uniform float uTreeR;
      void main(){float k=floor(tr.w);float r=fract(tr.w)*1.0204;float sp=floor(k/64.);float sc=mod(k,64.)/63.*.75+.62;float S=sp<.5?13.5:sp<1.5?11.5:sp<2.5?17.5:12.5;S*=sc;
       vec3 b=tr.xyz;vec3 f=uCam-(b+vec3(0.,S*.5,0.));float d=length(f);f/=d;float keep=mix(1.,.30,smoothstep(uTreeR*.18,uTreeR*.8,d));float fade=smoothstep(keep+.03,keep-.05,r)*smoothstep(uTreeR,uTreeR*.86,d+r*uTreeR*.10);S*=mix(1.,1.38,smoothstep(uTreeR*.18,uTreeR*.8,d));S*=fade;
       float el=asin(clamp(f.y,-1.,1.))*57.29578+(r-.5)*6.;float e=el<15.?0.:el<45.?1.:el<74.?2.:3.;float e2=e,kk=0.;{float ed=el<30.?15.:el<59.5?45.:74.;float q=(el-ed)/6.;if(abs(q)<1.){e=ed<20.?0.:ed<50.?1.:2.;e2=e+1.;kk=smoothstep(-1.,1.,q);}}
       vec3 rt=normalize(vec3(f.z,0.,-f.x)+1e-5);vec3 up=cross(f,rt);{e=3.;e2=3.;kk=0.;float ra=fract(r*17.3)*6.2832;vec3 r0=rt;rt=r0*cos(ra)+up*sin(ra);up=-r0*sin(ra)+up*cos(ra);}vR=rt;vUp=up;vF=f;vec3 w=b+vec3(0.,S*.48,0.)+(rt*position.x+up*position.y)*S*1.08;vW=w;
       float az=step(.5,fract(r*37.7));float ux=fract(r*53.1)>.5?uv.x:1.-uv.x;vM=fract(r*53.1)>.5?1.:-1.;vU=vec2((e*2.+az+clamp(ux,.01,.99))/8.,(sp+clamp(1.-uv.y,.01,.99))/4.);vU2=vec2((e2*2.+az+clamp(ux,.01,.99))/8.,vU.y);vQ=kk;vK=vec2(fract(r*91.3),uv.y);
       gl_Position=fade<.02?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader:GL+`uniform sampler2D uT,uTn,uShd;varying vec2 vU,vU2,vK;varying float vQ,vM;varying vec3 vW,vR,vUp,vF;
      void main(){vec2 gx=dFdx(vU)*.66,gy=dFdy(vU)*.66;vec4 c=textureGrad(uT,vU,gx,gy);vec3 nn=textureGrad(uTn,vU,gx,gy).rgb;if(vQ>.001){vec4 c2=textureGrad(uT,vU2,gx,gy);vec3 n2=textureGrad(uTn,vU2,gx,gy).rgb;float a=mix(c.a,c2.a,vQ);c.rgb=mix(c.rgb*c.a,c2.rgb*c2.a,vQ)/max(a,.01);c.a=a;nn=mix(nn,n2,vQ);}float a=(c.a-.42)/max(fwidth(c.a),.08)+.5;if(a<.12)discard;vec3 n=nn*2.-1.;n=normalize(vR*n.x*vM+vUp*n.y+vF*n.z);
       vec3 col=c.rgb*mix(vec3(1.35,1.42,1.30),vec3(1.95,1.80,1.40),vK.x*vK.x)*(.85+.35*fract(vK.x*7.3));if(vU.y>.75)col*=vec3(.50,.60,.46);else if(vU.y>.5)col*=vec3(1.75,1.65,1.5);col=mix(vec3(dot(col,vec3(.3,.6,.1))),col,.84);
       float sh=texture2D(uShd,vW.xz/${W.toFixed(1)}+.5).r*cloudSh(vW);float nl=dot(n,uSun);float df=max(nl*.86+.14,0.);float tl=pow(max(dot(-vF,uSun),0.),2.)*.5*max(0.,.6-nl);
       float gr=.96;vec3 o=col*(uSunCol*sh*(df+tl)*gr*1.02+mix(uAmbH*.42,uAmb,n.y*.5+.5)*gr*1.0)/PI;
       gl_FragColor=vec4(aerial(o,vW),clamp(a,0.,1.));
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
      }`});this.fr=new T.Frustum();this.pm=new T.Matrix4();this.sm=shadowMat('TREE');this.sq=new T.BufferGeometry();{const p=[];for(let j=0;j<=3;j++)p.push(0,j/3,0,1,j/3,0);this.sq.setAttribute('position',new T.Float32BufferAttribute(p,3));this.sq.setIndex([0,1,3,0,3,2,2,3,5,2,5,4,4,5,7,4,7,6])}}
  build(i,j){const C=this.C,x0=i*C,z0=j*C,n=Math.floor(C/this.sp),st=C/n,R=rng(i*7349+j*9151+17),l=[];let y0=1e9,y1=-1e9;
    for(let b=0;b<n;b++)for(let a=0;a<n;a++){const r=R(),jx=R(),jz=R(),r2=R(),x=x0+(a+.1+jx*.8)*st,z=z0+(b+.1+jz*.8)*st,f=maskAt(x,z,0);if(f<.12||r>ss(.12,.75,f)*.96)continue;const h=height(x,z);if(h<1.2||SG.size&&hitSolid(x,h+1,z,3.5))continue;
      const cityT=f>.29&&f<.34;const sl=Math.hypot(height(x+6,z)-h,height(x,z+6)-h)/6;if(sl>1.25)continue;let sp;const nn=Math.sin(x*.0031+1)*Math.cos(z*.0027)+Math.sin(x*.011+z*.009)*.4;const co=h<16&&(height(x+75,z)<.4||height(x-75,z)<.4||height(x,z+75)<.4||height(x,z-75)<.4)?.55:0;if(r2<co)sp=3;else if(h>150+nn*60)sp=2;else sp=(nn+r2*1.6-.8>.35)?1:0;
      const sz=Math.min(63,Math.floor(R()*50+(1-ss(260,420,h))*13));l.push([x,h-.25,z,sp*64+sz+Math.min(.97,R()*.98)]);if(h<y0)y0=h;if(h>y1)y1=h}
    if(!l.length)return null;l.sort((p,q)=>p[3]%1-q[3]%1);const g=new T.InstancedBufferGeometry();g.index=this.q0.index;g.setAttribute('position',this.q0.attributes.position);g.setAttribute('uv',this.q0.attributes.uv);const A=new Float32Array(l.length*4);l.forEach((v,k)=>A.set(v,k*4));g.setAttribute('tr',new T.InstancedBufferAttribute(A,4));g.instanceCount=l.length;
    const m=new T.Mesh(g,this.m);m.frustumCulled=false;m.matrixAutoUpdate=false;m.n=l.length;m.box=new T.Box3(new T.Vector3(x0-8,y0,z0-8),new T.Vector3(x0+C+8,y1+22,z0+C+8));this.sc.add(m);{const q=new T.InstancedBufferGeometry();q.index=this.sq.index;q.setAttribute('position',this.sq.attributes.position);q.setAttribute('tr',g.attributes.tr);q.instanceCount=l.length;const s=m.sh=new T.Mesh(q,this.sm);s.frustumCulled=false;s.matrixAutoUpdate=false;s.renderOrder=-7;this.sc.add(s)}return m}
  update(cam,budget=3,hx=260,z0=-420,z1=760){const C=this.C,p=cam.position;this.pm.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);this.fr.setFromProjectionMatrix(this.pm);
    const a0=Math.floor((p.x-hx)/C),a1=Math.floor((p.x+hx)/C),b0=Math.floor((p.z-z1)/C),b1=Math.floor((p.z-z0)/C),key=a0+','+b0+','+a1+','+b1;if(key!==this.lk){this.lk=key;this.q=[];for(let b=b0;b<=b1;b++)for(let a=a0;a<=a1;a++){const k=a+','+b;if(!this.ch.has(k))this.q.push([Math.abs((b+.5)*C-p.z)+Math.abs((a+.5)*C-p.x)*.5,a,b,k])}this.q.sort((x,y)=>y[0]-x[0]);
      for(const[k,m]of this.ch){const[a,b]=k.split(',').map(Number);if(a<a0-1||a>a1+1||b<b0-1||b>b1+1){if(m){this.sc.remove(m);this.sc.remove(m.sh);m.geometry.dispose();m.sh.geometry.dispose()}this.ch.delete(k)}}}
    while(budget-->0&&this.q.length){const[,i,j,k]=this.q.pop();this.ch.set(k,this.build(i,j))}
    this.vis=0;for(const m of this.ch.values()){if(!m)continue;m.visible=m.sh.visible=this.fr.intersectsBox(m.box);if(m.visible)this.vis+=m.n}}}
/* ---------- 도시 ---------- */
export const solids=[];const SG=new Map();
function addSolid(b){solids.push(b);const r=Math.hypot(b.w,b.d)/2;for(let i=Math.floor((b.x-r)/64);i<=Math.floor((b.x+r)/64);i++)for(let j=Math.floor((b.z-r)/64);j<=Math.floor((b.z+r)/64);j++){const k=i*4096+j;(SG.get(k)||SG.set(k,[]).get(k)).push(b)}}
export function hitSolid(x,y,z,m=0){const l=SG.get(Math.floor(x/64)*4096+Math.floor(z/64));if(!l)return null;for(const b of l){if(y>b.y+b.h+m||y<b.y-2)continue;const dx=x-b.x,dz=z-b.z,u=dx*b.c+dz*b.s,v=-dx*b.s+dz*b.c;if(Math.abs(u)<b.w/2+m&&Math.abs(v)<b.d/2+m)return b}return null}
class GB{constructor(){this.p=[];this.n=[];this.u=[];this.c=[];this.i=[]}
  quad(a,b,c,d,n,u,l,t){const k=this.p.length/3;this.p.push(...a,...b,...c,...d);for(let q=0;q<4;q++){this.n.push(...n);this.c.push(...t,l)}this.u.push(...u);this.i.push(k,k+1,k+2,k,k+2,k+3)}
  box(x,y,z,w,d,h,c,s,l,t,roof,fw=26.4,fh=26.4){const P=(u,v,yy)=>[x+u*c-v*s,yy,z+u*s+v*c],a=w/2,b=d/2;const f=(u0,v0,u1,v1,nx,nz,L)=>{const N=[nx*c-nz*s,0,nx*s+nz*c],U=Math.max(1,Math.round(L/fw*8))/8,V=h/fh;this.quad(P(u0,v0,y),P(u1,v1,y),P(u1,v1,y+h),P(u0,v0,y+h),N,[0,1,U,1,U,1-V,0,1-V],l,t)};
    f(-a,b,a,b,0,1,w);f(a,-b,-a,-b,0,-1,w);f(a,b,a,-b,1,0,d);f(-a,-b,-a,b,-1,0,d);if(roof&&w>7&&l>=0){const e=.45,H=1.1;for(const[u,v2,ww,dd]of[[0,b-e/2,w,e],[0,-b+e/2,w,e],[a-e/2,0,e,d-e*2],[-a+e/2,0,e,d-e*2]]){const[xx,,zz]=P(u,v2,0);this.box(xx,y+h,zz,ww,dd,H,c,s,-1,[t[0]*.62,t[1]*.62,t[2]*.6],[t[0]*.6,t[1]*.6,t[2]*.58])}}if(roof)this.quad(P(-a,b,y+h),P(a,b,y+h),P(a,-b,y+h),P(-a,-b,y+h),[0,1,0],[0,0,w/9,0,w/9,d/9,0,d/9],-1,roof)}
  geo(){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));g.setAttribute('normal',new T.Float32BufferAttribute(this.n,3));g.setAttribute('uv',new T.Float32BufferAttribute(this.u,2));g.setAttribute('tl',new T.Float32BufferAttribute(this.c,4));if(this.b)g.setAttribute('by',new T.Float32BufferAttribute(this.b,1));g.setIndex(this.i);g.computeBoundingSphere();return g}}
export function buildCity(scene){const R=rng(9),cells=new Map();
  const mat=new T.ShaderMaterial({uniforms:{...U,...UT,uF:{value:TX.f}},vertexShader:`attribute vec4 tl;attribute float by;varying float vB;varying vec4 vT;varying vec2 vU;varying vec3 vW,vN;void main(){vT=tl;vB=position.y-by;vU=uv;vN=normal;vW=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader:`precision highp sampler2DArray;`+GL+`uniform sampler2DArray uF;uniform sampler2D uShd,uD;varying float vB;varying vec4 vT;varying vec2 vU;varying vec3 vW,vN;
    void main(){vec3 n=normalize(vN),V=normalize(uCam-vW);vec3 c;float gl=0.,lit=0.;vec2 dx=dFdx(vU),dy=dFdy(vU);if(vT.w<-.5){float k=-vT.w;vec2 q=vW.xz;float a=textureGrad(uD,q/19.,dFdx(q)/19.,dFdy(q)/19.).r,b=textureGrad(uD,q/5.3,dFdx(q)/5.3,dFdy(q)/5.3).r;c=mix(vec3(dot(pow(vT.rgb,vec3(1.55)),vec3(.3,.6,.1))),pow(vT.rgb,vec3(1.55)),.74)*.92*(.62+.40*a+.34*b);
       if(k>1.5&&k<2.5){float fy=length(vec2(dx.y,dy.y)),fx=length(vec2(dx.x,dy.x));float rw=vU.y/.62;c*=1.-.34*(1.-smoothstep(.10,.34,fract(rw)))*(1.-smoothstep(.25,.8,fy/.62));vec2 id=vec2(floor(vU.x/.5+.5*mod(floor(rw),2.)),floor(rw));c*=.82+.36*mix(.5,fract(sin(dot(id,vec2(12.99,78.23)))*4375.5),1.-smoothstep(.2,.7,fx/.5));c*=mix(1.,.62,smoothstep(.55,.75,a)*.8);}
       else if(k>2.5&&k<3.5){float fx=length(vec2(dx.x,dy.x));float cs=.5+.5*sin(vU.x*6.2832/.95);c*=mix(1.,.70+.55*cs,1.-smoothstep(.25,.7,fx/.95));vec2 id=floor(vU/vec2(3.,4.4));c*=.80+.34*fract(sin(dot(id,vec2(41.3,17.7)))*913.7);float rs=smoothstep(.50,.68,a*.6+b*.4+fract(sin(id.x*7.7+id.y*3.1)*77.7)*.10);c=mix(c,vec3(.26,.115,.055)*(.6+b),rs*.75);}
       else if(k>3.5&&k<4.5){vec2 jq=abs(fract(q/6.)-.5);float jf=length(vec2(dFdx(q.x),dFdy(q.x)))/6.;c*=1.-.35*(1.-smoothstep(.0,.035+jf,.5-max(jq.x,jq.y)));c*=mix(1.,.62,smoothstep(.5,.72,a));}
       else if(k>4.5&&k<5.5){float pl=fract((vU.x+vU.y)*4.);c*=.8+.4*b;}
       else if(k>5.5){vec2 g2=abs(fract(vU*vec2(1.,2.5))-.5);gl=.7;c*=.8;}
       else if(n.y>.5){c*=mix(1.,.72,smoothstep(.48,.66,a));}}else{vec4 f=textureGrad(uF,vec3(vU,vT.w),dx,dy);c=f.rgb*vT.rgb;gl=smoothstep(.2,.45,f.a);float fw=max(length(dx),length(dy))*8.;lit=max(max(f.a-.48,0.)*1.9,smoothstep(.12,.6,fw)*f.a*(.02+.42*fract(sin(floor(vW.x/40.)*7.1+floor(vW.z/40.)*3.7)*43.7)));}
     float sh=texture2D(uShd,vW.xz/${W.toFixed(1)}+.5).r*cloudSh(vW);float nl=max(dot(n,uSun),0.);float ao=n.y<.5?mix(.42,1.,smoothstep(0.,16.,vB)):1.;
     vec3 amb=mix(uAmbH*.55,uAmb,n.y*.5+.5);vec3 o=c*(uSunCol*nl*sh+amb*ao)/PI;
     vec3 r=reflect(-V,n);float fr=.05+.95*pow(1.-max(dot(n,V),0.),5.);vec3 rf=r.y>0.?skyCol(r):uAmbH*.10;vec3 h=normalize(V+uSun);float sp=pow(max(dot(n,h),0.),900.)*60.;o=mix(o,rf+uSunCol*sp*sh*.2,gl*clamp(fr+.18,0.,1.));
     o+=lit*uNight*vec3(1.,.60,.26)*mix(.16,.62,step(.9,uNight))*(.5+.8*fract(vU.x*3.7+floor(vU.y*8.)*.31))*(uNight>.9?1.:.9)*step(.0,vT.w);
     gl_FragColor=vec4(aerial(o,vW),1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`});
  const pal=[[.47,.17,.10],[.13,.24,.37],[.36,.22,.14],[.20,.28,.19],[.52,.44,.30],[.55,.53,.48],[.24,.25,.27],[.42,.28,.12],[.30,.36,.35],[.48,.13,.12],[.38,.36,.31],[.17,.30,.30]],roofs=[[.44,.42,.38],[.36,.37,.35],[.52,.49,.43],[.40,.30,.24],[.31,.34,.33]];
  for(const[x,z,w,d,h,rot,st,ci]of WD.b){const k=Math.floor(x/420)+','+Math.floor(z/420);const g=cells.get(k)||cells.set(k,new GB).get(k);const c=Math.cos(rot),s=Math.sin(rot);let y=1e9;for(const a of[-1,1])for(const b of[-1,1])y=Math.min(y,height(x+a*w/2*c-b*d/2*s,z+a*w/2*s+b*d/2*c));const Pt=(u,vv,yy)=>[x+u*c-vv*s,yy,z+u*s+vv*c];
    const v=.78+R()*.24,t=[v,v*(.97+R()*.04),v*(.88+R()*.1)];const cl0=pal[(ci>=0?ci:R()*4|0)%12],q0=.86+R()*.3,tc=cl0.map(e=>e*q0);
    const gable=(W1,D1,y0,H,rh,wall,wt,rc,rl,ov=.5)=>{if(H>0)g.box(x,y0,z,W1,D1,H,c,s,wall,wt,null,13.2,13.2);const a=W1/2+ov,b=D1/2+ov,L=Math.hypot(b,rh),ny=b/L,nz=rh/L,yt=y0+H+rh,ye=y0+H-.1;
      g.quad(Pt(-a,b,ye),Pt(a,b,ye),Pt(a,0,yt),Pt(-a,0,yt),[-nz*s,ny,nz*c],[0,0,W1,0,W1,L,0,L],rl,rc);g.quad(Pt(a,-b,ye),Pt(-a,-b,ye),Pt(-a,0,yt),Pt(a,0,yt),[nz*s,ny,-nz*c],[0,0,W1,0,W1,L,0,L],rl,rc);
      for(const q of[-1,1]){const e=q*W1/2;g.quad(Pt(e,q*D1/2,ye),Pt(e,-q*D1/2,ye),Pt(e,0,yt-.2),Pt(e,0,yt-.2),[q*c,0,q*s],[0,.02,.1,.02,.05,0,.05,0],-1,[wt[0]*.5,wt[1]*.5,wt[2]*.46])}};
    if(st===5||st===7){if(st===7){y=1.9;const n0=3,n1=2;g.box(x,y-.35,z,w+2.2,d+2.2,.35,c,s,-5,[.36,.28,.19],[.40,.31,.21]);for(let a=0;a<n0;a++)for(let b=0;b<n1;b++){const p=Pt((a/(n0-1)-.5)*(w+1.4),(b-.5)*(d+1.4),0);g.box(p[0],-3,p[2],.35,.35,4.7,c,s,-1,[.2,.15,.1],null)}}else y-=.3;gable(w,d,y,h*.70,h*.46,5,t,tc,st===7&&(ci|0)%3===0?-3:-2);
      if(st===5&&R()<.45){const u=(R()-.5)*w*.5,p=Pt(u,d*.2,0);g.box(p[0],y+h*.75,p[2],.8,.8,h*.36,c,s,-1,[.4,.2,.15],[.1,.1,.1])}}
    else if(st===6){gable(w,d,y-.3,h*.8,Math.min(d*.17,h*.35),-1,[.38,.36,.32],tc,-3,.6);const n=Math.max(1,w/9|0);for(let i=0;i<n;i++){const p=Pt((i+.5)/n*w-w/2,0,0);g.box(p[0],y+h*.8+Math.min(d*.17,h*.35)-.7,p[2],2.2,1.5,1.5,c,s,-1,[.34,.34,.33],[.42,.42,.40])}}
    else if(st===8){g.box(x,y-.3,z,w,d,h,c,s,-1,[.42,.26,.20],roofs[1]);const n=Math.max(2,Math.round(w/9)),sw=w/n;for(let i=0;i<n;i++){const u0=-w/2+i*sw,u1=u0+sw,yb=y-.3+h,yp=yb+3.6,L=Math.hypot(sw,3.6),nx=3.6/L,ny=sw/L;g.quad(Pt(u1,d/2,yp),Pt(u1,-d/2,yp),Pt(u0,-d/2,yb),Pt(u0,d/2,yb),[-nx*c,ny,-nx*s],[0,0,d,0,d,L,0,L],-3,tc);g.quad(Pt(u1,-d/2,yp),Pt(u1,d/2,yp),Pt(u1,d/2,yb),Pt(u1,-d/2,yb),[c,0,s],[0,0,d/8,0,d/8,.4,0,.4],-6,[.3,.4,.42]);for(const q of[-1,1])g.quad(Pt(u0,q*d/2,yb),Pt(u1,q*d/2,yb),Pt(u1,q*d/2,yp),Pt(u1,q*d/2,yp),[-q*s,0,q*c],[0,0,1,0,1,1,0,1],-1,[.42,.26,.2])}}
    else if(st===9){y-=2;const m=(z0,k1,H)=>{};g.box(x,y,z,w,d,h+2,c,s,-4,[.34,.33,.31],[.40,.39,.365]);for(const[a,b,ww,dd]of[[0,d/2-.6,w,1.2],[0,-d/2+.6,w,1.2],[w/2-.6,0,1.2,d-2.4],[-w/2+.6,0,1.2,d-2.4]]){const L=Math.max(ww,dd),n=Math.max(1,Math.round(L/5));for(let i=0;i<n;i++){const f=(i+.5)/n-.5,p=ww>dd?Pt(a+f*ww,b,0):Pt(a,b+f*dd,0);g.box(p[0],y+h+2,p[2],ww>dd?ww/n*.62:ww,ww>dd?dd:dd/n*.62,1.5,c,s,-1,[.36,.35,.33],[.44,.43,.40])}}if(w>16&&d>16){const p=Pt(w*.12,-d*.1,0);g.box(p[0],y+h+2,p[2],w*.42,d*.4,h*.45,c,s,-4,[.34,.33,.31],[.37,.36,.34]);g.box(p[0],y+h*1.45+2,p[2],w*.2,d*.2,h*.3,c,s,-4,[.3,.3,.29],[.34,.33,.31])}}
    else{y-=.5;const rf=roofs[R()*5|0],fh=st===3?24:st<2?30:26.4;const set=h>22&&w>14&&R()<.5;if(set){const h1=h*(.5+R()*.2);g.box(x,y,z,w,d,h1,c,s,st,t,rf,fh,fh);g.box(x,y+h1,z,w*.72,d*.72,h-h1,c,s,st,t,rf,fh,fh)}else g.box(x,y,z,w,d,h,c,s,st,t,rf,fh,fh);const W2=set?w*.72:w,D2=set?d*.72:d;
      const put=(u,vv,ww,dd,hh,a,b)=>{const p=Pt(u*W2,vv*D2,0);g.box(p[0],y+h,p[2],ww,dd,hh,c,s,-1,a,b)};put((R()-.5)*.4,(R()-.5)*.4,W2*.26,D2*.24,2.8,[.42,.40,.36],[.5,.47,.42]);const n=2+R()*4|0;for(let i=0;i<n;i++)put((R()-.5)*.74,(R()-.5)*.74,1+R()*2.2,1+R()*1.6,1+R()*1.2,[.40,.41,.41],[.52,.53,.52]);
      if(R()<.4){const u=(R()<.5?-1:1)*.28,vv=(R()<.5?-1:1)*.28,p=Pt(u*W2,vv*D2,0);for(let i=0;i<5;i++){const a=i/5*3.1416;g.box(p[0],y+h+1.2,p[2],3.0,.98,2.4,Math.cos(a),Math.sin(a),-1,[.33,.23,.16],[.24,.19,.15])}}if(R()<.22)put(0,.36,W2*.7,.35,2.6,[.55,.18,.12],[.2,.2,.2])}
    {const n=g.p.length/3;g.b??=[];const yb=Math.max(0,y);while(g.b.length<n)g.b.push(yb)}addSolid({x,z,w,d,h,y,c,s})}
  {const cc=[[.62,.60,.55],[.12,.13,.15],[.50,.10,.08],[.16,.24,.36],[.30,.36,.26],[.62,.50,.24]];for(const r of WD.roads){if(r.k>1||r.p.length<3)continue;let L=0;for(let i=1;i<r.p.length;i++){const a=r.p[i-1],b=r.p[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);L+=l;if(R()>l*.028)continue;const dx=(b[0]-a[0])/l,dz=(b[1]-a[1])/l,sd=R()<.5?-1:1,of=sd*(R()<.35?r.w/2-2.6:r.w*.17),x=a[0]-dz*of,z=a[1]+dx*of,hh=height(a[0],a[1]);if(hh<2)continue;const k=Math.floor(x/420)+','+Math.floor(z/420),g=cells.get(k);if(!g)continue;const cr=cc[R()*6|0],bus=R()<.1,l2=bus?9:4.4,w2=bus?2.6:1.9,y=hh+.35;g.box(x,y,z,l2,w2,bus?2.6:.95,dx,dz,-1,cr.map(q=>q*.7),cr);if(!bus)g.box(x-dx*.3,y+.95,z-dz*.3,2.1,1.6,.55,dx,dz,-1,[.08,.1,.12],cr.map(q=>q*.9));const n=g.p.length/3;while(g.b.length<n)g.b.push(y)}}}
  const smt=shadowMat('CITY');const out=[];for(const g of cells.values()){const ge=g.geo(),m=new T.Mesh(ge,mat);m.matrixAutoUpdate=false;scene.add(m);const s=new T.Mesh(ge,smt);s.matrixAutoUpdate=false;s.renderOrder=-7;s.frustumCulled=false;scene.add(s);out.push([m,s])}
  return out}
/* ---------- 도로·활주로 ---------- */
function ribbon(p,w,B,y0=.3,kd=0){let L=0;const k0=B.p.length/3;for(let i=0;i<p.length;i++){const a=p[Math.max(0,i-1)],b=p[Math.min(p.length-1,i+1)];let dx=b[0]-a[0],dz=b[1]-a[1];const l=Math.hypot(dx,dz)||1;dx/=l;dz/=l;if(i)L+=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);for(const q of[-1,1]){const x=p[i][0]-dz*q*w/2,z=p[i][1]+dx*q*w/2;B.p.push(x,Math.max(height(x,z),height(p[i][0],p[i][1])-.4,kd===1&&x>0&&x<2048?3.25:-9)+y0,z);B.n.push(0,1,0);B.u.push(q*.5+.5,L);B.c.push(w,kd,0,0)}if(i){const k=k0+(i-1)*2;B.i.push(k,k+1,k+2,k+1,k+3,k+2)}}}
export const runways=[];
export function buildRoads(scene){const B=new GB;for(const r of WD.roads){const q=[];for(let i=1;i<r.p.length;i++){const a=r.p[i-1],b=r.p[i];q.push(a,[(a[0]+b[0])/2,(a[1]+b[1])/2])}q.push(r.p[r.p.length-1]);ribbon(q,r.w,B,[.30,.38,.24,.46][r.k],r.k)}
  const mk=(kind)=>new T.ShaderMaterial({uniforms:{...U,...UT},transparent:kind==='road',polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-8,vertexShader:`attribute vec4 tl;varying vec4 vT;varying vec2 vU;varying vec3 vW;void main(){vT=tl;vU=uv;vW=position;vec4 p=projectionMatrix*viewMatrix*vec4(position,1.);p.z-=.00010*p.w;gl_Position=p;}`,
    fragmentShader:GL+JS+`uniform sampler2D uD,uShd;varying vec4 vT;varying vec2 vU;varying vec3 vW;
     float ln(float x,float w){float f=fwidth(x);return (1.-smoothstep(w,w+f,abs(x)))*min(1.,w*2./f);}
     // 7세그먼트풍 활주로 숫자
     float sg(vec2 p,vec2 a,vec2 b){vec2 d=abs(p-(a+b)*.5)-abs(b-a)*.5-.13;return step(max(d.x,d.y),0.);}
     float dig(vec2 p,int n){float s=0.;if(n!=1&&n!=4)s=max(s,sg(p,vec2(-.4,1.),vec2(.4,1.)));if(n!=0&&n!=1&&n!=7)s=max(s,sg(p,vec2(-.4,0.),vec2(.4,0.)));if(n!=1&&n!=4&&n!=7)s=max(s,sg(p,vec2(-.4,-1.),vec2(.4,-1.)));if(n!=1&&n!=2&&n!=3&&n!=7)s=max(s,sg(p,vec2(-.4,0.),vec2(-.4,1.)));if(n!=5&&n!=6)s=max(s,sg(p,vec2(.4,0.),vec2(.4,1.)));if(n==2||n==6||n==8||n==0)s=max(s,sg(p,vec2(-.4,-1.),vec2(-.4,0.)));if(n!=2)s=max(s,sg(p,vec2(.4,-1.),vec2(.4,0.)));return s;}
     void main(){float wr=texture2D(uD,vec2(vU.x/7.,vU.y/140.)).r;float g=texture2D(uD,vW.xz/7.).r*.6+texture2D(uD,vW.xz/43.).r*.4;vec3 c=vec3(.078,.080,.082)*(.6+.8*g);float al=1.;float d=distance(vW,uCam);
      ${kind==='road'?`float x=(vU.x-.5)*vT.x,hw=vT.x*.5;if(vT.y>2.5){float tie=smoothstep(.30,.42,abs(fract(vU.y/1.3)-.5));float r1=min(abs(x-1.),abs(x+1.));if(vT.x>5.5)r1=min(min(abs(abs(x)-1.2),abs(abs(x)-3.2)),9.);c=vec3(.15,.135,.115)*(.6+.8*g);c=mix(c,vec3(.075,.05,.035),tie*step(r1,1.)*.75);c=mix(c,vec3(.34,.33,.33),(1.-smoothstep(.10,.42,r1))*.9);al=smoothstep(.5,.38,abs(vU.x-.5)+(g-.5)*.16);}
       else if(vT.y>1.5){c=vec3(.30,.215,.128)*(.55+.9*g);float rt=exp(-pow((abs(x)-vT.x*.2)/.42,2.));c*=1.+.30*rt;c=mix(c,c*vec3(.55,.75,.42),exp(-pow(x/.34,2.))*.5);al=smoothstep(.52,.26,abs(vU.x-.5)+(g-.5)*.34);}
       else{c*=1.6;float av=step(.5,vT.y);float sw=smoothstep(hw-1.9,hw-1.6,abs(x));c=mix(c,vec3(.255,.245,.225)*(.75+.5*g),sw);c=mix(c,vec3(.35),ln(abs(x)-(hw-1.75),.13)*.6);float dash=step(.45,fract(vU.y/8.));float wh=mix(ln(x,.14)*dash,max(ln(abs(x)-.35,.12),ln(abs(x)-(hw-1.7)*.5,.13)*dash),av);c=mix(c,mix(vec3(.50),vec3(.52,.36,.07),av*step(abs(x),.8)),wh*.8);al=1.;}if(al<.01)discard;`
      :`float x=vU.x,y=vU.y,L=vT.x,hw=vT.y;float k=vT.z;vec3 wt=vec3(.62)*(.65+.55*g);if(k<.5){ // 활주로
         float e=L-abs(y);float s=sign(y);vec2 q=vec2(x*s,e);float m=0.;m=max(m,ln(abs(x)-(hw-1.4),.45));m=max(m,ln(x,.45)*step(.42,fract(y/60.))*step(110.,e));m=max(m,step(8.,e)*step(e,42.)*step(.5,fract((abs(x)-2.4)/3.7))*step(2.4,abs(x))*step(abs(x),hw-3.));m=max(m,step(abs(abs(x)-9.),3.2)*step(300.,e)*step(e,345.));for(int i=0;i<3;i++)m=max(m,step(abs(abs(x)-9.),2.6-float(i)*.5)*step(420.+float(i)*110.,e)*step(e,442.+float(i)*110.));
         float n0=floor(vT.w+.5);float nn=s>0.?mod(n0+18.-1.,36.)+1.:n0;int a=int(floor(nn/10.)),b=int(mod(nn,10.));m=max(m,dig((vec2(q.x+4.5,q.y-68.))/vec2(5.2,8.5),a));m=max(m,dig((vec2(q.x-4.5,q.y-68.))/vec2(5.2,8.5),b));
         float rub=exp(-pow((abs(x)-3.2)/3.,2.))*smoothstep(700.,380.,e)*smoothstep(120.,260.,e);c*=1.-.45*rub;c=mix(c,wt,m*smoothstep(.25,.5,wr+.12)*(1.-.4*rub));}
       else if(k<1.5){float m=ln(x,.12);c=mix(c*1.25,vec3(.60,.42,.04),m*(1.-smoothstep(300.,1500.,d)));}
       else{vec2 t=fract(vW.xz/7.5);float jn=1.-smoothstep(0.,.02,min(min(t.x,1.-t.x),min(t.y,1.-t.y)));vec2 id=floor(vW.xz/7.5);c=vec3(.20,.197,.188)*(.70+.5*g)*(.92+.13*fract(sin(dot(id,vec2(12.99,78.2)))*4375.5));c*=1.-.45*jn*(1.-smoothstep(200.,900.,d));}`}
      float sh=texture2D(uShd,vW.xz/${W.toFixed(1)}+.5).r*cloudSh(vW)*jsh(vW.xz);vec3 o=c*(uSunCol*max(uSun.y,0.)*sh+uAmb)/PI;
      vec3 V=normalize(uCam-vW);float f=pow(1.-max(V.y,0.),5.)*.16;o=mix(o,skyCol(reflect(-V,vec3(0.,1.,0.))),f);
      gl_FragColor=vec4(aerial(o,vW),al);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
     }`});
  const m=new T.Mesh(B.geo(),mk('road'));m.renderOrder=-9;m.frustumCulled=false;scene.add(m);
  const P=new GB,lights=[];const pad=(o,cx,cz,hw,hl,k,num,dy)=>{const c=Math.cos(o.rot),s=Math.sin(o.rot);const f=(u,v)=>[o.x+u*c-v*s,o.y+dy,o.z+u*s+v*c];const a=P.p.length/3;const nx=Math.max(1,Math.ceil(hl/120));for(let i=0;i<=nx;i++){const u=-hl+2*hl*i/nx;for(const q of[-1,1]){P.p.push(...f(cx+u,cz+q*hw));P.n.push(0,1,0);P.u.push(q*hw,u);P.c.push(hl,hw,k,num)}if(i){const b=a+(i-1)*2;P.i.push(b,b+1,b+2,b+1,b+3,b+2)}}};
  // 로컬 축: +u = 활주로 방향
  for(const[o,num]of[[WD.ab,17]]){const L=o.L;pad(o,0,0,15,L,0,num,.34);pad(o,0,-34,5,L-40,1,0,.26);pad(o,-70,-62,18,190,2,0,.24);for(const q of[-L+60,-90,90,L-60])pad(o,q,-19,18,5,1,0,.25)}
  const pm=new T.Mesh(P.geo(),mk('pad'));pm.renderOrder=-8;pm.frustumCulled=false;scene.add(pm);return lights}
export function local(o,u,v){const c=Math.cos(o.rot),s=Math.sin(o.rot);return[o.x+u*c-v*s,o.z+u*s+v*c]}
export {addSolid};
/* ---------- 구름 ---------- */
export class Clouds{
  constructor(scene,n,pf,pfb){const R=rng(77),L=this.L=[];while(L.length<n){const cx=(R()-.5)*W,cz=(R()-.5)*W*1.35,b=215+R()*40,k=1+(R()*3|0);for(let i=0;i<k&&L.length<n;i++){const s=(110+R()*150)*(i?.7:1);L.push({x:cx+(R()-.5)*s*1.3,y:b,z:cz+(R()-.5)*s*1.3,s,k:R()})}}
    for(const c of L){c.o=[];const m=20+R()*10|0,el=.55+R()*.4;for(let i=0;i<m;i++){const a=R()*6.283,q=Math.pow(R(),.6),x=Math.cos(a)*q,z=Math.sin(a)*q;c.o.push([x*.36*c.s,((1-q*q)*R()*.20)*c.s,z*.36*c.s*el,(.26+(1-q)*.22+R()*.14)*c.s,R()*4|0,R()*6.28])}}
    const q=new T.PlaneGeometry(1,1);this.PM=420;const pg=this.pg=new T.InstancedBufferGeometry();pg.index=q.index;pg.setAttribute('position',q.attributes.position);pg.setAttribute('uv',q.attributes.uv);this.pa=new T.InstancedBufferAttribute(new Float32Array(this.PM*4),4);this.pb=new T.InstancedBufferAttribute(new Float32Array(this.PM*4),4);pg.setAttribute('ins',this.pa);pg.setAttribute('fr',this.pb);
    this.pm=new T.ShaderMaterial({uniforms:{...U,uA:{value:pf},uB:{value:pfb},uOp:{value:.86}},transparent:true,depthWrite:false,premultipliedAlpha:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,vertexShader:`attribute vec4 ins,fr;uniform vec3 uCam,uSun;varying vec2 vU;varying vec3 vW,vL;varying float vA,vH;void main(){vec3 f=normalize(uCam-ins.xyz);vec3 R0=normalize(vec3(1.,0.,-f.x/max(f.z,.2)*0.)),U0=cross(f,R0);R0=cross(U0,f);float c=cos(fr.w),s=sin(fr.w);vec3 r=R0*c+U0*s,u=-R0*s+U0*c;vW=ins.xyz+(r*position.x+u*position.y)*ins.w;vU=vec2((fr.x+uv.x*.99+.005)/4.,1.-uv.y);vL=vec3(dot(uSun,r),dot(uSun,u),dot(uSun,f));vA=fr.y;vH=fr.z;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
      fragmentShader:GL+`uniform sampler2D uA,uB;uniform float uOp;varying vec2 vU;varying vec3 vW,vL;varying float vA,vH;void main(){vec4 a=texture2D(uA,vU);float al=pow(a.a,1.5)*vA*uOp*.62;if(al<.004)discard;vec3 p=a.rgb*a.rgb,q=texture2D(uB,vU).rgb;q*=q;vec3 l2=vL*vL;float s=(vL.x>0.?p.r:p.g)*l2.x+(vL.y>0.?p.b:q.r)*l2.y+(vL.z>0.?q.g:q.b*.5)*l2.z;s*=mix(.45,1.05,vH);vec3 c=uSunCol*s*.27+mix(uAmbH*.7,uAmb,.35+.65*vH)*.25;c*=mix(vec3(1.),vec3(.30,.34,.40),uGl);c=aerial(c,vW);gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor*=al;}`});this.mesh=new T.Mesh(pg,this.pm);this.mesh.frustumCulled=false;this.mesh.renderOrder=12;scene.add(this.mesh);
    const c=document.createElement('canvas');c.width=c.height=1024;const x=c.getContext('2d');x.fillStyle='#000';x.fillRect(0,0,1024,1024);for(const q of L)for(const o of q.o)for(const w of[-W,0,W]){const X=((q.x+o[0])/W+.5)*1024,Y=((q.z+o[2]+w)/W+.5)*1024,e=o[3]*.55/W*1024,g=x.createRadialGradient(X,Y,0,X,Y,e);g.addColorStop(0,'rgba(255,255,255,.28)');g.addColorStop(.5,'rgba(255,255,255,.2)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.beginPath();x.arc(X,Y,e,0,7);x.fill()}
    const t=new T.CanvasTexture(c);t.flipY=false;t.wrapS=t.wrapT=T.RepeatWrapping;t.minFilter=T.LinearMipmapLinearFilter;U.uCloudSh.value=t}
  update(cam,cov=1,top=1e9){const p=cam.position,A=this.pa.array,B=this.pb.array,w=U.uWind.value;let m=0;for(const c of this.L){if(c.k>cov)continue;const cx=c.x-w.x,cz=c.z-w.y;if(Math.abs(cz-p.z+90)>620||Math.abs(cx-p.x)>420)continue;const f=Math.min(1,Math.max(0,(top-c.y-40)/40));if(f<=0)continue;for(const o of c.o){if(m>=this.PM)break;A[m*4]=cx+o[0];A[m*4+1]=c.y+o[1];A[m*4+2]=cz+o[2];A[m*4+3]=o[3];B[m*4]=o[4];B[m*4+1]=f;B[m*4+2]=ss(0,.13,o[1]/c.s);B[m*4+3]=o[5];m++}}this.pg.instanceCount=m;this.mesh.visible=m>0;this.pa.needsUpdate=this.pb.needsUpdate=true}}
