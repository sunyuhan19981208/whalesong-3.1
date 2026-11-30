import * as T from './three.module.min.js';
import {bayShrub} from './grove.js';

// A compact ring of rock with a chipped shoulder, a lichen band and a broken
// upper plane. The ledge follows the shore; the same strata recur in the beds.
function outcrop(variant) {
  const pts=[], rgb=[], sides=7, rolls=[];
  const purple=new T.Color(0x696284), seam=new T.Color(0x37334d);
  const cap=new T.Color(0x9990a9), moss=new T.Color(0x65825b);
  const seed=k=>.5+.5*Math.sin(k*14.67+variant*27.93);
  for(let i=0;i<sides;i++)rolls.push(.76+.30*seed(i));
  function vertex(i,row){
    const k=i%sides, a=k*Math.PI*2/sides+.09*Math.sin(k*3+variant);
    const r=rolls[k]*[.78,1,.94,.66][row];
    return [Math.cos(a)*r+.09*row,[-.70,-.28,.20,.46][row]+.14*(seed(k+3)-.5),Math.sin(a)*r+.035*row];
  }
  const face=(a,b,c,tone)=>{
    pts.push(...a,...b,...c);
    for(let j=0;j<3;j++)rgb.push(tone.r,tone.g,tone.b);
  };
  for(let i=0;i<sides;i++){
    for(let j=0;j<3;j++){
      const a=vertex(i,j), b=vertex(i,j+1), c=vertex(i+1,j+1), d=vertex(i+1,j);
      const color=purple.clone().lerp(j===0?seam:cap,.15+.52*seed(i*3+j));
      if(j===2)color.lerp(moss,.13+.53*seed(i+2));
      face(a,b,c,color);face(a,c,d,color.clone().multiplyScalar(.87+.1*seed(j+i)));
    }
    face(vertex(i,3),[.11,.54,-.04],vertex(i+1,3),cap.clone().lerp(moss,.42+.31*seed(i+6)));
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pts,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.computeVertexNormals();g.computeBoundingSphere();
  return g;
}

// A notched pad with a folded rim. Several sizes form loose rafts just inside the bank.
function lilyPad(){
  const pts=[],colors=[],faces=[];
  const middle=new T.Color(0x507955),rim=new T.Color(0x8baf6b);
  pts.push(.10,.045,.05);colors.push(middle.r,middle.g,middle.b);
  for(let k=0;k<=13;k++){
    const a=.36+k*(Math.PI*2-.46)/13,r=.90+.09*Math.cos(3*a)+.055*Math.sin(6*a);
    pts.push(Math.cos(a)*r,.02+.017*Math.sin(a*3),Math.sin(a)*r*.89);
    const c=middle.clone().lerp(rim,.22+.33*(1+Math.cos(a-.8)));
    colors.push(c.r,c.g,c.b);
    if(k>0)faces.push(0,k+1,k);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(faces);g.computeVertexNormals();
  return g;
}

export function addStoneBorders(root,ground,trailDistance) {
  const sets=[[],[],[],[],[]],pose=new T.Object3D();
  let state=71963;
  const rnd=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  function add(kind,x,y,z,w,h,d,angle){
    pose.position.set(x,y,z);pose.scale.set(w,h,d);pose.rotation.set(0,angle,0);
    pose.updateMatrix();sets[kind].push(pose.matrix.clone());
  }
  // A handful of asymmetrical planting islands in the clearings, with gaps
  // on the approach to each anchor, arena and trail junction.
  const beds=[
    [-38,36,2.3],[-24,19,.7],[-59,17,-.6],[-63,36,1.8],
    [73,-44,.4],[84,-50,-.7],[93,-23,-1.1],[110,-65,.8],[114,-37,-.3],
    [-84,-96,.7],[-104,-87,-.4],[-114,-101,2.5],[-122,-119,1.1],[-97,-124,.1],
    [-9,86,.4],[11,89,-.4],[-15,70,1.5],[23,55,1.3],
  ];
  for(const [cx,cz,angle] of beds){
    const dx=Math.cos(angle), dz=Math.sin(angle);
    for(let i=0;i<11;i++){
      const along=(i-5)*.80, off=Math.sin(i*.52)*1.4+(rnd()-.5);
      const x=cx+dx*along-dz*off,z=cz+dz*along+dx*off,y=ground(x,z);
      if(y<.3||trailDistance(x,z)<2.75)continue;
      const shrub=i%3===1;
      const size=shrub?.50+.24*rnd():.43+.58*rnd();
      add(shrub?3:i%3,x,y+(shrub?-.05:.06),z,size*(1+.38*rnd()),size*(shrub?.70:.74),size*(.77+.25*rnd()),angle+rnd()*2.5);
    }
  }
  // Place stone faces just offshore. An irregular contour search retains the
  // original swimming surface and the entrances of paths to the water.
  for(let i=0;i<196;i++){
    if(Math.sin(i*.22)+Math.sin(i*.53)<-.58)continue;
    const a=i*Math.PI*2/196,dx=Math.cos(a),dz=Math.sin(a);
    let r=.56,oldH=-9;
    for(;r<1.32;r+=.018){
      const x=8+dx*r*57,z=-13+dz*r*72,y=ground(x,z);
      if(y>.30&&oldH<.30 && r>.63){
        if(trailDistance(x,z)>3.3){
          const w=.84+rnd()*.67;
          add(i%3,x,y-.10,z,w,.43+rnd()*.62,w*(1.13+.54*rnd()),a);
          if(i%17===3){
            for(let n=0;n<12;n++){
              const spread=2.7*rnd(),across=(rnd()-.5)*5;
              const lx=x-(1.9+spread)*dx+dz*across,lz=z-(1.9+spread)*dz-dx*across;
              if(ground(lx,lz)>-.26)continue;
              const diameter=.18+.56*rnd();
              add(4,lx,.095,lz,diameter,diameter,diameter,rnd()*Math.PI*2);
            }
          }
          if(i%7===2)add(3,x+dx*2.0,ground(x+dx*2,z+dz*2)-.09,z+dz*2,.58,.48,.66,a);
        }
        break;
      }
      oldH=y;
    }
  }
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  sets.forEach((items,id)=>{
    const g=id===4?lilyPad():id===3?bayShrub(1):outcrop(id);
    const mesh=new T.InstancedMesh(g,mat,items.length);
    mesh.name=id===4?'Water lilies':id===3?'Bilberry borders':'Lichen schist';
    items.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.computeBoundingSphere();
    mesh.castShadow=true;mesh.receiveShadow=true;root.add(mesh);
  });
}
