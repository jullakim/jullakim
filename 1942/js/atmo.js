// 하늘·대기: 단일 산란을 CPU로 적분해 LUT로 만들고, 모든 셰이더가 같은 LUT로 원경을 흐리게 합니다.
import * as T from '../lib/three.js?v=ea5a7a49';
const PI=Math.PI,W=96,H=48;
export const TOD={
  s1:{el:38,az:318,sun:21,exp:.45,cov:.62},
  s2:{el:58,az:322,sun:20,exp:.45,cov:.85},
  s3:{el:17,az:300,sun:23,exp:.56,cov:.55},
  s4:{el:34,az:328,sun:13,exp:.80,cov:.6,storm:1},
  dawn:{el:13,az:300,sun:24,exp:.80,cov:.5}
};
export const U={
  uSky:{value:null},uSun:{value:new T.Vector3(0,1,0)},uSunCol:{value:new T.Vector3()},uAmb:{value:new T.Vector3()},uAmbH:{value:new T.Vector3()},
  uCam:{value:new T.Vector3()},uTime:{value:0},uNight:{value:0},uCloudSh:{value:null},uWind:{value:new T.Vector2()},uHaze:{value:1},uCov:{value:1},uGl:{value:0}
};
function scatter(sun,I,out){ // out: Float32Array W*H*4
  const Rg=6360e3,Rt=6440e3,Hr=8000,Hm=1200,bR=[5.8e-6,13.5e-6,33.1e-6],bM=9e-6,oz=[.65e-6,1.88e-6,.085e-6],g=.76;
  const hit=(y,mu)=>{const b=y*mu,c=y*y-Rt*Rt;return -b+Math.sqrt(b*b-c)};
  const sy=Math.sin(sun),cy=Math.cos(sun);
  for(let j=0;j<H;j++){const el=Math.pow(j/(H-1),2)*PI/2+.004,sv=Math.sin(el),cv=Math.cos(el);
    for(let i=0;i<W;i++){const az=i/(W-1)*PI,dx=cv*Math.cos(az),dz=cv*Math.sin(az),dy=sv;const mu=dx*cy+dy*sy;
      const pR=3/(16*PI)*(1+mu*mu),pM=3/(8*PI)*((1-g*g)*(1+mu*mu))/((2+g*g)*Math.pow(1+g*g-2*g*mu,1.5));
      const y0=Rg+300,tm=hit(y0,dy),N=28;let oR=0,oM=0,R=[0,0,0],M=[0,0,0],MS=[0,0,0],pt=0;
      for(let k=0;k<N;k++){const f=(k+1)/N,t1=tm*f*f*f,ds=t1-pt,t=(t1+pt)/2;pt=t1;const px=dx*t,py=y0+dy*t,pz=dz*t,r=Math.hypot(px,py,pz),h=Math.max(0,r-Rg);
        const hr=Math.exp(-h/Hr)*ds,hm=Math.exp(-h/Hm)*ds;oR+=hr;oM+=hm;
        const smu=(px*cy+py*sy)/r;let lR=0,lM=0,ok=1;const tl=hit(r,smu);
        if(smu<-Math.sqrt(1-(Rg/r)*(Rg/r)))ok=0;
        if(ok){const n=8;let p=0;for(let q=0;q<n;q++){const f2=(q+1)/n,e=tl*f2*f2,d=e-p,u=(e+p)/2;p=e;const hh=Math.max(0,Math.hypot(px+cy*u,py+sy*u,pz)-Rg);lR+=Math.exp(-hh/Hr)*d;lM+=Math.exp(-hh/Hm)*d}}
        for(let c=0;c<3;c++){const vt=Math.exp(-(bR[c]*oR+bM*1.1*oM+oz[c]*oR));if(ok){const a=vt*Math.exp(-(bR[c]*lR+bM*1.1*lM+oz[c]*lR));R[c]+=a*hr;M[c]+=a*hm;
          MS[c]+=vt*(bR[c]*hr+bM*hm)*Math.exp(-(bR[c]*lR+oz[c]*lR)*.45)*.055}}}
      const o=(j*W+i)*4;for(let c=0;c<3;c++)out[o+c]=I*(R[c]*bR[c]*pR+M[c]*bM*pM+MS[c]);out[o+3]=1}}
  const tr=[0,0,0];{const y0=Rg+300,tl=hit(y0,sy);let lR=0,lM=0;for(let q=0;q<40;q++){const t=(q+.5)/40*tl,hh=Math.hypot(cy*t,y0+sy*t)-Rg;lR+=Math.exp(-hh/Hr)*tl/40;lM+=Math.exp(-hh/Hm)*tl/40}
    for(let c=0;c<3;c++)tr[c]=I*Math.exp(-(bR[c]*lR+bM*1.1*lM+oz[c]*lR))}
  return tr}
