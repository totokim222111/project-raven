import * as T from 'three';
import {buildHorizon,launchHour,launchRegion} from './launch-horizon.mjs';
// SORTIE-SKY-SHOP: the open sky outside the launch door, in 3D instead of a flat picture.
// One opaque shader dome (gradient, sun or moon, stars, horizon haze, a distant land silhouette, the far cloud sea below
// and broken clouds above, all painted in the dome so they cost no overdraw), one world-locked cloud-sea layer under
// the base whose texture coordinates are world positions (it slides past with true parallax), and a ring of near cloud
// puffs that stream by the cockpit. One transparent full-screen layer only (Quest fill rate; the deck's transparency
// budget). Everything stays inside the hangar camera's 115 m far plane: the dome and the layer are centred on the
// cockpit every frame and fade out before their edges. While the door is shut only the opaque dome and the base are
// drawn (behind the walls); the transparent layers show for one frame at the seat cut to compile, then wait.
// DISPLAY-SCALE: night clouds are moonlit dark blue-grey (no longer brighter than the sky) and their edges are soft:
// `soft` widens every cloud edge ramp and damps the fine noise octave that stepped the night puffs. Other presets keep 0.
// TURRET-VISUAL: night only, `rim` adds a faint moonlit rim on the moon-facing upper edge of every cloud (sea, ceiling,
// world layer, near puffs) so their form and passing speed read; the bodies keep the dark soft night colours.
// Presets: dawn, day, dusk, night. A chapter picks one with `stage.launchSky`; its colours lean toward the chapter's
// own light (`stage.ravenLook`: key light, horizon, fog) so the outside continues into the field's palette.

const v3=(r,g,b)=>new T.Vector3(r,g,b);
export const skyPresets={
  dawn:{zenith:v3(.13,.18,.36),horizon:v3(.96,.60,.44),haze:v3(.92,.68,.58),ground:v3(.13,.13,.19),sun:v3(1,.80,.58),
    sunSize:.030,glow:.55,stars:.10,moon:0,cloudLight:v3(1,.79,.66),cloudShade:v3(.36,.35,.47),coverage:[.44,.46,.36],land:.85,sea:.25,deck:.85},
  day:{zenith:v3(.16,.38,.74),horizon:v3(.66,.80,.92),haze:v3(.78,.86,.93),ground:v3(.24,.29,.33),sun:v3(1,.97,.88),
    sunSize:.022,glow:.35,stars:0,moon:0,cloudLight:v3(1,1,.98),cloudShade:v3(.55,.62,.72),coverage:[.42,.44,.34],land:.75,sea:.45,deck:.75},
  dusk:{zenith:v3(.09,.09,.22),horizon:v3(.95,.43,.28),haze:v3(.80,.42,.34),ground:v3(.10,.09,.13),sun:v3(1,.62,.36),
    sunSize:.034,glow:.70,stars:.20,moon:0,cloudLight:v3(1,.60,.42),cloudShade:v3(.27,.22,.34),coverage:[.44,.48,.38],land:.90,sea:.20,deck:.85},
  night:{zenith:v3(.012,.020,.048),horizon:v3(.07,.10,.17),haze:v3(.10,.13,.20),ground:v3(.025,.03,.045),sun:v3(.80,.86,1),
    sunSize:.018,glow:.18,stars:1,moon:1,cloudLight:v3(.17,.21,.30),cloudShade:v3(.032,.040,.068),coverage:[.46,.44,.34],land:.80,sea:.60,deck:.7,soft:1,rim:.18},
};
export const skyKeys=Object.keys(skyPresets);
export const presetFor=stage=>skyPresets[stage?.launchSky]?stage.launchSky:'day';

