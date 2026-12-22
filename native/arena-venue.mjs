import * as T from 'three';
import {arenaFaces,arenaRoster} from './season.mjs';
import {originalPortrait} from './portraits.mjs';
import {bitGeometry,bitMaterial} from '../render/bit-drones.mjs';

const [{Batch},{civilWorks},{cargoMesh}]=typeof document==='undefined'?[{},{},{}]:await Promise.all([
  import('../render/geometry.mjs'),import('../render/login-terrain.mjs'),import('./field-details.mjs')
]);

const radius=126,ceiling=96;
const edges=Array.from({length:6},(_,i)=>{
  const angle=i*Math.PI/3;
  return {angle,x:Math.sin(angle),z:-Math.cos(angle)};
});
export const palettes={
  D:{accent:0xffc078,secondary:0x68d8d9,sky:0x42576e,horizon:0xb78564,deck:0x333d43},
  C:{accent:0x55e4e9,secondary:0xed8bd3,sky:0x131530,horizon:0x344e73,deck:0x192a3e},
  B:{accent:0xbbe969,secondary:0xd0b8ff,sky:0x16172e,horizon:0x40406f,deck:0x213033},
  A:{accent:0xffb643,secondary:0xff782e,sky:0x241b2a,horizon:0x825130,deck:0x363038},
  H:{accent:0x78f4ff,secondary:0xffe48c,sky:0x10182d,horizon:0x3e6288,deck:0x1b273a},
  EX:{accent:0xf7a358,secondary:0x92aeed,sky:0x36355b,horizon:0x8c7588,deck:0x423e47},
  guardrail:{accent:0xfcb64f,secondary:0xffebcc,sky:0x2a201c,horizon:0x795434,deck:0x3a342e},
};
const layout={
  18:[[-37,-8,7],[44,-38,10],[-70,-61,15],[65,33,6]],
  17:[[-48,4,11],[40,-38,7],[74,29,14],[-63,-75,6]],
  16:[[-80,-13,22],[82,-34,25],[-45,-53,7],[43,44,9]],
  15:[[-42,-20,12],[43,-26,8],[-75,34,7],[62,51,10]],
  13:[[-31,-19,8],[35,-56,17],[-68,17,18],[58,46,8]],
  12:[[-32,-28,9],[48,-5,24],[71,-65,16],[-70,43,10]],
  11:[[-48,-40,14],[36,27,8],[-65,38,18],[69,-34,22]],
  10:[[-39,-12,18],[39,-12,18],[-71,30,11],[71,30,11]],
  '05-EX':[[-46,-28,7],[37,-6,9],[-68,35,12],[66,-69,16]],
  '07-EX':[[-48,-30,10],[48,-30,10],[-61,29,12],[61,29,12]],
  5:[[-44,-18,15],[47,-24,14],[-66,38,13],[68,31,15]],
  6:[[-46,-20,14],[46,-20,14],[-70,34,12],[70,34,12]],
  // S11/12-D: C-14 keeps long open sight lines (the sniper duel) with two tall blocks near the middle and two low ones out wide.
  14:[[-30,-38,15],[30,-38,15],[-74,24,8],[74,24,8]],
  // S13-D: B-09 keeps mid-range lanes around two inner blocks (GLM circles at 58 m); B-08 keeps the sky open over low
  // cover (Kimi holds her band overhead).
  9:[[-36,-30,14],[36,-30,14],[-72,26,9],[72,26,9]],
  8:[[-42,-16,7],[42,-16,7],[-66,40,5],[66,40,5]],
  // S14-D: B-07 keeps the floor open for the shockwave rings (low cover out wide) with two mid blocks to break her
  // missiles' line (she circles at 46 m).
  7:[[-40,-24,11],[40,-24,11],[-74,30,5],[74,30,5]],
  // S18/19-D: A-04 keeps her 56 m band open with two tall inner blocks that break the core beam's line and two low ones
  // out wide (the torpedo fan skims over them).
  4:[[-34,-28,16],[34,-28,16],[-72,30,6],[72,30,6]],
  // S20-D: A-03 breaks her straight rush lines with two inner blocks (she circles at 38 m) and keeps low cover out wide.
  3:[[-38,-24,13],[38,-24,13],[-72,32,7],[72,32,7]]
};
// S14-D (C-26): B-07 lights the B venue as the festival stage (gold and turquoise under a violet dusk; coral stays on the
// arch panels so the floor grid never hides the coral shockwave rings), with a patchwork arch of speaker stacks and LED
// panels beyond the north fence. Same batch as the fence, no extra draw call.
const festivalB={...palettes.B,accent:0xfacc15,secondary:0x2dd4bf,sky:0x140b26,horizon:0x5a2f55,deck:0x201a2c};
// S13-D (C-26): B-09 lights the B venue in GLM's emerald mirror green with amber, and a row of leaning obsidian mirror
// slabs stands beyond the north fence; B-08 turns it to Kimi's moonlit night (lavender and crescent silver) with a
// silver crescent hung over the north fence. Same batch as the fence, no extra draw call.
const mirrorB={...palettes.B,accent:0x2dd4bf,secondary:0xf5b041,sky:0x0c1418,horizon:0x2b4a4a,deck:0x15232a};
const moonB={...palettes.B,accent:0xc4b5fd,secondary:0xe2e8f0,sky:0x0b0d22,horizon:0x34305e,deck:0x1a1b2c};
// S11/12-D (C-26): C-14 lights the C venue in the neutral hub's ice blue and rose under a pale snow sky, and the dead-gray
// LOGOUT monolith stands beyond the north fence (no lettering).
const hubC={...palettes.C,accent:0x7dd3fc,secondary:0xf472b6,sky:0x1b2433,horizon:0x8796ab,deck:0x1f2a38};
// S9-D (C-26): A-06 keeps the A venue, floor and key art; the floodlights alternate amber and emerald cyan and pirate
// banners hang on the fence. Crimson stays on the banner cloth only (red is the danger colour on the glass).
const pirateA={...palettes.A,secondary:0x06b6d4};
// S18/19-D (C-26): A-04 keeps the A venue and floor; the floodlights turn to DeepSeek's abyss (cobalt with aqua, the
// 원안 hull colours 0x376779 / 0x62f1fb) under a deep-sea night, and a whale fluke and two coolant towers stand beyond the
// north fence. Same batch as the fence, no extra draw call.
const abyssA={...palettes.A,accent:0x62f1fb,secondary:0x5b8def,sky:0x08121f,horizon:0x1f4a5e,deck:0x18242f};
// S20-D (C-26): A-03 keeps the A venue and floor; the floodlights turn to Grok's night highway (the 원안 exhaust orange
// 0xff6b00 with the fibre-lane cyan 0x06b6d4) under a neon night, and a toll-gate gantry stands beyond the north fence.
// Same batch as the fence, no extra draw call.
const rebelA={...palettes.A,accent:0xff6b00,secondary:0x06b6d4,sky:0x0b0e14,horizon:0x3b2a20,deck:0x1e2128};
export const arenaIntroSeconds=3;

