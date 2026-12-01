import * as T from './three.module.min.js';

const TAU = Math.PI * 2;
const swatches = {
  water: ['#196caf', '#44cce4', '#d9ffff'],
  fire: ['#cd463d', '#ff9b45', '#fff4b0'],
  ice: ['#4a8cce', '#95e3f7', '#f4ffff'],
  electric: ['#885ac8', '#c69cfb', '#ffefff'],
  grass: ['#4c936e', '#b7de78', '#ffffbd'],
  wind: ['#379e99', '#85e1c1', '#efffd5'],
  rock: ['#b87835', '#f5c269', '#fff1c0'],
  neutral: ['#a17955', '#ffd59b', '#fff8da']
};

// Flat ribbons and faceted volumes share vertex colours and a single material per effect.
class BrushMesh {
  constructor() {
    this.positions = [];
    this.colors = [];
    this.indices = [];
    this.inks = new Map();
  }
  point(p, ink) {
    if (!this.inks.has(ink)) this.inks.set(ink, new T.Color(ink));
    const color = this.inks.get(ink);
    this.positions.push(...p);
    this.colors.push(color.r, color.g, color.b);
    return this.positions.length / 3 - 1;
  }
  triangle(a,b,c,ink) {
    this.indices.push(this.point(a,ink),this.point(b,ink),this.point(c,ink));
  }
  ribbon(segments, sample, innerInk, outerInk=innerInk) {
    let last;
    for (let i = 0; i <= segments; i++) {
      const [a,b] = sample(i/segments);
      const edge = [this.point(a,innerInk), this.point(b,outerInk)];
      if (last) this.indices.push(last[0],last[1],edge[1],last[0],edge[1],edge[0]);
      last = edge;
    }
  }
  finish() {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
  }
}

const cache = new Map();
function cached(key,build) {
  if (!cache.has(key)) {
    const mesh = new BrushMesh();
    build(mesh);
    cache.set(key,mesh.finish());
  }
  return cache.get(key);
}

function pointAt(radius,angle,lift=0) {
  return [Math.sin(angle)*radius,lift,Math.cos(angle)*radius];
}

function annulus(mesh,start,end,inside,outside,segments,innerInk,outerInk=innerInk) {
  mesh.ribbon(segments,t=>{
    const a=start+(end-start)*t;
    return [pointAt(inside,a),pointAt(outside,a)];
  },innerInk,outerInk);
}

export function rippleShape() {
  return cached('ripple',mesh=>{
    annulus(mesh,0,TAU,.965,1,64,'#82a9bf','#ffffff');
    for (let i=0;i<6;i++) {
      const a=TAU*i/6;
      mesh.ribbon(12,t=>{
        const angle=a+t*.83, r=.905+.016*Math.sin(Math.PI*t);
        return [pointAt(r-.012*Math.sin(Math.PI*t),angle),pointAt(r,angle)];
      },'#b5d1dd','#ffffff');
    }
  });
}

export function slashShape() {
  return cached('slash',mesh=>{
    function stroke(radius,width,start,length,color,edge,lift) {
      mesh.ribbon(42,t=>{
        const angle=start+length*t;
        const pressure=Math.pow(Math.sin(Math.PI*t),.64) * (.43+.83*t);
        const y=lift + .10*Math.sin(Math.PI*(t-.22));
        return [pointAt(radius-width*pressure,angle,y-.08*pressure),pointAt(radius,angle,y)];
      },color,edge);
    }
    stroke(1,.23,-1.56,3.55,'#8a98b0','#fffcf1',0);
    stroke(1.012,.034,-1.39,3.34,'#ffffff','#ffffff',.004);
    stroke(.87,.037,-1.98,2.74,'#c6d3dc','#f9fffd',-.07);
    stroke(1.10,.014,-.92,2.04,'#a0b7c0','#f5ffef',.04);
  });
}

export function thrustShape() {
  return cached('thrust',mesh=>{
    for(let i=0;i<4;i++) {
      const a=i*Math.PI*.5+.41, side=[Math.cos(a),Math.sin(a)];
      mesh.ribbon(20,t=>{
        const r=(.18+.06*Math.sin(t*Math.PI))*(1-t);
        const w=.090*Math.sin(Math.PI*t)**.7;
        const x=side[0]*r, y=side[1]*r, z=t*2.25;
        return [[x-side[1]*w,y+side[0]*w,z],[x+side[1]*w,y-side[0]*w,z+.03]];
      },'#9eb3d1','#fffdf0');
    }
  });
}

