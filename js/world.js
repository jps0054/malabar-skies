// Terrain, sea, sky, runways, city and trees. Units are metres: x = east, y = up, z = south.
import * as T from './three.module.js';
export const LAT0=9.965,LON0=76.26,KX=111320*Math.cos(LAT0*Math.PI/180),KZ=110574;
export const ll=(la,lo)=>[(lo-LON0)*KX,-(la-LAT0)*KZ];
export const clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,k)=>a+(b-a)*k;
export const rnd=(s=>()=>{s=s*1664525+1013904223>>>0;return s/4294967296})(42);
const D='data/';let P={},core;export const runways=[];export const scene=new T.Scene();
export const U={cam:{value:new T.Vector3},time:{value:0},sunDir:{value:new T.Vector3(-.62,.55,-.42).normalize()},sunCol:{value:new T.Color},sky:{value:new T.Color},hor:{value:new T.Color},sea:{value:new T.Color},fogK:{value:1/42000},light:{value:new T.Color},night:{value:0}};

// ---- loading, with real byte progress
export async function load(progress){
  const files=['meta.json','runways.json','region_h.png','region_c.jpg','kochi_h.png','kochi_c.jpg','clt_h.png','clt_c.jpg','cnn_h.png','cnn_c.jpg','core_c.jpg','core_m.png','buildings.json','bridges.json'];
  let got=0;const total=16462423,out={};
  await Promise.all(files.map(async f=>{
    let r;try{r=await fetch(D+f);if(!r.ok)throw 0}catch(e){if(f.endsWith('json'))throw Error('could not load '+f);out[f]=await new Promise((y,n)=>{const i=new Image;i.onload=()=>y(i);i.onerror=()=>n(Error('could not load '+f));i.src=D+f});return}
    const rd=r.body.getReader(),ch=[];for(;;){const{done,value}=await rd.read();if(done)break;ch.push(value);got+=value.length;progress(Math.min(got/total,.97),got)}
    const b=new Blob(ch);out[f]=f.endsWith('json')?JSON.parse(await b.text()):b}));
  return out}
const bmp=b=>createImageBitmap(b,{colorSpaceConversion:'none',premultiplyAlpha:'none'});
async function colTex(b,keep){const t=new T.Texture(await bmp(b));t.flipY=false;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=8;if(!keep)t.onUpdate=()=>{t.onUpdate=null;t.image.close?.()};t.needsUpdate=true;return t}
async function heightPatch(b,m){
  const im=await bmp(b),c=document.createElement('canvas');c.width=im.width;c.height=im.height;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(im,0,0);
  const d=x.getImageData(0,0,c.width,c.height).data,n=c.width*c.height,h=new Float32Array(n),ty=new Uint8Array(n),half=new Uint16Array(n*2),H=T.DataUtils.toHalfFloat;
  for(let i=0;i<n;i++){h[i]=(d[i*4]*256+d[i*4+1])/m.q;ty[i]=d[i*4+2];half[i*2]=H(h[i]);half[i*2+1]=H(ty[i]/255)}
  const t=new T.DataTexture(half,c.width,c.height,T.RGFormat,T.HalfFloatType);t.minFilter=t.magFilter=T.LinearFilter;t.needsUpdate=true;
  return{...m,h,ty,W:c.width,H:c.height,tex:t}}
const samp=(p,a,x,z)=>{const u=clamp((x-p.x0)/(p.x1-p.x0)*p.W-.5,0,p.W-1.001),v=clamp((z+p.n1)/(p.n1-p.n0)*p.H-.5,0,p.H-1.001),i=u|0,j=v|0,f=u-i,g=v-j,k=j*p.W+i;
  return(a[k]*(1-f)+a[k+1]*f)*(1-g)+(a[k+p.W]*(1-f)+a[k+p.W+1]*f)*g};
const edge=(p,x,z)=>clamp(Math.min(x-p.x0,p.x1-x,z+p.n1,-p.n0-z)/900,0,1);
export function terrain(x,z){let h=samp(P.region,P.region.h,x,z),t=samp(P.region,P.region.ty,x,z);
  for(const k of['kochi','clt','cnn']){const p=P[k],w=edge(p,x,z);if(w>0){h=lerp(h,samp(p,p.h,x,z),w);t=lerp(t,samp(p,p.ty,x,z),w)}}return{h,water:t>200,t}}
export const groundH=(x,z)=>terrain(x,z).h;

