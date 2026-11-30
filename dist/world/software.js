import * as T from './three.module.min.js';

// Both rendering paths consume the same scene graph, depth-tested triangles and camera.
export async function createSoftwareRenderer(canvas, {studio = false} = {}) {
  const response=await fetch(new URL('./raster.wasm',import.meta.url));
  if(!response.ok)throw new Error('无法载入三维渲染器');
  const {instance}=await WebAssembly.instantiate(await response.arrayBuffer());
  const core=instance.exports,memory=core.memory,ctx=canvas.getContext('2d',{alpha:true});
  if(!ctx)throw new Error('无法创建画布');
  const geometries=new WeakMap(),free=[];
  let next=Number(core.__heap_base.value),buffer,params,image,ratio=1,w=1,h=1;
  const paramPtr=core.param_ptr(),pixels=core.color_ptr();
  const projection=new T.Matrix4(),world=new T.Matrix4(),clip=new T.Matrix4();
  const frustum=new T.Frustum(),bounds=new T.Sphere();
  const opaque=[],water=[],translucent=[];
  if (!studio) canvas.style.background = '#262a48';
  function views(){
    if(buffer===memory.buffer)return;
    buffer=memory.buffer;params=new Float32Array(buffer,paramPtr,48);
    image=new ImageData(new Uint8ClampedArray(buffer,pixels,w*h*4),w,h);
  }
  function allocate(array,blocks){
    if(!array||!array.length)return 0;
    const bytes=(array.byteLength+15)&~15,slot=free.findIndex(s=>s.bytes>=bytes);
    let pointer;
    if(slot>=0){const part=free[slot];pointer=part.pointer;part.pointer+=bytes;part.bytes-=bytes;if(!part.bytes)free.splice(slot,1)}
    else{pointer=next;next+=bytes;if(next>memory.buffer.byteLength)memory.grow(Math.ceil((next-memory.buffer.byteLength)/65536))}
    views();new Uint8Array(buffer,pointer,array.byteLength).set(new Uint8Array(array.buffer,array.byteOffset,array.byteLength));
    blocks.push({pointer,bytes});return pointer;
  }
  function attribute(a,n){
    if(!a)return null;
    if(!a.isInterleavedBufferAttribute&&!a.normalized&&a.itemSize===n&&a.array instanceof Float32Array)return a.array;
    const out=new Float32Array(a.count*n);
    for(let i=0;i<a.count;i++){out[i*n]=a.getX(i);if(n>1)out[i*n+1]=a.getY(i);if(n>2)out[i*n+2]=a.getZ(i);if(n>3)out[i*n+3]=a.getW(i)}
    return out;
  }
  function upload(g){
    let rec=geometries.get(g);if(rec)return rec;
    const a=g.attributes,blocks=[],ia=g.index?Uint32Array.from(g.index.array):null;
    rec={pos:allocate(attribute(a.position,3),blocks),normal:allocate(attribute(a.normal,3),blocks),
      color:allocate(attribute(a.color,3),blocks),uv:allocate(attribute(a.uv,2),blocks),
      biome:allocate(attribute(a.biome,3),blocks),depth:allocate(attribute(a.depthBelow,1),blocks),index:allocate(ia,blocks),
      n:a.position.count,count:ia?ia.length:a.position.count,plants:[]};
    if(a.skinIndex&&a.skinWeight){
      rec.joints=allocate(Uint16Array.from(attribute(a.skinIndex,4)),blocks);
      rec.weights=allocate(attribute(a.skinWeight,4),blocks);
    }
    // Character batches carry normalized UV + blend. Most joints have no painted faces.
    if(a.atelier && a.atelier.array.some((value,i)=>i%3===2 && value>0)){
      rec.atelier=allocate(attribute(a.atelier,3),blocks);
    }
    if(a.layer&&!a.uv){
      for(const petal of [[.39,.60,.99],[.96,.94,.67],[.65,.44,.93],[.96,.68,.29]]){
        const colors=new Float32Array(rec.n*3);
        for(let i=0;i<rec.n;i++){
          const t=a.layer.getX(i),c=t>2.5?[.98,.68,.14]:t>1.05?petal:[.07+.21*t,.21+.30*t,.09+.055*t];
          colors.set(c,i*3);
        }
        rec.plants.push(allocate(colors,blocks));
      }
    }
    geometries.set(g,rec);
    g.addEventListener('dispose',()=>{free.push(...blocks);geometries.delete(g)});
    return rec;
  }
  // The miniature landscape is static. Capture its directional occluders once
  // so the CPU renderer can shade both sides of the same trees, cottages and rocks.
  let shadowLandscape;
  function captureShadows(scene) {
    const landscape=scene.getObjectByName('CloudmereLandscape');
    if (!landscape || landscape===shadowLandscape) return;
    shadowLandscape=landscape;
    core.clear_shadow();
    landscape.traverseVisible(o=>{
      if (!o.isMesh || !o.castShadow || o.material.transparent || o.geometry.attributes.anchor) return;
      const g=upload(o.geometry);
      const cast=matrix=>{
        params.set(matrix.elements,16);
        core.cast_shadow(g.pos,g.index,g.n,g.count);
      };
      if (o.isInstancedMesh) {
        for(let i=0;i<o.count;i++){
          o.getMatrixAt(i,world);
          cast(world.premultiply(o.matrixWorld));
        }
      } else cast(o.matrixWorld);
    });
  }
  function draw(r,mat,m,color,kind,alpha,clock,override){
    clip.multiplyMatrices(projection,m);params.set(clip.elements,0);params.set(m.elements,16);
    const base=mat.color;
    params[32]=kind===3?.030:(base?.r??1)*(color?.[0]??1);
    params[33]=kind===3?.073:(base?.g??1)*(color?.[1]??1);
    params[34]=kind===3?.054:(base?.b??1)*(color?.[2]??1);
    params[35]=mat.isMeshBasicMaterial||mat.isShaderMaterial?1:0;
    const v=m.elements;
    params[36]=1/Math.max(.000001,v[0]*v[0]+v[1]*v[1]+v[2]*v[2]);
    params[37]=1/Math.max(.000001,v[4]*v[4]+v[5]*v[5]+v[6]*v[6]);
    params[38]=1/Math.max(.000001,v[8]*v[8]+v[9]*v[9]+v[10]*v[10]);
    core.draw(r.pos,r.normal,override??r.color,kind===1?r.biome:kind===6?(r.atelier||0):r.uv,r.depth,r.index,r.n,r.count,kind,alpha,clock);
  }
  const palettes=new WeakMap(),texturePixels=new WeakMap(),bone=new T.Matrix4();
  function bindSkin(o,rec){
    const skeleton=o.skeleton;
    if(!rec.joints||!skeleton?.bones.length)return;
    let palette=palettes.get(o);
    if(!palette){
      const blocks=[];
      palette=allocate(new Float32Array(skeleton.bones.length*16),blocks);
      palettes.set(o,palette);
      o.geometry.addEventListener('dispose',()=>{free.push(...blocks);palettes.delete(o)});
    }
    const matrices=new Float32Array(memory.buffer,palette,skeleton.bones.length*16);
    for(let j=0;j<skeleton.bones.length;j++){
      bone.multiplyMatrices(skeleton.bones[j].matrixWorld,skeleton.boneInverses[j]);
      bone.premultiply(o.bindMatrixInverse).multiply(o.bindMatrix);
      bone.toArray(matrices,j*16);
    }
    core.avatar_skin(rec.joints,rec.weights,palette,skeleton.bones.length);
  }
  function wrapMode(value){return value===T.RepeatWrapping?1:value===T.MirroredRepeatWrapping?2:0}
  function bindTexture(mat){
    const map=mat.map,source=map?.image;
    if(!source?.width||!source.height)return false;
    let entry=texturePixels.get(map);
    if(!entry){
      // Imported avatars often carry multiple 4K textures. Bound their CPU copies
      // to the useful on-screen resolution and retain the original aspect ratio.
      const scale=Math.min(1,1024/Math.max(source.width,source.height));
      const sheet=document.createElement('canvas');
      sheet.width=Math.max(1,Math.round(source.width*scale));sheet.height=Math.max(1,Math.round(source.height*scale));
      const pen=sheet.getContext('2d',{willReadFrequently:true});
      if(map.flipY){pen.translate(0,sheet.height);pen.scale(1,-1)}
      const blocks=[];
      try{
        pen.drawImage(source,0,0,sheet.width,sheet.height);
        const rgba=pen.getImageData(0,0,sheet.width,sheet.height).data;
        entry={pointer:allocate(rgba,blocks),width:sheet.width,height:sheet.height};
      }catch{entry={pointer:0}}
      texturePixels.set(map,entry);
      map.addEventListener('dispose',()=>{free.push(...blocks);texturePixels.delete(map)});
    }
    if(!entry.pointer)return false;
    const cutoff=mat.alphaTest>0?mat.alphaTest:mat.transparent?0:-1;
    if(map.matrixAutoUpdate)map.updateMatrix();
    const m=map.matrix.elements;
    core.avatar_texture(entry.pointer,entry.width,entry.height,wrapMode(map.wrapS),wrapMode(map.wrapT),
      cutoff,m[0],m[1],m[3],m[4],m[6],m[7]);
    return true;
  }
  // The ridge mesh spans well beyond the playable square. A single bounding
  // sphere would project every remote vertex even when facing a nearby hill.
  const surfaceTiles=new WeakMap();
  function splitSurface(source){
    if(surfaceTiles.has(source))return surfaceTiles.get(source);
    const cells=new Map(),idx=source.index.array,attributes=source.attributes,pos=attributes.position;
    const width=attributes.biome?36:8;
    for(let j=0;j<idx.length;j+=3){
      const i=idx[j],key=Math.floor(pos.getX(i)/width)+','+Math.floor(pos.getZ(i)/width);
      let cell=cells.get(key);
      if(!cell){cell={vertices:[],indices:[],lookup:new Map()};cells.set(key,cell);}
      for(let k=0;k<3;k++){
        const original=idx[j+k];
        let local=cell.lookup.get(original);
        if(local===undefined){
          local=cell.vertices.length;cell.vertices.push(original);cell.lookup.set(original,local);
        }
        cell.indices.push(local);
      }
    }
    const tiles=[];
    for(const cell of cells.values()){
      const geometry=new T.BufferGeometry();
      for(const name of Object.keys(attributes)){
        const attr=attributes[name],stride=attr.itemSize,data=new Float32Array(cell.vertices.length*stride);
        cell.vertices.forEach((original,i)=>{
          for(let k=0;k<stride;k++)data[i*stride+k]=attr.array[original*stride+k];
        });
        geometry.setAttribute(name,new T.BufferAttribute(data,stride));
      }
      geometry.setIndex(cell.indices);geometry.computeBoundingSphere();tiles.push(geometry);
    }
    surfaceTiles.set(source,tiles);
    source.addEventListener('dispose',()=>{tiles.forEach(tile=>tile.dispose());surfaceTiles.delete(source);});
    return tiles;
  }
  const instanceColor=[1,1,1];
  function mesh(o,camera,clock){
    const g=o.geometry,mat=o.material,a=g.attributes;
    if((a.biome || (a.position.count>50000 && a.color && !a.skinIndex && !mat.transparent)) && g.index && !o.isInstancedMesh && !o.userData.importedAvatar){
      for(const tile of splitSurface(g)){
        bounds.copy(tile.boundingSphere).applyMatrix4(o.matrixWorld);
        if(frustum.intersectsSphere(bounds))draw(upload(tile),mat,o.matrixWorld,null,a.biome?1:0,1,clock);
      }
      return;
    }
    const rec=upload(g);
    if(a.anchor){
      const locations=a.anchor.array,variations=a.variation.array;
      const maxDist=preset==="high"?30:22;
      for(let i=0;i<g.instanceCount;i++){
        const k=i*4,x=locations[k],y=locations[k+1],z=locations[k+2],s=locations[k+3];
        const distSq=(camera.position.x-x)**2+(camera.position.z-z)**2;
        // The painted ground carries mid-distance blade detail. Reduce the
        // subpixel tufts progressively while preserving every close-up clump.
        const fraction=preset==="high"?1:T.MathUtils.clamp((maxDist*maxDist-distSq)/330,.12,1);
        if(s<.001 || distSq>maxDist*maxDist || ((Math.imul(i+1,2654435761)>>>0)/4294967296)>fraction)continue;
        bounds.center.set(x,y+.5,z);bounds.radius=s*1.6;if(!frustum.intersectsSphere(bounds))continue;
        const angle=variations[i*2],cs=Math.cos(angle)*s,sn=Math.sin(angle)*s;
        world.set(cs,0,sn,x,0,s,0,y,-sn,0,cs,z,0,0,0,1);
        const v=variations[i*2+1],c=v<.35?0:v<.72?1:v<.88?2:3;
        const shade=core.shadow_at(x,y+.12,z);
        instanceColor[0]=(.84-.50*shade)*(.68+.46*v);
        instanceColor[1]=(.87-.46*shade)*(.75+.34*v);
        instanceColor[2]=(.92-.26*shade)*(.89+.13*v);
        draw(rec,mat,world,instanceColor,mat.userData.foliage?5:0,1,clock,rec.plants[c]);
      }
      return;
    }
    if(o.isSkinnedMesh||o.userData.importedAvatar){
      const textured=rec.uv&&bindTexture(mat);
      bindSkin(o,rec);
      draw(rec,mat,o.matrixWorld,null,textured?7:mat.transparent?4:0,mat.opacity??1,clock);
      core.avatar_skin(0,0,0,0);
      return;
    }
    if(!g.boundingSphere)g.computeBoundingSphere();
    const shadow=mat.transparent&&(mat.map||o.isInstancedMesh&&mat.isShaderMaterial);
    const kind=a.atelier&&core.atelier_paint?6:mat.userData.foliage?5:a.depthBelow?2:shadow?3:mat.transparent?4:a.biome?1:0;
    const opacity=kind===3?(o.isInstancedMesh?.31:.48):mat.opacity??1;
    if(o.isInstancedMesh){
      const transforms=o.instanceMatrix.array,colors=o.instanceColor?.array,max=kind===3?77:300;
      const focal=camera.projectionMatrix.elements[5]*(camera===mirror?mirrorH:h)*.5;
      const farRec=g.userData.distant?upload(g.userData.distant):null;
      for(let i=0;i<o.count;i++){
        world.fromArray(transforms,i*16).premultiply(o.matrixWorld);
        bounds.copy(g.boundingSphere).applyMatrix4(world);
        const distanceSq=bounds.center.distanceToSquared(camera.position);
        const projected=bounds.radius*focal;
        if(distanceSq>max*max || projected*projected<distanceSq*.65 || !frustum.intersectsSphere(bounds))continue;
        if(colors){instanceColor[0]=colors[i*3];instanceColor[1]=colors[i*3+1];instanceColor[2]=colors[i*3+2]}
        // Use the full mesh while its silhouette and leaf details resolve on screen.
        const threshold=preset==="high"?34:52;
        const detail=farRec&&projected*projected<distanceSq*threshold*threshold?farRec:rec;
        draw(detail,mat,world,colors?instanceColor:null,kind,opacity,clock);
      }
    }else{
      bounds.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
      if(o.frustumCulled&&!frustum.intersectsSphere(bounds))return;
      draw(rec,mat,o.matrixWorld,null,kind,opacity,clock);
    }
  }
  views();
  const lut=new Float32Array(buffer,core.lut_ptr(),2048);
  for(let i=0;i<lut.length;i++){const c=i/1023;lut[i]=Math.min(255,255*(c<=.0031308?12.92*c:1.055*c**(1/2.4)-.055))}
  if(core.srgb_ptr){
    const srgb=new Float32Array(memory.buffer,core.srgb_ptr(),256);
    for(let i=0;i<256;i++){const c=i/255;srgb[i]=c<=.04045?c/12.92:((c+.055)/1.055)**2.4;}
  }
  async function loadAtelier(){
    if(!core.atelier_paint)return;
    // Geometry retains a baked colour version for offline/failed image requests.
    try {
      const art=new Image();
      art.src=new URL('./character-atelier.webp',import.meta.url).href;
      await art.decode();
      const tile=document.createElement('canvas');
      tile.width=art.naturalWidth;tile.height=art.naturalHeight;
      const pen=tile.getContext('2d',{willReadFrequently:true});
      pen.drawImage(art,0,0);
      const ptr=allocate(pen.getImageData(0,0,tile.width,tile.height).data,[]);

      core.atelier_paint(ptr,tile.width,tile.height);
    } catch { /* baked vertex colours remain available */ }
  }
  const paintReady=loadAtelier();
  if (!studio) {
    const groundArt=new Image();groundArt.src=new URL('./meadow-atlas.webp',import.meta.url).href;
    await groundArt.decode();
    const sample=document.createElement('canvas'),paint=new Uint8Array(348160);
    let offset=0;
    for(const side of [256,128,64,32]){
      sample.width=sample.height=side;
      const pen=sample.getContext('2d',{willReadFrequently:true});
      const half=groundArt.naturalWidth/2;
      for(let slot=0;slot<4;slot++){
        pen.drawImage(groundArt,half*(slot%2),half*(slot>>1),half,half,0,0,side,side);
        const rgba=pen.getImageData(0,0,side,side).data,n=side*side;
        let total=0;
        for(let j=0;j<n;j++){const k=j*4;total+=rgba[k]*.22+rgba[k+1]*.66+rgba[k+2]*.12}
        const gain=128/(total/n);
        for(let j=0;j<n;j++){const k=j*4;paint[offset++]=Math.min(255,Math.round((rgba[k]*.22+rgba[k+1]*.66+rgba[k+2]*.12)*gain))}
      }
    }
    core.ground_paint(allocate(paint,[]));
    const leaves=new Image();leaves.src=new URL('./foliage-atlas.webp',import.meta.url).href;await leaves.decode();
    sample.width=sample.height=512;const leafCanvas=sample.getContext('2d');
    leafCanvas.drawImage(leaves,0,0,512,512);core.leaf_paint(allocate(leafCanvas.getImageData(0,0,512,512).data,[]),512);

  }
  let preset="auto",budget=studio?820000:260000,lastReflection=-10,mirroredMeshes=null,mirrorH=0;
  let viewportWidth=1,viewportHeight=1,samples=0,frameAverage=0,skipTiming=true,resizePending=false;
  function resizeBuffer(){
    const scale=Math.min(ratio,Math.sqrt(budget/(viewportWidth*viewportHeight)),1600/viewportWidth,1200/viewportHeight);
    w=Math.max(1,Math.floor(viewportWidth*scale));h=Math.max(1,Math.floor(viewportHeight*scale));
    // The WASM frame buffers have a fixed 1,048,576-pixel capacity.
    if(w===canvas.width && h===canvas.height && buffer && image.width===w && image.height===h)return;
    canvas.width=w;canvas.height=h;buffer=null;views();
  }
  function tuneBudget(duration){
    if(studio||preset==="high"||!viewportWidth)return;
    if(skipTiming){skipTiming=false;return;}
    frameAverage=samples===0?duration:frameAverage*.85+duration*.15;
    if(++samples<14)return;
    samples=0;
    const ceiling=preset==="fast"?180000:360000;
    const target=frameAverage>56?Math.max(116000,budget*.74):frameAverage<30?Math.min(ceiling,budget*1.12):budget;
    if(Math.abs(budget-target)>3000){budget=target;resizePending=true;}
  }
  const mirror=new T.PerspectiveCamera(),reflectDir=new T.Vector3(),planeNormal=new T.Vector3(0,1,0);
  const mirrorW=256,mirrorPtr=studio?0:allocate(new Uint32Array(mirrorW*320),[]);
  function drawSky(camera){
    params.set(camera.matrixWorld.elements,0);const halfY=Math.tan(camera.fov*Math.PI/360);
    core.sky(halfY,halfY*camera.aspect);
  }
  function updateReflection(scene,camera,clock){
    if(preset==="fast"||budget<200000||camera.position.y<.05){core.lake_reflection(0,0,0);return}
    if(clock-lastReflection<.23)return;lastReflection=clock;
    if(!mirroredMeshes){mirroredMeshes=[];scene.getObjectByName('潮镜圣所')?.traverse(o=>{if(o.isMesh)mirroredMeshes.push(o)})}
    mirror.aspect=camera.aspect;mirror.fov=camera.fov;mirror.near=camera.near;mirror.far=camera.far;
    mirror.updateProjectionMatrix();mirror.position.copy(camera.position);mirror.position.y*=-1;
    reflectDir.set(0,0,-1).applyQuaternion(camera.quaternion).reflect(planeNormal);
    mirror.up.set(0,1,0).applyQuaternion(camera.quaternion).reflect(planeNormal);
    mirror.lookAt(reflectDir.add(mirror.position));mirror.updateMatrixWorld();
    projection.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);frustum.setFromProjectionMatrix(projection);
    mirrorH=Math.max(1,Math.min(320,Math.round(mirrorW/camera.aspect)));core.clear(mirrorW,mirrorH);
    for(const o of mirroredMeshes)mesh(o,mirror,clock);drawSky(mirror);
    const reflectedPixels=new Uint32Array(memory.buffer,mirrorPtr,mirrorW*mirrorH);reflectedPixels.set(new Uint32Array(memory.buffer,pixels,mirrorW*mirrorH));
    core.lake_reflection(mirrorPtr,mirrorW,mirrorH);
  }
  const moteClip=new T.Vector4();
  function drawGardenGlows(glows,camera){
    const attr=glows.geometry.attributes;
    const focal=camera.projectionMatrix.elements[5]*h*.5;
    for(let i=0;i<attr.position.count;i++){
      moteClip.set(attr.position.getX(i),attr.position.getY(i),attr.position.getZ(i),1)
        .applyMatrix4(glows.matrixWorld).applyMatrix4(projection);
      const depth=moteClip.w;
      if (depth<.2 || depth>92 || Math.abs(moteClip.x)>depth*1.12 || Math.abs(moteClip.y)>depth*1.12)continue;
      const x=(.5+.5*moteClip.x/depth)*w,y=(.5-.5*moteClip.y/depth)*h;
      const radius=Math.min(65,.46*focal*attr.radius.getX(i)/depth);
      const strength=(attr.strength?.getX(i)??.65)*(1-T.MathUtils.smoothstep(depth,45,92));
      core.glow(x,y,1/depth,radius,strength);
    }
  }
  await paintReady;
  return {
    software:true,
    setBudget(value){
      preset=value;budget=studio?820000:value==="high"?1048576:value==="fast"?180000:260000;
      samples=0;skipTiming=true;
    },
    setPixelRatio(v){ratio=v},
    setSize(width,height){
      viewportWidth=width;viewportHeight=height;resizePending=false;resizeBuffer();
    },
    render(scene,camera){
      const start=performance.now();
      if(resizePending){resizeBuffer();resizePending=false;}
      scene.updateMatrixWorld();camera.updateMatrixWorld();
      const clock=performance.now()/1000;
      params[41]=scene.userData.regionLight?.x||0;params[42]=scene.userData.regionLight?.y||0;
      if(!studio){
        const fogColor=scene.fog?.color.getHex() ?? 0x8b809b;
        params[43]=(fogColor>>16)&255;
        params[44]=(fogColor>>8)&255;
        params[45]=fogColor&255;
        params[46]=scene.fog?.density ?? .005;
        captureShadows(scene);
        updateReflection(scene,camera,clock);
      }
      projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(projection);
      params[39]=camera.position.y;params[40]=studio?1:0;
      core.clear(w,h);opaque.length=water.length=translucent.length=0;
      let glows;
      scene.traverseVisible(o=>{
        if(o.isPoints && o.name==='gardenGlows')glows=o;
        if(!o.isMesh||!o.geometry?.attributes.position||!o.material?.visible||o.material.uniforms?.clouds||o.material.opacity<.02)return;
        (o.geometry.attributes.depthBelow?water:o.material.transparent?translucent:opaque).push(o);
      });
      for(const list of [opaque,water,translucent])for(const o of list)mesh(o,camera,clock);
      if(!studio)drawSky(camera);
      if(glows)drawGardenGlows(glows,camera);
      ctx.putImageData(image,0,0);
      tuneBudget(performance.now()-start);
    }
  };
}
