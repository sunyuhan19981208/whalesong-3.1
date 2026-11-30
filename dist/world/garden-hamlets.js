import * as T from './three.module.min.js';

// A district is one static, vertex-painted mesh plus its illuminated glass.
// Batching by district keeps distant architecture out of the software renderer.
export function addGardenHamlets(root, heightAt) {
  const tau=Math.PI*2;
  const wood=0x574050, honey=0xa4775c, plaster=0xebceab, slate=0x554875;
  const lilacs=[0x746799,0x8574a4,0x675e91,0x75699f,0x61587e];
  const masonry=[0x9f8f9c,0xb4a0ad,0x8a8390,0xbaadb3];
  const plant=[0x588261,0x789653,0x86a166,0x547c5b];
  const box=new T.BoxGeometry(), rock=new T.IcosahedronGeometry(1), blob=new T.IcosahedronGeometry(1,0);
  const cylinder=new T.CylinderGeometry(1,1,1,10), dome=new T.SphereGeometry(1,16,6,0,tau,0,Math.PI/2);
  const ring=new T.TorusGeometry(1,.055,5,26);
  const transform=new T.Object3D(), vertex=new T.Vector3(), color=new T.Color();
  const lit=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  const glow=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  let surfaces,lamps,seed=35821;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pick=choices=>choices[Math.floor(rand()*choices.length)];
  let terrain;
  function tri(a,b,c,tint,bright=false) {
    const batch=bright?lamps:surfaces;
    batch.positions.push(...a,...b,...c);
    color.set(tint).multiplyScalar(.96+.08*rand());
    for(let i=0;i<3;i++)batch.colors.push(color.r,color.g,color.b);
  }
  function quad(a,b,c,d,tint,bright=false){tri(a,b,c,tint,bright);tri(a,c,d,tint,bright);}
  function stamp(g,x,y,z,w,h,d,tint,rx=0,ry=0,rz=0,bright=false) {
    transform.position.set(x,y,z);transform.scale.set(w,h,d);
    transform.rotation.set(rx,ry,rz,'YXZ');transform.updateMatrix();
    const p=g.attributes.position;
    const verts=Array.from({length:p.count},(_,i)=>vertex.fromBufferAttribute(p,i).applyMatrix4(transform.matrix).toArray());
    const ids=g.index?.array;
    for(let i=0;i<(ids?.length??verts.length);i+=3)tri(verts[ids?.[i]??i],verts[ids?.[i+1]??i+1],verts[ids?.[i+2]??i+2],tint,bright);
  }
  function beam(a,b,width,tint,depth=width) {
    const start=new T.Vector3(...a),delta=new T.Vector3(...b).sub(start);
    const mid=delta.clone().multiplyScalar(.5).add(start);
    const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.clone().normalize());
    const rot=new T.Euler().setFromQuaternion(q,'YXZ');
    stamp(box,...mid.toArray(),width,delta.length(),depth,tint,rot.x,rot.y,rot.z);
  }
  function stone(x,y,z,w,h,d){stamp(rock,x,y,z,w,h,d,pick(masonry),rand()*.1,rand()*tau);}
  function bloom(x,y,z,tint){
    for(let k=0;k<5;k++){
      const a=k*tau/5;
      stamp(blob,x+.074*Math.cos(a),y,z+.074*Math.sin(a),.087,.058,.076,tint);
    }
    stamp(blob,x,y+.035,z,.061,.049,.06,0xffcb79);
  }
  function bed(x,y,z,length,tint){
    stamp(box,x,y+.12,z,length,.26,.45,honey);
    stamp(box,x,y+.22,z,length+.12,.08,.5,wood);
    for(let k=0;k<length*6;k++){
      const xx=x+(rand()-.5)*length,zz=z+(rand()-.5)*.32,yy=y+.3+rand()*.12;
      stamp(blob,xx,yy,zz,.20,.14,.16,pick(plant),0,rand()*tau);
      if(k%2===0)bloom(xx,yy+.10,zz,tint);
    }
  }
  function fence(points) {
    points.forEach(([x,z],i)=>{
      const y=terrain(x,z);
      stamp(box,x,y+.56,z,.17,1.20,.17,honey,0,.06,Math.sin(i)*.05);
      stamp(rock,x,y+1.17,z,.143,.14,.143,wood,.05);
      if(!i)return;
      const [px,pz]=points[i-1],py=terrain(px,pz);
      for(const h of [.38,.85])beam([px,py+h,pz],[x,y+h,z],.115,honey,.14);
    });
  }
  function gable(){
    // Bowed ridge, scalloped shingle courses and individual exposed end-grain.
    const yRoof=(u,v)=>6.05-3.30*u+.30*u*u-.22*Math.cos(v*Math.PI*.5)*(1-u)+.11*Math.sin(v*3+.5)*u;
    const point=(s,u,v,lift=0)=>[s*(2.70*u)+.12*(1-u),yRoof(u,v)+lift,2.33*v];
    for(const s of [-1,1]){
      for(let i=0;i<5;i++){
        const u=i/5,end=(i+1)/5;
        quad(point(s,u,-1),point(s,end,-1),point(s,end,1),point(s,u,1),slate);
      }
      for(let row=0;row<8;row++)for(let j=-1;j<10;j++){
        const start=Math.max(-1,-1+(j+row%2*.5)*.2);
        const end=Math.min(1,-1+(j+1+row%2*.5)*.2);
        if(end-start<.01)continue;
        const u=row/8,e=(row+1)/8+.014*rand();
        const corners=[point(s,u,start,.025),point(s,e-.02,start,.047),point(s,e,(start+end)/2,.053),point(s,e-.024,end,.05),point(s,u,end,.025)];
        const dye=pick(lilacs);
        for(let i=1;i<4;i++)tri(corners[0],corners[i],corners[i+1],dye);
      }
      for(const v of [-1,1])for(let j=0;j<4;j++)beam(point(s,j/4,v,.02),point(s,(j+1)/4,v,.02),.14,honey,.15);
    }
    for(let i=0;i<11;i++)beam(point(1,0,-1+2*i/11,.085),point(1,0,-1+2*(i+1)/11,.085),.17,slate);
  }
  function cottage() {
    stamp(box,0,.08,0,4.5,1.80,3.70,0x8e8087);
    stamp(box,0,1.80,0,4.36,2.42,3.60,plaster);
    for(const z of [-1.80,1.80]){
      tri([-2.18,2.95,z],[2.18,2.95,z],[.12,6,z],plaster);
      for(const x of [-2.04,2.04])beam([x,.50,z],[x*1.04,3.14,z],.21,wood);
      for(const y of [.58,2.94])beam([-2.2,y,z],[2.2,y,z],.15,wood);
      beam([0,3.02,z],[.09,5.69,z],.16,wood);
      for(const side of [-1,1])beam([side*1.75,3.0,z],[side*.45,4.48,z],.125,honey);
    }
    gable();
    for(let j=0;j<5;j++)for(let k=0;k<5;k++){
      if((k+j)%3!==0)continue;
      stamp(rock,-1.9+k*.83,.35+j*.49,1.813,.30,.10,.045,0xb2aa9b);
    }
    // Arched double door, recessed jamb, and half-circle transom.
    for(let i=0;i<7;i++){
      const x=-.96+i*.145,top=1.65+Math.sqrt(Math.max(0,.54**2-(x+.52)**2));
      stamp(box,x,top*.5,1.84,.14,top,.14,i%3===1?0x967454:0x7a5c4b);
    }
    const cx=-.53,cy=1.62;
    for(let k=0;k<9;k++){
      const a=k*Math.PI/9,b=(k+1)*Math.PI/9;
      const point=(r,t)=>[cx+r*Math.cos(t),cy+r*Math.sin(t),1.952];
      quad(point(.53,a),point(.68,a),point(.68,b),point(.53,b),pick(masonry));
    }
    for(const side of [-1,1])stamp(box,cx+side*.595,.8,1.92,.14,1.64,.17,wood);
    stamp(blob,-.19,1.04,1.97,.065,.062,.062,0xe9b979);
    for(const [x,y,r] of [[1.22,1.89,.54],[.08,4.17,.43],[-1.61,1.86,.30]]){
      stamp(cylinder,x,y,1.86,r*1.13,.13,r*1.13,wood,Math.PI/2);
      stamp(cylinder,x,y,1.94,r,.065,r,0xffcb79,Math.PI/2,0,0,true);
      for(const angle of [0,Math.PI/2])stamp(box,x,y,1.991,.063,2*r,.048,wood,0,0,angle);
    }
    for(const side of [-1,1]){
      const wall=side*2.20;
      for(const z of [-1.62,.04,1.62])beam([wall,.55,z],[wall,3.02,z+.04],.12,wood);
      for(const y of [.59,2.92])beam([wall,y,-1.80],[wall,y,1.8],.14,wood);
      for(const z of [-.82,.86]){
        stamp(box,wall,1.85,z,.11,.97,.84,wood);
        stamp(box,wall+side*.072,1.85,z,.05,.78,.67,0xffc574,0,0,0,true);
        stamp(box,wall+side*.109,1.85,z,.045,.78,.054,honey);
        stamp(box,wall+side*.109,1.87,z,.045,.063,.68,honey);
        stamp(box,wall+side*.10,1.30,z,.26,.13,1.03,honey);
      }
    }
    bed(1.15,1.01,2.02,1.51,0xe1a7dc);
    for(let j=0;j<7;j++) {
      stamp(box,1.29+j*.015,3.94+j*.33,-.94,.65,.33,.62,j%3?0x987d83:0xb2928b,0,j*.011);
      stamp(box,1.33+j*.015,4.01+j*.33,-.62,.32,.14,.05,0xc8a79b);
    }
    stamp(box,1.40,6.15,-.94,.84,.21,.81,0x776878);
    for(let n=0;n<5;n++){
      const z=2.08+.53*n,x=cx+.17*n+.09*Math.sin(n);
      stone(x,terrain(x,z)+.038,z,.53-.032*n,.13,.32);
    }
    fence([[-3.49,2.64],[-3.73,.57],[-3.85,-1.41]]);
    fence([[2.96,2.72],[3.73,1.12],[3.88,-.86]]);
    // Leaning trellis carries roses up the gable and under the eave.
    for(let n=0;n<3;n++)beam([-2.07+n*.26,.61,1.98],[-2.26+n*.26,2.86,1.98],.047,honey);
    for(let n=0;n<4;n++)beam([-2.2,1.10+n*.43,1.98],[-1.53,1.10+n*.43,1.98],.043,wood);
    for(let n=0;n<30;n++){
      const t=n/29,x=-1.95+.35*Math.sin(t*6.6),y=.64+2.29*t;
      stamp(blob,x,y,2.04,.15+rand()*.1,.14,.12,pick(plant),.2,rand()*tau);
      if(n%4===0)bloom(x,y+.075,2.12,0xd690c4);
    }
    // Bucket well with windlass and slate hood.
    const wx=-3.68,wz=1.66,wy=terrain(wx,wz);
    for(let j=0;j<3;j++)for(let k=0;k<9;k++){
      const a=(k+j*.5)*tau/9;
      stamp(box,wx+.65*Math.sin(a),wy+.15+j*.23,wz+.65*Math.cos(a),.48,.26,.24,pick(masonry),0,a);
    }
    stamp(cylinder,wx,wy+.32,wz,.57,.04,.57,0x518a8d);
    for(const s of [-1,1])stamp(box,wx+s*.71,wy+1.18,wz,.13,2.36,.14,honey,0,0,s*.045);
    beam([wx-.8,wy+1.49,wz],[wx+.8,wy+1.49,wz],.16,wood);
    beam([wx+.11,wy+.46,wz],[wx+.11,wy+1.5,wz],.023,honey);
    for(const s of [-1,1])stamp(box,wx+s*.48,wy+2.23,wz,1.18,.14,1.47,slate,0,0,-s*.43);
  }
  function observatory() {
    // The open astronomical pavilion has a weathered sandstone drum and a brass
    // armillary with three axes. The regional quest monument retains its own spot.
    for(const [r,h,y,tint] of [[2.8,.32,.12,0x9c8680],[2.53,.27,.40,0xc9a883],[2.19,.34,.68,0xc1a48c],[1.86,2.60,2.10,0xcda982],[2.00,.20,3.43,0xa67561]])
      stamp(cylinder,0,y,0,r,h,r,tint);
    for(let k=0;k<8;k++){
      const a=k*tau/8,x=1.84*Math.sin(a),z=1.84*Math.cos(a);
      stamp(box,x,2.00,z,.18,2.45,.14,0x9a7460,0,a);
      const b=a+.30;
      stamp(box,1.79*Math.sin(b),2.15,1.79*Math.cos(b),.48,.98,.08,wood,0,b);
      stamp(box,1.84*Math.sin(b),2.15,1.84*Math.cos(b),.35,.76,.08,0xffc776,0,b,0,true);
    }
    stamp(dome,0,3.58,0,1.98,.68,1.98,0x799499);
    stamp(cylinder,0,4.51,0,.34,.72,.34,0xbd936e);
    for(const [rx,ry,rz,r] of [[.75,0,.27,1.72],[-.24,.44,.61,1.64],[.13,-.68,-.50,1.60],[1.39,0,0,1.36]])
      stamp(ring,0,6.15,0,r,r,r,0xe5b76c,rx,ry,rz);
    stamp(blob,0,6.15,0,.42,.42,.42,0xffd589,0,0,0,true);
    for(let i=0;i<3;i++)stone(.10,terrain(0,2.8+i*.67)+.075,2.8+i*.67,.85,.17,.46);
    bed(-2.75,terrain(-2.75,.8),.8,1.95,0xe3a55e);
    fence([[2.8,-1.6],[3.23,.44],[3.5,2.47]]);
  }
  function grotto() {
    // Weathered stone crescent pavilion among a small family of hexagonal crystals.
    for(let n=0;n<5;n++){
      const a=-1.9+n*.72,x=2.1*Math.cos(a),z=2.1*Math.sin(a),y=terrain(x,z);
      stamp(cylinder,x,y+.22,z,.54,.52,.54,0x9c91a0);
      stamp(cylinder,x,y+1.32,z,.36,1.88,.36,0xa8a1b1);
      stamp(cylinder,x,y+2.39,z,.52,.30,.52,0xc5b2c3);
      if(n<4){
        const b=a+.72,xx=2.1*Math.cos(b),zz=2.1*Math.sin(b);
        beam([x,y+2.48,z],[xx,terrain(xx,zz)+2.48,zz],.28,0x9b829e,.48);
      }
    }
    const crystals=[[-.56,.2,2.15,.54,.14],[.28,-.30,3.47,.72,-.11],[.81,.12,2.24,.46,-.35],[-1.04,.43,1.26,.32,.35],[1.12,.71,1.08,.27,-.28]];
    for(const [x,z,h,r,lean] of crystals){
      const y=terrain(x,z)-.13,want=(k,s,t)=>[x+Math.cos(k*tau/6+.32)*s+lean*t,y+t*h,z+Math.sin(k*tau/6+.32)*s];
      for(let k=0;k<6;k++){
        const dye=['#9d85ba','#c7a6d5','#9470b0','#d6bce2','#967bb2','#b394c5'][k];
        quad(want(k,r*.72,0),want(k+1,r*.72,0),want(k+1,r,.75),want(k,r,.75),dye);
        tri(want(k,r,.75),want(k+1,r,.75),want(k,0,1),dye);
      }
    }
    bed(-.6,terrain(-.6,1.9),1.9,2.0,0xd9afdf);
  }
  function district(name,x,z,angle,scale,build,foundationLift=0){
    const node=new T.Group();node.name=name;
    const base=heightAt(x,z)+foundationLift,s=Math.sin(angle),c=Math.cos(angle);
    node.position.set(x,base,z);node.rotation.y=angle;node.scale.setScalar(scale);
    terrain=(a,b)=>(heightAt(x+(a*c+b*s)*scale,z+(-a*s+b*c)*scale)-base)/scale;
    surfaces={positions:[],colors:[]};lamps={positions:[],colors:[]};build();
    for(const [batch,mat] of [[surfaces,lit],[lamps,glow]]){
      if(!batch.positions.length)continue;
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(batch.positions,3));
      geo.setAttribute('color',new T.Float32BufferAttribute(batch.colors,3));
      geo.computeVertexNormals();geo.computeBoundingSphere();
      const mesh=new T.Mesh(geo,mat);mesh.castShadow=mesh.receiveShadow=mat===lit;node.add(mesh);
    }
    root.add(node);
  }
  district('萤窗园舍',6.9,74.4,-.85,1.12,cottage,.8);
  district('金环观星亭',86,-56,.22,1.20,observatory);
  district('月石星庭',-109,-93,.48,1.37,grotto);
}