const GL_H=`uniform sampler2D hR,hK,hC,hN;uniform vec4 bR,bK,bC,bN;
vec2 uvOf(vec2 p,vec4 b){return vec2((p.x-b.x)/(b.y-b.x),(p.y+b.w)/(b.w-b.z));}
float edgeW(vec2 p,vec4 b){return clamp(min(min(p.x-b.x,b.y-p.x),min(p.y+b.w,-b.z-p.y))/900.,0.,1.);}
vec2 land(vec2 p){vec2 r=textureLod(hR,uvOf(p,bR),0.).rg;float w=edgeW(p,bK);if(w>0.)r=mix(r,textureLod(hK,uvOf(p,bK),0.).rg,w);
w=edgeW(p,bC);if(w>0.)r=mix(r,textureLod(hC,uvOf(p,bC),0.).rg,w);w=edgeW(p,bN);if(w>0.)r=mix(r,textureLod(hN,uvOf(p,bN),0.).rg,w);return r;}`;
const GL_SKY=`uniform vec3 sunDir,sunCol,sky,hor;
vec3 skyCol(vec3 d){float y=max(d.y,0.);vec3 c=mix(hor,sky,pow(smoothstep(0.,.62,y),.55));float s=max(dot(d,sunDir),0.);
return c+sunCol*(pow(s,7.)*.16+pow(s,60.)*.22);}`;
export const GL_FOG=`uniform float fogK;vec3 fogged(vec3 c,vec3 rel){float d=length(rel);float f=1.-exp(-pow(d*fogK,1.25));vec3 v=rel/d;v.y=max(v.y,.0);return mix(c,skyCol(normalize(v+vec3(0,.015,0))),f);}`;
const GL_N=`float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}`;
let tU,levels=[];
const box=p=>new T.Vector4(p.x0,p.x1,p.n0,p.n1);

function buildTerrain(c){
  tU={hR:{value:P.region.tex},hK:{value:P.kochi.tex},hC:{value:P.clt.tex},hN:{value:P.cnn.tex},bR:{value:box(P.region)},bK:{value:box(P.kochi)},bC:{value:box(P.clt)},bN:{value:box(P.cnn)},
    cR:{value:c.region},cK:{value:c.kochi},cC:{value:c.clt},cN:{value:c.cnn},cO:{value:c.core},mO:{value:c.mask},bO:{value:box(core)},
    cam:U.cam,time:U.time,sunDir:U.sunDir,sunCol:U.sunCol,sky:U.sky,hor:U.hor,sea:U.sea,fogK:U.fogK,light:U.light};
  const N=48,mk=hole=>{const v=[],ix=[],id=(i,j)=>(j+N)*(2*N+1)+i+N;for(let j=-N;j<=N;j++)for(let i=-N;i<=N;i++)v.push(i,0,j);
    for(let j=-N;j<N;j++)for(let i=-N;i<N;i++){if(hole&&Math.max(Math.abs(i+.5),Math.abs(j+.5))<N/2-2)continue;const a=id(i,j),b=id(i+1,j),e=id(i,j+1),f=id(i+1,j+1);ix.push(a,e,b,b,e,f)}
    const g=new T.BufferGeometry;g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex(ix);return g};
  const g0=mk(0),g1=mk(1);
  for(let l=0;l<11;l++){
    const m=new T.ShaderMaterial({uniforms:{...tU,s:{value:14*2**l},ctr:{value:new T.Vector2},inner:{value:new T.Vector4(1,1,0,0)}},
    vertexShader:`#include <common>
#include <logdepthbuf_pars_vertex>
uniform float s;uniform vec2 ctr;uniform vec3 cam;varying vec3 rel;varying vec2 wp;varying float ty;${GL_H}
void main(){vec2 g=position.xz;float k=smoothstep(.72,.94,max(abs(g.x),abs(g.y))/${N}.);g-=mod(g,2.)*k;vec2 p=g*s+ctr;vec2 t=land(p);wp=p;ty=t.y;
rel=vec3(p.x-cam.x,t.x-cam.y,p.y-cam.z);gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*rel,1.);
#include <logdepthbuf_vertex>
}`,
    fragmentShader:`#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec4 inner;uniform vec3 cam,sea,light;uniform float time;uniform sampler2D cR,cK,cC,cN,cO,mO;uniform vec4 bO;varying vec3 rel;varying vec2 wp;varying float ty;
${GL_H}${GL_SKY}${GL_FOG}${GL_N}
void main(){
#include <logdepthbuf_fragment>
if(wp.x>inner.x&&wp.x<inner.z&&wp.y>inner.y&&wp.y<inner.w)discard;
float d=length(rel);vec3 c=texture2D(cR,uvOf(wp,bR)).rgb;
vec3 a=texture2D(cK,uvOf(wp,bK)).rgb;c=mix(c,a,edgeW(wp,bK));a=texture2D(cC,uvOf(wp,bC)).rgb;c=mix(c,a,edgeW(wp,bC));a=texture2D(cN,uvOf(wp,bN)).rgb;c=mix(c,a,edgeW(wp,bN));
float w=smoothstep(.64,.74,land(wp).y);
vec2 uo=uvOf(wp,bO);vec3 oc=texture2D(cO,uo).rgb;float om=texture2D(mO,uo).r;float eo=clamp(min(min(wp.x-bO.x,bO.y-wp.x),min(wp.y+bO.w,-bO.z-wp.y))/160.,0.,1.);c=mix(c,oc,eo);w=mix(w,smoothstep(.4,.6,om),eo);
float n=vn(wp*.09)*.5+vn(wp*.35)*.3+vn(wp*1.4)*.2;c*=mix(1.,.62+n*.78,exp(-d/2600.));c*=light;
if(w>.003){vec3 V=-rel/d;float f1=exp(-d/1500.),f2=exp(-d/9000.);vec2 q=wp*.045;
vec2 e=vec2(vn(q+time*.35)-vn(q.yx*1.3-time*.28+7.),vn(q*1.2-time*.31+31.)-vn(q.yx+time*.3+53.))*.16*f2;
q=wp*.31;e+=vec2(vn(q+time*.9)-.5,vn(q.yx*1.1-time*.8+9.)-.5)*.2*f1;
vec3 Nn=normalize(vec3(e.x,1.,e.y));float fr=.03+.97*pow(1.-max(dot(Nn,V),0.),5.);fr=mix(fr,min(fr,.62),1.);
vec3 R=reflect(-V,Nn);R.y=abs(R.y);vec3 sh=mix(sea,sea*1.35+vec3(.02,.05,.03),vn(wp*.0011+3.));
vec3 wc=mix(sh,skyCol(R),fr);float gl=pow(max(dot(R,sunDir),0.),mix(90.,260.,f1));wc+=sunCol*gl*1.1;
float cr=vn(wp*.06+time*.12);wc=mix(wc,vec3(.8,.88,.88)*light,smoothstep(.62,.95,cr*vn(wp*.55-time*.5)*1.25)*vn(wp*2.3)*f1*.6);
float shore=smoothstep(.02,.5,w)*(1.-smoothstep(.5,.98,w));wc=mix(wc,vec3(.86,.9,.88)*light,shore*.5*vn(wp*.05+time*.3));c=mix(c,wc,smoothstep(.0,.55,w));}
gl_FragColor=vec4(fogged(c,rel),1.);}`});
    const me=new T.Mesh(l?g1:g0,m);me.frustumCulled=false;me.renderOrder=l;scene.add(me);levels.push(me)}
}
function updateTerrain(cam){let prev=null;const N=48;for(const me of levels){const u=me.material.uniforms,s=u.s.value,cx=Math.round(cam.x/(2*s))*2*s,cz=Math.round(cam.z/(2*s))*2*s;u.ctr.value.set(cx,cz);if(prev)u.inner.value.copy(prev);const e=N*s-s*.12;prev=new T.Vector4(cx-e,cz-e,cx+e,cz+e)}}

