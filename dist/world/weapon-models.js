import * as T from './three.module.min.js';

const tau = 2 * Math.PI;
const brass = '#cc9658', gilt = '#ffe1a0', ferrule = '#6f523f';
const steel = '#b7dbe3', silver = '#f1ffff', midnight = '#27415a';
const tide = '#45c5c7', foam = '#b9fff4';
const metal = [gilt, brass, ferrule, brass];

// Bake the fittings and coloured facets into one mesh per weapon. Both renderers
// read the same vertex colours, including the glints along the cutting edge.
class MeshBuilder {
  constructor() {
    this.position = [];
    this.color = [];
    this.palette = new Map();
  }
  triangle(a,b,c,ink) {
    if (!this.palette.has(ink)) this.palette.set(ink,new T.Color(ink));
    const {r,g,b:blue} = this.palette.get(ink);
    this.position.push(...a,...b,...c);
    this.color.push(r,g,blue,r,g,blue,r,g,blue);
  }
  quad(a,b,c,d,ink) {
    this.triangle(a,b,c,ink);
    this.triangle(a,c,d,ink);
  }
  strip(rows,inks,closed=true) {
    const count = rows[0].length;
    for (let k=0;k<rows.length-1;k++) {
      for (let i=0;i<(closed?count:count-1);i++) {
        const j=(i+1)%count;
        this.quad(rows[k][i],rows[k+1][i],rows[k+1][j],rows[k][j],inks[i%inks.length]);
      }
    }
  }
  rod(a,b,r1,r2,inks,n=8) {
    const start=new T.Vector3(...a), end=new T.Vector3(...b);
    const dir=end.clone().sub(start).normalize();
    const side=new T.Vector3(Math.abs(dir.x)<.8?1:0,Math.abs(dir.x)<.8?0:1,0);
    side.addScaledVector(dir,-side.dot(dir)).normalize();
    const deep=side.clone().cross(dir);
    const ends=[start,end].map((p,k)=>Array.from({length:n},(_,i)=>{
      const t=tau*i/n,r=k?r2:r1;
      return p.clone().addScaledVector(side,r*Math.cos(t)).addScaledVector(deep,r*Math.sin(t)).toArray();
    }));
    this.strip(ends,inks);
    for (let i=1;i<n-1;i++) {
      this.triangle(ends[0][0],ends[0][i],ends[0][i+1],inks[0]);
      this.triangle(ends[1][0],ends[1][i+1],ends[1][i],inks[0]);
    }
  }
  jewel(x,y,z,w,h,d,inks) {
    const edge=[[x+w,y,z],[x,y,z-d],[x-w,y,z],[x,y,z+d]];
    for(let i=0;i<4;i++){
      const next=edge[(i+1)%4];
      this.triangle(edge[i],[x,y+h,z],next,inks[i%inks.length]);
      this.triangle(next,[x,y-h,z],edge[i],inks[(i+1)%inks.length]);
    }
  }
  finish(name) {
    const shape = new T.BufferGeometry();
    shape.setAttribute('position',new T.Float32BufferAttribute(this.position,3));
    shape.setAttribute('color',new T.Float32BufferAttribute(this.color,3));
    shape.computeVertexNormals();
    shape.computeBoundingSphere();
    const surface=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.33,metalness:.24});
    const mesh=new T.Mesh(shape,surface);
    mesh.name=name;
    mesh.castShadow=true;
    return mesh;
  }
}

// Diamond section with separate bevel colours. The finer centre section carries
// the blue enamel channel all the way up to the point.
function blade(m,profile) {
  const rows=profile.map(([y,w,h])=>[
    [-w,y,0],[-w*.64,y,h*.77],[-w*.18,y,h],[0,y,h*.8],[w*.18,y,h],
    [w*.64,y,h*.77],[w,y,0],[w*.63,y,-h*.77],[0,y,-h],[-w*.63,y,-h*.77]
  ]);
  m.strip(rows,[silver,steel,midnight,tide,'#78a7b6',silver,steel,'#7899ac',steel,silver]);
}

