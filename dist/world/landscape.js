import {addStoneBorders} from './stone-borders.js';
import {addGardenHamlets} from './garden-hamlets.js';
import {plantLanternGarden} from './lantern-garden.js';
import {plantCoast} from './coastal-garden.js';
import {regionLight} from './region-light.js';
import * as T from './three.module.min.js';
import {valleyDetails} from './valley-details.js';
import {groveGeometry,leafMaterial,mossyStone,flowerSpire} from './grove.js';
import {addTideSanctuary} from './tide-sanctuary.js';
import {createLakeMirror} from './lake-mirror.js';
import {addSkyWhales} from './sky-whale.js';
import {coastalHeight,addSingingCoast} from './singing-coast.js';

export const WATER_Y = 0;
const clamp = (value,lo,hi) => Math.max(lo,Math.min(hi,value));
const mix = (a,b,t) => a+(b-a)*t;
const smooth = (lo,hi,x) => { const t=clamp((x-lo)/(hi-lo),0,1); return t*t*(3-2*t); };
function hash(x,z) {
  let h = Math.imul(x,374761393) + Math.imul(z,668265263) | 0;
  h = Math.imul(h ^ h >>> 13, 1274126177);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
}
function noise(x,z) {
  const i=Math.floor(x),j=Math.floor(z);
  let u=x-i,v=z-j; u=u*u*(3-2*u);v=v*v*(3-2*v);
  return mix(mix(hash(i,j),hash(i+1,j),u),mix(hash(i,j+1),hash(i+1,j+1),u),v);
}
// Broad openings in the canopy turn along the valley. Carry the same
// pattern through the painted floor and the upright blades at its edges.
function meadowSun(x,z) {
  const turn=noise(x*.037+14,z*.032)*1.55;
  const stripe=.5+.5*Math.sin(x*.18+z*.086+turn);
  return smooth(.20,.87,stripe*.62+.38*noise(x*.075,z*.069+23));
}
function bump(x,z,cx,cz,rx,rz) {
  const dx=(x-cx)/rx,dz=(z-cz)/rz;
  return Math.exp(-dx*dx-dz*dz);
}
const sites = [[-48,12,5.1],[100,-55,15.2],[-108,-115,10.8]];
export const trails = [
  [[0,86],[-3,79],[-12,73],[-19,69],[-44,56],[-59,36],[-48,12],[-69,-13],[-76,-43],[-89,-79],[-108,-115]],
  [[0,86],[7,81],[15,76],[25,73],[51,57],[68,29],[76,1],[89,-29],[100,-55]]
];
trails.push([[0,86],[-3,78],[-5,71],[-3,65],[3,59],[8,54],[10,50]]);
const segments=trails.flatMap(trail=>trail.slice(1).map((b,i)=>{
  const a=trail[i],dx=b[0]-a[0],dz=b[1]-a[1];return [a[0],a[1],dx,dz,1/(dx*dx+dz*dz)];
}));
function trailDistance(x,z) {
  let best=1e5;
  for(const [ax,az,dx,dz,inv] of segments) {
    const fx=x-ax,fz=z-az,t=clamp((fx*dx+fz*dz)*inv,0,1);
    best=Math.min(best,(fx-t*dx)**2+(fz-t*dz)**2);
  }
  return Math.sqrt(best);
}
// Each ridge is a range of peaks at a different depth, not a vertical skybox.
const peaks=[
  [-189,-54,58,59,59],[-164,-158,90,57,61],[-137,-197,102,68,68],[-111,-180,57,36,39],
  [-72,-238,95,70,68],[-46,-245,60,31,41],[-5,-281,105,77,74],[18,-263,68,37,47],
  [74,-226,96,57,68],[109,-224,128,79,82],[149,-201,67,45,57],[209,-153,84,61,63],
  [224,-60,66,66,52],[226,28,42,54,57],[206,90,64,69,52],[-209,44,58,63,68],
  [-210,110,37,58,54],[-205,218,69,78,60],[-90,260,83,66,64],[1,313,89,70,90],[142,244,91,76,84],
  [-360,-214,150,117,111],[-274,-293,148,81,81],[-237,-341,101,86,102],[-170,-345,160,95,117],
  [-111,-398,175,114,125],[-61,-377,175,76,82],[36,-396,165,93,113],[93,-384,118,86,110],
  [168,-343,142,94,102],[258,-305,159,128,101],[333,-151,112,101,100],[355,27,104,103,106],
  [-367,19,155,130,117],[-377,139,105,127,104],[441,271,105,162,112],[247,408,121,114,129],
  [-45,459,123,163,100],[-277,377,112,115,128],[-460,-373,176,154,152],[-270,-515,188,145,151],
  [-28,-552,197,183,130],[265,-511,181,181,141],[455,-333,146,157,129]
];
function mountains(x,z) {
  const xx=x+(noise(x*.026+81,z*.025)-.5)*18+(noise(x*.078,z*.07)-.5)*5;
  const zz=z+(noise(x*.025,z*.028+32)-.5)*20;
  let tallest=0;
  for(const [cx,cz,h,rx,rz] of peaks) {
    const dx=(xx-cx)/rx,dz=(zz-cz)/rz,d2=dx*dx+dz*dz;
    if(d2>=1.35) continue;
    const cone=Math.max(0,1-Math.sqrt(d2)/1.16);
    const spine=Math.max(0,1-Math.abs(dx*.82+dz*.4)*1.22);
    tallest=Math.max(tallest,h*cone*(.76+.24*spine));
  }
  const edge=Math.max(Math.abs(x),Math.abs(z)),strata=noise(x*.043,z*.039+21);
  const ridge=(1-.12*smooth(157,231,edge))*tallest*(.34+.23*noise(x*.012+18,z*.014+35))*(1-.76*smooth(177,359,edge));
  const shelf=3.3*smooth(.26,.44,strata)+2.3*smooth(.55,.67,strata);
  return ridge+Math.min(1,tallest*.052)*(shelf+4.1*noise(x*.09+9,z*.078)-4.5);
}
export function heightAt(x,z) {
  const n=noise(x*.018+9,z*.018),n2=noise(x*.045,z*.047+7),n3=noise(x*.096+3,z*.099);
  let h=4.4+3.8*n+2.2*n2+n3;
  h+=9.8*bump(x,z,2,89,58,27)+10*bump(x,z,111,-56,67,60);
  h+=10*bump(x,z,-110,-139,62,62)+12*bump(x,z,-138,54,45,33);
  h+=19*bump(x,z,139,54,48,42)+16*bump(x,z,-124,-40,30,33);
  // An irregular basin gradually sinks below the water plane.
  const dx=(x-8+(n2-.5)*7)/57,dz=(z+13+(n-.5)*11)/72;
  const shore=Math.sqrt(dx*dx+dz*dz);
  h=mix(-7.7+(n2-.5)*2.3,h,smooth(.54,1.19,shore));
  h+=11.2*bump(x,z,2,-25,9,13)+10.2*bump(x,z,25,-44,8,12)+7.0*bump(x,z,-18,-51,8,7);
  h=coastalHeight(x,z,h,n2);
  const apron=Math.max(Math.abs(x)-118,-z-124,z-150);
  if(apron>0)h+=mountains(x,z)*smooth(0,42,apron);
  if(x> -125&&x<113&&z> -129&&z<100) {
    const dist=trailDistance(x,z);
    if(h<2.0 && dist<6) h=mix(h,2.0,1-smooth(2.5,6,dist));
  }
  for(const [cx,cz,level] of sites) {
    const ds=(x-cx)**2+(z-cz)**2;
    if(ds<39*39) h=mix(level+(n2-.5)*.12,h,smooth(23,39,Math.sqrt(ds)));
  }
  return h;
}
const colors=Object.fromEntries(Object.entries({
  grassA:0x164d3c, grassB:0x8aa451, shade:0x174d4b, sand:0xaf9984,
  path:0xdca07d, waterbed:0x41667a, gold:0x647e3d, violet:0x496957,
  stone:0x5c5770, lightStone:0x90869a, alpine:0x475762, snow:0xa6acb2
}).map(([k,v])=>[k,new T.Color(v)]));
function buildTerrain(low) {
  const ext=[-720,-610,-500,-420,-360,-312,-276,-250,-232,-220];
  const axis=[...ext];
  const step=low?3.5:2.5;
  for(let i=0,n=Math.ceil(432/step);i<=n;i++) axis.push(-216+i*432/n);
  axis.push(...ext.slice().reverse().map(n=>-n));
  // Preserve finer silhouettes on the skyline outside the playable square.
  const coords=[];
  axis.forEach((x,i)=>{
    if(i){const a=axis[i-1],count=Math.ceil((x-a)/(low?13:9));
      for(let j=1;j<count;j++) coords.push(mix(a,x,j/count));
    } coords.push(x);
  });
  const size=coords.length,points=[],indices=[],coastVertices=new Map();
  for(const z of coords)for(const x of coords)points.push(x,heightAt(x,z),z);
  const point=(i,j,u,v)=>{
    if(u%4===0&&v%4===0)return (j+v/4)*size+i+u/4;
    const key=(j*4+v)*(size*4+1)+i*4+u;
    if(coastVertices.has(key))return coastVertices.get(key);
    const x=mix(coords[i],coords[i+1],u/4),z=mix(coords[j],coords[j+1],v/4),index=points.length/3;
    points.push(x,heightAt(x,z),z);coastVertices.set(key,index);return index;
  };
  for(let j=0;j<size-1;j++)for(let i=0;i<size-1;i++){
    const x=coords[i],z=coords[j];
    const shore=x>0&&x<69&&z> -91&&z< -27;
    const trail=x> -119&&x<107&&z> -124&&z<95&&trailDistance(x,z)<9;
    const count=shore||trail?4:1;
    if(count===1){const a=j*size+i;indices.push(a,a+size,a+1,a+size,a+size+1,a+1);continue;}
    for(let v=0;v<count;v++)for(let u=0;u<count;u++){
      const a=point(i,j,u,v),b=point(i,j,u,v+1),c=point(i,j,u+1,v),d=point(i,j,u+1,v+1);indices.push(a,b,c,b,d,c);
    }
  }
  const positions=new Float32Array(points),values=new Float32Array(positions.length);
  const inds=positions.length/3>65535?new Uint32Array(indices):new Uint16Array(indices);
  const blends=new Float32Array(positions.length);
  const geom=new T.BufferGeometry();geom.setAttribute('position',new T.BufferAttribute(positions,3));geom.setIndex(new T.BufferAttribute(inds,1));
  geom.computeVertexNormals();const normal=geom.attributes.normal.array,c=new T.Color();
  for(let i=0;i<positions.length;i+=3) {
    const x=positions[i],h=positions[i+1],z=positions[i+2],rough=1-normal[i+1];
    const blot=noise(x*.038+31,z*.042),detail=noise(x*.14,z*.15+7);
    c.copy(colors.grassA).lerp(colors.grassB,smooth(.18,.85,blot+(detail-.5)*.44));
    c.lerp(colors.shade,smooth(.53,.95,noise(x*.062,z*.067))*.60);
    c.lerp(colors.gold,.74*bump(x,z,104,-56,72,62));
    c.lerp(colors.violet,.78*bump(x,z,-109,-115,54,51));
    c.lerp(colors.alpine,smooth(23,65,h)*.82);
    c.lerp(colors.stone,smooth(.06,.28,rough)*.78);
    c.lerp(colors.lightStone,smooth(.16,.52,rough)*(.24+.52*detail));
    c.lerp(colors.snow,smooth(70,111,h+(blot-.5)*22+(normal[i+1]-.65)*29));
    // Overlapping warm grassy shoulders and cooler folded rock faces separate the distant ridges.
    const headland=smooth(67,141,Math.abs(x)+Math.abs(z)*.32)*smooth(14,31,h);
    if(headland>.01){
      const stratum=.5+.5*Math.cos(h*.59+x*.12+2.4*noise(x*.046,z*.058));
      const cut=smooth(.21,.68,blot+.25*normal[i]-.25*normal[i+2]);
      const ridgePaint=colors.shade.clone().lerp(colors.grassB,smooth(.17,.78,detail*.41+blot*.50+.23*normal[i+1]));
      ridgePaint.lerp(new T.Color(0x435361),cut*.64);
      const exposure=smooth(.035,.23,rough)*(.41+.57*stratum);
      ridgePaint.lerp(new T.Color(0x81758b),exposure*.81);
      ridgePaint.lerp(new T.Color(0x514b67),smooth(.64,.87,detail)*.69);
      c.lerp(ridgePaint,headland*.94);
    }
    if(h<2.1){c.lerp(colors.sand,1-smooth(-.5,2.1,h));c.lerp(colors.waterbed,1-smooth(-3,-.1,h));}
    if(x> -124&&x<115&&z> -128&&z<101){
      const width=1.35+.55*detail+.38*noise(x*.95,z*.78);
      c.lerp(colors.path,1-smooth(width-.23,width+.41,trailDistance(x,z)));
    }
    if(x>1&&x<69&&z< -31&&z> -91&&h>-.3){
      const slope=smooth(.035,.27,rough),strata=h*.28+1.13*noise(x*.12,z*.09)+.74*Math.sin(x*.21+z*.10);
      const seam=strata-Math.floor(strata), block=noise(x*.31+5,z*.25);
      const stoneColor=new T.Color(0x514e69).lerp(new T.Color(0x9a899d),detail*.61+block*.28);
      stoneColor.lerp(new T.Color(0x46445b),.40*(1-smooth(.06,.29,seam)));
      stoneColor.lerp(new T.Color(0xb9a5ae),smooth(.68,.90,seam)*.48);
      c.lerp(stoneColor,slope*.97);
      const moss=(1-slope)*smooth(.32,.71,block)*smooth(2,16,h);
      c.lerp(new T.Color(0x68884c),moss*.73);
    }
    const path=(x> -125&&x<115&&z> -129&&z<102)?1-smooth(1.35,2.15,trailDistance(x,z)):0;
    const shore=1-smooth(-.3,2,h);
    const cliff=smooth(.055,.23,rough)*.94+smooth(26,65,h)*.43;
    blends.set([Math.max(path,shore),Math.min(1,cliff),smooth(.40,.75,blot)*.85],i);
    values.set([c.r,c.g,c.b],i);
  }
  geom.setAttribute('biome',new T.BufferAttribute(blends,3));
  geom.setAttribute('color',new T.BufferAttribute(values,3));
  return geom;
}
function groundMaterial(texture) {
  texture.flipY=false;texture.anisotropy=4;
  const mat=new T.MeshLambertMaterial({vertexColors:true});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.meadowAtlas={value:texture};
    shader.vertexShader='attribute vec3 biome; varying vec3 vBiome; varying vec3 vTerrain;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvTerrain=position;vBiome=biome;');
    shader.fragmentShader=`varying vec3 vTerrain; varying vec3 vBiome; uniform sampler2D meadowAtlas;
      vec3 tile(vec2 p,vec2 cell){return texture2D(meadowAtlas,cell*.5+(.014+.972*fract(p))*.5).rgb;}
      vec3 terrainDetail(vec2 p){
        vec3 grass=tile(p*.30,vec2(0.))/vec3(.43,.53,.265);
        vec3 bloom=tile(p*.265+.31,vec2(1.))/vec3(.50,.58,.32);
        vec3 rock=tile(p*.18+vTerrain.y*.09,vec2(1.,0.))/vec3(.49,.51,.44);
        vec3 dirt=tile(p*.255+.17,vec2(0.,1.))/vec3(.64,.51,.35);
        vec3 paint=mix(grass,bloom,vBiome.z);
        return clamp(mix(mix(paint,rock,vBiome.y),dirt,vBiome.x),.34,2.3);
      }\n`+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        vec3 brush=terrainDetail(vTerrain.xz);
        float nearPaint=1.-smoothstep(25.,108.,distance(cameraPosition,vTerrain));
        diffuseColor.rgb*=mix(vec3(1.),brush,.68+.32*nearPaint);
        float shade=sin(vTerrain.x*.037+sin(vTerrain.z*.052)*1.3)*sin(vTerrain.z*.025+vTerrain.x*.012);
        diffuseColor.rgb*=mix(vec3(.80,.88,.96),vec3(1.07,1.045,1.00),smoothstep(-.61,.45,shade));`);
  };
  return {mat,texture};
}
function addSky(group,skyTexture) {
  skyTexture.colorSpace=T.SRGBColorSpace;
  const mat=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,depthTest:false,
    uniforms:{clouds:{value:skyTexture},time:{value:0},regionLight:{value:new T.Vector2()}},
    vertexShader:`varying vec3 ray; void main(){
      ray=position; vec3 rot=mat3(viewMatrix)*position;
      vec4 p=projectionMatrix*vec4(rot,1.0);gl_Position=p.xyww;
    }`,
    fragmentShader:`varying vec3 ray;uniform sampler2D clouds; uniform float time; uniform vec2 regionLight;
      void main(){
        vec3 d=normalize(ray);
        float elev=clamp(d.y,0.,1.);
        vec3 horizon=mix(vec3(.102,.093,.171),vec3(.194,.107,.121),regionLight.x);
        horizon=mix(horizon,vec3(.093,.076,.161),regionLight.y);
        vec3 sky=mix(horizon,vec3(.012,.017,.048),smoothstep(-.10,.60,elev));
        vec3 moon=normalize(vec3(-.29,.32,-.91));
        float radius=length(d-moon);
        sky+=vec3(.22,.115,.06)*exp(-radius*11.);
        sky=mix(sky,vec3(.99,.83,.61),1.-smoothstep(.031,.033,radius));
        gl_FragColor=vec4(sky,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  const dome=new T.Mesh(new T.SphereGeometry(1,46,22),mat);
  dome.renderOrder=-9999;dome.frustumCulled=false;group.add(dome);
  return {uniforms:mat.uniforms,texture:skyTexture};
}
function addLake(group,low) {
  const geom=new T.PlaneGeometry(158,182,low?48:70,low?53:82);
  geom.rotateX(-Math.PI/2); geom.translate(6,.015,-13);
  const pos=geom.getAttribute('position'),depth=new Float32Array(pos.count);
  for(let i=0;i<pos.count;i++) depth[i]=WATER_Y-heightAt(pos.getX(i),pos.getZ(i));
  geom.setAttribute('depthBelow',new T.BufferAttribute(depth,1));
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
    uniforms:{time:{value:0},reflectionMap:{value:null},reflectionView:{value:new T.Matrix4()},useMirror:{value:0}},
    vertexShader:`attribute float depthBelow;varying float dep;varying vec3 w; varying vec4 reflected; uniform mat4 reflectionView; uniform float time;
      void main(){dep=depthBelow;w=position;
        w.y+=.018*sin(position.x*.57+position.z*.48+time*1.1)+.014*cos(position.z*.37+time*.63);
        reflected=reflectionView*vec4(w,1.);gl_Position=projectionMatrix*modelViewMatrix*vec4(w,1.);
      }`,
    fragmentShader:`varying float dep; varying vec3 w; varying vec4 reflected; uniform sampler2D reflectionMap; uniform float useMirror;uniform float time;
      float hsh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noiseW(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hsh(i),hsh(i+vec2(1,0)),f.x),mix(hsh(i+vec2(0,1)),hsh(i+1.),f.x),f.y);}
      void main(){
        if(dep<-.24)discard;
        vec2 p=w.xz; vec3 viewD=normalize(cameraPosition-w);
        float fres=pow(1.-max(viewD.y,0.),3.);
        float wiggle=noiseW(vec2(p.x*.4,p.y*.27)+time*.08);
        float ripple=sin(p.y*3.8+p.x*.34+sin(p.x*.40+time*.59)*.99+time*1.32+wiggle*2.);
        float detail=noiseW(p*vec2(.44,2.6)+vec2(time*.13,0.));
        float glint=smoothstep(.90,.992,ripple)*smoothstep(.53,.87,detail);
        float foam=(1.-smoothstep(.04,.36,abs(dep-.10+wiggle*.13)))*.67;
        float second=(1.-smoothstep(.035,.12,abs(dep-.60+.15*wiggle)))*.36;
        vec3 col=mix(vec3(.033,.142,.140),vec3(.012,.041,.078),smoothstep(.65,6.5,dep));
        col=mix(col,vec3(.087,.081,.145),fres*.48);
        vec2 uv=reflected.xy/max(reflected.w,.001)*.5+.5;
        uv+=vec2(wiggle-.5,ripple*.28)*(.0014+.0023*fres);
        vec3 reflection=texture2D(reflectionMap,clamp(uv,.002,.998)).rgb;
        col=mix(col,reflection,clamp(.075+fres*.23,.0,.30)*useMirror);
        float shaft=pow(max(0.,dot(normalize(vec3(-.50,.68,-.52))+viewD,vec3(.0,1.,.0))*.50),12.);
        col+=vec3(.13,.104,.084)*(glint*(.22+shaft)+ripple*.012);
        col=mix(col,vec3(.25,.36,.36),clamp(foam+second,0.,.42));
        gl_FragColor=vec4(col,mix(.55,.935,smoothstep(-.1,2.5,dep)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  const mesh=new T.Mesh(geom,mat);mesh.renderOrder=2;group.add(mesh);return mesh;
}
let randomState=1234567;
function rng(){randomState=(Math.imul(randomState,1664525)+1013904223)>>>0;return randomState/4294967296;}
function between(a,b){return mix(a,b,rng());}
function addScenery(group,low,obstacles,foliage) {
  randomState=7368719;
  const tmp=new T.Object3D(), treeTypes=new Map(), contact=[], plants=[], rocks=[];
  const canopyMat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  function transform(x,y,z,sx,sy,sz,angle,tilt=0){
    tmp.position.set(x,y,z);tmp.rotation.set(0,angle,tilt,'YXZ');tmp.scale.set(sx,sy,sz);tmp.updateMatrix();return tmp.matrix.clone();
  }
  function tree(x,z,scale,pine=false){
    const y=heightAt(x,z),kind=pine?'fir':x>55&&z< -23?'gold':x<-77&&z< -67?'lilac':rng()<.26?'birch':'alder';
    const variant=rng()<.55?0:1,key=kind+variant;
    if(!treeTypes.has(key))treeTypes.set(key,{kind,variant,items:[]});
    treeTypes.get(key).items.push({x,z,matrix:transform(x,y,z,scale,scale,scale,between(0,6.28),between(-.035,.035))});
    obstacles.push({x,z,r:.41*scale,y,height:8*scale});contact.push([x,y,z,2.65*scale]);
  }
  [[-13,79,1.13],[14,82,1.08],[-21,65,.93],[21,64,.99],[-29,75,1.21],[-18,99,1.09],[24,96,1.15],[-13,57,.62],[41,44,.68],[2,-25,.52],[25,-44,.72]].forEach(([x,z,s])=>tree(x,z,s));
  const nearClear=(x,z,r)=>sites.some(([cx,cz])=>(x-cx)**2+(z-cz)**2<r*r);
  const glades=[[-82,-59],[-133,-93],[-149,-19],[-167,-129],[-121,-63],[115,-97],[139,-85],[141,-32],[132,-123],[-139,-139],[-154,-146],[-122,-155],[123,-158],[138,-162]];
  for(const [cx,cz] of glades)for(let j=0;j<13;j++){
    const x=cx+between(-8,8),z=cz+between(-8,8);
    if(!nearClear(x,z,30)&&trailDistance(x,z)>5)tree(x,z,between(.49,.91),j%5!==0);
  }
  for(const [x,z,scale,pine] of [[22,-55,.64,false],[18,-58,.46,true],[26,-61,.74,false],
    [35,-56,.54,true],[37,-58,.60,false],[39,-60,.44,true],[12,-40,.36,false],[47,-59,.58,false],[49,-61,.40,true],[48,-64,.66,true]])tree(x,z,scale,pine);
  const total=low?340:525;
  for(let k=0,count=0;k<total*8&&count<total;k++){
    const x=between(-263,265),z=between(-261,246),y=heightAt(x,z);
    if(y<2.2||y>57||nearClear(x,z,26)||trailDistance(x,z)<4.0||(z>40&&z<106&&Math.abs(x)<32))continue;
    if(noise(x*.025+8,z*.029)<.40&&rng()<.84)continue;
    tree(x,z,between(.60,1.30),y>24||noise(x*.017,z*.020+6)>.68);count++;
  }
  for(let i=0;i<(low?260:390);i++){
    const x=between(-211,211),z=between(-211,210),y=heightAt(x,z);
    if(y<-.7||y>58||nearClear(x,z,23)||trailDistance(x,z)<2.5||Math.hypot(x,z-86)<6)continue;
    const size=between(.40,1.95);
    for(let j=0;j<3;j++){const xx=x+between(-1,1)*size,zz=z+between(-1,1)*size,r=size*(1-j*.23),by=heightAt(xx,zz);
      rocks.push(transform(xx,by+.22*r,zz,r*1.5,r*1.35,r,between(0,6.28),between(-.11,.11)));
      if(r>.9)obstacles.push({x:xx,z:zz,r:r*.98,y:by,height:r*.88});
    }
  }
  const flowerBeds=[[-5,83],[5,81],[-8,73],[9,70],[-22,58],[-53,39],[35,58],[55,19],[93,-27],[-116,-88]];
  for(const [cx,cz] of flowerBeds)for(let j=0;j<(low?13:24);j++){
    const x=cx+between(-4.2,4.2),z=cz+between(-3,3),y=heightAt(x,z),s=between(.46,1.10);
    if(y>.4&&trailDistance(x,z)>1.3)plants.push(transform(x,y-.04,z,s,s,s,between(0,6.28)));
  }
  function batch(geometry,items,material=canopyMat){
    const mesh=new T.InstancedMesh(geometry,material,items.length);
    items.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));mesh.computeBoundingSphere();mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return mesh;
  }
  batch(mossyStone(),rocks);batch(flowerSpire(),plants);
  const leafy=leafMaterial(foliage),groves=[];
  for(const {kind,variant,items} of treeTypes.values()){
    const near=groveGeometry(kind,variant),far=groveGeometry(kind,variant,true);
    const placement=items.map(item=>item.matrix);
    const levels=[near,far].map(level=>[batch(level.wood,placement),batch(level.leaves,placement,leafy)]);
    groves.push({items,levels});
  }
  let oldX=Infinity,oldZ=Infinity;
  function updateTrees(x,z){
    if((x-oldX)**2+(z-oldZ)**2<36)return;
    oldX=x;oldZ=z;
    for(const {items,levels} of groves){
      const counts=[0,0];
      for(const item of items){
        const distance=(x-item.x)**2+(z-item.z)**2;
        const index=distance<(low?39:63)**2?0:1;
        for(const mesh of levels[index])mesh.setMatrixAt(counts[index],item.matrix);
        counts[index]++;
      }
      for(let i=0;i<2;i++)for(const mesh of levels[i]){
        mesh.count=counts[i];mesh.visible=counts[i]>0;mesh.instanceMatrix.needsUpdate=true;
      }
    }
  }
  updateTrees(0,86);
  // Soft contact under each crown grounds the trees even with mobile shadows disabled.
  const shadeGeometry=new T.PlaneGeometry(1,1);shadeGeometry.rotateX(-Math.PI/2);
  const shadeMat=new T.ShaderMaterial({transparent:true,depthWrite:false,
    vertexShader:`varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 st;void main(){float r=length(st-.5)*2.;gl_FragColor=vec4(.045,.115,.084,(1.-smoothstep(.16,1.,r))*.25);}`});
  const shade=new T.InstancedMesh(shadeGeometry,shadeMat,contact.length);
  contact.forEach(([x,y,z,r],i)=>{
    tmp.position.set(x,y+.08,z);
    const n=new T.Vector3(heightAt(x-1,z)-heightAt(x+1,z),2,heightAt(x,z-1)-heightAt(x,z+1)).normalize();
    tmp.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),n);
    tmp.scale.set(r*2.6,1,r*2.2);tmp.updateMatrix();shade.setMatrixAt(i,tmp.matrix);
  });
  shade.renderOrder=1;shade.computeBoundingSphere();group.add(shade);
  return {contact,updateTrees};
}
function addMeadowStones(group) {
  const tmp=new T.Object3D(),tint=new T.Color(),pieces=[];
  for(const [ax,az,dx,dz] of segments){
    const span=Math.hypot(dx,dz),count=Math.ceil(span*1.2);
    for(let i=0;i<count;i++){
      const t=(i+hash(i+ax,az))/count,side=hash(ax,az+i)<.5?-1:1;
      const offset=side*(1.45+hash(i+ax,az+3)*.86);
      const x=ax+t*dx-dz/span*offset,z=az+t*dz+dx/span*offset;
      const size=.047+.16*hash(ax+i,az+1);
      pieces.push([x,heightAt(x,z)+.014,z,size*1.4,size*.53,size,hash(i,ax)*6.28,0xad8f83]);
    }
  }
  for(let i=0;i<80;i++){
    const x=hash(i,420)*235-119,z=hash(i,217)*218-127,dist=trailDistance(x,z);
    if(dist<3.6||dist>19||heightAt(x,z)<1.8)continue;
    for(let k=0;k<4;k++){
      const xx=x+k*.41,zz=z+Math.sin(i+k*.88)*.57;
      const r=k===0?.36+hash(i,94)*.51:.08+hash(k+i,54)*.25;
      pieces.push([xx,heightAt(xx,zz)-r*.14,zz,r*1.4,r*.82,r,hash(k,i)*6.28,
        k===0?0x807c8c:k===1?0x879180:0x928894]);
    }
  }
  // Low stone outcrops follow the existing coast, embedded in its steepest faces.
  for(let i=0;i<1800;i++){
    const x=4+hash(i,64)*59,z=-86+hash(i,88)*50;
    const y=heightAt(x,z),sx=(heightAt(x+.6,z)-heightAt(x-.6,z))/1.2;
    const sz=(heightAt(x,z+.6)-heightAt(x,z-.6))/1.2;
    if(y<.3||Math.hypot(sx,sz)<.94||trailDistance(x,z)<4)continue;
    const width=.65+hash(i,37)*1.5,depth=.4+hash(i,55)*.57;
    pieces.push([x,y-.25,z,width,depth*.86,depth,Math.atan2(sx,sz),i%4===0?0x968494:i%4===1?0x665e78:0x777085]);
  }
  const geo=new T.DodecahedronGeometry(1);
  const mesh=new T.InstancedMesh(geo,new T.MeshLambertMaterial({flatShading:true}),pieces.length);
  pieces.forEach(([x,y,z,sx,sy,sz,angle,color],i)=>{
    tmp.position.set(x,y,z);tmp.scale.set(sx,sy,sz);tmp.rotation.set(0,angle,(hash(i,6)-.5)*.24);
    tmp.updateMatrix();mesh.setMatrixAt(i,tmp.matrix);mesh.setColorAt(i,tint.setHex(color).multiplyScalar(.8+hash(i,32)*.34));
  });
  mesh.computeBoundingSphere();mesh.receiveShadow=true;group.add(mesh);
}
function plantGeometry(flowers) {
  const pos=[],colors=[],geo=new T.InstancedBufferGeometry();
  const colorValue=new T.Color();
  function triangle(a,b,c,ca,cb,cc){
    pos.push(...a,...b,...c);
    for(const hex of [ca,cb,cc]){
      colorValue.setHex(hex);colors.push(colorValue.r,colorValue.g,colorValue.b);
    }
  }
  // Scatter connected clusters across a patch. Embedded bases and bent, split tips
  // give each grass clump a silhouette when viewed from the player's low camera.
  for(let i=0;i<(flowers?12:28);i++){
    const angle=i*2.39996,rad=.76*Math.sqrt(hash(i,93));
    const x=Math.cos(angle)*rad,z=Math.sin(angle)*rad;
    const lean=-.6+hash(i,47)*1.3,dx=Math.cos(lean),dz=Math.sin(lean);
    const height=.12+hash(i,71)*.23,half=.016+hash(i,48)*.022;
    const curl=.15+hash(i,43)*.17;
    const a=[x-dz*half,-.008,z+dx*half],b=[x+dz*half,-.008,z-dx*half];
    const mid=[x+dx*curl*.35,height*.7,z+dz*curl*.35];
    const tip=[x+dx*curl,height,z+dz*curl],bend=[mid[0]+dz*half*.56,mid[1],mid[2]-dx*half*.56];
    const shade=i%3===0?0x1f5e48:0x377243,light=i%6===0?0x91b260:0x659347;
    triangle(a,b,mid,0x234e3d,shade,light);
    triangle(b,bend,mid,shade,shade,light);
    triangle(mid,bend,tip,light,shade,light);
  }
  // Broad little clover leaflets break up the fine grain of the blades.
  for(let i=0;i<(flowers?2:3);i++){
    const x=(hash(i,215)-.5)*1.45,z=(hash(i,113)-.5)*1.45,h=.085+hash(i,51)*.07;
    for(let j=0;j<3;j++){
      const a=i*1.8+j*2.094,dx=Math.cos(a),dz=Math.sin(a);
      const base=[x,h,z],tip=[x+dx*.145,h+.035,z+dz*.145];
      const l=[x+dx*.096+dz*.059,h+.027,z+dz*.096-dx*.059];
      const r=[x+dx*.096-dz*.059,h+.031,z+dz*.096+dx*.059];
      triangle(base,l,tip,0x498246,0x659551,0x8baa56);
      triangle(base,tip,r,0x447844,0x85a75a,0x659551);
    }
  }
  if(flowers){
    for(let i=0;i<4;i++){
      const x=(hash(i,16)-.5)*.84,z=(hash(i,81)-.5)*.84,h=.28+hash(i,112)*.31;
      const center=[x+.055,h,z];
      triangle([x-.015,0,z],[x+.015,0,z],center,0x48683f,0x63804c,0x78934f);
      const petals=i===0?0xb7b4ec:0xf0dab1;
      for(let j=0;j<5;j++){
        const a=j*1.2566,b=a+.45,c=a-.45;
        const tip=[center[0]+Math.cos(a)*.107,h+.042,center[2]+Math.sin(a)*.107];
        const side=(t)=>[center[0]+Math.cos(t)*.076,h+.02,center[2]+Math.sin(t)*.076];
        triangle(center,side(b),tip,0xd7a956,petals,petals);
        triangle(center,tip,side(c),0xd7a956,petals,petals);
      }
    }
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return geo;
}
function addGroundCover(group,low,gpu) {
  const cells=low?7:9,perCell=low?72:110,cellSize=9;
  const uniforms={clock:{value:0},fadeFar:{value:cellSize*(cells/2-.36)}};
  // Grass blades share the terrain lighting and its directional shadow map.
  // The software backend evaluates the same instances against its own depth atlas.
  const settings={side:T.DoubleSide,vertexColors:true};
  const mat=gpu?new T.MeshLambertMaterial(settings):new T.MeshBasicMaterial(settings);
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=`attribute vec4 anchor;
      attribute vec2 variation;
      uniform float clock;
      uniform float fadeFar;
      `+shader.vertexShader
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=vec3(0.,1.,0.);')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb*=mix(vec3(.68,.75,.89),vec3(1.14,1.09,1.02),variation.y);')
      .replace('#include <begin_vertex>',`
        float cs=cos(variation.x),sn=sin(variation.x);
        vec3 p=position*anchor.w;p.xz=mat2(cs,-sn,sn,cs)*p.xz;
        p.x+=p.y*p.y*.25*sin(clock*1.35+anchor.x*.41+anchor.z*.22);
        p.y*=1.-smoothstep(fadeFar-7.,fadeFar,distance(cameraPosition.xz,anchor.xz));
        vec3 transformed=anchor.xyz+p;`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n normal *= faceDirection;\n#endif');
  };
  addMeadowStones(group);
  function meshFor(isFlower,count) {
    const geom=plantGeometry(isFlower);
    const o=new T.InstancedBufferAttribute(new Float32Array(count*4),4).setUsage(T.DynamicDrawUsage);
    const v=new T.InstancedBufferAttribute(new Float32Array(count*2),2).setUsage(T.DynamicDrawUsage);
    geom.setAttribute('anchor',o);geom.setAttribute('variation',v);geom.instanceCount=count;
    const mesh=new T.Mesh(geom,mat);mesh.frustumCulled=false;mesh.receiveShadow=true;group.add(mesh);
    return {o,v};
  }
  const g=meshFor(false,cells*cells*perCell),flowerCount=low?6:11,f=meshFor(true,cells*cells*flowerCount);
  const slotKey=new Array(cells*cells);
  const mod=(v,n)=>((v%n)+n)%n;
  function write(type,slot,cx,cz,amount,flower) {
    for(let j=0;j<amount;j++){
      const n=j+(flower?376:129),k=slot*amount+j;
      const columns=flower?3:Math.floor(Math.sqrt(amount)),rows=Math.ceil(amount/columns);
      const x=(cx+(j%columns+hash(cx*913+n*31,cz))/columns)*cellSize;
      const z=(cz+(Math.floor(j/columns)+hash(cx,cz*731+n*43))/rows)*cellSize;
      const h=heightAt(x,z);
      const p=trailDistance(x,z),patch=noise(x*.108+87,z*.104);
      const visible=h>.55&&h<60&&p>1.63+hash(n,38)*.58&&(!flower||patch>.44);
      const s=visible?(flower?.78:.85)+hash(n+cx,cz+22)*(flower?.58:.83):0;
      type.o.setXYZW(k,x,h-.032,z,s);
      type.v.setXY(k,(noise(x*.11,z*.12)*4.6+.53*hash(cx+n*9,cz)),meadowSun(x,z)*.85+.15*hash(cx,cz+n*8));
    }
  }
  let lastCx=Infinity,lastCz=Infinity;
  function update(time,x,z) {
    uniforms.clock.value=time;
    const cx=Math.floor(x/cellSize),cz=Math.floor(z/cellSize);
    if(lastCx===cx&&lastCz===cz) return;
    const half=Math.floor(cells/2);
    for(let j=cz-half;j<=cz+half;j++)for(let i=cx-half;i<=cx+half;i++){
      const slot=mod(j,cells)*cells+mod(i,cells),key=i+','+j;
      if(slotKey[slot]===key)continue;
      write(g,slot,i,j,perCell,false);write(f,slot,i,j,flowerCount,true);slotKey[slot]=key;
    }
    for(const a of [g.o,g.v,f.o,f.v])a.needsUpdate=true;
    lastCx=cx;lastCz=cz;
  }
  return {update};
}
function addBirds(group) {
  const geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute([0,0,.3,-.48,.18,0,-1.1,.05,.28,0,0,.3,1.1,.05,.28,.48,.18,0],3));
  const mat=new T.MeshBasicMaterial({color:0x738d91,side:T.DoubleSide,fog:true});
  const count=12,flock=new T.InstancedMesh(geom,mat,count);flock.frustumCulled=false;group.add(flock);
  const d=new T.Object3D();
  return time=>{
    for(let i=0;i<count;i++){
      const t=time*.040+i*.10;
      d.position.set(-28+Math.cos(t)*31+(i%3)*2.4,31+i*.48+Math.sin(t*2+i)*.55,-39+Math.sin(t)*17+Math.floor(i/3)*2.2);
      d.rotation.set(0,-t+.4,Math.cos(t)*.14);d.scale.set(.72,.49+Math.sin(time*3.6+i)*.48,.75);
      d.updateMatrix();flock.setMatrixAt(i,d.matrix);
    }flock.instanceMatrix.needsUpdate=true;
  };
}
export function loadLandscapeTextures() {
  const loader=new T.TextureLoader();
  return Promise.all(['vale-sky.webp','meadow-atlas.webp','foliage-atlas.webp'].map(name=>
    loader.loadAsync(new URL(name,import.meta.url).href)));
}

export function createLandscape(scene,lowFX,gpu,[skyTexture,groundTexture,foliage]) {
  const root=new T.Group();root.name='CloudmereLandscape';scene.add(root);
  const priorFog=scene.fog,priorBackground=scene.background;
  scene.background=new T.Color(0x262a48);scene.fog=new T.FogExp2(0x464462,.0050);
  const hemi=new T.HemisphereLight(0xa0a8db,0x62577f,.79);
  const sun=new T.DirectionalLight(0xffecd4,1.46);sun.position.set(-54,38,-22);
  sun.castShadow=gpu;sun.shadow.mapSize.set(1536,1536);Object.assign(sun.shadow.camera,{left:-27,right:27,top:27,bottom:-27,near:1,far:135});sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.035;sun.shadow.bias=-.00025;root.add(sun.target);
  root.add(hemi,sun);
  const sky=addSky(root,skyTexture),ground=groundMaterial(groundTexture),terrain=new T.Mesh(buildTerrain(lowFX),ground.mat);
  terrain.name='valleyTerrain';terrain.receiveShadow=true;root.add(terrain);
  const lakeMesh=addLake(root,lowFX),lake=lakeMesh.material.uniforms,obstacles=[];
  foliage.colorSpace=T.SRGBColorSpace;foliage.flipY=false;foliage.anisotropy=4;
  const trees=addScenery(root,lowFX,obstacles,foliage),sanctuary=addTideSanctuary(root,heightAt,obstacles,lowFX);
  const whales=addSkyWhales(root),coast=addSingingCoast(root,heightAt,obstacles);
  const lightRegion=regionLight(scene,root,sky.uniforms,hemi,sun,sites[1],sites[2]);
  const mirror=gpu?createLakeMirror(scene,lakeMesh):null;
  // Low-frequency crown shadows anchor the vegetation in both renderers.
  const grid=new Map(),cell=16;
  for(const tree of trees.contact){
    const [x,,z,r]=tree,cx=Math.floor((x+1.5)/cell),cz=Math.floor((z+1.1)/cell);
    for(let j=cz-1;j<=cz+1;j++)for(let i=cx-1;i<=cx+1;i++){
      const key=i+','+j;if(!grid.has(key))grid.set(key,[]);grid.get(key).push([x+1.5,z+1.1,r]);
    }
  }
  const pos=terrain.geometry.attributes.position,col=terrain.geometry.attributes.color;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i),near=grid.get(Math.floor(x/cell)+','+Math.floor(z/cell));
    let occ=0;if(near)for(const [cx,cz,r] of near){const d=((x-cx)/1.22)**2+((z-cz)/.92)**2;occ=Math.max(occ,1-smooth(r*r*.09,r*r*3.8,d))}
    const pool=meadowSun(x,z);
    const lightPatch=.68+.47*pool;
    col.setXYZ(i,col.getX(i)*(1-occ*.52)*lightPatch*(.93+.12*pool),col.getY(i)*(1-occ*.38)*lightPatch,col.getZ(i)*(1-occ*.22)*(.87+.18*pool));
  }
  addGardenHamlets(root,heightAt);
  addStoneBorders(root,heightAt,trailDistance);
  plantCoast(root,heightAt,obstacles,foliage);
  const garden=plantLanternGarden(root,heightAt,trails);garden(0);
  const mill=valleyDetails(root,heightAt,obstacles);
  const cover=addGroundCover(root,lowFX,gpu),birds=addBirds(root);cover.update(0,0,86);birds(0);
  return {obstacles,mirror,
    update(time,playerX,playerZ){trees.updateTrees(playerX,playerZ);lightRegion(playerX,playerZ);sky.uniforms.time.value=time;lake.time.value=time;cover.update(time,playerX,playerZ);birds(time);garden(time);mill(time);sanctuary(time);whales(time);coast(time);
      const x=Math.round(playerX),z=Math.round(playerZ),y=heightAt(x,z);sun.target.position.set(x,y,z);sun.position.set(x-54,y+38,z-22);},
    dispose(){
      scene.remove(root);scene.fog=priorFog;scene.background=priorBackground;
      const geometries=new Set(),materials=new Set();
      root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material)materials.add(o.material);if(o.isInstancedMesh)o.dispose();});
      geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());ground.texture.dispose();foliage.dispose();sky.texture.dispose();mirror?.dispose();
    }
  };
}