const mixf=(a,b,k)=>a+(b-a)*k;
export function setTOD(k){
  const t=TOD[k],el=t.el*PI/180,az=t.az*PI/180,a=new Float32Array(W*H*4);const tr=scatter(el,t.sun,a);
  U.uSun.value.set(Math.cos(el)*Math.sin(az),Math.sin(el),-Math.cos(el)*Math.cos(az));
  if(k==='night')for(let i=0;i<W*H;i++){a[i*4]=a[i*4]*.9+.0004;a[i*4+1]=a[i*4+1]*.95+.0007;a[i*4+2]=a[i*4+2]*1.05+.0015}
  const am=[0,0,0],ah=[0,0,0];let w1=0,w2=0;for(let j=0;j<H;j++){const e=Math.pow(j/(H-1),2)*PI/2,de=2*(j/(H-1))/(H-1);for(let i=0;i<W;i++){const o=(j*W+i)*4,wa=Math.cos(e)*Math.sin(e)*de,wb=Math.cos(e)*Math.cos(e)*de;w1+=wa;w2+=wb;for(let c=0;c<3;c++){am[c]+=a[o+c]*wa;ah[c]+=a[o+c]*wb}}}
  if(t.storm){for(let i=0;i<W*H;i++){const o=i*4,m=(a[o]+a[o+1]+a[o+2])/3;a[o]=mixf(a[o],m*.86,.7);a[o+1]=mixf(a[o+1],m*.98,.7);a[o+2]=mixf(a[o+2],m*1.16,.7)}const m=(tr[0]+tr[1]+tr[2])/3;tr[0]=m*.80;tr[1]=m*.74;tr[2]=m*.72}
  if(k==='night'){tr[0]*=.72;tr[1]*=.9;tr[2]*=1.3}U.uSunCol.value.set(...tr);{const g=(a,w)=>{a=a.map(v=>v/w*PI);const m=(a[0]+a[1]+a[2])/3;return a.map(v=>v*.62+m*.38)};if(t.storm)for(let c=0;c<3;c++){am[c]*=1.55;ah[c]*=1.4}U.uAmb.value.set(...g(am,w1));U.uAmbH.value.set(...g(ah,w2))}U.uNight.value=k==='s3'?.55:k==='s4'?.8:k==='dawn'?.4:0;
  const h=new Uint16Array(a.length);for(let i=0;i<a.length;i++)h[i]=T.DataUtils.toHalfFloat(a[i]);
  if(U.uSky.value)U.uSky.value.dispose();const x=new T.DataTexture(h,W,H,T.RGBAFormat,T.HalfFloatType);x.magFilter=x.minFilter=T.LinearFilter;x.needsUpdate=true;U.uSky.value=x;
  return t}