export function arenaStage(entry,{id,grade,episode,source,opponent,spec,extras={},mission={},reward}){
  const {rank,name}=entry,guardrail=rank==='07-EX';
  const introType=guardrail?'B3':'B2';
  const temporary=!guardrail&&(grade==='D'||grade==='EX');
  const venue=guardrail?'simulation':grade==='EX'?'viaduct':rank===15?'observatory':temporary?'dock':'simulation';
  const place={viaduct:'제3교각 임시 경기장',observatory:'관측소 하역장 임시 경기장',dock:'제3 부두 임시 경기장',
    simulation:guardrail?'아펙스 안전 연구소 · 모의 방어 시뮬레이션':'ALL-BENCH 시뮬레이션 결투장'}[venue];
  const art={viaduct:'viaduct',observatory:'observatory',dock:'yard',simulation:grade==='A'||grade==='H'?'simulation-a':grade==='B'?'simulation':'simulation-c'}[venue];
  const format=typeof rank==='string'?rank:grade+'-'+String(rank).padStart(2,'0');
  // COMMON-0 C-10: a grade without its own palette yet (S) borrows A until its look is decided.
  const palette=entry.palette??(guardrail?palettes.guardrail:rank===15?{...palettes.D,sky:0x24344f,horizon:0x78879e,accent:0xf1bf8c}:rank===6?pirateA:rank===14?hubC:rank===9?mirrorB:rank===8?moonB:rank===7?festivalB:rank===4?abyssA:rank===3?rebelA:palettes[grade]??palettes.A),foe=opponent.id;
  const frame=entry.frameName??spec.name,portrait=(arenaFaces[rank]??[]).map(originalPortrait).find(Boolean);
  const shields=grade==='B';
  // COMMON-0 C-10: generated duels bring their cover layout (arena-generator.mjs) for ranks this table lacks.
  const blocks=(layout[rank]??entry.layout).map(([x,z,h],i)=>({id:'cover-'+i,kind:temporary?'container':'data-block',x,z,
    h:temporary?(i===2?5:3)*2.9:h,w:temporary?(i===2?10.4:7.8):shields?20:i%2?15:12,d:temporary?12.2:shields?17.3:i%2?24:18,
    bottom:!temporary&&!shields&&i>1?3.5:0}));
  if(shields)blocks.push({id:'raised-landing',kind:'plinth',x:0,z:-56,h:3,w:34,d:29.4,bottom:0});
  else if(temporary)blocks.push({id:'raised-landing',kind:'plinth',x:22,z:-87,h:2,w:26,d:14,bottom:0});
  else for(let i=0;i<3;i++)blocks.push({id:'landing-step-'+i,kind:'plinth',x:-13+i*13,z:-84,h:1.5+i*1.5,w:13,d:19,bottom:0});
  const x=rank===16?28:0,z=-33;
  const boss={...opponent,x,z,home:{x,y:opponent.altitude??0,z}};
  const duel={id:'duel',when:{start:true},site:{name:place,x:boss.x,z:boss.z,height:boss.altitude??0},units:[boss],targets:[foe]};
  const key=grade==='A'?0xffd29b:guardrail?0xffe8cb:0xe2eef7;
  return {id,episode,arenaRank:rank,arena:{format,grade,palette,venue,temporary,frame,name,portrait,ap:entry.ap},
    seed:source.seed,area:place,place,title:format+' · '+name,english:['ALL-BENCH',format+'.'],
    start:{x:0,z:58},launchAltitude:0,limits:{x:147,z:147,ceiling},
    flightArt:source.flightArt,openingArt:'./assets/art/raven-arena-'+art+'.webp',
    steadyFlightCamera:true,sceneryHullLOD:true,
    ravenLook:{direction:[-.45,.65,-.59],key,ground:palette.deck,fog:palette.horizon},
    setting:{style:'tidal',nightFog:palette.sky,light:{key,shade:0x8b9eac,sunDisc:0}},
    atmosphere:{density:0,cloudDensity:0,banks:[]},buildVenue:buildArena,
    blocks,relief:[],structures:[],zones:[],checkpoints:[],services:[],objectives:[],patrols:[],radio:{},
    intro:{[foe]:{type:introType,seconds:guardrail?2.6:1.8,card:{name,frame,rank:format},music:'boss',seal:false}},
    enemies:{[boss.type]:{...spec,name:frame,arenaPilot:name},...extras},waves:[duel],engagement:{requiredTargets:[foe]},win:{defeated:foe},
    winLabel:name+' 격파',victory:'모의전 승리',reward,summary:[place+' · 1:1'],signal:()=>'',
    briefing:'리페어 없이 '+(guardrail?frame:name+' 기체')+'와 결투합니다.',optional:reward?'승리 시 '+entry.unlock:'재도전 · 추가 상금 없음',
    mission:{fieldRadio:false,liveLaunch:true,closingRadio:[],init(){},flags:()=>({}),contact:()=>null,...mission,
      earnings:r=>({arenaRank:rank,id:r.id,net:reward,base:reward,bonus:0,bounty:0,ammo:0,repair:0,grade:'승리',time:r.time,kills:r.kills})}};
}

export function containArena(body){
  const limit=radius-body.radius*.64;
  for(const edge of edges){
    const depth=body.x*edge.x+body.z*edge.z-limit;
    if(depth<-6)continue;
    const outward=body.vx*edge.x+body.vz*edge.z;
    if(outward>0){
      const brake=T.MathUtils.smoothstep(depth,-6,0)*outward;
      body.vx-=edge.x*brake;body.vz-=edge.z*brake;
    }
    if(depth>0){body.x-=edge.x*depth;body.z-=edge.z*depth;}
  }
}