export function cleaveShape() {
  return cached('cleave',mesh=>{
    const spread=83*Math.PI/180;
    for(const [radius,width,ink] of [[1,.125,'#fffae2'],[.83,.040,'#ffb66a'],[.72,.015,'#ff805c']]){
      mesh.ribbon(48,t=>{
        const a=(2*t-1)*spread, pressure=Math.sin(Math.PI*t)**.67;
        return [pointAt(radius-width*pressure,a,.018),pointAt(radius,a,.10*pressure)];
      },ink,'#fff2cb');
    }
    for(let i=0;i<7;i++){
      const a=spread*(i/3-1);
      mesh.triangle(pointAt(.37+.045*(i%3),a-.014),pointAt(.92,a,.075),pointAt(.69,a+.040),'#ffc280');
    }
  });
}

// All projectiles point along local +Z. Faceted bodies retain a readable profile in flight.
function spindle(mesh, rings, n, inks) {
  for (let k=0;k<n;k++) {
    const a=TAU*k/n, b=TAU*(k+1)/n, up=Math.sin((a+b)*.5);
    const shade=up>.55?inks[2]:up>-.30?inks[1]:inks[0];
    mesh.ribbon(rings.length-1,t=>{
      const [z,rx,ry,y=0] = rings[Math.round(t*(rings.length-1))];
      return [[rx*Math.cos(a),y+ry*Math.sin(a),z],[rx*Math.cos(b),y+ry*Math.sin(b),z]];
    },shade);
  }
}

function leaf(mesh,root,tip,width,side,colors) {
  for (const sign of [-1,1]) {
    mesh.ribbon(8,t=>{
      const arch=Math.sin(Math.PI*t), spread=arch*width*sign;
      const x=root[0]+(tip[0]-root[0])*t, y=root[1]+(tip[1]-root[1])*t, z=root[2]+(tip[2]-root[2])*t;
      return [[x,y+arch*.075,z],[x+side[0]*spread,y+side[1]*spread,z+side[2]*spread]];
    },colors[2],sign===1?colors[0]:colors[1]);
  }
}

function whalesong(mesh,colors) {
  // A short-headed calf, broad pectoral fins and two swept flukes.
  spindle(mesh,[[-.81,.025,.026,.055],[-.49,.092,.091,.035],[-.19,.18,.159,.015],[.14,.231,.19,0],[.40,.207,.15,-.012],[.55,.12,.082,-.018],[.61,.012,.018,-.014]],14,colors);
  for (const s of [-1,1]) {
    leaf(mesh,[s*.135,-.055,.21],[s*.61,-.19,-.34],.12,[0,0,1],colors);
    leaf(mesh,[0,.055,-.72],[s*.37,.135,-.99],.093,[0,0,1],colors);
    const eyeX=.197*s;
    mesh.triangle([eyeX,.026,.355],[eyeX,.056,.323],[eyeX,.025,.294],colors[0]);
  }
  leaf(mesh,[0,.135,-.12],[0,.34,-.40],.085,[0,0,1],colors);
}

function signedRibbon(mesh,turns,zLength,r,width,phase,colors) {
  mesh.ribbon(30,t=>{
    const a=phase+t*TAU*turns, fade=Math.sin(Math.PI*t), z=.24-t*zLength;
    const radius=r*(.22+.78*Math.sin(Math.PI*t*.84));
    return [[Math.cos(a)*radius,Math.sin(a)*radius,z],[Math.cos(a)*(radius+width*fade),Math.sin(a)*(radius+width*fade),z-.13*fade]];
  },colors[0],colors[2]);
}

function lightning(mesh,points,width,c1,c2) {
  const n=points.length-1;
  mesh.ribbon(n,t=>{
    const [x,y,z]=points[Math.round(t*n)], w=width*(.18+Math.sin(Math.PI*t)*.82);
    return [[x-w,y,z],[x+w,y+.014,z+.015]];
  },c1,c2);
}

