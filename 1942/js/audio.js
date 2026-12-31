// 모든 효과음은 실시간 합성, 음악은 자체 제작 mp3 3곡
let C,M,SF,MU,eng={},buf={},cur=null,rad=-1,vol={s:.8,m:.55};const R=Math.random;
const mk=(d,f)=>{const n=C.sampleRate*d|0,b=C.createBuffer(1,n,C.sampleRate),a=b.getChannelData(0);let s={};for(let i=0;i<n;i++)a[i]=f(i/C.sampleRate,i,s);let m=0;for(const v of a)m=Math.max(m,Math.abs(v));if(m>0)for(let i=0;i<n;i++)a[i]*=.9/m;return b};
const lp=(s,k,x,c)=>s[k]=(s[k]||0)+(x-(s[k]||0))*c;
export function init(){if(C){C.resume();return}const X=window.AudioContext||window.webkitAudioContext;if(!X)return;C=new X();M=C.createDynamicsCompressor();M.threshold.value=-14;M.ratio.value=5;M.connect(C.destination);SF=C.createGain();SF.gain.value=vol.s;SF.connect(M);MU=C.createGain();MU.gain.value=vol.m;MU.connect(M);
  buf.n=mk(3,()=>R()*2-1);buf.br=mk(4,(t,i,s)=>{s.v=((s.v||0)+(R()*2-1)*.03)/1.006;return s.v*Math.min(1,t*20,(4-t)*20)});
  buf.gun=mk(.5,(t,i,s)=>{const p=(t*20)%1,e=Math.exp(-p*7);return lp(s,'a',(R()*2-1),.5)*e*.9+Math.sin(p*6.28*3.2*(1-p*.4))*Math.exp(-p*5)*.8});
  for(let k=0;k<3;k++)buf['ex'+k]=mk(2.6,(t,i,s)=>{const c=.28*Math.exp(-t*3.2)+.018;const w=lp(s,'a',R()*2-1,c);const v=lp(s,'b',w,Math.min(1,c*3));return v*Math.exp(-t*(1.5+k*.3))*(1+.5*Math.sin(t*(31+k*7)))*4+Math.sin(6.28*(46-k*6)*t*(1-.15*t))*Math.exp(-t*4.5)*.55+(t<.02?(R()*2-1)*.4:0)});
  buf.msl=mk(1.7,(t,i,s)=>lp(s,'a',R()*2-1,.10+.35*Math.exp(-t*3))*Math.min(1,t*30)*Math.exp(-t*1.7));
  buf.hit=mk(.16,(t,i,s)=>(Math.sin(6.28*1450*t)+Math.sin(6.28*2210*t)*.6+(R()*2-1)*.5)*Math.exp(-t*34));
  buf.dmg=mk(.35,(t,i,s)=>(lp(s,'a',R()*2-1,.3)*1.6+Math.sin(6.28*190*t)*.6+Math.sin(6.28*433*t)*.3)*Math.exp(-t*13));
  buf.fl=mk(.7,(t,i,s)=>((R()*2-1)*.5+lp(s,'a',R()*2-1,.2))*Math.exp(-t*6)*Math.min(1,t*60));
  buf.spl=mk(1.6,(t,i,s)=>lp(s,'a',R()*2-1,.32*Math.exp(-t*1.4)+.03)*Math.min(1,t*14)*Math.exp(-t*2.3));
  buf.tire=mk(.5,(t,i,s)=>(Math.sin(6.28*(900-500*t)*t)*.4+lp(s,'a',R()*2-1,.5)*.5)*Math.exp(-t*7));
  buf.cl=mk(.9,(t,i,s)=>(Math.sin(6.28*620*t)+Math.sin(6.28*937*t)*.6+(R()*2-1)*.2)*Math.exp(-t*8));
  buf.fk=mk(.5,(t,i,s)=>(lp(s,'a',R()*2-1,.22)*2+Math.sin(6.28*95*t)*.7)*Math.exp(-t*11));
  buf.th=mk(4,(t,i,s)=>lp(s,'a',R()*2-1,.05*Math.exp(-t*.7)+.012)*Math.exp(-t*.9)*(1+.7*Math.sin(t*9)*Math.sin(t*23))*Math.min(1,t*9));
  const E=C.createGain();E.gain.value=0;const f=C.createBiquadFilter();f.type='lowpass';f.frequency.value=420;f.connect(E).connect(SF);eng.o=[];for(const[h,g]of[[58,.5],[59.3,.5],[117,.22]]){const o=C.createOscillator(),q=C.createGain();o.type='sawtooth';o.frequency.value=h;q.gain.value=g;o.connect(q).connect(f);o.start();eng.o.push([o,h])}
  {const s=C.createBufferSource();s.buffer=buf.br;s.loop=true;const q=C.createGain();q.gain.value=.5;s.connect(q).connect(f);s.start()}eng.g=E;eng.f=f;
  const gs=C.createBufferSource();gs.buffer=buf.gun;gs.loop=true;gs.playbackRate.value=.72;const gg=C.createGain();gg.gain.value=0;const gf=C.createBiquadFilter();gf.type='lowpass';gf.frequency.value=1900;gs.connect(gf).connect(gg).connect(SF);gs.start();eng.gun=gg;
  if(rad>0)radio(rad)}
