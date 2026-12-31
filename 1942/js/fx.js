// 입자(6방향 조명 연기·폭발), 예광탄, 비행운, 화염
import * as T from '../lib/three.js?v=ea5a7a49';
import {U,GL} from './atmo.js?v=ea5a7a49';
import {loadTex} from './world.js?v=ea5a7a49';
const MAX=2400,R=Math.random;
export class FX{
  async init(scene){const o={clamp:1};const [a,b,c,d,e,f]=await Promise.all(['boom.webp','boom_b.webp','boomg.webp','boomg_b.webp','puff.webp','puff_b.webp'].map(n=>loadTex(n,o)));
    this.p=[];this.free=[];const q=new T.PlaneGeometry(1,1),g=this.g=new T.InstancedBufferGeometry();g.index=q.index;g.setAttribute('position',q.attributes.position);g.setAttribute('uv',q.attributes.uv);
    const at=(n,k)=>{const x=new T.InstancedBufferAttribute(new Float32Array(MAX*k),k);x.setUsage(T.DynamicDrawUsage);g.setAttribute(n,x);return x};this.A=at('iA',4);this.B=at('iB',4);this.C=at('iC',4);g.instanceCount=0;
    this.m=new T.ShaderMaterial({uniforms:{...U,t0:{value:a},t1:{value:b},t2:{value:c},t3:{value:d},t4:{value:e},t5:{value:f},uR:{value:new T.Vector3()},uUp:{value:new T.Vector3()},uF:{value:new T.Vector3()}},transparent:true,depthWrite:false,premultipliedAlpha:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
      vertexShader:`attribute vec4 iA,iB,iC;varying vec2 vU;varying vec4 vB,vC;varying vec3 vW,vL;uniform vec3 uR,uUp,uF,uSun,uCam;void main(){float c=cos(iB.x),s=sin(iB.x);vec3 r=uR*c+uUp*s,u=-uR*s+uUp*c;if(iB.y>99.&&iB.y<200.){vec3 f=normalize(uCam-iA.xyz);r=normalize(vec3(f.z,0.,-f.x)+1e-5);u=normalize(mix(vec3(0.,1.,0.),cross(f,r),smoothstep(.5,.95,abs(f.y))));}
       vW=iA.xyz+(r*position.x+u*position.y)*iA.w;vU=uv;vB=iB;vC=iC;vL=vec3(dot(uSun,r),dot(uSun,u),dot(uSun,uF));gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);vec3 tc=uCam-vW;float dc=length(tc);vec4 c2=projectionMatrix*viewMatrix*vec4(vW+tc/dc*min(iA.w*(iB.y>299.?.6:.4),dc*.6),1.);gl_Position.z=c2.z/c2.w*gl_Position.w;}`,
      fragmentShader:GL+`uniform sampler2D t0,t1,t2,t3,t4,t5;varying vec2 vU;varying vec4 vB,vC;varying vec3 vW,vL;
      vec2 gx,gy;vec4 cell(sampler2D t,float f,float n,float m){vec2 q=vec2(mod(f,n),floor(f/n));vec2 s=vec2(n,m);return textureGrad(t,(q+vec2(vU.x,1.-vU.y)*.99+.005)/s,gx/s,gy/s);}
      void main(){gx=dFdx(vU);gy=dFdy(vU);float vy=vB.y+.004;float ty=floor(vy/100.),fr=max(vy-ty*100.-.004,0.);vec4 a,b;float em=0.;
       if(ty>2.5){float r=length(vU-.5)*2.;float g=pow(max(1.-r,0.),2.6)*.8+pow(max(1.-r,0.),10.)*4.;vec3 c=vC.rgb*g*vB.w;gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb*=smoothstep(1.,.6,r);gl_FragColor.a=0.;return;}
       if(ty>1.5){a=cell(t4,mod(floor(fr+.5),4.),4.,1.);b=cell(t5,mod(floor(fr+.5),4.),4.,1.);}
       else{float f0=floor(fr),k=fr-f0,f1=min(f0+1.,35.);vec4 a0,a1,b0,b1;if(ty<.5){a0=cell(t0,f0,6.,6.);a1=cell(t0,f1,6.,6.);b0=cell(t1,f0,6.,6.);b1=cell(t1,f1,6.,6.);}else{a0=cell(t2,f0,6.,6.);a1=cell(t2,f1,6.,6.);b0=cell(t3,f0,6.,6.);b1=cell(t3,f1,6.,6.);}
        a=vec4(mix(a0.rgb*a0.a,a1.rgb*a1.a,k),mix(a0.a,a1.a,k));a.rgb/=max(a.a,1e-3);b=mix(b0,b1,k);em=b.b;}
       float al=a.a*vB.z;if(al<.004)discard;vec3 p=a.rgb*a.rgb,q=b.rgb*b.rgb;vec3 l=vL,l2=l*l;float s=(l.x>0.?p.r:p.g)*l2.x+(l.y>0.?p.b:q.r)*l2.y+(l.z>0.?q.g:q.g*.25)*l2.z;
       vec3 c=vC.rgb*(uSunCol*s*.19+mix(uAmbH*.6,uAmb,p.b)*.15);
       if(ty<1.5){float lf=clamp(vC.a,0.,1.);float t=max(0.,em*em-.10)/.90*(1.-smoothstep(.22,.55,lf));c+=vec3(pow(t,1.3)*2.5+t*.15,pow(t,1.9)*1.35,pow(t,4.2)*1.1)*1.6*vB.w;}else c+=vB.w*vec3(1.,.38,.08)*p.b*8.;
       c=aerial(c,vW);gl_FragColor=vec4(c,1.);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
       gl_FragColor*=al;}`});
    this.mesh=new T.Mesh(g,this.m);this.mesh.frustumCulled=false;this.mesh.renderOrder=30;scene.add(this.mesh);
    // 예광탄
    const tg=this.tg=new T.InstancedBufferGeometry();tg.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,1,1,0,-1,1,0],3));tg.setIndex([0,1,2,0,2,3]);const tt=(n,k)=>{const x=new T.InstancedBufferAttribute(new Float32Array(400*k),k);tg.setAttribute(n,x);return x};this.ta=tt('a',4);this.tb=tt('b',4);tg.instanceCount=0;
    const tm=new T.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,vertexShader:`attribute vec4 a,b;uniform vec3 uCam;varying vec2 v;varying float k;void main(){vec3 p=mix(a.xyz,b.xyz,position.y);vec3 s=normalize(cross(b.xyz-a.xyz,uCam-p));float d=distance(uCam,p);p+=s*position.x*max(a.w,d*.0011);v=vec2(position.x,position.y);k=b.w;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,fragmentShader:`varying vec2 v;varying float k;void main(){float e=(1.-abs(v.x));vec3 c=mix(vec3(1.,.42,.10),vec3(1.,.25,.12),k);gl_FragColor=vec4((c*e+vec3(1.,.9,.7)*pow(e,4.))*v.y*1.1,1.);}`});this.tr=new T.Mesh(tg,tm);this.tr.frustumCulled=false;this.tr.renderOrder=31;scene.add(this.tr)}
  add(o){if(this.p.length>=MAX-4){this.p.shift()}o.t=0;o.vx??=0;o.vy??=0;o.vz??=0;o.rot??=R()*6.28;o.vr??=0;o.r??=1;o.g??=1;o.b??=1;o.al??=1;o.em??=0;o.drag??=0;this.p.push(o);return o}
  glow(x,y,z,s,l,r,g,b,k=1){return this.add({x,y,z,ty:3,s0:s,s1:s*.4,life:l,r,g,b,em:k})}
  puff(x,y,z,s0,s1,l,c=.9,al=.7,v=[0,0,0],em=0){return this.add({x,y,z,ty:2,fr:R()*4|0,s0,s1,life:l,r:c,g:c,b:c,al,vx:v[0],vy:v[1],vz:v[2],vr:(R()-.5)*.6,em,drag:.6})}
  boom(p,s,vel,ground=false){const v=vel||{x:0,y:0,z:0};this.add({x:p.x,y:p.y+(ground?s*.72:0),z:p.z,ty:ground?1:0,s0:s*1.55,s1:s*2.05,life:3.6+s*.03,r:.105,g:.10,b:.098,rot:ground?0:R()*6.28,em:1,vx:v.x*.35,vy:v.y*.35+(ground?s*.12:0),vz:v.z*.35,drag:ground?.3:1.4});
    this.glow(p.x,p.y+(ground?s*.4:0),p.z,s*(ground?2:2.8),.11,1,.55,.22,1.0);this.glow(p.x,p.y+(ground?s*.4:0),p.z,s*(ground?1.8:3),.5,1,.36,.10,.55);
    const n=Math.min(18,6+s*.35|0);for(let i=0;i<n;i++){const a=R()*6.28,e=ground?R()*1.35:Math.acos(2*R()-1)-1.57,k=s*(1.1+R()*1.7),dx=Math.cos(a)*Math.cos(e),dy=Math.sin(e),dz=Math.sin(a)*Math.cos(e);this.sp.push({x:p.x,y:p.y,z:p.z,vx:dx*k+v.x*.5,vy:dy*k+v.y*.5+(ground?s*.4:0),vz:dz*k+v.z*.5,l:.9+R()*1.3,t:0,s:s*.055})}
    for(let i=0;i<7;i++)this.puff(p.x+(R()-.5)*s*.6,p.y+(ground?R()*.7:R()-.4)*s*.7,p.z+(R()-.5)*s*.5,s*.5,s*1.7,5.5+R()*3,.07,.85,[v.x*.2+(R()-.5)*s*.12,s*.05,v.z*.2+(R()-.5)*s*.12])}
  sp=[];ex=1;
  splash(p,s){for(let i=0;i<9;i++){const a=R()*6.28,k=R()*s*.35;this.add({x:p.x+Math.cos(a)*k*.5,y:1+s*.12,z:p.z+Math.sin(a)*k*.5,ty:2,fr:R()*4|0,s0:s*.25,s1:s*.85,life:1.5+R()*.7,r:1.5,g:1.55,b:1.6,al:.8,vx:Math.cos(a)*k*.8,vy:s*(.45+R()*.7),vz:Math.sin(a)*k*.8,gr:-s*.75,drag:.4})}}
  dust(p,s,c=[.55,.47,.34]){for(let i=0;i<4;i++)this.add({x:p.x,y:p.y+.5,z:p.z,ty:2,fr:R()*4|0,s0:s*.4,s1:s*1.6,life:1+R()*.8,r:c[0],g:c[1],b:c[2],al:.65,vx:(R()-.5)*s,vy:s*(.5+R()),vz:(R()-.5)*s,drag:1.4})}
  update(dt,cam,bul){const e=cam.matrixWorld.elements,u=this.m.uniforms;u.uR.value.set(e[0],e[1],e[2]);u.uUp.value.set(e[4],e[5],e[6]);u.uF.value.set(e[8],e[9],e[10]);
    for(let i=this.sp.length-1;i>=0;i--){const s=this.sp[i];s.t+=dt;if(s.t>s.l){this.sp.splice(i,1);continue}s.vy-=9.8*dt*1.6;s.x+=s.vx*dt;s.y+=s.vy*dt;s.z+=s.vz*dt;s.a=(s.a||0)+dt;if(s.a>.026){s.a=0;const k=1-s.t/s.l;this.add({x:s.x,y:s.y,z:s.z,ty:2,fr:R()*4|0,s0:s.s*2.6,s1:s.s*5,life:1.0,r:.22,g:.21,b:.2,al:.55*k,em:k>.55?(k-.5)*2:0});if(k>.35)this.add({x:s.x,y:s.y,z:s.z,ty:3,s0:s.s*2.2,s1:s.s,life:.05,r:1,g:.42,b:.12,em:1.6*k})}}
    const c=cam.position;let n=0;const P=this.p;for(let i=0;i<P.length;i++){const p=P[i];p.t+=dt;if(p.t<p.life){const k=Math.exp(-p.drag*dt);p.vx*=k;p.vy=p.vy*k+(p.gr||0)*dt;p.vz*=k;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.rot+=p.vr*dt;p.d=(p.x-c.x)*e[8]+(p.y-c.y)*e[9]+(p.z-c.z)*e[10];P[n++]=p}}P.length=n;P.sort((a,b)=>a.d-b.d);
    const A=this.A.array,B=this.B.array,C=this.C.array;let m=0;for(const p of P){if(p.d>2)continue;const f=p.t/p.life,q=1-Math.pow(1-f,2.2);const o=m*4;A[o]=p.x;A[o+1]=p.y;A[o+2]=p.z;A[o+3]=p.s0+(p.s1-p.s0)*(p.ty===3?f:q);B[o]=p.rot;let al=p.al,em=p.em,fr=p.fr||0;if(p.ty<2){fr=Math.min(35,f*36);al*=1-Math.max(0,(f-.55)/.45)**1.4}else if(p.ty===2){al*=Math.min(1,f*12)*(1-f)**1.25;em*=Math.max(0,1-f*3)}else em*=(1-f);
      const nd=-p.d;if(p.ty!==3)al*=Math.min(1,Math.max(0,(nd-3)/(A[o+3]*.35+4)));B[o+1]=p.ty*100+Math.min(fr,99);B[o+2]=al;B[o+3]=em*this.ex;C[o]=p.r;C[o+1]=p.g;C[o+2]=p.b;C[o+3]=f;m++}
    this.g.instanceCount=m;for(const x of[this.A,this.B,this.C]){x.clearUpdateRanges();x.addUpdateRange(0,m*4);x.needsUpdate=true}
    const a=this.ta.array,b=this.tb.array;let k=0;for(const s of bul){if(k>=400)break;if(!s.tr)continue;const L=Math.min(.028,s.t);const o=k*4;a[o]=s.p.x-s.v.x*L;a[o+1]=s.p.y-s.v.y*L;a[o+2]=s.p.z-s.v.z*L;a[o+3]=.10;b[o]=s.p.x;b[o+1]=s.p.y;b[o+2]=s.p.z;b[o+3]=s.own?0:1;k++}this.tg.instanceCount=k;this.ta.needsUpdate=this.tb.needsUpdate=true}}
// 날개끝 비행운 리본
export class Ribbon{constructor(scene,n=70,w=.35,c=1){this.n=n;this.w=w;this.p=[];const g=this.g=new T.BufferGeometry();this.a=new T.BufferAttribute(new Float32Array(n*6),3);this.b=new T.BufferAttribute(new Float32Array(n*6),3);g.setAttribute('position',this.a);g.setAttribute('k',this.b);const ix=[];for(let i=0;i<n-1;i++)ix.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2);g.setIndex(ix);
    this.m=new T.Mesh(g,Ribbon.mat??=new T.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,side:T.DoubleSide,vertexShader:`attribute vec3 k;varying vec3 v;varying vec3 vW;void main(){v=k;vW=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,fragmentShader:GL+`varying vec3 v;varying vec3 vW;void main(){float a=v.y*pow(max(0.,1.-abs(v.x)),1.4);vec3 c=(uSunCol*.20+uAmb*.22);gl_FragColor=vec4(aerial(c,vW),a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`}));this.m.frustumCulled=false;this.m.renderOrder=29;scene.add(this.m)}
  update(dt,x,y,z,s,cam){const P=this.p;for(const q of P)q.t+=dt;const l=P[0];if(!l||(x-l.x)**2+(y-l.y)**2+(z-l.z)**2>25)P.unshift({x,y,z,s,t:0});else{l.x=x;l.y=y;l.z=z;l.s=s}if(P.length>this.n)P.pop();let any=0;const A=this.a.array,B=this.b.array;for(let i=0;i<this.n;i++){const q=P[Math.min(i,P.length-1)],r=P[Math.min(i+1,P.length-1)],o=i*6;let dx=q.x-r.x,dy=q.y-r.y,dz=q.z-r.z;if(i>=P.length-1&&i){const pp=P[Math.max(0,P.length-2)],pq=P[P.length-1];dx=pp.x-pq.x;dy=pp.y-pq.y;dz=pp.z-pq.z}const vx=cam.x-q.x,vy=cam.y-q.y,vz=cam.z-q.z;let cx=dy*vz-dz*vy,cy=dz*vx-dx*vz,cz=dx*vy-dy*vx;const L=Math.hypot(cx,cy,cz)||1,w=this.w*(1+q.t*.9)/L;const al=i>=P.length?0:q.s*Math.max(0,1-q.t/1.6)*(i===0?.3:1);if(al>.01)any=1;for(const e of[0,1]){const j=o+e*3,g=e?1:-1;A[j]=q.x+cx*w*g;A[j+1]=q.y+cy*w*g;A[j+2]=q.z+cz*w*g;B[j]=g;B[j+1]=al;B[j+2]=0}}this.m.visible=!!any;if(any){this.a.needsUpdate=this.b.needsUpdate=true}}
  reset(){this.p=[]}}