const lin=hex=>new T.Color(hex);
// The chapter's look pulls the haze toward its horizon/fog and the sun toward its key light.
export function skyPalette(stage){
  const key=stage?.voyageEpisode?launchHour(stage.voyageEpisode):presetFor(stage),base=skyPresets[key],look=stage?.ravenLook??{};
  const p={key,...Object.fromEntries(Object.entries(base).map(([k,v])=>[k,v?.clone?v.clone():v]))};
  const lean=(vector,hex,amount)=>{if(hex==null)return;const c=lin(hex);vector.lerp(v3(c.r,c.g,c.b),amount);};
  lean(p.horizon,look.horizon,.22);lean(p.haze,look.fog??look.horizon,.30);lean(p.sun,look.key,.35);
  lean(p.cloudLight,look.key,p.soft?.08:.20);lean(p.ground,look.ground,.35);
  const [x=-.45,y=.3,z=-.85]=look.direction??[];
  const dir=v3(x,y,z);
  // The launch heads down -z; keep the sun or moon ahead of the cockpit and at the preset's height.
  dir.z=-Math.abs(dir.z)||-.8;
  const height={dawn:.07,dusk:.05,day:Math.max(.45,dir.y),night:Math.min(.55,Math.max(.30,dir.y))}[key];
  dir.y=0;dir.normalize().multiplyScalar(Math.sqrt(1-height*height));dir.y=height;
  p.sunDir=dir.normalize();
  if(stage?.voyageEpisode){
    const region=launchRegion(stage.voyageEpisode);
    p.sunDir.x=stage.voyageEpisode%2?-.28:.31;
    p.sunDir.normalize();
    if(region==='ice'){
      p.horizon.lerp(v3(.27,.60,.67),.32);p.haze.lerp(v3(.3,.48,.64),.23);
      p.zenith.lerp(v3(.021,.064,.17),.55);
    }
    if(region==='array')p.horizon.lerp(v3(.31,.15,.45),.27);
    p.coverage=p.coverage.map(x=>x+.036);
    p.sea=region==='ice'?.09:.85;
  }
  return p;
}

const noise=`
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<3;i++){s+=a*vnoise(p);p=p*2.03+vec2(17.1,9.7);a*=.5;}return s;}`;

