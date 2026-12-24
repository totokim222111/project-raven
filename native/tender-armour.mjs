// S-09 over the deck: one lift fan worn four times and one body, two draw calls and a veil of lamp light. Shape and
// openness are baked (tools/bake_s09.py). Its paint is weathered and lit here by the chapter's own light
// (render/place-light.mjs), its belly by its own lamps. tender-rig.mjs moves its bones, deck-tender.mjs flies it.
import * as T from 'three';
import {placeShader,placeUniforms} from '../render/place-light.mjs';
import {fires} from '../render/fire-light.mjs';
import {fetchArmour} from './c01-armour.mjs';
import {lightVeil} from './socket-radiance.mjs';
import {fans,limbBones,trunkBones,limbPose,trunkPose} from './tender-rig.mjs';

const {PI,sin,cos}=Math;
const count=fans.length;

const vertex=/*glsl*/`
attribute vec4 lean,kind;attribute vec2 ink;
uniform float unit;
uniform vec4 joints[JOINTS];
varying vec3 at,facing,seat,seatN,hold,holdN;varying vec2 st,dec;varying float open;
flat varying vec3 part;
void main(){
  vec4 p=vec4(position*unit,1.);float code=kind.z;int row=int(kind.x+.5)*3;
  #ifdef LIMB
    row+=gl_InstanceID*BONES*3;float own=float(gl_InstanceID)*10.+kind.x;
  #else
    float own=kind.x;
  #endif
  vec4 a=joints[row],b=joints[row+1],c=joints[row+2];
  hold=vec3(dot(a,p),dot(b,p),dot(c,p));holdN=vec3(dot(a.xyz,lean.xyz),dot(b.xyz,lean.xyz),dot(c.xyz,lean.xyz));
  vec4 w=modelMatrix*vec4(hold,1.);
  seat=p.xyz;seatN=lean.xyz;at=w.xyz;facing=mat3(modelMatrix)*holdN;
  st=uv;dec=ink/4096.;open=max(0.,lean.w);part=vec3(own,kind.y,code>254.5?-1.:code);
  gl_Position=projectionMatrix*viewMatrix*w;
}`;