const point=(b,x,y,z,w,h,d,color,angle=0,glow=0)=>b.part('box',x,y,z,w,h,d,color,0,angle,0,glow);
const litFence=venue=>venue==='observatory'||venue==='viaduct';
function assembly(root,name,paint){
  const batch=new Batch('structure');
  paint(batch);
  const mesh=batch.mesh(root);mesh.name=name;
  return mesh;
}

function arenaSky(root,{palette,venue,training}){
  const sky=new T.Mesh(new T.SphereGeometry(510,32,16),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,fog:false,
    uniforms:{top:{value:new T.Color(palette.sky)},horizon:{value:new T.Color(palette.horizon)}},
    vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 p;uniform vec3 top,horizon;
      float noise(vec2 cell){return fract(sin(dot(cell,vec2(127.1,311.7)))*43758.5453);}
      void main(){vec3 ray=normalize(p);
        float h=smoothstep(-.04,.62,ray.y);
        vec3 c=mix(horizon,top,h);
        ${venue==='dock'?`
          float v=max(0.,dot(ray,normalize(vec3(-.71,.16,-.69))));
          c+=vec3(.66,.34,.12)*(.53*pow(v,12.)+smoothstep(.9989,.9994,v));
        `:''}
        ${venue==='observatory'?`
          float high=smoothstep(-.025,.36,ray.y);
          c=mix(c*.39,top*.62,high);
          vec2 grid=vec2(atan(ray.z,ray.x)*123.,ray.y*296.);
          vec2 cell=floor(grid);
          vec2 offset=vec2(noise(cell+17.),noise(cell-23.))*.64+.18;
          float star=1.-smoothstep(.028,.14,length(fract(grid)-offset));
          float mist=exp(-abs(ray.y-.10-.13*sin(grid.x*.009))*16.);
          c+=horizon*(.085*mist+star*step(.957,noise(cell))*(.35+.57*high));
        `:''}
        ${training?`
          vec3 lamp=normalize(vec3(-.51,.56,-.64));
          vec3 sun=normalize(vec3(.42,.153,.89));
          float w=max(0.,dot(ray,lamp)),b=max(0.,dot(ray,sun));
          c+=vec3(.44,.566,.8)*pow(w,9.)+vec3(.58,.53,.47)*pow(b,22.);
          c+=horizon*.29*exp(-abs(ray.y+.062)*8.);
        `:venue==='simulation'?'c+=horizon*.56*exp(-abs(ray.y+.012)*46.);':''}
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }));
  sky.name='arena-distance-sky';sky.frustumCulled=false;sky.renderOrder=-1;root.add(sky);
}

