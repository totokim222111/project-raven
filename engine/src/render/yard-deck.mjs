import {airlight,marineLayer} from './airlight.mjs';
import {deckOpening,deckOpeningShader} from './deck-relief.mjs';
import {flightDeck} from './flight-deck.mjs';
import * as T from 'three';
import {shadowVertexHeader,shadowVertex,shadowFragment,tiled} from './lighting.mjs';
import {spillShader,spillUniforms} from './optics.mjs';
import {mirrorUniforms,wetArmor} from './deck-mirror.mjs';
import {harborUniforms,portLighting,portReflection} from './harbor-light.mjs';
import {surfaceFilter} from './surface-filter.mjs';

export const deckPlates=tiled('deck-plates');
const surface=new T.ShaderMaterial({
  lights:true,depthFunc:T.AlwaysDepth,
  uniforms:{...T.UniformsUtils.clone(T.UniformsLib.lights),marineLayer,...spillUniforms,...harborUniforms,...mirrorUniforms,
    deckOpening,deck:{value:deckPlates},filmMap:{value:tiled('quay-film')},flowClock:{value:0},
    yardFog:{value:new T.Color()},hasYardFog:{value:0}},
  vertexShader:[shadowVertexHeader,`
    attribute vec2 lane;
    attribute float pad;
    attribute float utility;
    varying vec3 P;
    varying vec2 road;
    varying float apron;varying float trunk;
    void main(){`,shadowVertex,`
      P=worldPosition.xyz;road=lane;apron=pad;trunk=utility;
      gl_Position=projectionMatrix*mvPosition;
    }`].join('\n'),
  fragmentShader:[shadowFragment,spillShader,portLighting,portReflection,wetArmor,airlight,surfaceFilter,deckOpeningShader,`
    uniform sampler2D deck,filmMap;uniform float flowClock,hasYardFog;uniform vec3 yardFog;
    varying vec3 P;
    varying vec2 road;
    varying float apron;varying float trunk;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 p){
      vec2 i=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
    }
    float band(float d,float w){return paintBand(d,w);}
    void main(){
      vec2 p=P.xz;
      if(insideDeckOpening(p))discard;
      float distanceToEdge=abs(road.x);
      float mainroad=1.-smoothstep(.99,1.005,distanceToEdge);
      vec3 concrete=mix(vec3(.153,.172,.189),vec3(.163,.176,.192),apron);
      vec3 asphalt=mix(vec3(.062,.078,.103),vec3(.12,.14,.15),apron);
      vec3 base=mix(concrete,asphalt,mainroad);
      vec2 slabs=(p+vec2(3.,2.))/vec2(7.,9.)-.5,foot=fwidth(slabs);
      vec2 grid=abs(fract(slabs+.5)-.5)*vec2(7.,9.);
      float seam=max(paintPulse(slabs.x,.126/7.,foot.x),paintPulse(slabs.y,.148/9.,foot.y));
      float bevel=max(paintPulse(slabs.x,.312/7.,foot.x)-paintPulse(slabs.x,.196/7.,foot.x),
                      paintPulse(slabs.y,.342/9.,foot.y)-paintPulse(slabs.y,.218/9.,foot.y));
      float tile=mix(hash(floor(slabs+1.)),.5,smoothstep(.18,.9,max(foot.x,foot.y)));
      float grit=noise(p*1.55)*.045+noise(p*.115)*.12+noise(p*.032)*.11;
      vec3 paint=texture2D(deck,p/12.8).rgb;
      float rough=dot(paint,vec3(.22,.6,.18));
      base*=clamp((rough-.37)*2.26+.75,.20,1.46)*(.76+tile*.11+grit);
      base=mix(base,base*.35,seam);
      base+=bevel*vec3(.095,.106,.117)*(.69+.28*rough);
      float white=band(distanceToEdge-.957,.014)+band(distanceToEdge-.887,.008);
      float center=band(road.x,.008)*paintPulse(road.y/14.-.73,.54);
      float wear=.80+.16*rough;
      base=mix(base,vec3(.87,.85,.73),clamp(white+center,0.,1.)*wear);
      float arrow=paintPulse((road.y+distanceToEdge*7.)/164.,.50/164.)*(1.-smoothstep(.55,.62,distanceToEdge));
      base=mix(base,vec3(.86,.56,.19),arrow*.71);
      float trench=band(distanceToEdge-1.093,.029),slat=paintPulse(road.y*.86-.735,.53);
      base=mix(base,mix(vec3(.055,.092,.11),vec3(.19,.24,.24),slat),trench);
      float stripe=band(distanceToEdge-1.18,.027)*paintPulse(road.y*.33+distanceToEdge*5.-.73,.54);
      base=mix(base,vec3(.79,.43,.115),stripe*.88);
      float rail=0.,lip=0.;
      if(trunk<.5 && distanceToEdge>.67 && distanceToEdge<1.28){
        // Embedded crane rails. Both rolled edges, tie plates and bolt heads sit below the wheel line.
        float phase=road.y/4.5,bed=band(distanceToEdge-.783,.049);
        float shoe=bed*paintPulse(phase-.51,.22);
        rail=band(distanceToEdge-.783,.014);
        lip=band(distanceToEdge-.774,.0042);
        base=mix(base,vec3(.023,.030,.04),bed*.88);
        base=mix(base,vec3(.192,.175,.146),shoe*.84);
        base=mix(base,vec3(.27,.29,.30),rail*.88);
        base+=lip*vec3(.24,.25,.26)*wear;
        float bolt=band(abs(distanceToEdge-.783)-.033,.005)*paintPulse(phase-.50,.054);
        base=mix(base,vec3(.45,.40,.33),bolt);
        float bars=paintPulse(road.y*.49+road.x*7.2-.735,.53)*band(distanceToEdge-1.02,.036);
        base=mix(base,vec3(.92,.51,.11),bars*paintPulse(road.y/23.-.865,.27)*.88);
      }
      if(trunk>.5&&distanceToEdge<1.){
        float tie=paintPulse(road.y/3.7-.5,.17);
        float rails=band(distanceToEdge-.59,.065);
        if(trunk<1.5){
          float barrel=clamp(1.-abs(distanceToEdge-.43)*2.6,0.,1.);
          vec3 pipe=mix(vec3(.18,.067,.025),vec3(.78,.41,.15),barrel);
          pipe+=vec3(.22,.18,.13)*band(distanceToEdge-.52,.052);
          base=mix(pipe,vec3(.24,.27,.25),tie*.84);
        }else if(trunk<2.5){
          base=mix(vec3(.048,.12,.146),vec3(.22,.65,.67),rails);
          base=mix(base,vec3(.37,.44,.43),tie*.87);
        }else{
          base=mix(vec3(.12,.12,.12),vec3(.36,.27,.21),tie);
          base=mix(base,vec3(.68,.66,.57),rails);
        }
        base*=.78+.26*rough;
      }
      vec3 coat=texture2D(filmMap,p/vec2(29.,35.)).rgb;
      float pond=texture2D(filmMap,p.yx/vec2(87.,73.)+vec2(.17,.63)).r;
      float trackBed=(1.-smoothstep(.06,.25,abs(distanceToEdge-.52)))*.083;
      float level=coat.r*.70+pond*.30+trackBed+.031*seam;
      float jointWell=1.-smoothstep(.09,.72,min(grid.x,grid.y));
      float centrePlate=mainroad*(1.-smoothstep(.24,.72,distanceToEdge));
      float threshold=.663-.023*mainroad-.083*jointWell+.057*centrePlate+(tile-.5)*.045;
      float wet=smoothstep(threshold-.043,threshold+.073,level)*(.63+mainroad*.33)*(1.-.17*centrePlate);
      float meniscus=1.-smoothstep(.005,.028,abs(level-threshold-.012));
      base*=1.-.26*wet;
      if(trunk<.5 && apron<.5 && distanceToEdge>2.8){
        float beds=noise(p*.009+noise(p*.035)*.8);
        vec3 bank=mix(vec3(.22,.26,.255),vec3(.37,.29,.215),smoothstep(-1200.,4800.,-p.y));
        vec3 gravel=bank*(.62+.43*beds+.22*noise(p*.24)+.12*noise(p*1.65));
        float fault=abs(fract(p.x*.032+p.y*.022+2.3*beds)-.5);
        base=mix(gravel,gravel*.75,(1.-smoothstep(.006,.045,fault))*.58);
        wet*=.43;
      }
      if(trunk>3.5 && trunk<4.5){
        float swell=sin(p.y*.47+p.x*.13+flowClock*1.4+1.9*noise(p*.16));
        float ripples=smoothstep(.69,.95,swell)*smoothstep(.30,.73,noise(p*.28));
        base=mix(vec3(.045,.16,.18),vec3(.12,.34,.33),noise(p*.042))+ripples*vec3(.10,.15,.14);
        wet=.88;
      }else if(trunk>4.5){
        vec3 soil=trunk<5.5?vec3(.26,.25,.23):vec3(.31,.22,.17);
        float veins=abs(fract((p.x+p.y*.57)*.14+noise(p*.09))-.5);
        base=soil*(.64+.48*noise(p*.28)+.15*noise(p*1.9));
        base*=.71+.29*smoothstep(.018,.13,veins);wet*=.34;
      }
      base*=mix(vec3(.43,.57,.69),vec3(1.12,1.02,.87),getShadowMask());
      vec3 V=normalize(cameraPosition-P),sun=normalize(vec3(-.69,.81,-.55));
      float nearFilm=1.-smoothstep(108.,228.,length(cameraPosition-P));
      float ripple=trunk>3.5&&trunk<4.5?.014*sin(p.x*.83+p.y*1.27+flowClock*1.71):0.;
      vec3 filmN=normalize(vec3((coat.g-.5)*.102+(coat.b-.19)*.027+ripple,1.,(rough-.46)*.045-ripple));
      vec3 ray=reflect(-V,filmN);
      if(wet*nearFilm>.025){
        vec3 reflected=harborReflection(P+vec3(0.,.16,0.),ray);
        reflected=reflectedArmor(P,ray,reflected,filmN.xz);
        float fresnel=.28+.69*pow(1.-abs(dot(V,filmN)),1.70);
        base=mix(base*.89,reflected,wet*fresnel*nearFilm*(1.-.57*white)*.79);
        vec3 glint=vec3(0.);
        for(int i=0;i<3;i++){
          vec3 delta=portLamp[i].xyz-P;
          glint+=portColor[i]*(waterLight(ray,delta,portLamp[i].w,.063)*.65+
                   waterLight(ray,delta,portLamp[i].w,.12)*.10);
        }
        for(int i=0;i<2;i++)glint+=pulseColor[i]*waterLight(ray,pulsePosition[i].xyz-P,pulsePosition[i].w,.105);
        base+=glint*wet*nearFilm*(.85+fresnel)*(.74+.46*coat.g);
        base+=meniscus*nearFilm*min(vec3(.2),reflected*.19);
      }
      float sheen=pow(max(0.,dot(sun,ray)),23.);
      base+=wet*(pow(1.-abs(V.y),4.)*vec3(.045,.072,.11)+sheen*vec3(.97,.54,.21));
      base+=rail*nearFilm*(.08+lip*.42)*vec3(.53,.58,.66);
      if(nearFilm>.01)base+=harborSpill(P,filmN,V,base+.05,.075*wet)*nearFilm*.46;
      base+=reflectedPulse(P,vec3(0,1,0),V,base+.07,.12+wet*.40);
      float fog=fogDepth(cameraPosition,P,.00115,34.);
      vec3 distant=mix(mix(vec3(.36,.44,.46),seaScatter(-V),marineLayer),yardFog,hasYardFog);
      float oxidePlate=step(.53,hash(floor(p/vec2(7.,9.))));
      vec3 obsidian=mix(vec3(.005,.007,.011),vec3(.011,.016,.023),rough);
      base=mix(base,mix(base*vec3(.48,.57,.71),obsidian,oxidePlate*.99*(1.-.8*white)),hasYardFog);
      gl_FragColor=vec4(mix(base,distant,min(.987,fog)),1.);
    `, '#include <colorspace_fragment>','}'].join('\n'),
});
function mesh(root,name,geometry,lane,pad,order,utility=0){
  const count=geometry.getAttribute('position').count;
  geometry.setAttribute('lane',new T.Float32BufferAttribute(lane||Array.from({length:count},()=>[3,0]).flat(),2));
  geometry.setAttribute('pad',new T.Float32BufferAttribute(new Float32Array(count).fill(pad),1));
  geometry.setAttribute('utility',new T.Float32BufferAttribute(new Float32Array(count).fill(utility),1));
  const piece=new T.Mesh(geometry,surface);
  // Render these parallel surfaces from bottom to top before the opaque world.
  piece.name=name;piece.renderOrder=order;piece.receiveShadow=true;
  root.add(piece);
}
function roadMesh(points,width,height){
  const positions=[],uv=[],indices=[];
  let length=0;
  const normals=points.slice(1).map(([x,z],i)=>{
    const dx=x-points[i][0],dz=z-points[i][1],d=Math.hypot(dx,dz);
    return [-dz/d,dx/d,d];
  });
  for(const [i,[x,z]] of points.entries()){
    const a=normals[Math.max(0,i-1)],b=normals[Math.min(normals.length-1,i)];
    const m=width*.65/(1+a[0]*b[0]+a[1]*b[1]);
    if(i)length+=a[2];
    for(const side of [-1,1]){
      positions.push(x+side*(a[0]+b[0])*m,height,z+side*(a[1]+b[1])*m);
      uv.push(side*1.30,length);
    }
    if(i){const j=i*2;indices.push(j-2,j-1,j,j,j-1,j+1);}
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();geometry.computeBoundingSphere();
  return {geometry,lane:uv};
}

export function addDeck(root,stage,panorama){
  harborUniforms.portSky.value=panorama;
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  root.userData.updateWater=run=>{
    const cut=stage.deckCut;
    deckOpening.value.set(...(cut?[cut.left,cut.right,cut.far,cut.near]:[0,0,0,0]));
    surface.uniforms.flowClock.value=motion.matches?0:run.time;
    surface.uniforms.hasYardFog.value=Number(!!stage.ravenLook);
    if(stage.ravenLook)surface.uniforms.yardFog.value.setHex(stage.ravenLook.fog);
  };
  const horizon=Math.max(2800,2*Math.hypot(stage.limits.x,stage.limits.z));
  if(stage.ravenLook&&stage.deckCut){
    const {left,right,far,near,depth}=stage.deckCut;
    const x=stage.limits.x+horizon,z=stage.limits.z+horizon,positions=[];
    for(const [l,r,f,n,y] of [[-x,x,-z,far,0],[-x,x,near,z,0],[-x,left,far,near,0],
      [right,x,far,near,0],[left,right,far,near,depth]]){
      positions.push(l,y,f,l,y,n,r,y,f,r,y,f,l,y,n,r,y,n);
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    const deck=new T.Mesh(geometry,new T.MeshBasicMaterial({color:stage.ravenLook.ground}));
    deck.name='quay-flight-deck';deck.renderOrder=-10;root.add(deck);
    return;
  }
  const floor=new T.PlaneGeometry(2*(stage.limits.x+horizon),2*(stage.limits.z+horizon));
  floor.rotateX(-Math.PI/2);
  mesh(root,'yard-apron',floor,null,0,-10);
  const sheds=(stage.structures||[]).filter(s=>s.kind.startsWith('port-')&&(!stage.sceneryFilter||stage.sceneryFilter(s)));
  if(stage.harbor&&sheds.length){
    // The first quay is paved up to the existing sheds. Authored water and adjoining platforms sit above it.
    const west=Math.min(...sheds.map(s=>s.x-s.w*.5))-16,east=Math.max(...sheds.map(s=>s.x+s.w*.5))+12;
    const north=Math.min(...sheds.map(s=>s.z-s.d*.5))-12,south=Math.max(stage.start.z+52,...sheds.map(s=>s.z+s.d*.5));
    const corners=[[west+17,north],[east-21,north],[east,north+20],[east,south-12],[east-9,south],
      [west+12,south],[west,south-17],[west,north+25]];
    const slab=new T.ShapeGeometry(new T.Shape(corners.map(([x,z])=>new T.Vector2(x,-z))));
    slab.rotateX(-Math.PI/2);slab.translate(0,.007,0);mesh(root,'quarantine-loading-apron',slab,null,1,-9.7);
  }
  const materials={platform:0,water:4,scree:5,silt:6};
  for(const pad of (stage.features||[]).filter(f=>Object.hasOwn(materials,f.kind))){
    const points=pad.polygon.map(([x,z])=>new T.Vector2(x,-z));
    const shape=new T.Shape(points),geo=new T.ShapeGeometry(shape);
    const type=materials[pad.kind];
    geo.rotateX(-Math.PI/2);geo.translate(0,type ? .012 : .025,0);
    mesh(root,pad.name,geo,null,type ? 0 : 1,type ? -9.5 : -9,type);
  }
  for(const branch of stage.field?.serviceRoads||[]){
    const {geometry,lane}=roadMesh(branch.points,branch.width,.040);
    mesh(root,branch.name,geometry,lane,.65,-8);
  }
  const utilityKind={pipe:1,fiber:2,rail:3};
  for(const trunk of stage.field?.utilityTrunks||[]){
    const {geometry,lane}=roadMesh(trunk.points,trunk.width,.049);
    mesh(root,trunk.name,geometry,lane,0,-8,utilityKind[trunk.kind]);
  }
  const route=stage.field?.road;
  if(route){
    const {geometry,lane}=roadMesh(route.points,route.width,.065);
    mesh(root,'painted-route',geometry,lane,0,-7);
  }
  const pieces=root.children.filter(m=>m.material===surface);
  let merged=null,active=false;
  root.userData.setFlightDeck=enabled=>{
    if(enabled===active)return;
    active=enabled;
    if(enabled){
      root.updateWorldMatrix(true,true);
      merged??=flightDeck(pieces,surface.uniforms);
      for(const m of pieces)root.remove(m);
      root.add(merged);
    }else{
      root.remove(merged);for(const m of pieces)root.add(m);
    }
  };
}
