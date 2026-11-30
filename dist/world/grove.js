import * as T from './three.module.min.js';

const TAU = Math.PI * 2;
const mix = (a,b,t) => a+(b-a)*t;
const color = h => new T.Color(h);
const v = (x,y,z) => new T.Vector3(x,y,z);
function randomStream(seed){
  return () => {seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
}
const groves={
  alder: [0x34554e,0x62976e,0xacbd78,0xc2d77e],
  birch: [0x527b62,0x92ac72,0xd3cd85,0xe0ed9d],
  gold: [0x765d40,0xc08e46,0xeeb456,0xffde89],
  lilac: [0x6d577f,0xb98da7,0xe9b6c8,0xffdae1],
  fir: [0x354e54,0x508574,0x90b49a,0xa5c49b],
};

// Position, continuous normals and painted vertex colors are shared by WebGL and the CPU renderer.
class PaintedGeometry {
  constructor(){this.points=[];this.colors=[];this.normals=[];this.indices=[];}
  point(p,c,n){const i=this.points.length/3;this.points.push(p.x,p.y,p.z);this.colors.push(c.r,c.g,c.b);this.normals.push(n.x,n.y,n.z);return i;}
  tri(a,b,c){this.indices.push(a,b,c);}
  quad(a,b,c,d){this.indices.push(a,b,d,b,c,d);}
  finish(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.points,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));g.setIndex(this.indices);g.computeBoundingSphere();return g;
  }
}
const up=v(0,1,0);
function bark(mesh,points,radii,rng,birch,segments=8){
  const light=color(birch?0xbca48a:0x997361),shade=color(birch?0x675d60:0x473d43);
  const depth=Array.from({length:segments},()=>.80+.27*rng());
  let prev=[];
  for(let j=0;j<points.length;j++){
    const axis=points[Math.min(j+1,points.length-1)].clone().sub(points[Math.max(j-1,0)]).normalize();
    const first=v(0,0,1).cross(axis).normalize(),second=axis.clone().cross(first).normalize();
    const ring=[];
    for(let i=0;i<segments;i++){
      const angle=TAU*i/segments,dir=first.clone().multiplyScalar(Math.cos(angle)).addScaledVector(second,Math.sin(angle));
      const p=points[j].clone().addScaledVector(dir,radii[j]*depth[i]);
      const t=(Math.sin(angle+1.12+j*.20)*.26+.32+j/(points.length-1)*.28+.10*rng());
      ring.push(mesh.point(p,shade.clone().lerp(light,t),dir));
    }
    if(j) for(let i=0;i<segments;i++){const a=(i+1)%segments;mesh.quad(prev[i],prev[a],ring[a],ring[i]);}
    prev=ring;
  }
}
function lance(mesh,base,tip,wing,n,rootColor,tipColor){
  const center=base.clone().lerp(tip,.47),ridge=center.clone().addScaledVector(n,wing.length()*.40);
  const mid=rootColor.clone().lerp(tipColor,.57);
  const a=mesh.point(base,rootColor,n),b=mesh.point(center.clone().add(wing),mid,n),c=mesh.point(tip,tipColor,n);
  const d=mesh.point(center.clone().sub(wing),mid.clone().multiplyScalar(.80),n),e=mesh.point(ridge,mid.clone().multiplyScalar(1.08),n);
  mesh.tri(a,e,b);mesh.tri(b,e,c);mesh.tri(c,e,d);mesh.tri(d,e,a);
}
// A cluster consists of several bent two-sided sprays around a woody fork.
// The spaces between forks remain open to the sky; each individual spray
// carries the existing hand-painted alpha cutout of a leafy branch.
function leafPatch(mesh,base,angle,length,width,rise,sag,kind,pigment){
  const pine=kind==='fir',axis=v(Math.cos(angle),0,Math.sin(angle));
  const cross=v(-axis.z,0,axis.x);
  const positions=mesh.positions,indices=mesh.indices;
  const first=positions.length/3;
  for(let j=0;j<3;j++){
    const u=j*.5,arc=Math.sin(u*Math.PI);
    const center=base.clone().addScaledVector(axis,u*length);
    center.y+=u*rise+arc*sag;
    const span=width*(.79+.21*arc);
    for(let k=0;k<3;k++){
      const side=k-1,p=center.clone().addScaledVector(cross,span*side);
      p.y+=.16*arc*span-.19*span*Math.abs(side)+side*.12*span;
      positions.push(p.x,p.y,p.z);
      const norm=v(axis.x*(sag*(2*u-1)-rise)/length+cross.x*side*.24,1,axis.z*(sag*(2*u-1)-rise)/length+cross.z*side*.24).normalize();
      mesh.normals.push(...norm.toArray());
      // The woody base of each atlas spray sits at the right-hand edge.
      mesh.uv.push((pine?.505:.005)+(1-u)*.489,.003+k*.245);
      const c=pigment.clone().multiplyScalar((.68+.32*u)*(1-side*.048));
      mesh.colors.push(c.r,c.g,c.b);
    }
  }
  for(let j=0;j<2;j++)for(let k=0;k<2;k++){
    const a=first+j*3+k;
    indices.push(a,a+1,a+3,a+3,a+1,a+4);
  }
}