export const on=()=>!!C;
export function setVol(k,v){vol[k]=v;if(C)(k==='s'?SF:MU).gain.setTargetAtTime(v,C.currentTime,.05)}
export function engine(p,v=1){if(!C||!eng.g)return;const t=C.currentTime;eng.g.gain.setTargetAtTime(v*.13,t,.2);eng.f.frequency.setTargetAtTime(300+p*260,t,.15);for(const[o,h]of eng.o)o.frequency.setTargetAtTime(h*(.8+p*.35),t,.15)}
export function gun(on){if(C)eng.gun.gain.setTargetAtTime(on?.15:0,C.currentTime,on?.004:.02)}
export function play(n,v=1,rate=1,pan=0,delay=0){if(!C||!buf[n])return;const s=C.createBufferSource();s.buffer=buf[n];s.playbackRate.value=rate;const g=C.createGain();g.gain.value=v;let e=g;if(C.createStereoPanner){const p=C.createStereoPanner();p.pan.value=Math.max(-1,Math.min(1,pan));g.connect(p);e=p}s.connect(g);e.connect(SF);s.start(C.currentTime+delay)}
export function chime(a,d=.09,v=.10,type='triangle'){if(!C)return;a.forEach((f,i)=>{const o=C.createOscillator(),g=C.createGain(),t=C.currentTime+i*d;o.type=type;o.frequency.value=f;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.01);g.gain.exponentialRampToValueAtTime(.0008,t+.34);o.connect(g).connect(SF);o.start(t);o.stop(t+.4)})}
const cache={};export async function radio(i){if(rad===i&&cur)return;rad=i;if(!C)return;if(cur){const c=cur;cur=null;c.g.gain.setTargetAtTime(0,C.currentTime,.12);setTimeout(()=>{try{c.s.stop()}catch{}},600)}if(i<=0)return;try{cache[i]??=await C.decodeAudioData(await(await fetch(`assets/m${i}.mp3`)).arrayBuffer());if(rad!==i)return;const b=cache[i],s=C.createBufferSource(),g=C.createGain();s.buffer=b;s.loop=true;const L=[0,87.2727,66.6667,49.2308,45.7143][i];s.loopStart=.05;s.loopEnd=Math.min(b.duration,.05+L);g.gain.value=0;g.gain.setTargetAtTime(1,C.currentTime,.2);s.connect(g).connect(MU);s.start(0,.05);cur={s,g}}catch(e){console.warn('radio',e)}}
export const suspend=v=>{if(C)v?C.suspend():C.resume()};
