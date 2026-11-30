import * as T from './three.module.min.js';

// Thin twisted ribbons around a shared hot core form the campfire silhouette.
function flameGeometry(){
  const points=[],colors=[],indices=[];
  const stops=[[0,.60,0,0xff7833],[.22,1,-.12,0xffa339],[.54,.56,.22,0xffc255],[.80,.30,.05,0xff8336],[1,.012,.46,0xff642e]];
  const sides=7;
  stops.forEach(([level,width,lean,tone],row)=>{
    const c=new T.Color(tone);
    for(let k=0;k<sides;k++){
      const a=k*2*Math.PI/sides+level*.8;
      points.push(lean+width*Math.cos(a),level,width*Math.sin(a));
      colors.push(c.r,c.g,c.b);
      if(row){const i=(row-1)*sides+k,n=(row-1)*sides+(k+1)%sides;indices.push(i,i+sides,n,n,i+sides,n+sides);}
    }
  });
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  return geometry;
}

function warmGround(root,lights){
  const terrain=root.getObjectByName('valleyTerrain');
  const {position,color}=terrain.geometry.attributes;
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),z=position.getZ(i);
    let warmth=0;
    for(const [lx,ly,lz,power] of lights){
      const dx=x-lx,dz=z-lz;
      if(Math.abs(dx)>6||Math.abs(dz)>6)continue;
      const dy=ly-position.getY(i),d2=dx*dx+dz*dz+dy*dy;
      warmth+=Math.max(0,1-d2/(14*power))**2*power;
    }
    if(warmth>0){
      const t=Math.min(warmth,1.25);
      color.setXYZ(i,color.getX(i)*(1+.65*t)+.12*t,color.getY(i)*(1+.27*t)+.032*t,color.getZ(i)*(1-.05*t));
    }
  }
}