function guardWing(m,side,points,inks) {
  // Sweep a folded fin. The coloured ridge remains visible edge-on.
  const rows=points.map(([x,y,w,d])=>[[x*side,y+w,0],[x*side,y,d],[x*side,y-w,0],[x*side,y,-d]]);
  m.strip(rows,inks);
}

function longsword(m){
  blade(m,[[.10,.066,.029],[.20,.099,.038],[.35,.074,.031],[1.03,.054,.024],[1.24,.042,.018],[1.43,.001,.001]]);
  for(const s of [-1,1]){
    guardWing(m,s,[[.014,.132,.072,.033],[.09,.136,.049,.042],[.153,.13,.03,.029],[.224,.162,.024,.018],[.309,.235,.002,.002]],metal);
    guardWing(m,s,[[.02,.139,.024,.043],[.101,.157,.017,.046],[.175,.163,.009,.026],[.267,.213,.001,.004]],[foam,tide,'#147b88',steel]);
  }
  m.rod([0,-.156,0],[0,.096,0],.036,.034,[midnight,'#365371','#496c79']);
  for(let i=0;i<6;i++){
    const y=-.145+i*.044;
    m.rod([0,y,0],[0,y+.011,0],.037,.037,[ferrule,brass]);
  }
  m.jewel(0,.137,0,.083,.116,.065,metal);
  m.jewel(0,.145,.054,.039,.062,.023,[foam,tide,'#127b98',steel]);
  m.jewel(0,-.2,0,.048,.075,.043,metal);
  m.jewel(0,-.214,.031,.019,.032,.014,[tide,foam]);
}

function spear(m){
  m.rod([0,-.73,0],[0,.79,0],.028,.023,[midnight,'#59818d','#dcebee']);
  for(const y of [-.68,-.15,.12,.64,.72])m.rod([0,y,0],[0,y+.032,0],.034,.034,metal);
  m.jewel(0,-.77,0,.037,.092,.032,[steel,silver,midnight]);
  blade(m,[[.74,.04,.021],[.90,.118,.037],[1.05,.075,.03],[1.51,.001,.001]]);
  for(const s of [-1,1])guardWing(m,s,[[0,.81,.041,.028],[.064,.88,.035,.021],[.132,.99,.027,.014],[.16,1.13,.001,.001]],[steel,silver,'#7b9bcd','#a6dfff']);
}

function battleaxe(m){
  m.rod([0,-.42,0],[0,.68,0],.035,.029,['#52334b','#945b62',brass]);
  for(const y of [-.38,-.11,.11,.46,.63])m.rod([0,y,0],[0,y+.027,0],.042,.042,metal);
  m.jewel(0,.66,0,.072,.185,.061,metal);
  for(const s of [-1,1]){
    const rim=[[.29,.99],[.37,.94],[.39,.81],[.31,.64],[.36,.51],[.32,.38],[.20,.32]];
    const hub=[s*.039,.65,0], crest=[s*.21,.66,.064];
    for(let i=0;i<rim.length-1;i++){
      const [x,y]=rim[i],[nx,ny]=rim[i+1];
      const a=[s*x,y,0],b=[s*nx,ny,0];
      for(const z of [-1,1]){
        const inner=[s*x*.88,y*.87+.65*.13,z*.027], end=[s*nx*.88,ny*.87+.65*.13,z*.027];
        m.quad(a,b,end,inner,i%2?steel:gilt);
        m.triangle(inner,end,[crest[0],crest[1],crest[2]*z],i%2?'#7e3546':'#ba5255');
      }
    }
    for(const edge of [rim[0],rim.at(-1)]) for(const z of [-1,1]){
      m.triangle(hub,[edge[0]*s,edge[1],0],[crest[0],crest[1],crest[2]*z],'#633747');
    }
    m.rod(hub,crest,.046,.035,[ferrule,brass,'#513443'],6);
  }
}
function orbit(m,x,y,r,tilt,inks) {
  const count=24;
  const rows=Array.from({length:count+1},(_,i)=>{
    const a=tau*i/count;
    return [[-.012,0],[0,.013],[.012,0],[0,-.013]].map(([dr,z])=>[
      x+(r+dr)*Math.cos(a),y+(r+dr)*Math.sin(a)*Math.cos(tilt)-z*Math.sin(tilt),
      (r+dr)*Math.sin(a)*Math.sin(tilt)+z*Math.cos(tilt)]);
  });
  m.strip(rows,inks);
}

