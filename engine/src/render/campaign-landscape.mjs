import * as T from 'three';
import {environmentArt,keyDirection} from '../content/campaign/environment.mjs';
import {setHarborLights} from './harbor-light.mjs';

const stoneStyles={
  museum:[0x666f70,0xc4a987,0x708978],library:[0x516a69,0x89988b,0x849a75],highway:[0x384251,0x686b72,0x555661],
  shipyard:[0x3e5357,0x808483,0x71817b],tidal:[0x274850,0x58747a,0x61857f],market:[0x756664,0xa88a79,0x85816e],
  border:[0x586960,0x999580,0x91a075],disc:[0x394354,0x758897,0x5c7285],runway:[0x4c4658,0x7b687f,0x746273],
  frost:[0x647f98,0xb1cfd7,0xe0e6df],thaw:[0x526e74,0x9ab4ac,0xb5c1a3],race:[0x4d4354,0x837383,0x6b5e72],
  theatre:[0x443c4e,0x847487,0x726174],core:[0x55545d,0xa9a6a1,0xc2bba9]
};
const north=new T.Vector3(),side=new T.Vector3(),norm=new T.Vector3(),color=new T.Color();
// One batched contact pass keeps heavy structures grounded when the stereo preset turns shadow maps off.
export function contactShadows(stage){
  const positions=[],uv=[],indices=[],sun=keyDirection(stage.setting.style);
  const footprints=[...stage.structures,...stage.venues.flatMap(v=>v.blocks),...stage.blocks.filter(v=>v.kind==='museum-wing'||v.kind==='sculpture')];
  for(const b of footprints){
    if((b.bottom??0)>.1||b.h<1.5||b.w<1||b.d<1)continue;
    const tail=Math.min(26,b.h*.55),sx=-sun[0]*tail,sz=-sun[2]*tail,x=b.x+sx*.32,z=b.z+sz*.32,
      w=b.w*.56+Math.abs(sx)*.51+2,d=b.d*.55+Math.abs(sz)*.51+2,ix=positions.length/3;
    for(const [u,v] of [[-1,-1],[-1,1],[1,1],[1,-1]]){positions.push(x+u*w,.14,z+v*d);uv.push(u,v);}
    indices.push(ix,ix+1,ix+2,ix,ix+2,ix+3);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    vertexShader:'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 q;void main(){float f=1.-smoothstep(.25,1.,length(q*vec2(.88,.94)));gl_FragColor=vec4(.032,.045,.057,f*.29);}'});
  const mesh=new T.Mesh(g,m);mesh.name='field-contact-shadows';return mesh;
}
export function ridgeMesh(b,p){
  const vertices=p.heights.map((h,i)=>new T.Vector3(p.x+((i%(p.nx+1))/p.nx-.5)*p.w,h+.025,p.z+(Math.floor(i/(p.nx+1))/p.nz-.5)*p.d));
  const paint=stoneStyles[p.style];
  function face(a,c,d,seed){
    north.subVectors(c,a);side.subVectors(d,a);norm.crossVectors(north,side).normalize();
    const height=(a.y+c.y+d.y)/(3*p.height);
    color.setHex(paint[norm.y>.92&&height>.22?2:norm.y>.57?1:0]).multiplyScalar(.86+.18*(.5+.5*Math.sin(seed*7.18)));
    for(const v of [a,c,d])b.vertex(v.x,v.y,v.z,norm.x,norm.y,norm.z,color,0);
  }
  for(let z=0;z<p.nz;z++)for(let x=0;x<p.nx;x++){
    const i=z*(p.nx+1)+x,a=vertices[i],c=vertices[i+p.nx+1],d=vertices[i+1],e=vertices[i+p.nx+2];
    face(a,c,d,i);face(d,c,e,i+1);
  }
}
const iron=0x333f4b,alloy=0xa9b1ac,gold=0xbd9766;
export function featureFittings(b,s,v,index){
  const {x,z,w,h,d}=v,m=s.metal,e=s.signal;
  const P=(kind,X,Y,Z,W,H,D,c,rx=0,ry=0,rz=0,em=0)=>b.part(kind,x+X*w,Y*h,z+Z*d,W*w,H*h,D*d,c,rx,ry,rz,em);
  const beam=(a,c,t,tint)=>b.link([x+a[0]*w,a[1]*h,z+a[2]*d],[x+c[0]*w,c[1]*h,z+c[2]*d],t,tint);
  const face=(X,Y,W,H,c,glow=0)=>P('box',X,Y,.48,W,H,.036,c,0,0,0,glow);
  switch(s.style){
    case 'library': // Two facing archival leaves with brass spine rollers and a registration ladder.
      for(const k of [-1,1]){P('plate',k*.24,.69,.23,.43,.47,.44,0xc9bd9c,0,k*.31,k*.18);
        for(let j=0;j<5;j++)P('box',k*.24,.57+j*.063,.464,.32,.012,.035,0x796e5a,0,k*.24,k*.11);}
      P('round',0,.71,.42,.093,.50,.097,gold);face(0,.29,.78,.09,e,.51);break;
    case 'highway': // Double-sided amber lane arrows suspended from the gantry cap.
      P('box',0,.84,.40,.94,.24,.11,iron);
      for(const k of [-1,1])for(let j=0;j<3;j++){
        const X=k*.24+(j-1)*.077;for(const a of [-1,1])P('box',X,.84+a*.038,.464,.055,.098,.022,e,0,0,a*.69,.82);}
      for(const k of [-1,1])beam([k*.28,.72,.23],[k*.46,.85,.35],.55,alloy);break;
    case 'shipyard': // Two shipyard lattice jibs, sheaves and a suspended spreader.
      for(const k of [-1,1]){
        for(let j=0;j<4;j++){
          const a=(j/4-.48)*w,c=((j+1)/4-.48)*w,zp=z+k*d*.29;
          b.link([x+a,h*.84,zp],[x+c,h*.94,zp],.53,gold);b.link([x+a,h*.94,zp],[x+c,h*.84,zp],.53,gold);}
        P('round',k*.39,.86,.32,.17,.074,.17,alloy,Math.PI/2);}
      for(const k of [-1,1])P('box',k*.17,.59,-.37,.025,.39,.025,iron);
      P('plate',0,.39,-.37,.46,.055,.21,e);break;
    case 'tidal': // Shrouded four-blade impeller in the tidal intake.
      P('round',0,.57,.46,.77,.09,.65,iron,Math.PI/2);P('ring',0,.57,.51,.92,.79,.47,alloy);
      for(let j=0;j<5;j++){const a=j*1.257;P('fin',Math.sin(a)*.19,.57+Math.cos(a)*.17,.53,.23,.24,.08,0x77a5a6,0,0,-a-.47);}
      P('round',0,.57,.55,.14,.10,.14,gold,Math.PI/2);break;
    case 'market': // Insulated delivery cabinets, striped fabric canopy and refrigeration coils.
      P('plate',0,.66,.28,1,.10,.55,0xc3866e,.14);
      for(let j=0;j<7;j++){const X=(j-3)*.132;P('box',X,.658,.35,.125,.019,.35,j%2?0xc88c69:0xe2d5b1,.14);}
      for(const k of [-1,1]){face(k*.25,.37,.42,.39,iron);face(k*.25,.39,.32,.27,0x85b8b0);face(k*.25,.48,.24,.013,e,.7);}break;
    case 'border': // Heavy inspection shutters with barrier stripes and split scanning heads.
      for(let j=0;j<7;j++)face(0,.25+j*.066,.83,.046,j%2?0x819583:iron);
      for(const k of [-1,1]){P('plate',k*.39,.73,.47,.17,.21,.17,alloy);face(k*.39,.76,.11,.034,e,.9);}
      face(0,.78,.57,.085,0xe0d3a3);break;
    case 'disc': // Read heads bracket the silver information platters from opposite sides.
      for(let j=0;j<5;j++)P('round',0,.50+j*.085,.12,.98,.029,.78,j%2?alloy:0x617c8b);
      for(const k of [-1,1]){beam([k*.46,.64,.34],[k*.13,.70,.39],.84,gold);P('plate',k*.12,.69,.39,.10,.055,.12,e,0,k*.4,0,.63);}break;
    case 'runway': // Rigging, lens barn doors and three individually aimed stage-light housings.
      for(const k of [-1,1])beam([k*.44,.28,.29],[k*.36,.91,.29],.69,alloy);
      for(let j=0;j<3;j++){P('round',(j-1)*.29,.75,.38,.22,.25,.22,iron,1.2,(j-1)*.30);
        P('round',(j-1)*.29,.72,.49,.16,.035,.16,[0xffc7a5,e,0x89d9df][j],1.2,(j-1)*.3,0,.76);}break;
    case 'frost': // A collapsed tow rig still protrudes at an angle through the ice.
      P('plate',-.14,.41,.20,.61,.26,.53,0x7c6860,.17,.25,-.14);
      for(let j=0;j<5;j++){const a=(j-2)*.16;P('cone',a,.58+Math.abs(a)*.23,.32,.14,.39+Math.cos(j)*.11,.25,0xcde0df,-.13,a,a*.74);}
      beam([-.26,.51,.19],[.30,.89,.10],.74,alloy);break;
    case 'thaw': // Exposed dark shelves under the last bands of pearly spring ice.
      for(let j=0;j<5;j++){P('plate',Math.sin(j)*.075,.25+j*.12,.13,.84-j*.06,.072,.75,j%2?0x637d7c:0xc4d9d5,0,j*.065,Math.sin(j)*.075);}
      P('round',.24,.64,.32,.11,.48,.11,iron);P('plate',.24,.87,.32,.27,.047,.24,e,0,0,0,.43);break;
    case 'race': // Repeated timing gates use paired photodiode strips and an angled chequer.
      for(const k of [-1,1]){P('plate',k*.36,.83,.36,.20,.30,.22,iron,0,0,-k*.18);face(k*.36,.82,.09,.19,e,.82);}
      for(let j=0;j<7;j++)for(let k=0;k<2;k++)face((j-3)*.115,.70+k*.057,.109,.052,(j+k)%2?0xcdd1c2:iron);break;
    case 'theatre': // Hanging acoustic baffles and a fractured sightline through the theatre shell.
      for(const k of [-1,1])for(let j=0;j<3;j++){
        const X=k*(j*.12+.13);P('plate',X,.62+j*.05,.30,.13,.45,.17,j%2?m:0x93829d,.20,0,k*(.1+j*.095));
        P('box',X,.86,.30,.018,.25,.02,alloy);}
      face(0,.43,.31,.036,e,.59);break;
    case 'core': // Brass iris leaves are recessed in a deep ceramic bezel.
      face(0,.62,.83,.56,iron);P('ring',0,.64,.52,.82,.60,.5,gold);
      for(let j=0;j<8;j++){const a=j*Math.PI/4;P('fin',Math.sin(a)*.16,.64+Math.cos(a)*.12,.55,.235,.23,.065,j%2?0xb7b1a6:0x8e9799,.10,0,-a-.62);}
      P('ball',0,.64,.53,.105,.10,.08,e,0,0,0,.65);break;
  }
}
export function fieldFixtures(stage,bucket){
  const light=environmentArt[stage.setting.style],fixtures=[];
  const style=stage.setting.style,ice=style==='frost'||style==='thaw';
  const proxies=stage.structures.map(b=>({...b,pigment:style==='museum'?0xc8aa88:ice?0x759a9d:stage.setting.metal,...(ice?{part:'silo-ice'}:{})}));
  for(const v of stage.venues)for(const b of v.blocks)if(b.w*b.d>=22&&b.h-(b.bottom??0)>2)proxies.push(b);
  for(const b of stage.blocks)if(b.kind==='museum-wing'||b.kind==='museum-marquee'||b.id?.startsWith('garden-palm'))
    proxies.push({...b,pigment:b.kind==='museum-wing'?0xd6bea1:b.kind==='museum-marquee'?0x33404b:0x497b80});
  for(const [i,w] of stage.waves.entries()){
    if(!w.storyIndex)continue;
    const name='parapet-'+i+'-', candidates=stage.structures.filter(b=>b.id.startsWith(name));
    const chosen=candidates.length?[candidates[0],candidates.at(-1)].filter((v,j,r)=>r.indexOf(v)===j):[];
    for(const [j,v] of chosen.entries()){
      if(stage.setting.style!=='museum')featureFittings(bucket(v.x,v.z),stage.setting,v,i);
      const x=v.x+(j?1:-1)*v.w*.32,y=v.h*.46,z=v.z+v.d*.5,b=bucket(x,z),tone=j?stage.setting.signal:light.lamp;
      b.part('box',x,y,z,2.15,.78,.38,iron);b.part('box',x,y,z+.24,1.78,.43,.13,tone,0,0,0,.9);
      fixtures.push({x,y,z:z+1.1,radius:31,power:1.28,color:tone});
    }
  }
  if(stage.gallery.length)for(const g of stage.gallery)for(const k of [-1,1]){
    fixtures.push({x:g.x+k*(g.width*.5-1),y:5.8,z:g.z+g.depth*.45,radius:49,power:1.52,color:k<0?light.lamp:stage.setting.signal});
  }
  let lastX=Infinity,lastZ=Infinity;
  return p=>{
    if(Math.hypot(p.x-lastX,p.z-lastZ)<12)return;
    lastX=p.x;lastZ=p.z;
    const dist=o=>(o.x-p.x)**2+(o.z-p.z)**2;
    setHarborLights(fixtures.filter(f=>dist(f)<170**2).sort((a,b)=>dist(a)-dist(b)).slice(0,3),
      proxies.filter(f=>dist(f)<220**2).sort((a,b)=>dist(a)-dist(b)).slice(0,5));
  };
}