// ---- sky, light, clouds
export const sun=new T.DirectionalLight(0xffffff,3),hemi=new T.HemisphereLight(0xffffff,0x445544,1.4);let skyMesh,clouds;
export const MOODS={
  morning:{name:'Clear morning',sky:'#2f74b8',hor:'#c4dbe6',sun:'#fff0d2',sea:'#0d4f60',fog:1/60000,light:[1.06,1.04,1.0],dir:[-.45,.72,-.5],i:3.2,h:1.5,cl:'#ffffff',n:0},
  dusk:{name:'Golden hour',sky:'#3d5f96',hor:'#f3b983',sun:'#ffc27a',sea:'#1d4456',fog:1/42000,light:[1.06,.84,.68],dir:[-.9,.17,-.25],i:3.0,h:1.0,cl:'#ffd9b8',n:.55},
  monsoon:{name:'Monsoon haze',sky:'#6f8794',hor:'#b9c5c8',sun:'#8f9698',sea:'#2e4c4e',fog:1/13000,light:[.74,.8,.8],dir:[-.5,.75,-.4],i:1.3,h:1.9,cl:'#aeb8bb',n:.15}};
const raw=h=>{const c=new T.Color;c.setStyle(h,T.LinearSRGBColorSpace);return c};
export function setMood(k,renderer){const m=MOODS[k];U.sky.value=raw(m.sky);U.hor.value=raw(m.hor);U.sunCol.value=raw(m.sun);U.sea.value=raw(m.sea);U.fogK.value=m.fog;U.light.value.setRGB(...m.light,T.LinearSRGBColorSpace);U.sunDir.value.set(...m.dir).normalize();U.night.value=m.n;
  for(const me of levels){const u=me.material.uniforms;for(const q of['sky','hor','sunCol','sea'])u[q].value=U[q].value}
  for(const o of[skyMesh,clouds,trees])if(o)for(const q of['sky','hor','sunCol'])if(o.material.uniforms[q])o.material.uniforms[q].value=U[q].value;
  if(clouds)clouds.material.uniforms.tint.value=raw(m.cl);
  sun.color.set(m.sun);sun.intensity=m.i;hemi.intensity=m.h;hemi.color.set(m.hor);scene.fog=new T.FogExp2(new T.Color(m.hor),m.fog*.95);
  const s2=new T.Scene,cp=new T.Mesh(skyMesh.geometry,skyMesh.material);cp.scale.setScalar(.001);s2.add(cp);const pm=new T.PMREMGenerator(renderer);scene.environment?.dispose();scene.environment=pm.fromScene(s2,0,.1,1000).texture;scene.environmentIntensity=.55;pm.dispose()}
