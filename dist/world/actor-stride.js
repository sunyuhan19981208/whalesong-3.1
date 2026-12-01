import * as T from './three.module.min.js';

export const WALK_SPEED=2.15;
export const JOG_SPEED=5.1;

// Both rig types use the same continuous gait envelope, including while the
// controller changes its walk/run label halfway through an acceleration.
export function jogBlend(speed){
  return T.MathUtils.smoothstep(speed,WALK_SPEED,JOG_SPEED);
}
const TAU=2*Math.PI;
const {clamp,lerp,smoothstep}=T.MathUtils;
const ease=t=>t*t*(3-2*t);

// Sample the lowest skinned vertex in cross-sections of each boot. This
// distinguishes a high heel, a flat sole and an upturned toe without relying
// on an ankle bone's origin being the same height or pitch on every character.
function measureSoles(scene,legs) {
  const v=new T.Vector3();
  for(const leg of legs)leg.sole=[];
  scene.traverse(mesh=>{
    if(!mesh.isSkinnedMesh)return;
    const {skinIndex,skinWeight,position}=mesh.geometry.attributes;
    const footIndex=legs.map(leg=>mesh.skeleton.bones.indexOf(leg.foot));
    const shinIndex=legs.map(leg=>mesh.skeleton.bones.indexOf(leg.shin.joint));
    if(footIndex.some(index=>index<0))return;
    const weights=[0,0,0,0],indices=[0,0,0,0],legWeight=[0,0];
    for(let i=0;i<position.count;i++){
      legWeight.fill(0);
      for(let k=0;k<4;k++){
        indices[k]=skinIndex.getComponent(i,k);weights[k]=skinWeight.getComponent(i,k);
        for(let side=0;side<2;side++)
          if(indices[k]===footIndex[side]||indices[k]===shinIndex[side])legWeight[side]+=weights[k];
      }
      const side=legWeight[0]>=legWeight[1]?0:1;
      if(legWeight[side]<.04)continue;
      const leg=legs[side];
      mesh.getVertexPosition(i,v);mesh.localToWorld(v);v.sub(leg.home);
      if(v.y>leg.length*.24||Math.abs(v.x)>leg.length*.23||
          v.z<-.27*leg.length||v.z>.37*leg.length)continue;
      // In the supplied theatre conversions several toe caps are partly
      // weighted to the skirt or the opposite shin. Transfer that influence
      // to the boot and blend back into the original ankle/stocking weights.
      const ankle=1-smoothstep(v.y/leg.length,-.025,.24);
      let replace=-1,freed=0,smallest=0;
      for(let k=0;k<4;k++){
        if(indices[k]===footIndex[side])replace=k;
        else{
          const keep=1-ankle;
          freed+=weights[k]*(1-keep);weights[k]*=keep;
        }
        if(weights[k]<weights[smallest])smallest=k;
      }
      if(replace<0){replace=smallest;indices[replace]=footIndex[side];}
      weights[replace]+=freed;
      skinWeight.setXYZW(i,...weights);skinIndex.setXYZW(i,...indices);
      if(v.y>0 || weights[replace]<.55)continue;
      const bin=clamp(Math.floor((v.z/leg.length+.30)*22),0,17);
      if(!leg.sole[bin]||v.y<leg.sole[bin].y)leg.sole[bin]=v.clone();
    }
    skinWeight.needsUpdate=true;skinIndex.needsUpdate=true;
  });
  for(const leg of legs){
    leg.sole=leg.sole.filter(Boolean);
    if(!leg.sole.length)leg.sole.push(new T.Vector3(0,-leg.home.y,0));
  }
}

