// Contact is the point in the character's motion at which the blade connects
// or a projectile leaves the hand. All durations use simulation seconds.
const swordChain = [
  {duration:.44, contact:.39, range:2.75, halfArc:1.08, power:1, push:2.8},
  {duration:.49, contact:.43, range:2.95, halfArc:1.24, power:1.12, push:3.3},
  {duration:.68, contact:.50, range:3.55, halfArc:.40, power:1.65, push:7.3}
];
const shot = {duration:.48, contact:.32, range:7.8, halfArc:.95, power:1, push:1.6};
const skill = {duration:.79, contact:.44, range:12.5, halfArc:1.35, power:1, push:4.9};
const burst = {duration:1.12, contact:.49, range:12, halfArc:Math.PI, power:1, push:8.0};

const signatureSkills = {
  gpt:{...skill,shape:'line',range:10,halfArc:.69,travel:.19},
  grok:{...skill,shape:'sweep',range:3.9,halfArc:1.45,push:6.4},
  minimax:{...skill,shape:'ring',range:6.5,halfArc:Math.PI,travel:.48}
};

export function attackProfile(kind, melee, combo, hero) {
  if (kind === 'burst') return burst;
  if (kind === 'skill') return signatureSkills[hero] || skill;
  return melee ? swordChain[combo] : shot;
}

export function inReach(origin, enemy, yaw, range, halfArc, vertical = 3) {
  if (!enemy.hp || Math.abs(enemy.y-origin.y) > vertical) return false;
  const dx = enemy.x-origin.x, dz = enemy.z-origin.z, distance = Math.hypot(dx,dz);
  const radius = enemy.boss ? 1.2 : .48;
  if (distance > range+radius) return false;
  if (distance <= radius || halfArc >= Math.PI) return true;
  // Let the edge of a wide target enter the blade's arc before its centre does.
  const angle = halfArc + Math.asin(Math.min(1,radius/distance));
  return dx*Math.sin(yaw)+dz*Math.cos(yaw) >= Math.cos(Math.min(Math.PI,angle))*distance;
}

export function aimTarget(units, origin, profile, vertical) {
  let best = null, bestScore = Infinity;
  for (const enemy of units) {
    if (!inReach(origin,enemy,origin.yaw,profile.range,profile.halfArc,vertical)) continue;
    const dx=enemy.x-origin.x, dz=enemy.z-origin.z, d=Math.hypot(dx,dz);
    const forward=(Math.sin(origin.yaw)*dx+Math.cos(origin.yaw)*dz)/Math.max(.01,d);
    const score=d+(1-forward)*1.6;
    if (score<bestScore) {bestScore=score;best=enemy;}
  }
  return best;
}

export function frontReached(move, origin, enemy, distance) {
  if (!enemy.hp || Math.abs(enemy.y-origin.y)>3.5) return false;
  const radius=enemy.boss?1.2:.48;
  const dx=enemy.x-origin.x, dz=enemy.z-origin.z;
  if (move.shape==='ring') return Math.hypot(dx,dz)<=distance+radius;
  const forward=dx*Math.sin(move.yaw)+dz*Math.cos(move.yaw);
  const side=dx*Math.cos(move.yaw)-dz*Math.sin(move.yaw);
  return forward>=-radius && forward<=distance+radius && Math.abs(side)<=1.25+radius;
}

export function recoil(enemy, origin, yaw, speed) {
  const dx=enemy.x-origin.x, dz=enemy.z-origin.z, distance=Math.hypot(dx,dz);
  const kick=speed*(enemy.boss?.38:1);
  enemy.pushX=(distance>.05?dx/distance:Math.sin(yaw))*kick;
  enemy.pushZ=(distance>.05?dz/distance:Math.cos(yaw))*kick;
}

// Integrate exponential friction analytically so low FPS does not add distance.
export function stepRecoil(enemy, dt, obstacles, edge) {
  if (Math.abs(enemy.pushX)+Math.abs(enemy.pushZ)<.04) return;
  const damping=Math.exp(-7.5*dt), travel=(1-damping)/7.5;
  let x=enemy.x+enemy.pushX*travel, z=enemy.z+enemy.pushZ*travel;
  enemy.pushX*=damping;enemy.pushZ*=damping;
  for (const o of obstacles) {
    const radius=o.r+(enemy.boss?.7:.32);
    if (Math.abs(o.x-x)>radius || Math.abs(o.z-z)>radius) continue;
    if (o.y!=null && (enemy.y>=o.y+(o.height||3)-.1 || enemy.y+1.2<o.y)) continue;
    const dx=x-o.x, dz=z-o.z, d=Math.hypot(dx,dz);
    if (d>=radius) continue;
    // Some patrols begin inside scenery. Allow them to move outwards.
    if (d>=Math.hypot(enemy.x-o.x,enemy.z-o.z)) continue;
    x=enemy.x;z=enemy.z;enemy.pushX=0;enemy.pushZ=0;break;
  }
  enemy.x=Math.max(-edge,Math.min(edge,x));
  enemy.z=Math.max(-edge,Math.min(edge,z));
}

export function impactScale(t, heavy) {
  // Immediate compression gives way to a smaller rebound. The root stays grounded.
  const amount=heavy?.23:.14;
  return 1-amount*Math.cos(t*Math.PI*2.3)*(1-t)**3;
}