function buildSky(){
  skyMesh=new T.Mesh(new T.SphereGeometry(1e5,40,24),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,depthTest:false,uniforms:{sunDir:U.sunDir,sunCol:U.sunCol,sky:U.sky,hor:U.hor},
  vertexShader:`varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.);}`,
  fragmentShader:`varying vec3 d;${GL_SKY}void main(){vec3 v=normalize(d);vec3 c=skyCol(v);c+=sunCol*smoothstep(.99965,.9998,dot(v,sunDir));gl_FragColor=vec4(c,1.);}`}));
  skyMesh.frustumCulled=false;skyMesh.renderOrder=-10;scene.add(skyMesh,sun,sun.target,hemi);
  sun.castShadow=true;sun.shadow.mapSize.set(1536,1536);const c=sun.shadow.camera;c.left=c.bottom=-26;c.right=c.top=26;c.near=10;c.far=400;sun.shadow.bias=-.0004;sun.shadow.normalBias=.05;
  // clouds: clusters of soft sprites wrapped round the camera
  const cv=document.createElement('canvas');cv.width=cv.height=128;const x=cv.getContext('2d');for(let i=0;i<26;i++){const a=rnd()*6.28,r=rnd()*34,g=x.createRadialGradient(64+Math.cos(a)*r,64+Math.sin(a)*r*.7,0,64+Math.cos(a)*r,64+Math.sin(a)*r*.7,18+rnd()*14);g.addColorStop(0,'rgba(255,255,255,.3)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,128,128)}
  const g=new T.InstancedBufferGeometry;g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));g.setIndex([0,1,2,0,2,3]);
  const a=[],W=46000;for(let i=0;i<58;i++){const cx=rnd()*W,cz=rnd()*W,y=1500+rnd()*900,S=500+rnd()*900;for(let j=0;j<11;j++)a.push(cx+(rnd()-.5)*S*2.4,y+rnd()*S*.42,cz+(rnd()-.5)*S*1.8,S*(.35+rnd()*.5))}
  g.setAttribute('a',new T.InstancedBufferAttribute(new Float32Array(a),4));
  clouds=new T.Mesh(g,new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{map:{value:new T.CanvasTexture(cv)},cam:U.cam,time:U.time,tint:{value:new T.Color(1,1,1)},sunDir:U.sunDir,sunCol:U.sunCol,sky:U.sky,hor:U.hor,fogK:U.fogK},
  vertexShader:`#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 a;uniform vec3 cam;uniform float time;varying vec2 u;varying vec3 rel;varying float al,sh;void main(){u=position.xy*.5+.5;vec2 p=mod(a.xz+vec2(time*4.,0)-cam.xz,${W}.)-${W/2}.;rel=vec3(p.x,a.y-cam.y,p.y);float d=length(rel);al=(1.-smoothstep(${(W*.36).toFixed(1)},${W/2}.,length(p)))*smoothstep(60.,700.,d);sh=position.y;
vec4 mv=vec4(mat3(viewMatrix)*rel,1.);mv.xy+=position.xy*a.w*vec2(1.25,.8);gl_Position=projectionMatrix*mv;
#include <logdepthbuf_vertex>
}`,
  fragmentShader:`#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D map;uniform vec3 tint;varying vec2 u;varying vec3 rel;varying float al,sh;${GL_SKY}${GL_FOG}void main(){
#include <logdepthbuf_fragment>
float a=texture2D(map,u).a*al;if(a<.01)discard;gl_FragColor=vec4(fogged(mix(tint*.72,tint,smoothstep(-.7,.5,sh)),rel*.6),a*.62);}`}));
  clouds.frustumCulled=false;clouds.renderOrder=40;scene.add(clouds)}