export function createActorStride(scene,model,bones,turn,armRest) {
  const names=['C01_Full_Animation_Mesh','C05_Opening_Working_Mesh','C03_Opening_Working_Mesh','C06_Full_Working_Mesh','DFY_Hair_API_Generated'];
  if(!names.some(name=>scene.getObjectByName(name)))return null;
  const root=model.parent,hips=bones.hips;
  if(!hips)return null;
  const v=()=>new T.Vector3(),quat=()=>new T.Quaternion();
  const legs=[];
  const hipRest=hips.position.clone();
  const hipBasis=new T.Matrix3().setFromMatrix4(hips.parent.matrixWorld).invert();
  const rootInverse=new T.Matrix4(),rootQ=quat(),parentQ=quat(),targetQ=quat();
  const knee=v(),axis=v(),pole=v(),direction=v(),delta=v();
  const rollQ=quat(),euler=new T.Euler();
  let gradeX=0,gradeZ=0;
  function segment(start,end){
    const from=start.getWorldPosition(v()),to=end.getWorldPosition(v());
    return {joint:start,direction:to.clone().sub(from).normalize(),length:to.distanceTo(from),basis:start.getWorldQuaternion(quat())};
  }
  for(const side of ['left','right']){
    const thigh=bones[side+'UpperLeg'],shin=bones[side+'LowerLeg'],foot=bones[side+'Foot'];
    if(!thigh||!shin||!foot)return null;
    const upper=segment(thigh,shin),lower=segment(shin,foot);
    legs.push({side,sign:side==='left'?1:-1,thigh:upper,shin:lower,foot,length:upper.length+lower.length,
      footQ:foot.getWorldQuaternion(quat()),home:foot.getWorldPosition(v()),hip:v(),target:v(),
      footRotation:quat(),start:v(),plant:v(),anchored:false});
  }
  measureSoles(scene,legs);
  const length=(legs[0].length+legs[1].length)/2;
  const sculpt=hips.name.toLowerCase()==='pelvis';
  let phase=0,speed=0;
  function prepare(slope){
    root.updateWorldMatrix(true,false);
    rootInverse.copy(root.matrixWorld).invert();root.getWorldQuaternion(rootQ);
    gradeX=clamp(slope?.x||0,-.52,.52);
    gradeZ=clamp(slope?.z||0,-.52,.52);
  }
  function orient(joint,q){
    joint.parent.getWorldQuaternion(parentQ).invert();
    joint.quaternion.copy(parentQ).multiply(rootQ).multiply(q);
  }
  function aim(segment,from,to){
    direction.subVectors(to,from).normalize();
    targetQ.setFromUnitVectors(segment.direction,direction).multiply(segment.basis);
    orient(segment.joint,targetQ);
  }
  function footTarget(leg,x,z,lift,roll){
    rollQ.setFromEuler(euler.set(roll-Math.atan(gradeZ),0,Math.atan(gradeX),'ZXY'));
    let bottom=Infinity;
    for(const point of leg.sole){
      delta.copy(point).applyQuaternion(rollQ);
      bottom=Math.min(bottom,delta.y-gradeX*delta.x-gradeZ*delta.z);
    }
    leg.target.set(x,gradeX*x+gradeZ*z+lift-bottom,z);
    leg.footRotation.copy(rollQ).multiply(leg.footQ);
  }
  function solveLegs(x,lower,z){
    hips.position.copy(hipRest).add(delta.set(x,-lower,z).applyMatrix3(hipBasis));
    let correction=0;
    for(const leg of legs){
      leg.thigh.joint.getWorldPosition(leg.hip).applyMatrix4(rootInverse);
      const dx=leg.hip.x-leg.target.x,dz=leg.hip.z-leg.target.z;
      // Lower the pelvis before extending a limb beyond its measured reach.
      // Keeping a small reserve prevents a knee snapping straight at heel strike.
      const maxHeight=Math.sqrt(Math.max(0,(leg.length*.995)**2-dx*dx-dz*dz));
      correction=Math.max(correction,leg.hip.y-leg.target.y-maxHeight);
    }
    hips.position.add(delta.set(0,-correction,0).applyMatrix3(hipBasis));
    for(const leg of legs){
      const hip=leg.hip,target=leg.target;
      hip.y-=correction;
      axis.subVectors(target,hip);
      const upper=leg.thigh.length,lower=leg.shin.length;
      const dist=clamp(axis.length(),Math.abs(upper-lower)+.0001,upper+lower-.0001);
      axis.normalize();target.copy(hip).addScaledVector(axis,dist);
      pole.set(leg.sign*.075,0,1);
      pole.addScaledVector(axis,-axis.dot(pole)).normalize();
      const along=(upper*upper-lower*lower+dist*dist)/(2*dist);
      knee.copy(hip).addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,upper*upper-along*along)));
      aim(leg.thigh,hip,knee);aim(leg.shin,knee,target);
      orient(leg.foot,leg.footRotation);
    }
  }
  function step(mode,dt,input,worldSpeed,slope){
    prepare(slope);
    const run=mode==='run';
    const desired=Number.isFinite(worldSpeed)?Math.max(0,worldSpeed)/Math.max(.01,Math.abs(root.scale.y)):
      (run?JOG_SPEED:WALK_SPEED)*clamp(input,0,1);
    speed=lerp(speed,desired,1-Math.exp(-dt*22));
    const runMix=jogBlend(speed),sprint=smoothstep(speed,JOG_SPEED,10.5);
    const rate=speed/length,intensity=smoothstep(speed,0,.65);
    const walkingCadence=clamp(.68+.22*Math.sqrt(rate)+.070*rate,.68,1.36);
    const cadence=lerp(walkingCadence,Math.min(2.48,.89+.40*Math.sqrt(rate)+.14*sprint),runMix);
    phase=(phase+dt*cadence*intensity)%1;
    const reach=length*(.58+.055*sprint);
    const contact=Math.min(lerp(.575,.42,runMix),2*reach*cadence/Math.max(.01,speed));
    const travel=speed*contact/cadence,beat=TAU*phase;
    const support=Math.cos(beat-Math.PI*contact);
    const rise=Math.cos(2*(beat-Math.PI*contact));
    // Walking vaults over the stance foot; running compresses on loading and
    // extends through toe-off. Each uses its own double-frequency pelvis arc.
    const settle=length*lerp(.070-.048*rise,.103+.038*rise+.044*sprint,runMix)*intensity;
    const lag=Math.cos(beat-Math.PI*contact-.23)*intensity;
    turn('hips',.018+.039*runMix+.035*sprint,.10*support*intensity,-.049*support*intensity);
    turn('spine',.005+.038*runMix+.039*sprint,-.11*lag,.050*lag);
    turn('chest',-.017-.020*runMix,-.061*lag,.011*lag);
    turn('neck',-.029*runMix-.018*sprint,.039*lag,-.015*lag);
    turn('head',-.014*runMix+.012*rise*intensity,.042*lag,-.011*lag);
    // Let tails follow the pelvis a fraction of a step late. Small offsets
    // accumulate along the chain without swinging the whole body sideways.
    turn('tailBase',-.045+.032*rise*intensity,.057*Math.sin(beat-.29)*intensity,.018*lag);
    turn('tailMid',-.039+.032*Math.cos(2*beat-.61)*intensity,.061*Math.sin(beat-.60)*intensity,0);
    turn('tailTip',-.037+.038*Math.cos(2*beat-.85)*intensity,.071*Math.sin(beat-.88)*intensity,0);
    for(let i=0;i<legs.length;i++){
      const leg=legs[i],{side,sign}=leg;
      const t=(phase+i*.5)%1,ground=t<contact;
      const u=ground?t/contact:(t-contact)/(1-contact);
      const swing=ground?0:Math.sin(Math.PI*u);
      const advance=travel*(ground?.5-u:ease(u)-.5);
      const remaining=1-u;
      const follow=ground?0:speed*(1-contact)/cadence*
        (remaining*Math.exp(-remaining/.047)-u*Math.exp(-u/.047));
      const heel=lerp(-.22,-.07,runMix),toe=lerp(.46,.55+.10*sprint,runMix);
      const roll=ground?heel*(1-smoothstep(u,0,.20))+toe*smoothstep(u,.56,1):
        lerp(toe,heel,ease(u))+.15*swing;
      const lift=leg.length*lerp(.105,.218+.12*sprint,runMix)*swing**1.55*(1.42-.80*u)*intensity;
      footTarget(leg,leg.home.x+sign*.017*length*swing,leg.home.z+advance+follow,lift,roll*intensity);
      const armWave=Math.cos(TAU*(t-contact*.40)-.09);
      const wristWave=Math.cos(TAU*(t-contact*.40)-.34);
      const arm=armRest[side],spread=-1.32-(arm?.angle??0);
      const lowerArm=sculpt?clamp(spread,-.11,.15):spread;
      // The carrying hand stays close to the hip. Let the free hand float a
      // little higher on recovery, with a wrist that lags the elbow.
      const carrying=side==='right';
      const angle=lerp(.31,(carrying?.46:.58)+.12*sprint,runMix)*armWave*intensity;
      turn(side+'Shoulder',0,-sign*.072*armWave*intensity,sign*.020*swing);
      turn(side+'UpperArm',angle-.055-.035*runMix,-sign*.055*runMix,(arm?.sign??sign)*lowerArm);
      turn(side+'LowerArm',-(.17+(carrying?.46:.63)*runMix+.17*(1-armWave)*intensity));
      turn(side+'Hand',-.065-.05*runMix,sign*.06*wristWave,sign*.026*wristWave*runMix);
      turn(side+'Skirt',-(advance/length)*.55,sign*swing*.035,sign*swing*.037);
    }
    solveLegs(length*.039*support*intensity,settle,0);
    return {phase,intensity,jog:runMix};
  }
  function beginBrace(){
    for(const leg of legs){
      leg.foot.getWorldPosition(leg.start);
      leg.plant.copy(leg.start);leg.anchored=false;
    }
  }
  function brace(p,action,slope){
    prepare(slope);
    const crouch=p[15],shift=p[16],t=action.progress;
    const hit=action.contact??.42;
    for(const leg of legs){
      const lead=leg.side==='right';
      const end=lead?hit*.84:.88;
      const start=lead?0:.60;
      const u=clamp((t-start)/(end-start),0,1);
      const x=leg.home.x+leg.sign*.095*length;
      const z=leg.home.z+(lead?.24:-.20)*length;
      if(!leg.anchored){
        // The lead foot steps into the swing. The rear foot pushes against
        // its world-space contact while the character lunges, then follows.
        delta.set(x,0,z).applyMatrix4(root.matrixWorld);
        leg.plant.lerpVectors(leg.start,delta,ease(u));
        leg.anchored=t>=end;
      }
      delta.copy(leg.plant).applyMatrix4(rootInverse);
      const localX=clamp(delta.x,leg.home.x-.42*length,leg.home.x+.42*length);
      const localZ=clamp(delta.z,leg.home.z-.69*length,leg.home.z+.69*length);
      const swing=Math.sin(Math.PI*u);
      const lift=(lead?.085:.060)*length*swing*swing;
      const toePush=lead?0:.26*smoothstep(shift,-.1,.9)*(1-ease(u));
      footTarget(leg,localX,localZ,lift,toePush);
      turn(leg.side+'Skirt',-.14-crouch*.34-(lead?.08:-.08)*shift,-p[1]*.09,leg.sign*.045);
    }
    solveLegs(-length*.075*shift,length*(.081+.26*crouch),length*.125*shift);
  }
  return {step,beginBrace,brace,reset(seek){speed=0;if(seek)phase=0;}};
}
