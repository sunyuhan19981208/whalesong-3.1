import * as T from './three.module.min.js';
import {castSeal, cleaveShape, dangerShape, rippleShape, slashShape, spellShape, thrustShape} from './element-shapes.js';

const TAU=Math.PI*2;
const clamp=T.MathUtils.clamp;
const easeOut=t=>1-(1-t)**3;
const smooth=t=>t*t*(3-2*t);
const white=new T.Color('#fffcf0');

function ink(color,painted=false) {
  return new T.MeshBasicMaterial({
    color, vertexColors:painted, transparent:true, depthWrite:false,
    toneMapped:false, side:T.DoubleSide
  });
}

export function createEffects(scene,{reduced=()=>false,constrained=()=>false,groundHeight}={}) {
  const fx=[], labels=[], fly=document.querySelector('#floats');
  const projection=new T.Vector3(), dummy=new T.Object3D(), tint=new T.Color();
  const glint=new T.OctahedronGeometry(1);
  const ring=rippleShape(), slash=slashShape();

  function release(effect) {
    effect.mesh.removeFromParent();
    effect.mesh.traverse(part=>{
      part.material?.dispose();
      if(part.userData.temporaryGeometry)part.geometry.dispose();
      if(part.isInstancedMesh)part.dispose();
    });
  }

  function add(mesh,duration,update,done,liveProgress) {
    // Keep enemy warnings alive if several characters trigger particles on the same tick.
    const limit=constrained()?25:47;
    if(fx.length>=limit) {
      const oldest=fx.findIndex(item=>!item.liveProgress);
      if(oldest<0){release({mesh});return}
      release(fx[oldest]);fx.splice(oldest,1);
    }
    mesh.name='combat-effect';
    scene.add(mesh);
    update(0);
    fx.push({mesh,duration,age:0,update,done,liveProgress});
  }

  function stars(x,y,z,color,count=12,power=1) {
    const quiet=reduced(), lean=constrained()||quiet;
    const n=Math.max(1,Math.min(lean?10:28,quiet?Math.ceil(count*.34):lean?Math.ceil(count*.67):count));
    const petals=new T.InstancedMesh(glint,ink(0xffffff),n);
    petals.position.set(x,y,z);
    petals.frustumCulled=false;
    const particles=[], base=new T.Color(color);
    for(let i=0;i<n;i++) {
      const a=i*2.39996+.37;
      const speed=power*(.52+((i*37+11)%23)/13), lift=.6+((i*11+5)%17)/12;
      const dx=Math.sin(a)*speed, dz=Math.cos(a)*speed;
      const spin=Math.atan2(dx,dz);
      const size=.039+((i*7+3)%11)*.005;
      particles.push({dx,dy:lift*power,dz,size,spin});
      tint.copy(base).lerp(white,i%4===0?.78:.09*(i%4));
      petals.setColorAt(i,tint);
    }
    add(petals,quiet?.39:.60,t=>{
      const speed=easeOut(t),tail=Math.max(.001,(1-t)**.64);
      for(let i=0;i<n;i++) {
        const p=particles[i];
        dummy.position.set(p.dx*speed,p.dy*speed-1.1*t*t,p.dz*speed);
        dummy.rotation.set(.72-.68*t,p.spin,t*.7-p.spin*.2,'YXZ');
        dummy.scale.set(p.size*tail,p.size*(2.1-.64*t)*tail,p.size*tail);
        dummy.updateMatrix();
        petals.setMatrixAt(i,dummy.matrix);
      }
      petals.instanceMatrix.needsUpdate=true;
      petals.material.opacity=1-smooth(t);
    });
  }

  function wave(x,y,z,color,size=3,life=.48) {
    const mesh=new T.Mesh(ring,ink(color,true));
    mesh.position.set(x,y+.05,z);
    const quiet=reduced();
    add(mesh,life,t=>{
      const r=size*((quiet?.53:.12)+(quiet?.47:.88)*easeOut(t));
      mesh.scale.setScalar(r);
      mesh.rotation.y=t*(quiet?0:.27);
      mesh.material.opacity=(quiet?.72:.95)*(1-smooth(t));
    });
  }

  function strike(x,y,z,yaw,color,combo=0) {
    const quiet=reduced();
    if(combo===3) {
      const thrust=new T.Mesh(thrustShape(),ink(color,true));
      thrust.rotation.y=yaw;
      add(thrust,quiet?.18:.26,t=>{
        const extension=easeOut(t), push=quiet?.30:.04+.65*extension;
        thrust.position.set(x+push*Math.sin(yaw),y+1.20,z+push*Math.cos(yaw));
        thrust.scale.set(1,1,.64+.48*extension);
        thrust.material.opacity=(quiet?.73:1)*(1-smooth(t));
      });
      return;
    }
    const mesh=new T.Mesh(slash,ink(color,true));
    const hand=combo===2?-1:1;
    mesh.position.set(x,y+1.06,z);
    mesh.rotation.order='YXZ';
    mesh.rotation.x=-.18;
    mesh.rotation.z=-.51;
    const radius=combo===2?1.92:1.82;
    add(mesh,quiet?.24:.34,t=>{
      const travel=easeOut(t);
      mesh.rotation.y=yaw+hand*(-.84+1.52*travel);
      const size=radius*(quiet?.98:.80+.20*travel);
      mesh.scale.set(size*hand,size,size);
      mesh.material.opacity=(1-smooth(clamp((t-.24)/.76,0,1)))*(quiet?.70:1);
    });
  }

  function cast(x,y,z,yaw,hero,color,burst=false) {
    const quiet=reduced(), seal=new T.Mesh(castSeal(hero),ink(color,true));
    const size=burst?1.85:1.14, distance=burst?.28:.80;
    seal.rotation.y=yaw;
    seal.renderOrder=2;
    add(seal,burst?.63:.40,t=>{
      const open=easeOut(Math.min(1,t/.55));
      const forward=distance+(quiet?0:.38*t*t);
      seal.position.set(x+Math.sin(yaw)*forward,y+(burst?2.04:1.51)+open*.20,z+Math.cos(yaw)*forward);
      const scale=size*(quiet?1:.40+.60*open+.09*t);
      seal.scale.set(scale,scale*(quiet?1:.68+.32*open),scale);
      seal.material.opacity=(quiet?.75:1)*(1-smooth(clamp((t-.47)/.53,0,1)));
    });
  }

  function impact(x,y,z,yaw,color,{heavy=false,magic=false,element='',sound=true}={}) {
    const quiet=reduced(), n=quiet?5:constrained()?8:heavy?17:12;
    const sparks=new T.InstancedMesh(glint,ink(0xffffff),n);
    sparks.position.set(x,y,z);
    sparks.rotation.y=yaw;
    sparks.frustumCulled=false;
    const base=new T.Color(color), rays=[];
    for(let i=0;i<n;i++) {
      const a=TAU*(i+.21*Math.sin(3.1*i))/n;
      const direction=new T.Vector3(Math.cos(a),Math.sin(a)*.83,.18+.65*Math.sin(i*2.64+.4)).normalize();
      rays.push({dir:direction,travel:.52+.62*((i*17)%11)/10,wide:i%3===0?1.4:1});
      sparks.setColorAt(i,tint.copy(base).lerp(white,i%3===0?.94:.29));
    }
    const up=new T.Vector3(0,1,0);
    add(sparks,heavy?.35:.26,t=>{
      const motion=easeOut(t), reach=(heavy?1.34:1)*(quiet?.45:1);
      for(let i=0;i<n;i++) {
        const ray=rays[i];
        dummy.position.copy(ray.dir).multiplyScalar((.06+ray.travel*motion)*reach);
        dummy.quaternion.setFromUnitVectors(up,ray.dir);
        const width=(heavy?.084:.057)*ray.wide*(1-.88*t);
        dummy.scale.set(width,(.26+.24*ray.travel)*(1-motion*.81)*reach,width*.75);
        dummy.updateMatrix();sparks.setMatrixAt(i,dummy.matrix);
      }
      sparks.instanceMatrix.needsUpdate=true;
      sparks.material.opacity=1-smooth(clamp((t-.26)/.74,0,1));
    });
    if(sound)globalThis.playCombatImpact?.(heavy,magic,element);
  }

  function skillRelease(x,y,z,yaw,hero,color,range,duration) {
    const quiet=reduced();
    if(hero==='grok') {
      const fan=new T.Mesh(cleaveShape(),ink(color,true));
      fan.position.set(x,y+.73,z);fan.rotation.y=yaw;
      add(fan,quiet?.20:.31,t=>{
        fan.scale.set(range,1,range);
        fan.material.opacity=(quiet?.70:1)*(1-smooth(t));
      });
      return;
    }
    const lifetime=duration+.15;
    if(hero==='minimax') {
      const pulse=new T.Mesh(ring,ink(color,true));
      add(pulse,lifetime,t=>{
        const age=t*lifetime,progress=Math.min(1,age/duration);
        pulse.position.set(x,y+.56+.24*Math.sin(progress*Math.PI),z);
        pulse.scale.setScalar(Math.max(.01,range*progress));
        pulse.material.opacity=(quiet?.65:.96)*(1-smooth(clamp((age-duration)/.15,0,1)));
      });
      return;
    }
    if(hero==='gpt') {
      const spear=new T.Mesh(thrustShape(),ink(color,true)), dx=Math.sin(yaw),dz=Math.cos(yaw);
      spear.rotation.y=yaw;
      add(spear,lifetime,t=>{
        const age=t*lifetime,tip=range*Math.min(1,age/duration),length=Math.min(tip,quiet?1.9:3.8);
        spear.position.set(x+dx*(tip-length),y+1.14,z+dz*(tip-length));
        spear.scale.set(quiet?1.45:2.0,1.5,Math.max(.001,length/2.25));
        spear.material.opacity=(quiet?.75:1)*(1-smooth(clamp((age-duration)/.15,0,1)));
      });
    }
  }

  function shot(x,y,z,tx,ty,tz,color,element='',isSkill=false,hero='') {
    const quiet=reduced(), rich=!quiet&&!constrained();
    const root=new T.Group(), body=new T.Mesh(spellShape(element,hero),ink(0xffffff,true));
    const start=new T.Vector3(x,y,z),end=new T.Vector3(tx,ty,tz), aim=new T.Vector3();
    const distance=start.distanceTo(end);
    root.add(body);
    // Instanced wake diamonds trace the path; the actual projectile stays readable in low FX.
    const count=rich?(isSkill?8:5):0;
    let wake;
    if(count) {
      wake=new T.InstancedMesh(glint,ink(color),count);
      wake.frustumCulled=false;
      root.add(wake);
    }
    const size=(isSkill?1.46:.94)*(element==='electric'?1.18:1);
    const arc=element==='water'?.64:element==='grass'?.49:element==='rock'?.29:.13;
    const duration=clamp(.20+.015*distance,.22,isSkill?.44:.34);
    add(root,duration,t=>{
      const travel=t*(1.17-.17*t);
      const height=quiet?0:arc*Math.sin(Math.PI*travel);
      root.position.lerpVectors(start,end,travel);root.position.y+=height;
      aim.copy(end).sub(start);
      if(!quiet)aim.y+=arc*Math.PI*Math.cos(Math.PI*travel);
      if(aim.lengthSq()>.0001)root.lookAt(aim.add(root.position));
      const swell=size*(.76+.24*Math.sin(Math.PI*t));
      body.scale.setScalar(swell);
      if(element==='electric')body.rotation.z=.45;
      else if(element==='wind'||element==='rock')body.rotation.z=quiet?.3:.3+travel*1.3;
      else if(element==='water')body.rotation.z=quiet?0:Math.sin(t*5)*.16;
      if(wake) {
        for(let i=0;i<count;i++) {
          const k=(i+1)/count, angle=k*7.3+t*3.5;
          const r=k*.17*(isSkill?1.7:1);
          dummy.position.set(Math.sin(angle)*r,Math.cos(angle)*r,-k*Math.min(distance*travel,(isSkill?2.1:1.37)));
          dummy.rotation.set(0,angle,.13);
          const w=.045*(1-.72*k)*swell;
          dummy.scale.set(w,w,w*(3+2*k));dummy.updateMatrix();wake.setMatrixAt(i,dummy.matrix);
        }
        wake.instanceMatrix.needsUpdate=true;
        wake.material.opacity=.76*(1-.45*t);
      }
    });
    return duration;
  }

  function burst(x,y,z,color,element,radius=11,hero='') {
    const quiet=reduced(), lean=quiet||constrained();
    wave(x,y,z,color,radius,quiet?.55:.82);
    // An elemental crest crests into orbit, leaving the centre free for the player silhouette.
    const n=lean?3:6, marks=new T.InstancedMesh(spellShape(element,hero),ink(0xffffff,true),n);
    marks.position.set(x,y,z);marks.frustumCulled=false;
    add(marks,quiet?.58:.94,t=>{
      const open=easeOut(t), outward=(.12+.62*open)*radius;
      const arc=quiet?.24:1.28;
      for(let i=0;i<n;i++) {
        const a=TAU*(i+.25)/n+open*arc;
        const lift=.20+(quiet?.7:1.6)*Math.sin(t*Math.PI);
        dummy.position.set(Math.sin(a)*outward,lift,Math.cos(a)*outward);
        dummy.rotation.set(-.16*(1-t),a+.55+open*.35,-.19,'YXZ');
        const s=(quiet?1.05:1.45)*(.69+.50*Math.sin(Math.PI*t));
        dummy.scale.setScalar(s);dummy.updateMatrix();marks.setMatrixAt(i,dummy.matrix);
      }
      marks.instanceMatrix.needsUpdate=true;
      marks.material.opacity=1-smooth(clamp((t-.46)/.54,0,1));
    });
  }

  function warning(x,y,z,radius,progress) {
    const mesh=new T.Mesh(dangerShape(x,y,z,radius,groundHeight),ink(0xffffff,true));
    mesh.userData.temporaryGeometry=true;
    mesh.position.set(x,y,z);
    mesh.renderOrder=3;
    // Winding up is stopped by gameplay stuns, so the tell reads the attack clock.
    add(mesh,Infinity,t=>{
      mesh.material.opacity=.54+.43*smooth(t);
      mesh.material.color.setRGB(1,.83+.17*t,.79+.21*t);
    },null,progress);
  }

  function label(x,y,z,word,color,{tag='',heavy=false}={}) {
    if(!fly)return;
    const limit=constrained()?9:18;
    if(labels.length>=limit)labels.shift().el.remove();
    const el=document.createElement('span');
    el.className=heavy?'damage damage-heavy':'damage';
    el.style.color=color;
    if(tag) {
      const caption=document.createElement('small');
      caption.textContent=tag;el.appendChild(caption);
    }
    el.appendChild(document.createTextNode(word));fly.appendChild(el);
    const near=labels.filter(f=>Math.abs(f.x-x)+Math.abs(f.z-z)<1.8&&f.age<.48).length;
    const lane=near?(near%2?1:-1)*Math.ceil(near/2):0;
    labels.push({el,x,y,z,age:0,lane,life:heavy||tag?1.05:.84});
  }

  function advance(dt,camera,width,height) {
    for(let i=fx.length-1;i>=0;i--) {
      const effect=fx[i];
      effect.age+=dt;
      const t=effect.liveProgress?effect.liveProgress():effect.age/effect.duration;
      if(t==null||(!effect.liveProgress&&t>=1)) {
        release(effect);fx.splice(i,1);effect.done?.();continue;
      }
      effect.update(clamp(t,0,1));
    }
    for(let i=labels.length-1;i>=0;i--) {
      const f=labels[i];f.age+=dt;
      if(f.age>=f.life){f.el.remove();labels.splice(i,1);continue}
      const t=f.age/f.life,motion=easeOut(t),quiet=reduced();
      projection.set(f.x,f.y+motion*(quiet?.20:.73),f.z).project(camera);
      f.el.hidden=Math.abs(projection.z)>1;
      f.el.style.left=((projection.x*.5+.5)*width+(17+motion*7)*f.lane)+'px';
      f.el.style.top=((.5-projection.y*.5)*height-10*Math.abs(f.lane))+'px';
      const size=quiet?1:1+.23*Math.exp(-17*t)*Math.sin(21*t+.7);
      f.el.style.transform='translate(-50%,-50%) scale('+size+')';
      f.el.style.opacity=String(1-smooth(clamp((t-.61)/.39,0,1)));
    }
  }
  return {wave,stars,cast,skillRelease,impact,shot,strike,burst,warning,label,advance};
}