export const GL=/*glsl*/`
uniform sampler2D uSky,uCloudSh;uniform vec3 uSun,uSunCol,uAmb,uAmbH,uCam;uniform float uTime,uNight,uHaze;uniform vec2 uWind;uniform float uCov,uGl;
#ifndef PI
#define PI 3.14159265
#endif
vec3 skyCol(vec3 d){float e=asin(clamp(d.y,0.,1.));vec2 h=normalize(d.xz+vec2(1e-5,0.)),s=normalize(uSun.xz);float a=acos(clamp(dot(h,s),-1.,1.))/PI;
 return texture2D(uSky,vec2(a*(95./96.)+.5/96.,sqrt(e/1.5707963)*(47./48.)+.5/48.)).rgb;}
vec3 aerial(vec3 c,vec3 w){vec3 v=w-uCam;float d=length(v);v/=max(d,1e-3);float h0=max(uCam.y,0.),h1=max(w.y,0.),dh=h1-h0;float a=exp(-h0/2200.),b=exp(-h1/2200.);float m=abs(dh)<8.?a:(a-b)*2200./dh;
 float od=d*m*uHaze*2.5e-5;vec3 ex=exp(-od*vec3(.62,.86,1.22));vec3 f=skyCol(normalize(vec3(v.x,max(v.y,.0)+.035,v.z)));return c*ex+f*(1.-ex);}
float cloudSh(vec3 w){vec2 p=w.xz+uSun.xz/max(uSun.y,.16)*min(0.,w.y-235.)*-1.;p=(p+uWind)/8192.+.5;return 1.-.62*uCov*texture2D(uCloudSh,p).r;}
`;
// 표준 재질(비행기·건물)에도 같은 대기 효과를 넣습니다
export function patch(m,o={}){
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,U);if(o.u)Object.assign(s.uniforms,o.u);
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>',`#include <project_vertex>
    vec4 wp_=vec4(transformed,1.);
    #ifdef USE_INSTANCING
    wp_=instanceMatrix*wp_;
    #endif
    vWP=(modelMatrix*wp_).xyz;`);
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vWP;\n'+GL+(o.pars||'')).replace('#include <clipping_planes_fragment>',(o.clip?'if(vWP.y<0.)discard;\n':'')+'#include <clipping_planes_fragment>').replace('#include <opaque_fragment>',`${o.frag||''}
    #include <opaque_fragment>
    gl_FragColor.rgb=aerial(gl_FragColor.rgb,vWP);`)};
  m.customProgramCacheKey=()=>'p'+(o.key||'')+(o.clip?1:0);return m}
export function makeSky(det){
  const m=new T.ShaderMaterial({uniforms:{...U,uDet:{value:det}},depthTest:false,depthWrite:false,side:T.BackSide,
    vertexShader:`varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}`,
    fragmentShader:GL+`varying vec3 vD;uniform sampler2D uDet;
    float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
    void main(){vec3 d=normalize(vD);vec3 c=skyCol(vec3(d.x,max(d.y,0.),d.z));float mu=dot(d,uSun);
     if(d.y>.015){vec2 p=d.xz/(d.y+.12);vec2 q=mat2(.8,.6,-.6,.8)*p;float n=texture2D(uDet,q*vec2(.05,.028)+uTime*.00006).g*.6+texture2D(uDet,q*vec2(.17,.09)+.3).g*.4;float m=texture2D(uDet,p*.013+.17,2.).r;float ci=smoothstep(.50,.78,n+(m-.5)*.8)*smoothstep(.02,.3,d.y)*.5;
       vec3 cc=uSunCol*(.055+.20*pow(max(mu,0.),6.))+uAmbH*.16;c=mix(c,cc,ci*.62);}
     if(uNight>.9){vec3 s=floor(d*190.);float r=h3(s);vec3 f=fract(d*190.)-.5;c+=step(.9972,r)*smoothstep(.45,.05,length(f))*(.02+.10*fract(r*7919.))*smoothstep(0.,.25,d.y)*vec3(.9,.95,1.1)*.4;}
     float disc=smoothstep(.99994,.99997,mu);c+=uSunCol*(disc*(uNight>.9?3.:30.)+pow(max(mu,0.),900.)*.35+pow(max(mu,0.),90.)*.03);
     gl_FragColor=vec4(c,1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`});
  const s=new T.Mesh(new T.SphereGeometry(1,48,24),m);s.frustumCulled=false;s.renderOrder=-100;return s}
// 필름 톤커브
T.ShaderChunk.tonemapping_pars_fragment=T.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',`vec3 CustomToneMapping(vec3 c){c*=toneMappingExposure;
 c=mat3(.842,.0423,.0423,.0784,.878,.0784,.0793,.0792,.879)*c; // AgX inset 계열로 과포화 방지
 c=max(c,1e-5);vec3 x=c*(c*2.51+.02)/(c*(c*2.43+.59)+.14);x=clamp(x,0.,1.);float l=dot(x,vec3(.2126,.7152,.0722));return clamp(mix(vec3(l),x,1.13),0.,1.);}`);