function ferns(mesh,center,scale,rng){
  const shade=color(0x23594c),green=color(0x648e4d),tip=color(0x99b969);
  for(let k=0;k<6;k++){
    const a=k*TAU/6+rng()*.35,radial=v(Math.cos(a),0,Math.sin(a)),cross=v(-radial.z,0,radial.x);
    const reach=scale*(.54+.45*rng());
    const stem=t=>center.clone().addScaledVector(radial,reach*t).addScaledVector(up,reach*(.84*Math.sin(t*1.85)+.075*t));
    const start=stem(0),end=stem(1),mid=stem(.50);
    lance(mesh,start,mid,cross.clone().multiplyScalar(scale*.018),up,shade,green);
    lance(mesh,mid,end,cross.clone().multiplyScalar(scale*.014),up,green,tip);
    for(let j=1;j<=5;j++){
      const t=j/6,p=stem(t),w=reach*.21*Math.sin(t*2.68);
      for(const side of [-1,1]){
        const bladeTip=p.clone().addScaledVector(cross,w*side).addScaledVector(radial,w*.74).addScaledVector(up,w*.29);
        const bladeMid=p.clone().lerp(bladeTip,.46).addScaledVector(radial,-w*.22);
        const n=mesh.point(p,shade,up),m=mesh.point(bladeMid,green,up),l=mesh.point(bladeTip,tip,up);
        mesh.tri(n,m,l);
      }
    }
  }
}

// Small leaves overlap around the perimeter of each shrub. The darker inside is
// a folded, irregular surface rather than a collection of ellipsoids.
function leafyMass(mesh,center,rx,ry,rz,palette,rng,rim=true,sides=9){
  const layers=4;
  const bump=Array.from({length:sides},()=>.78+.36*rng());
  let last=[];
  for(let j=0;j<layers;j++){
    const ring=[],level=[-.58,-.22,.30,.72][j],radius=[.58,1,.91,.49][j];
    for(let k=0;k<sides;k++){
      const a=TAU*k/sides+.17*(j%2),dx=Math.cos(a),dz=Math.sin(a);
      const undulation=radius*bump[k]*(.93+.11*rng());
      const normal=v(dx*(1-.18*j),-.2+j*.36,dz*(1-.18*j)).normalize();
      const p=center.clone().add(v(dx*rx*undulation,(level+(rng()-.5)*.22)*ry,dz*rz*undulation));
      const tint=palette[0].clone().lerp(palette[1],.10+j*.22+.13*rng());
      ring.push(mesh.point(p,tint,normal));
    }
    if(j)for(let k=0;k<sides;k++){const next=(k+1)%sides;mesh.quad(last[k],ring[k],ring[next],last[next]);}
    last=ring;
  }
  const top=mesh.point(center.clone().add(v(-.11*rx,.89*ry,.09*rz)),palette[1],up);
  for(let k=0;k<sides;k++)mesh.tri(last[k],top,last[(k+1)%sides]);
  if(!rim)return;
  // Small folded blades catch light along the edge of the mass.
  for(let k=0;k<37;k++){
    const a=k*2.399+.30*rng(),h=-.27+.96*rng(),r=Math.sqrt(1-(h+.1)**2);
    const base=center.clone().add(v(Math.cos(a)*rx*r*.95,h*ry,Math.sin(a)*rz*r*.95));
    const tip=base.clone().add(v(Math.cos(a)*rx*.24,ry*(.13+.19*rng()),Math.sin(a)*rz*.24));
    const wings=v(-Math.sin(a)*rx*.13,.02,Math.cos(a)*rz*.13),n=v(Math.cos(a),.72,Math.sin(a)).normalize();
    lance(mesh,base,tip,wings,n,palette[0].clone().lerp(palette[1],.63),palette[2]);
  }
}