const domeVertex='varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const domeFragment=`
uniform float polar;
uniform vec3 zenith,horizon,haze,ground,sunColor,sunDir,cloudLight,cloudShade;uniform float sunSize,glow,stars,moon,land,sea,exposure,time,deck,upperCover,soft,rim;
varying vec3 vDir;${noise}
void main(){
  vec3 d=normalize(vDir);float e=d.y,az=atan(d.x,-d.z);
  vec3 sky=mix(horizon,zenith,pow(clamp(e,0.,1.),.42));
  // Below the horizon: a far cloud sea (projected onto a plane far below), with the ground or sea between its gaps,
  // lifting into the haze toward the horizon line, and a low ridge of distant land on the horizon.
  float ridge=.010+.020*fbm(vec2(az*3.1,1.7))+.010*fbm(vec2(az*11.,4.2));
  float below=smoothstep(.004,-.004,e-ridge*land*step(e,.04));
  vec2 plane=d.xz/max(.035,-e)*.9;
  float n=fbm(plane*.55+vec2(time*.01,0.)),seaCloud=deck*smoothstep(.36-.06*soft,.62+.08*soft,n)*smoothstep(0.,-.03,e);
  float lit=clamp(.55+(n-fbm(plane*.55+sunDir.xz*.6))*3.,0.,1.);
  vec3 floorColor=mix(ground,haze*.85,.35);
  floorColor=mix(floorColor,mix(cloudShade,cloudLight,lit),seaCloud);
  floorColor+=sunColor*rim*seaCloud*(1.-seaCloud)*4.*smoothstep(.45,.95,lit)*smoothstep(-.03,-.22,e);
  floorColor=mix(floorColor,haze,exp(min(e,0.)*9.));
  float glint=sea*(1.-seaCloud)*pow(max(0.,dot(normalize(vec3(d.x,-d.y,d.z)),sunDir)),48.)*smoothstep(.0,-.08,e);
  vec3 c=mix(sky,floorColor+sunColor*glint*.6,below);
  c=mix(c,haze,exp(-abs(e-.01)*26.)*.5);
  // Broken clouds above the horizon, projected onto a ceiling (no parallax needed at this distance).
  vec2 roof=d.xz/max(.06,e)*.5;
  float m=fbm(roof*.42+vec2(time*.008,3.1)),upper=deck*smoothstep(upperCover-.04*soft,upperCover+.2+.14*soft,m)*smoothstep(.0,.08,e)*(1.-below);
  float uLit=clamp(.5+(m-fbm(roof*.42+sunDir.xz*.5+vec2(0.,3.1)))*3.,0.,1.);
  c=mix(c,mix(mix(cloudShade,cloudLight,uLit),haze,exp(-e*6.)*.55),upper*.92);
  c+=sunColor*rim*upper*(1.-upper)*4.*smoothstep(.4,.95,uLit)*.85;
  float s=max(0.,dot(d,sunDir));
  c+=sunColor*(glow*pow(s,9.)*.45+glow*pow(s,90.)*.8);
  float disc=smoothstep(cos(sunSize),cos(sunSize*.82),s)*(1.-below);
  c=mix(c,sunColor*(moon>.5?1.15:1.6),disc);
  if(stars>0.){
    vec2 g=vec2(az*220.,e*220.);vec2 cell=floor(g);float h=hash(cell);
    float star=step(.993,h)*smoothstep(.32,.0,length(fract(g)-.5))*(.55+.45*sin(time*2.+h*40.));
    c+=vec3(.85,.9,1.)*star*stars*smoothstep(.04,.25,e)*(1.-below);
  }
  if(polar>.0&&e>.01){
    float arc=.26+.095*sin(az*3.+time*.09)+.037*sin(az*11.+.3*time);
    float h=e-arc;
    float curtain=exp(-abs(h)*12.)*(.48+.52*fbm(vec2(az*52.+time*.16,h*3.)));
    c+=polar*mix(vec3(.055,.44,.32),vec3(.15,.12,.36),smoothstep(.0,.18,h))*curtain;
  }
  c*=exposure;
  c+=(hash(gl_FragCoord.xy+fract(time))-.5)/255.;
  gl_FragColor=vec4(c,1.);
}`;

const layerVertex='varying vec3 vWorld;void main(){vec4 w=modelMatrix*vec4(position,1.);vWorld=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}';
const layerFragment=`
uniform vec3 lightColor,shadeColor,haze,sunDir,center,rimColor;uniform float coverage,scale,opacity,stretch,reach,time,exposure,soft,rim;
varying vec3 vWorld;${noise}
void main(){
  vec2 p=vec2(vWorld.x,vWorld.z*stretch)/scale+vec2(time*.004,time*.0013);
  float n=fbm(p),cover=smoothstep(coverage-.05*soft,coverage+.22+.16*soft,n);
  float lit=clamp((n-vnoise(p*2.+sunDir.xz*.35)*.6-.2)*3.+.55,0.,1.);
  vec3 c=mix(shadeColor,lightColor,lit);
  float r=length(vWorld.xz-center.xz)/reach;
  c+=rimColor*rim*cover*(1.-cover)*4.*smoothstep(.4,.95,lit)*(1.-smoothstep(.35,.85,r));
  float edge=1.-smoothstep(.55,1.,r);
  c=mix(c,haze,smoothstep(.25,1.,r)*.7);
  gl_FragColor=vec4(c*exposure,cover*edge*opacity);
}`;

const puffVertex=`
attribute vec4 puff;varying vec2 vUv;varying float vSeed;varying float vFade;uniform vec3 center;
void main(){
  vUv=uv;vSeed=puff.w;
  vec4 view=viewMatrix*vec4(puff.xyz,1.);
  view.xy+=position.xy*vec2(18.+11.*fract(puff.w*7.3),6.+4.*fract(puff.w*5.));
  float dist=length(puff.xyz-center);
  vFade=smoothstep(95.,70.,dist)*smoothstep(7.,16.,dist);
  gl_Position=projectionMatrix*view;
}`;
const puffFragment=`
uniform vec3 lightColor,shadeColor,rimColor;uniform float opacity,exposure,soft,rim;varying vec2 vUv;varying float vSeed;varying float vFade;${noise}
void main(){
  vec2 q=vUv-.5;float r=length(q*vec2(1.,1.35))*2.;
  float n=fbm(vUv*4.2+vSeed*13.)+.5*(1.-.7*soft)*vnoise(vUv*11.+vSeed*7.)+.12*soft;
  float edge=1.-smoothstep(.44,.97,r);
  float a=edge*smoothstep(.05,.82,n+.25-.6*r)*.74;
  vec3 c=mix(shadeColor,lightColor,clamp(.35+q.y*1.6+(n-.6)*.9,0.,1.));
  // Moonlit upper rim: the soft edge band (a*(1-a)) on the top half of the puff.
  c+=rimColor*rim*a*(1.-a)*4.*smoothstep(-.05,.32,q.y);
  gl_FragColor=vec4(c*exposure,a*vFade*opacity);
}`;

function cloudMaterial(extra){
  const m=new T.ShaderMaterial({vertexShader:layerVertex,fragmentShader:layerFragment,transparent:true,depthWrite:false,
    side:T.DoubleSide,toneMapped:false,uniforms:{lightColor:{value:new T.Vector3()},shadeColor:{value:new T.Vector3()},
      haze:{value:new T.Vector3()},sunDir:{value:new T.Vector3()},center:{value:new T.Vector3()},time:{value:0},exposure:{value:1},soft:{value:0},
      rim:{value:0},rimColor:{value:new T.Vector3()},...extra}});
  m.forceSinglePass=true;
  return m;
}

const puffCount=22,flight={ahead:105,behind:12};
export function buildLaunchSky(parent,threshold=-17.8){
  const group=new T.Group();group.name='raven-launch-sky';group.visible=false;parent.add(group);
  const dome=new T.Mesh(new T.IcosahedronGeometry(92,2),new T.ShaderMaterial({vertexShader:domeVertex,fragmentShader:domeFragment,
    side:T.BackSide,depthWrite:false,toneMapped:false,uniforms:{polar:{value:0},zenith:{value:new T.Vector3()},horizon:{value:new T.Vector3()},
      haze:{value:new T.Vector3()},ground:{value:new T.Vector3()},sunColor:{value:new T.Vector3()},sunDir:{value:new T.Vector3()},
      sunSize:{value:.03},glow:{value:.5},stars:{value:0},moon:{value:0},land:{value:1},sea:{value:0},exposure:{value:1},time:{value:0},
      cloudLight:{value:new T.Vector3()},cloudShade:{value:new T.Vector3()},deck:{value:.85},upperCover:{value:.5},soft:{value:0},rim:{value:0}}}));
  // Drawn after the opaque hangar with the depth test on: only the pixels the door shows are shaded.
  dome.name='raven-launch-sky-dome';dome.renderOrder=900;dome.frustumCulled=false;group.add(dome);
  // World height: the cloud sea below the base.
  const layers=[['low',-38,.62,46,1,.95]].map(([name,height,coverage,scale,stretch,opacity])=>{
    const mesh=new T.Mesh(new T.PlaneGeometry(210,210).rotateX(-Math.PI/2),cloudMaterial({coverage:{value:coverage},
      scale:{value:scale},stretch:{value:stretch},opacity:{value:opacity},reach:{value:104}}));
    mesh.name='raven-launch-clouds-'+name;mesh.renderOrder=-990;mesh.frustumCulled=false;mesh.userData.height=height;mesh.userData.base=coverage;
    group.add(mesh);return mesh;
  });
  const quad=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1));
  const puffs=new Float32Array(puffCount*4);
  const puffAttribute=new T.InstancedBufferAttribute(puffs,4);puffAttribute.setUsage(T.DynamicDrawUsage);
  quad.setAttribute('puff',puffAttribute);quad.instanceCount=puffCount;
  const puffMesh=new T.Mesh(quad,new T.ShaderMaterial({vertexShader:puffVertex,fragmentShader:puffFragment,transparent:true,depthWrite:false,
    toneMapped:false,uniforms:{lightColor:{value:new T.Vector3()},shadeColor:{value:new T.Vector3()},opacity:{value:.85},exposure:{value:1},
      center:{value:new T.Vector3()},soft:{value:0},rim:{value:0},rimColor:{value:new T.Vector3()}}}));
  puffMesh.name='raven-launch-cloud-puffs';puffMesh.frustumCulled=false;puffMesh.renderOrder=-980;group.add(puffMesh);
  // The base outside: a cliff block under the apron and a facade around the door, so the hangar box never shows
  // from the sky. Two boxes per side and one lintel, merged into one mesh.
  const parts=[];
  const add=(x,y,z,w,h,d)=>{const g=new T.BoxGeometry(w,h,d);g.translate(x,y,z);parts.push(g);};
  add(-17.1,11,threshold-.45,25.8,30,.6);add(17.1,11,threshold-.45,25.8,30,.6);add(0,16.4,threshold-.45,8.4,19.2,.6);
  // End the deck at the rail lip. The old square foundation extended
  // a further 31 metres into the flyout and hid the sea below the deck.
  add(0,-23,threshold-6.9,23,45.4,13.8);
  for(const side of [-1,1])for(let k=0;k<5;k++){
    add(side*(4.9+.31*k),-.32,threshold-7.2,.17,.46,14.4);
    add(side*(6.7+k*.51),-1.13,threshold-7,.31,1.3,14.2);
  }
  const facadeGeometry=mergeBoxes(parts);
  const facade=new T.Mesh(facadeGeometry,new T.MeshStandardMaterial({name:'launch-base',color:0x2b3238,roughness:.86,metalness:.08,vertexColors:true}));
  facade.name='raven-launch-base';facade.visible=false;parent.add(facade);
  const seeds=Array.from({length:puffCount},(_,i)=>((i*0.618034)%1));
  let spawnedFor=null;
  function respawn(i,camera,ahead){
    const s=seeds[i]=(seeds[i]+.37)%1,side=(i%2?1:-1)*(9+30*((s*13.7)%1));
    puffs[i*4]=camera.x+side;puffs[i*4+1]=camera.y-12+30*((s*5.3)%1);
    puffs[i*4+2]=camera.z-(ahead?flight.ahead*(.25+.75*((s*3.1)%1)):flight.ahead);puffs[i*4+3]=s;
  }
  const horizon=buildHorizon(group);
  let chapter=null,briefed=null;
  const sky={group,dome,layers,puffMesh,facade,palette:null,
    // The next field stands ready behind the door: hang its own sky outside and take its light, so the launch ends in
    // the air the sortie starts in. `source` is that field's sky mesh; without one the painted dome stays.
    wear(source){
      if(chapter){group.remove(chapter);chapter=null;dome.visible=true;}
      const u=source?.material?.uniforms,p=sky.palette;
      if(!u?.air||!p||!('CLOUDSCAPE' in (source.material.defines??{})))return false;
      chapter=new T.Mesh(source.geometry,source.material);
      chapter.name='raven-launch-chapter-sky';chapter.frustumCulled=false;chapter.renderOrder=900;group.add(chapter);dome.visible=false;
      const air=u.air.value,sun=u.waterLight.value,top=u.skyLight.value,dir=u.sunDir.value;
      p.sunDir.copy(dir);p.sun.copy(sun);
      p.haze.copy(air).multiplyScalar(1.19).addScaledVector(sun,.10);p.horizon.copy(p.haze);p.zenith.copy(top).multiplyScalar(.24);
      p.cloudLight.copy(sun).multiplyScalar(.34).addScaledVector(top,.16).add(air);p.cloudShade.copy(top).multiplyScalar(.10).addScaledVector(air,.7);
      p.rim=0;sky.dress(p);
      return true;
    },
    // Colours for a chapter. Called when the launch starts (and by the review hook).
    setStage(stage){
      const p=sky.palette=skyPalette(stage),u=dome.material.uniforms;
      sky.wear(null);briefed=stage;
      u.polar.value=launchRegion(stage?.voyageEpisode)==='ice'?(p.key==='night'?1:.43):0;
      for(const k of ['zenith','horizon','haze','ground'])u[k].value.copy(p[k]);
      u.sunColor.value.copy(p.sun);u.sunDir.value.copy(p.sunDir);
      u.sunSize.value=p.sunSize;u.cloudLight.value.copy(p.cloudLight);u.cloudShade.value.copy(p.cloudShade);u.deck.value=p.deck??.85;u.upperCover.value=p.coverage[1]+.04;u.glow.value=p.glow;u.stars.value=p.stars;u.moon.value=p.moon;u.land.value=p.land;u.sea.value=p.sea;u.soft.value=p.soft??0;u.rim.value=p.rim??0;
      sky.dress(p);
      spawnedFor=null;
    },
    dress(p){
      horizon.set(briefed,p);
      layers.forEach((mesh,i)=>{
        const m=mesh.material.uniforms;m.lightColor.value.copy(p.cloudLight);m.shadeColor.value.copy(p.cloudShade);
        m.haze.value.copy(p.haze);m.sunDir.value.copy(p.sunDir);m.coverage.value=p.coverage[i];m.soft.value=p.soft??0;
        m.rim.value=p.rim??0;m.rimColor.value.copy(p.sun);
      });
      const pu=puffMesh.material.uniforms;pu.lightColor.value.copy(p.cloudLight);pu.shadeColor.value.copy(p.cloudShade);pu.soft.value=p.soft??0;
      pu.rim.value=p.rim??0;pu.rimColor.value.copy(p.sun);
      facade.material.color.setRGB(.17+.25*p.haze.x,.19+.25*p.haze.y,.22+.25*p.haze.z);
    },
    // `visible`: from the moment the pilot is seated (the closed door and the hangar walls hide it until the door
    // opens, so every program is compiled in the closed cockpit). `camera`: the cockpit position this frame.
    // mode: false (not seated), 'prime' (first cockpit frame: everything, so every program compiles behind the shut
    // door), 'closed' (door shut: opaque dome and base only), 'open' (door moving or outside: everything).
    paint(mode,camera,seconds){
      const visible=!!mode;
      group.visible=facade.visible=visible;
      if(!visible)return;
      const clouds=mode!=='closed';
      horizon.move(camera,clouds,dome.material.uniforms.exposure.value);
      for(const mesh of layers)mesh.visible=clouds;
      puffMesh.visible=clouds;
      group.position.set(0,0,0);
      dome.position.copy(camera);
      const u=dome.material.uniforms;u.time.value=seconds;
      for(const mesh of layers){
        mesh.position.set(camera.x,mesh.userData.height,camera.z);
        const m=mesh.material.uniforms;m.center.value.copy(camera);m.time.value=seconds;
      }
      puffMesh.material.uniforms.center.value.copy(camera);
      if(spawnedFor===null){spawnedFor=camera.z;for(let i=0;i<puffCount;i++)respawn(i,camera,true);}
      for(let i=0;i<puffCount;i++)if(puffs[i*4+2]>camera.z+flight.behind)respawn(i,camera,false);
      puffAttribute.needsUpdate=true;
    },
    dispose(){
      sky.wear(null);horizon.dispose();dome.geometry.dispose();dome.material.dispose();
      for(const mesh of layers){mesh.geometry.dispose();mesh.material.dispose();}
      quad.dispose();puffMesh.material.dispose();facadeGeometry.dispose();facade.material.dispose();
    }
  };
  return sky;
}

// Merge non-indexed copies of a few boxes with a light per-vertex shade (top faces lighter, a little noise).
function mergeBoxes(list){
  const positions=[],normals=[],colors=[];
  let seed=7;
  for(const g of list){
    const geometry=g.toNonIndexed(),p=geometry.attributes.position.array,n=geometry.attributes.normal.array;
    for(let i=0;i<p.length;i+=3){
      positions.push(p[i],p[i+1],p[i+2]);normals.push(n[i],n[i+1],n[i+2]);
      if(i%9===0)seed=(seed*16807)%2147483647;
      const shade=.78+.16*(seed/2147483647)+(n[i+1]>.5?.12:0);
      colors.push(shade,shade,shade);
    }
    geometry.dispose();g.dispose();
  }
  const merged=new T.BufferGeometry();
  merged.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  merged.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  merged.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return merged;
}
