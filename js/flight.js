// Flight model: point-mass forces with fly-by-wire body rates, wheels, brakes, ski-jump and arrestor wires.
import * as T from './three.module.js';
import {clamp,lerp,terrain,runways} from './world.js';
import {SHIP,deckEdge,deckH,ANG,ANG0} from './models.js';
export const SPEC={
  sukhoi:{name:'Su-30MKI',m:25500,S:62,ab:245e3,mil:152e3,clmax:1.62,amax:.49,roll:4,pitch:.62,gmax:9,cd0:.0215,gh:2.95,app:73,cam:[0,5.6,27],eye:[0,1.35,-6.6],len:22},
  tejas:{name:'Tejas',m:9800,S:38.4,ab:84e3,mil:53e3,clmax:1.55,amax:.44,roll:4.7,pitch:.6,gmax:8.5,cd0:.0205,gh:1.98,app:64,cam:[0,3.7,17.5],eye:[0,1.05,-3.7],len:13.2}};
export const ship={x:0,z:0,h:0,fwd:[0,-1],rt:[1,0],set(x,z,h){this.x=x;this.z=z;this.h=h;this.fwd=[Math.sin(h),-Math.cos(h)];this.rt=[Math.cos(h),Math.sin(h)]},local(x,z){const a=x-this.x,b=z-this.z;return{s:a*this.fwd[0]+b*this.fwd[1],t:a*this.rt[0]+b*this.rt[1]}},at(s,t){return[this.x+this.fwd[0]*s+this.rt[0]*t,this.z+this.fwd[1]*s+this.rt[1]*t]}};
export function onDeck(x,z){if(Math.abs(x-ship.x)>160||Math.abs(z-ship.z)>160)return null;const l=ship.local(x,z);if(Math.abs(l.s)>SHIP.L)return null;const[p,q]=deckEdge(l.s);return l.t>p&&l.t<q?l:null}
export function surface(x,z,y){
  const d=onDeck(x,z);if(d&&y>deckH(d.s)-5){const a=d.s-ANG0[0],b=d.t-ANG0[1],s=a*Math.cos(ANG)-b*Math.sin(ANG),t=a*Math.sin(ANG)+b*Math.cos(ANG);return{h:deckH(d.s),kind:'deck',slope:d.s>SHIP.ramp?2*SHIP.k*(d.s-SHIP.ramp):0,wire:s>18&&s<92&&Math.abs(t)<15,s,t,d}}
  for(const r of runways){const l=r.local(x,z);if(Math.abs(l.s)<r.L/2+55&&Math.abs(l.t)<r.w/2+7)return{h:r.y+.16,kind:'runway',slope:0,r,l};if(r.ap!='VOCC'&&Math.abs(l.s)<r.L/2&&Math.abs(l.t)<345)return{h:r.y+.14,kind:'apron',slope:0,r,l}}
  const t=terrain(x,z);return{h:t.h,kind:t.water?'water':'ground',slope:0}}