export function bayShrub(variant,far=false){
  const rng=randomStream(728541+variant*197),mesh=new PaintedGeometry();
  const palette=(variant%2?[0x264b40,0x55844c,0x8cb769]:[0x294f40,0x638b4d,0xa8c270]).map(color);
  for(let j=0;j<(far?4:6);j++){
    const a=j*2.399+.3*rng(),r=.30+.61*rng();
    const w=.56+rng()*.45;
    leafyMass(mesh,v(Math.cos(a)*r,.55+.30*rng(),Math.sin(a)*r),w,w*(.87+rng()*.28),w*.88,palette,rng,!far,far?6:9);
  }
  for(let j=0;!far&&j<4;j++){
    const a=j*2.399+variant;
    ferns(mesh,v(Math.cos(a)*1.26,-.04,Math.sin(a)*1.26),.62+rng()*.36,rng);
  }
  const geometry=mesh.finish();
  if(!far){
    const distant=bayShrub(variant,true);
    geometry.userData.distant=distant;
    geometry.addEventListener('dispose',()=>distant.dispose());
  }
  return geometry;
}

function leafGeometry(data) {
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(data.positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(data.colors,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(data.normals,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(data.uv,2));
  geo.setIndex(data.indices);geo.computeBoundingSphere();
  return geo;
}

export function groveGeometry(kind,variant,far=false){
  const rng=randomStream(38961+variant*13931+Object.keys(groves).indexOf(kind)*1439);
  const wood=new PaintedGeometry(),leaves={positions:[],colors:[],uv:[],normals:[],indices:[]};
  const fir=kind==='fir',birch=kind==='birch',bend=(variant?.71:-.58);
  const light=color({alder:0xa1cb9b,birch:0xdce7b0,gold:0xffc67c,lilac:0xeab9cc,fir:0x8dc9b0}[kind]);
  const shadow=color({alder:0x506e72,birch:0x648e78,gold:0xa08d74,lilac:0x9985a3,fir:0x446e69}[kind]);
  const spine=[v(0,-.24,0),v(-bend*.25,.80,.06),v(bend*.12,2.05,-.20),v(bend*.89,3.56,-.03),v(bend*.44,4.98,.31),v(bend*1.21,6.24,.23),v(bend*1.35,7.54,.36)];
  bark(wood,spine,[.62,.42,.34,.29,.20,.13,.045],rng,birch,far?5:8);
  if(!far){
    for(let j=0;j<5;j++){
      const a=j*2.399+variant,r=v(Math.cos(a),0,Math.sin(a));
      bark(wood,[spine[1].clone().multiplyScalar(.9),r.clone().multiplyScalar(.50).addScaledVector(up,.18),r.clone().multiplyScalar(1.09).addScaledVector(up,-.10)],[.25,.19,.04],rng,birch,5);
    }
    for(let j=0;j<3;j++){
      const a=rng()*TAU,r=.42+rng()*.68;
      ferns(wood,v(Math.cos(a)*r,-.06,Math.sin(a)*r),.52+rng()*.44,rng);
    }
  }
  const coreTones=[shadow.clone().multiplyScalar(.30),light.clone().multiplyScalar(.27),light.clone().multiplyScalar(.42)];
  const branchCount=far?(fir?7:6):(fir?16:11);
  for(let j=0;j<branchCount;j++){
    const t=j/(branchCount-1),a=j*2.399+variant*.71+rng()*.29;
    const arm=(fir?2.55*(1-.72*t):(1.78+.74*Math.sin(t*Math.PI))*(1-.38*t))*(.87+.30*rng());
    const root=spine[2].clone().lerp(spine[6],fir?.05+t*.92:.12+t*.85);
    const radial=v(Math.cos(a),0,Math.sin(a)),cross=v(-radial.z,0,radial.x);
    const mid=root.clone().addScaledVector(radial,arm*.48).addScaledVector(up,fir?-.13:.37).addScaledVector(cross,.27);
    const end=root.clone().addScaledVector(radial,arm).addScaledVector(up,fir?.08:.89);
    bark(wood,[root,mid,end],[fir?.12:.16,.10,.035],rng,birch,far?4:5);
    const mass=end.clone().addScaledVector(radial,.12).addScaledVector(up,.24);
    const width=fir?.75*(1-.5*t):.84;
    leafyMass(wood,mass,width,width*(fir?.42:.61),width*.83,coreTones,rng,false,far?5:8);
    if(!far){
      for(let k=0;k<4;k++){
        const drape=a+k*1.58;
        const origin=mass.clone().addScaledVector(up,width*.45);
        leafPatch(leaves,origin,drape,width*1.10,width*.83,-width*.94,width*.43,kind,shadow.clone().lerp(light,.18+.18*rng()));
      }
    }
    for(let f=0;f<(far?3:7);f++){
      const phi=a+(f%3-1)*(.92+rng()*.31)+Math.floor(f/3)*.34;
      const pos=mid.clone().lerp(end,.16+.82*rng());
      pos.y+=Math.floor(f/3)*.45-.16+rng()*.32;
      const w=fir?(.50+.37*(1-t)):(.73+rng()*.31),len=(fir?1.75+(.40-.72*t):1.30+.62*rng())*(far?1.15:1);
      const tint=shadow.clone().lerp(light,.21+.39*t+.39*rng());
      leafPatch(leaves,pos,phi,len,w,fir?-.38:.27+rng()*.50,.36+rng()*.35,kind,tint);
    }
  }
  return {wood:wood.finish(),leaves:leafGeometry(leaves)};
}

export function leafMaterial(texture){
  const material=new T.MeshLambertMaterial({map:texture,alphaTest:.40,side:T.DoubleSide,vertexColors:true});
  material.userData.foliage=true;
  return material;
}
export function mossyStone(){
  const mesh=new PaintedGeometry(),rng=randomStream(823666),count=12;
  const outline=Array.from({length:count},()=>.79+.24*rng()),offset=Array.from({length:count},()=>rng()-.5);
  const palette=[0x556764,0x7f8b88,0xabb3a1,0xb5bda3,0x9aaa80].map(color);
  const bands=[[-.69,.68],[-.43,1],[.13,.96],[.37,.84],[.50,.66]],top=mesh.point(v(-.1,.55,.07),palette[4],up);
  let prev=[];
  for(let j=0;j<bands.length;j++){
    const [h,r]=bands[j],ring=[];
    for(let i=0;i<count;i++){
      const a=i*TAU/count+.11*j,dx=Math.cos(a),dz=Math.sin(a),dy=offset[i]*.29;
      const p=v(dx*r*outline[i]-.085*j,h+dy,dz*r*outline[i]+.024*j);
      const n=v(dx,.08+j*.22,dz).normalize(),c=palette[j].clone().multiplyScalar(.88+.18*rng());
      ring.push(mesh.point(p,c,n));
    }
    for(let i=0;j&&i<count;i++)mesh.quad(prev[i],ring[i],ring[(i+1)%count],prev[(i+1)%count]);prev=ring;
  }
  for(let i=0;i<count;i++)mesh.tri(prev[i],top,prev[(i+1)%count]);return mesh.finish();
}

export function flowerSpire(){
  const mesh=new PaintedGeometry(),rng=randomStream(6098);
  const bottom=color(0x355d54),green=color(0x72975c),white=color(0xfff6ec),lilac=color(0xa1a2ed),purple=color(0x6865b3);
  for(let s=0;s<3;s++){
    const a=s*2.399,dx=Math.cos(a),dz=Math.sin(a),h=.73+rng()*.49,offset=.20+s*.06;
    const base=v(dx*offset,0,dz*offset),tip=base.clone().add(v(dx*.14,h,dz*.14));
    const n=v(dx,.52,dz).normalize();
    lance(mesh,base,tip,v(-dz*.018,0,dx*.018),n,bottom,green);
    for(let i=0;i<4;i++){
      const dir=a+i*2.39,x=Math.cos(dir),z=Math.sin(dir),l=.21+.06*rng(),start=base.clone().lerp(tip,.11+.07*i);
      lance(mesh,start,start.clone().add(v(x*l,l*.50,z*l)),v(-z*l*.22,.02,x*l*.22),up,bottom,green);
    }
    // Nodding bell-shaped florets taper along the stalk, each with an open light rim.
    for(let i=0;i<8;i++){
      const t=.43+.068*i,start=base.clone().lerp(tip,t),dir=a+i*2.39,xx=Math.cos(dir),zz=Math.sin(dir),sz=(1-t*.68)*.14;
      const root=start.clone().add(v(xx*sz*.48,.03,zz*sz*.48)),d=v(xx*.72,-.70,zz*.72),tang=v(-zz,0,xx),vert=d.clone().cross(tang).normalize();
      const outer=root.clone().addScaledVector(d,sz*.95);const core=mesh.point(root,purple,n),cup=mesh.point(outer,lilac,n),ring=[];
      for(let k=0;k<5;k++){
        const f=TAU*k/5,rad=tang.clone().multiplyScalar(Math.cos(f)).addScaledVector(vert,Math.sin(f));
        ring.push(mesh.point(outer.clone().addScaledVector(rad,sz*.70).addScaledVector(d,.013),white.clone().lerp(lilac,.23+.27*rng()),rad.clone().add(n).normalize()));
      }
      for(let k=0;k<5;k++){const j=(k+1)%5;mesh.tri(core,ring[k],ring[j]);mesh.tri(cup,ring[j],ring[k]);}
    }
  }
  return mesh.finish();
}