export function elementShape(element) {
  const key=Object.hasOwn(swatches,element)?element:'neutral', col=swatches[key];
  return cached('spell-'+key,mesh=>{
    switch(key) {
      case 'water': whalesong(mesh,col); break;
      case 'ice':
        spindle(mesh,[[-.86,.002,.002],[-.49,.12,.13],[-.21,.19,.21],[.63,.002,.002]],6,col);
        for(const s of [-1,1]) leaf(mesh,[s*.08,0,-.25],[s*.24,.15,-.61],.079,[.3,1,0],col);
        break;
      case 'fire':
        spindle(mesh,[[-.98,.009,.011,.19],[-.59,.08,.084,.035],[-.30,.22,.20,0],[.02,.18,.15],[.42,.009,.008]],8,col);
        for(let i=0;i<3;i++) signedRibbon(mesh, .58,1.43,.19+i*.04,.103,TAU*i/3,col);
        break;
      case 'electric':
        lightning(mesh,[[.01,0,.72],[-.09,0,.28],[.14,0,.25],[-.13,0,-.22],[.12,0,-.16],[-.18,0,-.92]],.090,col[1],col[2]);
        lightning(mesh,[[.02,0,.22],[-.20,.05,-.12],[-.26,.11,-.045],[-.46,.04,-.61]],.035,col[0],col[1]);
        lightning(mesh,[[.02,0,.21],[.17,.05,.06],[.21,.08,.15],[.46,.11,-.34]],.034,col[0],col[2]);
        break;
      case 'grass':
        leaf(mesh,[0,0,-.60],[.10,.19,.6],.22,[1,0,0],col);
        leaf(mesh,[-.02,.01,-.40],[-.42,.16,.03],.11,[.4,.3,-.8],col);
        leaf(mesh,[.05,.03,-.29],[.39,.23,.02],.116,[.6,-.1,-.8],col);
        break;
      case 'wind':
        for(let i=0;i<3;i++) signedRibbon(mesh,.78,1.34,.24,.135,i*TAU/3,col);
        break;
      case 'rock':
        spindle(mesh,[[-.67,.038,.03],[-.31,.21,.18],[-.08,.18,.215],[.41,.025,.02]],5,col);
        leaf(mesh,[-.11,-.03,-.25],[-.32,.14,-.72],.11,[.4,.8,.3],col);
        leaf(mesh,[.11,.015,-.16],[.37,.08,-.57],.096,[.3,.8,0],col);
        break;
      default:
        spindle(mesh,[[-.76,.01,.01],[-.20,.14,.14],[.46,.014,.014]],6,col);
    }
  });
}

// Heroes who share an element still send a different silhouette downrange.
export function spellShape(element,hero) {
  if(!['claude','grok','kimi','minimax'].includes(hero))return elementShape(element);
  const col=swatches[element]||swatches.neutral;
  return cached('projectile-'+hero,mesh=>{
    if(hero==='claude') {
      for(const side of [-1,1]) {
        mesh.ribbon(16,t=>{
          const z=-.47+t*.98,y=.064*Math.sin(t*Math.PI*1.34);
          return [[0,y-.07,z],[side*(.27+.07*t),y+.14+.08*t,z-.12]];
        },col[2],col[1]);
        leaf(mesh,[.20*side,.12,-.38],[.34*side,.29,-.92],.085,[1,0,0],col);
      }
    }else if(hero==='grok') {
      for(const side of [-1,1]) {
        // Burning blades crossed behind a hot point.
        mesh.ribbon(20,t=>{
          const z=-.68+1.41*t, x=side*(.38-.59*t);
          const w=.14*Math.sin(Math.PI*t);
          return [[x,.04,z],[x+side*w,.10*Math.sin(Math.PI*t),z-.10]];
        },col[1],col[2]);
      }
      signedRibbon(mesh,.54,1.05,.24,.065,.30,col);
    }else if(hero==='kimi') {
      mesh.ribbon(36,t=>{
        const a=Math.PI*(.09+1.82*t),r=.45, w=.16*Math.sin(Math.PI*t)**1.5;
        return [[r*Math.cos(a),.06*Math.cos(a),(r*Math.sin(a))],
          [(r-w)*Math.cos(a),.06*Math.cos(a),(r-w)*Math.sin(a)]];
      },col[2],col[1]);
      for(const padding of [0,.16]) {
        const x=.34+padding,z=.11-padding*2;
        mesh.triangle([x-.055,.05,z],[x,.10,z+.18],[x+.055,.05,z],col[2]);
        mesh.triangle([x-.055,.05,z],[x,.06,z-.16],[x+.055,.05,z],col[1]);
      }
    }else {
      // Sound waves perpendicular to travel, staggered like the ridges of a conch.
      for(let i=0;i<4;i++) {
        const r=.19+.073*i,z=.43-.27*i;
        mesh.ribbon(32,t=>{
          const a=TAU*t+.47*i;
          return [[r*Math.cos(a),r*Math.sin(a),z],
            [(r+.035)*Math.cos(a),(r+.035)*Math.sin(a),z-.035]];
        },col[2],col[1]);
      }
      signedRibbon(mesh,1.38,.94,.20,.045,0,col);
    }
  });
}

