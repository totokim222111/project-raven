// C-01 in the field: one leg drawn eight times and one trunk, two draw calls in all. The shape, how open every corner of
// it lies and the windows of its stencils are baked (tools/bake_c01.py); its paint is weathered and lit here, by the
// chapter's own light (render/place-light.mjs), so it stands in the same dusk as the deck under its feet.
import * as T from 'three';
import {placeShader,placeUniforms} from '../render/place-light.mjs';
import {limbBones,trunkBones,seats,spindleAt,valveAt,valveLean,dialAt,dialLean} from './c01-rig.mjs';
import {indexCam,racePose,nozzle,spindle} from './widow-layout.mjs';

const {PI,sin,cos,atan,exp}=Math,TAU=2*PI;
const {clamp,smoothstep}=T.MathUtils;
const root=new URL('../../assets/',import.meta.url);

const vertex=/*glsl*/`
attribute vec4 lean,kind;attribute vec2 ink;
uniform float unit;
uniform mat4 joints[JOINTS];
#ifdef LIMB
uniform vec4 longs[8],legs[8];
flat varying vec4 leg;
// The leg is drawn once, for the longest pair. The others give up the difference in the plain middle of each part.
const vec4 full=vec4(5.88557,21.46719,34.12111,9.17878),lead=vec4(2.7,3.4,7.5,2.6),tail=vec4(3.2,5.2,3.9,4.9);
#endif
varying vec3 at,facing,seat,seatN,hold,holdN;varying vec2 st,dec;varying float open;
flat varying vec3 part;
void main(){
  seatN=lean.xyz;
  vec3 p=position*unit;int bone=int(kind.x+.5);seat=p;float code=kind.z;
  #ifdef LIMB
    leg=legs[gl_InstanceID];
    p.z+=(longs[gl_InstanceID][bone]-full[bone])*clamp((p.z-lead[bone])/(full[bone]-tail[bone]-lead[bone]),0.,1.);
    mat4 j=joints[gl_InstanceID*4+bone];float own=float(gl_InstanceID)*4.+kind.x;
  #else
    mat4 j=joints[bone];float own=kind.x;
  #endif
  vec4 h=j*vec4(p,1.),w=modelMatrix*h;
  hold=h.xyz;holdN=mat3(j)*lean.xyz;at=w.xyz;facing=mat3(modelMatrix)*holdN;
  st=uv;dec=ink/4096.;open=max(0.,lean.w);part=vec3(own,kind.y,code>254.5?-1.:code);
  gl_Position=projectionMatrix*viewMatrix*w;
}`;