const v1=new T.Vector3,q1=new T.Quaternion;
export class Plane{
  constructor(k){this.k=k;this.spec=SPEC[k];this.pos=new T.Vector3;this.vel=new T.Vector3;this.q=new T.Quaternion;this.f=new T.Vector3;this.u=new T.Vector3;this.r=new T.Vector3;this.rate=[0,0,0];this.thr=0;this.eng=0;this.gear=1;this.gearT=1;this.flaps=0;this.brake=0;this.ground=false;this.hp=100;this.g=1;this.alpha=0;this.ev=[];this.arr=false;this.hooked=true;this.assist=true}
  place(x,y,z,h,v,air){this.pos.set(x,y,z);this.q.setFromAxisAngle(v1.set(0,1,0),-h);this.axes();this.vel.copy(this.f).multiplyScalar(v);this.ground=!air;this.gear=this.gearT=air?0:1;this.thr=air?.72:0;this.eng=this.thr;this.flaps=air?0:1;this.brake=air?0:1;this.rate=[0,0,0];this.arr=false;this.parked=!air;this.maxV=0}
  axes(){this.f.set(0,0,-1).applyQuaternion(this.q);this.u.set(0,1,0).applyQuaternion(this.q);this.r.set(1,0,0).applyQuaternion(this.q)}
  get V(){return this.vel.length()}get hdg(){return(Math.atan2(this.f.x,-this.f.z)+Math.PI*2)%(Math.PI*2)}get pitch(){return Math.asin(clamp(this.f.y,-1,1))}get bank(){return Math.atan2(-this.r.y,this.u.y)}get mach(){return this.V/(340-Math.min(this.pos.y,11000)*.0041)}
  step(dt,i){const s=this.spec;this.axes();const V=Math.max(this.V,.01),rho=1.225*Math.exp(-Math.max(0,this.pos.y)/9300),q=.5*rho*V*V;
    this.gear+=clamp(this.gearT-this.gear,-dt/2.2,dt/2.2);this.eng+=clamp(this.thr-this.eng,-dt*.7,dt*.55);
    const vf=this.vel.dot(this.f),vu=this.vel.dot(this.u),vr=this.vel.dot(this.r),al=V>4?Math.atan2(-vu,vf):0,be=V>4?Math.atan2(vr,Math.abs(vf)):0;this.alpha=al;
    let CL=4.2*al+this.flaps*.32,cm=s.clmax+this.flaps*.25;if(al>s.amax)CL=Math.max(.5,cm-(al-s.amax)*2.4);CL=clamp(CL,-1,cm);if(vf<0)CL=0;if(this.ground&&(this.thr<.6||this.arr))CL*=.2;
    const M=this.mach,wave=.028*clamp((M-.93)/.14,0,1)-.008*clamp((M-1.15)/.6,0,1),CD=s.cd0+.125*CL*CL+wave+.028*this.gear+.03*this.flaps+(this.ground?0:.07*this.brake)+(this.load||0);
    const e=this.eng,th=(e<=.85?e/.85*s.mil:lerp(s.mil,s.ab,(e-.85)/.15))*Math.pow(rho/1.225,.68)*(1+.12*Math.min(M,1.6));this.ab=clamp((e-.85)/.15,0,1);
    const dir=v1.copy(this.vel).divideScalar(V),lx=this.r.y*dir.z-this.r.z*dir.y,ly=this.r.z*dir.x-this.r.x*dir.z,lz=this.r.x*dir.y-this.r.y*dir.x,L=q*s.S*CL/s.m,Dd=q*s.S*CD/s.m,Y=-q*s.S*.9*be/s.m;
    this.g=lerp(this.g,L/9.81*(vf>0?1:-1)*(this.ground?0:1)+(this.ground?1:0),Math.min(1,dt*8));
    let ax=lx*L-dir.x*Dd+this.r.x*Y+this.f.x*th/s.m,ay=ly*L-dir.y*Dd+this.r.y*Y+this.f.y*th/s.m-9.81,az=lz*L-dir.z*Dd+this.r.z*Y+this.f.z*th/s.m;
    if(this.assist&&!this.ground&&this.gear>.9&&this.agl<11&&this.vel.y<-1.8&&this.surf?.kind=='runway')ay+=(-this.vel.y-1.8)*1.6;
    // fly-by-wire
    const au=clamp(q/3200,0,1),bk=this.bank;let tp=i.pitch*Math.min(s.pitch,s.gmax*9.81/Math.max(V,45))*au,tr=i.roll*s.roll*clamp(q/7000,.12,1),ty=i.yaw*.22*au+be*1.4*au;
    if(i.pitch>0)tp*=clamp((s.amax-.03-al)/.13,0,1);if(al>s.amax-.02)tp-=(al-s.amax+.02)*3.2;
    if(!this.ground&&this.assist){const b=clamp(bk,-1.25,1.25);if(Math.abs(bk)<1.4&&V>50){const w=9.81/V*Math.tan(b)*Math.max(.2,Math.cos(this.pitch));tp+=w*Math.sin(b)*.97*au;ty+=w*Math.cos(b)*.9*au}
      if(Math.abs(i.roll)<.04&&Math.abs(i.pitch)<.5&&Math.abs(bk)<1.7&&!i.ap)tr+=clamp(-bk*1.5,-1.1,1.1)*au}
    const k=Math.min(1,dt*9);this.rate[0]+=(tp-this.rate[0])*k;this.rate[1]+=(ty-this.rate[1])*k;this.rate[2]+=(tr-this.rate[2])*Math.min(1,dt*7);
    const S=surface(this.pos.x,this.pos.z,this.pos.y);this.surf=S;this.agl=this.pos.y-S.h-s.gh;
    if(this.ground){
      if(S.kind=='water'||S.h<this.pos.y-s.gh-.7){this.ground=false;this.ev.push(['airborne',V])}
      else{const sp=vf,gp=Math.atan(S.slope||0);this.rate[2]=0;const steer=(i.yaw||i.roll)*.55*clamp(Math.abs(sp)/7,0,1)*clamp(1.25-Math.abs(sp)/75,.12,1);
        const h=this.hdg+steer*dt;let p=this.pitch;const lim=.2;p+=(i.pitch>0&&sp>42?i.pitch*.24*au:(gp-p)*3.2)*dt;p=clamp(p,gp-.02,gp+lim);if(S.slope)p=Math.max(p,gp);
        this.q.setFromEuler(new T.Euler(p,-h,0,'YXZ'));this.axes();
        let a=this.f.x*ax+this.f.z*az;let ns=Math.hypot(this.vel.x,this.vel.z)*(sp<0?-1:1);
        let br=.18+(this.brake?(S.kind=='deck'?9:6.4)*clamp(ns/6,0,1):0)+(S.kind=='ground'?2.6:0);if(this.arr)br=ns>3?27:12;if(this.brake&&this.thr<.35&&ns<1.2){ns=0;a=0;br=0}else if(this.brake&&ns<1.5&&this.hold){ns=0;a=0;br=0}
        ns+=(a-(S.slope||0)*4)*dt;ns=ns>0?Math.max(0,ns-br*dt):0;if(this.arr&&ns<.4){this.arr=false;this.brake=1;this.ev.push(['trapped'])}
        this.vel.x=Math.sin(h)*ns;this.vel.z=-Math.cos(h)*ns;const slopeV=(S.slope||0)*ns;
        if(ns<.5&&!this.stopped){this.stopped=true;this.ev.push(['stopped',S])}else if(ns>5)this.stopped=false;
        if(ay>.05&&!S.slope){this.vel.y+=ay*dt;this.pos.y+=this.vel.y*dt;if(this.pos.y-s.gh>S.h+.25){this.ground=false;this.ev.push(['airborne',V])}}else{this.vel.y=slopeV;this.pos.y=S.h+s.gh}
        this.pos.x+=this.vel.x*dt;this.pos.z+=this.vel.z*dt;if(S.kind=='deck'){const n=surface(this.pos.x,this.pos.z,this.pos.y);if(n.kind=='deck')this.pos.y=Math.max(this.pos.y,n.h+s.gh)}
        if(S.kind=='ground'&&ns>75)this.ev.push(['crash','Left the runway at high speed']);return}}
    this.vel.x+=ax*dt;this.vel.y+=ay*dt;this.vel.z+=az*dt;this.pos.addScaledVector(this.vel,dt);
    const[a,b,c]=this.rate,w=Math.hypot(a,b,c);if(w>1e-6){q1.setFromAxisAngle(v1.set(a/w,-b/w,-c/w),w*dt);this.q.multiply(q1).normalize()}
    if(this.agl<0){const vs=-this.vel.y,deck=S.kind=='deck';if(this.pos.y<S.h-2&&deck)return this.ev.push(['crash','Hit the round-down of the carrier']);
      if(S.kind=='water')return this.ev.push(['crash','Went into the sea']);if(this.gear<.9)return this.ev.push(['crash','Touched down with the gear up']);if(Math.abs(this.bank)>.3)return this.ev.push(['crash','A wing touched the ground']);if(vs>(deck?8.2:6.2))return this.ev.push(['crash','Hit too hard: '+Math.round(vs*197)+' ft/min']);if(S.kind=='ground'&&V>40)return this.ev.push(['crash','Came down off the runway']);
      this.pos.y=S.h+s.gh;this.vel.y=0;this.ground=true;this.stopped=false;this.ev.push(['touchdown',{vs,V,S,bank:this.bank}]);if(deck&&S.wire&&this.hooked){this.arr=true}}
    if(this.assist&&this.agl<.5)this.stopped=false}
}