// ---- coconut palms: one instanced patch that follows the camera, planted only where the map is green
let trees;
function buildTrees(){
  const c=document.createElement('canvas');c.width=128;c.height=256;const x=c.getContext('2d');x.strokeStyle='#6d5a43';x.lineWidth=7;x.beginPath();x.moveTo(60,256);x.quadraticCurveTo(54,150,66,72);x.stroke();
  for(let i=0;i<17;i++){const a=-Math.PI*(i/16)*1.24+.38,l=52+rnd()*10,ex=66+Math.cos(a)*l,ey=70+Math.sin(a)*l*.8+22;x.strokeStyle=['#2f5a24','#3f7230','#4f8438'][i%3];x.lineWidth=2.4;const mx=66+Math.cos(a)*l*.55,my=60+Math.sin(a)*l*.95;x.beginPath();x.moveTo(66,70);x.quadraticCurveTo(mx,my,ex,ey);x.stroke();
    for(let t=.15;t<1;t+=.055){const px=(1-t)*(1-t)*66+2*t*(1-t)*mx+t*t*ex,py=(1-t)*(1-t)*70+2*t*(1-t)*my+t*t*ey;x.lineWidth=2;x.beginPath();x.moveTo(px,py);x.lineTo(px+Math.cos(a)*5-3,py+13*(1-t*.5));x.moveTo(px,py);x.lineTo(px+Math.cos(a)*5+4,py+12*(1-t*.5));x.stroke()}}
  const map=new T.CanvasTexture(c);map.anisotropy=4;const g=new T.InstancedBufferGeometry;
  g.setAttribute('position',new T.Float32BufferAttribute([-.5,0,0,.5,0,0,.5,1,0,-.5,1,0,0,0,-.5,0,0,.5,0,1,.5,0,1,-.5],3));g.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,1,1,0,1,0,0,1,0,1,1,0,1],2));g.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]);
  const n=15000,W=3400,a=new Float32Array(n*3);for(let i=0;i<n;i++){a[i*3]=rnd()*W;a[i*3+1]=rnd()*W;a[i*3+2]=rnd()}g.setAttribute('a',new T.InstancedBufferAttribute(a,3));
  trees=new T.Mesh(g,new T.ShaderMaterial({side:T.DoubleSide,uniforms:{...tU,map:{value:map}},vertexShader:`#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 a;uniform vec3 cam;uniform sampler2D cR,cK,cC,cN,cO,mO;uniform vec4 bO;varying vec2 u;varying vec3 rel;varying float sh;${GL_H}
void main(){u=uv;vec2 r=mod(a.xy-cam.xz,${W}.)-${W/2}.;vec2 p=r+cam.xz;vec2 t=land(p);float k=t.y>.2?0.:1.;
if(p.x>bO.x&&p.x<bO.y&&-p.y>bO.z&&-p.y<bO.w){vec3 c=textureLod(cO,uvOf(p,bO),1.).rgb;float w=textureLod(mO,uvOf(p,bO),0.).r;k=(w<.05&&c.g>c.r*1.2&&(t.y<.12||t.y>.32))?1.:0.;}
else if(edgeW(p,bK)>.5){vec3 c=textureLod(cK,uvOf(p,bK),0.).rgb;if(c.g<c.r*1.14)k=0.;}
k*=(1.-smoothstep(${(W*.38).toFixed(1)},${W/2}.,length(r)));float s=(8.+a.z*8.)*k;rel=vec3(r.x,t.x-cam.y-.3,r.y)+position*vec3(s*.6,s,s*.6);sh=.6+.4*uv.y+a.z*.2;
gl_Position=k<.01?vec4(2,2,2,1):projectionMatrix*vec4(mat3(viewMatrix)*rel,1.);
#include <logdepthbuf_vertex>
}`,fragmentShader:`#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D map;uniform vec3 light;varying vec2 u;varying vec3 rel;varying float sh;${GL_SKY}${GL_FOG}void main(){
#include <logdepthbuf_fragment>
vec4 c=texture2D(map,u);if(c.a<.4)discard;gl_FragColor=vec4(fogged(c.rgb*light*sh,rel),1.);}`}));trees.frustumCulled=false;scene.add(trees)}

// ---- buildings
const grid=new Map,cellK=(x,z)=>Math.floor(x/60)+','+Math.floor(z/60);
export function hitBuilding(p,r=3){const l=grid.get(cellK(p.x,p.z));if(l)for(const b of l)if(p.y-r<b[4]&&p.x>b[0]-r&&p.x<b[1]+r&&p.z>b[2]-r&&p.z<b[3]+r)return true;return false}
const WALL=['#d9d2c2','#e6dcc6','#cfd6d6','#dcc9ae','#e9e4da','#c9b8a2','#d8bfa9','#bfcac4','#e8d6a8','#c7cfd9'].map(h=>new T.Color(h)),ROOF=['#a5563c','#8d4b36','#b3aea4','#9a968e','#c2bdb2','#b26a4c','#7f8a8c'].map(h=>new T.Color(h));
let bMat;
class Chunk{constructor(){this.p=[];this.n=[];this.c=[];this.u=[];this.i=[]}
  add(poly,h,tri,y0,ox,oz,col,rc){const n=poly.length/2;let ar=0;for(let i=0;i<n;i++){const j=(i+1)%n;ar+=poly[i*2]*poly[j*2+1]-poly[j*2]*poly[i*2+1]}
    for(let i=0;i<n;i++){let a=i,b=(i+1)%n;if(ar<0)[a,b]=[b,a];const x1=poly[a*2],n1=poly[a*2+1],x2=poly[b*2],n2=poly[b*2+1],L=Math.hypot(x2-x1,n2-n1);if(L<.4)continue;const nx=(n2-n1)/L,nn=-(x2-x1)/L,k=this.p.length/3;
      this.p.push(x1-ox,y0-3,-n1-oz,x2-ox,y0-3,-n2-oz,x2-ox,y0+h,-n2-oz,x1-ox,y0+h,-n1-oz);for(let q=0;q<4;q++){this.n.push(nx,0,-nn);this.c.push(col.r,col.g,col.b)}this.u.push(0,-3,L,-3,L,h,0,h);this.i.push(k,k+1,k+2,k,k+2,k+3)}
    const k=this.p.length/3;for(let i=0;i<n;i++){this.p.push(poly[i*2]-ox,y0+h,-poly[i*2+1]-oz);this.n.push(0,1,0);this.c.push(rc.r,rc.g,rc.b);this.u.push(-9,-9)}for(const t of tri)this.i.push(k+t);}
  mesh(ox,oz){const g=new T.BufferGeometry;g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));g.setAttribute('normal',new T.Float32BufferAttribute(this.n,3));g.setAttribute('color',new T.Float32BufferAttribute(this.c,3));g.setAttribute('uv',new T.Float32BufferAttribute(this.u,2));g.setIndex(this.i);const m=new T.Mesh(g,bMat);m.position.set(ox,0,oz);m.matrixAutoUpdate=false;m.updateMatrix();return m}}