function star(m,x,y,r,inks,z=0) {
  for(let i=0;i<8;i++){
    const vertex=j=>{const a=Math.PI*j/4,rad=j%2?r*.34:r;return [x+rad*Math.cos(a),y+rad*Math.sin(a),z];};
    m.triangle([x,y,z+r*.25],vertex(i),vertex(i+1),inks[i%inks.length]);
    m.triangle([x,y,z-r*.25],vertex(i+1),vertex(i),inks[(i+1)%inks.length]);
  }
}
function catalyst(m,twins) {
  const y=.31;
  orbit(m,0,y,.173,twins?.3:-.25,metal);
  orbit(m,0,y,.164,twins?1.05:.86,[foam,tide,'#487fa8',silver]);
  if(twins){
    star(m,-.089,y+.037,.117,['#d19fea','#855fa9',gilt],.021);
    star(m,.103,y-.056,.105,[foam,steel,'#4ca5d2'],.011);
    m.jewel(0,y+.235,0,.026,.049,.025,metal);
  } else {
    m.jewel(0,y,0,.082,.142,.079,[foam,tide,'#128196','#4acedd']);
    for(const s of [-1,1])guardWing(m,s,[[.01,.173,.043,.017],[.077,.157,.038,.022],[.153,.157,.015,.011],[.197,.185,.001,.001]],[steel,tide,foam,brass]);
  }
}
function tome(m,green) {
  const x=.135, y=.21, low=.015, high=.39, crest=green?'#45938a':'#bf6156', cover=green?'#254f51':'#683340';
  for(const s of [-1,1]){
    const back=[-x,low,s*.036],top=[x,high,s*.036];
    m.quad(back,[x,low,s*.036],top,[-x,high,s*.036],cover);
    for(const k of [-1,1])m.rod([k*x*.88,low+.018,s*.038],[k*x*.88,high-.018,s*.038],.006,.006,metal,4);
    star(m,0,y,.076,[brass,gilt,crest],s*.037);
  }
  m.quad([x,low,-.035],[x,high,-.035],[x,high,.035],[x,low,.035],'#efdcaf');
  m.quad([-x,high,-.035],[x,high,-.035],[x,high,.035],[-x,high,.035],'#fff0bf');
  m.quad([-x,low,-.035],[x,low,-.035],[x,low,.035],[-x,low,.035],'#d2b988');
  m.rod([-x,low,0],[-x,high,0],.04,.04,[crest,cover,brass],8);
  m.quad([.052,low,.022],[.08,low,.022],[.083,-.074,.03],[.056,-.05,.03],crest);
}
function fan(m){
  const origin=[0,0,0];
  const rays=Array.from({length:17},(_,i)=>{
    const a=(i/16-.5)*2.16,z=i%2?.022:-.017;
    return [[.14*Math.sin(a),.14*Math.cos(a),z*.42],[.397*Math.sin(a),.397*Math.cos(a),z],
      [.417*Math.sin(a),.417*Math.cos(a),z]];
  });
  for(let i=0;i<rays.length;i++){
    const [base,edge,tip]=rays[i];
    if(i>0){
      const [prev,prevEdge,prevTip]=rays[i-1];
      m.quad(prev,base,edge,prevEdge,i%2?'#e2dbfa':'#9d9bc9');
      m.quad(prevEdge,edge,tip,prevTip,gilt);
    }
    if(i%2===0)m.rod(origin,edge,.008,.003,metal,4);
  }
  m.jewel(0,0,0,.018,.022,.017,metal);
}
function flute(m){
  m.rod([0,-.26,0],[0,.41,0],.022,.022,[steel,'#8393b7',silver]);
  for(const y of [-.255,.15,.28,.379])m.rod([0,y,0],[0,y+.02,0],.028,.028,metal);
  for(let i=0;i<6;i++)m.jewel(0,-.18+i*.052,.021,.009,.009,.003,[midnight]);
  m.rod([.022,-.22,0],[.079,-.29,-.007],.006,.006,metal,5);
  m.jewel(.08,-.325,-.007,.02,.047,.018,['#bdb6f7','#847cc0',silver]);
}
function conch(m) {
  const rows=Array.from({length:43},(_,i)=>{
    const t=i/42, a=t*2.3*tau,rad=.008+.11*t*t;
    const cx=rad*Math.cos(a),cy=.16+rad*Math.sin(a);
    return Array.from({length:10},(_,j)=>{
      const b=tau*j/10, r=(.009+.075*t*t)*(1+.09*Math.cos(i*Math.PI*.5));
      return [cx+(r*Math.cos(b))*Math.cos(a),cy+(r*Math.cos(b))*Math.sin(a),r*Math.sin(b)+.036*(1-t)];
    });
  });
  m.strip(rows,['#ffd6b2','#f8bbac','#d48491','#ba7189','#ffd7bc']);
  const last=rows.at(-1);
  for(let i=0;i<last.length;i++)m.triangle(last[i],last[(i+1)%last.length],[.044,.253,-.019],'#945978');
}
function seed(m){
  m.jewel(0,.16,0,.103,.146,.091,['#92e1e5','#4f9db4',steel,'#a1a3d4']);
  orbit(m,0,.15,.125,.98,metal);
  star(m,0,.17,.07,[silver,'#adf3df',gilt],.077);
  for(const s of [-1,1])guardWing(m,s,[[.013,.14,.016,.019],[.094,.235,.035,.026],[.143,.276,.001,.001]],[foam,tide,steel]);
}
const signatures={
  deepseek:['潮汐法器',m=>catalyst(m,false)], claude:['烬纹典籍',m=>tome(m,false)],
  gpt:['霜鳞长枪',spear], gemini:['双星法器',m=>catalyst(m,true)], grok:['交叉战斧',battleaxe],
  glm:['翠墨法典',m=>tome(m,true)], qwen:['千机折扇',fan], kimi:['弦月长笛',flute],
  minimax:['回声海螺',conch], doubao:['星种投手',seed]
};

