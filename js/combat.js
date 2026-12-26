// Weapons, enemies, particles. The raiders are fictional and belong to no country.
import * as T from './three.module.js';
import {scene,clamp,lerp,groundH,U,GL_FOG} from './world.js';
import {boat,bandit,platform,missileModel} from './models.js';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),R=Math.random,t1=V(),t2=V(),t3=V(),Z=V(0,0,-1);
// ---- particles
const N=4200;export class Fx{constructor(){this.p=[];for(let i=0;i<N;i++)this.p.push({l:0});this.i=0;this.a=new Float32Array(N*3);this.b=new Float32Array(N*4);this.s=new Float32Array(N*2);
  const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');for(let i=0;i<14;i++){const a=R()*6.3,r=R()*24,g=x.createRadialGradient(64+Math.cos(a)*r,64+Math.sin(a)*r,0,64+Math.cos(a)*r,64+Math.sin(a)*r,38);g.addColorStop(0,'rgba(255,255,255,.28)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,128,128)}
  const g=new T.BufferGeometry;g.setAttribute('position',new T.BufferAttribute(this.a,3));g.setAttribute('col',new T.BufferAttribute(this.b,4));g.setAttribute('sz',new T.BufferAttribute(this.s,2));
  this.m=new T.Points(g,new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,uniforms:{map:{value:new T.CanvasTexture(c)},H:{value:800}},vertexShader:`#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 col;attribute vec2 sz;uniform float H;varying vec4 c;varying float ad;void main(){c=col;ad=sz.y;vec4 mv=vec4(mat3(viewMatrix)*position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=min(sz.x*H*projectionMatrix[1][1]*.5/max(.1,-mv.z),600.);if(col.a<=0.)gl_Position=vec4(2,2,2,1);
#include <logdepthbuf_vertex>
}`,fragmentShader:`#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D map;varying vec4 c;varying float ad;void main(){
#include <logdepthbuf_fragment>
float a=texture2D(map,gl_PointCoord).a*c.a;gl_FragColor=vec4(c.rgb*a,a*(1.-ad));}`}));this.m.frustumCulled=false;this.m.renderOrder=50;scene.add(this.m)}
  add(p,v,s0,s1,life,col,a,ad=0,drag=0,gr=0){const q=this.p[this.i=(this.i+1)%N];q.x=p.x;q.y=p.y;q.z=p.z;q.vx=v.x;q.vy=v.y;q.vz=v.z;q.s0=s0;q.s1=s1;q.l=q.L=life;q.c=col;q.a=a;q.ad=ad;q.dr=drag;q.g=gr}
  update(dt,cam){const{a,b,s}=this;for(let i=0;i<N;i++){const q=this.p[i];if(q.l<=0){b[i*4+3]=0;continue}q.l-=dt;const k=1-q.l/q.L,d=Math.exp(-q.dr*dt);q.vx*=d;q.vy=q.vy*d-q.g*dt;q.vz*=d;q.x+=q.vx*dt;q.y+=q.vy*dt;q.z+=q.vz*dt;a[i*3]=q.x-cam.x;a[i*3+1]=q.y-cam.y;a[i*3+2]=q.z-cam.z;b[i*4]=q.c[0];b[i*4+1]=q.c[1];b[i*4+2]=q.c[2];b[i*4+3]=q.a*Math.max(0,1-k)*Math.min(1,k*12+.3);s[i*2]=lerp(q.s0,q.s1,Math.sqrt(k));s[i*2+1]=q.ad}
    for(const k of['position','col','sz'])this.m.geometry.attributes[k].needsUpdate=true}
  clear(){for(const q of this.p)q.l=0}
  boom(p,s=1,water=false){const o=V();for(let i=0;i<26;i++){o.set(R()-.5,R()-.2,R()-.5).multiplyScalar(50*s*R());this.add(p,o,6*s,22*s,.5+R()*.7,[1,.55+R()*.3,.2],.9,1,2)}for(let i=0;i<30;i++){o.set(R()-.5,R()*.9,R()-.5).multiplyScalar(26*s);const g=.1+R()*.12;this.add(p,o,8*s,38*s,3+R()*4,[g,g,g*1.05],.75,0,1.1,-1.5)}for(let i=0;i<22;i++){o.set(R()-.5,R(),R()-.5).multiplyScalar(130*s);this.add(p,o,1.4*s,.4,1+R()*1.4,[1,.7,.3],1,1,.4,20)}if(water)this.splash(p,s*1.2)}
  splash(p,s=1){const o=V();for(let i=0;i<24;i++){o.set((R()-.5)*14,12+R()*26,(R()-.5)*14).multiplyScalar(Math.sqrt(s));this.add(p,o,3*s,14*s,1.6+R(),[.9,.95,.96],.6,0,.5,14)}}}