let fm;export function flame(r=.42,L=5.5){fm??=new T.CylinderGeometry(1,.25,1,20,10,true).translate(0,-.5,0).rotateX(-Math.PI/2).scale(1,1,-1);
  const m=new T.ShaderMaterial({uniforms:{...U,k:{value:0},s:{value:Math.random()*9}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,vertexShader:`varying float l;varying float e;uniform float k,uTime,s;void main(){l=1.-uv.y;vec3 p=position;p.xy*=mix(1.,.80+.2*sin(l*24.-uTime*6.),l*.5);p.z*=k*(1.+.05*sin(uTime*71.+s));vec4 v=modelViewMatrix*vec4(p,1.);vec3 n=normalize(normalMatrix*vec3(position.xy,0.));e=abs(dot(n,normalize(-v.xyz)));gl_Position=projectionMatrix*v;}`,
   fragmentShader:`varying float l,e;uniform float k,uTime;void main(){float d=pow(clamp(.5+.5*cos(l*31.),0.,1.),6.)*exp(-l*2.6);float a=pow(clamp(e,0.,1.),1.4)*pow(clamp(1.-l,0.,1.),1.6);vec3 c=mix(vec3(.45,.52,1.),vec3(1.,.42,.12),smoothstep(.0,.55,l))*a*.75+vec3(1.,.80,.55)*d*e*1.1;c+=vec3(1.,.45,.16)*exp(-l*9.)*e*.5;gl_FragColor=vec4(c*smoothstep(.45,.95,k),1.);}`});const x=new T.Mesh(fm,m);x.scale.set(r,r,L);x.renderOrder=28;return x}
