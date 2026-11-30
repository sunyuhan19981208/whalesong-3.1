import * as T from './three.module.min.js';

import {groveGeometry,leafMaterial,bayShrub} from './grove.js';

export function plantCoast(root,ground,obstacles,foliage){
 const groups=[[],[],[]];
 const groves=[[-14,69,4],[19,62,5],[-31,42,4],[46,32,6],[-43,4,6],[48,-60,5],[6,-94,7],[-99,-97,5],[87,-60,5]];
 for(const [gx,gz,count] of groves){
  for(let i=0;i<count;i++){
   const a=i*2.399+gx*.12,r=.68+1.16*i;
   const x=gx+Math.cos(a)*r,z=gz+Math.sin(a)*r,y=ground(x,z);
   if(y<.9)continue;
   const scale=.68+.55*(.5+.5*Math.sin(i*13+gx));
   const node=new T.Object3D();node.position.set(x,y-.12,z);node.rotation.y=a;node.scale.set(scale,scale*(1+.10*Math.cos(a)),scale);
   node.updateMatrix();groups[i%3].push(node.matrix);obstacles.push({x,z,r:.23*scale,y,height:5.5*scale});
  }
 }
 const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),leafy=leafMaterial(foliage);
 function batch(data,geometry,material){
   const batch=new T.InstancedMesh(geometry,material,data.length);
   data.forEach((matrix,i)=>batch.setMatrixAt(i,matrix));
   batch.computeBoundingSphere();batch.castShadow=true;batch.receiveShadow=true;root.add(batch);
 }
 // Wind-bent little trees along the shoreline echo the branching silhouettes in
 // the garden. Their narrow trunks occupy the original cypress footprints.
 groups.forEach((data,i)=>{
   const tree=groveGeometry(i===2?'birch':'alder',i,true);
   const shape=new T.Matrix4().makeScale(.50,.71,.49);
   tree.wood.applyMatrix4(shape);tree.leaves.applyMatrix4(shape);
   batch(data,tree.wood,mat);batch(data,tree.leaves,leafy);
 });
 const beds=[[-9,81,6],[8,77,7],[-15,76,8],[15,73,6],[-11,65,6],[25,65,8],
   [-29,61,8],[-39,48,8],[-55,32,8],[-31,25,7],[-23,18,8],[31,27,10],
   [42,8,8],[68,4,8],[73,-24,8],[94,-39,8],[104,-72,8],[-83,-62,8],[-97,-84,10],[-119,-108,7],
   [-12,-81,8],[27,-66,8],[42,-60,8],[-66,-34,8],[-21,-56,8]];
 const patches=[[],[],[]],node=new T.Object3D();
 for(const [cx,cz,count] of beds){
   for(let i=0;i<count;i++){
     const a=i*2.399+cz*.174,r=.65+.93*Math.sqrt(i);
     const x=cx+Math.cos(a)*r*1.38,z=cz+Math.sin(a)*r;
     const y=ground(x,z);
     if(y<.30)continue;
     const size=.63+.45*(.5+.5*Math.sin(i*7.11+x));
     node.position.set(x,y-.09,z);node.rotation.set(0,a,0);
     node.scale.set(size,size*(.75+.13*Math.cos(a)),size);node.updateMatrix();
     patches[i%3].push(node.matrix.clone());
   }
 }
 patches.forEach((data,i)=>batch(data,bayShrub(i),mat));
}