function arenaFloor(root,{palette,temporary,venue,grade,training}){
  const floor=new T.Mesh(new T.PlaneGeometry(1200,1200),new T.ShaderMaterial({
    uniforms:{deck:{value:new T.Color(palette.deck)},accent:{value:new T.Color(palette.accent)},
      tone:{value:new T.Color(palette.secondary)},horizon:{value:new T.Color(palette.horizon)},yard:{value:Number(temporary)}},
    vertexShader:'varying vec2 xy;void main(){xy=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 xy;uniform vec3 deck,accent,tone,horizon;uniform float yard;
      float ink(vec2 p){return fract(sin(dot(p,vec2(113.1,271.7)))*4431.29);}
      void main(){
        vec2 p=xy,ab=abs(p);
        float rim=max(ab.y,dot(ab,vec2(.8660254,.5)));
        vec2 tile=floor((p+vec2(0.,5.))/10.);
        vec2 edge=abs(fract((p+vec2(0.,5.))/10.)-.5);
        float seam=smoothstep(.451,.495,max(edge.x,edge.y)),repeated=mod(tile.x+tile.y,3.);
        float abrasion=sin(p.x*.23+p.y*.32)*sin(p.y*.83-p.x*.41);
        vec3 color=deck*(.73+.45*ink(tile)+abrasion*.065);
        float border=smoothstep(119.,120.,rim)*(1.-smoothstep(129.,130.,rim));
        float lane=(1.-smoothstep(2.4,3.,abs(abs(p.x)-mix(18.,10.5,yard))))*step(19.,ab.y)*step(mod(p.y,11.),8.);
        float circle=1.-smoothstep(${litFence(venue)?'.68,1.34':'.45,1.05'},abs(length(p)-26.));
        float startBand=(1.-smoothstep(1.6,2.4,abs(ab.y-44.)))*(1.-smoothstep(15.,19.,ab.x));
        ${venue==='dock'||venue==='viaduct'?'if(rim>127.5)discard;':''}
        float markings=max(max(border,lane),max(circle,startBand))*step(rim,128.);
        float stripes=step(.49,fract((p.x+p.y)*.21));
        color=mix(color,accent,mix(${grade==='B'?'.25':'.43'},${litFence(venue)?'.37+.40*stripes':'.26+.42*stripes'},yard)*markings);
        float signal=(1.-yard)*step(rim,126.)*seam;
        color=mix(color,mix(accent,tone,step(1.5,repeated)),signal*.25);
        color*=1.-yard*seam*.42;
        ${grade==='B'?`
          float inlay=smoothstep(.400,.478,max(edge.x,edge.y));
          float live=step(1.5,ab.x)*smoothstep(6.,13.,ab.x)*step(rim,125.);
          float bus=inlay*live*(.69+.18*step(.23,fract((p.x+p.y)*.22)));
          color=mix(color,mix(accent,tone,.12*step(1.5,repeated)),bus);
        `:''}
        ${litFence(venue)?`
          float inner=smoothstep(106.,107.,rim)*(1.-smoothstep(114.,115.,rim));
          float outer=smoothstep(121.,122.,rim)*(1.-smoothstep(124.,125.,rim));
          float approach=(1.-smoothstep(1.15,1.65,abs(ab.x-24.)))*step(25.,ab.y)*step(rim,106.);
          color=mix(color,accent,max((.27+.51*stripes)*max(inner,outer),approach*.78*step(mod(p.y,12.),8.)));
        `:''}
        ${venue==='observatory'?`
          float basalt=ink(floor(p/16.))*.35+abrasion*.11;
          float road=(1.-smoothstep(5.,6.,abs(abs(p.x)-46.)))*step(129.,p.y);
          vec3 service=mix(deck*(.32+basalt),deck*(.86-.32*seam),road);
          color=mix(color,service,smoothstep(127.5,130.,rim));
        `:''}
        float fog=smoothstep(123.,590.,distance(cameraPosition.xz,vec2(p.x,-p.y)));
        ${temporary?`color=mix(color,horizon*${venue==='observatory'?'.17':'.45'},fog);`:`
          float outer=smoothstep(126.,132.,rim);
          vec2 bands=min(fract(p/18.),1.-fract(p/18.));
          float grid=1.-smoothstep(.008,.012+max(fwidth(p.x),fwidth(p.y))/21.,min(bands.x,bands.y));
          color=mix(color,mix(deck*.42,accent*.46,grid*.66),outer);
          color=mix(color,horizon*.61,fog*.89);
        `}
        ${training?`
          float dist=distance(cameraPosition.xz,vec2(p.x,-p.y));
          vec2 uv=(p+vec2(0.,5.))/2.5;
          vec2 band=max(fwidth(uv),vec2(.001));
          vec2 st=abs(fract(uv+.5)-.5);
          vec2 screen=st/band;
          float fine=(1.-smoothstep(.06,.85,min(screen.x,screen.y)))*(1.-smoothstep(.14,.56,max(band.x,band.y)));
          float hair=1.-smoothstep(.06,1.11,min(st.x/.018,st.y/.018));
          float panels=ink(floor(uv))*.12+ink(floor(uv*.25))*.18;
          vec3 v=normalize(cameraPosition-vec3(p.x,0.,-p.y));
          float sheen=pow(max(0.,dot(reflect(-v,vec3(0.,1.,0.)),normalize(vec3(-.51,.56,-.64)))),19.);
          float sky=pow(clamp(1.-v.y,0.,1.),4.);
          vec3 steel=deck*(.88+panels+abrasion*.074-.36*hair-.37*seam)+vec3(.24,.34,.47)*sheen;
          steel+=vec3(.12,.165,.211)*sky;
          float bolts=(1.-smoothstep(.025,.052,length(st-.072)))*(1.-smoothstep(11.,62.,dist));
          float corner=(1.-smoothstep(.023,.065,max(st.x,st.y)))*fine;
          vec3 m=mix(steel,horizon,.14*fine+.45*corner+.057*seam);
          m=mix(m,accent,.31*markings);
          m+=vec3(.12,.28,.4)*border*.42-vec3(.029,.034,.04)*bolts;
          color=mix(m,horizon*.84,smoothstep(79.,246.,dist));
        `:''}
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`
  }));
  floor.name='arena-panelled-deck';floor.rotation.x=-Math.PI/2;root.add(floor);
}

function arenaWater(root,palette){
  const water=new T.Mesh(new T.PlaneGeometry(1200,1200),new T.ShaderMaterial({
    uniforms:{horizon:{value:new T.Color(palette.horizon)},clock:{value:0}},
    vertexShader:'varying vec2 xy;void main(){xy=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 xy;uniform vec3 horizon;uniform float clock;
      void main(){
        vec2 p=xy;
        float swell=sin(p.x*.056+p.y*.081-clock*.45)+.65*sin(p.x*.132-p.y*.025+clock*.31);
        float a=sin(p.y*.58+p.x*.13+clock*.74+swell*1.5)*sin(p.y*.31-p.x*.21-clock*.55+swell);
        float ripple=pow(.5+.5*a,4.);
        float reflection=exp(-abs(p.x+p.y*.62)*.023)*smoothstep(78.,230.,p.y);
        vec3 shade=mix(vec3(.025,.078,.115),vec3(.091,.20,.26),ripple*.78);
        shade+=horizon*reflection*(.21+.66*ripple);
        float fog=smoothstep(135.,600.,distance(cameraPosition.xz,vec2(p.x,-p.y)));
        gl_FragColor=vec4(mix(shade,horizon*.53,fog),1.);
        #include <colorspace_fragment>
      }`
  }));
  water.name='arena-harbor-water';water.rotation.x=-Math.PI/2;water.position.y=-8.5;root.add(water);
  return time=>{water.material.uniforms.clock.value=time;};
}

function arenaBoard(root,arena){
  const {temporary,palette,venue}=arena;
  const guardrail=arena.format==='07-EX';
  const x=venue==='dock'?94:arena.grade==='B'?108:temporary?-71:-90,z=temporary?-119:-134;
  const y=venue==='dock'?35:temporary?26:arena.grade==='B'?60:49,w=temporary?55:70,h=temporary?21:35;
  const angle=Math.atan2(-x,58-z);
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=Math.round(1024*h/w);
  const c=canvas.getContext('2d'),cw=canvas.width,ch=canvas.height;
  const ink='#'+palette.accent.toString(16).padStart(6,'0');
  const bg=c.createLinearGradient(0,0,cw,ch);bg.addColorStop(0,'#172b3d');bg.addColorStop(1,'#111826');
  c.fillStyle=bg;c.fillRect(0,0,cw,ch);
  c.fillStyle=ink;c.fillRect(0,0,cw,7);
  c.textBaseline='top';c.font='700 41px system-ui,sans-serif';
  c.fillText(guardrail?'아펙스 안전 연구소':temporary?arena.format:arena.grade==='H'?'HIDDEN ARENA · '+arena.format:arena.grade==='A'||arena.training?'ALL-BENCH · '+arena.format:'ALL-BENCH',35,25);
  c.fillStyle='#52637c';c.fillRect(34,85,956,2);
  if(temporary||guardrail||arena.grade==='A'||arena.grade==='H'||arena.training){
    c.fillStyle='#f0f6f6';c.font='730 82px system-ui,sans-serif';c.fillText(arena.name,56,121,912);
    c.fillStyle='#b6d1da';c.font='550 51px system-ui,sans-serif';c.fillText(arena.frame,56,244,912);
  }else{
    c.font='630 30px system-ui,sans-serif';c.fillStyle='#a9becd';
    const cols=[35,210,865];
    ['순위','이름','점수'].forEach((text,i)=>c.fillText(text,cols[i],106));
    const rows=arenaRoster.filter(e=>Number.isInteger(e.rank)&&e.rank>=10&&e.rank<=13).sort((a,b)=>a.rank-b.rank);
    rows.forEach((entry,i)=>{
      const top=157+i*79,code=(entry.grade??'C')+'-'+entry.rank,selected=code===arena.format;
      c.fillStyle=selected?'#26374d':i%2?'#172337':'#1b2a3b';c.fillRect(24,top,976,75);
      if(selected){c.fillStyle=ink;c.fillRect(24,top,6,75);}
      c.fillStyle=selected?ink:'#d8e7ee';c.font='670 36px system-ui,sans-serif';
      c.fillText(code,cols[0],top+16);
      c.fillText(entry.name,cols[1],top+5,623);
      c.fillText(String(entry.b),cols[2],top+16);
      c.fillStyle='#a9becd';c.font='550 27px system-ui,sans-serif';
      c.fillText(entry.frameName,cols[1],top+43,623);
    });
  }
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:texture,toneMapped:false}));
  mesh.name='arena-leaderboard';mesh.position.set(x,y,z);mesh.rotation.y=angle;root.add(mesh);
  assembly(root,'arena-display-frame',b=>{
    const dark=temporary?0x405061:0x28374e;
    if(temporary)for(const side of [-1,1]){
      const span=side*(w/2+1.4),depth=2.3,top=y-h/2+.6;
      const ax=span*Math.cos(angle)-depth*Math.sin(angle),az=-span*Math.sin(angle)-depth*Math.cos(angle);
      point(b,x+ax,top/2,z+az,2.4,top,2.5,dark,angle);
    }
    for(const side of [-1,1]){
      point(b,x,y+side*(h/2+.23),z,w+1,.46,.75,palette.accent,angle,.65);
      const ax=side*(w/2+.24)*Math.cos(angle),az=-side*(w/2+.24)*Math.sin(angle);
      point(b,x+ax,y,z+az,.48,h,.75,dark,angle);
    }
  });
  root.userData.prepareEquipment=async (_,renderer)=>renderer?.initTexture(texture);
}

