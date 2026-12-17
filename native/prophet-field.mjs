// S15 chapter 15 field: the polar server farm and the white snowfield basin under a pale overcast polar sky (원안 2.2 /
// key art / briefing art).
// Zone A: a glacial valley of blue-white ice cliffs; two rows of snow-buried server halls (dark composite cladding, frost,
// cooling vent ribs, cyan and amber status strips, roof cooling fin arrays), five colossal frost-covered cooling
// monoliths, iced lattice transmission towers with sagging cables, three polar observation beacons, plowed service lanes.
// Zone B: the white snowfield basin: wind-carved sastrugi with blue hollows and the faint cyan prediction grid
// (원안 '바닥에 투사되는 서늘한 기하학 예측 격자'), six glacier boulders, three half-ruined concrete cooling towers, the cliff
// ring; JEPA over it (jepa-kit.mjs); the warned strikes reuse the EM impact ring (turret-warnings.mjs impactInner).
// Zone C: the glacier canyon (layered blue ice walls, an exposed ice floor, seracs), the evacuation shelf and its flare.
// S2 rules: seams and fake bevels, material-specific gloss (ice, frosted composite, galvanized steel, concrete, snow), wear.
// Dynamic lights 0 (emissive and additive only), no post effect, no new HUD element; red is danger: the warned strikes and
// the lattice warning draw it; the prediction grid is cyan and JEPA's error flash amber. Every solid is drawn from the layout
// numbers (prophet-layout.mjs); turned and round pieces give their colliders to the extractor (tools/solids_extract.mjs).
import * as T from 'three';
import {mergeGeometries} from '../vendor/three-addons/utils/BufferGeometryUtils.js';
import {impactInner} from '../render/turret-warnings.mjs';
import {center} from '../engine/space.mjs';
import {clockOf,jepaId,onLine,prophetRules,eyeOf} from './prophet-combat.mjs';
import {jepaRules,prepareJepaKit} from './jepa-kit.mjs';
import {basin,basinAt,beacons,boulders,canyon,canyonAt,canyonCliffs,canyonX,exitShelf,farmAt,farmGate,groundHeight,halls,limits,monoliths,point,pylons,
  ringCliffs,seracWall,seracs,station,towers,valleyCliffs} from './prophet-layout.mjs';