const O=V();
const LOOK=(m,d)=>m.quaternion.setFromUnitVectors(Z,t3.copy(d).normalize());
function steer(d,to,max){const a=d.angleTo(to);if(a<1e-4)return;const k=Math.min(1,max/a);d.lerp(to,k<1?Math.sin(k*a)/(Math.sin(k*a)+Math.sin((1-k)*a)):1).normalize()}

export class Combat{
  constructor(fx,g){this.fx=fx;this.g=g;this.en=[];this.ms=[];this.bul=[];this.flares=[];this.ag=[];this.sel=null;
    const G=new T.BufferGeometry;this.bp=new Float32Array(400*6);G.setAttribute('position',new T.BufferAttribute(this.bp,3));this.bl=new T.LineSegments(G,new T.LineBasicMaterial({color:'#ffd58a',transparent:true,opacity:.95,fog:false}));this.bl.frustumCulled=false;scene.add(this.bl)}
  clear(){for(const e of[...this.en,...this.ms,...this.ag])if(e.m)scene.remove(e.m);this.en=[];this.ms=[];this.bul=[];this.flares=[];this.ag=[];this.sel=null}
  get agni(){return this.ag[0]||null}
  spawn(kind,x,y,z,o={}){const air=kind=='bandit',M=air?bandit():{G:kind=='platform'?platform():boat(kind)};const e={kind,air,m:M.G,parts:M.parts,p:V(x,y,z),d:V(o.dx??1,0,o.dz??0).normalize(),v:air?230:kind=='corvette'?13:kind=='platform'?0:24+R()*5,hp:{bandit:60,boat:70,corvette:220,platform:500}[kind],cd:6+R()*8,gun:R()*2,tgt:o.tgt,name:{bandit:'Raider jet',boat:'Attack boat',corvette:'Missile corvette',platform:'Raider sea base'}[kind],ph:R()*9,roll:0,st:0};
    if(air)for(const[f]of M.parts.flames)f.uniforms.k.value=.7;scene.add(e.m);this.en.push(e);if(!this.sel)this.sel=e;return e}
  cycle(pl){const c=this.en.filter(e=>!e.dead).map(e=>[e,pl.f.angleTo(t1.copy(e.p).sub(pl.pos))+e.p.distanceTo(pl.pos)/60000]).sort((a,b)=>a[1]-b[1]);if(!c.length)return this.sel=null;const i=c.findIndex(q=>q[0]==this.sel);this.sel=c[(i+1)%c.length][0]}
  lead(pl,e){const D=t1.copy(e.p).sub(pl.pos),d=D.length();D.divideScalar(d);const t=d/(1050+pl.vel.dot(D)-(e.vel?e.vel.dot(D):0));return t1.copy(e.p).addScaledVector(e.vel||O,t).addScaledVector(pl.vel,-t).add(t2.set(0,4.9*t*t,0)).clone()}
  gunFire(pl,dt){this.gt=(this.gt||0)-dt;while(this.gt<=0){this.gt+=.045;const d=pl.f.clone().add(t1.set(R()-.5,R()-.5,R()-.5).multiplyScalar(.006));const p=pl.pos.clone().addScaledVector(pl.f,8).addScaledVector(pl.r,.9);this.bul.push({p,v:d.multiplyScalar(1050).add(pl.vel),l:2.4,me:true});this.fx.add(p,pl.vel,1.6,.5,.06,[1,.8,.4],1,1);this.g.sound('gun')}}
  fire(w,pl,from){const e=this.sel;const m=missileModel(w);const s={astra:[1100,42,20,11,100],brahmos:[960,20,140,26,340]}[w];const o={w,m,p:from.clone(),d:pl.f.clone(),v:pl.V,vmax:s[0],turn:s[1],l:s[2],prox:s[3],dmg:s[4],e,me:true,t:0};LOOK(m,o.d);scene.add(m);this.ms.push(o);this.g.sound('launch');return o}
  enemyFire(e,pl){const m=missileModel('sam');const d=t1.copy(pl.pos).sub(e.p).normalize().clone();if(!e.air)d.y+=.35;const o={w:'sam',m,p:e.p.clone().add(V(0,e.air?-2:8,0)),d:d.normalize(),v:e.air?300:120,vmax:680,turn:19,l:13,prox:12,dmg:38,e:null,me:false,t:0};scene.add(m);this.ms.push(o);this.g.warn('Missile launch');return o}
  callAgni(){const e=this.sel;this.ag.push({at:e.p.clone(),t:15,e})}
  hit(e,dmg,by){if(!e||e.dead)return;e.hp-=dmg;if(e.hp<=0){e.dead=true;this.fx.boom(e.p,e.kind=='platform'?7:e.kind=='corvette'?3.4:e.air?1.3:1.8,!e.air);this.g.sound('boom',e.p);this.g.killed(e,by);if(e.air){e.fall=8}else e.sink=e.kind=='boat'?9:26;if(this.sel==e)this.sel=null}else if(dmg>10)this.fx.boom(e.p,.6)}
  blast(p,r,d,by){for(const e of this.en){const q=e.p.distanceTo(p);if(q<r)this.hit(e,d*(1-q/r*.6),by)}}
  update(dt,pl,alive){
    const fx=this.fx;
    for(const e of this.en){
      if(e.dead){if(e.fall!=null){e.fall-=dt;e.vy=(e.vy||0)-7*dt;e.p.addScaledVector(e.d,e.v*dt*.8);e.p.y+=e.vy*dt;e.roll+=5*dt;if(R()<.8)fx.add(e.p,O,5,24,3.5,[.12,.11,.11],.7,0);if(R()<.6)fx.add(e.p,O,5,9,.4,[1,.5,.15],.9,1);if(e.p.y<groundH(e.p.x,e.p.z)+3||e.fall<0){fx.boom(e.p,1.4,true);e.gone=true}}
        else{e.sink-=dt;e.p.y-=dt*(e.kind=='platform'?1.5:.6);e.roll+=dt*.03;if(R()<.35)fx.add(e.p,t1.set(2,9,1),9,44,6,[.09,.09,.1],.6,0,.2);if(e.sink<0)e.gone=true}
        e.m.position.copy(e.p);if(e.fall!=null)LOOK(e.m,e.d);e.m.rotateZ(e.fall!=null?0:0);e.m.rotation.z=e.roll;if(e.gone)scene.remove(e.m);continue}
      e.cd-=dt;e.gun-=dt;e.ph+=dt;const to=t1.copy(pl.pos).sub(e.p),dist=to.length();
      if(e.air){const want=t2.copy(to).normalize(),front=e.d.dot(want);e.st-=dt;
        if(e.st<=0){e.mode=dist<900||(pl.f.dot(want)<-.93&&dist<3500&&R()<.6)?'break':'hunt';e.st=e.mode=='break'?3+R()*2.5:2.5;e.br=V(R()-.5,R()*.5-.12,R()-.5).normalize()}
        if(e.mode=='break')want.copy(e.br).addScaledVector(e.d,.2).normalize();else if(alive)want.copy(to).addScaledVector(pl.vel,Math.min(dist/700,3)).normalize();
        for(const m of this.ms)if(m.me&&m.e==e&&m.p.distanceTo(e.p)<3200){want.crossVectors(m.d,V(0,1,0)).addScaledVector(e.d,.3).normalize();if(!m.tried&&m.p.distanceTo(e.p)<2400){m.tried=1;m.fool=R()<.22;for(let i=0;i<4;i++)fx.add(e.p,t2.set(R()*30-15,-10,R()*30-15),3,1,2,[1,.9,.6],1,1,.6,9)}}
        const gr=Math.max(0,groundH(e.p.x,e.p.z));if(e.p.y-gr<450)want.y=Math.max(want.y,.35);if(e.p.y>7000)want.y=Math.min(want.y,-.2);const ox=e.d.x,oz=e.d.z;steer(e.d,want.normalize(),.3*dt);const tr=(ox*e.d.z-oz*e.d.x)/dt;e.roll=lerp(e.roll,clamp(-tr*5,-1.35,1.35),dt*2.5);
        e.v=lerp(e.v,clamp(dist/12,210,330),dt*.3);e.vel=e.d.clone().multiplyScalar(e.v);e.p.addScaledVector(e.vel,dt);LOOK(e.m,e.d);e.m.up.set(0,1,0);e.m.lookAt(t2.copy(e.p).sub(e.d));e.m.rotateZ(e.roll);
        if(alive&&front>.86&&dist<6500&&dist>900&&e.cd<0&&!this.ms.some(m=>!m.me)){e.cd=17+R()*12;this.enemyFire(e,pl)}
        if(alive&&front>.985&&dist<1100&&e.gun<0){e.gun=.12;this.bul.push({p:e.p.clone().addScaledVector(e.d,8),v:e.d.clone().add(t2.set(R()-.5,R()-.5,R()-.5).multiplyScalar(.03)).multiplyScalar(900),l:1.8})}
      }else{const g=e.tgt;if(g&&e.v){t2.set(g[0]-e.p.x,0,g[1]-e.p.z);if(t2.length()<500){this.g.leak(e);e.gone=true;scene.remove(e.m);continue}steer(e.d,t2.normalize(),.12*dt)}
        e.vel=e.d.clone().multiplyScalar(e.v);e.p.addScaledVector(e.vel,dt);e.p.y=e.v?Math.sin(e.ph*1.7)*.35:0;e.m.position.copy(e.p);e.m.rotation.set(Math.sin(e.ph*1.7)*.02,Math.atan2(-e.d.x,-e.d.z),Math.sin(e.ph)*.03);
        if(e.v&&dist<14000&&R()<dt*22)fx.add(t2.copy(e.p).addScaledVector(e.d,-(e.kind=='boat'?11:30)),t3.set((R()-.5)*4,1.5,(R()-.5)*4),3,e.kind=='boat'?13:22,3.2,[.88,.93,.94],.5,0,.4,.8);
        const rng=e.kind=='boat'?2300:3400;if(alive&&dist<rng&&e.gun<0&&pl.pos.y<2600){e.gun=e.burst>0?.09:1.8+R()*2;e.burst=e.burst>0?e.burst-1:9;const tt=dist/900;t2.copy(to).addScaledVector(pl.vel,tt);t2.y+=4.9*tt*tt;t2.normalize().add(t3.set(R()-.5,R()-.5,R()-.5).multiplyScalar(.045));this.bul.push({p:e.p.clone().add(V(0,5,0)),v:t2.clone().multiplyScalar(900),l:3.4})}
        if(alive&&e.kind!='boat'&&dist<11000&&dist>1800&&e.cd<0&&!this.ms.some(m=>!m.me)){e.cd=20+R()*10;this.enemyFire(e,pl)}}
      e.m.position.copy(e.p)}
    this.en=this.en.filter(e=>!e.gone);
    // missiles
    for(const m of this.ms){m.t+=dt;m.l-=dt;m.v=Math.min(m.vmax,m.v+(m.w=='brahmos'?260:420)*dt*(m.t>.35?1:0));let tgt=null,e2;
      if(m.me){if(m.e&&!m.e.dead&&!m.fool)tgt=t1.copy(m.e.p).addScaledVector(m.e.vel||O,m.e.p.distanceTo(m.p)/m.v),e2=m.e.air||(tgt.y=m.e.kind=='platform'?30:5)}else{if(m.fool==null)for(const f of this.flares)if(f.p.distanceTo(m.p)<2600&&!f.used?.has(m)){(f.used??=new Set).add(m);if(R()<.24)m.fool=f}tgt=m.fool?t1.copy(m.fool.p):t1.copy(pl.pos).addScaledVector(pl.vel,pl.pos.distanceTo(m.p)/m.v*.9)}
      if(m.t<.35){m.p.y-=6*dt;m.p.addScaledVector(m.d,m.v*dt)}else{if(tgt){t2.copy(tgt).sub(m.p);const D=t2.length();if(m.w=='brahmos'&&D>1500&&!(m.e&&m.e.air)){const h=Math.max(16,groundH(m.p.x+m.d.x*900,m.p.z+m.d.z*900)+40);t2.y=0;t2.normalize();t2.y=clamp((h-m.p.y)/2800,-.45,.4)}steer(m.d,t2.normalize(),(m.w=='brahmos'&&m.e?.air?42:m.turn)*9.81/m.v*dt*(m.w=='brahmos'?1.6:1))}m.p.addScaledVector(m.d,m.v*dt)}
      m.m.position.copy(m.p);LOOK(m.m,m.d);const big=m.w=='brahmos';if(m.t>.3){const n=Math.min(5,Math.ceil(m.v*dt/9));for(let i=0;i<n;i++)fx.add(t2.copy(m.p).addScaledVector(m.d,-m.v*dt*i/n-(big?4:2)),t3.set((R()-.5)*3,0,(R()-.5)*3),big?2.4:1.3,big?13:7,big?4.5:3,[.86,.86,.85],.42,0,.5);fx.add(t2.copy(m.p).addScaledVector(m.d,big?-5:-2.4),t3.copy(m.d).multiplyScalar(m.v),big?5:2.4,1,.05,[1,.75,.4],1,1)}
      let d2=1e9;if(m.me&&m.e&&!m.e.dead&&m.t>.4)d2=m.p.distanceTo(m.e.p);else if(!m.me&&!m.fool)d2=m.p.distanceTo(pl.pos);const step=m.v*dt;
      if(d2<m.prox+step*.6){m.dead=true;if(m.me){fx.boom(m.p,big?2.4:.9,big);this.g.sound('boom',m.p);this.hit(m.e,m.dmg,m.w);if(big)this.blast(m.p,90,120,m.w)}else{fx.boom(m.p,.9);this.g.sound('boom',m.p);if(alive)this.g.hurt(m.dmg,'Shot down by a missile')}}
      const gh=groundH(m.p.x,m.p.z);if(!m.dead&&(m.l<0||m.p.y<gh+1)){m.dead=true;if(m.p.y<gh+3){fx.boom(m.p,big?2:.8,gh<1);if(big)this.blast(m.p,110,200,m.w)}}if(m.dead)scene.remove(m.m)}
    this.ms=this.ms.filter(m=>!m.dead);
    // bullets
    let k=0;for(const b of this.bul){b.l-=dt;b.v.y-=9.81*dt;t1.copy(b.p);b.p.addScaledVector(b.v,dt);const seg=t2.copy(b.p).sub(t1),L=seg.length();seg.divideScalar(L||1);const chk=(p,r)=>{const s=clamp(t3.copy(p).sub(t1).dot(seg),0,L);return t3.copy(t1).addScaledVector(seg,s).distanceTo(p)<r};
      if(b.me){for(const e of this.en)if(!e.dead&&chk(e.p,e.air?10:e.kind=='boat'?11:28)){b.l=-1;fx.add(b.p,O,2,5,.25,[1,.7,.3],1,1);this.hit(e,e.kind=='boat'||e.air?7:3,'gun');break}}else if(alive&&chk(pl.pos,6)){b.l=-1;this.g.hurt(3,'Shot down by gunfire')}
      if(b.p.y<0){if(b.me&&R()<.5)fx.add(b.p,t3.set(0,9,0),1.5,4,.7,[.9,.95,.96],.6,0,.4,14);b.l=-1}
      if(b.l>0&&k<400){const a=this.bp;a[k*6]=b.p.x;a[k*6+1]=b.p.y;a[k*6+2]=b.p.z;const t=.016;a[k*6+3]=b.p.x-b.v.x*t;a[k*6+4]=b.p.y-b.v.y*t;a[k*6+5]=b.p.z-b.v.z*t;k++}}
    this.bul=this.bul.filter(b=>b.l>0);this.bl.geometry.setDrawRange(0,k*2);this.bl.geometry.attributes.position.needsUpdate=true;
    for(const f of this.flares){f.l-=dt;f.v.multiplyScalar(Math.exp(-dt*.9));f.v.y-=7*dt;f.p.addScaledVector(f.v,dt);fx.add(f.p,O,4,1,.12,[1,.92,.7],1,1);if(R()<.6)fx.add(f.p,O,1.4,6,2,[.9,.9,.88],.35,0)}this.flares=this.flares.filter(f=>f.l>0);
    // Agni: arrives from inland on a steep ballistic path
    // It keeps tracking its target, so moving ships and jets can be hit
    for(const A of this.ag){A.t-=dt;if(!A.e.dead&&!A.e.gone)A.at.copy(A.e.p);if(A.t<9){if(!A.m){A.m=missileModel('agni');scene.add(A.m);A.d=V(-.42,-.86,.2).normalize()}A.p=A.at.clone().addScaledVector(A.d,-Math.max(0,A.t)*3400);A.m.position.copy(A.p);LOOK(A.m,A.d);for(let i=0;i<6;i++)fx.add(t2.copy(A.p).addScaledVector(A.d,-3400*dt*i/6),O,14,60,3.2,[1,.72,.46],.55,.6);fx.add(A.p,O,90,50,.1,[1,.8,.5],1,1)}
      if(A.t<=0){A.done=true;scene.remove(A.m);const p=A.at.clone(),air=p.y>150;if(!air)p.y=5;fx.boom(p,9,!air);fx.boom(p.clone().add(V(20,30,10)),7);for(let i=0;i<70;i++){const a=i/70*6.283;fx.add(p,t2.set(Math.cos(a)*170,air?0:6,Math.sin(a)*170),30,90,5,[.92,.95,.95],.6,0,.7)}this.g.sound('bigboom',p);this.hit(A.e,1200,'agni');this.blast(p,480,1200,'agni');this.g.agniDone()}}
    this.ag=this.ag.filter(A=>!A.done);
  }
  flare(pl){for(let i=0;i<3;i++)this.flares.push({p:pl.pos.clone(),v:pl.vel.clone().multiplyScalar(.8).add(V((R()-.5)*60,-25,(R()-.5)*60)),l:3.2})}
}
