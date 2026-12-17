// S18-A chapter 18 field: the sovereign border tundra under a blizzard (원안 2.2 / key art / briefing art).
// The border defence line behind the launch (frosted concrete wall bays, watch towers with amber lamps), the forward depot
// (containers, the hut, the pad), three ruined radar stations, glacier boulders and seracs, a line of frozen transmission
// towers with sagging cables, and C-02 walking toward the border (camel-kit.mjs, one skinned mesh: the BOSS-MECH-4 GLB,
// the kit composite as its fallback) leaving a trampled trail with hoof craters. The sky is a dark storm deck with blowing snow veils and two painted glacier ranges; the blizzard is
// round flakes near the eye and spindrift farther out (chapter 12/15 snowLayer, the effect alpha rule).
// S2 rules: seams and fake bevels, material-specific gloss (snow, frosted concrete, galvanized steel, painted containers,
// ice rock), wear. Dynamic lights 0, no post effect, no new HUD element. Red is danger: the stomp, vent and pulse rings and
// the storm's warning on the alert slot; the shield is emerald, Llama's mark amber, Mistral's decoy fire blue.
import * as T from 'three';
import {mergeGeometries} from '../vendor/three-addons/utils/BufferGeometryUtils.js';
import {prepareLlamaGear} from './llama-kit.mjs';
import {buildCamel,poseCamel} from './camel-kit.mjs';
import {borderTowers,borderWall,deckTop,depot,depotBlocks,fortress,iceSlabs,legsOf,limits,onDeck,pylons,radarBlocks,radars,rocks,socketWorld,toLocal,toWorld} from './camel-layout.mjs';
import {camelId,camelRules,clovaId,mistralId,shieldPoint,stormState} from './camel-combat.mjs';