function wireHorizon(root,palette){
  const box=new T.BoxGeometry(1,1,1),wire=new T.EdgesGeometry(box),corners=wire.getAttribute('position');
  const points=[],colors=[];
  for(let i=0;i<52;i++){
    const angle=i*Math.PI*2/26+(i>=26?.14:0),range=215+(i>=26?137:0)+(i*17%45);
    const x=Math.sin(angle)*range,z=Math.cos(angle)*range,h=8+i*23%48;
    const y=i%3===0?25+i%7*5:h/2;
    const color=new T.Color(i%4===0?palette.secondary:palette.accent).multiplyScalar(i>=26?.16:.39);
    for(let j=0;j<corners.count;j++){
      points.push(x+corners.getX(j)*(10+i%7*5),y+corners.getY(j)*h,z+corners.getZ(j)*(12+i%4*6));
      colors.push(color.r,color.g,color.b);
    }
  }
  wire.dispose();box.dispose();
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const horizon=new T.LineSegments(geometry,new T.LineBasicMaterial({vertexColors:true,fog:false}));
  horizon.name='arena-wireframe-horizon';root.add(horizon);
}

function shieldCover(root,blocks,palette){
  const hex=new T.CylinderGeometry(.5,.5,1,6).rotateY(Math.PI/6);
  const armor=new T.InstancedMesh(hex,new T.MeshStandardMaterial({color:0x354a47,roughness:.86}),blocks.length);
  const shields=blocks.filter(block=>block.kind==='data-block');
  const seam=new T.InstancedMesh(hex.clone(),new T.MeshBasicMaterial({color:palette.accent}),shields.length*2);
  const form=new T.Object3D();
  blocks.forEach((block,i)=>{
    form.position.set(block.x,block.h/2,block.z);form.scale.set(block.w,block.h,block.w);
    form.updateMatrix();armor.setMatrixAt(i,form.matrix);
  });
  shields.forEach((block,i)=>{
    for(const [strip,height] of [.16,.82].entries()){
      form.position.set(block.x,block.h*height,block.z);form.scale.set(block.w+.2,strip?.74:.43,block.w+.2);
      form.updateMatrix();seam.setMatrixAt(i*2+strip,form.matrix);
    }
  });
  armor.name='arena-hex-shields';seam.name='arena-hex-shield-seams';root.add(armor,seam);
  assembly(root,'arena-hex-shield-inlays',b=>{
    for(const block of shields)for(const side of [-1,1]){
      const face=block.z+side*(block.w*Math.sqrt(3)/4+.11);
      const corners=Array.from({length:6},(_,i)=>{
        const angle=i*Math.PI/3;
        return [block.x+Math.cos(angle)*block.w*.21,block.h*(.49+Math.sin(angle)*.25),face];
      });
      corners.forEach((p,i)=>b.link(p,corners[(i+1)%corners.length],.40,palette.accent,.17,.84));
    }
  });
}

function dockScenery(b,palette){
  for(const x of [-112,-47,26,94]){
    point(b,x,-2.7,-194,58,12,20,0x505b62);
    point(b,x,3.3,-185,57,.8,1.3,0x798089);
    for(const offset of [-21,-7,7,21])point(b,x+offset,-2.7,-183,2.2,9,2.2,0x2f353d);
  }
  // Gantry legs on the far quay and a separate harbor jib across the left channel.
  for(const [x,z,h] of [[-94,-192,50],[-46,-195,60],[64,-194,43]]){
    b.link([x-15,3,z],[x-7,h,z],3.2,0x52616a);
    b.link([x+14,3,z],[x+5,h,z],3.2,0x52616a);
    b.link([x-7,h,z],[x+40,h+17,z+17],3.0,0x78654e);
    b.link([x-17,h+10,z],[x+40,h+17,z+17],1.9,0x78654e);
    b.link([x-12,h+9,z],[x+4,h,z],1.4,palette.accent);
    b.link([x+17,h+14,z+9],[x+21,h+9,z+9],1.2,0x534840);
    b.link([x+40,h+17,z+17],[x+40,h-18,z+17],.34,0x424a53);
    point(b,x+40,h-18,z+17,3.5,1,2.3,0x6b6d5d);
  }
  for(let i=0;i<10;i++){
    const x=-124+i*5.9;
    point(b,x,5.5,-194,5.7,5.0,9,[0x69554d,0x435d67,0x646751][i%3]);
  }
}