export function dangerShape(x,base,z,radius,groundHeight) {
  const mesh=new BrushMesh();
  function surface(r,a,lift=0) {
    const [dx,,dz]=pointAt(r,a);
    return [dx, (groundHeight?Math.max(0,groundHeight(x+dx,z+dz)):base)-base+.105+lift, dz];
  }
  // The outer edge marks the actual maximum hit distance. Teeth point towards the attacker.
  const width=Math.min(.145,.075+radius*.006);
  mesh.ribbon(84,t=>[surface(radius-width,TAU*t),surface(radius,TAU*t)],'#fd764f','#fff0bb');
  for(let i=0;i<16;i++) {
    const a=i*TAU/16, inset= i%4===0?.39:.21;
    mesh.triangle(surface(radius-width-.055,a-.018),surface(radius-inset,a),surface(radius-width-.055,a+.018),'#ffc087');
    mesh.ribbon(3,t=>[surface(radius-.25, a+.055+.17*t),surface(radius-.222, a+.055+.17*t)],'#ffa576');
  }
  return mesh.finish();
}

// Seals are drawn in the caster's local XY plane. A whole seal shares one draw call.
export function castSeal(hero) {
  return cached('seal-'+hero,mesh=>{
    const edge='#fffdf0', mid='#d1e1ea', shade='#7797b1';
    function stroke(sample,width,ink=mid,count=28) {
      mesh.ribbon(count,t=>{
        const [x,y]=sample(t), [ax,ay]=sample(Math.max(0,t-.004));
        const [bx,by]=sample(Math.min(1,t+.004));
        const dx=bx-ax,dy=by-ay;
        const w=width*(.12+.88*Math.sin(Math.PI*t)**.65)/Math.max(.00001,Math.hypot(dx,dy));
        return [[x-dy*w,y+dx*w,0],[x+dy*w,y-dx*w,.012]];
      },ink,edge);
    }
    function line(x1,y1,x2,y2,w,ink) {
      stroke(t=>[x1+(x2-x1)*t,y1+(y2-y1)*t],w,ink,8);
    }
    function arc(cx,cy,rx,ry,start,end,width,ink) {
      stroke(t=>{
        const a=start+(end-start)*t;
        return [cx+rx*Math.cos(a),cy+ry*Math.sin(a)];
      },width,ink,36);
    }
    function spark(x,y,r) {
      for(const s of [-1,1]){
        mesh.triangle([x-r*.24,y,0],[x,y+r*s,0],[x+r*.24,y,0],edge);
        mesh.triangle([x,y-r*.16,0],[x+r*.72*s,y,0],[x,y+r*.16,0],mid);
      }
    }
    switch(hero) {
      case 'deepseek': // A breaking wave with a curled lip.
        stroke(t=>[-1+1.57*t-.33*Math.sin(TAU*t),-.47+1.16*Math.sin(t*Math.PI*.91)**2],.09);
        arc(.37,.33,.32,.31,.18,5.2,.047);
        stroke(t=>[-1+1.96*t,-.45+.17*Math.sin(t*6.4)],.046,shade);
        spark(.78,.67,.13);
        break;
      case 'claude': // Open pages, lifting off the spine.
        for(const side of [-1,1]) {
          stroke(t=>[side*t*.86,-.49+.40*t+.22*Math.sin(Math.PI*t)],.046);
          line(side*.86,-.09,side*.75,.55,.036);
          stroke(t=>[side*t*.75,.01+.54*t+.05*Math.sin(Math.PI*t)],.051);
        }
        stroke(t=>[.14*Math.sin(t*6),.13+t*.74],.090);
        break;
      case 'gpt': // Two serrated frost wings flare around the thrust.
        for(const side of [-1,1]) {
          for(let i=0;i<3;i++){
            const x=.30+i*.16,y=-.43+i*.22;
            mesh.triangle([side*.12,-.38,.02],[side*x,y,0],[side*(.74+i*.15),.03+i*.36,0],i===2?edge:mid);
          }
          line(side*.12,-.41,side*1.09,.76,.022);
        }
        spark(0,.11,.41);
        break;
      case 'gemini':
        for(const s of [-1,1]) {
          arc(s*.48,s*.14,.35,.32,-.48,Math.PI*1.66,.034);
          spark(s*.48,s*.14,.32);
        }
        line(-.27,.06,-.02,.22,.040);line(-.02,.22,-.09,-.10,.044);line(-.09,-.10,.34,.10,.040);
        break;
      case 'qwen': // Lacquered ribs and the scalloped edge of a folding fan.
        for(let i=0;i<=8;i++) {
          const a=.13*Math.PI+i*.74*Math.PI/8;
          line(0,-.56,1.05*Math.cos(a),-.56+1.05*Math.sin(a),.025);
        }
        arc(0,-.56,1.06,1.06,.13*Math.PI,.87*Math.PI,.076);
        arc(0,-.56,.82,.82,.14*Math.PI,.86*Math.PI,.028);
        break;
      case 'grok':
        for(const side of [-1,1]){
          stroke(t=>[side*(1-1.72*t),.76-1.41*t+.20*Math.sin(Math.PI*t)],.105);
          stroke(t=>[side*(.99-1.54*t),.48-1.22*t+.18*Math.sin(Math.PI*t)],.029,shade);
        }
        spark(.02,.10,.24);
        break;
      case 'glm':
        stroke(t=>[-.55+1.10*t,-.65+1.39*t-.09*Math.sin(TAU*t)],.031);
        for(let i=0;i<5;i++) {
          const t=.18+i*.14,side=i%2?-1:1;
          const x=-.55+1.1*t,y=-.65+1.39*t-.09*Math.sin(TAU*t);
          stroke(s=>[x+s*side*.54,y+.30*s+.13*Math.sin(Math.PI*s)],.113,i%2?shade:mid);
        }
        break;
      case 'kimi':
        arc(.03,.13,.62,.67,.43*Math.PI,1.90*Math.PI,.096);
        for(let i=0;i<3;i++) {
          stroke(t=>[-.94+t*1.88,-.20+i*.12+.11*Math.sin(TAU*t)],.018);
        }
        spark(.50,.46,.25);spark(.77,.69,.10);
        break;
      case 'minimax': // The spiral opens at its rim like a sounding conch.
        stroke(t=>{
          const r=.08+.65*t,a=TAU*t*1.64;
          return [-.04+r*Math.cos(a),.01+r*Math.sin(a)];
        },.064);
        for(let i=0;i<2;i++)arc(.07,.03,.83+i*.19,.77+i*.15,-.63,.69,.034);
        break;
      case 'doubao':
        line(-.95,.68,-.24,.30,.058);line(-.79,.33,-.30,.12,.028);
        for(let i=0;i<5;i++) {
          const a=TAU*i/5,b=TAU*(i+1)/5;
          const v=[.19+.40*Math.cos(a),-.07+.46*Math.sin(a),0];
          const w=[.19+.40*Math.cos(b),-.07+.46*Math.sin(b),0];
          mesh.triangle(v,w,[.28,.05,.16],[mid,shade,edge,shade,mid][i]);
        }
        spark(.79,-.30,.16);
        break;
      default: spark(0,0,.68);
    }
  });
}