// Each family is drawn in one batch. The small props sit on the shoulders of
// existing trails. Nothing in this layer participates in movement or targeting.
export function plantLanternGarden(root, heightAt, trails) {
  const families = new Map();
  const pose = new T.Object3D();
  const tint = new T.Color();
  const lit = new T.MeshLambertMaterial({flatShading:true});
  const glow = new T.MeshBasicMaterial();
  function family(name, geometry, material = lit) {
    families.set(name, {geometry, material, items:[]});
  }
  family('stone', new T.IcosahedronGeometry(1, 0));
  family('petal', new T.IcosahedronGeometry(1, 0));
  family('leaf', new T.IcosahedronGeometry(1, 0));
  family('wood', new T.BoxGeometry(1,1,1));
  family('cap', new T.ConeGeometry(1,1,6));
  family('lamp', new T.CylinderGeometry(.8,1,1,6), glow);
  family('flame', flameGeometry(), new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  family('log',new T.CylinderGeometry(.82,1,1,8));
  const dots=[],lights=[];
  let seed=72891;
  function random() {
    seed=(1664525*seed+1013904223)>>>0;
    return seed/4294967296;
  }
  function put(name,x,y,z,w,h,d,color,ry=0,rz=0) {
    pose.position.set(x,y,z);
    pose.rotation.set(0,ry,rz,'YXZ');
    pose.scale.set(w,h,d);
    pose.updateMatrix();
    families.get(name).items.push([pose.matrix.clone(), tint.set(color).clone()]);
  }
  function lantern(x,z) {
    const y=heightAt(x,z);
    lights.push([x,y+1.35,z,.84]);
    put('stone',x,y+.09,z,.46,.30,.43,0x676281);
    put('wood',x,y+.55,z,.19,1.02,.19,0x685047);
    put('cap',x,y+1.08,z,.37,.19,.37,0x625576);
    put('lamp',x,y+1.35,z,.24,.47,.24,0xffd589);
    put('cap',x,y+1.69,z,.37,.31,.37,0x594c69);
    put('stone',x,y+1.90,z,.078,.10,.078,0xc69b64);
    for(let k=0;k<6;k++){
      const a=k*Math.PI/3;
      put('wood',x+.217*Math.sin(a),y+1.35,z+.217*Math.cos(a),.033,.49,.033,0x805f4c);
    }
  }
  function flowers(x,z,petals) {
    for(let n=0;n<8;n++){
      const a=random()*Math.PI*2,r=random()*1.05;
      const px=x+r*Math.cos(a),pz=z+r*Math.sin(a),y=heightAt(px,pz);
      const h=.21+.33*random(),s=.075+.055*random();
      put('wood',px,y+h*.5,pz,.027,h,.027,0x719774);
      for(let k=0;k<5;k++){
        const ang=a+k*Math.PI*.4;
        put('petal',px+Math.cos(ang)*s,y+h,pz+Math.sin(ang)*s,s*1.14,s*.65,s*.85,petals,ang);
      }
      put('petal',px,y+h+.04,pz,s*.6,s*.56,s*.6,0xffc777);
      put('leaf',px+.08,y+h*.4,pz,.16,.065,.075,0x72a88b,a,.28);
    }
  }
  for(const [ti,trail] of trails.entries()){
    for(let j=1;j<trail.length;j++){
      const [ax,az]=trail[j-1],[bx,bz]=trail[j];
      const distance=Math.hypot(bx-ax,bz-az);
      const nx=(bz-az)/distance,nz=(ax-bx)/distance;
      const steps=Math.ceil(distance/4.1);
      for(let k=0;k<steps;k++){
        const t=(k+.42)/steps,side=(k+j)%2?1:-1;
        const cx=ax+(bx-ax)*t,cz=az+(bz-az)*t;
        const x=cx+nx*side*3.65,z=cz+nz*side*3.65;
        if(heightAt(x,z)<.5)continue;
        // Flattish miniature fieldstones mark the path without a raised lip.
        for(let n=0;n<2;n++){
          const offset=(random()-.5)*2.4,along=(random()-.5)*1.6;
          const px=cx+nx*offset-nz*along,pz=cz+nz*offset+nx*along;
          put('stone',px,heightAt(px,pz)+.026,pz,.11+random()*.28,.046,.09+random()*.24,random()>.5?0xd4bba6:0xb6a49a,random()*6);
        }
        if(k===0 && ti<2 && (j===1 || j%3===0))lantern(x,z);
        if(k%2===0)flowers(x,z,x>48?0xffaa94:z< -50?0xcf99f3:0xffd8cf);
        for(let n=0;n<(k%3===0?3:1);n++){
          const px=x+(random()-.5)*3.4,pz=z+(random()-.5)*3.4;
          dots.push([px,heightAt(px,pz)+.55+random()*1.6,pz,random()*6.283]);
        }
      }
    }
  }
  for(const [x,z] of [[-5.2,82],[-40,24],[87,-48],[-100,-106]]){
    const y=heightAt(x,z);
    for(let n=0;n<9;n++){
      const a=n*Math.PI*2/9;
      put('stone',x+.65*Math.cos(a),y+.12,z+.65*Math.sin(a),.31,.20,.26,0x888895,a);
    }
    for(const angle of [.78,-.78]) put('log',x,y+.15,z,.14,1.12,.14,0x543e36,angle,Math.PI*.5);
    for(let n=0;n<4;n++){
      const angle=n*2.4;
      put('flame',x+.17*Math.cos(angle),y+.21,z+.17*Math.sin(angle),.16,.35+n*.12,.13,0xffffff,angle,.16);
    }
    lights.push([x,y+.45,z,1.48]);
  }
  warmGround(root,lights);
  // A single additive draw carries the warm lamp haze and the moving fireflies.
  const halos=new T.BufferGeometry();
  const origins=[...lights,...dots];
  const positions=new T.Float32BufferAttribute(origins.flatMap(p=>p.slice(0,3)),3);
  const radii=new T.Float32BufferAttribute(origins.map((p,i)=>i<lights.length?p[3]*1.6:.37+.17*Math.sin(p[3])),1);
  const strengths=new T.Float32BufferAttribute(origins.map((_,i)=>i<lights.length?.53:.9),1);
  halos.setAttribute('position',positions.setUsage(T.DynamicDrawUsage));
  halos.setAttribute('radius',radii);
  halos.setAttribute('strength',strengths.setUsage(T.DynamicDrawUsage));
  const haloMat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{viewport:{value:new T.Vector2(1280,720)}},
    vertexShader:`attribute float radius;attribute float strength;
      uniform vec2 viewport;varying float pulse;
      void main(){
        vec4 mv=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(viewport.y*projectionMatrix[1][1]*.5*radius/max(.1,-mv.z),3.,148.);
        pulse=strength*(1.-smoothstep(28.,83.,-mv.z));
      }`,
    fragmentShader:`varying float pulse;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        float halo=exp(-r*r*6.)*(1.-smoothstep(.72,1.,r));
        float core=1.-smoothstep(.025,.17,r);
        vec3 light=vec3(1.,.63,.18)*halo*.47+vec3(1.,.95,.65)*core;
        gl_FragColor=vec4(light*pulse,1.);
      }`
  });
  const glows=new T.Points(halos,haloMat);
  glows.name='gardenGlows';
  glows.frustumCulled=false;
  glows.renderOrder=4;
  glows.onBeforeRender=renderer=>renderer.getDrawingBufferSize(haloMat.uniforms.viewport.value);
  root.add(glows);
  for(const {geometry,material,items} of families.values()){
    const mesh=new T.InstancedMesh(geometry,material,items.length);
    items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color);});
    mesh.castShadow=material===lit;mesh.receiveShadow=true;
    mesh.computeBoundingSphere();root.add(mesh);
  }
  return time=>{
    dots.forEach(([x,y,z,phase],j)=>{
      const i=lights.length+j;
      positions.setXYZ(i,x+.39*Math.sin(time*.69+phase),y+.23*Math.sin(time*.83+phase*3.),z+.36*Math.cos(time*.57+phase));
      const pulse=.5+.5*Math.sin(time*1.23+phase*3.);
      strengths.setX(i,.12+.86*pulse*pulse);
    });
    positions.needsUpdate=true;
    strengths.needsUpdate=true;
  };
}
