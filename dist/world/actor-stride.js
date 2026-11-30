import * as T from './three.module.min.js';

const TAU=2*Math.PI;
const clamp=T.MathUtils.clamp;
const lerp=T.MathUtils.lerp;
const ease=t=>t*t*(3-2*t);

// The supplied actors have very different leg lengths and bone-roll conventions.
// Solve in character space, with all targets measured from the particular rest rig.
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
  const hip=v(),target=v(),knee=v(),axis=v(),pole=v(),direction=v(),delta=v();
  function segment(start,end){
    const from=start.getWorldPosition(v()),to=end.getWorldPosition(v());
    return {joint:start,direction:to.clone().sub(from).normalize(),length:to.distanceTo(from),basis:start.getWorldQuaternion(quat())};
  }
  for(const side of ['left','right']){
    const thigh=bones[side+'UpperLeg'],shin=bones[side+'LowerLeg'],foot=bones[side+'Foot'];
    if(!thigh||!shin||!foot)return null;
    legs.push({side,thigh:segment(thigh,shin),shin:segment(shin,foot),foot,
      footQ:foot.getWorldQuaternion(quat()),home:foot.getWorldPosition(v())});
  }
  const length=legs.reduce((sum,leg)=>sum+leg.thigh.length+leg.shin.length,0)/2;
  let phase=0,speed=0,runMix=0,fast=0;
  function orient(joint,q){
    joint.parent.getWorldQuaternion(parentQ).invert();
    joint.quaternion.copy(parentQ).multiply(rootQ).multiply(q);
  }
  function aim(segment,from,to){
    direction.subVectors(to,from).normalize();
    targetQ.setFromUnitVectors(segment.direction,direction).multiply(segment.basis);
    orient(segment.joint,targetQ);
  }
  function step(mode,dt,input,worldSpeed,slope){
    const run=mode==='run';
    const desired=Number.isFinite(worldSpeed)?Math.max(0,worldSpeed)/Math.max(.01,Math.abs(root.scale.y)):
      (run?4.55:1.75)*clamp(input,0,1);
    speed=lerp(speed,desired,1-Math.exp(-dt*19));
    fast=lerp(fast,run?1:0,1-Math.exp(-dt*6));
    const pace=clamp(speed/(length*9),0,1);
    runMix=lerp(runMix,Math.max(run?.83:0,T.MathUtils.smoothstep(speed/length,3,8)),1-Math.exp(-dt*9));
    const intensity=T.MathUtils.smoothstep(speed,0,.95);
    const cadence=lerp(.70,1.76+.20*fast,T.MathUtils.smoothstep(speed/length,.15,10));
    phase=(phase+dt*cadence*intensity)%1;
    const beat=TAU*phase;
    // Faster travel uses longer reaches and shorter ground contact. Cap cycle
    // frequency so full movement and dash still have a readable swing phase.
    const reach=length*lerp(.26,.61,pace);
    const contact=clamp(2*reach*cadence/Math.max(.01,speed),.32-.035*fast,.60);
    const travel=Math.min(2*reach,speed*contact/cadence);
    // With very short legs at the game's maximum speed, the foot begins and
    // ends support with a heel/toe roll. Match travel exactly in mid-stance.
    const slopeRatio=travel>0?clamp(speed*contact/(cadence*travel),1,3.5):1;
    const locked=Math.min(.36,.80/slopeRatio);
    const outer=(1-locked*slopeRatio)/(1-locked);
    const sway=Math.sin(beat+Math.PI*(.5-contact));
    const settle=length*(.035+.135*pace+.035*Math.cos(2*beat-TAU*contact))*intensity;
    hips.position.copy(hipRest).add(delta.set(.041*length*sway*intensity,-settle,0).applyMatrix3(hipBasis));
    turn('hips',.025+.067*runMix,.115*sway*intensity,-.053*sway*intensity);
    turn('spine',.016+.055*runMix,-.16*sway*intensity,.044*sway*intensity);
    turn('chest',-.022,-.082*sway*intensity,.024*sway*intensity);
    turn('neck',-.055*runMix,.050*sway*intensity,-.021*sway*intensity);
    turn('head',-.020*runMix+.013*Math.cos(2*beat),.048*sway*intensity,0);
    root.updateWorldMatrix(true,false);rootInverse.copy(root.matrixWorld).invert();root.getWorldQuaternion(rootQ);
    for(let i=0;i<legs.length;i++){
      const leg=legs[i],side=leg.side,sign=i===0?1:-1;
      const t=(phase+i*.5)%1,ground=t<contact;
      const u=ground?t/contact:(t-contact)/(1-contact);
      const swing=ground?0:Math.sin(Math.PI*u);
      const edge=(1-locked)*.5;
      const planted=u<edge?u*outer:u<1-edge?edge*outer+(u-edge)*slopeRatio:1-(1-u)*outer;
      const advance=travel*(ground?.5-planted:ease(u)-.5);
      // Toe-off and heel-strike ease around the support interval, while the
      // planted ankle travels linearly backwards relative to the player's root.
      const follow=ground?0:-Math.sin(TAU*u)*Math.exp(-7*Math.min(u,1-u))*length*.15*intensity;
      target.copy(leg.home);
      target.z+=advance+follow;
      target.y+=length*(.18+.23*runMix)*swing**1.4*intensity;
      target.x+=sign*.028*length*swing;
      if(slope && Number.isFinite(slope.x) && Number.isFinite(slope.z)){
        target.y+=clamp(slope.x*target.x+slope.z*target.z,-.18*length,.18*length);
      }
      leg.thigh.joint.getWorldPosition(hip).applyMatrix4(rootInverse);
      axis.subVectors(target,hip);
      const upper=leg.thigh.length,lower=leg.shin.length;
      const dist=clamp(axis.length(),Math.abs(upper-lower)+.0001,upper+lower-.0001);
      axis.normalize();target.copy(hip).addScaledVector(axis,dist);
      // Project the knee pole onto the plane perpendicular to hip–ankle.
      pole.set(sign*.075,0,1).addScaledVector(axis,-(axis.z+axis.x*sign*.075)).normalize();
      const along=(upper*upper-lower*lower+dist*dist)/(2*dist);
      knee.copy(hip).addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,upper*upper-along*along)));
      aim(leg.thigh,hip,knee);aim(leg.shin,knee,target);
      const hillPitch=clamp(Math.atan(slope?.z||0),-.23,.23);
      const roll=(ground?lerp(-.14,.32,u):lerp(.32,-.14,ease(u))+.27*swing)-hillPitch;
      orient(leg.foot,targetQ.setFromAxisAngle(direction.set(1,0,0),roll*intensity).multiply(leg.footQ));
      const armWave=Math.cos(TAU*(t-contact*.40));
      const arm=armRest[side],spread=-1.32-(arm?.angle??0);
      const sculpt=hips.name.toLowerCase()==='pelvis';
      const angle=(.23+.32*runMix)*armWave*intensity;
      turn(side+'Shoulder',0,-sign*.08*armWave*intensity,sign*.025*swing);
      turn(side+'UpperArm',angle-.055,0,(arm?.sign??sign)*(sculpt?clamp(spread,-.11,.15):spread));
      turn(side+'LowerArm',-(.17+.38*runMix+.18*(1-armWave)*intensity));
      turn(side+'Skirt',-(advance/length)*.59,sign*swing*.035,sign*swing*.037);
    }
    return {phase,intensity};
  }
  return {step,reset(seek){speed=0;runMix=0;fast=0;if(seek)phase=0;}};
}