const fragment='#define PLACE_FLEET\n#define PLACE_RUNS .8\n'+placeShader+/*glsl*/`
uniform sampler2D trim,marks;
uniform float clock,power,link,ready;
uniform vec3 bay,beam,hubs[4];
varying vec3 at,facing,seat,seatN,hold,holdN;varying vec2 st,dec;varying float open;
flat varying vec3 part;
const vec3 iris=vec3(.26,.66,.95),amber=vec3(1.,.43,.085),day=vec3(1.,.87,.66);
void main(){
  vec3 toward=cameraPosition-at;float depth=length(toward);
  vec3 V=toward/max(depth,.01),g=normalize(facing),N=g,own=normalize(holdN);
  vec3 sheet=texture2D(trim,vec2(st.x,st.y*.5)).rgb;
  float id=part.y,shade=sheet.r,wear=sheet.b,metal=.04,rough=.60,paint=0.,flare=0.,glass=0.;
  // The plug comes within arm's reach of the canopy, so the headset gets the relief of the sheet as well.
  if(id<18.5||id>19.5){
    vec3 relief=texture2D(trim,vec2(st.x,st.y*.5+.5)).rgb*2.-1.;
    vec2 sx=dFdx(st),sy=dFdy(st);
    vec3 a=cross(dFdy(at),N),b=cross(N,dFdx(at)),tx=a*sx.x+b*sy.x,ty=a*sx.y+b*sy.y;
    float k=max(dot(tx,tx),dot(ty,ty));
    if(k>0.)N=normalize(N*max(.35,relief.z)+(tx*relief.x-ty*relief.y)*inversesqrt(k)*1.2);
  }
  vec3 base;
  if(id<2.5){base=vec3(.036,.038,.041);metal=.5;rough=.52;}
  else if(id<3.5){base=vec3(.155,.158,.160);metal=.74;rough=.40;}
  else if(id<4.5){base=vec3(.370,.368,.345);paint=1.;rough=.55;}
  else if(id<5.5){base=vec3(.056,.067,.079);paint=1.;rough=.54;}
  else if(id<6.5){
    // Tubes, amber lamps, work lights, position lights and the gauge.
    if(part.z<20.){
      base=iris;
      #ifdef LIMB
      flare=1.05;
      #else
      flare=1.2;
      #endif
    }
    else if(part.z<60.){base=amber;flare=1.15;}
    else if(part.z<100.){
      // A ribbed lens over a reflector: the filament in the middle, rings of light round it, a dark rim. The sheet runs
      // from the rim to the middle here.
      float r=pSat(2.-st.y*4.);
      base=mix(day,vec3(1.,.95,.86),exp(-r*r*7.));
      flare=(2.9*exp(-r*r*10.)+.62+.30*cos(r*31.)*smoothstep(.12,.3,r))*smoothstep(1.02,.90,r)+.03;
    }
    else if(part.z<140.){
      #ifdef LIMB
      base=part.x<20.?vec3(1.,.055,.03):vec3(.05,1.,.30);
      #else
      base=amber;
      #endif
      flare=1.6;
    }
    else{float i=(part.z-160.)*.5,on=step(i+.5,link*10.);base=mix(iris,vec3(.25,1.,.55),on*step(.999,link));flare=mix(.045,2.1,on);}
    flare*=power;
  }
  else if(id<8.5){base=vec3(.014,.0145,.015);metal=.1;rough=.88;}
  else if(id<9.5){
    // The beacon turns: a dome of amber glass with one bright side.
    vec2 way=vec2(cos(clock*4.4),sin(clock*4.4));float look=pow(pSat(dot(normalize(seatN.xz+vec2(1e-4)),way)*.5+.5),9.);
    base=amber;flare=power*(.10+3.4*look);
  }
  else if(id<10.5){base=vec3(.430,.432,.425);metal=.94;rough=.28;}
  else if(id<11.5){base=mix(vec3(.9,.10,.012),vec3(1.,.42,.10),pSat(shade*1.3-.2));flare=.42*power*(.8+.2*sin(clock*13.));}
  else if(id<12.5){base=vec3(.455,.196,.030);paint=1.;rough=.56;}
  else if(id<13.5){base=vec3(.215,.046,.024);paint=1.;rough=.58;}
  else if(id<14.5){base=vec3(.018,.018,.019);rough=.84;}
  else if(id<15.5){base=vec3(.600,.605,.610);metal=1.;rough=.16;}
  #ifndef LIMB
  else if(id<16.5){
    if(seat.y>-.6){
      // The slit of its brow: a band of light with a brighter mark going to and fro.
      float x=seat.x-.46*sin(clock*1.1);
      base=iris;flare=power*(.55+2.6*exp(-x*x*34.))*smoothstep(.62,.56,abs(seat.x));
    }else{
      // The glass eye below: black, a ring deep inside.
      vec3 q=seat-vec3(0.,-1.10,4.46);q-=vec3(0.,-.46,.89)*dot(q,vec3(0.,-.46,.89));
      float r=length(q)/.25,ring=1.3*exp(-r*r*16.)+.7*smoothstep(.12,.0,abs(r-.60));
      base=mix(iris,vec3(.85,.97,1.),exp(-r*r*20.));flare=power*ring*1.3+.004;
    }
    glass=1.;
  }
  #endif
  else if(id<19.5){
    // The screen: letters of light on black glass, brighter once the plug waits for a hand.
    float line=texture2D(marks,vec2((dec.x*2.)*.25,(1.+dec.y)*.5)).a;
    float scan=.90+.10*sin(dec.y*96.);
    base=iris;flare=power*(line*mix(.55,1.75+.45*sin(clock*4.2),ready)*scan+.022);glass=1.;
  }
  else{
    float t=(seat.x+seat.y+seat.z)*1.9,w=fwidth(t)*1.4+.02,s=abs(fract(t)-.5)*2.;
    base=mix(vec3(.030,.031,.033),vec3(.475,.225,.028),smoothstep(.5-w,.5+w,s));paint=1.;rough=.57;
  }
  vec3 rgb;
  if(flare>0.&&glass<.5)rgb=base*flare;
  else if(glass>.5)rgb=base*flare+placeRadiance(at,g,g,V,vec3(.012,.015,.018),0.,.10,open)*.9;
  else{
    if(part.z>-.5&&paint>0.&&dec.x>0.&&dec.x<1.&&dec.y>0.&&dec.y<1.){
      vec2 slot=vec2(mod(part.z,4.),floor(part.z*.25));
      float ink=texture2D(marks,(slot+dec)*vec2(.25,.5)).a*(1.-smoothstep(.10,.34,wear));
      base=mix(base,dot(base,vec3(.33))>.2?vec3(.024,.026,.029):vec3(.44,.44,.42),ink*.86);
    }
    base*=mix(1.,shade*shade,.95);
    float bloom=smoothstep(.04,.40,wear)*mix(.30,.62,paint),flake=smoothstep(.50,.66,wear)*mix(.3,.8,paint);
    base=mix(base,vec3(.120,.052,.024)*(.6+.7*shade),bloom);rough=mix(rough,.82,bloom);metal*=1.-.6*bloom;
    base=mix(base,vec3(.18,.182,.185),flake);metal=mix(metal,.8,flake);rough=mix(rough,.38,flake);
    #ifndef PLACE_LITE
    if(placeOn>.5&&id<15.5)placeWeather(seat*1.15+part.x*3.1,normalize(seatN),open-.22,placeEdge(facing,at),mix(.45,.85,paint),base,metal,rough);
    #endif
    // Grime where the air of the fans and the smoke of the stacks go.
    #ifdef LIMB
      float soot=.62*smoothstep(-.55,-1.35,seat.y)*smoothstep(2.35,1.9,length(seat.xz));
    #else
      float soot=part.x<.5?.7*smoothstep(-5.7,-6.6,seat.z)*smoothstep(.5,1.2,seat.y)+.42*(1.-open)*smoothstep(-.6,-1.1,seat.y):0.;
    #endif
    base=mix(base,vec3(.013,.0132,.0138),soot);rough=mix(rough,.88,soot*.8);metal*=1.-.7*soot;
    // The rack and the bright steel of the mast are greased.
    #ifndef LIMB
      if(part.x>.5&&part.x<3.5&&id>9.5){base*=vec3(.62,.60,.56);rough=.22;}
    #endif
    rgb=placeRadiance(at,g,N,V,base,metal,rough,open*mix(.62,1.,shade));
    vec3 lit=base*1.35+.012;
    #ifdef LIMB
      // The tubes under the skirt light the throat, the hub and the louvres.
      vec3 hub=hubs[int(part.x*.1+.01)],L=hold-hub;L=vec3(L.xz/max(length(L.xz),.01)*1.88,0.).xzy-L;
      float d=dot(L,L);
      rgb+=lit*iris*power*.55*pSat(dot(own,L*inversesqrt(d+.004))*.7+.3)/(.16+d*2.4)*mix(.5,1.,open);
    #else
      // Two work lights in the bay mouth look down the mast at the plug.
      vec3 L=bay-hold;float d=dot(L,L);vec3 l=L*inversesqrt(d+.01);
      float cone=smoothstep(.62,.90,dot(-l,beam));
      rgb+=lit*day*power*cone*pSat(dot(own,l)*.85+.15)*15./(2.2+d)*mix(.45,1.,open);
      if(part.x>4.5&&part.x<5.5){
        // Tubes beside the screen light the cheeks and the frame.
        vec3 q=vec3(sign(seat.x)*1.50,clamp(seat.y,-.44,.24),.82)-seat;float k=dot(q,q);
        rgb+=lit*iris*power*.34*pSat(dot(normalize(seatN),q*inversesqrt(k+.004))*.7+.3)/(.30+k*3.);
      }
    #endif
  }
  rgb=placeHaze(rgb,at,depth,g.y*.5+.5,flare>0.?.72:1.);
  gl_FragColor=vec4(rgb,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---- stencils: a peak with a rope over it; its number; a turning blade; what is in the box. Below, the screen's word ----
function stencils(){
  const c=document.createElement('canvas');c.width=1024;c.height=512;
  const g=c.getContext('2d'),cell=(i,draw)=>{g.save();g.translate((i%4)*256+128,(i>>2)*256+128);g.strokeStyle=g.fillStyle='#fff';g.lineJoin='miter';draw();g.restore();};
  const font=(px,weight=800)=>{g.font=weight+' '+px+'px "Raven KR","Malgun Gothic",sans-serif';g.textAlign='center';g.textBaseline='middle';};
  const line=(w,...p)=>{g.lineWidth=w;g.beginPath();for(let i=0;i<p.length;i+=2)i?g.lineTo(p[i],p[i+1]):g.moveTo(p[i],p[i+1]);g.stroke();};
  cell(0,()=>{
    g.lineWidth=10;g.beginPath();g.arc(0,0,104,0,2*PI);g.stroke();
    g.beginPath();g.moveTo(-84,52);g.lineTo(-22,-58);g.lineTo(2,-18);g.lineTo(22,-44);g.lineTo(84,52);g.lineTo(52,52);g.lineTo(20,2);g.lineTo(4,28);g.lineTo(-22,-16);g.lineTo(-52,52);g.closePath();g.fill();
    line(9,-70,72,-30,66,18,76,66,68);
  });
  cell(1,()=>{font(92);g.fillText('S-09',0,-30);g.fillRect(-104,26,208,9);font(46,700);g.fillText('셰리파',0,70);});
  cell(2,()=>{line(12,0,-88,92,70,-92,70,0,-88,92,70);for(let k=0;k<3;k++){g.save();g.translate(0,20);g.rotate(k*2*PI/3);g.beginPath();g.moveTo(-6,0);g.quadraticCurveTo(-20,-26,-4,-44);g.lineTo(8,-42);g.quadraticCurveTo(4,-22,8,0);g.closePath();g.fill();g.restore();}});
  cell(3,()=>{g.lineWidth=9;g.strokeRect(-98,-62,196,124);line(9,-98,-20,98,-20);line(9,0,-62,0,-20);line(12,0,48,0,4);line(12,-20,22,0,2,20,22);});
  g.save();g.beginPath();g.rect(0,256,512,256);g.clip();g.fillStyle='#fff';font(158);g.fillText('접　속',256,392);g.restore();
  const t=new T.CanvasTexture(c);t.colorSpace=T.NoColorSpace;t.flipY=false;t.anisotropy=4;return t;
}

/** The craft of deck-tender.mjs. low: the headset and the light tiers. */
export async function loadTender(low=false){
  const {unit,parts:geometries,trim}=await fetchArmour('s09',low,count);
  const marks=stencils(),fill=n=>Array.from({length:n},()=>new T.Matrix4());
  const limbs=Array.from({length:count},()=>fill(limbBones.length)),trunk=fill(trunkBones.length);
  const packed=n=>new Float32Array(12*n),limbRows=packed(count*limbBones.length),trunkRows=packed(trunkBones.length);
  // Where the ring of tubes under each fan is.
  const hubs=Array.from({length:count},()=>new T.Vector3());
  const own={unit:{value:unit},clock:{value:0},power:{value:1},link:{value:0},ready:{value:0},bay:{value:new T.Vector3()},beam:{value:new T.Vector3(0,-1,0)},
    trim:{value:trim},marks:{value:marks},hubs:{value:hubs}};
  const lite=low?{PLACE_LITE:1}:{};
  // The name lets the moving-shadow pass pick them up.
  const paint=[['sortie-rigid-s09-fan',{LIMB:1,BONES:limbBones.length,JOINTS:count*limbBones.length*3,...lite},{joints:{value:limbRows}}],
    ['sortie-rigid-s09',{JOINTS:trunkBones.length*3,...lite},{joints:{value:trunkRows}}]].map(([name,defines,extra])=>
    new T.ShaderMaterial({name,vertexShader:vertex,fragmentShader:fragment,defines,uniforms:{...placeUniforms,...own,...extra}}));
  const group=new T.Group();group.name='S-09 · armour';
  paint.forEach((m,i)=>{const x=new T.Mesh(geometries[i],m);x.name=m.name;group.add(x);});

  // Halos: the lamps on its cheeks and in its belly, the beacon, position lights, and the tubes of the plug.
  const hull={matrixWorld:new T.Matrix4()},plug={matrixWorld:new T.Matrix4()},white=new T.Color(1,.87,.66),blue=new T.Color(.26,.66,.95),amber=new T.Color(1,.43,.085);
  const lamps=[];
  for(const s of [-1,1])lamps.push({bone:hull,point:new T.Vector3(s*1.45,-.50,5.25),w:1.9,h:1.3,color:white,brightness:.5});
  for(const s of [-1,1])lamps.push({bone:hull,point:new T.Vector3(s*.72,-1.34,1.10),w:1.3,h:.9,color:white,brightness:.4});
  for(const s of [-1,1])lamps.push({bone:plug,point:new T.Vector3(s*1.50,-.10,.95),w:1.0,h:.9,color:blue,brightness:.30});
  fans.forEach(([x,y,z],i)=>lamps.push({bone:hull,point:new T.Vector3(x+Math.sign(x)*2.7,y+.02,z),w:.8,h:.5,color:i<2?new T.Color(1,.055,.03):new T.Color(.05,1,.30),brightness:.42}));
  const beacon={bone:hull,point:new T.Vector3(0,-1.62,-1.45),w:1.5,h:.9,color:amber,brightness:0};lamps.push(beacon);
  const veil=lightVeil(group,lamps);

  const row=(out,m,i)=>{const e=m.elements,j=12*i;for(let k=0;k<3;k++){out[j+4*k]=e[k];out[j+4*k+1]=e[4+k];out[j+4*k+2]=e[8+k];out[j+4*k+3]=e[12+k];}};
  const v=new T.Vector3();
  /** o: {hull: its matrix in the group, plug, yaw, grip, lids, link: 0..1 of the transfer, ready} */
  function update(t,o){
    group.updateMatrixWorld(true);
    trunkPose(trunk,o);
    for(let i=0;i<trunk.length;i++)row(trunkRows,trunk[i],i);
    limbs.forEach((set,i)=>{
      limbPose(set,i,{spin:t*17.3+i*.7,tilt:.34*sin(t*1.3+i*1.9)});
      set.forEach((m,k)=>row(limbRows,m.premultiply(o.hull),i*limbBones.length+k));
      hubs[i].set(0,-1.42,0).applyMatrix4(set[0]);
    });
    own.bay.value.set(0,-1.2,1.08).applyMatrix4(o.hull);own.beam.value.set(0,-.95,.31).transformDirection(o.hull);
    own.clock.value=t%3600;own.link.value=o.link??0;own.ready.value=o.ready?1:0;
    hull.matrixWorld.multiplyMatrices(group.matrixWorld,o.hull);plug.matrixWorld.multiplyMatrices(group.matrixWorld,trunk[trunkBones.indexOf('plug')]);
    beacon.brightness=.12+.55*Math.pow(.5+.5*cos(t*4.4-.9),9);
    veil.update();
    // Its lamps light the deck, the rain and the machine it serves.
    v.set(0,-2.3,2.7).applyMatrix4(hull.matrixWorld);fires.keep(v.x,v.y,v.z,white,6.5,19);
    v.set(0,-.1,1.7).applyMatrix4(plug.matrixWorld);fires.keep(v.x,v.y,v.z,blue,1.5,7);
  }
  return {group,update,low,triangles:geometries.map((g,i)=>g.index.count/3*(i?1:count)),
    prepare(renderer){renderer?.initTexture(trim);renderer?.initTexture(marks);},
    dispose(){veil.dispose();group.removeFromParent();for(const x of [...geometries,...paint,trim,marks])x.dispose();}};
}