function buildCity(B,br){
  bMat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});bMat.onBeforeCompile=s=>{s.uniforms.night=U.night;
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 bU;').replace('#include <begin_vertex>','#include <begin_vertex>\nbU=uv;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 bU;uniform float night;').replace('#include <color_fragment>',`#include <color_fragment>
float win=0.;if(bU.x>-1.){vec2 q=vec2(bU.x/3.4,bU.y/3.2);vec2 f=fract(q);float fw=clamp(fwidth(q.x)+fwidth(q.y),0.,1.);win=step(.24,f.x)*step(f.x,.72)*step(.34,f.y)*step(f.y,.78)*step(0.,bU.y);win=mix(win,.25,smoothstep(.3,.9,fw));diffuseColor.rgb*=mix(1.,.36,win);}
float lit=win*step(.45,fract(sin(dot(floor(vec2(bU.x/3.4,bU.y/3.2)),vec2(12.98,78.2)))*43758.5));`).replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=vec3(1.,.72,.38)*lit*night;')};
  const ch=new Map,C=2200,get=(x,z)=>{const a=Math.floor(x/C),b=Math.floor(z/C),k=a+','+b;if(!ch.has(k))ch.set(k,[new Chunk,(a+.5)*C,(b+.5)*C]);return ch.get(k)};
  const reg=(p,h,y)=>{let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(let i=0;i<p.length;i+=2){x0=Math.min(x0,p[i]);x1=Math.max(x1,p[i]);z0=Math.min(z0,-p[i+1]);z1=Math.max(z1,-p[i+1])}const b=[x0,x1,z0,z1,y+h];
    for(let a=Math.floor(x0/60);a<=Math.floor(x1/60);a++)for(let c=Math.floor(z0/60);c<=Math.floor(z1/60);c++){const k=a+','+c;(grid.get(k)||grid.set(k,[]).get(k)).push(b)}};
  for(const[h,ar,p,t]of B){const x=p[0],z=-p[1],y=Math.max(1.5,groundH(x,z)),[c,ox,oz]=get(x,z);c.add(p,h,t,y,ox,oz,WALL[rnd()*WALL.length|0],ROOF[ar>900?2+(rnd()*3|0):rnd()*ROOF.length|0]);reg(p,h,y)}
  // outside the mapped core the towns are filled with generated blocks
  const fill=[[9.985,76.305,2600,5200,14],[10.025,76.315,2400,4200,16],[10.012,76.355,700,2200,26],[10.105,76.352,800,2600,10],[10.151,76.392,260,2400,8],[11.252,75.785,2600,4200,12],[11.13,75.955,420,3000,7],[11.872,75.372,1200,3000,10],[11.916,75.56,260,2800,7],[9.94,76.30,1500,3300,11]];
  for(const[la,lo,n,r,hh]of fill){const[cx,cz]=ll(la,lo);for(let i=0;i<n;i++){const a=rnd()*6.283,d=r*Math.sqrt(rnd())*(.35+.65*rnd()),x=cx+Math.cos(a)*d,z=cz+Math.sin(a)*d;if(x>core.x0-40&&x<core.x1+40&&-z>core.n0-40&&-z<core.n1+40)continue;const t=terrain(x,z);if(t.water||t.t>125||t.h<1)continue;if(runways.some(q=>{const l=q.local(x,z);return Math.abs(l.s)<q.L/2+900&&Math.abs(l.t)<(q.ap=='VOCC'?90:430)}))continue;
      const w=5+rnd()*9,e=5+rnd()*11,tall=rnd()<.045,h=tall?hh*(1.4+rnd()*2.2):4+rnd()*rnd()*hh,th=rnd()*3.14,c=Math.cos(th),s=Math.sin(th),p=[];for(const[u,v]of[[-w,-e],[w,-e],[w,e],[-w,e]])p.push(x+u*c-v*s,-z+u*s+v*c);
      const[k,ox,oz]=get(x,z);k.add(p,h,[0,1,2,0,2,3],t.h,ox,oz,WALL[rnd()*WALL.length|0],ROOF[tall?2+(rnd()*3|0):rnd()*ROOF.length|0]);reg(p,h,t.h)}}
  for(const[c,ox,oz]of ch.values())scene.add(c.mesh(ox,oz));
  // bridges
  const g=new T.BufferGeometry,v=[],ix=[];for(const[w,p]of br){const n=p.length/2,hw=w/2+1;let d=0,L=0;for(let i=1;i<n;i++)L+=Math.hypot(p[i*2]-p[i*2-2],p[i*2+1]-p[i*2-1]);if(L<30)continue;
    for(let i=0;i<n;i++){const a=Math.max(0,i-1),b=Math.min(n-1,i+1),dx=p[b*2]-p[a*2],dn=p[b*2+1]-p[a*2+1],l=Math.hypot(dx,dn)||1,nx=-dn/l*hw,nn=dx/l*hw;if(i)d+=Math.hypot(p[i*2]-p[i*2-2],p[i*2+1]-p[i*2-1]);const y=2.6+Math.min(7,L/30)*Math.min(1,Math.min(d,L-d)/90),k=v.length/3;
      v.push(p[i*2]+nx,y,-(p[i*2+1]+nn),p[i*2]-nx,y,-(p[i*2+1]-nn),p[i*2]-nx,y-1.8,-(p[i*2+1]-nn),p[i*2]+nx,y-1.8,-(p[i*2+1]+nn));if(i)for(let q=0;q<4;q++){const r=(q+1)%4;ix.push(k-4+q,k-4+r,k+q,k+q,k-4+r,k+r)}}}
  g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex(ix);g.computeVertexNormals();scene.add(new T.Mesh(g,new T.MeshLambertMaterial({color:'#8d8c88',side:T.DoubleSide,flatShading:true})))}

// ---- airfields
class Runway{constructor(r){Object.assign(this,r);const dx=r.b[0]-r.a[0],dn=r.b[1]-r.a[1];this.L=Math.hypot(dx,dn);this.u=[dx/this.L,-dn/this.L];this.c=[(r.a[0]+r.b[0])/2,-(r.a[1]+r.b[1])/2];this.hdg=Math.atan2(this.u[0],-this.u[1])}
  local(x,z){const a=x-this.c[0],b=z-this.c[1];return{s:a*this.u[0]+b*this.u[1],t:-a*this.u[1]+b*this.u[0]}} // t>0 is right of heading
  at(s,t=0){return[this.c[0]+this.u[0]*s-this.u[1]*t,this.c[1]+this.u[1]*s+this.u[0]*t]}}
export const lift=[];
function rwTex(r){const c=document.createElement('canvas');c.width=128;c.height=4096;const x=c.getContext('2d'),S=4096/r.L,w=128/r.w;x.fillStyle='#4b4c4e';x.fillRect(0,0,128,4096);
  for(let i=0;i<2600;i++){x.fillStyle=`rgba(${rnd()<.5?'20,20,22':'120,118,112'},.07)`;x.fillRect(rnd()*128,rnd()*4096,3+rnd()*14,30+rnd()*120)}
  const tm=(y0,y1)=>{const g=x.createLinearGradient(0,y0,0,y1);g.addColorStop(0,'rgba(15,15,16,0)');g.addColorStop(.4,'rgba(15,15,16,.6)');g.addColorStop(1,'rgba(15,15,16,0)');x.fillStyle=g;x.fillRect(34,y0,60,y1-y0)};tm(180*S,900*S);tm(4096-900*S,4096-180*S);
  x.fillStyle='#e9e9e4';x.fillRect(3,0,3,4096);x.fillRect(122,0,3,4096);for(let y=130;y<r.L-130;y+=50)x.fillRect(62,y*S,4,28*S);
  for(const f of[0,1]){x.save();if(f){x.translate(128,4096);x.rotate(Math.PI)}for(let i=0;i<8;i++)x.fillRect((3+i*5+(i>3?2.5:0))*w,12*S,2.4*w,30*S);for(const s of[-1,1]){x.fillRect((r.w/2+s*9-(s<0?6:0))*w,300*S,6*w,45*S);for(const y of[150,450,600])x.fillRect((r.w/2+s*9-(s<0?4:0))*w,y*S,4*w,22*S)}
    x.translate(64,84*S);x.scale(1,S/w);x.rotate(Math.PI);x.scale(-1,-1);x.rotate(Math.PI);x.scale(-1,1);x.scale(-1,1);x.font='700 '+13*w+'px Arial';x.textAlign='center';x.textBaseline='middle';x.fillText(f?r.le:r.he,0,0);x.restore()}
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=16;return t}
function buildAirports(){
  const conc=new T.MeshLambertMaterial({color:'#77766f'}),glass=new T.MeshStandardMaterial({color:'#6d8a94',roughness:.2,metalness:.5}),white=new T.MeshLambertMaterial({color:'#dcd8cd'}),roof=new T.MeshLambertMaterial({color:'#8c4a35'});
  const SIDE={VOCI:-1,VOCL:-1,VOKN:1,VOCC:-1};const pts=[],col=[];
  for(const r of runways){const G=new T.Group;G.position.set(r.c[0],r.y,r.c[1]);G.rotation.y=-r.hdg;scene.add(G);lift.push(G); // local -z runs along the runway
    const add=(w,l,t,s,m,y)=>{const q=new T.Mesh(new T.PlaneGeometry(w,l),m);q.rotation.x=-Math.PI/2;q.position.set(t,y,-s);q.receiveShadow=true;G.add(q);return q};
    add(r.w,r.L,0,0,new T.MeshStandardMaterial({map:rwTex(r),roughness:.95}),.16);add(r.w+16,r.L+120,0,0,new T.MeshLambertMaterial({color:'#5f5e58'}),.1);
    const sd=SIDE[r.ap],big=r.ap!='VOCC';
    if(big){add(23,r.L-60,sd*180,0,conc,.13);for(const s of[-r.L/2+40,-r.L/6,r.L/6,r.L/2-40])add(24,180,0,0,conc,.12).position.set(sd*95,.12,-s),G.children.at(-1).rotation.set(-Math.PI/2,0,Math.PI/2);add(150,900,sd*265,0,conc,.14);
      const tb=new T.Mesh(new T.BoxGeometry(46,15,360),glass);tb.position.set(sd*365,7,0);const rf=new T.Mesh(new T.CylinderGeometry(60,60,384,24,1,false,-.42,.84),r.ap=='VOCI'?roof:white);rf.rotation.x=-Math.PI/2;rf.rotation.y=0;rf.position.set(sd*365,-39,0);rf.rotation.set(-Math.PI/2,Math.PI,0);G.add(tb,rf);
      const tw=new T.Mesh(new T.CylinderGeometry(3.4,4.4,38,12),white),cab=new T.Mesh(new T.CylinderGeometry(6.5,5,6,12),glass);tw.position.set(sd*350,19,-290);cab.position.set(sd*350,41,-290);G.add(tw,cab);
      for(let i=0;i<7;i++){const a=airliner(['#c8102e','#1b3a8f','#e87722','#0b7a75'][i%4]);a.position.set(sd*300,0,-190+i*62);a.rotation.y=sd>0?-Math.PI/2:Math.PI/2;G.add(a)}
      if(r.ap=='VOCI'){const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');x.fillStyle='#7c8a5a';x.fillRect(0,0,64,64);x.fillStyle='#1d2c4e';for(let i=0;i<4;i++)x.fillRect(0,i*16,64,10);const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(12,30);t.anisotropy=8;t.colorSpace=T.SRGBColorSpace;add(260,900,250,300,new T.MeshStandardMaterial({map:t,roughness:.35,metalness:.3}),.5)}
    }else if(r.le=='17'){for(let i=0;i<4;i++){const h=new T.Mesh(new T.CylinderGeometry(17,17,44,20,1,false,-Math.PI/2,Math.PI),white);h.rotation.z=Math.PI/2;h.rotation.x=0;h.rotation.set(0,0,0);h.rotation.x=-Math.PI/2;h.position.set(-95,0,-560-i*52);h.rotation.y=0;G.add(h)}}
    for(let s=-r.L/2;s<=r.L/2;s+=60)for(const t of[-1,1]){const[x,z]=r.at(s,t*(r.w/2+2));pts.push(x,r.y+.8,z);col.push(1,.93,.75)}
    for(const e of[-1,1])for(let k=1;k<=(big?14:4);k++)for(const o of[-6,-2,2,6]){const[x,z]=r.at(e*(r.L/2+k*(big?55:28)),o);if(terrain(x,z).water)continue;pts.push(x,Math.max(groundH(x,z),r.y-6)+1.4,z);col.push(1,.96,.86)}
    for(const e of[-1,1])for(let t=-r.w/2;t<=r.w/2;t+=4){const[x,z]=r.at(e*(r.L/2+3),t);pts.push(x,r.y+.8,z);col.push(.2,1,.4)}}
  const g=new T.BufferGeometry;const o=[...runways[0].c];g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));
  const m=new T.PointsMaterial({size:3.2,sizeAttenuation:false,vertexColors:true,transparent:true,opacity:.95,fog:true,map:dot(),depthWrite:false});scene.add(new T.Points(g,m))}
export function dot(){const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),g=x.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'#fff');g.addColorStop(.35,'rgba(255,255,255,.75)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,64,64);return new T.CanvasTexture(c)}
let alG;function airliner(c){const g=new T.Group,w=airliner.w??=new T.MeshStandardMaterial({color:'#eeeeea',roughness:.45}),t=new T.MeshStandardMaterial({color:c,roughness:.5});alG??=[new T.CapsuleGeometry(2,33,6,14),new T.BoxGeometry(34,.5,4.5),new T.BoxGeometry(12,.35,2.6),new T.BoxGeometry(.4,6.5,4.4),new T.CylinderGeometry(1.1,1,3.6,12)];
  const m=(k,ma,x,y,z,rx=0,ry=0)=>{const q=new T.Mesh(alG[k],ma);q.position.set(x,y,z);q.rotation.set(rx,ry,0);g.add(q);return q};m(0,w,0,3.6,0,Math.PI/2);m(1,w,0,3,1);m(2,w,0,4.4,16.5);m(3,t,0,7.6,16,-.35);m(4,t,5.6,1.9,-1.5,Math.PI/2);m(4,t,-5.6,1.9,-1.5,Math.PI/2);return g}

export async function build(f,renderer,step){
  const m=f['meta.json'];core=m.core;for(const r of f['runways.json'])runways.push(new Runway(r));
  for(const k of['region','kochi','clt','cnn'])P[k]=await heightPatch(f[k+'_h.png'],m[k]);await step('Shaping the Ghats and backwaters');
  const c={};for(const k of['region','kochi','clt','cnn','core'])c[k]=await colTex(f[k+'_c.jpg'],k=='region'||k=='kochi');c.mask=await colTex(f['core_m.png']);
  buildTerrain(c);buildSky();buildTrees();await step('Raising 17,000 Kochi buildings');buildCity(f['buildings.json'],f['bridges.json']);buildAirports();return{regionImg:c.region.image,kochiImg:c.kochi.image,meta:m}}
export function update(cam,dt){U.cam.value.copy(cam.position);U.time.value+=dt;updateTerrain(cam.position);skyMesh.position.copy(cam.position);for(const g of lift)g.position.y=g.userData.y??=g.position.y;for(let i=0;i<lift.length;i++){const g=lift[i];g.position.y=runways[i].y+Math.min(9,Math.max(0,Math.hypot(cam.position.x-g.position.x,cam.position.z-g.position.z)-2500)*.0011)}}