function observatoryRidges(root){
  const positions=[],colors=[],indices=[],segments=96;
  for(const [layer,range] of [247,394].entries()){
    const top=new T.Color(layer?0x34445e:0x202e40),base=new T.Color(layer?0x38465c:0x283347);
    for(let i=0;i<=segments;i++){
      const a=i/segments*Math.PI*2,phase=a+layer*.7,r=range+15*Math.cos(a*3+layer);
      const hills=15+20*Math.sin(phase*3)**2+11*Math.sin(phase*7)**2+7*Math.cos(phase*19)**2;
      const x=Math.sin(a)*r,z=-Math.cos(a)*r;
      const n=positions.length/3;
      positions.push(x,0,z,x,hills,z);colors.push(base.r,base.g,base.b,top.r,top.g,top.b);
      if(i)indices.push(n-2,n,n-1,n-1,n,n+1);
    }
  }
  const geometry=new T.BufferGeometry();geometry.setIndex(indices);
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const ridges=new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false}));
  ridges.name='arena-observatory-ridges';root.add(ridges);
}

function observatoryScenery(root,b,palette){
  observatoryRidges(root);
  const dome=new T.Group();dome.position.set(-29,19,-177);root.add(dome);
  const shell=new T.Mesh(new T.SphereGeometry(24,28,12,0,Math.PI*2,0,Math.PI/2),
    new T.MeshStandardMaterial({color:0x92a4bc,metalness:.3,roughness:.62}));
  shell.scale.y=.84;dome.add(shell);
  const slot=new T.Mesh(new T.SphereGeometry(24.2,3,12,Math.PI*.39,.25,0,Math.PI/2),
    new T.MeshBasicMaterial({color:0x111e31,side:T.DoubleSide}));
  slot.scale.y=.84;dome.add(slot);
  point(b,-29,8.9,-177,53,17.8,46,0x4b5b71);
  point(b,-29,18.48,-177,54,1.04,46.6,0x9daebb);
  point(b,-29,17.4,-153.55,48,.72,.38,palette.secondary,0,.81);
  for(let i=-3;i<=3;i++){
    point(b,-29+i*6.8,7.8,-153.8,4.6,8.1,.55,0x242f43);
    point(b,-29+i*6.8,11.9,-153.38,4.3,.62,.36,i%2?palette.accent:palette.secondary,0,.84);
  }

  const arrays=[[42,22,-188,1],[-131,15,-199,.44],[124,17,-203,.49],[80,18,-231,.56]];
  const dish=new T.LatheGeometry([[0,0],[7,.8],[13,2.8],[19,6.8],[21,8.4],[21,7.6],[19,6],[13,2],[7,0],[0,-.85]]
    .map(p=>new T.Vector2(...p)),24);
  const dishes=new T.InstancedMesh(dish,new T.MeshStandardMaterial({color:0xa3aebb,roughness:.72,side:T.DoubleSide}),arrays.length);
  dishes.name='arena-observatory-array';root.add(dishes);
  const mount=new T.Object3D(),rim=new T.Vector3(),feed=new T.Vector3();
  arrays.forEach(([x,y,z,size],i)=>{
    mount.position.set(x,y,z);mount.rotation.set(.68+i*.10,.14*i,-.41+i*.29);mount.scale.setScalar(size);
    mount.updateMatrix();dishes.setMatrixAt(i,mount.matrix);
    point(b,x,y/2,z,13*size,y,12*size,0x647e91);
    feed.set(0,17,0).applyMatrix4(mount.matrix);
    for(let j=0;j<5;j++){
      const a=j*Math.PI*2/5;
      rim.set(20*Math.cos(a),8,20*Math.sin(a)).applyMatrix4(mount.matrix);
      b.link(rim.toArray(),feed.toArray(),.51*size,0x708894);
    }
    point(b,feed.x,feed.y,feed.z,2.1*size,2.8*size,2.1*size,palette.secondary,0,.75);
  });
  for(const [x,z,side] of [[-84,-175,1],[88,-164,-1]]){
    const tip=x+side*29;
    point(b,x,18,z,7,36,7,0x536777);
    b.link([x,36,z],[tip,43,z+7],2.2,0x8d795d);
    b.link([x,43,z],[tip,43,z+7],1.25,0x7894a2);
    b.link([x,43,z],[x,31,z],1.22,0x7894a2);
    b.link([x+side*10,38,z+2],[x+side*13,43,z+3],1,0x7894a2);
    b.link([tip,42,z+7],[tip,19,z+7],.34,0x8199a5);
    point(b,tip,18.4,z+7,4,1.4,2,palette.accent,0,.85);
    for(let i=0;i<5;i++){
      const cx=x+side*(5+i*5.8),depth=z+9+(i%2)*5;
      for(let tier=0;tier<1+i%3;tier++){
        point(b,cx,1.38+2.8*tier,depth,5.6,2.69,10,[0x795e55,0x435e70,0x646b64][(i+tier)%3]);
        point(b,cx,2.56+2.8*tier,depth+5.12,5.1,.23,.4,0x8898a1);
      }
    }
  }
}

function viaductScenery(b,palette){
  civilWorks(b,{kind:'viaduct',x:40,z:-162,w:330,d:18,bottom:25,h:34});
  for(const x of [-84,-25,36,96,155]){
    point(b,x,8,-162,6.8,33,15,0x5a5865);
    point(b,x,22,-162,12,6,17,0x7c7783);
    point(b,x,32.5,-151.9,15,2.3,.46,palette.accent,0,.81);
    point(b,x,14,-154.25,1.15,18,.49,palette.accent,0,.57);
    point(b,x+20,29,-151.9,17,.94,.4,palette.secondary,0,.86);
  }
  for(const x of [-122,-49,24,97,170]){
    point(b,x,38,-168,.83,8,.83,0x636479);
    point(b,x,42,-166,2.6,.65,3.1,palette.secondary,0,.79);
  }
}

