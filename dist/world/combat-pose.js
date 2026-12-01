import * as T from './three.module.min.js';

// Body pitch, twist and bank; lead and off arm pitch, sweep, spread,
// elbow flexion, wrist pitch and wrist turn; crouch and weight transfer.
// All poses are authored facing +Z with the weapon in the hand on -X.
const pose=(body,lead,off,stance)=>[...body,...lead,...off,...stance];
const guard=pose([.04,-.12,0],[-.26,-.12,.16,-.54,.16,-.12],[-.26,0,.17,-.49,0,0],[.08,.02]);
const back=pose([-.10,-.76,-.09],[-1.20,-.79,.68,-1.01,-.12,-.81],[-.45,.25,.27,-.67,0,0],[.22,-.65]);
const across=pose([.19,.87,.12],[-.84,.94,.10,-.18,1.09,.63],[.24,.05,.62,-.48,0,0],[.24,.85]);
const low=pose([.21,.49,.15],[-.35,.66,.16,-.30,1.17,.75],[-.45,-.25,.45,-.70,0,0],[.39,.56]);
const high=pose([-.15,-.67,-.14],[-1.87,-.46,.62,-.66,.30,-.86],[.15,.26,.76,-.38,0,0],[.10,-.73]);
const coil=pose([-.13,-.52,-.04],[.11,-.44,.31,-1.39,.73,-.09],[-.88,.25,.30,-.46,-.25,0],[.31,-.86]);
const point=pose([.24,.48,.02],[-1.45,.04,.11,-.12,1.62,.04],[.34,-.38,.56,-.40,0,0],[.27,1]);
const crest=pose([-.16,-.10,0],[-2.39,-.12,.38,-.44,.49,-.22],[-2.01,.24,.63,-.58,.32,.22],[.05,-.23]);
const plunge=pose([.34,.31,.07],[-.71,.23,.14,-.22,1.64,.26],[-.56,.21,.27,-.76,0,0],[.51,.75]);
const gather=pose([.15,-.28,-.09],[-.61,.34,.15,-1.09,.35,.27],[-.62,-.31,.19,-1.13,.13,-.27],[.32,-.45]);
const tide=pose([-.12,.24,.09],[-1.04,-.55,1.08,-.27,.44,-.41],[-1.18,.43,.95,-.32,.42,.52],[.10,.37]);
const seal=pose([.05,.36,-.07],[-1.24,.31,.14,-.59,.80,.60],[-.33,-.13,.33,-1.15,.16,-.40],[.17,.32]);
const book=pose([.02,-.30,.02],[-.54,-.50,.43,-1.23,.27,-.29],[-.84,-.25,.21,-.96,.24,.38],[.13,-.34]);
const lightning=pose([.16,.49,-.14],[-1.46,.40,.25,-.19,1.13,.34],[-2.04,.48,.98,-.57,.18,.50],[.25,.79]);
const fan=pose([-.03,-.43,-.12],[-1.51,-.66,.95,-.35,.46,-.78],[-.51,-.38,.22,-.90,.11,.22],[.14,-.54]);
const play=pose([-.05,.26,.07],[-.92,.69,.50,-1.24,.12,.76],[-1.03,-.50,.49,-1.08,.37,-.54],[.10,.15]);
const listen=pose([.09,-.22,-.16],[-.62,.18,.27,-1.45,-.24,.62],[-.65,-.13,.23,-1.13,.28,-.42],[.22,-.28]);
const sling=pose([-.19,-.81,-.15],[-2.02,-.43,.85,-1.05,.28,-.64],[-1.15,.26,.18,-.41,.15,.22],[.35,-.89]);

const sword=[[back,across,low],[low,high,back],[coil,point,seal]];
const shot=[[gather,point,seal],[book,seal,tide],[coil,lightning,fan]];
// Each score has an anticipation silhouette, a release and a follow-through.
const skills={
  deepseek:[gather,tide,crest], claude:[book,seal,across], gpt:[coil,point,high],
  gemini:[low,lightning,fan], qwen:[fan,across,tide], grok:[crest,plunge,low],
  glm:[book,across,seal], kimi:[listen,play,tide], minimax:[listen,tide,seal],
  doubao:[sling,point,low]
};
const bursts={
  deepseek:[low,crest,tide], claude:[book,crest,plunge], gpt:[high,plunge,across],
  gemini:[gather,lightning,crest], qwen:[low,fan,crest], grok:[sling,plunge,tide],
  glm:[gather,crest,seal], kimi:[play,crest,fan], minimax:[listen,crest,tide],
  doubao:[coil,sling,plunge]
};

export function createCombatPose() {
  const sample=new Float32Array(guard.length);
  return action=>{
    const {kind,hero,melee,combo=0,progress,contact=.42}=action;
    const chain=melee?sword:shot;
    const score=kind==='burst'?(bursts[hero]||bursts.deepseek):
      kind==='skill'?(skills[hero]||skills.deepseek):chain[combo%3];
    const t=T.MathUtils.clamp(progress,0,1),hit=T.MathUtils.clamp(contact,.15,.78);
    const ready=hit*.60;
    const release=hit+Math.min(.13,(1-hit)*.34);
    const settle=release+(1-release)*.45;
    let a,b,u;
    if(t<ready){a=guard;b=score[0];u=t/ready;}
    else if(t<release){a=score[0];b=score[1];u=(t-ready)/(release-ready);}
    else if(t<settle){a=score[1];b=score[2];u=(t-release)/(settle-release);}
    else{a=score[2];b=guard;u=(t-settle)/(1-settle);}
    const ease=u*u*(3-2*u);
    for(let i=0;i<sample.length;i++)sample[i]=T.MathUtils.lerp(a[i],b[i],ease);
    return sample;
  };
}

// A normalized child transform lets the same weapon use either an imported
// bone (with arbitrary roll and units) or a procedural wrist.
export function createWeaponSocket(hand) {
  if(!hand)return null;
  hand.updateWorldMatrix(true,false);
  const socket=new T.Group(),basis=hand.getWorldQuaternion(new T.Quaternion()).invert();
  const units=hand.getWorldScale(new T.Vector3());
  const grip=new T.Quaternion().setFromEuler(new T.Euler(1.94,0,.14,'YXZ'));
  socket.name='Weapon grip';
  socket.position.set(-.012,-.055,.035).applyQuaternion(basis).divide(units);
  socket.quaternion.copy(basis).multiply(grip);
  socket.scale.set(1/units.x,1/units.y,1/units.z);
  hand.add(socket);
  return socket;
}
