import {Euler,Quaternion} from './three.module.min.js';

const noMotion=()=>{};

export function createStrideAccessories(scene,clips) {
  const hair=scene.getObjectByName('DFY_Hair_API_Generated');
  if(!hair?.isSkinnedMesh||!hair.skeleton)return noMotion;
  const chain=/^Back_(\d\d)_[LR]_(0[1-5])$/;
  const bones=hair.skeleton.bones.filter(b=>chain.test(b.name));
  // This layer is specific to the supplied 17-lock hairstyle. Never override
  // animation authored for any of its strands, including in an edited GLB.
  if(bones.length!==85||clips.some(c=>c.tracks.some(t=>t.name.includes('Back_'))))return noMotion;

  const joints=bones.map(bone=>{
    const [,lock,section]=bone.name.match(chain);
    const basis=bone.getWorldQuaternion(new Quaternion());
    return {bone,rest:bone.quaternion.clone(),basis,inverse:basis.clone().invert(),
      delay:(Number(section)-1)*.34+Math.sin(Number(lock)*.45)*.16,
      gain:[.44,.79,.98,.88,.61][Number(section)-1]};
  });
  const euler=new Euler(),rock=new Quaternion();
  let active=false,releaseAge=0,lastPhase=0,lastWeight=0,lastRate=1;
  const releaseDuration=.21;
  return (mode,cycles,intensity=1,dt=0,seek=false)=>{
    const walking=mode==='walk'||mode==='run';
    let phase,weight;
    if(walking&&!seek&&intensity>0&&Number.isFinite(cycles)){
      phase=cycles*2*Math.PI;
      weight=Math.min(1,intensity)*(mode==='run'?1.23:1);
      if(active&&releaseAge===0&&dt>0){
        const delta=phase-lastPhase;
        const step=Math.atan2(Math.sin(delta),Math.cos(delta));
        if(step>0)lastRate=Math.min(2.8,step/(2*Math.PI*dt));
      }else lastRate=mode==='run'?1.6:1;
      active=true;releaseAge=0;lastPhase=phase;lastWeight=weight;
    }else{
      releaseAge+=Math.max(0,dt);
      if(mode==='idle'&&!seek&&active&&releaseAge<releaseDuration){
        const u=releaseAge/releaseDuration;
        // Integrating a linearly slowing stride keeps the final swing continuous.
        phase=lastPhase+2*Math.PI*lastRate*releaseAge*(1-u*.5);
        weight=lastWeight*(1-u*u*(3-2*u));
      }else{
        if(active)for(const {bone,rest} of joints)bone.quaternion.copy(rest);
        active=false;return;
      }
    }
    for(const {bone,basis,inverse,rest,delay,gain} of joints){
      const t=phase-delay,a=weight*gain;
      // Each footfall lifts the hair slightly; lateral sway follows one full
      // left/right stride. Phase lag increases along the actual weighted chain.
      rock.setFromEuler(euler.set((.010+.015*Math.sin(2*t-.5))*a,0,.042*Math.sin(t)*a));
      bone.quaternion.copy(rest).multiply(inverse).multiply(rock).multiply(basis);
    }
  };
}