const identity=new T.Object3D();
const hash=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
const f1=v=>Number(v).toFixed(1);
const keyDir=new T.Vector3(.52,.34,-.78).normalize();
const KEY=`vec3(${keyDir.x.toFixed(4)},${keyDir.y.toFixed(4)},${keyDir.z.toFixed(4)})`;
const BASIN=`vec2(${f1(basin.x)},${f1(basin.z)})`;
const TOWERS=towers.map(t=>`vec3(${f1(t.x)},${f1(t.z)},${f1(t.ground)})`);
const glsl=`
float ppHash(vec2 p){p=mod(p,289.);vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float ppNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(ppHash(i),ppHash(i+vec2(1,0)),f.x),mix(ppHash(i+vec2(0,1)),ppHash(i+vec2(1,1)),f.x),f.y);}
float ppFbm(vec2 p){return ppNoise(p)*.55+ppNoise(p*2.13+7.)*.3+ppNoise(p*4.7+3.)*.15;}
float ppEdge(float u,float span){float f=fract(u/span);return min(f,1.-f)*span;}
// The overcast polar sky a glossy surface sees: pale grey-blue zenith, a bright milky horizon, a soft key glow.
vec3 ppSky(vec3 r){
  float up=clamp(r.y,-1.,1.);
  vec3 c=mix(vec3(.80,.86,.91),vec3(.55,.66,.78),smoothstep(.0,.7,up));
  float s=max(dot(normalize(r),${KEY}),0.);
  c+=vec3(.20,.20,.18)*pow(s,8.);
  if(up<0.)c=mix(vec3(.80,.86,.91),vec3(.62,.70,.78),clamp(-up*2.,0.,1.));
  return c;
}
`;
function eyeClip(material,tag){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace(/void main\s*\(\s*\)\s*\{/,'$&\nif(gl_FragCoord.w>1.)discard;\n');
  };
  material.customProgramCacheKey=()=>key+'-prophet-'+tag;
  return material;
}
// --- the S2 surface --------------------------------------------------------------------------------------------------
// aKind: 0 server hall (frosted dark composite, vent ribs, status strips, snow cap), 1 glacier ice cliff (blue-white strata,
// cracks, snow ledges), 2 galvanized steel (pylons, masts, bases), 3 the ground (farm snow and service lanes, the basin
// sastrugi and the cyan prediction grid, the canyon's exposed ice), 4 weathered concrete (cooling towers), 5 ice rock
// (boulders, seracs), 6 frosted cooling monolith (fin ribs, cyan seam light). The red channel carries a per-object tone.
function surfaceMaterial(state){
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.8,metalness:.05});
  m.onBeforeCompile=shader=>{
    shader.uniforms.ppClock=state.clock;shader.uniforms.ppAwake=state.awake;shader.uniforms.ppEye=state.eye;
    shader.uniforms.ppError=state.error;
    // S15-POLISH: the ice cliff instances (kind 1, instanced, aIn = the world direction of the face toward the flight
    // space) are carved here: below the ceiling the face falls back 0~2.6 m (fracture ribs and hollows, never in front
    // of the collider box), above it up to 14 m, and the crest breaks into snow teeth and pinnacles (never under the
    // ceiling + 12 m). The lit normal follows the carving.
    shader.vertexShader='attribute float aKind;attribute vec2 aIn;varying float ppKind,ppCarveD;varying vec3 ppWorld;varying vec3 ppN;varying vec2 ppUv;\n'+glsl+`
float ppCarve(float al,float y){
  float rib=ppNoise(vec2(al/11.+ppNoise(vec2(y/60.,al/80.))*1.8,y/140.));
  float hol=ppFbm(vec2(al/34.,y/52.));
  float g=clamp((1.-rib)*2.+(1.-hol)*1.6-.9,0.,2.6);
  float over=clamp((y-${f1(limits.ceiling+4)})/24.,0.,1.);
  return mix(g,2.+(1.-ppFbm(vec2(al/16.,y/30.)))*12.,over);
}
`+
      shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        ppKind=aKind;ppUv=uv;ppCarveD=0.;
        #ifdef USE_INSTANCING
        vec3 ppNp=vec3(0.);float ppHasNp=0.;
        if(aKind>.5&&aKind<1.5&&dot(aIn,aIn)>.5){
          mat3 ppIM=mat3(modelMatrix)*mat3(instanceMatrix);
          vec3 wp=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
          vec3 nIn=vec3(aIn.x,0.,aIn.y),tg=vec3(aIn.y,0.,-aIn.x);
          float al=dot(wp,tg),g=ppCarve(al,wp.y),ga=(ppCarve(al+1.5,wp.y)-g)/1.5,gy=(ppCarve(al,wp.y+1.5)-g)/1.5;
          float dy=0.;
          if(position.y>.49)dy=max(${f1(limits.ceiling+12)}-wp.y,(ppFbm(vec2(al/22.,1.7))-.5)*46.+max(0.,ppNoise(vec2(al/7.5,3.1))-.62)*95.-6.);
          transformed+=inverse(ppIM)*(-nIn*g+vec3(0.,dy,0.));
          vec3 wn=normalize(ppIM*objectNormal);float sd=dot(wn,nIn);
          ppCarveD=clamp(g/2.6,0.,1.);
          if(abs(sd)>.5){ppNp=sign(sd)*normalize(nIn+tg*ga+vec3(0.,gy,0.));ppHasNp=1.;}
          else if(abs(wn.y)<.5){vec3 t2=normalize(cross(vec3(0.,1.,0.),wn));float a2=dot(wp,t2)+517.,g2=ppCarve(a2,min(wp.y,${f1(limits.ceiling)}));
            ppNp=normalize(wn+t2*(ppCarve(a2+1.5,min(wp.y,${f1(limits.ceiling)}))-g2)/1.5*.8);ppHasNp=1.;ppCarveD=g2/2.6*.6;}
        }
        #endif`)
        .replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
        vec4 ppW=vec4(transformed,1.);
        #ifdef USE_INSTANCING
        ppW=instanceMatrix*ppW;
        #endif
        ppWorld=(modelMatrix*ppW).xyz;
        mat3 ppM=mat3(modelMatrix);
        #ifdef USE_INSTANCING
        ppM=ppM*mat3(instanceMatrix);
        #endif
        ppN=normalize(ppM*objectNormal);
        #ifdef USE_INSTANCING
        if(ppHasNp>.5)ppN=ppNp;
        #endif`);
    shader.fragmentShader='uniform float ppClock,ppAwake,ppError;uniform vec3 ppEye;varying float ppKind,ppCarveD;varying vec3 ppWorld;varying vec3 ppN;varying vec2 ppUv;\nvec3 ppGlow;float ppRough,ppMetal;\n'+glsl+
      shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 w=ppWorld,n=normalize(ppN),an=abs(n);float kind=floor(ppKind+.5);float tone=diffuseColor.r;
      vec3 v=normalize(w-cameraPosition);float fres=pow(1.-clamp(dot(-v,n),0.,1.),3.);
      vec2 side=an.x>an.z?w.zy:w.xy;
      ppGlow=vec3(0.);ppRough=.8;ppMetal=.05;
      vec3 c=diffuseColor.rgb;
      vec2 q=min(ppUv,1.-ppUv);float bevel=1.-smoothstep(.004,.02,min(q.x,q.y));
      // Snow settles on every face that looks up.
      float cap=smoothstep(.55,.8,n.y);
      vec3 snow=vec3(.86,.90,.94)*(.92+.08*ppNoise(w.xz*.3));
      if(kind<.5){
        // Server hall: frosted dark composite panels, recessed seams, vertical cooling vent ribs, rime streaks running
        // down from the vents, cyan status strips and amber service lamps; a snow drift against the foot.
        // S15-POLISH (the first cut read as black boxes): frosted blue-grey composite panels (lighter, as the briefing art),
        // rime creeping up from the drifts and down from the roof, a snow cornice band under the roof edge with icicles,
        // louvre vent bays in a darker inset.
        float seam=1.-smoothstep(.0,.07,min(ppEdge(side.x,7.),ppEdge(side.y,5.)));
        c=mix(vec3(.34,.39,.45),vec3(.45,.50,.56),ppNoise(side*.09+tone*9.))*(1.-.3*seam);
        float bay=step(.62,ppHash(floor(side/vec2(14.,10.))+tone*3.));
        float rib=step(.5,fract(side.x/1.2))*step(fract(w.y/5.),.72)*step(.18,fract(w.y/5.));
        c=mix(c,vec3(.16,.19,.23),rib*(.35+.4*bay));
        float rime=smoothstep(.45,.9,ppFbm(vec2(side.x*.4,w.y*.05)))*(1.-smoothstep(4.,22.,w.y-${f1(0)}));
        c=mix(c,vec3(.80,.86,.92),clamp(rime*.65+smoothstep(.55,.95,ppNoise(side*.6))*.3,0.,.75));
        c+=bevel*vec3(.14,.16,.18);
        float strip=smoothstep(.465,.49,abs(fract(w.y/9.+tone*.3)-.5))*step(.6,ppHash(floor(side/vec2(18.,9.))+tone));
        ppGlow+=mix(vec3(.15,.75,1.),vec3(1.,.66,.25),step(.82,ppHash(floor(side/vec2(18.,9.))+3.)))*strip*.55;
        float wall=1.-smoothstep(.3,.6,an.y);
        float cornice=smoothstep(.955,.975,ppUv.y+.012*ppNoise(side*.4))*wall;
        float icicle=step(.55,ppHash(vec2(floor(side.x/.8),tone)))*step(ppUv.y,.96)*step(.955-.05*ppHash(vec2(floor(side.x/.8),3.)),ppUv.y)*wall;
        c=mix(c,snow,max(cornice,icicle*.8));
        c=mix(c,snow,cap);ppRough=mix(.62,.9,max(cap,cornice));ppMetal=mix(.25,.0,max(cap,cornice));
        c+=ppSky(reflect(v,n))*.10*fres;
      }else if(kind<1.5){
        // Glacier ice: horizontal strata of blue and white, vertical cracks, a deep blue in the shadows, snow ledges;
        // a glassy rim.
        // S15-POLISH (the first cut's evenly spaced 5~11 m columns read as stripes): the coordinate runs along the face,
        // so turned segments do not seam. Large faces of clear blue ice or old firn (100~250 m), warped strata of uneven
        // thickness with dust lines and white firn bands, wandering fractures at uneven spacing that slant and break off,
        // fine crackle, snow on the strata tops and on every up-facing bulge, a dirty foot; blue translucency glows in the
        // fractures and on grazing faces. Fine detail fades with distance (no moire).
        vec2 t2=normalize(vec2(n.z,-n.x)+vec2(1e-4,0.));float al=dot(w.xz,t2);vec2 q=vec2(al,w.y);
        float far=smoothstep(220.,900.,length(w-cameraPosition));
        float big=ppFbm(q*vec2(.0055,.0038)+tone*5.);
        float warp=ppFbm(q*vec2(.011,.018))*16.+ppNoise(q*vec2(.05,.03))*3.;
        float ly=(w.y+warp)/(13.+11.*ppNoise(vec2(al*.004,3.))),layer=fract(ly),lid=floor(ly);
        float lt=ppHash(vec2(lid,floor(al/110.)+tone*9.));
        vec3 deep=vec3(.05,.20,.38),mid=vec3(.20,.45,.66),pale=vec3(.55,.73,.86),firn=vec3(.80,.86,.92);
        // Vertical fluting: the carved hollows go deep blue, the ribs between them catch the light.
        float flute=ppCarveD;
        // Serac columns: uneven widths (8~40 m) with wandering edges, each its own shade (clear deep ice, blue, pale).
        float colU=al/(16.+14.*ppNoise(vec2(al*.003,7.)))+ppFbm(vec2(al*.015,w.y*.007))*2.2;
        float colId=floor(colU),colE=min(fract(colU),1.-fract(colU));
        float shade=ppHash(vec2(colId,tone*5.+3.));
        vec3 ic=mix(mid,deep,smoothstep(.15,.85,shade*.55+lt*.2+(1.-big)*.25+flute*.5));
        ic=mix(ic,pale,smoothstep(.55,.9,shade*.5+big*.35+lt*.25)*(1.-flute)*.7);
        ic*=.8+.2*smoothstep(.0,.08,colE)*(1.-far);
        // Close-range grain: mottled clear and milky ice (2~12 m), vertical meltwater runnels, frosted scratches.
        float near2=1.-smoothstep(60.,260.,length(w-cameraPosition));
        ic*=1.+(ppFbm(q*vec2(.09,.035)+tone*2.)-.5)*.5*near2;
        float runnel=smoothstep(.72,.95,ppNoise(vec2(al*.32,w.y*.01+ppNoise(q*.02))))*near2;
        ic=mix(ic,pale*1.05,runnel*.35);
        float milky=smoothstep(.55,.8,ppNoise(q*vec2(.05,.09)+7.))*near2;ic=mix(ic,vec3(.62,.75,.85),milky*.25);
        float dust=(1.-smoothstep(.0,.05,min(layer,1.-layer)))*step(.55,lt)*(1.-far*.8);
        ic=mix(ic,vec3(.24,.31,.38),dust*.45);
        float firnBand=smoothstep(.74,.86,ppNoise(vec2(lid*1.7,al*.008)))*smoothstep(.3,.45,layer)*(1.-smoothstep(.62,.8,layer));
        ic=mix(ic,firn,firnBand*.7);
        float firnFace=smoothstep(.64,.8,big);ic=mix(ic,firn*.97,firnFace*.5*(1.-flute));
        float cw=al/(13.+11.*ppNoise(vec2(w.y*.004,al*.003)))+ppFbm(vec2(w.y*.016,al*.02))*1.7;
        float crack=(1.-smoothstep(.0,.03+.03*far,abs(fract(cw)-.5)))*smoothstep(.4,.62,ppNoise(vec2(floor(cw)*3.1,w.y*.011)))*(1.-far*.6);
        float fine=(1.-smoothstep(.0,.05,abs(ppNoise(q*vec2(.07,.032))-.5)))*(1.-far);
        ic=mix(ic,vec3(.04,.15,.28),crack*.85);ic=mix(ic,vec3(.12,.27,.41),fine*.32);
        float ledge=smoothstep(.9,.98,layer)*smoothstep(.55,.75,ppNoise(vec2(al*.028,lid)))*(1.-flute);
        float bulge=smoothstep(.3,.6,n.y);
        float dirt=(1.-smoothstep(3.,24.,w.y+12.*ppNoise(q*.03)))*.4;ic=mix(ic,vec3(.33,.34,.36),dirt);
        c=mix(ic,snow,clamp(max(cap,max(ledge*.9,bulge*.8)),0.,1.));
        // The snow-loaded crest: the upper wall whitens toward the teeth (they read as a snow range against the sky).
        c=mix(c,snow*.97,smoothstep(${f1(limits.ceiling-40)},${f1(limits.ceiling+50)},w.y)*.55*(1.-flute*.7));
        float sss=(crack*.9+fine*.25+(1.-big)*.25+flute*.8)*(1.-cap)*(1.-firnBand)*(1.-firnFace*.7);
        ppGlow+=vec3(.04,.20,.40)*sss*(.45+.55*fres)+vec3(.03,.10,.18)*(1.-cap)*fres*.6;
        c+=ppSky(reflect(v,n))*.12*fres*(1.-cap);ppRough=mix(.34,.85,clamp(max(cap,max(ledge,max(firnBand,bulge))),0.,1.));ppMetal=.0;
      }else if(kind<2.5){
        // Galvanized steel with frost: dull zinc spangle, rivet seams, rime on the windward side, chipped edges.
        float seam=1.-smoothstep(.0,.05,min(ppEdge(side.x,2.2),ppEdge(side.y,1.6)));
        c=vec3(.42,.46,.50)*(1.-.3*seam)*(.85+.3*ppNoise(side*2.3));c+=bevel*vec3(.25);
        c=mix(c,vec3(.82,.87,.92),smoothstep(.55,.85,ppNoise(side*.8+tone*4.))*.6);
        c=mix(c,snow,cap);c+=ppSky(reflect(v,n))*.08*fres;ppRough=mix(.45,.9,cap);ppMetal=mix(.55,.0,cap);
      }else if(kind<3.5){
        float s=${f1(850)}-w.z;
        vec3 r=reflect(v,n);
        // Snow: wind-carved sastrugi (ripples across the wind), blue hollows, compacted crust, glints.
        // S15-POLISH (the first cut read as flat white): a drift height field lit by the key light through its slope
        // (long dunes 60~150 m, sastrugi ripples across the wind), blue shade on the lee faces and in the hollows, wind
        // streaks along the wind, compacted grey-blue crust, glossy ice plates with crackle, glints.
        vec2 wind=vec2(.86,.5);float along=dot(w.xz,wind),across=dot(w.xz,vec2(-wind.y,wind.x));
        float gfar=smoothstep(160.,700.,length(w-cameraPosition));
        #define PPDRIFT(p) (ppFbm(vec2(dot(p,wind)*.006,dot(p,vec2(-wind.y,wind.x))*.016))*13.+sin(dot(p,vec2(-wind.y,wind.x))*.5+ppNoise(p*.05)*6.)*.34*(1.-gfar))
        float h0=PPDRIFT(w.xz),hx=PPDRIFT(w.xz+vec2(1.5,0.)),hz=PPDRIFT(w.xz+vec2(0.,1.5));
        vec3 dn=normalize(vec3(-(hx-h0)/1.5,1.,-(hz-h0)/1.5));
        float lit=clamp(dot(dn,${KEY})*2.2-.25,0.,1.2);
        float hollow=smoothstep(.35,.75,ppFbm(w.xz*.011));
        c=mix(vec3(.91,.94,.97),vec3(.60,.71,.85),clamp(hollow*.6+(1.-lit)*.6,0.,1.));
        float streak=smoothstep(.55,.85,ppNoise(vec2(along*.012,across*.35)))*(1.-gfar*.7);
        c=mix(c,vec3(.97,.98,1.),streak*.35);
        float crust=smoothstep(.62,.82,ppFbm(w.xz*.035+3.));c=mix(c,vec3(.74,.80,.87),crust*.4);
        float plate=smoothstep(.69,.74,ppFbm(w.xz*.013+11.))*(.55+.45*ppNoise(w.xz*.05));
        float craze=(1.-smoothstep(.0,.03,abs(ppNoise(w.xz*.09)-.5)))*(1.-gfar);
        vec3 iceP=mix(vec3(.58,.68,.78),vec3(.34,.47,.60),craze*.8)*(.9+.1*lit);
        c=mix(c,iceP,plate*.75);
        float glint=step(.985,ppHash(floor(w.xz*3.)))*pow(max(dot(r,${KEY}),0.),6.)*(1.-gfar);
        ppGlow+=vec3(.9,.95,1.)*glint*.6+vec3(.03,.10,.18)*plate*fres;
        float rr=length(w.xz-${BASIN});
        if(s<${f1(basin.s-basin.r)}&&rr>${f1(basin.r)}){
          // Farm: two plowed service lanes and the alleys, buried cable trenches, tracks.
          float lane=1.-smoothstep(5.,7.,abs(abs(w.x)-22.));
          c=mix(c,vec3(.66,.70,.75),lane*.55);
          float trench=1.-smoothstep(.0,.35,abs(abs(w.x)-34.));c=mix(c,vec3(.38,.42,.47),trench*.5);
          float track=(1.-smoothstep(.0,.25,abs(abs(w.x-sin(s*.02)*3.)-1.4)))*lane;c=mix(c,vec3(.58,.62,.68),track*.4);
          ppGlow+=vec3(.15,.6,.9)*trench*.12*step(.6,fract(s/24.));
        }else if(rr<=${f1(basin.r+20)}){
          // Basin: the faint cyan prediction grid (27 m) and range rings round the centre; it brightens in the awakening
          // and flickers amber where JEPA's reading fails.
          vec2 g=(w.xz-${BASIN})/27.;vec2 f=abs(fract(g)-.5);
          float line=smoothstep(.475,.497,max(f.x,f.y));
          float ring=smoothstep(29.2,29.85,abs(fract(rr/60.)-.5)*60.);
          float near=1.-smoothstep(60.,200.,distance(w.xz,ppEye.xz));
          vec3 grid=vec3(.22,.74,.97);
          ppGlow+=grid*(line*.22+ring*.12)*(.45+.55*near)*(1.+ppAwake*1.4);
          ppGlow+=vec3(1.,.66,.25)*line*ppError*near*step(.5,fract(ppClock*7.+ppHash(floor(g))))*.8;
          // The awakening: white rings racing out from the pilot.
          float wave=fract(distance(w.xz,ppEye.xz)/36.-ppClock*1.1);
          ppGlow+=vec3(.75,.95,1.)*ppAwake*(1.-smoothstep(.0,.06,abs(wave-.5)-.44))*near*.5;
        }else{
          // Canyon: exposed glacier ice between snow drifts, long fractures.
          float ice=smoothstep(.45,.7,ppFbm(vec2(w.x*.03,s*.008)));
          c=mix(c,vec3(.48,.66,.80),ice*.65);
          float frac=1.-smoothstep(.0,.08,abs(ppNoise(vec2(w.x*.08,s*.02))-.5));c=mix(c,vec3(.22,.38,.54),frac*ice*.6);
          ppGlow+=vec3(.06,.16,.24)*ice*fres;
        }
        ppRough=mix(.82,.42,plate);ppMetal=.0;c+=ppSky(r)*(.05+.12*plate)*fres;
      }else if(kind<4.5){
        // Weathered concrete (cooling towers): form-work bands, rebar rust tears, ice streaks, a snow-dusted lip.
        // S15-POLISH (the first cut read as a plain grey cone): the shell coordinate runs round the tower (azimuth), so
        // the pattern wraps. Form-work lifts, dark water streaks running down from the lip, spalled patches that show the
        // rebar grid, the diagonal leg colonnade at the foot (dark gaps between the legs), frost and rime thickening up
        // the windward side, a blackened, broken rim; the inside of the shell is darker and frosted.
        vec3 tw=${TOWERS[0]};if(distance(w.xz,${TOWERS[1]}.xy)<distance(w.xz,tw.xy))tw=${TOWERS[1]};if(distance(w.xz,${TOWERS[2]}.xy)<distance(w.xz,tw.xy))tw=${TOWERS[2]};
        vec2 tc=w.xz-tw.xy;
        float az=atan(tc.x,tc.y),rad=length(tc),u2=az*rad;
        float yb=w.y-tw.z;
        float lift=1.-smoothstep(.0,.07,ppEdge(yb,2.1));
        c=mix(vec3(.50,.52,.54),vec3(.63,.64,.65),ppNoise(vec2(u2*.08,yb*.05)+tone*7.))*(1.-.16*lift);
        float stain=smoothstep(.5,.85,ppNoise(vec2(u2*.3,yb*.006)))*smoothstep(.15,.55,ppNoise(vec2(u2*.05,yb*.02)))*smoothstep(4.,30.,yb);
        c=mix(c,vec3(.27,.28,.30),stain*.7);
        float spall=smoothstep(.7,.78,ppFbm(vec2(u2*.06,yb*.06)+tone*3.));
        vec2 rb=abs(fract(vec2(u2,yb)/1.2)-.5);float bar=1.-smoothstep(.04,.1,min(rb.x,rb.y));
        c=mix(c,mix(vec3(.30,.29,.28),vec3(.42,.27,.18),bar),spall*.85);
        float legs=step(yb,9.)*(1.-smoothstep(.0,.08,abs(fract(u2/6.5+yb/13.)-.5)-.32))*(1.-smoothstep(.0,.08,abs(fract(u2/6.5-yb/13.)-.5)-.32));
        c=mix(c,vec3(.10,.11,.13),step(yb,9.)*(1.-legs)*.85);
        float rime=smoothstep(.45,.85,ppFbm(vec2(u2*.15,yb*.05)))*smoothstep(10.,60.,yb);
        c=mix(c,vec3(.82,.88,.93),rime*.5);
        float inside=step(dot(n.xz,tc),0.);c=mix(c,c*.55+vec3(.06,.09,.13),inside*.6);
        c+=bevel*vec3(.08);c=mix(c,snow,cap);ppRough=mix(.9,.6,rime);ppMetal=.0;
      }else if(kind<5.5){
        // Ice rock: dark basalt cores wrapped in translucent blue ice, frost rime, snow caps.
        float rock=smoothstep(.38,.6,ppFbm(w.xz*.07+w.y*.06+tone*3.));
        c=mix(vec3(.30,.52,.68),vec3(.13,.14,.16),rock);
        float vein=1.-smoothstep(.0,.05,abs(ppNoise(side*.25+w.y*.1)-.5));c=mix(c,vec3(.62,.80,.92),vein*.5*(1.-rock));
        c=mix(c,vec3(.82,.88,.93),smoothstep(.6,.85,ppNoise(side*.5))*.4);
        c=mix(c,snow,cap);ppGlow+=vec3(.08,.2,.3)*(1.-rock)*fres*.8;c+=ppSky(reflect(v,n))*.14*fres*(1.-rock);
        ppRough=mix(.3,.85,max(rock,cap));
      }else{
        // Cooling monolith: tall frosted fin ribs on dark steel, cyan seam light, rime at the top edge.
        float fin=step(.5,fract(side.x/1.6));
        // S15-POLISH: lighter frosted steel (the first cut read as a black slab), rime thick toward the top and the foot.
        c=mix(vec3(.30,.35,.41),vec3(.60,.66,.72),fin);
        float frost=smoothstep(.35,.8,ppFbm(vec2(side.x*.3,w.y*.06)))*(.6+.4*smoothstep(.3,.9,ppUv.y))+(1.-smoothstep(.0,.12,ppUv.y))*.5;c=mix(c,vec3(.84,.89,.94),clamp(frost,0.,1.)*.6);
        float seam=1.-smoothstep(.0,.15,ppEdge(w.y,12.));
        ppGlow+=vec3(.2,.78,1.)*seam*(1.-fin)*.8;
        c+=bevel*vec3(.2);c=mix(c,snow,cap);c+=ppSky(reflect(v,n))*.12*fres;ppRough=mix(.4,.9,cap);ppMetal=mix(.45,.0,cap);
      }
      diffuseColor.rgb=c;`)
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nif(ppKind>.5&&ppKind<1.5)normal=normalize((viewMatrix*vec4(normalize(ppN),0.)).xyz);')
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=ppGlow;')
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(ppRough,.05,1.);')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=clamp(ppMetal,0.,1.);');
  };
  m.customProgramCacheKey=()=>'prophet-surface-s2';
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
  const box=(x,y,z,w,h,d,tint,kind=2,layer='solid',ry=0,rx=0,rz=0)=>put(new T.BoxGeometry(w,h,d),layer,tint,kind,x,y,z,rx,ry,rz);
  const geometry=(g,tint,kind=2,layer='solid',x=0,y=0,z=0,rx=0,ry=0,rz=0)=>put(g,layer,tint,kind,x,y,z,rx,ry,rz);
  build({box,geometry});
  const node=new T.Group();node.name=name;group.add(node);
  for(const [layer,list] of Object.entries(layers)){
    if(!list.length)continue;
    const mesh=new T.Mesh(mergeGeometries(list),materials[layer]);
    mesh.name=name+(layer==='solid'?'':'-emissive');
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
  rows.forEach((m,i)=>mesh.setMatrixAt(i,m));
  mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
  return mesh;
}
const matrixOf=(x,y,z,sx,sy,sz,rx=0,ry=0,rz=0)=>{identity.position.set(x,y,z);identity.rotation.set(rx,ry,rz);identity.scale.set(sx,sy,sz);identity.updateMatrix();return identity.matrix.clone();};
const boxOf=(b,tint,kind)=>[b.x,(b.bottom+b.h)/2,b.z,b.w,b.h-b.bottom,b.d,tint,kind];

// --- pieces ---------------------------------------------------------------------------------------------------------
function ground(material){
  // The floor function drawn where it bends (S15-POLISH: the first cut was a uniform 8 m grid, 50,820 triangles):
  // the farm strip (s -190 ~ 520) bends only along the route, the canyon strip (s 1120 ~ 1740) too, and the basin band
  // between them is a polar mesh round the basin centre (the dish, the rim slope at r 300 ~ 340, then flat) whose outer
  // ring lies on the band's rectangle. The strips share the band's edge vertices (no T-junctions). Heights are
  // groundHeight at every vertex except the two shared edges, which take the basin's value (as the first cut's grid did
  // across those seams, under the cliff ring).
  const X=limits.x,sA=basin.s-basin.r,sB=canyon.from,pos=[],idx=[];
  const put=(x,z,y)=>{pos.push(x,y??groundHeight(x,z),z);return pos.length/3-1;};
  const half=basin.r,corners=[Math.atan2(X,half),Math.PI-Math.atan2(X,half)];
  const angles=new Set();for(let k=0;k<120;k++)angles.add(+(k/120*Math.PI*2).toFixed(6));
  for(const c of corners){angles.add(+c.toFixed(6));angles.add(+(Math.PI*2-c).toFixed(6));}
  const list=[...angles].sort((a,b)=>a-b);
  // a = 0 points +z (the farm, s < 820); the band's edge distance along each ray.
  const edge=a=>{const sx=Math.abs(Math.sin(a)),sz=Math.abs(Math.cos(a));return Math.min(sx>1e-9?X/sx:Infinity,sz>1e-9?half/sz:Infinity);};
  const radii=[12,28,48,72,100,130,160,190,220,250,275,300,310,320,330,340];
  const centre=put(basin.x,basin.z);
  const rays=list.map(a=>{const rb=edge(a),out=[];for(const r of radii)if(r<rb-2)out.push(put(basin.x+Math.sin(a)*r,basin.z+Math.cos(a)*r));
    const x=basin.x+Math.sin(a)*rb,z=basin.z+Math.cos(a)*rb;out.push(put(x,z,basinAt(Math.hypot(x-basin.x,z-basin.z))));return {a,rb,ids:out,x,z};});
  for(let k=0;k<rays.length;k++){
    const A=rays[k].ids,Bn=rays[(k+1)%rays.length].ids;
    idx.push(centre,A[0],Bn[0]);
    const n=Math.max(A.length,Bn.length);
    for(let i=1;i<n;i++){const a0=A[Math.min(i-1,A.length-1)],a1=A[Math.min(i,A.length-1)],b0=Bn[Math.min(i-1,Bn.length-1)],b1=Bn[Math.min(i,Bn.length-1)];
      if(a0!==a1)idx.push(a0,a1,b0);if(b0!==b1)idx.push(a1,b1,b0);}
  }
  // The strips: columns at the band's edge vertices on their shared edge, rows where the floor bends.
  const strip=(sEdge,rows,toward)=>{
    const zEdge=origin(sEdge),onEdge=rays.filter(r=>Math.abs(r.z-zEdge)<.01).sort((p,q)=>p.x-q.x);
    const cols=onEdge.map(r=>r.x),grid=rows.map(s=>s===sEdge?onEdge.map(r=>r.ids[r.ids.length-1]):cols.map(x=>put(x,origin(s))));
    for(let j=1;j<rows.length;j++)for(let i=1;i<cols.length;i++){
      const a=grid[j-1][i-1],b=grid[j-1][i],c=grid[j][i-1],d=grid[j][i];
      if(toward>0)idx.push(a,c,b,b,c,d);else idx.push(a,b,c,b,d,c);
    }
  };
  strip(sA,[sA,500,480,440,300,160,40,-190],1);
  strip(sB,[sB,1240,1360,1470,1580,canyon.to+80],-1);
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);
  const n=pos.length/3;
  g.setAttribute('uv',new T.BufferAttribute(new Float32Array(n*2),2));
  g.computeVertexNormals();
  // Faces must look up (the winding above is checked here; a wrong strip is flipped).
  const nr=g.attributes.normal;let down=0;for(let i=0;i<n;i++)if(nr.getY(i)<0)down++;
  if(down>n/2){const ix=g.index.array;for(let i=0;i<ix.length;i+=3){const t=ix[i+1];ix[i+1]=ix[i+2];ix[i+2]=t;}g.computeVertexNormals();}
  g.setAttribute('color',new T.BufferAttribute(new Float32Array(n*3).fill(.5),3));g.setAttribute('aKind',new T.BufferAttribute(new Float32Array(n).fill(3),1));
  const mesh=new T.Mesh(g,material);mesh.name='prophet-ground';return mesh;
}
const origin=s=>point(s).z;
// The overcast polar sky around the eye: milky horizon, grey-blue zenith, thin high cloud, the soft key glow.
const SKY_R=2380;
function skyDome(state){
  const m=new T.ShaderMaterial({side:T.BackSide,depthTest:false,depthWrite:false,fog:false,uniforms:{clock:state.clock},
    vertexShader:'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform float clock;varying vec3 vD;${glsl}
      void main(){
        vec3 d=normalize(vD);float up=d.y;
        vec3 c=mix(vec3(.86,.90,.93),vec3(.58,.68,.80),smoothstep(-.02,.6,up));
        float s=max(dot(d,${KEY}),0.);
        c+=vec3(.22,.21,.18)*pow(s,10.)+vec3(.10,.10,.09)*pow(s,3.);
        if(up>-.03){vec2 q=d.xz/(d.y+.22)*1.6;float k=ppFbm(q*.9+vec2(clock*.004,0.));
          // The overcast deck over the whole sky: lumpy cloud with brighter breaks and grey-blue undersides.
          float deck=ppFbm(q*.42+vec2(clock*.002,clock*.001)),lump=ppNoise(q*1.7+3.);
          c*=.84+.24*deck;c=mix(c,vec3(.50,.58,.68),smoothstep(.6,.85,deck*.7+lump*.3)*.35*smoothstep(.05,.5,up));
          c=mix(c,vec3(.95,.96,.97),smoothstep(.72,.95,lump)*.25);
          float band=smoothstep(.5,.8,k)*(1.-smoothstep(.2,.8,up));
          c=mix(c,vec3(.93,.95,.97),band*.5);
          float streak=smoothstep(.6,.9,ppNoise(vec2(q.x*.4,q.y*3.)))*(1.-smoothstep(.0,.5,up));c=mix(c,vec3(.70,.78,.86),streak*.25);}
        // S15-POLISH: storm cloud masses (darker grey-blue undersides, bright breaks) and blowing snow veils low on the
        // horizon; two painted glacier ranges behind the cliffs (snow faces with blue rock gullies, hazed by distance) that
        // show over the crest from the farm avenue and from altitude.
        if(up>.02){vec2 q2=d.xz/(d.y+.12);float mass=ppFbm(q2*.55+vec2(clock*.003,0.)+5.);
          c=mix(c,vec3(.46,.54,.64),smoothstep(.5,.78,mass)*.45*smoothstep(.04,.35,up));
          c=mix(c,vec3(.97,.98,.99),smoothstep(.72,.9,ppFbm(q2*.9+11.))*.35*smoothstep(.1,.5,up));}
        float az=atan(d.x,d.z);vec2 ring=vec2(sin(az),cos(az));
        for(int k=0;k<2;k++){float fk=float(k);
          float rr=0.,a=.55;vec2 p=ring*(2.2+fk*1.7)+vec2(fk*7.3,3.1);for(int i=0;i<4;i++){float v=1.-abs(ppNoise(p)*2.-1.);rr+=v*v*a;p=p*2.03+vec2(5.3,1.7);a*=.5;}
          float top=(.07+fk*-.025)+(.2-fk*.07)*rr*rr;
          if(up<top&&up>-.06){float t=clamp((top-up)/max(top,.01),0.,1.);
            float gully=ppNoise(vec2(az*40.+up*90.,up*28.+fk*9.))*.6+ppNoise(vec2(az*110.-up*200.,up*80.))*.4;
            float lit=clamp(.35+1.1*(gully-.5)+.3*max(0.,dot(normalize(d.xz+1e-5),normalize(${KEY}.xz))),0.,1.);
            float snowM=smoothstep(.38,.6,gully+(1.-t)*.35+.25*rr);
            vec3 m=mix(vec3(.36,.46,.58)*(.8+.4*lit),mix(vec3(.70,.78,.88),vec3(.96,.97,.99),lit),snowM);
            m=mix(m,vec3(.86,.90,.93),clamp(.42-fk*.18+.35*t*t,0.,.9));
            c=mix(c,m,1.-smoothstep(top-.002,top+.002,up));}}
        float veil=smoothstep(.45,.85,ppNoise(vec2(az*9.+clock*.08,up*30.)))*(1.-smoothstep(-.02,.12,up));
        c=mix(c,vec3(.93,.95,.97),veil*.45);
        if(up<-.02)c=mix(c,vec3(.78,.84,.89),smoothstep(-.02,-.25,up));
        gl_FragColor=vec4(c,1.);
      }`});
  const mesh=new T.Mesh(new T.SphereGeometry(SKY_R,48,24),m);mesh.name='prophet-sky-dome';mesh.renderOrder=-30;mesh.frustumCulled=false;
  return mesh;
}
// S15-POLISH: the blizzard (chapter 12's snowLayer): round sprites in a box that follows the eye, driven along the wind.
// Alpha is 0 inside 3 m, at most 0.3 out to 8 m and full from 16 m (the effect rule). `veil` layers are few large soft
// puffs beyond 20 m (spindrift).
function snowLayer(state,name,{count,size,box,near,far,alpha,speed,fall=1}){
  const pos=new Float32Array(count*3),seed=new Float32Array(count);
  for(let i=0;i<count;i++){pos[i*3]=hash(i+count)*box[0]-box[0]/2;pos[i*3+1]=hash(i*1.7+count)*box[1]-box[1]*.3;pos[i*3+2]=hash(i*2.9+count)*box[0]-box[0]/2;seed[i]=hash(i*4.1+count);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('seed',new T.BufferAttribute(seed,1));
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,fog:false,uniforms:{clock:state.clock,origin:{value:new T.Vector3()},
    scale:{value:size},boxSize:{value:new T.Vector3(box[0],box[1],box[0])}},
    vertexShader:`attribute float seed;uniform float clock,scale;uniform vec3 origin,boxSize;varying float vA;
      void main(){vec3 p=position;float t=clock*(.6+seed*.5);
        p.x+=t*${f1(speed*.86)};p.z+=t*${f1(speed*.5)};p.y-=t*(2.+seed*3.)*${f1(fall)};p.y+=sin(t*1.3+seed*6.)*2.;
        vec3 lo=boxSize*vec3(.5,.3,.5);p=mod(p-origin+lo,boxSize)+origin-lo;
        vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;float d=-mv.z;
        vA=(smoothstep(3.,8.,d)*.3+.7*smoothstep(8.,16.,d))*smoothstep(${f1(near)},${f1(near+6)},d)*(1.-smoothstep(${f1(far*.75)},${f1(far)},d))*(.35+.65*seed)*${f1(alpha)};
        gl_PointSize=clamp(scale*(.5+seed*.8)/max(d,1.),1.,64.);
        if(vA<.002)gl_Position=vec4(0.,0.,2.,1.);}`,
    fragmentShader:`varying float vA;void main(){vec2 c=gl_PointCoord-.5;float r=dot(c,c);if(r>.25)discard;
      gl_FragColor=vec4(vec3(.95,.97,1.),vA*(1.-r*4.));}`});
  m.userData={near,far,alpha,speed,fall};
  const pts=new T.Points(g,m);pts.name=name;pts.frustumCulled=false;return pts;
}
// A ring of glacier ranges beyond every reachable point: snow-white peaks, blue-grey rock faces, faded by distance.
function ranges(){
  const geos=[],col=new T.Color(),rock=new T.Color(0x7d8ea0),snowTop=new T.Color(0xe9eff5),haze=new T.Color(0xd9e2ea);
  for(let k=0;k<70;k++){
    const a=k/70*Math.PI*2+hash(k)*.06,r=1850+hash(k*3.1)*380,h=180+hash(k*5.7)*520,w=260+hash(k*2.3)*340;
    const g=new T.ConeGeometry(w,h,5+Math.floor(hash(k*7)*3),1).toNonIndexed();g.rotateY(hash(k*9.1)*3);g.translate(Math.sin(a)*r,h/2-40,Math.cos(a)*r);
    const n=g.attributes.position.count,c=new Float32Array(n*3),p=g.attributes.position,fade=.35+.4*hash(k*4.4);
    for(let i=0;i<n;i++){const y=p.getY(i);col.copy(rock).lerp(snowTop,T.MathUtils.smoothstep(y,h*.25,h*.55)+(hash(i+k)>.6?.2:0));col.lerp(haze,fade);col.toArray(c,i*3);}
    g.setAttribute('color',new T.BufferAttribute(c,3));geos.push(g);
  }
  const mesh=new T.Mesh(mergeGeometries(geos),new T.MeshBasicMaterial({vertexColors:true,fog:false}));mesh.name='prophet-backdrop-ranges';mesh.frustumCulled=false;
  for(const g of geos)g.dispose();
  return mesh;
}
// A half-ruined hyperboloid cooling tower shell (both faces), broken down on one side; open at the top.
function towerShell(t,material){
  const seg=48,rows=18,pos=[],uv=[];
  const radius=f=>{const waist=.62;return f<waist?t.base+(t.waist-t.base)*(1-(1-f/waist)**2)**.9*(f/waist)**.0:t.waist+(t.lip-t.waist)*((f-waist)/(1-waist))**1.6;};
  const top=a=>{const d=Math.abs(Math.atan2(Math.sin(a-t.broken),Math.cos(a-t.broken)));const k=Math.max(0,1-d/1.1);
    return 1-k*.55-k*.12*hash(Math.floor(a*9)+t.i*17);};
  for(let j=0;j<seg;j++){
    const a0=j/seg*Math.PI*2,a1=(j+1)/seg*Math.PI*2,t0=top((a0+a1)/2);
    for(let i=0;i<rows;i++){
      const f0=i/rows*t0,f1=(i+1)/rows*t0;
      const v=(a,f)=>[t.x+Math.sin(a)*radius(f),t.ground-2+f*(t.height+2),t.z+Math.cos(a)*radius(f)];
      const p00=v(a0,f0),p10=v(a1,f0),p01=v(a0,f1),p11=v(a1,f1);
      pos.push(...p00,...p10,...p11,...p00,...p11,...p01);
      uv.push(0,0,1,0,1,1,0,0,1,1,0,1);
    }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();
  const n=pos.length/3;
  g.setAttribute('color',new T.BufferAttribute(new Float32Array(n*3).fill(.3+t.i*.2),3));g.setAttribute('aKind',new T.BufferAttribute(new Float32Array(n).fill(4),1));
  const mesh=new T.Mesh(g,material);mesh.name='prophet-tower-shell-'+t.i;
  return mesh;
}
// Instanced FX helpers.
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
const DANGER=0xff4a3a,GOLD=0xffd27a,CYAN=0x38bdf8,WHITE=0xe8fbff,AMBER=0xffc469;

export function attachProphet(root,stage){
  const group=new T.Group();group.name='prophet-polar';
  let scene=root.parent,priorFog=scene?.fog;const fog=new T.FogExp2(stage.ravenLook.fog,stage.ravenLook.fade);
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
  const state={clock:{value:0},awake:{value:0},error:{value:0},eye:{value:new T.Vector3()}};
  const surface=surfaceMaterial(state),emit=emitterMaterial(),materials={solid:surface,emit};
  const groundMesh=ground(surface);
  // Zone A: the server halls (the red channel carries a per-hall tone), their roof cooling fin arrays (under knee height),
  // status lamps.
  batch(group,'prophet-halls',materials,b=>{for(const h of halls)b.box(...boxOf(h,new T.Color((h.tone??0)/5+.05,0,0).getHex(),0));});
  batch(group,'prophet-hall-fins',materials,b=>{
    for(const h of halls){
      const n=Math.floor(h.w/3.2);
      for(let k=0;k<n;k++)b.box(h.x-h.w/2+1.6+k*3.2,h.h+.5,h.z,.35,1,h.d*.82,.4,2,'solid');
      // A snow drift banked against the hall's avenue face.
      const face=h.x-Math.sign(h.x)*(h.w/2+2.5);
      b.geometry(new T.CylinderGeometry(3,3,h.d*.96,8,1,false,0,Math.PI).rotateX(Math.PI/2).rotateY(Math.sign(h.x)>0?Math.PI/2:-Math.PI/2),.5,3,'solid',face,h.bottom+4,h.z);
    }
  });
  batch(group,'prophet-hall-lights',materials,b=>{
    for(const h of halls){
      const face=h.x-Math.sign(h.x)*(h.w/2+.12);
      for(let y=h.bottom+10;y<h.h-3;y+=8)b.box(face,y,h.z,.2,.35,h.d*.7,[0x38bdf8,0x7dd3fc,0xffc469][Math.abs(Math.round(h.z+y))%3],2,'emit');
      b.box(h.x,h.h+.08,h.z+h.d/2-.4,h.w*.9,.2,.3,0xffd9a0,2,'emit');
    }
  });
  // S15-POLISH: antenna masts on the hall roofs (the briefing art's skyline): thin lattice masts with yagi crossbars and
  // an amber beacon lamp, all under 1 m thick (no collider by rule); amber lamps on the pylon tops too.
  batch(group,'prophet-hall-masts',materials,b=>{
    halls.forEach((h,i)=>{if(hash(i*2.7)<.35)return;
      const n=hash(i*5.1)>.7?2:1;
      for(let k=0;k<n;k++){const x=h.x+(hash(i*3.3+k)-.5)*h.w*.7,z=h.z+(hash(i*4.4+k)-.5)*h.d*.6,tall=8+hash(i*6.6+k)*10;
        b.box(x,h.h+tall/2,z,.45,tall,.45,.3,2);
        for(let j=1;j<=3;j++){const y=h.h+tall*(.45+j*.15);b.box(x,y,z,3.4-j*.6,.16,.16,.3,2,'solid',hash(i+k)*3);}
        b.box(x,h.h+tall+.4,z,.7,.7,.7,0xffc469,2,'emit');}
    });
    for(const p of pylons)b.box(p.x,p.h+.5,p.z,.8,.8,.8,0xffc469,2,'emit');
  });
  // Cooling monoliths with their cyan seam lines.
  batch(group,'prophet-monoliths',materials,b=>{for(const m of monoliths)b.box(...boxOf(m,.5,6));});
  // Transmission towers: tapered lattice columns (round colliders), crossarms, insulators and the sagging cables (thin).
  const pylonMesh=instanced('prophet-pylons',new T.CylinderGeometry(.32,1,1,4,1),surface,pylons.map(p=>matrixOf(p.x,(p.bottom+p.h)/2,p.z,p.r,p.h-p.bottom,p.r,0,Math.PI/4,0)),2);
  batch(group,'prophet-pylon-arms',materials,b=>{
    for(const p of pylons){
      for(const [y,half] of [[p.h-6,11],[p.h-14,8.5]]){b.box(p.x,y,p.z,half*2,.7,.7,.5,2);
        for(const sx of [-1,1])b.box(p.x+sx*half,y-1.6,p.z,.35,3,.35,0x9fb6c8,2);}
      // X bracing faces (dark lattice on the column, drawn as thin crossed bars).
      for(let y=p.bottom+4;y<p.h-14;y+=7){const w=p.r*2*(1-.68*(y-p.bottom)/(p.h-p.bottom))+.4;
        for(const s of [-1,1])b.box(p.x,y+3.5,p.z+s*w*.38,w*.9,.18,.18,.3,2,'solid',0,0,s*.7);}
    }
  });
  const cables=lines('prophet-fx-cables',80,new T.MeshBasicMaterial({color:0x2a3340}));
  {const rows=[[-1,0],[1,0]];
    for(const [side] of rows){const line=pylons.filter(p=>p.side===side).sort((a,b)=>a.s-b.s);
      for(let i=1;i<line.length;i++){const a=line[i-1],c=line[i];
        for(const [y,half] of [[a.h-6-1.6-1.5,11],[a.h-14-1.6-1.5,8.5]])for(const sx of [-1,1]){
          let last={x:a.x+sx*half,y,z:a.z};
          for(let k=1;k<=6;k++){const f=k/6,sag=Math.sin(f*Math.PI)*5;const p={x:a.x+sx*half+(c.x-a.x)*f,y:y+(c.h-a.h)*f-sag,z:a.z+(c.z-a.z)*f};link(cables,last,p,.09,0x2a3340,1);last=p;}
        }}}
    cables.instanceMatrix.needsUpdate=true;}
  // The beacons: bases (blocks), masts (round colliders), the glowing domes (pale blue; cyan-white once read).
  batch(group,'prophet-beacon-base',materials,b=>{for(const be of beacons)b.box(...boxOf(be.base,.5,2));});
  const mastMesh=instanced('prophet-beacon-masts',new T.CylinderGeometry(.55,.8,1,8),surface,beacons.map(be=>matrixOf(be.x,(be.base.h+be.top)/2,be.z,1,be.top-be.base.h,1)),2);
  const lamps=beacons.map(be=>{const m=new T.Mesh(new T.SphereGeometry(1.6,16,10),new T.MeshBasicMaterial({color:0x9be4ff,toneMapped:false}));
    m.position.set(be.x,be.top+1.2,be.z);m.name='prophet-beacon-lamp-'+be.id.slice(-1);group.add(m);return m;});
  // The ice cliffs: the valley, the basin ring and the canyon (turned boxes with the strata shader).
  // S15-POLISH: the instanced boxes stay the colliders (tools/solids_extract.mjs reads each instance), but the faces are
  // subdivided and the vertex shader carves them (surfaceMaterial, kind 1): each instance carries the world direction of
  // its face toward the flight space (aIn).
  const cliffRows=list=>list.map(c=>matrixOf(c.x,(c.bottom+c.h)/2,c.z,c.w,c.h-c.bottom,c.d,0,c.ry??c.angle??0,0));
  const cliffs=(name,list,geometry,towardOf,tone)=>{
    const mesh=instanced(name,geometry,surface,cliffRows(list),1,tone),dirs=new Float32Array(list.length*2);
    list.forEach((c,i)=>{const t=towardOf(c),ry=c.ry??c.angle??0;
      // The local face (±x, ±z) whose normal points most at the flight space.
      let best=null;for(const [lx,lz] of [[1,0],[-1,0],[0,1],[0,-1]]){const wx=lx*Math.cos(ry)+lz*Math.sin(ry),wz=-lx*Math.sin(ry)+lz*Math.cos(ry),
        dot=wx*(t.x-c.x)+wz*(t.z-c.z);if(!best||dot>best.dot)best={wx,wz,dot};}
      dirs[i*2]=best.wx;dirs[i*2+1]=best.wz;});
    mesh.geometry.setAttribute('aIn',new T.InstancedBufferAttribute(dirs,2));return mesh;
  };
  const valleyMesh=cliffs('prophet-valley',valleyCliffs,new T.BoxGeometry(1,1,1,1,10,5),c=>c.side?{x:0,z:c.z}:{x:0,z:c.z-100},.4);
  const ringMesh=cliffs('prophet-ring',ringCliffs,new T.BoxGeometry(1,1,1,6,10,1),()=>({x:basin.x,z:basin.z}),.6);
  const canyonMesh=cliffs('prophet-canyon',canyonCliffs,new T.BoxGeometry(1,1,1,1,10,5),c=>c.side?{x:canyonX(station(c)),z:c.z}:{x:c.x,z:c.z+100},.5);
  // Boulders and seracs (ice rock).
  const rock=new T.IcosahedronGeometry(.5,1);{const p=rock.attributes.position;for(let i=0;i<p.count;i++){const k=1+.18*(hash(i*1.7)-.5);p.setXYZ(i,p.getX(i)*k,p.getY(i)*k,p.getZ(i)*k);}rock.computeVertexNormals();}
  const boulderMesh=instanced('prophet-boulders',rock.clone(),surface,boulders.map(o=>matrixOf(o.x,o.y+o.h*.38,o.z,o.w,o.h*1.15,o.d,0,o.ry,0)),5);
  const seracMesh=instanced('prophet-seracs',new T.BoxGeometry(1,1,1),surface,seracs.map(o=>matrixOf(o.x,o.y+o.h/2-1,o.z,o.w,o.h+2,o.d,.12,o.ry,.08)),5,.7);
  rock.dispose();
  // The cooling towers.
  const towerMeshes=towers.map(t=>towerShell(t,surface));
  // S15-POLISH: the ruin's bones: rebar standing out of the whole broken rim, the steel frame of the shell left standing in
  // the breach (meridian ribs and ring bars, broken off at uneven heights), all thin (under 1 m: no collider by rule);
  // and the shell's fallen pieces at the foot of the breach (ice-rock rule, a collider each).
  const towerRadius=(t,f)=>{const waist=.62;return f<waist?t.base+(t.waist-t.base)*(1-(1-f/waist)**2)**.9:t.waist+(t.lip-t.waist)*((f-waist)/(1-waist))**1.6;};
  const towerTop=(t,a)=>{const d=Math.abs(Math.atan2(Math.sin(a-t.broken),Math.cos(a-t.broken)));const k=Math.max(0,1-d/1.1);return 1-k*.55-k*.12*hash(Math.floor(a*9)+t.i*17);};
  const onShell=(t,a,f,out=0)=>[t.x+Math.sin(a)*(towerRadius(t,f)+out),t.ground-2+f*(t.height+2),t.z+Math.cos(a)*(towerRadius(t,f)+out)];
  batch(group,'prophet-tower-frame',materials,b=>{
    const bar=(p,q,wd,tint)=>{const dx=q[0]-p[0],dy=q[1]-p[1],dz=q[2]-p[2],len=Math.hypot(dx,dy,dz);
      const yaw=Math.atan2(dx,dz),pitch=Math.acos(Math.max(-1,Math.min(1,dy/len)));
      b.geometry(new T.BoxGeometry(wd,len,wd).rotateX(pitch).rotateY(yaw),tint,2,'solid',(p[0]+q[0])/2,(p[1]+q[1])/2,(p[2]+q[2])/2);};
    for(const t of towers){
      for(let j=0;j<48;j++){const a=(j+.5)/48*Math.PI*2,f=towerTop(t,a)*.999,p=onShell(t,a,f),up=2+hash(j*3.7+t.i)*4;
        if(hash(j*1.3+t.i*5)>.35)bar(p,[p[0]+(hash(j)-.5)*1.2,p[1]+up,p[2]+(hash(j*2)-.5)*1.2],.28,.18);}
      for(let j=-7;j<=7;j++){const a=t.broken+j*.11,f0=towerTop(t,a),f1=Math.min(1,f0+(.08+.3*hash(j*5.1+t.i*3))*(1-f0)/.67);
        if(f1-f0<.02)continue;bar(onShell(t,a,f0,-.4),onShell(t,a,f1,-.4),.55,.22);}
      for(const f of [.5,.62,.74,.86])for(let j=-7;j<7;j++){const a=t.broken+j*.11,a1=a+.11;
        if(towerTop(t,a)>=f||towerTop(t,a1)>=f||hash(j*7.7+f*13+t.i)<.35)continue;bar(onShell(t,a,f,-.4),onShell(t,a1,f,-.4),.45,.22);}
    }
  });
  const rubble=towers.flatMap(t=>Array.from({length:6},(_,k)=>{const a=t.broken+(hash(k*2.3+t.i)-.5)*.9,r=t.base+5+hash(k*4.1+t.i*2)*18,
    x=t.x+Math.sin(a)*r,z=t.z+Math.cos(a)*r,s=3+hash(k*6.7+t.i)*4;return matrixOf(x,basinAt(Math.hypot(x-basin.x,z-basin.z))+s*.3,z,s*1.4,s*.8,s,hash(k)*.5,a+k,hash(k*3)*.4);}));
  const rubbleMesh=instanced('prophet-rubble',new T.BoxGeometry(1,1,1),surface,rubble,4,.5);
  // The steam (김): soft puffs rising out of the open tops, drifting with the wind (camera-facing quads).
  const steamGeo=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1));
  const puffs=new Float32Array(towers.length*8*4);
  towers.forEach((t,i)=>{for(let k=0;k<8;k++){const o=(i*8+k)*4;puffs[o]=t.x+(hash(k*3.1+i)-.5)*t.lip;puffs[o+1]=t.ground+t.height*.92;puffs[o+2]=t.z+(hash(k*5.3+i)-.5)*t.lip;puffs[o+3]=k/8+hash(k+i*9)*.1;}});
  steamGeo.setAttribute('puff',new T.InstancedBufferAttribute(puffs,4));steamGeo.instanceCount=towers.length*8;
  const steam=new T.Mesh(steamGeo,new T.ShaderMaterial({transparent:true,depthWrite:false,fog:false,uniforms:{clock:state.clock},
    vertexShader:`attribute vec4 puff;uniform float clock;varying vec2 vU;varying float vA,vS;
      void main(){float life=fract(clock*.045+puff.w);vec3 p=puff.xyz+vec3(.86,0.,.5)*life*55.+vec3(0.,life*70.,0.);
        float size=14.+life*46.;vec4 mv=viewMatrix*vec4(p,1.);mv.xy+=position.xy*size;gl_Position=projectionMatrix*mv;
        vU=uv;vS=puff.w*17.;vA=smoothstep(0.,.15,life)*(1.-smoothstep(.55,1.,life))*.42*smoothstep(25.,60.,-mv.z);}`,
    fragmentShader:`varying vec2 vU;varying float vA,vS;${glsl}void main(){vec2 c=vU-.5;float r=length(c)*2.;
      float n=ppFbm(vU*3.+vS);float a=vA*(1.-smoothstep(.35,1.,r+.35*(n-.5)))*(.6+.4*n);if(a<.004)discard;
      gl_FragColor=vec4(vec3(.93,.95,.97),a);}`}));
  steam.name='prophet-fx-steam';steam.frustumCulled=false;
  const towerMat=surface;void towerMat;
  // The serac wall in the canyon mouth (it shatters when the clock ends).
  const wall=batch(group,'prophet-serac-wall-body',materials,b=>{
    b.box(seracWall.x,(seracWall.bottom+seracWall.h)/2,seracWall.z,seracWall.w,seracWall.h-seracWall.bottom,seracWall.d,.5,1);
    for(let k=0;k<9;k++)b.box(seracWall.x-seracWall.w/2+6+k*(seracWall.w-12)/8,basin.rim+8+hash(k)*20,seracWall.z+seracWall.d/2+2,8,16+hash(k*3)*14,6,.7,5,'solid',0,.2*(hash(k*5)-.5),.3*(hash(k*7)-.5));
  });
  // The evacuation shelf flare and its landing marks.
  batch(group,'prophet-exit-lights',materials,b=>{
    b.box(exitShelf.x,exitShelf.height+1.5,exitShelf.z,1.2,3,1.2,0xffc469,2,'emit');
    for(let k=0;k<12;k++){const a=k/12*Math.PI*2;b.box(exitShelf.x+Math.sin(a)*18,exitShelf.height+.15,exitShelf.z+Math.cos(a)*18,2.4,.2,.6,k%2?0x38bdf8:0xffc469,2,'emit',a);}
  });
  // The sky: overcast, the glacier ranges.
  const sky=skyDome(state),range=ranges();
  // S15-POLISH: the blizzard (round flakes near the eye, spindrift puffs further out).
  const motes=snowLayer(state,'prophet-fx-snow-mote',{count:1800,size:150,box:[120,70],near:0,far:62,alpha:.8,speed:16});
  const veils=snowLayer(state,'prophet-fx-snow-veil',{count:160,size:2600,box:[230,90],near:20,far:118,alpha:.14,speed:24,fall:.3});
  // FX: strike rings (danger red, the EM impact ring), gravity beams (gold), lattice warnings (red) and walls (white gold),
  // the barrier's refraction ripples (cyan), dodge afterimages (gold), the ward (near the pilot), awakening pulses (white),
  // wall debris, beacon pulses, the exit flare pillar.
  const pulse=rings('prophet-fx-pulse-glow',64,.85);
  const beams=lines('prophet-fx-beam-laser',40,new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.9,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
  const grid=lines('prophet-fx-lattice-laser',160,new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.8,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
  const pillars=lines('prophet-fx-pillar-glow',24,new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.8,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
  const debris=new T.InstancedMesh(new T.BoxGeometry(1,1,1),surface,48);debris.name='prophet-fx-debris';debris.count=0;debris.frustumCulled=false;
  {const g=debris.geometry,n=g.attributes.position.count;g.setAttribute('color',new T.BufferAttribute(new Float32Array(n*3).fill(.6),3));
    g.setAttribute('aKind',new T.BufferAttribute(new Float32Array(n).fill(5),1));}
  const wardShader=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
    uniforms:{clock:state.clock,eye:{value:new T.Vector3()}},
    vertexShader:'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader:`uniform float clock;uniform vec3 eye;varying vec3 vW;${glsl}void main(){
      float near=1.-smoothstep(16.,46.,distance(vW,eye));if(near<.01)discard;
      vec2 q=vec2(atan(vW.x-(${f1(basin.x)}),vW.z-(${f1(basin.z)}))*44.,vW.y*.25);
      float n=ppNoise(q*vec2(1.,3.)+vec2(0.,clock*2.));float hex=1.-smoothstep(.0,.08,min(abs(fract(q.x)-.5),abs(fract(q.y+floor(q.x)*.5)-.5))-.42);
      float a=(hex*.32+n*.12)*near+near*.03;
      gl_FragColor=vec4(mix(vec3(.22,.74,.97),vec3(.99,.9,.6),n*.5),a);}`});
  const ward=new T.Mesh(new T.CylinderGeometry(basin.ward,basin.ward,90,24,1,true,-.5,1.0),wardShader);
  ward.name='prophet-fx-ward-glow';ward.visible=false;ward.frustumCulled=false;
  // The farm's security barrier: horizontal cyan laser lines between two emitter posts across the gate, up to the cliffs.
  const gateH=110,gateMat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
    uniforms:{clock:state.clock},
    vertexShader:'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform float clock;varying vec2 vU;void main(){
      float y=vU.y*${f1(gateH)},line=1.-smoothstep(.0,.12,abs(fract(y/2.6)-.5)-.38);
      float scan=1.-smoothstep(.0,.08,abs(fract(vU.y-clock*.15)-.5)-.46);
      float a=(line*.32+scan*.25)*(1.-smoothstep(.75,1.,vU.y))+.025;
      gl_FragColor=vec4(vec3(.22,.74,.97)*a,a);}`});
  const gateFx=new T.Mesh(new T.PlaneGeometry(farmGate.w-6,gateH),gateMat);
  gateFx.position.set(farmGate.x,farmGate.bottom+3+gateH/2,farmGate.z);gateFx.name='prophet-fx-gate-glow';gateFx.frustumCulled=false;
  const gatePosts=batch(group,'prophet-fx-gate-posts',materials,b=>{
    for(const sx of [-1,1]){b.box(farmGate.x+sx*(farmGate.w/2-2),farmGate.bottom+gateH/2,farmGate.z,1.2,gateH,1.2,0x7dd3fc,2,'emit');}
  });
  group.add(groundMesh,pylonMesh,mastMesh,valleyMesh,ringMesh,canyonMesh,boulderMesh,seracMesh,...towerMeshes,rubbleMesh,steam,sky,range,motes,veils,
    cables,pulse,beams,grid,pillars,debris,ward,gateFx);
  let closed=false;
  const totals=new Map();
  return {
    async prepare(){await prepareJepaKit();},
    update(run){
      if(closed)return;
      claimScene();
      const t=run.combatComplete?run.flightTime??run.time:run.time,a=run.actor,s=run.prophet;
      state.clock.value=t;
      const eye={x:a.x,y:a.y+a.center,z:a.z};
      state.eye.value.set(eye.x,eye.y,eye.z);
      sky.position.set(eye.x,eye.y,eye.z);range.position.set(eye.x,-30,eye.z);
      motes.material.uniforms.origin.value.set(eye.x,eye.y,eye.z);veils.material.uniforms.origin.value.set(eye.x,eye.y,eye.z);
      const c=clockOf(run),surviving=c!=null&&!run.zones.has('prophet-survived');
      // The awakening glow and the error flicker (shader uniforms).
      const awakeAge=s?.awakenAt!=null?t-s.awakenAt:-1;
      state.awake.value=s?.awakened&&surviving?Math.min(1,awakeAge/1.2)*(.75+.25*Math.sin(t*3)):0;
      state.error.value=s?.errorShown!=null&&t-s.errorShown<2.4?1:0;
      // The serac wall (dynamic) and its debris.
      const broke=s?.wallAt!=null;wall.visible=!broke;
      gateFx.visible=gatePosts.visible=s?.gateAt==null;
      for(const [i,be] of beacons.entries())lamps[i].material.color.setHex(s?.beacons?.has(be.id)?0xe8fbff:0x9be4ff);
      // The ward while the clock runs (near the pilot only).
      const rEye=Math.hypot(a.x-basin.x,a.z-basin.z);
      ward.visible=Boolean(surviving)&&rEye>basin.ward-50;
      if(ward.visible){ward.rotation.y=Math.atan2(a.x-basin.x,a.z-basin.z);ward.position.set(basin.x,Math.max(basin.floor+45,a.y),basin.z);wardShader.uniforms.eye.value.set(eye.x,eye.y,eye.z);}
      pulse.count=beams.count=grid.count=pillars.count=debris.count=0;
      const u=run.units.find(v=>v.id===jepaId&&!v.departed);
      // ① The strikes: the EM impact ring (danger red, pulsing, an inner ring closing on the time left, a short pillar);
      // after the awakening a ring about to land on the pilot flashes white as time slows.
      const live=new Set();
      for(const k of s?.strikes??[]){
        if(k.fired)continue;
        live.add(k.id);
        if(!totals.has(k.id))totals.set(k.id,k.fire-k.at);
        const total=totals.get(k.id),left=Math.max(0,k.fire-t),g=k.point,r=jepaRules.predict.radius;
        if(Math.hypot(g.x-a.x,g.z-a.z)>420)continue;
        const flash=s.slowUntil>t&&k.slowed;
        const beat=.72+.28*Math.cos(t*Math.PI*6);
        ringAt(pulse,g.x,g.y+.12,g.z,r,flash?WHITE:DANGER,.85*beat);
        ringAt(pulse,g.x,g.y+.12,g.z,r*1.07,flash?CYAN:DANGER,.5*beat);
        const inner=impactInner(r,left,total);if(inner>.15)ringAt(pulse,g.x,g.y+.14,g.z,inner,flash?WHITE:DANGER,.55);
        link(pillars,{x:g.x,y:g.y,z:g.z},{x:g.x,y:g.y+3.2,z:g.z},.16,DANGER,1);
        // The thin targeting thread from the eye (gold) while it charges.
        if(u&&!s.escape)link(beams,eyeOf(u),{x:g.x,y:g.y+.5,z:g.z},.08,GOLD,.35+.65*(1-left/total));
      }
      for(const id of totals.keys())if(!live.has(id))totals.delete(id);
      // ② The lattice: the warning lines (danger red) on the snow around the pilot, then the walls (white gold).
      const L=s?.lattice;
      if(L&&t<L.until+.3){
        const cell=jepaRules.lattice.cell,firing=t>=L.fire,reach=150;
        const gx0=Math.floor((a.x-reach-L.ox)/cell),gx1=Math.ceil((a.x+reach-L.ox)/cell),gz0=Math.floor((a.z-reach-L.oz)/cell),gz1=Math.ceil((a.z+reach-L.oz)/cell);
        const hgt=firing?jepaRules.lattice.height:1.4,col=firing?0xfff1c2:DANGER,str=firing?1-(t-L.fire)/(L.until-L.fire+.3)*.6:(.6+.4*Math.cos(t*Math.PI*8));
        for(let i=gx0;i<=gx1;i++){const x=L.ox+i*cell;const z0=a.z-reach,z1=a.z+reach;const y=groundHeight(x,a.z);
          link(grid,{x,y:y+hgt/2,z:z0},{x,y:y+hgt/2,z:z1},firing?1.1:1.2,col,str);if(firing)link(grid,{x,y:y+hgt/2,z:z0},{x,y:y+hgt/2,z:z1},.25,DANGER,str*.8);}
        for(let j=gz0;j<=gz1;j++){const z=L.oz+j*cell;const x0=a.x-reach,x1=a.x+reach;const y=groundHeight(a.x,z);
          link(grid,{x:x0,y:y+hgt/2,z},{x:x1,y:y+hgt/2,z},firing?1.1:1.2,col,str);}
        if(firing)for(let i=gx0;i<=gx1;i++)for(let j=gz0;j<=gz1&&grid.count<grid.instanceMatrix.count;j++){
          // The walls themselves: tall thin glowing panes along the lines near the pilot.
          const x=L.ox+i*cell,z=L.oz+j*cell;if(Math.hypot(x-a.x,z-a.z)>110)continue;
          const y=groundHeight(x,z);link(grid,{x,y,z},{x,y:y+jepaRules.lattice.height,z},.6,0xfff1c2,str);
        }
      }
      // Effects: beams (gold columns), refraction (cyan hex ripples on the barrier), dodges (gold afterimage rings),
      // beacons (cyan), the awakening (white rings), slows (white), the error (amber), the wall break, arrival.
      for(const e of s?.effects??[]){
        const age=t-e.at;if(age>2.4)continue;
        if(e.type==='beam'&&age<.5){
          const from=e.from??{x:e.pos.x,y:e.pos.y+300,z:e.pos.z},k=1-age/.5;
          link(beams,from,{x:e.pos.x,y:e.pos.y,z:e.pos.z},.9*k+.2,GOLD,1.2*k);link(beams,from,{x:e.pos.x,y:e.pos.y,z:e.pos.z},2.6*k,0xfff6dc,.35*k);
          ringAt(pulse,e.pos.x,e.pos.y+.3,e.pos.z,3+age*40,GOLD,k);ringAt(pulse,e.pos.x,e.pos.y+.3,e.pos.z,1+age*18,0xffffff,k);
          // Snow and ice thrown up where it lands.
          for(let i=0;i<6&&debris.count<debris.instanceMatrix.count;i++){
            const ang=i*1.047+hash(e.at*13+i)*.6,v=8+hash(i*3.3+e.at)*10;
            identity.position.set(e.pos.x+Math.cos(ang)*v*age,e.pos.y+1+18*age-9.8*age*age*.5*4,e.pos.z+Math.sin(ang)*v*age);
            if(identity.position.y<e.pos.y)identity.position.y=e.pos.y;
            identity.rotation.set(age*5+i,i,age*3);const sz=.8+hash(i*5.1)*1.4;identity.scale.set(sz,sz*.6,sz);identity.updateMatrix();
            debris.setMatrixAt(debris.count++,identity.matrix);
          }
        }
        else if(e.type==='refract'&&age<.6&&u){const ec=eyeOf(u),nx=e.pos.x-ec.x,nz=e.pos.z-ec.z;
          ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,1.5+age*12,CYAN,1-age/.6,Math.PI/2,Math.atan2(nx,nz));
          ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,.8+age*6,WHITE,1-age/.6,Math.PI/2,Math.atan2(nx,nz));}
        else if(e.type==='dodge'&&age<.7){const k=1-age/.7;
          ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,15.5,GOLD,.7*k,Math.PI/2,Math.atan2(eye.x-e.pos.x,eye.z-e.pos.z));
          ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,13,0xffffff,.4*k,Math.PI/2,Math.atan2(eye.x-e.pos.x,eye.z-e.pos.z));}
        else if(e.type==='beacon'){ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,2+age*24,CYAN,1-age/2.4);ringAt(pulse,e.pos.x,e.pos.y-16,e.pos.z,4+age*30,WHITE,.6*(1-age/2.4));}
        // S15-POLISH (VR comfort): the awakening and slow rings run out over the snow under the pilot, not at eye height,
        // so no ring sweeps through the view's edge (an expanding ring at the eyes reads as forward motion).
        else if(e.type==='awaken'){const gy=groundHeight(eye.x,eye.z);for(let k=0;k<3;k++)ringAt(pulse,eye.x,gy+.4+k*.3,eye.z,3+age*(22+k*9),WHITE,.8*(1-age/2.4));}
        else if(e.type==='slow'&&age<.8)ringAt(pulse,eye.x,groundHeight(eye.x,eye.z)+.5,eye.z,2.5+age*10,CYAN,1-age/.8);
        else if(e.type==='error'&&age<1.6){for(let k=0;k<4;k++){const j=(hash(Math.floor(t*12)+k)-.5)*3;ringAt(pulse,e.pos.x+j,e.pos.y+.3,e.pos.z-j,jepaRules.predict.radius*(1+k*.18),AMBER,(1-age/1.6)*.8);}}
        else if(e.type==='arrive')ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,16+age*30,GOLD,1-age/2.4,0,0);
        else if(e.type==='gate')for(let k=0;k<4;k++)ringAt(pulse,e.pos.x,e.pos.y-18+k*12,e.pos.z,8+age*40,CYAN,1-age/2.4,Math.PI/2,0);
        else if(e.type==='wall'&&age<2.4)for(let i=0;i<24&&debris.count<debris.instanceMatrix.count;i++){
          const ang=i*2.39996,el=hash(i)*.9,v=10+hash(i*3.3)*16;
          identity.position.set(e.pos.x+Math.cos(ang)*v*age,e.pos.y+hash(i*7)*40+Math.sin(el)*v*age-9.8*age*age*.5,e.pos.z+Math.sin(ang)*v*age*.4);
          identity.rotation.set(age*2+i,age+i*.3,i);const sz=3+hash(i*5.1)*6;identity.scale.set(sz,sz*.6,sz*.8);identity.updateMatrix();
          debris.setMatrixAt(debris.count++,identity.matrix);
        }
      }
      // JEPA's charge glow under the eye and its slow halo of orbit dust; the escape: orbital beams fall from high above.
      if(u&&!u.descending){const ec=eyeOf(u),k=u.jepaCharge??0;
        if(k>.05)ringAt(pulse,ec.x,ec.y,ec.z,16+4*k,GOLD,.25+.5*k,Math.PI/2,Math.atan2(eye.x-ec.x,eye.z-ec.z));}
      // The evacuation flare: a pillar of light at the shelf during the escape.
      if(s?.escape){link(pillars,{x:exitShelf.x,y:exitShelf.height,z:exitShelf.z},{x:exitShelf.x,y:exitShelf.height+160,z:exitShelf.z},2.2,AMBER,.6+.4*Math.sin(t*4));
        ringAt(pulse,exitShelf.x,exitShelf.height+.4,exitShelf.z,18+6*Math.sin(t*3),CYAN,.8);}
      for(const m of [pulse,beams,grid,pillars,debris]){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}
    },
    dispose(){
      closed=true;
      group.traverse(o=>{if(o.isMesh||o.isPoints){o.geometry?.dispose();for(const m of [o.material].flat())m?.dispose?.();}});
      group.removeFromParent();
      if(scene?.fog===fog)scene.fog=priorFog??null;
    },
  };
}
export const prophetFieldNames={jepaId,limits,station,canyonAt,canyonX,farmAt,onLine,prophetRules,center};