export function equipAvatar(avatar,id,initialWeapon) {
  const models=new Map();
  const release=avatar.dispose;
  let active=null, drawn=false, progress=0;

  function applyVisibility(){
    if(!active)return;
    const alpha=progress*progress*(3-2*progress);
    active.visible=progress>0;
    active.material.opacity=alpha;
    active.material.transparent=progress<1;
    active.material.depthWrite=progress===1;
    active.castShadow=progress===1;
  }
  avatar.setWeaponDrawn=(value,immediate=false)=>{
    drawn=Boolean(value);
    if(immediate){
      progress=drawn?1:0;
      applyVisibility();
    }
  };
  avatar.updateWeapon=dt=>{
    const target=drawn?1:0;
    if(progress===target || !(dt>0))return;
    progress=drawn?Math.min(1,progress+dt/.10):Math.max(0,progress-dt/.32);
    applyVisibility();
  };
  avatar.setWeapon=choice=>{
    const mode=choice==='signature' && signatures[id]?'signature':'sword';
    if(mode===avatar.weaponMode)return;
    const [name,build]=mode==='sword'?['潮纹长剑',longsword]:signatures[id];
    if(!models.has(mode)) {
      const builder=new MeshBuilder();
      build(builder);
      const mesh=builder.finish(name);
      avatar.weaponSocket.add(mesh);
      models.set(mode,mesh);
    }
    if(active)active.visible=false;
    active=models.get(mode);
    applyVisibility();
    avatar.setSignatureVisible?.(false);
    avatar.weaponMode=mode;
  };
  avatar.dispose=()=>{
    for(const mesh of models.values()){
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    models.clear();
    release();
  };
  avatar.setWeapon(initialWeapon);
  return avatar;
}