// Hanging pirate banners on every third fence post: crimson cloth, an emerald-cyan hem and a pale skull mark.
function pirateBanners(b,palette){
  for(const {x,z,angle} of edges){
    const dx=Math.cos(angle),dz=Math.sin(angle);
    for(const i of [-3,0,3]){
      const X=x*radius+dx*i*15.8-dx*7.6-x*1.1,Z=z*radius+dz*i*15.8-dz*7.6-z*1.1;
      point(b,X,8.6,Z,.34,1.1,.34,0x4f6471,-angle);
      point(b,X,5.7,Z,4.2,5.4,.16,0x7a1717,-angle,.18);
      point(b,X,3.05,Z,4.2,.34,.2,palette.secondary,-angle,.72);
      point(b,X,6.3,Z,1.25,1.05,.22,0xe7dccb,-angle,.35);
      point(b,X,5.55,Z,.7,.32,.22,0xe7dccb,-angle,.35);
    }
  }
}
// The training apron stays clear. All service architecture is beyond the
// flight envelope, at the same hexagonal alignment as the perimeter lamps.
function simulatorGallery(b){
  for(const {x,z,angle} of edges){
    const dx=Math.cos(angle),dz=Math.sin(angle);
    const slab=(along,out,y,w,h,d,c,lit=0)=>point(b,x*out+dx*along,y,z*out+dz*along,w,h,d,c,-angle,lit);
    slab(0,175,6,212,12,18,0x71879b);
    slab(0,164,9.2,191,.7,3.4,0xbbddf4,.7);
    slab(0,189,21,219,15,18,0x859aae);
    slab(0,177,19,211,2.8,2,0x60768b);
    for(let j=-4;j<=4;j++){
      const a=j*22.4,corner=j%4===0;
      const h=corner?75:42+13*Math.cos(j*2.51+angle);
      slab(a,197,h*.5,20.7,h,20,corner?0x688297:0x8297a9);
      slab(a-8.6,182,h*.47,1.9,h*.94,9,0x7890a1);
      slab(a-8.6,177,h*.47,.24,h*.89,1.5,0xcef1fb,.64);
      slab(a,165,3,17.9,6,.8,0x4e687d);
      if(j%2===0){
        slab(a,166,18,10.9,36,4.1,0x576f84);
        slab(a,162,27,8.8,12,2.6,0x647f96);
        slab(a,160,28,6.3,.53,.46,0xd0eafb,.85);
        slab(a,160,30,6.3,.53,.46,0xc9e5f5,.54);
        for(let k=0;k<4;k++)slab(a,163,6+1.74*k,8.4,.69,.34,0x3a4c63);
      }
      slab(a,173,21.26,18,.72,1.2,0xc8e8f6,.57);
    }
  }
}
export function buildArena(stage){
  const root=new T.Group(),{arena}=stage,{palette,temporary}=arena;
  root.name='arena-venue-'+arena.format;
  arenaSky(root,arena);arenaFloor(root,arena);
  const waterfront=arena.venue==='dock'||arena.venue==='viaduct';
  const fenceLights=litFence(arena.venue)||arena.format==='07-EX'||arena.grade==='A';
  const water=waterfront?arenaWater(root,palette):null;
  if(temporary){
    const cargo=stage.blocks.filter(b=>b.kind==='container').flatMap((p,i)=>
      Array.from({length:Math.round(p.h/2.9)},(_,level)=>Array.from({length:Math.round(p.w/2.6)},(_,col)=>({
        x:p.x-p.w/2+(col+.5)*2.6,z:p.z,bottom:level*2.9,h:(level+1)*2.9,
        pigment:[0x80543e,0x536b79,0x737564][(i+level+col)%3]
      }))).flat());
    root.add(cargoMesh(cargo,stage.ravenLook));
  }
  if(arena.grade==='B')shieldCover(root,stage.blocks,palette);
  assembly(root,'arena-boundary-and-cover',b=>{
    stage.blocks.forEach((p,i)=>{
      const y=p.bottom??0,h=p.h-y,c=i%2?palette.secondary:palette.accent;
      if(temporary&&p.kind==='container'){
        point(b,p.x,p.h-1.17,p.z+p.d/2+.13,p.w*.73,1.23,.3,c,0,.65);
        return;
      }
      if(arena.grade==='B')return;
      point(b,p.x,y+h/2,p.z,p.w,h,p.d,0x2a4052);
      point(b,p.x,p.h+.10,p.z,p.w+.35,.18,p.d+.35,c,0,.39);
      if(p.kind==='data-block'){
        for(let t=-.36;t<=.37;t+=.24)point(b,p.x+t*p.w,y+h*.47,p.z+p.d*.51,.78,h*.7,.37,c,0,.42);
        if(!temporary)point(b,p.x,y+h*.24,p.z-p.d*.51,p.w*.71,.37,.4,c,0,.55);
      }
      point(b,p.x,y+.2,p.z+p.d/2+.24,p.w*.65,.36,.48,0x172b3a);
    });
    for(const {x,z,angle} of edges){
      const dx=Math.cos(angle),dz=Math.sin(angle);
      if(waterfront)point(b,x*126.7,-4.35,z*126.7,146,8.7,2.1,0x56636b,-angle);
      for(let i=-4;i<=4;i++){
        const X=x*radius+dx*i*15.8,Z=z*radius+dz*i*15.8;
        const wall=waterfront?.92:temporary?2.4:1.9;
        point(b,X,wall/2,Z,15.4,wall,1.3,i%2?0x536271:0x34485b,-angle);
        point(b,X,wall+.22,Z,14.3,.22,.86,palette.accent,-angle,.72);
        if(waterfront){
          point(b,X,2.85,Z,15.37,.17,.18,0x8c989f,-angle);
          point(b,X,1.91,Z,15.37,.12,.15,0x717e84,-angle);
        }
        if(fenceLights){
          point(b,X,4.1,Z,15.6,.43,.59,0x59616b,-angle);
          point(b,X,7.75,Z,15.6,.52,.65,0x59616b,-angle);
          point(b,X,4.66,Z,14.1,.85,.68,palette.accent,-angle,.9);
          point(b,X,7.05,Z,13.5,1.28,.75,i%3===1?palette.secondary:palette.accent,-angle,.94);
          point(b,X,3,Z,8.4,1.95,.49,palette.accent,-angle,.84);
        }
        const post=i%3===0?9:fenceLights?8:waterfront?3.1:temporary?6.2:4.8;
        point(b,X-dx*7.6,post*.5,Z-dz*7.6,.96,post,1.4,0x4f6471,-angle);
        if(i%3===0){
          point(b,X-dx*7.6,post,Z-dz*7.6,2.9,.8,1.23,temporary?0xffedce:palette.secondary,-angle,.86);
          point(b,X,ceiling,Z,12,.30,.38,palette.secondary,-angle,.60);
        }
      }
    }
    if(arena.training)simulatorGallery(b);
    if(arena.venue==='dock')dockScenery(b,palette);
    if(arena.venue==='observatory')observatoryScenery(root,b,palette);
    if(arena.venue==='viaduct')viaductScenery(b,palette);
    if(arena.format==='A-06')pirateBanners(b,palette);
    // S18/19-D: A-04's whale fluke (two swept graphite lobes on a stem) and two coolant towers with aqua rings.
    if(arena.format==='A-04'){
      point(b,0,20,-214,6,40,6,0x1c2a36);
      for(const side of [-1,1]){
        b.part('box',side*16,44,-214,30,7,4,0x22323f,0,0,side*.32);
        b.part('box',side*16,44,-211.8,26,1.2,.4,0x62f1fb,0,0,side*.32,.7);
        point(b,side*62,30,-208,11,60,11,0x1a2733);
        for(let k=0;k<4;k++)point(b,side*62,10+k*14,-202.4,11.6,1.1,.5,k%2?0x5b8def:0x62f1fb,0,.8);
      }
      point(b,0,.6,-212,140,1.2,14,0x14202a);
    }
    // S20-D: A-03's toll-gate gantry (two graphite pillars, a beam with an orange light strip and three cyan lane lamps).
    if(arena.format==='A-03'){
      for(const side of [-1,1]){point(b,side*46,22,-212,7,44,7,0x262a31);point(b,side*46,2,-207.6,8,1.2,.4,0x06b6d4,0,.8);}
      point(b,0,46,-212,100,6,7,0x2b3038);
      point(b,0,46,-208.4,92,1.4,.4,0xff6b00,0,.9);
      for(const x of [-24,0,24])point(b,x,40.6,-210,4,1.6,4,0x06b6d4,0,.85);
      point(b,0,.6,-212,140,1.2,14,0x15181e);
    }
    if(arena.format==='C-14'){
      point(b,0,44,-212,30,88,7,0x4b5563);
      point(b,0,47,-208.4,12,12,.4,0x6b7280);
      point(b,0,.6,-212,38,1.2,12,0x374151);
    }
    // S13-D: B-09's leaning obsidian mirror slabs (emerald edge strip) and B-08's silver crescent over the north fence.
    if(arena.format==='B-09')for(let k=-2;k<=2;k++){
      const x=k*30,z=-206-Math.abs(k)*6,tilt=.62*(k%2?1:-1)*.5;
      b.part('box',x,26,z,18,52,2.4,0x0b1016,.5,k*.12,tilt);
      b.part('box',x,26,z+1.3,15,48,.3,0x177a6b,.5,k*.12,tilt,.35);
      point(b,x,.8,z+6,22,1.6,14,0x1f2a33);
    }
    if(arena.format==='B-08'){
      for(let k=0;k<11;k++){
        const a=-1.95+k*.39,r=30-7*Math.cos(a*.8);
        b.part('box',Math.sin(a)*r-6,78+Math.cos(a)*r,-232,9.6,3.2-1.6*Math.abs(Math.sin(a*.7)),2,0xe2e8f0,0,0,-a,.92);
      }
      for(const x of [-54,54]){point(b,x,22,-210,1.6,44,1.6,0x2a2b3c);point(b,x,44.6,-210,3.2,1.2,3.2,0xc4b5fd,0,.95);}
    }
    // S14-D: B-07's festival arch over the north fence: two speaker stacks (graphite cabinets, gold cones), a beam of
    // patchwork LED panels in coral, turquoise and gold, and marquee bulbs along its underside.
    if(arena.format==='B-07'){
      const ink=[0xfb7185,0x2dd4bf,0xfacc15];
      for(const x of [-46,46]){
        for(let k=0;k<4;k++){
          point(b,x,6+k*12,-214,15,11,9,0x231c2e);
          for(const dy of [-2.6,2.6])point(b,x,6+k*12+dy,-209.3,6.2,4.2,.4,0xe2b23c,0,.55);
        }
        point(b,x,50,-214,17,2,11,0x3a3440);
      }
      for(let k=0;k<9;k++){
        const x=-36+k*9;
        point(b,x,53,-214,8.4,8,2,0x2a2333);
        point(b,x,53,-212.8,7.4,7,.3,ink[k%3],0,.8);
        point(b,x,48.4,-212.6,1,1,1,0xfff1c2,0,.95);
      }
      point(b,0,.6,-214,104,1.2,13,0x2b2438);
    }
  });
  if(!temporary&&!arena.training)wireHorizon(root,palette);
  const drones=(arena.training?[]:[-1,0,1]).map((side,i)=>{
    const drone=assembly(root,'arena-camera-drone-'+i,b=>{
      point(b,0,0,0,5,2.2,3.4,0x526977);
      for(const x of [-3.3,3.3])point(b,x,.27,0,2,.68,3,palette.accent,0,.9);
      point(b,0,0,1.99,1.35,1.35,1.24,palette.secondary,0,.93);
    });
    const height=temporary?side===0?32:47+i*4:24+i*5;
    drone.position.set(side*(temporary?55:31),height,-69);
    return {drone,height};
  });
  if(!arena.training)arenaBoard(root,arena);
  const baoBits=arena.format==='A-05'?Array.from({length:6},(_,i)=>{
    // lookAt turns +Z to the aim, so the drone is built nose to +Z here.
    const bit=new T.Mesh(bitGeometry().rotateY(Math.PI),bitMaterial());bit.name='arena-bao-bit-'+i;bit.scale.setScalar(1.25);bit.visible=false;root.add(bit);return bit;
  }):[];
  root.userData.updateFieldObjects=run=>{
    const t=run.time;
    if(water)water(t);
    drones.forEach(({drone,height},i)=>{
      drone.position.y=height+2.5*Math.sin(t*.66+i);
      drone.rotation.y=Math.sin(t*.43+i)*.38;
    });
    if(baoBits.length){
      const attack=run.boss?.hp>0&&run.boss.abyssAttack;
      baoBits.forEach((bit,i)=>{
        const p=attack?.bits?.[i],aim=attack?.cross?.[i];
        bit.visible=Boolean(p);
        if(p){bit.position.set(p.x,p.y,p.z);bit.lookAt(aim.x,aim.y,aim.z);}
      });
    }
  };
  root.userData.dispose=()=>root.traverse(o=>{o.material?.map?.dispose();o.geometry?.dispose();o.material?.dispose();});
  return root;
}