const fragment='#define PLACE_FLEET\n#define PLACE_RUNS .22\n'+placeShader+/*glsl*/`
uniform sampler2D trim,marks;
uniform float clock,charge,heat,struck,hurt,alive,ports;
uniform vec3 mouth,gate;
varying vec3 at,facing,seat,seatN,hold,holdN;varying vec2 st,dec;varying float open;
flat varying vec3 part;
#ifdef LIMB
flat varying vec4 leg;
#endif
const vec3 ember=vec3(1.,.185,.026);
float waver(vec3 p){return .5+.5*sin(p.x*1.7+clock*3.3)*sin(p.y*2.1-clock*5.1+p.z*.9);}
void main(){
  vec3 toward=cameraPosition-at;float depth=length(toward);
  vec3 V=toward/max(depth,.01),g=normalize(facing),N=g,own=normalize(holdN);
  vec3 sheet=texture2D(trim,vec2(st.x,st.y*.5)).rgb;
  #ifndef PLACE_LITE
  {
    vec3 relief=texture2D(trim,vec2(st.x,st.y*.5+.5)).rgb*2.-1.;
    vec2 sx=dFdx(st),sy=dFdy(st);
    vec3 a=cross(dFdy(at),N),b=cross(N,dFdx(at)),tx=a*sx.x+b*sy.x,ty=a*sx.y+b*sy.y;
    float k=max(dot(tx,tx),dot(ty,ty));
    if(k>0.)N=normalize(N*max(.35,relief.z)+(tx*relief.x-ty*relief.y)*inversesqrt(k)*1.3);
  }
  #endif
  float id=part.y,shade=sheet.r,wear=sheet.b,metal=.04,rough=.60,paint=0.,flare=0.,green=0.;
  vec3 base;
  if(id<2.5){base=vec3(.036,.038,.042);metal=.55;rough=.50;}
  else if(id<3.5){base=vec3(.150,.147,.141);metal=.74;rough=.41;}
  else if(id<4.5){base=vec3(.108,.134,.156);paint=1.;rough=.50;}
  else if(id<5.5){base=vec3(.044,.054,.066);paint=1.;rough=.53;}
  else if(id<6.5){
    #ifdef LIMB
    if(abs(seat.x)>5.){
      // The lens at the end of a knee's axle: the one light on the leg, and what a pilot shoots at.
      float r=length(seat.yz)/.95,ring=.60+.40*cos(r*17.);
      base=mix(ember,vec3(.05,.86,1.),leg.y);
      flare=leg.x*(.30+2.9*exp(-r*r*2.6)*ring+1.5*leg.y*ring)*(.82+.18*sin(clock*2.3+part.x));
    }else{base=ember;flare=leg.x*(1.1+.9*sin(clock*3.1-seat.z*1.6+part.x));}
    if(leg.x<.02){base=vec3(.030,.022,.019);rough=.25;flare=0.;}
    #else
    // A tube behind ribbed glass: hot along the middle, dim at its frame.
    vec2 q=fract(st*4.),e=min(q,1.-q);float rib=abs(fract(q.x*7.)-.5),fw=fwidth(q.x)*7.;
    base=ember;flare=alive*(1.5+.6*sin(clock*1.7+part.z*.11)+charge*1.9)+.03;
    flare*=mix(.16,1.,smoothstep(.02,.36,e.y)*smoothstep(.0,.05,e.x))*mix(1.,mix(.42,1.,smoothstep(.02,.02+max(.13,fw),rib)),1.-smoothstep(.35,.9,fw));
    #endif
  }
  else if(id<8.5){base=vec3(.014,.0135,.013);metal=.1;rough=.88;}
  else if(id<9.5){base=vec3(1.,.13,.035);flare=.04+5.*alive*step(.82,fract(clock*.55+part.z*.005));}
  else if(id<10.5){base=vec3(.440,.424,.392);metal=.93;rough=.27;}
  else if(id<11.5){
    // Refuse burning behind the teeth and in the throat of the slag gate.
    float n=waver(seat*1.3)*.6+waver(seat*3.1+7.)*.4;
    base=mix(vec3(1.,.13,.014),vec3(1.,.47,.12),n*n);flare=.05+alive*(.55+.9*n+2.2*charge+1.5*heat);
  }
  else if(id<12.5){base=vec3(.335,.160,.032);paint=1.;}
  else if(id<13.5){base=vec3(.330,.180,.080);metal=.88;rough=.40;green=1.;}
  else if(id<14.5){base=vec3(.017,.017,.018);rough=.86;}
  else if(id<15.5){base=vec3(.600,.600,.590);metal=1.;rough=.15;}
  #ifndef LIMB
  else if(id<16.5){
    // Aiming glass. Concentric grooves, brightest where the ray will leave.
    float r=part.x>1.5?length(seat.xy)*.95:length(fract(st*4.)-.5)*2.;
    base=mix(vec3(1.,.42,.14),vec3(1.,.045,.014),smoothstep(0.,.8,r));
    flare=.006+alive*(1.35+3.0*charge)*(1.3-.72*r)*mix(.55,1.,shade);
  }
  #endif
  else{
    base=vec3(.020,.017,.016);rough=.8;
    if(part.z<ports){base=mix(ember,vec3(1.,.5,.16),.35);flare=2.7*fract(ports);}
  }
  vec3 rgb;
  if(flare>0.)rgb=base*flare;
  else{
    if(part.z>-.5&&paint>0.&&dec.x>0.&&dec.x<1.&&dec.y>0.&&dec.y<1.){
      vec2 slot=vec2(mod(part.z,4.),floor(part.z*.25));
      float ink=texture2D(marks,(slot+dec)*vec2(.25,.5)).a*(1.-smoothstep(.10,.34,wear));
      base=mix(base,part.z<.5?vec3(.42,.030,.014):vec3(.43,.40,.34),ink*.90);
    }
    base*=mix(1.,shade*shade,.95);
    float bloom=smoothstep(.04,.40,wear)*mix(.35,.86,paint),flake=smoothstep(.50,.66,wear)*mix(.3,.8,paint);
    base=mix(base,vec3(.150,.062,.024)*(.6+.7*shade),bloom);rough=mix(rough,.82,bloom);metal*=1.-.6*bloom;
    base=mix(base,vec3(.17,.172,.175),flake);metal=mix(metal,.78,flake);rough=mix(rough,.40,flake);
    // Everything around a mouth that burns is black, whatever colour it was painted.
    float char_=max(exp(-length(hold-mouth)*.34),.85*exp(-length(hold-gate)*.115));
    #ifndef PLACE_LITE
    if(placeOn>.5){
      float edge=placeEdge(facing,at);
      // Rain runs down a wall. On a leg that is along the bone.
      #ifdef LIMB
        placeWeather(seat.xzy*vec3(.31,-.31,.31)+part.x*3.1,normalize(seatN).xzy,open-.22,edge,mix(.6,1.,paint),base,metal,rough);
      #else
        placeWeather(seat*.31+part.x*3.1,normalize(seatN),open-.22,edge,mix(.6,1.,paint),base,metal,rough);
      #endif
      vec4 grain=texture2D(placeGrain,seat.zx*.083+part.x*.37),fine=texture2D(placeGrain,(seat.xy+seat.zz)*.21+.4);
      // Where water lies the bronze turns green and the paint grows a skin of moss.
      float lie=smoothstep(.15,.80,own.y),spot=smoothstep(.50,.70,grain.b*.6+fine.g*.4);
      base=mix(base,vec3(.070,.150,.118),green*smoothstep(.46,.70,fine.r*.6+grain.g*.4)*(1.-.55*open)*.8);
      base=mix(base,vec3(.052,.066,.022)*(.55+.9*fine.a),spot*lie*paint*(1.-char_)*.72);rough=mix(rough,.95,spot*lie*paint*.7);
      #ifndef LIMB
      if(part.x>1.5&&part.x<9.5){
        // Smoke of a thousand launches, drawn upward from the row of tubes.
        float turn=atan(seat.x,seat.z)*9.,high=seat.y,run=texture2D(placeGrain,vec2(turn*.21,high*.018)).g*.6+texture2D(placeGrain,vec2(turn*.57,high*.03)+.3).b*.4;
        char_=max(char_,smoothstep(.36,.72,run)*smoothstep(-6.5,1.,high)*(1.-smoothstep(4.,17.,high))*.80);
      }
      #endif
    }
    #endif
    base=mix(base,vec3(.013,.012,.0115),char_*mix(.45,.86,paint));rough=mix(rough,.90,char_*.8);metal*=1.-.7*char_;
    #ifdef LIMB
      base=mix(base,vec3(.012,.011,.010),leg.w*.62*smoothstep(.45,.0,abs(seat.z)*.05));
    #endif
    rgb=placeRadiance(at,g,N,V,base,metal,rough,open*mix(.62,1.,shade));
    // Fire lights its own housing: the mouth its jaws and arms, the gate the belly and the legs that pass over it.
    vec3 glow=ember*(base*1.3+.018);float beat=.86+.14*waver(vec3(3.));
    vec3 L=mouth-hold;float far2=dot(L,L);
    rgb+=glow*alive*beat*(1.7+5.*charge)*pSat(dot(own,L*inversesqrt(far2+.01))*.8+.2)*11./(3.+far2)*mix(.35,1.,open);
    L=gate-hold;far2=dot(L,L);
    rgb+=glow*alive*beat*(1.1+3.6*heat+2.4*charge)*pSat(dot(own,L*inversesqrt(far2+.01))*.8+.2)*70./(26.+far2)*mix(.35,1.,open);
    float rim=pow(1.-pSat(dot(g,V)),2.5);
    #ifdef LIMB
      rgb+=leg.z*(ember*(.05+.12*open)+vec3(1.,.80,.56)*rim*.8);
      // A drum that lost its coolant glows between the fins while it dies.
      if(id>12.5&&id<13.5)rgb+=ember*leg.w*(1.-open)*(2.2+.8*sin(clock*7.+seat.x*3.));
    #else
      rgb+=struck*(ember*(.03+.09*open)+vec3(1.,.80,.56)*rim*.7);
      if(hurt>.35)rgb+=alive*ember*smoothstep(.55,.2,shade)*smoothstep(.35,.85,hurt)*(.55+.3*sin(clock*6.+seat.y*1.3));
    #endif
  }
  rgb=placeHaze(rgb,at,depth,g.y*.5+.5,flare>0.?.72:1.);
  gl_FragColor=vec4(rgb,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---- stencils: the hourglass it is named for, its number, and what every furnace door has to say ----
function stencils(){
  const c=document.createElement('canvas');c.width=1024;c.height=512;
  const g=c.getContext('2d'),cell=(i,draw)=>{g.save();g.translate((i%4)*256+128,(i>>2)*256+128);g.strokeStyle=g.fillStyle='#fff';draw();g.restore();};
  const font=(size,weight=800)=>{g.font=weight+' '+size+'px "Raven KR","Malgun Gothic",sans-serif';g.textAlign='center';g.textBaseline='middle';};
  const shape=pts=>{g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fill();};
  cell(0,()=>{
    shape([[-52,-84],[52,-84],[13,-6],[13,6],[52,84],[-52,84],[-13,6],[-13,-6]]);
    // Eight legs, four a side, each a bent bar.
    g.lineWidth=11;g.lineJoin='miter';
    for(const s of [-1,1])for(const [y0,x1,y1,x2,y2] of [[-40,72,-62,106,-22],[-12,82,-26,112,6],[12,82,26,112,52],[40,72,62,100,102]]){g.beginPath();g.moveTo(s*(30-Math.abs(y0)*-.25),y0);g.lineTo(s*x1,y1);g.lineTo(s*x2,y2);g.stroke();}
  });
  cell(1,()=>{font(92);g.fillText('C-01',0,-34);g.fillRect(-106,24,212,9);font(33,700);g.fillText('폐기 소각로',0,62);});
  cell(2,()=>{g.lineWidth=12;g.beginPath();g.moveTo(0,-88);g.lineTo(92,70);g.lineTo(-92,70);g.closePath();g.stroke();g.fillRect(-7,-38,14,58);g.fillRect(-7,34,14,14);});
  cell(3,()=>{font(48);g.fillText('고온 주의',0,-34);font(31,700);g.fillText('1200℃',0,22);for(let k=0;k<7;k++)shape([[-98+k*28,54],[-84+k*28,54],[-98+k*28,88],[-112+k*28,88]]);});
  const t=new T.CanvasTexture(c);t.colorSpace=T.NoColorSpace;t.flipY=false;t.anisotropy=4;return t;
}

// worn: how many times the first part is drawn.
export function unpack(buffer,worn=8){
  const v=new DataView(buffer);
  if(v.getUint32(0,true)!==0x41313043||v.getUint32(4,true)!==1)throw new Error('armour: unknown file');
  const unit=v.getFloat32(8,true);let at=36;
  const take=(Type,n)=>{const a=new Type(buffer,at,n);at=at+a.byteLength+3&~3;return a;};
  const parts=[0,1].map(i=>{
    const [n,count,wide]=[0,1,2].map(k=>v.getUint32(12+12*i+4*k,true)),g=i?new T.BufferGeometry():new T.InstancedBufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(take(Int16Array,4*n),4));
    g.setAttribute('lean',new T.BufferAttribute(take(Int8Array,4*n),4,true));
    g.setAttribute('uv',new T.BufferAttribute(take(Uint16Array,2*n),2,true));
    g.setAttribute('kind',new T.BufferAttribute(take(Uint8Array,4*n),4));
    g.setAttribute('ink',new T.BufferAttribute(take(Int16Array,2*n),2));
    g.setIndex(new T.BufferAttribute(take(wide===4?Uint32Array:Uint16Array,count),1));
    // In the machine's own space, legs spread. Both parts are looked for together.
    g.boundingSphere=new T.Sphere(new T.Vector3(0,26,0),64);
    if(!i)g.instanceCount=worn;
    return g;
  });
  return {unit,parts};
}

/** A giant's baked plates and the sheet they wear. */
export async function fetchArmour(name,low,worn){
  const picture=async name=>{const im=new Image();im.src=new URL(name,root).href;await im.decode();return im;};
  const bytes=async name=>{const r=await fetch(new URL(name,root));if(!r.ok)throw new Error(name+' '+r.status);return r.arrayBuffer();};
  // A chapter without its boss is no chapter: a dropped connection gets two more chances.
  const sure=async (load,name)=>{for(let k=0;;k++)try{return await load(name);}catch(e){if(k===2)throw e;await new Promise(done=>setTimeout(done,600+1400*k));}};
  const [file,plain]=await Promise.all([sure(bytes,'bosses/'+name+'-armour-'+(low?1:0)+'.bin'),sure(picture,'flight/watch/trim.webp')]);
  let sheet=plain;
  if(low){sheet=document.createElement('canvas');sheet.width=512;sheet.height=1024;sheet.getContext('2d').drawImage(plain,0,0,512,1024);}
  const trim=new T.Texture(sheet);
  trim.flipY=false;trim.colorSpace=T.NoColorSpace;trim.anisotropy=low?2:8;trim.minFilter=T.LinearMipmapLinearFilter;trim.needsUpdate=true;
  return {...unpack(file,worn),trim};
}

/** The armour of chapter 12's boss. low: the headset and the light tiers. */
export async function loadArmour(low=false){
  const {unit,parts:geometries,trim}=await fetchArmour('c01',low,8);
  const marks=stencils(),matrices=n=>Array.from({length:n},()=>new T.Matrix4()),limbs=matrices(32),trunk=matrices(trunkBones.length);
  const four=()=>Array.from({length:8},()=>new T.Vector4()),longs=four(),state=four();
  const own={unit:{value:unit},clock:{value:0},charge:{value:0},heat:{value:0},struck:{value:0},hurt:{value:0},alive:{value:1},ports:{value:0},
    mouth:{value:new T.Vector3()},gate:{value:new T.Vector3()},trim:{value:trim},marks:{value:marks}};
  const lite=low?{PLACE_LITE:1}:{};
  // The name lets the moving-shadow pass pick them up.
  const paint=[['sortie-rigid-c01-leg',{LIMB:1,JOINTS:32,...lite},{joints:{value:limbs},longs:{value:longs},legs:{value:state}}],
    ['sortie-rigid-c01',{JOINTS:trunkBones.length,...lite},{joints:{value:trunk}}]].map(([name,defines,extra])=>
    new T.ShaderMaterial({name,vertexShader:vertex,fragmentShader:fragment,defines,uniforms:{...placeUniforms,...own,...extra}}));
  const meshes=paint.map((m,i)=>new T.Mesh(geometries[i],m));

  let group,links,legIds,shell,dial,halo;const lamps=[];
  const home=new T.Matrix4(),m=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(),p=new T.Vector3(),s=new T.Vector3();
  const pose=(out,x,y,z,rx=0,ry=0,rz=0,k=1)=>out.compose(p.set(x,y,z),q.setFromEuler(e.set(rx,ry,rz,'XYZ')),s.setScalar(k));
  const seen={last:null,struck:0,hp:null,legs:Array.from({length:8},()=>({hp:null,struck:0,burn:0,pick:0,down:null}))};
  function mount(owner,parts,legs,lengths,anchors){
    group=owner;meshes.forEach(x=>{x.name='C-01 · armour';owner.add(x);});
    legIds=legs.map(l=>l.id);
    links=legs.map(l=>limbBones.map(b=>parts.get('c01-leg-'+l.id+'-'+b).bone));
    legs.forEach((l,i)=>longs[i].set(...limbBones.map(b=>lengths[l.id][b].lengthMetres)));
    links.body=['c01-body','c01-head'].map(n=>parts.get(n).bone);
    shell=new T.Group();shell.name='C-01 · spindle';shell.position.fromArray(spindleAt);owner.add(shell);
    dial=new T.Group();dial.position.fromArray(dialAt);dial.rotation.x=dialLean;dial.scale.setScalar(6.54);shell.add(dial);
    for(let rank=0;rank<7;rank++)for(const side of [-1,1]){
      const n=nozzle(side,rank);
      lamps.push({bone:shell,point:new T.Vector3(n.x,0,n.z-spindle.z).multiplyScalar(1.04),w:3.6,h:2.7,color:new T.Color(0xff4a1c),brightness:0});
    }
    halo={bone:dial,point:new T.Vector3(0,0,.46),w:6,h:4.4,color:new T.Color(0xff4516),brightness:.34};
    anchors.push(...lamps,halo);
  }
  // t: the sortie's clock. o: {limp: ids of dead legs, picked: the leg under the sight, charge, heat, dead}
  function update(u,run,t,o){
    const dt=clamp(t-(seen.last??t),0,.1);seen.last=t;
    const stop=o.dead?u.stoppedAt??t:t,lock=o.dead?0:indexCam(u,stop),off=o.dead?exp(-Math.max(0,t-(u.stoppedAt??t))*.9):1;
    home.copy(group.matrixWorld).invert();
    links.forEach((row,i)=>row.forEach((bone,k)=>limbs[4*i+k].multiplyMatrices(home,bone.matrixWorld)));
    links.body.forEach((bone,i)=>trunk[i].multiplyMatrices(home,bone.matrixWorld));
    const [x,y,z]=spindleAt;
    pose(trunk[2],x,y,z);
    for(let i=0;i<7;i++){const a=racePose(i,stop,lock);pose(trunk[3+i],x,y+a.slide,z,0,a.spin,0,i===3?1.045-.116*lock:1);}
    // Rockets reach out in front of the closed courses, so the pilot can count them.
    own.ports.value=lock>.63?(u.hatchOpen?14:10)-1+clamp(lock*lock,.05,.98):0;
    for(const [i,lamp] of lamps.entries())lamp.brightness=lock*lock*(i<(u.hatchOpen?14:10)?.42:0);
    const beat=stop*3.4;
    pose(m,...dialAt,dialLean);trunk[10].multiplyMatrices(trunk[2],m).multiply(pose(m,0,0,0,0,0,stop*.31+.058*atan(4*sin(beat))+lock*1.38));
    trunk[11].multiplyMatrices(trunk[10],pose(m,0,0,1.47,.15*sin(stop*1.13),.17*cos(stop*.98),1.36*sin(beat)+lock*2.8));
    const attack=u.duelCombat?.attack,thrown=attack?.key==='storm'?smoothstep(stop-attack.at,-1.25,0):0;
    pose(trunk[12],valveAt[0],valveAt[1]-thrown*2.36,valveAt[2],valveLean,0,stop*.48+thrown*2.57);
    own.mouth.value.set(0,18.4-seats.head[1],19.6-seats.head[2]).applyMatrix4(trunk[1]);
    own.gate.value.fromArray(valveAt);own.gate.value.y-=1.2;
    if(seen.hp!=null&&u.hp<seen.hp)seen.struck=1;seen.hp=u.hp;seen.struck*=exp(-dt*9);
    own.clock.value=t%3600;own.charge.value=o.charge;own.heat.value=o.heat;own.struck.value=seen.struck;own.alive.value=off;
    own.hurt.value=o.dead?.7:u.maxHp?1-u.hp/u.maxHp:0;halo.brightness=.34*off;
    legIds.forEach((id,i)=>{
      // Only four knees carry coolant. Theirs burn bright; the others keep a pilot light.
      const row=seen.legs[i],weak=!!u.bearings?.[id],code='c01-leg-'+(id[1]==='1'?'f':'r')+id[0].toLowerCase(),unitOf=weak?run.units?.find(v=>v.id===code):null,down=o.limp?.has(id);
      if(unitOf){if(row.hp!=null&&unitOf.hp<row.hp)row.struck=1;row.hp=unitOf.hp;}
      row.struck*=exp(-dt*9);if(down&&row.down==null)row.down=t;if(!down)row.down=null;
      row.burn=down?.25+.75*exp(-(t-row.down)*.35):0;
      row.pick+=((o.picked===id?1:0)-row.pick)*(1-exp(-dt*14));
      state[i].set(down?0:(weak?1:.34)*off,row.pick,row.struck,row.burn);
    });
  }
  return {mount,update,low,get alive(){return own.alive.value;},triangles:geometries.map((g,i)=>g.index.count/3*(i?1:8)),
    prepare(renderer){renderer?.initTexture(trim);renderer?.initTexture(marks);},
    dispose(){for(const x of meshes)x.removeFromParent();shell?.removeFromParent();for(const x of [...geometries,...paint,trim,marks])x.dispose();}};
}