const F=fortress,R=camelRules;
const identity=new T.Object3D();
const hash=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
const f1=v=>Number(v).toFixed(1);
const keyDir=new T.Vector3(.46,.3,-.84).normalize();
const KEY=`vec3(${keyDir.x.toFixed(4)},${keyDir.y.toFixed(4)},${keyDir.z.toFixed(4)})`;
const Z0=f1(1000-F.start);
const glsl=`
float tHash(vec2 p){p=mod(p,289.);vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float tNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(tHash(i),tHash(i+vec2(1,0)),f.x),mix(tHash(i+vec2(0,1)),tHash(i+vec2(1,1)),f.x),f.y);}
float tFbm(vec2 p){return tNoise(p)*.55+tNoise(p*2.13+7.)*.3+tNoise(p*4.7+3.)*.15;}
float tEdge(float u,float span){float f=fract(u/span);return min(f,1.-f)*span;}
vec3 tSky(vec3 r){float up=clamp(r.y,-1.,1.);vec3 c=mix(vec3(.66,.72,.80),vec3(.30,.36,.46),smoothstep(.0,.7,up));
  if(up<0.)c=mix(vec3(.66,.72,.80),vec3(.55,.62,.70),clamp(-up*2.,0.,1.));return c;}
`;
function eyeClip(material,tag){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace(/void main\s*\(\s*\)\s*\{/,'$&\nif(gl_FragCoord.w>1.)discard;\n');
  };
  material.customProgramCacheKey=()=>key+'-camel-'+tag;
  return material;
}
// aKind: 0 the snow ground (sastrugi, blue hollows, the fortress trail and hoof craters), 1 frosted concrete, 2 galvanized
// steel, 3 ice rock, 4 painted containers. The red channel carries a per-object tone.
function surfaceMaterial(state){
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.8,metalness:.05});
  m.onBeforeCompile=shader=>{
    shader.uniforms.tClock=state.clock;shader.uniforms.tTrail=state.trail;shader.uniforms.tFrost=state.frost;
    shader.vertexShader='attribute float aKind;varying float tKind;varying vec3 tWorld,tN;varying vec2 tUv;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntKind=aKind;tUv=uv;')
      .replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
        vec4 tW=vec4(transformed,1.);
        #ifdef USE_INSTANCING
        tW=instanceMatrix*tW;
        #endif
        tWorld=(modelMatrix*tW).xyz;
        mat3 tM=mat3(modelMatrix);
        #ifdef USE_INSTANCING
        tM=tM*mat3(instanceMatrix);
        #endif
        tN=normalize(tM*objectNormal);`);
    shader.fragmentShader='uniform float tClock,tTrail,tFrost;varying float tKind;varying vec3 tWorld,tN;varying vec2 tUv;\nvec3 tGlow;float tRough,tMetal;\n'+glsl+
      shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 w=tWorld,n=normalize(tN),an=abs(n);float kind=floor(tKind+.5),tone=diffuseColor.r;
      vec3 v=normalize(w-cameraPosition);float fres=pow(1.-clamp(dot(-v,n),0.,1.),3.);
      vec2 side=an.x>an.z?w.zy:w.xy;vec2 q=min(tUv,1.-tUv);float bevel=1.-smoothstep(.004,.02,min(q.x,q.y));
      float cap=smoothstep(.55,.8,n.y);vec3 snow=vec3(.86,.90,.94)*(.92+.08*tNoise(w.xz*.3));
      vec3 c=diffuseColor.rgb;tGlow=vec3(0.);tRough=.8;tMetal=.05;
      if(kind<.5){
        // S18-POLISH (the first cut read as flat white past 150 m): the frozen basin under the blizzard. Drift dunes
        // (40~120 m long, steep lee faces) and wind ridges carry the key light through their slope at every range, so
        // the lee faces and hollows stay blue far out; sastrugi and streaks near; wind-scoured blue ice plates with
        // crackle; scoured patches where dark gravel and rock break through; a bluer, darker albedo (key art).
        vec2 wind=vec2(.86,.5),wside=vec2(-wind.y,wind.x);float along=dot(w.xz,wind),across=dot(w.xz,wside);
        float dist=length(w-cameraPosition),gfar=smoothstep(160.,900.,dist),gnear=1.-smoothstep(40.,220.,dist);
        #define TDUNE(p) (tFbm(vec2(dot(p,wind)*.011,dot(p,wside)*.028))*9.+tFbm(vec2(dot(p,wind)*.0035,dot(p,wside)*.009)+5.)*16.)
        #define TRIPPLE(p) (sin(dot(p,wside)*.55+tNoise(p*.06)*6.)*.22+tNoise(vec2(dot(p,wind)*.08,dot(p,wside)*.5))*.35)
        float e=2.+dist*.012;
        float h0=TDUNE(w.xz),hx=TDUNE(w.xz+vec2(e,0.)),hz=TDUNE(w.xz+vec2(0.,e));
        float r0=TRIPPLE(w.xz)*gnear,rx=TRIPPLE(w.xz+vec2(.8,0.))*gnear,rz=TRIPPLE(w.xz+vec2(0.,.8))*gnear;
        vec3 dn=normalize(vec3(-(hx-h0)/e*2.8-(rx-r0)/.8,1.,-(hz-h0)/e*2.8-(rz-r0)/.8));
        float lit=clamp(dot(dn,${KEY})*1.9-.18,0.,1.15),hollow=smoothstep(.4,.78,tFbm(w.xz*.0075+2.));
        float shade=clamp((1.-lit)*.85+hollow*.45,0.,1.);
        c=mix(vec3(.80,.85,.92),vec3(.36,.47,.64),shade);
        c=mix(c,vec3(.30,.40,.55),hollow*smoothstep(.55,1.,shade)*.5);
        // Wind ridges: long thin bright crests and their blue shadow lines (readable to the mid range).
        float ridge=tNoise(vec2(along*.006,across*.09)),crest=1.-smoothstep(.0,.06,abs(ridge-.55));
        c=mix(c,vec3(.93,.95,.99),crest*.45*(1.-gfar*.6));c=mix(c,vec3(.44,.55,.70),(1.-smoothstep(.0,.05,abs(ridge-.62)))*.35*(1.-gfar*.5));
        float streak=smoothstep(.55,.85,tNoise(vec2(along*.012,across*.35)))*(1.-gfar*.7);c=mix(c,vec3(.93,.95,.99),streak*.28);
        float crust=smoothstep(.6,.82,tFbm(w.xz*.035+3.));c=mix(c,vec3(.62,.70,.80),crust*.4);
        float plate=smoothstep(.63,.70,tFbm(w.xz*.009+11.))*(.6+.4*tNoise(w.xz*.04));
        float craze=(1.-smoothstep(.0,.03,abs(tNoise(w.xz*.09)-.5)))*(1.-gfar);
        c=mix(c,mix(vec3(.42,.57,.71),vec3(.20,.32,.46),craze*.8)*(.88+.12*lit),plate*.78);
        // Scoured patches: dark gravel and rock heads breaking through the thin crust (rare, on wind-facing slopes).
        float scour=smoothstep(.71,.78,tFbm(w.xz*.021+27.)+(lit-.6)*.12)*(1.-plate);
        float rocky=smoothstep(.45,.7,tNoise(w.xz*.35+9.));
        c=mix(c,mix(vec3(.30,.34,.40),vec3(.12,.14,.17),rocky),scour*.85);
        // The fortress trail behind it: compacted grey-blue snow 48 m wide, hoof craters every 17 m (pace gait).
        float p=w.z-(${Z0});
        if(p>0.&&p<tTrail){float x0=${f1(F.sway.x)}+${f1(F.sway.amp)}*sin(p/${f1(F.sway.len)}),lat=w.x-x0;
          float band=1.-smoothstep(18.,26.,abs(lat));c=mix(c,vec3(.62,.68,.76),band*.45);
          float side2=lat<0.?-1.:1.,k=floor((p+(side2<0.?0.:8.5))/17.),cp=k*17.+(side2<0.?0.:-8.5)+8.5;
          vec2 d=vec2((lat-side2*17.)/6.,(p-cp)/8.5);float r=length(d);
          c=mix(c,vec3(.40,.48,.58),(1.-smoothstep(.75,1.,r))*.7);c=mix(c,vec3(.95,.97,1.),smoothstep(.9,1.,r)*(1.-smoothstep(1.,1.25,r))*.5);}
        float glint=step(.985,tHash(floor(w.xz*3.)))*pow(max(dot(reflect(v,n),${KEY}),0.),6.)*(1.-gfar);
        tGlow+=vec3(.9,.95,1.)*glint*.6;
        c=mix(c,vec3(.93,.96,1.),tFrost*.18);
        tRough=mix(.82,.42,plate);tMetal=0.;c+=tSky(reflect(v,n))*(.05+.12*plate)*fres;
      }else if(kind<1.5){
        // Frosted concrete: form-work lifts, water stains, rime from the drifts and from the top, a snow cap.
        float lift=1.-smoothstep(.0,.06,tEdge(side.y,2.2)),joint=1.-smoothstep(.0,.08,tEdge(side.x,7.));
        c=mix(vec3(.50,.53,.57),vec3(.64,.66,.69),tNoise(side*.07+tone*9.))*(1.-.18*lift-.3*joint);
        float stain=smoothstep(.55,.85,tNoise(vec2(side.x*.25,w.y*.03)));c=mix(c,vec3(.33,.36,.40),stain*.45);
        float rime=smoothstep(.45,.85,tFbm(vec2(side.x*.3,w.y*.08)))*(1.-smoothstep(1.,8.,w.y))+smoothstep(.55,.95,tNoise(side*.5))*.25;
        c=mix(c,vec3(.82,.87,.92),clamp(rime,0.,.7));c+=bevel*vec3(.1);c=mix(c,snow,cap);tRough=mix(.9,.75,rime);
      }else if(kind<2.5){
        float seam=1.-smoothstep(.0,.05,min(tEdge(side.x,2.2),tEdge(side.y,1.6)));
        c=vec3(.42,.46,.50)*(1.-.3*seam)*(.85+.3*tNoise(side*2.3));c+=bevel*vec3(.25);
        c=mix(c,vec3(.82,.87,.92),smoothstep(.55,.85,tNoise(side*.8+tone*4.))*.55);
        c=mix(c,snow,cap);c+=tSky(reflect(v,n))*.08*fres;tRough=mix(.45,.9,cap);tMetal=mix(.55,0.,cap);
      }else if(kind<3.5){
        // S18-POLISH: tone > .85 is a lake-ice slab (blue ice through and through, stratified, a snow crust on top).
        float slab=step(.85,tone);
        float rock=smoothstep(.38,.6,tFbm(w.xz*.07+w.y*.06+tone*3.))*(1.-slab*.85);c=mix(vec3(.30,.52,.68),vec3(.13,.14,.16),rock);
        c=mix(c,mix(vec3(.24,.46,.62),vec3(.50,.72,.86),smoothstep(.3,.7,tNoise(vec2(side.x*.12,w.y*1.3)))),slab*.7);
        c=mix(c,vec3(.15,.28,.40),slab*(1.-smoothstep(.0,.06,abs(fract(w.y*.9+tNoise(side*.2)*.6)-.5)))*.35);
        float vein=1.-smoothstep(.0,.05,abs(tNoise(side*.25+w.y*.1)-.5));c=mix(c,vec3(.62,.80,.92),vein*.5*(1.-rock));
        c=mix(c,vec3(.82,.88,.93),smoothstep(.6,.85,tNoise(side*.5))*.4);
        c=mix(c,snow,cap);tGlow+=vec3(.08,.2,.3)*(1.-rock)*fres*.8;c+=tSky(reflect(v,n))*.14*fres*(1.-rock);tRough=mix(.3,.85,max(rock,cap));
      }else{
        // Containers: corrugated painted steel (sovereign teal or amber by tone), frost, stencil bands.
        float rib=step(.5,fract(side.x/.9));vec3 paint=tone>.5?vec3(.62,.42,.16):vec3(.12,.38,.40);
        c=paint*(.82+.18*rib)*(.85+.25*tNoise(side*.4));c=mix(c,vec3(.80,.85,.9),smoothstep(.6,.9,tNoise(side*.6+tone))*.4);
        c=mix(c,vec3(.9,.9,.85),step(.48,abs(fract(w.y/3.1)-.5))*.3);c+=bevel*vec3(.15);c=mix(c,snow,cap);tRough=.55;tMetal=.35;
      }
      diffuseColor.rgb=c;`)
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=tGlow;')
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(tRough,.05,1.);')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=clamp(tMetal,0.,1.);');
  };
  m.customProgramCacheKey=()=>'camel-surface-s2';
  return eyeClip(m,'surface');
}
const emitterMaterial=()=>eyeClip(new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}),'emit');
const glowMaterial=(color,opacity)=>new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,side:T.DoubleSide});
function batch(group,name,materials,build){
  const layers={solid:[],emit:[]};
  const put=(source,layer,tint,kind,x,y,z,rx=0,ry=0,rz=0)=>{
    const g=source.index?source.toNonIndexed():source;if(g!==source)source.dispose();
    const n=g.attributes.position.count,c=new Float32Array(n*3),k=new Float32Array(n),col=new T.Color(tint);
    for(let i=0;i<n;i++){col.toArray(c,i*3);k[i]=kind;}
    g.setAttribute('color',new T.BufferAttribute(c,3));g.setAttribute('aKind',new T.BufferAttribute(k,1));
    if(!g.attributes.uv)g.setAttribute('uv',new T.BufferAttribute(new Float32Array(n*2),2));
    identity.position.set(x,y,z);identity.rotation.set(rx,ry,rz);identity.scale.set(1,1,1);identity.updateMatrix();
    g.applyMatrix4(identity.matrix);layers[layer].push(g);
  };
  const box=(x,y,z,w,h,d,tint,kind=1,layer='solid',ry=0,rx=0,rz=0)=>put(new T.BoxGeometry(w,h,d),layer,tint,kind,x,y,z,rx,ry,rz);
  const geometry=(g,tint,kind=1,layer='solid',x=0,y=0,z=0,rx=0,ry=0,rz=0)=>put(g,layer,tint,kind,x,y,z,rx,ry,rz);
  build({box,geometry});
  const node=new T.Group();node.name=name;group.add(node);
  for(const [layer,list] of Object.entries(layers)){
    if(!list.length)continue;
    const mesh=new T.Mesh(mergeGeometries(list),materials[layer]);mesh.name=name+(layer==='solid'?'':'-emissive');
    node.add(mesh);for(const g of list)g.dispose();
  }
  return node;
}
function instanced(name,geometry,material,rows,kind,tint=.5){
  const g=geometry.index?geometry.toNonIndexed():geometry;if(g!==geometry)geometry.dispose();
  const n=g.attributes.position.count;
  g.setAttribute('color',new T.BufferAttribute(new Float32Array(n*3).fill(tint),3));
  g.setAttribute('aKind',new T.BufferAttribute(new Float32Array(n).fill(kind),1));
  const mesh=new T.InstancedMesh(g,material,rows.length);mesh.name=name;
  rows.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
  return mesh;
}
const matrixOf=(x,y,z,sx,sy,sz,rx=0,ry=0,rz=0)=>{identity.position.set(x,y,z);identity.rotation.set(rx,ry,rz);identity.scale.set(sx,sy,sz);identity.updateMatrix();return identity.matrix.clone();};
const boxOf=(b,tint,kind)=>[b.x,((b.bottom??0)+b.h)/2,b.z,b.w,b.h-(b.bottom??0),b.d,tint,kind];
function ground(material){
  const g=new T.PlaneGeometry(6400,6400,16,16).rotateX(-Math.PI/2);
  const n=g.attributes.position.count;
  g.setAttribute('color',new T.BufferAttribute(new Float32Array(n*3).fill(.5),3));g.setAttribute('aKind',new T.BufferAttribute(new Float32Array(n).fill(0),1));
  const mesh=new T.Mesh(g,material);mesh.name='camel-ground';return mesh;
}
// The storm sky around the eye: a dark slate deck with lumpy cloud and bright breaks, blowing snow low on the horizon, two
// painted glacier ranges and the far border wall's towers on the horizon (the key art's right edge).
const SKY_R=2380;
function skyDome(state){
  const m=new T.ShaderMaterial({side:T.BackSide,depthTest:false,depthWrite:false,fog:false,uniforms:{clock:state.clock,storm:state.storm},
    vertexShader:'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform float clock,storm;varying vec3 vD;${glsl}
      void main(){
        vec3 d=normalize(vD);float up=d.y;
        // S18-POLISH: a heavier storm deck (key art): darker zenith, billowing cloud masses with dark bellies and lit
        // rims toward the key, a few bright breaks, and fast low scud over the horizon.
        vec3 c=mix(vec3(.62,.69,.78),vec3(.10,.13,.20),smoothstep(-.02,.45,up));
        float s=max(dot(d,${KEY}),0.);c+=vec3(.16,.17,.18)*pow(s,10.);
        if(up>-.03){vec2 q=d.xz/(d.y+.18)*1.4;
          float deck=tFbm(q*.4+vec2(clock*.006,clock*.002)),lump=tNoise(q*1.6+3.+clock*.01);
          float mass=tFbm(q*.22+vec2(clock*.004,-clock*.003)+9.)*.65+deck*.35,belly=smoothstep(.42,.72,mass);
          float rim=smoothstep(.0,.12,mass-tFbm(q*.22+vec2(clock*.004,-clock*.003)+9.+vec2(${KEY}.x,${KEY}.z)*.35)*.65-deck*.35+.04);
          c*=.72+.4*deck;
          c=mix(c,vec3(.09,.11,.16),belly*.62*smoothstep(.02,.4,up));
          c=mix(c,vec3(.70,.76,.84),rim*belly*.35*smoothstep(.04,.3,up));
          c=mix(c,vec3(.86,.90,.94),smoothstep(.8,.97,lump)*(1.-belly)*.3*smoothstep(.1,.6,up));
          float scud=smoothstep(.5,.85,tNoise(vec2(q.x*.9+clock*.09,q.y*5.)))*smoothstep(.0,.04,up)*(1.-smoothstep(.06,.22,up));c=mix(c,vec3(.24,.29,.37),scud*.45);
          float streak=smoothstep(.55,.9,tNoise(vec2(q.x*.5+clock*.05,q.y*3.)))*(1.-smoothstep(.0,.45,up));c=mix(c,vec3(.82,.87,.92),streak*.3);}
        float az=atan(d.x,d.z);vec2 ring=vec2(sin(az),cos(az));
        for(int k=0;k<2;k++){float fk=float(k);
          float rr=0.,a=.55;vec2 p=ring*(2.2+fk*1.7)+vec2(fk*7.3,3.1);for(int i=0;i<4;i++){float v=1.-abs(tNoise(p)*2.-1.);rr+=v*v*a;p=p*2.03+vec2(5.3,1.7);a*=.5;}
          float top=(.06-fk*.02)+(.16-fk*.05)*rr*rr;
          if(up<top&&up>-.06){float t=clamp((top-up)/max(top,.01),0.,1.);
            float gully=tNoise(vec2(az*40.+up*90.,up*28.+fk*9.))*.6+tNoise(vec2(az*110.-up*200.,up*80.))*.4;
            float snowM=smoothstep(.38,.6,gully+(1.-t)*.35+.25*rr);
            vec3 m=mix(vec3(.30,.38,.48),vec3(.82,.87,.93),snowM);m=mix(m,vec3(.72,.78,.85),clamp(.45-fk*.18+.3*t*t,0.,.9));
            c=mix(c,m,1.-smoothstep(top-.002,top+.002,up));}}
        // The border wall far behind the launch line (towers on the horizon to the south).
        float south=smoothstep(.2,.6,d.z),tw=step(.86,fract(az*18.))*step(up,.03+.02*step(.5,fract(az*9.)));
        c=mix(c,vec3(.36,.42,.5),south*tw*step(-.01,up)*.7);
        float veil=smoothstep(.4,.85,tNoise(vec2(az*9.+clock*.12,up*30.)))*(1.-smoothstep(-.02,.16,up));c=mix(c,vec3(.86,.9,.94),veil*(.45+.3*storm));
        if(up<-.02)c=mix(c,vec3(.70,.76,.82),smoothstep(-.02,-.25,up));
        c=mix(c,vec3(.86,.9,.95),storm*.25);
        gl_FragColor=vec4(c,1.);
      }`});
  const mesh=new T.Mesh(new T.SphereGeometry(SKY_R,48,24),m);mesh.name='camel-sky-dome';mesh.renderOrder=-30;mesh.frustumCulled=false;
  return mesh;
}
// The blizzard: round sprites in a wrap box that follows the eye, driven along the wind. S18-POLISH: the effect alpha
// rule holds in the storm too (0 inside 3 m, at most 0.3 out to 8 m, full from 16 m: the storm boost only works past
// 8 m), and the EN freeze storm's warning thickens it (`storm` 0..1): the flakes above the base share (seed > base) join
// in, the wind doubles and the veils grow denser. The stereo probe rebuilds this placement (tests/stereo-probe.js).
function snowLayer(state,name,{count,size,box,near,far,alpha,speed,fall=1,base=1}){
  const pos=new Float32Array(count*3),seed=new Float32Array(count);
  for(let i=0;i<count;i++){pos[i*3]=hash(i+count)*box[0]-box[0]/2;pos[i*3+1]=hash(i*1.7+count)*box[1]-box[1]*.3;pos[i*3+2]=hash(i*2.9+count)*box[0]-box[0]/2;seed[i]=hash(i*4.1+count);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('seed',new T.BufferAttribute(seed,1));
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,fog:false,uniforms:{clock:state.clock,drift:state.drift,storm:state.storm,origin:{value:new T.Vector3()},
    scale:{value:size},boxSize:{value:new T.Vector3(box[0],box[1],box[0])}},
    vertexShader:`attribute float seed;uniform float clock,drift,scale,storm;uniform vec3 origin,boxSize;varying float vA;
      void main(){vec3 p=position;float t=clock*(.6+seed*.5),gust=drift*(.6+seed*.5);
        p.x+=gust*${f1(speed*.86)};p.z+=gust*${f1(speed*.5)};p.y-=t*(2.+seed*3.)*${f1(fall)};p.y+=sin(t*1.3+seed*6.)*2.;
        vec3 lo=boxSize*vec3(.5,.3,.5);p=mod(p-origin+lo,boxSize)+origin-lo;
        vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;float d=-mv.z;
        float on=1.-step(${f1(base)}+storm*${f1(1-base)}+.001,seed);
        vA=(smoothstep(3.,8.,d)*.3+.7*smoothstep(8.,16.,d))*smoothstep(${f1(near)},${f1(near+6)},d)*(1.-smoothstep(${f1(far*.75)},${f1(far)},d))*(.35+.65*seed)*${f1(alpha)}*(1.+storm*.7*smoothstep(8.,16.,d))*on;
        vA=min(vA,mix(.3,1.,smoothstep(8.,16.,d)));
        gl_PointSize=clamp(scale*(.5+seed*.8)/max(d,1.),1.,64.);
        if(vA<.002)gl_Position=vec4(0.,0.,2.,1.);}`,
    fragmentShader:`varying float vA;void main(){vec2 c=gl_PointCoord-.5;float r=dot(c,c);if(r>.25)discard;
      gl_FragColor=vec4(vec3(.95,.97,1.),min(1.,vA)*(1.-r*4.));}`});
  m.userData={near,far,alpha,speed,fall,base};
  const pts=new T.Points(g,m);pts.name=name;pts.frustumCulled=false;return pts;
}
// S18-POLISH (the first cut's cones read as flat white paper): every facet takes the key light by its own normal (lit
// faces snow-white, lee faces blue-grey rock with snow gullies), the ranges sit darker and bluer under the storm, and a
// ring of tabular icebergs and ice cliffs stands between them and the plain (the key art's horizon).
function ranges(){
  const geos=[],col=new T.Color(),rock=new T.Color(0x56687f),shadeRock=new T.Color(0x3a4b62),snowTop=new T.Color(0xe2eaf3),snowShade=new T.Color(0x92a4bc),
    haze=new T.Color(0xa9b8ca),ice=new T.Color(0x6f9ab8),iceLit=new T.Color(0xc9dcea),tmp=new T.Color();
  const a1=new T.Vector3(),b1=new T.Vector3(),c1=new T.Vector3(),nrm=new T.Vector3();
  const paint=(g,fade,shadeOf)=>{
    const n=g.attributes.position.count,c=new Float32Array(n*3),p=g.attributes.position;
    for(let i=0;i<n;i+=3){
      a1.fromBufferAttribute(p,i);b1.fromBufferAttribute(p,i+1);c1.fromBufferAttribute(p,i+2);
      nrm.subVectors(c1,b1).cross(a1.clone().sub(b1)).normalize();
      const lit=Math.max(0,nrm.dot(keyDir))*1.15+.12;
      for(let j=0;j<3;j++){shadeOf(p.getY(i+j),lit,i+j,col);col.lerp(haze,fade);col.toArray(c,(i+j)*3);}
    }
    g.setAttribute('color',new T.BufferAttribute(c,3));
  };
  for(let k=0;k<64;k++){
    const a=k/64*Math.PI*2+hash(k)*.06,r=1900+hash(k*3.1)*360,h=180+hash(k*5.7)*460,w=240+hash(k*2.3)*300;
    const g=new T.ConeGeometry(w,h,5+Math.floor(hash(k*7)*3),3).toNonIndexed();
    {const p=g.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i);if(y<h/2-1){const q=hash(Math.round(p.getX(i))*.13+Math.round(p.getZ(i))*.07+k);p.setX(i,p.getX(i)*(1+.12*(q-.5)));p.setZ(i,p.getZ(i)*(1+.12*(q-.5)));p.setY(i,y+(q-.5)*h*.08);}}}
    g.rotateY(hash(k*9.1)*3);g.translate(Math.sin(a)*r,h/2-40,Math.cos(a)*r);
    const fade=.2+.3*hash(k*4.4);
    paint(g,fade,(y,lit,i,out)=>{const snowy=T.MathUtils.smoothstep(y+40,h*.12,h*.62)*.9+(hash(i*.37+k)>.55?.3:0);
      out.copy(shadeRock).lerp(rock,Math.min(1,lit));tmp.copy(snowShade).lerp(snowTop,Math.min(1,lit));out.lerp(tmp,Math.min(1,snowy));});
    geos.push(g);
  }
  // Tabular icebergs and ice cliffs locked in the basin's far shore (fog-free like the ranges; their own haze).
  for(let k=0;k<26;k++){
    const a=k/26*Math.PI*2+hash(k*1.3+40)*.15,r=1250+hash(k*2.7+40)*420,h=34+hash(k*3.9+40)*70,w=90+hash(k*5.1+40)*200,d=50+hash(k*6.3+40)*90;
    const g=new T.BoxGeometry(w,h,d,3,2,2).toNonIndexed();
    {const p=g.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i),q=hash(Math.round(p.getX(i)*3)*.11+Math.round(p.getZ(i)*3)*.17+k);
      if(y>0)p.setY(i,y-q*h*.28);else p.setY(i,y-h*.2);p.setX(i,p.getX(i)*(1-.12*q));}}
    g.rotateY(hash(k*7.7+40)*3);g.translate(Math.sin(a)*r,h*.42-30,Math.cos(a)*r);
    const fade=.22+.25*hash(k*4.4+40);
    paint(g,fade,(y,lit,i,out)=>{out.copy(ice).lerp(iceLit,Math.min(1,lit));if(y>h*.3-30)out.lerp(snowTop,.55);});
    geos.push(g);
  }
  const mesh=new T.Mesh(mergeGeometries(geos),new T.MeshBasicMaterial({vertexColors:true,fog:false}));mesh.name='camel-backdrop-ranges';mesh.frustumCulled=false;
  for(const g of geos)g.dispose();
  return mesh;
}
function lines(name,count,material){
  const mesh=new T.InstancedMesh(new T.BoxGeometry(1,1,1),material,count);
  mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(count*3),3);
  mesh.name=name;mesh.count=0;mesh.frustumCulled=false;return mesh;
}
const up=new T.Vector3(0,1,0),dir=new T.Vector3(),tint=new T.Color();
function link(mesh,a,b,width,color,strength=1){
  if(mesh.count>=mesh.instanceMatrix.count)return;
  dir.set(b.x-a.x,b.y-a.y,b.z-a.z);const len=dir.length();if(len<.01)return;
  identity.position.set((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);identity.quaternion.setFromUnitVectors(up,dir.normalize());
  identity.scale.set(width,len,width);identity.updateMatrix();
  mesh.setMatrixAt(mesh.count,identity.matrix);mesh.setColorAt(mesh.count,tint.setHex(color).multiplyScalar(strength));mesh.count++;
}
function rings(name,count,opacity){
  const mesh=new T.InstancedMesh(new T.RingGeometry(.9,1,96).rotateX(-Math.PI/2),glowMaterial(0xffffff,opacity),count);
  mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(count*3).fill(1),3);
  mesh.name=name;mesh.count=0;mesh.frustumCulled=false;return mesh;
}
function ringAt(mesh,x,y,z,r,color=0xffffff,strength=1,rx=0,ry=0){
  if(mesh.count>=mesh.instanceMatrix.count||r<=.05)return;
  identity.position.set(x,y,z);identity.rotation.set(rx,ry,0);identity.scale.set(r,1,r);identity.updateMatrix();
  mesh.setMatrixAt(mesh.count,identity.matrix);mesh.setColorAt(mesh.count,tint.setHex(color).multiplyScalar(strength));mesh.count++;
}
// S18-POLISH: soft camera-facing cards for the fall (snow dust, smoke and steam; additive flames). The vertex shader
// turns each instance to the eye (centre and size from its matrix); `aFade` is its alpha. The effect alpha rule holds
// per eye: 0 inside 3 m, at most 0.3 out to 8 m, and a card fades out while the eye is inside about its own size, so a
// column the pilot stands next to never fills the visor; faded cards collapse (the stereo probe counts them 0).
function cards(name,count,additive){
  const g=new T.PlaneGeometry(1,1);
  const mesh=new T.InstancedMesh(g,null,count);
  mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(count*3).fill(1),3);
  const fade=new T.InstancedBufferAttribute(new Float32Array(count),1);fade.setUsage(T.DynamicDrawUsage);g.setAttribute('aFade',fade);
  mesh.material=new T.ShaderMaterial({transparent:true,depthWrite:false,fog:false,blending:additive?T.AdditiveBlending:T.NormalBlending,toneMapped:!additive,
    uniforms:{},vertexShader:`attribute float aFade;varying vec2 vU;varying float vA;varying vec3 vC;varying float vS;
      void main(){vec4 c=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);float size=length(instanceMatrix[0].xyz),d=length(c.xyz);
        vA=aFade*(smoothstep(3.,8.,d)*.3+.7*smoothstep(8.,16.,d))*smoothstep(size*.6,size*1.5,d);vA=min(vA,mix(.3,1.,smoothstep(8.,16.,d)));
        vU=uv;vC=instanceColor;vS=fract(instanceMatrix[3].x*.013+instanceMatrix[3].z*.021);
        gl_Position=projectionMatrix*(c+vec4(position.xy*size,0.,0.));if(vA<.02)gl_Position=vec4(0.,0.,2.,1.);}`,
    fragmentShader:`varying vec2 vU;varying float vA;varying vec3 vC;varying float vS;${glsl}
      void main(){vec2 q=vU-.5;float r=length(q)*2.;float n=tFbm(vU*3.1+vS*17.);float a=(1.-smoothstep(.35+.25*n,1.,r))*(.55+.45*n)*vA;
        if(a<.004)discard;${additive?'gl_FragColor=vec4(vC*a,a);':'gl_FragColor=vec4(vC*mix(.56,1.08,clamp(vU.y*1.1+n*.45-.3,0.,1.)),a);'}}`});
  mesh.material.userData.cardCull=.02;
  mesh.name=name;mesh.count=0;mesh.frustumCulled=false;return mesh;
}
function cardAt(mesh,x,y,z,size,color,alpha){
  if(mesh.count>=mesh.instanceMatrix.count||alpha<=.01||size<=.1)return;
  identity.position.set(x,y,z);identity.rotation.set(0,0,0);identity.scale.set(size,size,size);identity.updateMatrix();
  mesh.setMatrixAt(mesh.count,identity.matrix);mesh.setColorAt(mesh.count,tint.setHex(color));mesh.geometry.attributes.aFade.array[mesh.count]=Math.min(1,alpha);mesh.count++;
}
const DANGER=0xff4a3a,FROST=0xd8f4ff,CYAN=0x67e8f9,EMERALD=0x10b981,AMBER=0xf59e0b,FLAME=0xf97316,RAPIER=0x3b82f6;

export function attachCamel(root,stage){
  const group=new T.Group();group.name='camel-tundra';
  let scene=root.parent,priorFog=scene?.fog;const fog=new T.FogExp2(0xa4b4c8,stage.ravenLook.fade);   // S18-POLISH: the storm haze matches the sky's blue-grey horizon
  const claimScene=()=>{
    let s=root.parent;while(s&&!s.isScene)s=s.parent;
    if(s&&s!==scene){scene=s;priorFog=s.fog;}
    if(scene?.isScene&&scene.fog!==fog)scene.fog=fog;
  };
  claimScene();
  const paint=root.getObjectByName('panorama-paint');if(paint)paint.visible=false;
  for(const child of root.children)if(child.name==='operation-flight-deck'||child.name.startsWith('operation-sector-'))child.visible=false;
  if(root.children[0])root.children[0].visible=false;
  root.add(group);
  const state={clock:{value:0},drift:{value:0},trail:{value:0},frost:{value:0},storm:{value:0}};let lastT=null;
  const surface=surfaceMaterial(state),emit=emitterMaterial(),materials={solid:surface,emit};
  const groundMesh=ground(surface);
  // The border defence line: wall bays (blocks), a parapet lip and amber lamps; watch towers with a lamp room.
  batch(group,'camel-border-walls',materials,b=>{
    for(const w of borderWall){b.box(...boxOf(w,new T.Color(.2+hash(w.x)*.5,0,0).getHex(),1));}
    for(const t of borderTowers){b.box(...boxOf(t,.5,1));}
  });
  batch(group,'camel-border-lamps',materials,b=>{
    for(const w of borderWall)for(const dx of [-20,0,20])b.box(w.x+dx,w.h-1.2,w.z-w.d/2-.12,1.2,.6,.2,0xffc469,1,'emit');
    for(const t of borderTowers){b.box(t.x,t.h-4,t.z-t.d/2-.15,t.w*.8,1.4,.3,0xffc469,1,'emit');b.box(t.x,t.h+.6,t.z,1,1,1,0xffd08a,1,'emit');}
  });
  // The forward depot: containers, the hut, the pad ring and its lights (the supply point).
  batch(group,'camel-depot',materials,b=>{
    for(const c of depotBlocks)b.box(...boxOf(c,c.kind==='hut'?.4:hash(c.x+c.z)>.5?.8:.2,c.kind==='hut'?1:4));
  });
  batch(group,'camel-depot-lights',materials,b=>{
    for(let k=0;k<16;k++){const a=k/16*Math.PI*2;b.box(depot.x+Math.sin(a)*depot.pad,.12,depot.z+Math.cos(a)*depot.pad,2.6,.2,.6,k%2?0x38bdf8:0xffc469,1,'emit',a);}
    const hut=depotBlocks[0];b.box(hut.x,hut.h-2,hut.z-hut.d/2-.12,hut.w*.7,1,.2,0x9be4ff,1,'emit');
  });
  // Ruined radar stations: base, broken walls, mast, a tilted dish (thin).
  batch(group,'camel-radars',materials,b=>{for(const r of radarBlocks)b.box(...boxOf(r,.4,r.kind==='mast'?2:1));});
  const dishMesh=instanced('camel-radar-dishes',new T.CylinderGeometry(9,6,1.4,16,1),surface,radars.map(r=>matrixOf(r.x+4,40,r.z,1,1,1,.9,r.i,0)),2);
  batch(group,'camel-radar-stems',materials,b=>{
    for(const r of radars){b.box(r.x+4,37.5,r.z,.6,4,.6,.4,2);b.box(r.x+4,36.2,r.z,.8,.8,.8,0xff8a5a,2,'emit');}
  });
  // Boulders and seracs (ice rock), frozen pylons (galvanized lattice columns) with crossarms and sagging cables.
  const rock=new T.IcosahedronGeometry(.5,1);{const p=rock.attributes.position;for(let i=0;i<p.count;i++){const k=1+.2*(hash(i*1.7)-.5);p.setXYZ(i,p.getX(i)*k,p.getY(i)*k,p.getZ(i)*k);}rock.computeVertexNormals();}
  const boulderMesh=instanced('camel-boulders',rock.clone(),surface,rocks.filter(o=>!o.serac).map(o=>matrixOf(o.x,o.h*.38,o.z,o.w,o.h*1.15,o.d,0,o.ry,0)),3);
  const seracMesh=instanced('camel-seracs',new T.BoxGeometry(1,1,1,1,2,1),surface,rocks.filter(o=>o.serac).map(o=>matrixOf(o.x,o.h/2-1,o.z,o.w,o.h+2,o.d,.1,o.ry,.07)),3,.7);
  rock.dispose();
  // S18-POLISH: lake-ice slabs (a box with a broken, sagging top and pinched sides, all inside the unit box so the turned
  // collider box is never smaller than the drawn slab).
  const slabGeo=new T.BoxGeometry(1,1,1,4,1,3);{const p=slabGeo.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),k=hash(x*13.1+z*7.7+y*3.3);
    if(y>0)p.setY(i,.5-k*.32-Math.abs(x)*.12);p.setX(i,x*(1-.08*k));p.setZ(i,z*(1-.1*hash(x*5.3+z*11.9)));}}
  const slabMesh=instanced('camel-ice-slabs',slabGeo,surface,iceSlabs.map(o=>matrixOf(o.x,o.h*.3,o.z,o.w,o.h,o.d,o.rx,o.ry,o.rz)),3,.92);
  slabMesh.geometry.computeVertexNormals();
  const pylonMesh=instanced('camel-pylons',new T.CylinderGeometry(.35,1,1,4,1),surface,pylons.map(p=>matrixOf(p.x,p.h/2,p.z,p.r,p.h,p.r,0,Math.PI/4,0)),2);
  batch(group,'camel-pylon-arms',materials,b=>{
    for(const p of pylons){for(const [y,half] of [[p.h-6,11],[p.h-14,8.5]]){b.box(p.x,y,p.z,.7,.7,half*2,.5,2);
      for(const s of [-1,1])b.box(p.x,y-1.6,p.z+s*half,.35,3,.35,0x9fb6c8,2);}
      b.box(p.x,p.h+.5,p.z,.8,.8,.8,0xffc469,2,'emit');}
  });
  const cables=lines('camel-fx-cables',140,new T.MeshBasicMaterial({color:0x2a3340}));
  for(let i=1;i<pylons.length;i++){const a=pylons[i-1],c=pylons[i];
    for(const [y,half] of [[a.h-9.1,11],[a.h-17.1,8.5]])for(const s of [-1,1]){let last={x:a.x,y,z:a.z+s*half};
      for(let k=1;k<=6;k++){const f=k/6,sag=Math.sin(f*Math.PI)*6;const p={x:a.x+(c.x-a.x)*f,y:y-sag,z:a.z+s*half+(c.z-a.z)*f};link(cables,last,p,.1,0x2a3340,1);last=p;}}}
  cables.instanceMatrix.needsUpdate=true;
  // The fortress.
  const kit=buildCamel();group.add(kit.root);
  const sky=skyDome(state),range=ranges();
  const motes=snowLayer(state,'camel-fx-snow-mote',{count:2800,size:150,box:[120,70],near:0,far:62,alpha:.85,speed:18,base:.62});
  const veils=snowLayer(state,'camel-fx-snow-veil',{count:220,size:2600,box:[230,90],near:20,far:118,alpha:.16,speed:26,fall:.3,base:.7});
  // FX: danger rings (stomp, vent, pulse), frost rings, the storm wall, Llama's mark, Mistral's decoy tracers, debris.
  const pulse=rings('camel-fx-pulse-glow',72,.85);
  const dust=cards('camel-fx-dust',96,false),flames=cards('camel-fx-flame-glow',12,true);
  // S18-POLISH: snow streaming over the deck plating while the fortress goes down (a sheet riding the deck, streaks along
  // the wind, grey-blue and white), so a pilot looking down at the deck sees it moving. The effect alpha rule per pixel.
  const driftMat=new T.ShaderMaterial({transparent:true,depthWrite:false,fog:false,uniforms:{clock:state.clock,fade:{value:0}},
    vertexShader:'varying vec3 vW;varying vec2 vU;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader:`uniform float clock,fade;varying vec3 vW;varying vec2 vU;${glsl}void main(){
      float d=distance(vW,cameraPosition);float near=min(smoothstep(3.,8.,d)*.3+.7*smoothstep(8.,16.,d),mix(.3,1.,smoothstep(8.,16.,d)));
      vec2 wind=vec2(.86,.5);float n=tFbm(vec2(dot(vW.xz,wind)*.07-clock*1.7,dot(vW.xz,vec2(-wind.y,wind.x))*.32));
      float s=smoothstep(.3,.78,n);vec2 q=abs(vU-.5)*2.;float edge=1.-smoothstep(.75,1.,max(q.x,q.y));
      float a=(.18+.5*s)*near*fade*edge;if(a<.004)discard;gl_FragColor=vec4(mix(vec3(.55,.64,.76),vec3(.96,.98,1.),s),a);}`});
  const drift=new T.Mesh(new T.PlaneGeometry(40,64,1,1).rotateX(-Math.PI/2),driftMat);drift.name='camel-fx-deck-drift';drift.visible=false;drift.frustumCulled=false;
  const beams=lines('camel-fx-beam-glow',48,new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.85,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
  const debris=new T.InstancedMesh(new T.BoxGeometry(1,1,1),surface,64);debris.name='camel-fx-debris';debris.count=0;debris.frustumCulled=false;
  {const g=debris.geometry,n=g.attributes.position.count;g.setAttribute('color',new T.BufferAttribute(new Float32Array(n*3).fill(.6),3));
    g.setAttribute('aKind',new T.BufferAttribute(new Float32Array(n).fill(3),1));}
  // The storm wall: a white ring band racing out from the fortress (additive, open cylinder).
  const wallMat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,uniforms:{clock:state.clock,fade:{value:0}},
    vertexShader:'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform float clock,fade;varying vec2 vU;${glsl}void main(){float n=tFbm(vec2(vU.x*40.,vU.y*3.-clock*2.));
      float a=(1.-vU.y)*(.35+.65*n)*fade*.55;if(a<.004)discard;gl_FragColor=vec4(vec3(.88,.95,1.)*a,a);}`});
  const stormWall=new T.Mesh(new T.CylinderGeometry(1,1,1,64,1,true).translate(0,.5,0),wallMat);stormWall.name='camel-fx-storm-glow';stormWall.visible=false;stormWall.frustumCulled=false;
  // Hyperclova's green aegis: a hex-lattice dome over the safe ground (emerald, additive).
  const shieldMat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,uniforms:{clock:state.clock,power:{value:0}},
    vertexShader:'varying vec3 vP;varying vec3 vN;void main(){vP=position;vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform float clock,power;varying vec3 vP;varying vec3 vN;${glsl}void main(){
      vec2 q=vec2(atan(vP.x,vP.z)*14.,vP.y*.32);float hex=1.-smoothstep(.0,.08,min(abs(fract(q.x)-.5),abs(fract(q.y+floor(q.x)*.5)-.5))-.42);
      // S18-POLISH: read by its edge (the first cut's lattice filled the view with teal): a bright silhouette rim and a
      // base band where it meets the snow, the hex lattice only toward the rim, the face almost clear.
      float edge=1.-abs(vN.z),rim=pow(edge,3.5);float n=tNoise(q*vec2(1.,2.)+vec2(0.,clock*1.5));
      float band=1.-smoothstep(.0,3.5,vP.y);
      float a=(rim*.62+hex*.16*smoothstep(.45,.9,edge)+band*.45+n*.015)*power;if(a<.004)discard;gl_FragColor=vec4(mix(vec3(.06,.73,.5),vec3(.5,1.,.8),n*.4+rim*.3)*a,a);}`});
  const shield=new T.Mesh(new T.SphereGeometry(R.storm.radius,40,16,0,Math.PI*2,0,Math.PI/2),shieldMat);shield.name='camel-fx-shield-glow';shield.visible=false;shield.frustumCulled=false;
  group.add(groundMesh,dishMesh,boulderMesh,seracMesh,slabMesh,pylonMesh,cables,sky,range,motes,veils,pulse,beams,debris,dust,flames,drift,stormWall,shield);
  let closed=false;
  return {
    // BOSS-MECH-4: the C-02 GLB replaces the kit composite before the first frame (camel-kit buildCamel; the kit stays if it fails).
    async prepare(renderer){await Promise.all([prepareLlamaGear(),kit.ready]);renderer?.compile?.(group,null);},
    update(run){
      if(closed)return;
      claimScene();
      const t=run.combatComplete?run.flightTime??run.time:run.time,a=run.actor,s=run.camel;
      // The wind clock (horizontal snow drift) runs faster in the storm without a jump: integrated here.
      const dt=lastT==null?0:Math.min(.25,Math.max(0,t-lastT));lastT=t;state.clock.value=t;state.drift.value+=dt*(1+state.storm.value);
      const eye={x:a.x,y:a.y+a.center,z:a.z};
      sky.position.set(eye.x,eye.y,eye.z);range.position.set(eye.x,-30,eye.z);
      motes.material.uniforms.origin.value.set(eye.x,eye.y,eye.z);veils.material.uniforms.origin.value.set(eye.x,eye.y,eye.z);
      pulse.count=beams.count=debris.count=dust.count=flames.count=0;
      if(!s){return;}
      const f=s.f,D=deckTop(f),u=run.units.find(v=>v.id===camelId);
      state.trail.value=f.p;
      // The storm: the warning gathers the snow, the blast whitens everything for a moment.
      const st=stormState(run),since=s.storm?.firedAt!=null?t-s.storm.firedAt:99;
      const gather=st?.phase==='warn'?1-st.left/R.storm.lead:0;
      // S18-POLISH: the warning thickens the blizzard at once and keeps building (was 0..0.7 over the lead).
      state.storm.value=Math.max(st?.phase==='warn'?.45+.55*gather:0,since<2.5?1-since/2.5:0);
      state.frost.value=Math.max(st?.phase==='freeze'?.8:0,since<1.5?1-since/1.5:0);
      // The fortress pose (the same leg solver the hull collides with).
      const humps=['camel-hump-f','camel-hump-r'].map(id=>run.units.find(v=>v.id===id));
      const phase=u?.raidPhase??1,shutter=phase>=2||s.downAt!=null?Math.min(1,(t-(s.phase2At??t))/2):0;
      const guns=F.guns.map(g=>{const v=run.units.find(w=>w.id===g.id);return !v||v.hp>0&&!v.departed;});
      poseCamel(kit,f,legsOf(f),{shutter,hatch:f.coreOpen?Math.min(1,(f.coreRise??0)/F.core.rise):0,coreRise:s.downAt!=null?0:f.coreRise??0,guns,collapse:f.collapse??0});
      kit.state.clock.value=t;kit.state.frost.value=state.frost.value;
      const glow=kit.state.nodeGlow,idx=name=>kit.bones[name]&&Object.keys(kit.bones).indexOf(name);
      for(const id of ['fl','fr','rl','rr']){const broken=f.broken.has(id);glow[idx('C02_Leg_'+id.toUpperCase()+'_Shin')]=broken?.08:1;glow[idx('C02_Leg_'+id.toUpperCase()+'_Thigh')]=broken?.08:1;}
      ['F','R'].forEach((k,i)=>{const h=humps[i];glow[idx('C02_Hump_'+k)]=h&&h.hp<=0&&h.giantBroken?-1:phase>=2?1:.35;});
      const dead=s.downAt!=null;
      for(const name of ['C02_Body','C02_Neck','C02_Head','C02_Tail'])glow[idx(name)]=dead?Math.max(.08,1-(t-s.downAt)/2):1;
      glow[idx('C02_Core')]=1;
      // The core glow card (phase 3).
      const coreW=socketWorld(f,'core');
      // XR (first capture: 6.5 transparent layers and a whiteout with the cockpit 12 m off the core): a smaller, dimmer card.
      // S18-POLISH (5.5~8.1 layers 12 m off the core in the first capture): dimmer still, and fading as the eye closes in.
      const coreNear=T.MathUtils.smoothstep(Math.hypot(eye.x-coreW.x,eye.y-coreW.y,eye.z-coreW.z),10,40);
      kit.coreGlow.material.opacity=f.coreOpen&&!dead?Math.min(1,(f.coreRise??0)/F.core.rise)*(.3+.08*Math.sin(t*5))*(.45+.55*coreNear):0;
      kit.coreGlow.position.set(0,coreW.y+1,-F.core.along);
      // C-02 attacks: the warned ring (danger red) during the tell, then the travelling ring (frost white with a red edge).
      const atk=u?.camelAttack;
      if(atk){
        const origins=atk.origins??(atk.origin?[atk.origin]:[]),spec=R[atk.kind];
        for(const o of origins){
          if(t<atk.at){const k=1-(atk.at-t)/spec.tell,beat=.65+.35*Math.cos(t*Math.PI*8);
            ringAt(pulse,o.x,o.y+.3,o.z,8+k*6,DANGER,beat);ringAt(pulse,o.x,o.y+.3,o.z,spec.reach??14,DANGER,.25*beat);}
          else if(atk.radius!=null){ringAt(pulse,o.x,o.y+.4,o.z,atk.radius,FROST,.9);ringAt(pulse,o.x,o.y+.45,o.z,atk.radius*1.015,DANGER,.55);
            ringAt(pulse,o.x,o.y+(spec.height??4),o.z,atk.radius*.99,FROST,.25);}
        }
      }
      // Hyperclova's shield (warning and the blast) and the storm wall.
      const sp=shieldPoint(run);
      shield.visible=Boolean(sp);
      if(sp){shield.position.set(sp.x,sp.y,sp.z);shieldMat.uniforms.power.value=st?.phase==='warn'?.7+.3*Math.sin(t*6):since<1.6?1:.6;
        ringAt(pulse,sp.x,sp.y+.3,sp.z,R.storm.radius,EMERALD,.8);}
      if(since<4){const r=60+since*240;stormWall.visible=true;stormWall.position.set(f.x,0,f.z);stormWall.scale.set(r,70*(1-since/4)+10,r);wallMat.uniforms.fade.value=1-since/4;}
      else stormWall.visible=false;
      // Llama's bombardment on the marked knee (amber rings, shell bursts), Mistral's decoy (the drawn flak fires at her).
      for(const v of run.units)if(v.markedUntil>t&&v.hp>0&&v.giantPart){const c={x:v.x,y:v.y+v.center,z:v.z};
        ringAt(pulse,c.x,c.y,c.z,11+Math.sin(t*4)*1.2,AMBER,.8,Math.PI/2,Math.atan2(eye.x-c.x,eye.z-c.z));
        if(Math.floor(t*3)%2===0)ringAt(pulse,c.x+(hash(Math.floor(t*3))-.5)*8,c.y+(hash(Math.floor(t*3)+1)-.5)*8,c.z,4+(t*3%1)*6,0xc98a52,.5*(1-(t*3%1)),Math.PI/2,Math.atan2(eye.x-c.x,eye.z-c.z));}   // S18-POLISH: Llama's shell bursts muted
      const m=run.units.find(v=>v.id===mistralId);
      if(s.drawn?.until>t&&m&&m.hp>0)F.guns.forEach((g,i)=>{if(Math.sign(g.across)!==s.drawn.side||!guns[i])return;const o=socketWorld(f,g.id);
        if(Math.floor(t*6+i)%3)link(beams,{x:o.x,y:o.y+3,z:o.z},{x:m.x+(hash(t+i)-.5)*10,y:m.y+m.center+(hash(t*2+i)-.5)*8,z:m.z},.35,RAPIER,.9);});
      const c=run.units.find(v=>v.id===clovaId);void c;
      // Effects from events: breaks, the fall, the freeze, the hatch.
      for(const e of s.effects??[]){
        const age=t-e.at;if(age>6||!e.pos)continue;
        if((e.type==='leg'||e.type==='hump')&&age<2.4){for(let k=0;k<3;k++)ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,4+age*(20+k*8),k?FROST:CYAN,1-age/2.4,Math.PI/2,Math.atan2(eye.x-e.pos.x,eye.z-e.pos.z));
          for(let i=0;i<10&&debris.count<64;i++){const ang=i*2.39996,v2=10+hash(i*3.3)*14;
            identity.position.set(e.pos.x+Math.cos(ang)*v2*age,e.pos.y+hash(i*7)*6+(8-9.8*age)*age,e.pos.z+Math.sin(ang)*v2*age);
            if(identity.position.y<0)identity.position.y=0;identity.rotation.set(age*3+i,i,age*2);const sz=1.5+hash(i*5.1)*3;identity.scale.set(sz,sz*.6,sz*.8);identity.updateMatrix();debris.setMatrixAt(debris.count++,identity.matrix);}}
        else if(e.type==='down'&&age<4)for(let k=0;k<2;k++)ringAt(pulse,f.x,1+k*.4,f.z,30+age*(40+k*26),k?FROST:CYAN,.5*Math.max(0,1-age/4));   // S18-POLISH: two faint rings (four bright bands read as a white frame)
        else if(e.type==='freeze'&&age<1.2)ringAt(pulse,eye.x,a.y+1,eye.z,3+age*14,FROST,1-age/1.2);
        else if(e.type==='hatch'&&age<2.5)ringAt(pulse,coreW.x,D+1,coreW.z,F.core.r+age*16,CYAN,1-age/2.5);
        else if(e.type==='reseal'&&age<2)ringAt(pulse,coreW.x,D+1,coreW.z,F.core.r+age*60,FROST,1-age/2);
      }
      // S18-POLISH: the fall reads (the first cut was an empty white frame from the deck): snow dust bursts out from under
      // the hull and the feet and climbs past the deck edges, smoke and cryo steam pour from the broken domes and the core
      // and keep drifting on the wind over the wreck (finale cut 05), flames lick the dome bases for a while, sparks and
      // armour and ice chunks fly in the first seconds. Warm colours stay small; red stays the danger colour.
      drift.visible=false;
      if(dead){
        const age=t-s.downAt;
        if(age<8){const c=toWorld(f,Math.max(F.hull.rear+32,Math.min(F.hull.front-32,toLocal(f,a).along)),0);
          drift.visible=true;drift.position.set(c.x,D+.6,c.z);drift.rotation.set(0,-f.yaw,0);driftMat.uniforms.fade.value=Math.min(1,age/.4)*(1-T.MathUtils.smoothstep(age,5,8));}
        if(age<11){
          const climb=1-Math.exp(-age*.8),grow=1-Math.exp(-age*.7),fadeIn=Math.min(1,age/.3),fadeOut=1-T.MathUtils.smoothstep(age,6,11);
          for(let k=0;k<30;k++){
            const u=k/30,per=2*(118+42),q=u*per;let along,across;
            if(q<118){along=-60+q;across=-23;}else if(q<160){along=58;across=-23+(q-118);}else if(q<278){along=58-(q-160);across=23;}else{along=-60;across=23-(q-278);}
            const out=6+grow*30+hash(k*3.7)*8,oa=along+(along>50?out:along<-55?-out:0)*.6,ox=across+Math.sign(across)*out;
            const p=toWorld(f,oa+(hash(k)-.5)*10,ox);
            cardAt(dust,p.x,6+climb*(26+hash(k*5.1)*18),p.z,18+grow*24+hash(k*1.9)*8,hash(k*8.3)>.5?0xe6edf5:0xc8d3e0,.85*fadeIn*fadeOut);
          }
          // The deck itself shudders: snow and frost burst off the plating in staggered puffs (what a pilot standing on the
          // deck sees at its feet), with ice chunks bouncing (debris below).
          if(age<5)for(let k=0;k<16;k++){const at=age-hash(k*4.7)*.9;if(at<=0)continue;
            const p=toWorld(f,-54+hash(k*1.7)*108,(hash(k*3.1)-.5)*36);
            cardAt(dust,p.x,D+1.5+at*3.2,p.z,5+at*3.5+hash(k)*3,hash(k*6.1)>.5?0xc9d5e3:0xaebdd0,.68*Math.min(1,at/.2)*(1-T.MathUtils.smoothstep(at,2.4,4.2)));}
          // A pilot riding the deck down sees the plating ahead burst: puffs 16~34 m round the pilot, kept on the deck.
          if(age<5&&onDeck(f,a,0)&&a.y>D-3&&a.y<D+25){const me=toLocal(f,a);
            const onDeckAt=(al,ac)=>toWorld(f,Math.max(F.hull.rear+3,Math.min(F.hull.front-3,al)),Math.max(-F.hull.half+2,Math.min(F.hull.half-2,ac)));
            for(let k=0;k<12;k++){const at=age-hash(k*2.3+50)*.7;if(at<=0)continue;const ang=k/12*Math.PI*2+hash(k+50)*.5,rr=10+hash(k*1.9+50)*16;
              const p=onDeckAt(me.along+Math.cos(ang)*rr,me.across+Math.sin(ang)*rr);
              cardAt(dust,p.x,D+1.5+at*2.6,p.z,5+at*2.8,k%2?0xc4d0de:0xa9b8cb,.72*Math.min(1,at/.2)*(1-T.MathUtils.smoothstep(at,2.4,4.2)));}
            // Ice and armour chunks hopping over the plating round the pilot (opaque: no overdraw).
            if(age<3.5)for(let k=0;k<12&&debris.count<64;k++){const ang=k/12*Math.PI*2+hash(k*3.3+70),rr=6+hash(k*1.3+70)*14,at=age*(1.2+hash(k+70)*.6);
              const p=onDeckAt(me.along+Math.cos(ang)*(rr+at*3),me.across+Math.sin(ang)*(rr+at*3)),hop=Math.abs(Math.sin(at*2.2+hash(k*5+70)*3))*(3.2+hash(k*7+70)*3)*Math.exp(-at*.5);
              const sz=.9+hash(k*9.1+70)*1.8;identity.position.set(p.x,D+sz*.4+hop,p.z);identity.rotation.set(at*3+k,k*1.7,at*2.3);identity.scale.set(sz,sz*.6,sz*.85);identity.updateMatrix();debris.setMatrixAt(debris.count++,identity.matrix);}}
          // Snow shaken off the hull: spray sliding over the deck rims and spilling down the flanks.
          if(age<6)for(let k=0;k<12;k++){const along=-56+k*10.2+(hash(k*2.9)-.5)*4,sd=k%2?1:-1,slide=Math.min(1,age/2.2);
            const p=toWorld(f,along,sd*(19+slide*9));cardAt(dust,p.x,D+2-slide*slide*16,p.z,7+age*3,0xd3dde9,.7*Math.min(1,age/.25)*(1-age/6));}
        }
        // Smoke from the two dome stumps (dark) and steam from the core well (cryo white), a slow conveyor of puffs.
        const sources=[[F.humps[0].along,0x2c3038,.55],[F.humps[1].along,0x353a43,.5],[F.core.along,0xc9d8e6,.42]];
        sources.forEach(([along,col,peak],j)=>{
          const base=toWorld(f,along,0);
          for(let k=0;k<6;k++){
            const life=((t*.11+k/6+j*.37)%1),lift=life*58,size=7+life*20;
            const fade=T.MathUtils.smoothstep(life,0,.12)*(1-T.MathUtils.smoothstep(life,.6,1))*Math.min(1,age/1.2);
            cardAt(dust,base.x+.86*life*life*40+(hash(k+j*7)-.5)*4,D+4+lift,base.z+.5*life*life*40,size,col,peak*fade*(age<30?1:Math.max(.35,1-(age-30)/40)));
          }
          if(j<2&&age<16){const e=Math.max(0,1-age/16);for(let k=0;k<3;k++)cardAt(flames,base.x+(hash(k*4.1+j)-.5)*10,D+3+hash(k*2.3)*3,base.z+(hash(k*6.7+j)-.5)*10,
            (4+hash(k)*4)*(.9+.2*Math.sin(t*9+k*2)),k?0xb4581c:0xd98a3a,(.55+.25*Math.sin(t*13+k*3+j))*e);}
        });
        if(age<2.6){
          const k0=1-age/2.6;
          for(let i=0;i<14;i++){const ang=i*2.39996,el=.5+hash(i*3.1)*.9,v=22+hash(i*5.7)*26,o=toWorld(f,F.core.along+(hash(i)-.5)*20,(hash(i*1.3)-.5)*24);
            const a1={x:o.x+Math.cos(ang)*Math.cos(el)*v*age,y:D+2+Math.sin(el)*v*age-4.9*age*age,z:o.z+Math.sin(ang)*Math.cos(el)*v*age};
            const a0={x:a1.x-Math.cos(ang)*Math.cos(el)*3.5,y:a1.y-Math.sin(el)*3.5+9.8*age*.12,z:a1.z-Math.sin(ang)*Math.cos(el)*3.5};
            link(beams,a0,a1,.22,i%3?0xffc27a:0xfff1d6,k0);}
          for(let i=0;i<18&&debris.count<64;i++){const ang=i*2.39996+.7,v2=8+hash(i*3.3)*12,p=toWorld(f,(hash(i*1.1)-.5)*110,(hash(i*2.7)>.5?1:-1)*24);
            identity.position.set(p.x+Math.cos(ang)*v2*age,Math.max(0,D-6+hash(i*7)*8+(10-9.8*age)*age),p.z+Math.sin(ang)*v2*age);
            identity.rotation.set(age*2.2+i,i,age*1.7);const sz=1.6+hash(i*5.1)*3.2;identity.scale.set(sz,sz*.55,sz*.85);identity.updateMatrix();debris.setMatrixAt(debris.count++,identity.matrix);}
        }
      }
      if(s.coreAt!=null&&f.coreOpen&&!dead)link(beams,{x:coreW.x,y:coreW.y+8,z:coreW.z},{x:coreW.x,y:coreW.y+140,z:coreW.z},.8+.8*coreNear,CYAN,(.26+.12*Math.sin(t*4))*(.5+.5*coreNear));
      for(const mm of [pulse,beams,debris,dust,flames]){mm.instanceMatrix.needsUpdate=true;if(mm.instanceColor)mm.instanceColor.needsUpdate=true;}
      dust.geometry.attributes.aFade.needsUpdate=true;flames.geometry.attributes.aFade.needsUpdate=true;
    },
    dispose(){
      closed=true;
      group.traverse(o=>{if(o.isMesh||o.isPoints||o.isSprite){o.geometry?.dispose();for(const mt of [o.material].flat()){mt?.map?.dispose?.();mt?.dispose?.();}}});
      kit.mesh.skeleton?.dispose?.();
      group.removeFromParent();
      if(scene?.fog===fog)scene.fog=priorFog??null;
    },
  };
}
export const camelFieldNames={limits,toWorld};
