// S16 chapter 16 field: METR Blacksite-04, a black-iron containment bunker 300 m under bedrock (원안 2.2 / key art / briefing).
// Zone A: the elevator top hall, the drilled basalt shaft lined by steel rings with white light bands and Gem's sapphire
// trim, the three hazard-edged hatches (they part and slide into the walls when Gem twists the net), the infrared scan
// gallery (pale amber curtain while live), the outer containment gate.
// Zone B: the two-storey capsule vault: matte black-iron wall panels of uneven sizes with barcodes and containment marks,
// surgical white light strips over the aisles, frosted cryo-glass capsules glowing pale cyan with dark machine cores, the
// mezzanine decks and bridges, the three drop-order terminals with their screens.
// Zone C: the round audit archive: a 20-sided wall of document screens (pages, redaction bars), concentric white ring
// lights in the ceiling, the glossy black monolith with its white seams.
// Zone D: the soot-black exhaust duct with rib lamps (crimson strobes once the self-destruct runs: red is danger), the fire
// front and the chained blasts, the exit chamber with flood panels and wall beacons, the vent up to daylight.
// Light: dynamic lights 0; the fixtures' pools are computed in the surface shader (emissive x albedo) so the walls and floors
// take their light from the strips, rings, screens and capsules that are drawn. No post effect, no new HUD element.
// S2 rules: seams and fake bevels, per-material gloss (wet basalt, black iron, brushed steel, ceramic, glass), wear.
// Every solid is drawn from the layout numbers (black-layout.mjs); turned and round pieces (the ring wall, the capsules)
// give their colliders to the extractor (tools/solids_extract.mjs).
import * as T from 'three';
import {mergeGeometries} from '../vendor/three-addons/utils/BufferGeometryUtils.js';
import {impactInner} from '../render/turret-warnings.mjs';
import {center} from '../engine/space.mjs';
import {alive,blackRules,commanderId,countdownLeft,detectReach,doorOpen,frontAt,noiseOf,sentryKinds} from './black-combat.mjs';
import {prepareKillswitchKit} from './killswitch-kit.mjs';
import {F,archive,archiveCenter,blocks,capsules,chamber,chamberSeal,decks,doors,duct,exhaustDoor,floorAt,gallery,hall,hatches,irGate,limits,
  monolith,outerGate,passage,point,ringSegments,shaft,station,terminals,vault,vaultDoor,vent,ventSeal} from './black-layout.mjs';

const identity=new T.Object3D();
const hash=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
const f1=v=>Number(v).toFixed(1);
const ORIGIN=1000,AZ=f1(archiveCenter.z);
const glsl=`
float bsHash(vec2 p){p=mod(p,289.);vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float bsNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(bsHash(i),bsHash(i+vec2(1,0)),f.x),mix(bsHash(i+vec2(0,1)),bsHash(i+vec2(1,1)),f.x),f.y);}
float bsFbm(vec2 p){return bsNoise(p)*.55+bsNoise(p*2.13+7.)*.3+bsNoise(p*4.7+3.)*.15;}
// Anti-aliased line mask: 1 inside half-width w of distance d (no shimmer at distance).
float bsLine(float d,float w){float a=max(fwidth(d),1e-4)*1.2;return 1.-smoothstep(w-a,w+a,d);}
float bsEdge(float u,float span){float f=fract(u/span);return min(f,1.-f)*span;}
`;
// The fixtures' light on a surface (shared by every kind): zone by station.
const pools=`
uniform float bsClock,bsAlarm,bsFront,bsIr;
float bsStrobe(float f){return smoothstep(-.2,.35,sin(bsClock*f));}
float bsFloorAt(float s){
  if(s<${hall.s1}.)return ${hall.floor}.;
  if(s<${duct.rise[0]}.)return ${F}.;
  float t=clamp((s-${duct.rise[0]}.)/${duct.rise[1]-duct.rise[0]}.,0.,1.);return ${F}.+${duct.to-F}.*t*t*(3.-2.*t);
}
vec3 bsPools(vec3 w,vec3 n){
  float s=${ORIGIN}.-w.z,ax=abs(w.x);vec3 L=vec3(0.);vec3 cold=vec3(.86,.92,1.);
  float up=clamp(n.y,0.,1.),dn=clamp(-n.y,0.,1.);
  if(s<${hall.s1}.&&w.y>150.){
    float strip=exp(-pow(ax-18.,2.)/70.);
    L+=cold*strip*(.45+.55*up)*(.8+.2*step(.5,fract(s/12.)));
    L+=cold*.18*exp(-pow(w.y-212.,2.)/30.);
  }else if(s<${shaft.s1+8}.){
    float b=min(min(abs(w.y-205.),abs(w.y-160.)),min(min(abs(w.y-120.),abs(w.y-82.)),abs(w.y-40.)));
    L+=cold*exp(-b/7.5)*(1.-.6*up);
    L+=vec3(.2,.62,1.)*exp(-b/1.8)*.35;
    L+=cold*.35*exp(-max(w.y-18.,0.)/10.)*up;
  }else if(s<${gallery.s1}.){
    L+=cold*exp(-ax*ax/110.)*(.5+.5*up)*.85;
    L+=vec3(1.,.72,.32)*bsIr*exp(-abs(s-${irGate.s}.)/6.)*.8;
    L+=vec3(.2,.62,1.)*(1.-bsIr)*exp(-abs(s-${irGate.s}.)/6.)*.25;
  }else if(s<${vault.s1}.){
    float st=exp(-ax*ax/60.)+exp(-pow(ax-33.,2.)/60.)+exp(-pow(ax-59.,2.)/60.)+exp(-pow(ax-77.,2.)/40.)*.8;
    float seg=.6+.4*smoothstep(.15,.45,abs(fract((s-2.)/16.)-.5)*2.);
    L+=cold*st*seg*(w.y<46.?(.5+.5*up):(.4+.6*up))*.62;
    L+=cold*.22*dn*st;
    // Capsule glow on the floor and the walls of the aisles around each capsule.
    float cs=mod(s-290.+14.,28.)-14.,dx=min(abs(ax-20.),abs(ax-46.));
    float cd=length(vec2(cs,dx));
    if(s>274.&&s<678.&&w.y<46.)L+=vec3(.5,.84,1.)*exp(-max(cd-4.4,0.)/3.)*.6;
    float ds=mod(s-290.+16.,32.)-16.,dd=length(vec2(ds,ax-82.));
    if(s>274.&&s<666.&&w.y>=44.)L+=vec3(.5,.84,1.)*exp(-max(dd-4.,0.)/3.4)*.8;
  }else if(s<${duct.s0}.){
    float r=length(vec2(w.x,w.z-(${AZ})));
    float rings=exp(-pow(r-22.,2.)/20.)+exp(-pow(r-44.,2.)/20.)+exp(-pow(r-64.,2.)/16.);
    L+=cold*rings*(.35+.65*up)*.8;
    // The document screens' cold glow on the ring wall (dimmer: the wall stays dark iron between the screens).
    L+=vec3(.55,.75,1.)*exp(-max(${archive.r}.-r,0.)/6.)*.22*step(w.y,100.);
    L+=cold*.25*exp(-pow(r-9.,2.)/12.)*up;
    // The light column over the monolith washes the floor round its plinth.
    L+=vec3(.6,.82,1.)*exp(-max(r-6.,0.)/9.)*(.35+.65*up)*.55;
    // S16-POLISH: the alarm is the crimson door beacons' own pools (strobing), not a red wash over the whole wall.
    float dl=min(abs(s-${passage.s1+2}.),abs(s-${archive.s+archive.r-2}.));
    L+=vec3(1.,.13,.1)*bsAlarm*bsStrobe(6.3)*exp(-length(vec2(dl,ax-${passage.half+3}.))/7.)*exp(-abs(w.y-${passage.ceil+4}.)/10.)*1.4;
  }else if(s<${chamber.s0}.){
    // Warm work lamps on the ribs (always); the crimson alarm beacons light only their own patch of wall, flashing.
    float rib=exp(-pow(mod(s-${duct.s0}.,40.)-20.,2.)/34.);
    L+=vec3(.92,.9,.84)*.38*rib*(.4+.6*smoothstep(.0,.9,ax/${duct.half}.));
    L+=vec3(.6,.75,.9)*.06;
    float bs=mod(s-${duct.s0+20}.,40.)-20.,by=bsFloorAt(s)+${duct.clear-4}.;
    L+=vec3(1.,.12,.08)*bsAlarm*bsStrobe(7.)*exp(-length(vec2(bs,(ax-${duct.half}.)*1.6))/4.)*exp(-abs(w.y-by)/5.)*2.2;
    // Fan housings breathe a dull heat glow; the fire front (danger) burns orange-red behind the pilot.
    float fs=mod(s-${duct.s0+30}.,40.)-20.;
    L+=vec3(1.,.5,.2)*.22*exp(-length(vec2(fs,w.y-bsFloorAt(s)-16.))/8.)*smoothstep(${duct.half-8}.,${duct.half}.,ax);
    if(bsFront>-1000.)L+=vec3(1.,.4,.12)*exp(-max(s-bsFront,0.)/24.)*step(bsFront-30.,s)*1.3;
  }else if(s<${chamber.s1}.){
    vec2 g=vec2(mod(w.x+70.,35.)-17.5,mod(s-${chamber.s0}.,36.)-18.);
    L+=cold*exp(-dot(g,g)/140.)*(.4+.6*up)*.7;
    L+=cold*.12*dn;
    float ls=mod(s-${chamber.s0+20}.,34.)-17.;
    L+=vec3(1.,.13,.1)*bsAlarm*bsStrobe(6.)*exp(-length(vec2(ls,(ax-${chamber.half}.)*1.4))/4.5)*exp(-abs(w.y-${chamber.floor+30}.)/6.)*2.2;
    L+=vec3(1.,.97,.9)*exp(-max(${chamber.s1}.-s,0.)/18.)*.6;
  }else{
    // The vent: daylight from the top, the sun's slant on the east face high up, a cool bounce below.
    float sky=smoothstep(120.,215.,w.y);
    L+=vec3(.75,.82,.92)*(.03+sky*sky*.5)*(.6+.4*up);
    L+=vec3(1.,.95,.84)*smoothstep(-.3,-.8,n.x)*smoothstep(150.,205.,w.y+bsNoise(w.zy*.08)*14.)*1.1;
  }
  return L;
}
// S16-POLISH fake reflection on the wet black floors (no probe, no extra pass): the view ray mirrored about the floor is
// followed to the fixtures that are drawn (ceiling strips and ring lights, the capsules' glow columns, the archive's
// document screens, the monolith and its light column, the chamber's flood panels) and their pattern is read there,
// softened with the distance along the mirrored ray and broken by the floor's ripples.
// A band that blurs with distance but keeps its energy (a far reflection spreads dimmer instead of washing the floor).
float bsBand(float d,float h,float soft){soft=min(soft,6.);return (1.-smoothstep(h,h+soft,d))*h/(h+soft*.5);}
vec3 bsReflect(vec3 w,float wet){
  vec3 v=normalize(w-cameraPosition);vec3 r=vec3(v.x,-v.y,v.z);
  vec2 rp=vec2(bsNoise(w.xz*.31+bsClock*.04),bsNoise(w.xz*.31+5.3-bsClock*.03))-.5;
  r.xz+=rp*(.006+.022*(1.-wet));r=normalize(r);
  if(r.y<.004)return vec3(0.);
  float s=${ORIGIN}.-w.z,soft=.05+.12*(1.-wet);vec3 R=vec3(0.);
  if(s<${hall.s1}.&&w.y>150.){
    float t=(${hall.ceil}.-.3-w.y)/r.y;vec3 p=w+r*t;float ps=${ORIGIN}.-p.z,bw=.25+t*soft;
    float seg=bsBand(abs(fract((ps-(${hall.s0+9}.))/12.+.5)-.5)*12.,4.5,bw);
    R+=vec3(.9,.95,1.)*bsBand(abs(abs(p.x)-18.),.7,bw)*seg*2.2;
  }else if(s>${gallery.s0}.&&s<${gallery.s1}.){
    float t=(${gallery.ceil}.-.3-w.y)/r.y;vec3 p=w+r*t;float ps=${ORIGIN}.-p.z,bw=.25+t*soft;
    R+=vec3(.9,.95,1.)*bsBand(abs(p.x),.7,bw)*bsBand(abs(fract((ps-${gallery.s0+12}.)/10.+.5)-.5)*10.,3.5,bw)*2.;
  }else if(s>${vault.s0}.&&s<${vault.s1}.){
    float t=(${vault.ceil}.-.3-w.y)/r.y;vec3 p=w+r*t;float ps=${ORIGIN}.-p.z,bw=.3+t*soft;
    float ax=abs(p.x),xd=min(min(ax,abs(ax-33.)),min(abs(ax-59.),abs(ax-77.)));
    // The decks (from x 62 out, 44 m up) hide the outer strips from the floor below them.
    float hid=step(${vault.deckInner}.,abs(w.x+r.x*(${vault.deckBottom}.-w.y)/r.y))*step(w.y,${vault.deckBottom}.);
    R+=vec3(.9,.95,1.)*bsBand(xd,.65,bw)*bsBand(abs(fract((ps-${vault.s0+18}.)/16.+.5)-.5)*16.,6.,bw)*1.8*(1.-hid);
    // The capsules' pale cyan columns (two heights along the mirrored ray, both read).
    for(int i=0;i<2;i++){
      float h=${F}.+(i==0?9.:21.);if(w.y>h)continue;
      float tc=(h-w.y)/r.y;vec3 q=w+r*tc;float qs=${ORIGIN}.-q.z;
      float cs=mod(qs-290.+14.,28.)-14.,dx=min(abs(abs(q.x)-20.),abs(abs(q.x)-46.));
      float in_=step(274.,qs)*step(qs,678.);
      R+=vec3(.42,.78,1.)*bsBand(length(vec2(cs,dx)),3.8,.6+tc*soft*1.4)*in_*1.3;
    }
  }else if(s>${passage.s1-2}.&&s<${duct.s0}.){
    vec2 c=vec2(${f1(archiveCenter.x)},${AZ}),q=w.xz-c,rx=r.xz;float a=dot(rx,rx),b=dot(q,rx),cc=dot(q,q)-${f1(archive.r-.1)}*${f1(archive.r-.1)};
    float tw=1e5;if(cc<0.&&a>1e-5)tw=(-b+sqrt(b*b-a*cc))/a;
    float tcl=(${archive.ceil}.-.6-w.y)/r.y;
    // Ceiling ring lights.
    if(tcl<tw){vec3 p=w+r*tcl;float rr=length(p.xz-c),bw=.25+tcl*soft;
      R+=vec3(.92,.96,1.)*bsBand(min(min(abs(rr-22.),abs(rr-44.)),abs(rr-64.)),.55,bw)*2.4;}
    else if(tw<1e4){
      // Document screens on the ring wall (four rows, three a segment; none in the two doorways).
      vec3 p=w+r*tw;vec2 d=p.xz-c;float ang=atan(d.x,d.y),seg=6.2831853/${archive.sides}.;
      float k=floor(ang/seg),mid=(k+.5)*seg,off=(ang-mid)*${archive.r}.,col=floor(off/7.2+.5);
      float gap=abs(atan(sin(mid),cos(mid)));float wall=step(${f1(Math.PI/archive.sides*2.01)},gap)*step(${f1(Math.PI/archive.sides*2.01)},3.14159265-gap);
      float bw=.2+tw*soft;
      float sx=bsBand(abs(off-col*7.2),3.3,bw)*step(abs(col),1.);
      float yy=p.y-${archive.floor+20}.,row=floor(yy/16.+.5);
      float sy=bsBand(abs(yy-row*16.),6.5,bw)*step(0.,row)*step(row,3.);
      R+=vec3(.66,.8,.92)*sx*sy*wall*1.25*step(p.y,${archive.ceil}.);
    }
    // The monolith (black, thin white seams) in front of the rest, and the light column above it.
    vec2 m0=c-vec2(6.),m1=c+vec2(6.);vec2 inv=1./(abs(rx)+1e-5)*sign(rx+1e-7);
    vec2 t0=(m0-w.xz)*inv,t1=(m1-w.xz)*inv;vec2 tn=min(t0,t1),tf=max(t0,t1);
    float tin=max(tn.x,tn.y),tout=min(tf.x,tf.y);
    if(tout>max(tin,0.)&&w.y+r.y*tin<${monolith.h}.&&tin<min(tw,tcl)){
      vec3 p=w+r*tin;float face=tn.x>tn.y?p.z:p.x;
      float ln=bsLine(bsEdge(face,1.7),.05+tin*soft*.02)*step(.35,bsHash(vec2(floor(face/1.7),7.)));
      R=vec3(.8,.9,1.)*ln*.6;
    }
    float tca=max(-b/max(a,1e-5),0.);vec2 cl=q+rx*tca;float ya=w.y+r.y*tca;
    R+=vec3(.6,.82,1.)*exp(-dot(cl,cl)/6.)*step(${monolith.h}.,ya)*step(ya,${archive.ceil}.)*1.4;
  }else if(s>${chamber.s0}.&&s<${chamber.s1}.){
    float t=(${chamber.ceil}.-.3-w.y)/r.y;vec3 p=w+r*t;float ps=${ORIGIN}.-p.z,bw=.3+t*soft;
    vec2 g=vec2(mod(p.x+70.,35.)-17.5,mod(ps-${chamber.s0+18}.,36.)-18.);
    R+=vec3(.95,.97,1.)*bsBand(abs(g.x),5.,bw)*bsBand(abs(g.y),3.,bw)*step(abs(p.x),${chamber.half-10}.)*1.7;
  }
  float F=.04+.96*pow(1.-r.y,5.);
  return R*mix(.3,.9,wet)*(.3+.7*F);
}
`;
function eyeClip(material,tag){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace(/void main\s*\(\s*\)\s*\{/,'$&\nif(gl_FragCoord.w>1.)discard;\n');
  };
  material.customProgramCacheKey=()=>key+'-black-'+tag;
  return material;
}
// --- the S2 surface ----------------------------------------------------------------------------------------------------
// aKind: 0 drilled basalt (shaft), 1 black-iron bunker panels (walls; ceilings when facing down), 2 brushed steel (hatches,
// gates, decks, rings, rails; tone > .9 adds the amber hazard chevrons), 3 the floors (tiles, gratings, Gem's sapphire
// route chevrons, aisle lines), 4 surgical white ceramic (archive band, consoles, light frames), 5 the glossy black monolith,
// 6 frosted cryo glass (capsules: pale cyan glow, dark machine core), 7 soot-black duct steel. The red channel carries a tone.
function surfaceMaterial(state){
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.8,metalness:.05});
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{bsClock:state.clock,bsAlarm:state.alarm,bsFront:state.front,bsIr:state.ir,bsEye:state.eye});
    shader.vertexShader='attribute float aKind;varying float bsKind;varying vec3 bsWorld;varying vec3 bsN;varying vec2 bsUv;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nbsKind=aKind;bsUv=uv;')
        .replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
        vec4 bsW=vec4(transformed,1.);
        #ifdef USE_INSTANCING
        bsW=instanceMatrix*bsW;
        #endif
        bsWorld=(modelMatrix*bsW).xyz;
        mat3 bsM=mat3(modelMatrix);
        #ifdef USE_INSTANCING
        bsM=bsM*mat3(instanceMatrix);
        #endif
        bsN=normalize(bsM*objectNormal);`);
    shader.fragmentShader='uniform vec3 bsEye;varying float bsKind;varying vec3 bsWorld;varying vec3 bsN;varying vec2 bsUv;\nvec3 bsGlow;float bsRough,bsMetal,bsLit,bsSpec;\n'+glsl+pools+
      shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 w=bsWorld,n=normalize(bsN),an=abs(n);float kind=floor(bsKind+.5);float tone=diffuseColor.r;
      vec3 v=normalize(w-cameraPosition);float fres=pow(1.-clamp(dot(-v,n),0.,1.),3.);
      vec2 side=an.x>an.z?w.zy:w.xy;float s=${ORIGIN}.-w.z;
      bsGlow=vec3(0.);bsRough=.8;bsMetal=.05;
      // S16-POLISH: underground, the stage's key and sky light only graze the iron (the fixtures' pools carry the light);
      // up the vent and on the surface the daylight lights it fully.
      // (the vent's lower walls stay dim: the day only reaches far down as the bounce the pools carry; the chamber's
      // commander stands against them.)
      bsLit=kind>9.5?mix(.1,1.,smoothstep(150.,214.,w.y)):kind>5.5&&kind<6.5?.15:.26;
      // No sun underground: its highlight on the wet floors read as white blotches; the mirrored fixtures carry the gloss.
      bsSpec=kind>9.5?bsLit:.06;
      vec3 c=diffuseColor.rgb;
      vec2 q=min(bsUv,1.-bsUv);float bevel=1.-smoothstep(.004,.02,min(q.x,q.y));
      vec3 light=bsPools(w,n);
      if(kind<.5){
        // Drilled basalt: dark rock with uneven drill striations, the boring tool's horizontal rings, hairline cracks,
        // wet seeps running down, a few dull mineral glints.
        float drill=bsNoise(vec2(side.x*.45,w.y*.012))*.6+bsNoise(vec2(side.x*2.2,w.y*.03))*.4;
        c=mix(vec3(.026,.028,.032),vec3(.08,.08,.088),bsFbm(side*.06+tone*5.));
        c*=.72+.5*drill;
        float bore=bsLine(bsEdge(w.y+bsNoise(side*.05)*1.4,1.6),.05);c*=1.-.28*bore;
        float crack=bsLine(abs(bsNoise(vec2(side.x*.35,w.y*.22))-.5),.012);c*=1.-.5*crack;
        float wet=smoothstep(.56,.86,bsFbm(vec2(side.x*.13,w.y*.012-bsClock*.008)));
        c=mix(c,c*.6,wet*.5);bsRough=mix(.9,.25,wet);bsMetal=0.;
        c+=vec3(.06,.065,.07)*step(.993,bsHash(floor(side*2.3)));
        bsGlow+=c*light*1.2+c*.04;
        bsGlow+=light*wet*.06*fres;
      }else if(kind<1.5){
        // Black-iron bunker panels: uneven panel rows per column, per-panel tone, recessed seams with bevel light,
        // barcode strips and containment marks on a few panels, status lamps, scuffed edges. Down-facing: ceiling coffers.
        if(n.y<-.6){
          vec2 g=w.xz;float cg=min(bsEdge(g.x,8.),bsEdge(g.y,8.));
          float cell=bsHash(floor(g/8.)+tone*4.);
          c=mix(vec3(.05,.055,.065),vec3(.1,.105,.115),cell);
          c*=1.-.5*bsLine(cg,.12);c+=vec3(.06)*(1.-smoothstep(.12,.4,cg))*(1.-bsLine(cg,.12));
          float duct=bsLine(abs(fract(g.x/24.+.13)-.5)*24.,1.4)*step(.5,bsHash(vec2(floor(g.y/30.),3.)));
          c=mix(c,vec3(.14,.15,.17),duct*.6);
          bsRough=.6;bsMetal=.4;
        }else{
          float cw=5.+2.*bsHash(vec2(floor(side.x/7.),tone*3.));float col=floor(side.x/cw);
          float rh=2.4+3.8*bsHash(vec2(col,tone*7.+1.)),off=bsHash(vec2(col,3.))*rh;
          float row=floor((w.y+off)/rh);vec2 cell=vec2(col,row);float h=bsHash(cell+tone*3.);
          vec2 u=vec2(fract(side.x/cw),fract((w.y+off)/rh));
          float sd=min(min(u.x,1.-u.x)*cw,min(u.y,1.-u.y)*rh);
          float seam=bsLine(sd,.045);
          c=mix(vec3(.036,.04,.048),vec3(.095,.1,.112),h)*(.9+.2*bsNoise(side*.6+h*9.));
          c+=vec3(.065)*(1.-smoothstep(.05,.22,sd))*(1.-seam);
          c*=1.-.65*seam;
          // Barcode strip (uneven bars) across the middle of some panels.
          if(h>.8){float bx=u.x*cw*7.,bar=step(.45,bsHash(vec2(floor(bx),cell.x*3.+cell.y)));
            float band=step(.36,u.y)*step(u.y,.62)*step(.12,u.x)*step(u.x,.88);
            c=mix(c,vec3(.62,.64,.66),bar*band*.85);}
          // Containment marks: a pale block glyph row on a few panels (abstract, no letters).
          if(h<.1){vec2 gq=floor(vec2(u.x*cw*1.6,u.y*rh*1.4));float gl=step(.5,bsHash(gq+cell*7.))*step(.2,u.y)*step(u.y,.5)*step(.1,u.x)*step(u.x,.7);
            c=mix(c,vec3(.55,.57,.6),gl*.7);}
          // Scuffs along the lower edge, grime runs from the seams.
          c*=1.-.25*smoothstep(.55,.9,bsNoise(vec2(side.x*.5,w.y*2.)))*(1.-smoothstep(0.,1.6,sd));
          float lamp=step(.94,bsHash(cell+5.))*step(.05,u.x)*step(u.x,.09)*step(.82,u.y)*step(u.y,.9);
          bsGlow+=mix(vec3(.3,.75,1.),vec3(.9,.95,1.),step(.5,bsHash(cell)))*lamp*1.2;
          bsRough=.62-.2*h;bsMetal=.35;
        }
        bsGlow+=c*light*1.05+c*.05;
        bsGlow+=light*.05*fres;
      }else if(kind<2.5){
        // Brushed steel; hazard-edged doors (tone > .9): amber and black chevrons along the edge band.
        float brush=bsNoise(vec2(side.x*9.,side.y*.25))*.5+bsNoise(vec2(side.x*.8,side.y*.08))*.5;
        c=vec3(.26,.28,.31)*(.82+.36*brush);
        float seam=bsLine(min(bsEdge(side.x,3.),bsEdge(side.y,2.)),.03);c*=1.-.4*seam;
        c+=bevel*vec3(.22);
        if(tone>.9){vec2 g=an.y>.5?w.xz:side;float edge=min(min(q.x,1.-q.x),min(q.y,1.-q.y));
          float band=1.-smoothstep(.06,.075,edge);float chev=step(.5,fract((g.x+g.y)/3.));
          c=mix(c,mix(vec3(.02),vec3(.75,.48,.1),chev),band);}
        c*=1.-.2*smoothstep(.6,.9,bsNoise(side*1.3));
        bsRough=.38;bsMetal=.75;
        bsGlow+=c*light*.9+c*.04;
      }else if(kind<3.5){
        // Floors: 4 m dark concrete tiles with steel seams and wet patches; the vault aisles' white lines; the duct
        // grating; Gem's sapphire chevrons along the route (orbital marking) until the alarm.
        // Staggered slabs (4 m rows, 6-10 m long, each row offset) so no square grid repeats; macro grime and wear.
        vec2 g=w.xz;float rowi=floor(g.x/4.),len=6.+4.*bsHash(vec2(rowi,7.));
        float sl=(g.y+bsHash(vec2(rowi,3.))*len)/len;float tid=bsHash(vec2(rowi,floor(sl)));
        c=mix(vec3(.075,.078,.082),vec3(.13,.132,.136),tid)*(.86+.28*bsFbm(g*.08))*(.92+.16*bsNoise(g*.9));
        float seam=bsLine(min(bsEdge(g.x,4.),min(fract(sl),1.-fract(sl))*len),.04);c=mix(c,vec3(.04),seam*.45);
        c*=1.-.22*smoothstep(.55,.85,bsFbm(g*.025+5.));
        float wet=smoothstep(.42,.72,bsFbm(g*.05+tone));
        bsRough=mix(.7,.18,wet);bsMetal=.1;
        if(s>${duct.s0}.&&s<${chamber.s0}.){
          float gr=bsLine(bsEdge(g.x,.9),.08)+bsLine(bsEdge(g.y,.9),.08);c=mix(vec3(.05,.045,.04),vec3(.14,.12,.1),tid)*(1.-.5*min(gr,1.));
          bsRough=.55;bsMetal=.5;
        }
        if(s>${vault.s0}.&&s<${vault.s1}.){
          float lane=min(min(abs(abs(w.x)-33.),abs(w.x)),abs(abs(w.x)-59.));
          // (first cut: bsLine(lane-6) without abs painted every aisle 12 m wide pale grey: the white floor)
          c=mix(c,vec3(.55,.57,.6),bsLine(abs(lane-6.),.12)*.7);
        }
        // Gem's orbital route marking: dashed sapphire chevrons down the middle of the route.
        float ch=abs(fract((s+abs(w.x)*.8)/9.)-.5);
        float mk=bsLine(abs(ch-.25),.035)*step(abs(w.x),3.2)*(1.-bsAlarm)*step(s,${duct.s0}.);
        bsGlow+=vec3(.12,.55,1.)*mk*(.55+.25*sin(bsClock*2.+s*.2));
        // S16-POLISH: wet black stone (darker, glossy where wet) carries the fixtures' mirrored light.
        float inDuct=step(${duct.s0}.,s)*step(s,${chamber.s0}.);
        c*=mix(.62,1.,inDuct);
        float shine=mix(.7,1.,wet)*(1.-inDuct*.6);
        bsGlow+=c*light*.8+c*.03;
        bsGlow+=light*(1.-bsRough)*.035;
        bsGlow+=bsReflect(w,mix(.3,1.,wet))*shine;
        // The archive floor: Gem's holo rings round the monolith (sapphire, slowly turning ticks) and radial traces.
        if(s>${passage.s1}.&&s<${duct.s0}.){
          vec2 d=w.xz-vec2(${f1(archiveCenter.x)},${AZ});float rr=length(d),an=atan(d.x,d.y);
          float ring=bsLine(abs(rr-14.),.06)+bsLine(abs(rr-26.),.05)*step(.3,fract(an*12./6.2831853+bsClock*.03))
            +bsLine(abs(rr-38.),.08)*step(.55,fract(an*36./6.2831853-bsClock*.05))+bsLine(abs(rr-19.),.03);
          float tick=bsLine(abs(fract(an*48./6.2831853-bsClock*.02)-.5),.012*48./max(rr,1.))*step(abs(rr-31.),2.5);
          float spoke=bsLine(abs(fract(an*8./6.2831853)-.5)*rr*6.2831853/8.,.05)*step(14.,rr)*step(rr,${archive.r-6}.)*step(.5,fract(rr/6.-bsClock*.12));
          bsGlow+=vec3(.15,.6,1.)*(ring*.85+tick*.7+spoke*.45)*(.75+.25*sin(bsClock*1.7))*(1.-bsAlarm*.5);
        }
      }else if(kind<4.5){
        // Surgical white ceramic: large clean panels, thin seams, a faint gloss and handling marks.
        float seam=bsLine(min(bsEdge(side.x,2.4),bsEdge(side.y,1.8)),.025);
        c=vec3(.5,.52,.54)*(.94+.1*bsNoise(side*1.4+tone*4.));c*=1.-.35*seam;c+=bevel*vec3(.12);
        c*=1.-.12*smoothstep(.6,.9,bsNoise(side*3.));
        bsRough=.32;bsMetal=.05;
        bsGlow+=c*light*.85+c*.06;bsGlow+=light*.08*fres;
      }else if(kind<5.5){
        // The monolith: glossy black, thin white seam light running up its faces in uneven columns, pulsing slowly;
        // the white ring lights reflected along its edges.
        float col=floor(side.x/1.7);float on=step(.35,bsHash(vec2(col,7.)));
        float ln=bsLine(bsEdge(side.x,1.7),.03)*on;float run=smoothstep(.2,.6,fract(w.y/31.+bsHash(vec2(col,2.))-bsClock*.05));
        c=vec3(.012,.013,.016);
        bsGlow+=vec3(.85,.93,1.)*ln*(.25+.75*run)*(1.+bsAlarm*.5);
        bsGlow+=vec3(.55,.65,.78)*fres*.22;bsGlow+=light*.04;
        bsRough=.12;bsMetal=.6;
      }else if(kind<6.5){
        // Frosted cryo glass: pale cyan glow rising to the top, a darker machine core in the middle, frost and drips.
        // S16-POLISH: the vessel holds a cyan liquid to a meniscus near the top (gas and frost above it), streams of
        // bubbles rising through it, a dark machine core on its stem (no figure), the glass rim lit where it meets the caps.
        float base=tone<.5?${vault.floor}.:${vault.deck}.,hgt=tone<.5?28.:24.;float y=clamp((w.y-base)/hgt,0.,1.);
        float ang=atan(n.z,n.x),face=clamp(dot(-v,n),0.,1.);
        float frost=bsFbm(vec2(ang*3.,w.y*.25));
        float level=.84+.012*sin(bsClock*1.3+ang*3.);
        float liquid=smoothstep(level+.006,level-.006,y);
        float drip=bsLine(abs(fract(ang*6.+bsNoise(vec2(w.y*.2,1.))*.2)-.5),.03)*(1.-liquid);
        float core=smoothstep(.2,.32,y)*(1.-smoothstep(.62,.72,y))*smoothstep(.55,.9,face);
        float coreBand=bsLine(abs(fract(y*14.)-.5),.06)*core;
        // Bubbles: columns round the glass, each a train of small discs rising at its own pace.
        float col=floor(ang*4.);vec2 bq=vec2(fract(ang*4.)-.5,w.y*1.6-bsClock*(1.1+.8*bsHash(vec2(col,3.)))+bsHash(vec2(col,9.))*20.);
        vec2 bc=vec2(bq.x+.18*sin(bq.y*1.7+col),fract(bq.y)-.5);float br=.035+.03*bsHash(vec2(col,floor(bq.y)));
        float bub=(1.-smoothstep(br-.03,br+.01,length(bc*vec2(2.,1.))))*step(.55,bsHash(vec2(col,floor(bq.y)+.5)))*liquid*face;
        vec3 fluid=mix(vec3(.08,.42,.62),vec3(.36,.8,1.),smoothstep(0.,level,y));
        c=vec3(.3,.4,.46);
        bsGlow+=fluid*liquid*(.55+.3*frost)*(1.-.75*core);
        bsGlow+=vec3(.55,.7,.8)*(1.-liquid)*(.28+.3*frost);
        bsGlow+=vec3(.75,.95,1.)*bsLine(abs(y-level),.004)*.9;
        bsGlow+=vec3(.85,.97,1.)*bub*.8;
        bsGlow+=vec3(.05,.08,.1)*coreBand;
        bsGlow+=vec3(.6,.88,1.)*(smoothstep(.08,0.,y)+smoothstep(.93,1.,y))*.9;
        bsGlow+=vec3(.6,.85,1.)*fres*.4+vec3(.7,.9,1.)*drip*.22;bsRough=.08;bsMetal=0.;
      }else if(kind<7.5){
        // Soot-black duct steel: plates of uneven size with rivet rows, blued heat tint, soot plumes rising from the fans
        // and the rib joints, oily streaks, a horizontal service-duct band and hazard stencils low on the walls.
        float pw=4.+3.*bsHash(vec2(floor(side.y/3.5),tone*5.));
        float seam=bsLine(min(bsEdge(side.x,pw),bsEdge(side.y,3.5)),.04);
        float pl=bsHash(floor(side/vec2(pw,3.5))+tone*2.);
        c=mix(vec3(.035,.034,.036),vec3(.1,.092,.086),pl)*(.85+.3*bsNoise(side*.9));
        c*=1.-.6*seam;c+=bevel*vec3(.1);
        float fs=mod(s-${duct.s0+30}.,40.)-20.,fy=w.y-bsFloorAt(s)-16.;
        float plume=smoothstep(9.,2.,abs(fs+fy*.12))*smoothstep(-6.,4.,fy)*step(.5,an.x);
        float soot=max(smoothstep(.4,.8,bsFbm(vec2(side.x*.08,w.y*.03-s*.004))),plume*smoothstep(.2,.7,bsFbm(vec2(side.x*.3,w.y*.08))));
        c*=1.-.6*soot;
        float rib=smoothstep(5.,.5,abs(mod(s-${duct.s0}.,20.)-10.));c*=1.-.35*rib*smoothstep(.3,.8,bsNoise(vec2(side.x*.5,w.y*.3)));
        c+=vec3(.05,.035,.06)*smoothstep(.62,.95,bsNoise(side*.17+3.))*(1.-soot);
        c+=vec3(.07,.045,.02)*smoothstep(.65,.95,bsNoise(side*.2))*(1.-soot);
        float streak=smoothstep(.75,.95,bsNoise(vec2(side.x*1.7,w.y*.05)))*(1.-soot);c*=1.-.3*streak;
        float rivet=step(.82,fract(side.x*1.6))*step(.82,fract(side.y*1.6))*bsLine(min(bsEdge(side.y,3.5),bsEdge(side.x,pw)),.25);
        c+=vec3(.1)*rivet;
        float lowY=w.y-bsFloorAt(s);
        if(an.x>.5&&lowY>2.&&lowY<3.2){float chv=step(.5,fract((side.x+lowY)/1.6));c=mix(vec3(.03),vec3(.55,.36,.06),chv*.8)*(1.-.5*soot);}
        bsRough=.62;bsMetal=.55;
        bsGlow+=c*light*1.05+c*.03;bsGlow+=light*.05*fres;
      }else if(kind<8.5){
        // Filter banks and louvred machinery: deep horizontal slats with dark gaps and a cold inner glow, a bolted frame,
        // a status lamp column, soot over the top vents.
        vec2 p=side;float slat=fract(p.y/.85);
        float gap=smoothstep(.62,.7,slat)*(1.-smoothstep(.9,.98,slat));
        float frame=1.-smoothstep(.01,.03,min(q.x,q.y));
        float div=bsLine(bsEdge(p.x,6.),.12);
        c=vec3(.11,.115,.12)*(.85+.3*bsNoise(p*.7));c*=1.-.8*gap;c=mix(c,vec3(.2,.21,.22),max(frame,div));
        c*=1.-.4*smoothstep(.5,.9,bsFbm(vec2(p.x*.2,p.y*.1)));
        bsGlow+=vec3(.25,.6,.9)*gap*(1.-max(frame,div))*.12*(.7+.3*sin(bsClock*1.3+p.x));
        float lamp=bsLine(bsEdge(p.y,1.6),.18)*bsLine(abs(fract(p.x/6.)-.08)*6.,.16);
        bsGlow+=mix(vec3(.3,.8,1.),vec3(1.,.15,.1)*bsStrobe(5.),bsAlarm)*lamp*.9;
        bsRough=.55;bsMetal=.6;
        bsGlow+=c*light*.95+c*.03;
      }else if(kind<9.5){
        // An exhaust fan behind its grille: the blades turn (shader), a dark hub, warm heat glow showing between them.
        float sc=${duct.s0+30}.+40.*floor((s-${duct.s0+30}.)/40.+.5);
        vec2 d=vec2(s-sc,w.y-bsFloorAt(sc)-16.);float rr=length(d),a=atan(d.y,d.x);
        float spin=bsClock*(3.2+.6*sign(w.x));
        float blade=smoothstep(.55,.45,abs(fract((a+spin+rr*.06)*7./6.2831853)-.5)*2.)*step(1.5,rr);
        float grille=max(bsLine(bsEdge(rr,1.15),.05),bsLine(min(abs(d.x),abs(d.y)),.07))*step(rr,6.4);
        float rim=smoothstep(6.1,6.4,rr);
        c=mix(vec3(.02,.018,.016),vec3(.13,.12,.11),blade);c=mix(c,vec3(.2,.2,.21),max(grille,rim));
        c=mix(c,vec3(.06),step(rr,1.5));
        bsGlow+=vec3(1.,.48,.16)*(1.-blade)*(1.-grille)*(1.-rim)*step(1.5,rr)*.28*(1.+bsAlarm*.5);
        bsRough=.5;bsMetal=.7;bsGlow+=c*light*.9;
      }else if(kind<10.5){
        // The vent shaft: poured concrete in formwork lifts, tie holes, rust and rain streaks running down, darker below.
        vec2 p=side;float lift=bsLine(bsEdge(p.y,2.4),.03),panel=bsLine(bsEdge(p.x,4.8),.025);
        c=vec3(.3,.3,.29)*(.8+.35*bsFbm(p*.15))*(.9+.15*bsNoise(p*2.3));
        c*=1.-.25*max(lift,panel);
        float tie=1.-smoothstep(.05,.09,length(vec2(fract(p.x/1.2)-.5,fract(p.y/1.2)-.5)*1.2));c*=1.-.4*tie;
        float rain=smoothstep(.55,.85,bsNoise(vec2(p.x*1.3,p.y*.02)))*smoothstep(.3,.9,bsNoise(vec2(p.x*.2,p.y*.05+3.)));
        c*=1.-.45*rain;c+=vec3(.08,.035,.01)*smoothstep(.7,.95,bsNoise(vec2(p.x*.9,p.y*.04+7.)));
        c*=mix(.45,1.,smoothstep(120.,210.,w.y));
        // Above ground (the bunker blocks): a dark glazed band, roof parapet line, louvre vents, a stencil block.
        if(w.y>${vent.top+1}.){float hy=w.y-${vent.top}.;
          float band=step(4.,hy)*step(hy,6.2)*step(.25,fract(p.x/5.));c=mix(c,vec3(.05,.06,.07)+vec3(.15,.18,.2)*fres,band);
          c*=1.-.35*bsLine(bsEdge(hy,8.),.12);
          float louv=step(1.,hy)*step(hy,2.6)*step(.82,fract(p.x/9.))*step(.5,fract(hy*3.));c*=1.-.6*louv;}
        bsRough=.85;bsMetal=0.;
        bsGlow+=c*light*.9;
      }else{
        // The surface apron round the vent: weathered concrete slabs with expansion joints, a hazard ring at the vent
        // collar, oil stains and grit, grading to rough ground further out.
        vec2 g=w.xz;float rv=max(abs(w.x)-${vent.half+8}.,abs(s-${(vent.s0+vent.s1)/2}.)-${(vent.s1-vent.s0)/2+8}.);
        float slab=bsLine(min(bsEdge(g.x,9.),bsEdge(g.y,9.)),.05);
        c=vec3(.42,.42,.4)*(.8+.3*bsFbm(g*.05))*(.92+.12*bsNoise(g*1.7));c*=1.-.3*slab;
        float far=smoothstep(40.,160.,rv);c=mix(c,vec3(.25,.25,.22)*(.7+.5*bsFbm(g*.02+4.)),far);
        float stain=smoothstep(.6,.85,bsFbm(g*.04+9.));c*=1.-.35*stain;
        float hz=step(rv,4.)*step(0.,rv);c=mix(c,mix(vec3(.04),vec3(.78,.55,.1),step(.5,fract((g.x+g.y)/3.))),hz);
        // The service road out from the vent (asphalt, a dashed yellow centre line, tyre marks) and the perimeter's
        // painted bays.
        float road=step(abs(w.x+.3*sin(s*.01)),11.)*step(4.,rv);
        c=mix(c,vec3(.09,.09,.095)*(.8+.4*bsNoise(g*.6)),road);
        c=mix(c,vec3(.8,.62,.12),road*bsLine(abs(w.x+.3*sin(s*.01)),.15)*step(.45,fract(s/8.)));
        c*=1.-.25*road*bsLine(abs(abs(w.x+.3*sin(s*.01))-5.)-.1*bsNoise(g*.3),.5);
        float bay=step(rv,60.)*step(14.,rv)*(1.-road)*bsLine(bsEdge(g.x+g.y*.0,12.),.12)*step(.5,fract(g.y/40.));
        c=mix(c,vec3(.75,.75,.7),bay*.6);
        bsRough=.9;bsMetal=0.;
      }
      diffuseColor.rgb=c;`)
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=bsGlow;')
      .replace('#include <lights_fragment_end>','#include <lights_fragment_end>\nreflectedLight.directDiffuse*=bsLit;reflectedLight.indirectDiffuse*=bsLit;reflectedLight.directSpecular*=bsSpec;reflectedLight.indirectSpecular*=bsSpec;')
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(bsRough,.05,1.);')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=clamp(bsMetal,0.,1.);');
  };
  m.customProgramCacheKey=()=>'black-surface-s2';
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
function instanced(name,geometry,material,rows,kind,tints=.5){
  const g=geometry.index?geometry.toNonIndexed():geometry;if(g!==geometry)geometry.dispose();
  const n=g.attributes.position.count;
  g.setAttribute('color',new T.BufferAttribute(new Float32Array(n*3).fill(typeof tints==='number'?tints:.5),3));
  g.setAttribute('aKind',new T.BufferAttribute(new Float32Array(n).fill(kind),1));
  const mesh=new T.InstancedMesh(g,material,rows.length);mesh.name=name;
  rows.forEach((m,i)=>mesh.setMatrixAt(i,m));
  mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
  return mesh;
}
const matrixOf=(x,y,z,sx,sy,sz,rx=0,ry=0,rz=0)=>{identity.position.set(x,y,z);identity.rotation.set(rx,ry,rz);identity.scale.set(sx,sy,sz);identity.updateMatrix();return identity.matrix.clone();};
const boxOf=(b,tint,kind)=>[b.x,(b.bottom+b.h)/2,b.z,b.w,b.h-b.bottom,b.d,tint,kind];
const toneOf=k=>new T.Color(k,0,0).getHex();

// --- floors (drawn ground: the floor function) ---------------------------------------------------------------------------
function floors(material){
  const geos=[];
  // S16-POLISH: the flat floors are a few big quads (the surface shader draws everything from world position).
  const plane=(s0,s1,half,y)=>{const g=new T.PlaneGeometry(2*half,s1-s0,2,Math.ceil((s1-s0)/60)).rotateX(-Math.PI/2);
    g.translate(0,y,point((s0+s1)/2).z);return g;};
  geos.push(plane(hall.s0-8,hall.s1,hall.half+8,hall.floor));
  geos.push(plane(shaft.s0-8,duct.s0,vault.half+8,vault.floor));
  // The duct ramp and the chamber / vent floor follow the floor function along s.
  const g=new T.PlaneGeometry(2*(chamber.half+8),vent.s1+8-duct.s0,2,Math.ceil((vent.s1+8-duct.s0)/3)).rotateX(-Math.PI/2);
  const p=g.attributes.position,zc=point((duct.s0+vent.s1+8)/2).z;
  for(let i=0;i<p.count;i++){const z=p.getZ(i)+zc;p.setZ(i,z);p.setY(i,floorAt(ORIGIN-z));}
  g.computeVertexNormals();geos.push(g);
  const merged=mergeGeometries(geos.map(x=>x.index?x.toNonIndexed():x));
  for(const x of geos)x.dispose();
  const n=merged.attributes.position.count;
  merged.setAttribute('color',new T.BufferAttribute(new Float32Array(n*3).fill(.5),3));merged.setAttribute('aKind',new T.BufferAttribute(new Float32Array(n).fill(3),1));
  const mesh=new T.Mesh(merged,material);mesh.name='black-ground';return mesh;
}
// The daylight seen up the vent: a bright overcast sky (only the vent opens to it).
const SKY_R=1800;
function skyDome(){
  const m=new T.ShaderMaterial({side:T.BackSide,depthTest:false,depthWrite:false,fog:false,
    vertexShader:'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 vD;${glsl.replace(/float bsLine[^\n]*\n/,'')}
      void main(){vec3 d=normalize(vD);float up=d.y,az=atan(d.x,d.z);
        // S16-POLISH: a deeper zenith, layered cloud with lit tops, the sun's glow, two ridges of distant hills in haze.
        vec3 c=mix(vec3(.8,.85,.9),vec3(.34,.5,.74),smoothstep(-.02,.75,up));
        vec2 cp=d.xz/(max(d.y,.04)+.18);
        float k=bsFbm(cp*1.2+3.),k2=bsFbm(cp*3.1+9.);
        float cloud=smoothstep(.5,.8,k*.7+k2*.3)*smoothstep(.0,.35,up);
        c=mix(c,mix(vec3(.62,.66,.72),vec3(.97,.97,.96),smoothstep(.55,.9,k2)),cloud*.7);
        vec3 sun=normalize(vec3(.2,.5,-.34));float sd=max(dot(d,sun),0.);
        c+=vec3(1.,.9,.72)*(pow(sd,24.)*.5+pow(sd,4.)*.12);
        float r1=.035+.05*bsFbm(vec2(az*2.2,1.))+.02*bsNoise(vec2(az*9.,3.));
        float r2=.018+.035*bsFbm(vec2(az*3.7,5.))+.012*bsNoise(vec2(az*15.,7.));
        c=mix(c,vec3(.52,.58,.66),step(up,r1)*.85);
        c=mix(c,vec3(.36,.42,.46),step(up,r2)*.9);
        c=mix(c,vec3(.74,.79,.84),smoothstep(.06,-.01,up)*.5);
        gl_FragColor=vec4(c,1.);}`});
  const mesh=new T.Mesh(new T.SphereGeometry(SKY_R,32,16),m);mesh.name='black-sky-dome';mesh.renderOrder=-30;mesh.frustumCulled=false;
  return mesh;
}
// Document screens (archive wall, terminals): pages with lines of text bars and redaction blocks, a slow scroll and a
// flicker; a crimson header band once the self-destruct runs (danger). One instanced quad set; the seed is the position.
function screenMaterial(state){
  return new T.ShaderMaterial({uniforms:{clock:state.clock,alarm:state.alarm},toneMapped:false,side:T.DoubleSide,
    vertexShader:`varying vec2 vU;varying float vSeed;void main(){vU=uv;
      vec4 p=vec4(position,1.);
      #ifdef USE_INSTANCING
      p=instanceMatrix*p;vSeed=fract(sin(dot(instanceMatrix[3].xyz,vec3(12.9898,78.233,37.719)))*43758.5453);
      #else
      vSeed=.5;
      #endif
      gl_Position=projectionMatrix*modelViewMatrix*p;}`,
    fragmentShader:`uniform float clock,alarm;varying vec2 vU;varying float vSeed;${glsl}
      void main(){
        vec2 u=vU;float page=step(.04,u.x)*step(u.x,.96)*step(.05,u.y)*step(u.y,.95);
        float frame=1.-page;
        float sc=u.y+clock*.012*(vSeed>.5?1.:-.6);
        float line=floor(sc*26.);float lw=.25+.65*bsHash(vec2(line,vSeed*31.));
        float txt=step(.35,fract(sc*26.))*step(fract(sc*26.),.72)*step(.09,u.x)*step(u.x,.09+lw*.82);
        float red=step(.8,bsHash(vec2(line,vSeed*7.)))*step(.2,u.x)*step(u.x,.2+.5*bsHash(vec2(line,3.)));
        float head=step(.86,u.y)*step(u.y,.93)*step(.08,u.x)*step(u.x,.5);
        vec3 paper=mix(vec3(.62,.72,.8),vec3(.86,.92,.97),vSeed);
        vec3 c=paper*page;
        c=mix(c,vec3(.16,.2,.26),txt*page*.85);
        c=mix(c,vec3(.02,.02,.03),red*page);
        c=mix(c,mix(vec3(.25,.6,.95),vec3(1.,.15,.1)*(.6+.4*sin(clock*6.3)),alarm),head*page);
        c+=vec3(.06,.08,.1)*frame;
        float fl=.9+.1*bsNoise(vec2(clock*3.,vSeed*40.));
        gl_FragColor=vec4(c*fl,1.);
      }`});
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
function rings(name,count,opacity,geometry=new T.RingGeometry(.9,1,96)){
  const mesh=new T.InstancedMesh(geometry.rotateX(-Math.PI/2),glowMaterial(0xffffff,opacity),count);
  mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(count*3).fill(1),3);
  mesh.name=name;mesh.count=0;mesh.frustumCulled=false;return mesh;
}
function ringAt(mesh,x,y,z,r,color=0xffffff,strength=1,rx=0,ry=0){
  if(mesh.count>=mesh.instanceMatrix.count||r<=.05)return;
  identity.position.set(x,y,z);identity.rotation.set(rx,ry,0);identity.scale.set(r,1,r);identity.updateMatrix();
  mesh.setMatrixAt(mesh.count,identity.matrix);mesh.setColorAt(mesh.count,tint.setHex(color).multiplyScalar(strength));mesh.count++;
}
const DANGER=0xff4a3a,SAPPHIRE=0x38bdf8,WHITE=0xeaf6ff,AMBER=0xffc469,FIRE=0xff7a2a;

export function attachBlack(root,stage){
  const group=new T.Group();group.name='black-blacksite';
  let scene=root.parent,priorFog=scene?.fog;const fog=new T.FogExp2(stage.ravenLook.fog,stage.ravenLook.fade);
  const fogBase=fog.color.clone(),fogDay=new T.Color(0xc4ced8);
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
  const state={clock:{value:0},alarm:{value:0},front:{value:-9999},ir:{value:1},eye:{value:new T.Vector3()}};
  const surface=surfaceMaterial(state),emit=emitterMaterial(),materials={solid:surface,emit};
  const ground=floors(surface);
  // --- the authored blocks, box for box (walls by zone material, roofs, decks, bridges, consoles, the monolith) -----------
  const kindOf=b=>{
    const s=ORIGIN-b.z;
    if(b.kind==='monolith')return 5;
    if(b.kind==='terminal')return 4;
    if(b.kind==='deck'||b.kind==='bridge')return 2;
    if(/shaft-wall|shaft-back|shaft-front|shaft-jamb/.test(b.id))return 0;
    if(/duct-wall|duct-roof/.test(b.id))return 7;
    if(/vent-wall|vent-back/.test(b.id))return 10;
    if(s>=passage.s0&&s<duct.s0&&b.kind==='roof')return 1;
    return 1;
  };
  const runtime=new Set([...doors.map(d=>d.id),exhaustDoor.id,chamberSeal.id,ventSeal.id]);
  batch(group,'black-walls',materials,b=>{for(const [i,blk] of blocks.entries())if(!runtime.has(blk.id))b.box(...boxOf(blk,toneOf((i%7)/7+.02),kindOf(blk)));});
  // --- Zone A details --------------------------------------------------------------------------------------------------------
  // Shaft liner rings at the light levels (steel bands), their white light strips and Gem's sapphire trim; vertical
  // cable bundles; hatch rails around the walls at the hatch levels.
  const ringLevels=[205,160,120,82,40];
  const sx=shaft.half,zc=point((shaft.s0+shaft.s1)/2).z,len=shaft.s1-shaft.s0;
  batch(group,'black-shaft-rings',materials,b=>{
    for(const y of ringLevels){
      for(const s of [-1,1]){b.box(s*(sx-.4),y-1.6,zc,.8,1.4,len,.3,2);b.box(0,y-1.6,point(s<0?shaft.s0:shaft.s1).z+s*-.4,2*sx,1.4,.8,.3,2);}
    }
    for(const h of hatches)for(const s of [-1,1]){b.box(s*(sx-.6),h.level-2.6,zc,1.2,1,len,.6,2);b.box(0,h.level-2.6,point(s<0?shaft.s0:shaft.s1).z+s*-.6,2*sx,1,1.2,.6,2);}
    for(let k=0;k<6;k++){const x=-sx+.7,z=point(shaft.s0+8+k*13).z;b.box(x,(shaft.floor+shaft.top)/2,z,.9,shaft.top-shaft.floor,.9,.2,2);}
    for(let k=0;k<6;k++){const x=sx-.7,z=point(shaft.s0+14+k*12).z;b.box(x,(shaft.floor+shaft.top)/2,z,.7,shaft.top-shaft.floor,.7,.4,2);}
  });
  batch(group,'black-shaft-lights',materials,b=>{
    for(const y of ringLevels){
      for(const s of [-1,1]){b.box(s*(sx-.85),y,zc,.15,.35,len-4,0xe8f2ff,2,'emit');b.box(0,y,point(s<0?shaft.s0:shaft.s1).z-s*.85,2*sx-4,.35,.15,0xe8f2ff,2,'emit');}
      for(const s of [-1,1]){b.box(s*(sx-.85),y-1,zc,.12,.12,len-4,0x38bdf8,2,'emit');}
    }
    // The hall's ceiling strips.
    for(const x of [-18,18])for(let s=hall.s0+4;s<hall.s1-2;s+=12)b.box(x,hall.ceil-.25,point(s+5).z,1.4,.3,9,0xeef6ff,2,'emit');
    // The gallery's ceiling strip and its sapphire floor-edge lights.
    for(let s=gallery.s0+12;s<gallery.s1-6;s+=10)b.box(0,gallery.ceil-.25,point(s).z,1.4,.3,7,0xeef6ff,2,'emit');
    for(const x of [-1,1])for(let s=gallery.s0+10;s<gallery.s1-6;s+=6)b.box(x*(gallery.half-.3),gallery.floor+.4,point(s).z,.2,.25,2.2,0x38bdf8,2,'emit');
  });
  // The hall: the elevator landing pad and its lit ring, cable trays along the walls.
  batch(group,'black-hall-details',materials,b=>{
    b.geometry(new T.CylinderGeometry(14,14,.3,48),.5,2,'solid',0,hall.floor+.15,point(4).z);
    for(const s of [-1,1])for(let k=0;k<5;k++)b.box(s*(hall.half-.6),hall.floor+6+k*6,point(15).z,1.2,.5,96,.3,2);
  });
  batch(group,'black-hall-pad-lights',materials,b=>{
    for(let k=0;k<24;k++){const a=k/24*Math.PI*2;b.box(Math.sin(a)*13,hall.floor+.34,point(4).z+Math.cos(a)*13,1.6,.08,.4,k%2?0x38bdf8:0xeef6ff,2,'emit',a);}
  });
  // --- Zone B details --------------------------------------------------------------------------------------------------------
  // Capsules: frosted glass bodies (round colliders), steel caps and bases (inside the same footprint), their top lamps.
  const floorCaps=capsules.filter(c=>!c.deck),deckCaps=capsules.filter(c=>c.deck);
  // The tone tells the shader the capsule's base (floor .1 / deck .9).
  // S16-POLISH: the glass is an open tube between the caps (24 sides: the shader draws it), the caps are heavier machined
  // collars (base 3.2 m, crown 2.6 m) 4 % proud of the glass, inside the 1 m flush rule.
  const deckBody=instanced('black-capsules-deck',new T.CylinderGeometry(1,1,1,24,1,true),surface,
    deckCaps.map(c=>matrixOf(c.x,(c.bottom+c.top)/2,c.z,c.r,c.top-c.bottom,c.r)),6,.9);
  const floorBody=instanced('black-capsules',new T.CylinderGeometry(1,1,1,24,1,true),surface,
    floorCaps.map(c=>matrixOf(c.x,(c.bottom+c.top)/2,c.z,c.r,c.top-c.bottom,c.r)),6,.1);
  const capRows=capsules.flatMap(c=>[matrixOf(c.x,c.bottom+1.6,c.z,c.r*1.04,3.2,c.r*1.04),matrixOf(c.x,c.top-1.3,c.z,c.r*1.04,2.6,c.r*1.04)]);
  const capMesh=instanced('black-capsule-caps',new T.CylinderGeometry(1,1,1,24,1),surface,capRows,2,.4);
  batch(group,'black-capsule-lamps',materials,b=>{
    for(const c of capsules){b.box(c.x,c.top+.05,c.z,c.r*1.2,.1,.4,0xbfe9ff,2,'emit');b.box(c.x,c.bottom+3.0,c.z+c.r*1.05,1.6,.22,.06,0x38bdf8,2,'emit');
      b.box(c.x,c.top-2.4,c.z+c.r*1.05,2.2,.14,.06,0xd9f2ff,2,'emit');}
  });
  // Deck railings (1.1 m lips on the inner deck edges and the bridges' sides), the deck undersides' light strips.
  batch(group,'black-rails',materials,b=>{
    for(const s of [-1,1]){const z=point((vault.s0+12+vault.s1-20)/2).z,l=vault.s1-20-vault.s0-12;
      b.box(s*(vault.deckInner+.2),vault.deck+.55,z,.2,1.1,l,.5,2);
      for(let k=0;k<Math.floor(l/4);k++)b.box(s*(vault.deckInner+.2),vault.deck+.55,point(vault.s0+14+k*4).z,.15,1.1,.15,.5,2);}
    for(const s of [360,480,600])for(const e of [-1,1])b.box(0,vault.deck+.55,point(s+e*3.9).z,2*vault.deckInner,1.1,.2,.5,2);
  });
  batch(group,'black-vault-lights',materials,b=>{
    for(const x of [0,-33,33,-59,59,-77,77])for(let s=vault.s0+10;s<vault.s1-8;s+=16)b.box(x,vault.ceil-.25,point(s+8).z,1.3,.3,12,0xeef6ff,2,'emit');
    // Containment number plates on the walls (pale lit plates with dark glyph blocks are the shader's marks; these lit
    // frames read them), sapphire door frame at the vault door, the terminal plinth lamps.
    for(const s of [-1,1])for(let k=0;k<8;k++)b.box(s*(vault.half-.1),24+(k%2)*28,point(vault.s0+40+k*52).z,.12,2.2,9,0xd9ecff,2,'emit');
    for(const e of [-1,1])b.box(e*(passage.half+.6),passage.ceil/2+8,point(vault.s1-8.2).z,.6,passage.ceil-14,.3,0x38bdf8,2,'emit');
    b.box(0,passage.ceil+.6,point(vault.s1-8.2).z,2*passage.half+1.2,.6,.3,0x38bdf8,2,'emit');
  });
  // Terminals: tall screens over the consoles (the drop orders).
  const screenMat=screenMaterial(state);
  const termScreens=new T.InstancedMesh(new T.PlaneGeometry(1,1),screenMat,terminals.length);termScreens.name='black-terminal-screens';
  terminals.forEach((t,i)=>termScreens.setMatrixAt(i,matrixOf(t.x,t.ground+7,t.z+3.1,7,4.2,1,0,0,0)));
  termScreens.instanceMatrix.needsUpdate=true;termScreens.computeBoundingSphere();
  // --- Zone C ----------------------------------------------------------------------------------------------------------------
  // The ring wall (turned segments, their colliders come from these), a white ceramic band at the foot, the document
  // screens in four rows on every segment's inner face, the ceiling ring lights, the monolith's plinth.
  const ringMesh=instanced('black-archive-ring',new T.BoxGeometry(1,1,1),surface,
    ringSegments.map(g=>matrixOf(g.x,(g.bottom+g.h)/2,g.z,g.w,g.h-g.bottom,g.d,0,g.angle,0)),1,.55);
  const bandRows=ringSegments.map(g=>{const rr=archive.r+.6,x=archiveCenter.x+Math.sin(g.angle)*rr,z=archiveCenter.z+Math.cos(g.angle)*rr;
    return matrixOf(x,archive.floor+6,z,g.w-1,12,1.2,0,g.angle,0);});
  const bandMesh=instanced('black-archive-band',new T.BoxGeometry(1,1,1),surface,bandRows,4,.4);
  const screens=[];
  for(const g of ringSegments)for(let row=0;row<4;row++)for(let c=0;c<3;c++){
    const rr=archive.r-.05,off=(c-1)*7.2,a=g.angle,x=archiveCenter.x+Math.sin(a)*rr+Math.cos(a)*off,z=archiveCenter.z+Math.cos(a)*rr-Math.sin(a)*off;
    screens.push(matrixOf(x,archive.floor+20+row*16,z,6.6,13,1,0,a+Math.PI,0));
  }
  const screenMesh=new T.InstancedMesh(new T.PlaneGeometry(1,1),screenMat,screens.length);screenMesh.name='black-archive-screens';
  screens.forEach((m,i)=>screenMesh.setMatrixAt(i,m));screenMesh.instanceMatrix.needsUpdate=true;screenMesh.computeBoundingSphere();
  batch(group,'black-archive-lights',materials,b=>{
    for(const r of [22,44,64])b.geometry(new T.TorusGeometry(r,.5,6,128).rotateX(Math.PI/2),0xf2f8ff,2,'emit',archiveCenter.x,archive.ceil-.6,archiveCenter.z);
    for(let k=0;k<12;k++){const a=k/12*Math.PI*2;b.box(archiveCenter.x+Math.sin(a)*43,archive.ceil-.4,archiveCenter.z+Math.cos(a)*43,.6,.2,40,0xdfeeff,2,'emit',a);}
    // The monolith's floor ring (white) and the sapphire inlay to it from the entrance.
    b.geometry(new T.RingGeometry(9.5,10.5,64).rotateX(-Math.PI/2),0xeaf6ff,2,'emit',archiveCenter.x,archive.floor+.06,archiveCenter.z);
    // S16-POLISH: the light well in the ceiling the column rises into (a bright disc in a sapphire rim).
    b.geometry(new T.CircleGeometry(5.6,32).rotateX(Math.PI/2),0xeaf6ff,2,'emit',archiveCenter.x,archive.ceil-.3,archiveCenter.z);
    b.geometry(new T.RingGeometry(6.2,7,40).rotateX(Math.PI/2),0x38bdf8,2,'emit',archiveCenter.x,archive.ceil-.35,archiveCenter.z);
  });
  batch(group,'black-archive-frames',materials,b=>{
    // Ceiling light housings around the ring lights (ceramic, under the roof: thin) and the door frames (steel).
    for(const r of [22,44,64])b.geometry(new T.TorusGeometry(r,1.1,4,96).rotateX(Math.PI/2),.5,4,'solid',archiveCenter.x,archive.ceil-.2,archiveCenter.z);
    b.geometry(new T.CylinderGeometry(9.5,10.5,1.2,40),.5,4,'solid',archiveCenter.x,archive.floor+.6,archiveCenter.z);
  });
  // S16-POLISH (key art): Gem's holo rings turning round the monolith, the light column rising from its crown into the
  // ceiling's light well, eight thin beams round its plinth (additive cards, no light; faded out near the eye).
  const holoGeos=[];
  const holoRing=(r0,r1,y,id,tilt=0)=>{const g=new T.RingGeometry(r0,r1,96,1).toNonIndexed(),p=g.attributes.position,n=p.count,a=new Float32Array(n*3);
    for(let i=0;i<n;i++){const x=p.getX(i),z=p.getY(i);a[i*3]=(Math.atan2(z,x)/(Math.PI*2)+1)%1;a[i*3+1]=(Math.hypot(x,z)-r0)/(r1-r0);a[i*3+2]=id;}
    g.setAttribute('aPolar',new T.BufferAttribute(a,3));g.deleteAttribute('uv');g.deleteAttribute('normal');
    g.rotateX(-Math.PI/2+tilt);g.translate(archiveCenter.x,y,archiveCenter.z);holoGeos.push(g);};
  holoRing(10.4,11.4,32,0);holoRing(12.2,12.9,50,1,.06);holoRing(9.6,10.2,68,2,-.05);holoRing(15.5,16.3,23,3);holoRing(19,19.8,42,1,-.08);holoRing(8.6,9.1,86,0);
  const holoMat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
    uniforms:{clock:state.clock,alarm:state.alarm},
    vertexShader:'attribute vec3 aPolar;varying vec3 vP;varying vec3 vW;void main(){vP=aPolar;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader:`uniform float clock,alarm;varying vec3 vP;varying vec3 vW;void main(){
      float id=floor(vP.z+.5),u=fract(vP.x+clock*(id==1.?-.025:.018+id*.006)),v=vP.y;
      float edge=max(1.-smoothstep(0.,.18,v),1.-smoothstep(0.,.18,1.-v));
      float dash=step(.18,fract(u*(id==3.?60.:24.)))*step(.04,abs(fract(u*3.)-.5));
      float tick=step(.9,fract(u*96.))*step(.3,v)*step(v,.7);
      float a=(edge*1.3+dash*.3+tick*.8)*smoothstep(7.,12.,distance(vW,cameraPosition))*(1.-alarm*.4);
      gl_FragColor=vec4(vec3(.22,.68,1.)*a,a);}`});
  const holo=new T.Mesh(mergeGeometries(holoGeos),holoMat);holo.name='black-fx-holo-glow';holo.frustumCulled=false;for(const g of holoGeos)g.dispose();
  const colGeos=[];
  {const h=archive.ceil-monolith.h,g=new T.CylinderGeometry(3.4,4.4,h,20,1,true);g.translate(archiveCenter.x,monolith.h+h/2,archiveCenter.z);colGeos.push(g);
    for(let k=0;k<8;k++){const a=k/8*Math.PI*2+.2,hb=archive.ceil-archive.floor-1,q=new T.PlaneGeometry(.7,hb);q.rotateY(a);
      q.translate(archiveCenter.x+Math.sin(a)*10,archive.floor+1+hb/2,archiveCenter.z+Math.cos(a)*10);colGeos.push(q);}}
  const columnMat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
    uniforms:{clock:state.clock},
    vertexShader:'varying vec2 vU;varying vec3 vW;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader:`uniform float clock;varying vec2 vU;varying vec3 vW;${glsl}void main(){
      float streak=bsNoise(vec2(vU.x*40.,vU.y*3.-clock*1.4))*.6+bsNoise(vec2(vU.x*90.,vU.y*7.-clock*2.6))*.4;
      float a=(.16+.5*smoothstep(.45,.9,streak))*(1.-smoothstep(.85,1.,vU.y)*.4)*smoothstep(7.,12.,distance(vW,cameraPosition));
      gl_FragColor=vec4(vec3(.62,.84,1.)*a,a);}`});
  const column=new T.Mesh(mergeGeometries(colGeos.map(g=>g.index?g.toNonIndexed():g)),columnMat);column.name='black-fx-column-glow';column.frustumCulled=false;
  for(const g of colGeos)g.dispose();
  // The crimson emergency lamps over both archive doors and in the duct and chamber (dark until the alarm).
  const lampMat=new T.MeshBasicMaterial({color:0x2a0b0b,toneMapped:false});
  const lampGeo=[];
  const lamp=(x,y,z,s=.7)=>{const g=new T.SphereGeometry(s,10,6);g.translate(x,y,z);lampGeo.push(g);};
  for(const sgn of [-1,1]){lamp(sgn*(passage.half+3),passage.ceil+4,point(passage.s1+2).z);lamp(sgn*(passage.half+3),passage.ceil+4,point(archive.s+archive.r-2).z);}
  for(let s=duct.s0+20;s<chamber.s0;s+=40)for(const sgn of [-1,1])lamp(sgn*(duct.half-.8),floorAt(s)+duct.clear-4,point(s).z,.8);
  for(let s=chamber.s0+20;s<chamber.s1-6;s+=34)for(const sgn of [-1,1])lamp(sgn*(chamber.half-.9),chamber.floor+30,point(s).z,1);
  const lamps=new T.Mesh(mergeGeometries(lampGeo),lampMat);lamps.name='black-alarm-lamps';for(const g of lampGeo)g.dispose();
  // --- Zone D ----------------------------------------------------------------------------------------------------------------
  // Duct ribs (steel frames every 20 m, flush on the walls and the roof steps), wall exhaust fan grilles, rib lamps.
  batch(group,'black-duct-ribs',materials,b=>{
    for(let s=duct.s0+10;s<chamber.s0;s+=20){const f=floorAt(s),top=Math.max(floorAt(s-10),floorAt(s+10))+duct.clear;
      for(const sgn of [-1,1])b.box(sgn*(duct.half-.5),(f+top)/2,point(s).z,1,top-f,1.6,.7,2);
      b.box(0,top-.5,point(s).z,2*duct.half,1,1.6,.7,2);}
    // The exhaust fans: the grille disc carries the turning blades (kind 9).
    for(let s=duct.s0+30;s<chamber.s0-10;s+=40)for(const sgn of [-1,1])
      b.geometry(new T.CylinderGeometry(7,7,.6,24).rotateZ(Math.PI/2),.4,9,'solid',sgn*(duct.half-.3),floorAt(s)+16,point(s).z);
  });
  // S16-POLISH: service pipes along the duct walls following the ramp (three runs a side, under 1 m off the wall, with
  // brackets), vertical risers between the chamber's filter banks, the vent's steel bands and its rim collar.
  const tube=(b,a,c,r,tint)=>{const dx=c.x-a.x,dy=c.y-a.y,dz=c.z-a.z,len=Math.hypot(dx,dy,dz);
    const g=new T.CylinderGeometry(r,r,len,8,1,true);const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(dx,dy,dz).normalize());
    g.applyQuaternion(q);b.geometry(g,tint,2,'solid',(a.x+c.x)/2,(a.y+c.y)/2,(a.z+c.z)/2);};
  batch(group,'black-duct-pipes',materials,b=>{
    for(let s=duct.s0+6;s<chamber.s0;s+=20){const s1=Math.min(chamber.s0,s+20);
      for(const sgn of [-1,1])for(const [h,r,off,t] of [[4.2,.42,.5,.25],[6,.3,.38,.5],[33,.45,.52,.3]]){
        const x=sgn*(duct.half-off);tube(b,{x,y:floorAt(s)+h,z:point(s).z},{x,y:floorAt(s1)+h,z:point(s1).z},r,t);}
      for(const sgn of [-1,1])b.box(sgn*(duct.half-.45),floorAt(s+10)+5,point(s+10).z,.9,3.4,.5,.6,2);}
  });
  batch(group,'black-chamber-pipes',materials,b=>{
    for(const sgn of [-1,1])for(let s=chamber.s0+32;s<chamber.s1-14;s+=24)for(const dx of [-1.4,1.4]){
      const x=sgn*(chamber.half-.5),z=point(s).z+dx;tube(b,{x,y:chamber.floor,z},{x,y:chamber.ceil,z},.42,.3);}
    for(const sgn of [-1,1])for(const y of [chamber.floor+40,chamber.floor+52])b.box(sgn*(chamber.half-.45),y,point((chamber.s0+chamber.s1)/2).z,.9,1,chamber.s1-chamber.s0-20,.35,2);
  });
  batch(group,'black-vent-details',materials,b=>{
    for(const y of [128,148,168,188,206]){
      for(const sgn of [-1,1])b.box(sgn*(vent.half-.4),y,point((vent.s0+vent.s1)/2).z,.8,1.2,vent.s1-vent.s0,.4,2);
      b.box(0,y,point(vent.s1).z+.4,2*vent.half,1.2,.8,.4,2);}
    // The rim collar on the wall tops (a 0.8 m steel cap with hazard edge).
    for(const sgn of [-1,1])b.box(sgn*(vent.half+4),vent.top+.4,point((vent.s0+vent.s1)/2).z,8,.8,vent.s1-vent.s0+16,toneOf(.95),2);
    b.box(0,vent.top+.4,point(vent.s1+4).z,2*vent.half,.8,8,toneOf(.95),2);
    // A ladder of rungs up the back wall.
    for(let y=vent.floor+4;y<vent.top-2;y+=1.6)b.box(8,y,point(vent.s1).z+.35,2.4,.12,.12,.5,2);
  });
  // The surface round the vent mouth (the only daylit place): concrete apron slabs with real collision, a few bunker
  // blocks and an antenna mast's base, all on y 215 (out of the chapter's flight space until the escape).
  const SURF=vent.top,ventZ1=point(vent.s1+8).z;
  // The four apron slabs are instanced boxes (each its own collider: as parts they would merge over the vent mouth),
  // 25 m deep (down to the chamber roof's top, 190), so the vent's open front above the chamber roof is closed too.
  const slabRows=[[-250,-vent.half-8,point(1580).z,point(1060).z],[vent.half+8,250,point(1580).z,point(1060).z],
    [-vent.half-8,vent.half+8,point(vent.s0).z,point(1060).z],[-vent.half-8,vent.half+8,point(1580).z,ventZ1]]
    .map(([x0,x1,z0,z1])=>matrixOf((x0+x1)/2,SURF-12.5,(z0+z1)/2,x1-x0,25,z1-z0));
  const slabs=instanced('black-surface-slabs',new T.BoxGeometry(1,1,1),surface,slabRows,11,.5);
  group.add(slabs);
  batch(group,'black-surface',materials,b=>{
    for(const [x,s,w,d,h] of [[-96,1190,44,30,16],[92,1430,32,24,12],[-78,1490,26,26,24],[110,1180,22,40,9]])b.box(x,SURF+h/2,point(s).z,w,h,d,.5,10);
    b.box(-78,SURF+24+3,point(1490).z,8,6,8,.5,10);
  });
  batch(group,'black-sky-ground',materials,b=>{
    b.geometry(new T.RingGeometry(240,1700,48,1).rotateX(-Math.PI/2),.5,11,'solid',0,SURF-.4,point((vent.s0+vent.s1)/2).z);
  });
  // Heat haze over the fans (additive shimmer cards along the walls, seen edge-on; faded out near the eye).
  const hazeGeos=[];
  for(let s=duct.s0+30;s<chamber.s0-10;s+=40)for(const sgn of [-1,1]){const q=new T.PlaneGeometry(16,26);q.rotateY(Math.PI/2);
    q.translate(sgn*(duct.half-3.5),floorAt(s)+22,point(s).z);hazeGeos.push(q);}
  const hazeMat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
    uniforms:{clock:state.clock,alarm:state.alarm},
    vertexShader:'varying vec2 vU;varying vec3 vW;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader:`uniform float clock,alarm;varying vec2 vU;varying vec3 vW;${glsl}void main(){
      float n=bsFbm(vec2(vU.x*5.+sin(vU.y*9.-clock*2.)*.3,vU.y*4.-clock*1.1));
      float body=smoothstep(.45,.8,n)*smoothstep(0.,.25,vU.y)*smoothstep(1.,.55,vU.y)*smoothstep(0.,.3,vU.x)*smoothstep(1.,.7,vU.x);
      float a=body*.1*(1.+alarm*.6)*smoothstep(7.,12.,distance(vW,cameraPosition));
      gl_FragColor=vec4(vec3(1.,.62,.32)*a,a);}`});
  const haze=new T.Mesh(mergeGeometries(hazeGeos),hazeMat);haze.name='black-fx-haze-glow';haze.frustumCulled=false;for(const g of hazeGeos)g.dispose();
  batch(group,'black-duct-lights',materials,b=>{
    for(let s=duct.s0+30;s<chamber.s0-10;s+=40)for(const sgn of [-1,1])
      b.geometry(new T.RingGeometry(5.6,6.4,24).rotateY(Math.PI/2),0x8a98a8,2,'emit',sgn*(duct.half-.62),floorAt(s)+16,point(s).z);
  });
  // The chamber: flood panels in the ceiling grid, the filter banks along the walls (flush), the vent frame.
  batch(group,'black-chamber-details',materials,b=>{
    for(const sgn of [-1,1])for(let s=chamber.s0+20;s<chamber.s1-10;s+=24)b.box(sgn*(chamber.half-1),chamber.floor+12,point(s).z,2,24,18,.6,8);
    for(const sgn of [-1,1])b.box(sgn*(vent.half+.6),(chamber.floor+chamber.ceil)/2,point(chamber.s1-8.4).z,1.2,chamber.ceil-chamber.floor,1.2,.95,2);
    b.box(0,chamber.ceil-.6,point(chamber.s1-8.4).z,2*vent.half+2.4,1.2,1.2,.95,2);
  });
  batch(group,'black-chamber-lights',materials,b=>{
    for(let x=-52.5;x<=52.5;x+=35)for(let s=chamber.s0+18;s<chamber.s1-8;s+=36)b.box(x,chamber.ceil-.3,point(s).z,10,.3,6,0xf0f6ff,2,'emit');
    for(const sgn of [-1,1])for(let s=chamber.s0+20;s<chamber.s1-10;s+=24)b.box(sgn*(chamber.half-2.1),chamber.floor+12,point(s).z,.1,18,3,0x9fd8ff,2,'emit');
  });
  // --- the runtime pieces: doors and hatches (leaves that part), the chamber seal, the vent seal grid ---------------------
  const doorMeshes=doors.map(d=>{
    const node=new T.Group();node.name='black-runtime-'+d.id;
    const hatch=d.kind==='hatch';
    const leaves=[-1,1].map(sgn=>batch(node,'black-runtime-'+d.id+'-'+(sgn<0?'a':'b'),materials,b=>{
      if(hatch)b.box(0,0,0,d.w/2,d.h-d.bottom,d.d,toneOf(.95),2);
      else b.box(0,0,0,d.w/2,d.h-d.bottom,d.d,toneOf(.95),2);
      if(hatch)b.box(0,(d.h-d.bottom)/2+.05,0,d.w/2-4,.1,1.2,0x38bdf8,2,'emit');
      else b.box(0,0,-d.d/2-.05,1.2,d.h-d.bottom-4,.1,0x38bdf8,2,'emit');
    }));
    group.add(node);
    return {d,node,leaves,k:0};
  });
  const exhaustMesh={d:exhaustDoor,node:new T.Group(),leaves:[],k:0};
  exhaustMesh.node.name='black-runtime-'+exhaustDoor.id;
  exhaustMesh.leaves=[-1,1].map(sgn=>batch(exhaustMesh.node,'black-runtime-exhaust-'+(sgn<0?'a':'b'),materials,b=>b.box(0,0,0,exhaustDoor.w/2,exhaustDoor.h-exhaustDoor.bottom,exhaustDoor.d,toneOf(.95),2)));
  group.add(exhaustMesh.node);
  const sealMesh=batch(group,'black-runtime-chamber-seal',materials,b=>{b.box(0,0,0,chamberSeal.w,chamberSeal.h-chamberSeal.bottom,chamberSeal.d,toneOf(.95),2);});
  const ventMat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
    uniforms:{clock:state.clock,fade:{value:1}},
    vertexShader:'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform float clock,fade;varying vec2 vU;void main(){
      vec2 q=vU*vec2(30.,30.);vec2 h=abs(fract(vec2(q.x,q.y+floor(q.x)*.5))-.5);
      float hex=1.-smoothstep(.0,.06,min(h.x,h.y)-.44);float scan=1.-smoothstep(.0,.06,abs(fract(vU.y-clock*.2)-.5)-.45);
      float a=(hex*.35+scan*.25+.06)*fade;gl_FragColor=vec4(mix(vec3(.75,.88,1.),vec3(.22,.74,.97),hex)*a,a);}`});
  const ventFx=new T.Mesh(new T.PlaneGeometry(2*vent.half,vent.s1-vent.s0).rotateX(-Math.PI/2),ventMat);
  ventFx.position.set(0,(ventSeal.bottom+ventSeal.h)/2,point((vent.s0+vent.s1)/2).z);ventFx.name='black-fx-vent-seal-glow';ventFx.frustumCulled=false;
  // The IR curtain across the gallery (pale amber lines while live; a faint sapphire trace while Gem holds it off).
  const irMat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
    uniforms:{clock:state.clock,live:state.ir},
    vertexShader:'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform float clock,live;varying vec2 vU;void main(){
      float y=vU.y*${f1(irGate.top-irGate.bottom)},ln=1.-smoothstep(.0,.08,abs(fract(y/2.2)-.5)-.42);
      float sweep=1.-smoothstep(.0,.05,abs(fract(vU.x-clock*.35)-.5)-.46);
      vec3 c=mix(vec3(.22,.74,.97)*.25,vec3(1.,.72,.32),live);
      float a=(ln*(.15+.35*live)+sweep*.2*live)+.01;gl_FragColor=vec4(c*a,a);}`});
  const irFx=new T.Mesh(new T.PlaneGeometry(2*irGate.half,irGate.top-irGate.bottom),irMat);
  irFx.position.set(0,(irGate.top+irGate.bottom)/2,point(irGate.s).z);irFx.name='black-fx-ir-glow';irFx.frustumCulled=false;
  // The fire front (an animated wall across the duct) and its embers.
  const fireMat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
    uniforms:{clock:state.clock},
    vertexShader:'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform float clock;varying vec2 vU;${glsl}void main(){
      float n=bsFbm(vec2(vU.x*6.,vU.y*3.-clock*1.8))*.7+bsNoise(vec2(vU.x*18.,vU.y*9.-clock*4.))*.3;
      float body=smoothstep(.25,.75,n+(.5-vU.y)*.6);vec3 c=mix(vec3(1.,.3,.06),vec3(1.,.82,.4),body);
      float a=body*.85*smoothstep(1.,.75,vU.y);gl_FragColor=vec4(c*a,a);}`});
  const fireFx=new T.Mesh(new T.PlaneGeometry(2*duct.half,duct.clear+4),fireMat);fireFx.name='black-fx-fire-glow';fireFx.frustumCulled=false;fireFx.visible=false;
  // The sky (only the vent sees it) and a soft light shaft down the vent.
  const sky=skyDome();
  const shaftLight=new T.Mesh(new T.CylinderGeometry(vent.half*.9,vent.half*.9,vent.top-vent.floor,24,1,true),
    new T.MeshBasicMaterial({color:0xfff6e6,transparent:true,opacity:.06,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,toneMapped:false}));
  shaftLight.position.set(0,(vent.top+vent.floor)/2,point((vent.s0+vent.s1)/2).z);shaftLight.name='black-fx-daylight-glow';
  // FX: pulses (rings), lines (rails, aim threads, terminals), debris, sentry watch rings and fans.
  const pulse=rings('black-fx-pulse-glow',72,.85);
  const beams=lines('black-fx-beam-laser',48,new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.9,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
  const watchRing=rings('black-fx-watch-glow',40,.28,new T.RingGeometry(.96,1,72));
  const fanGeo=new T.RingGeometry(.15,1,24,1,-blackRules.stealth.elite.fov,2*blackRules.stealth.elite.fov);
  const watchFan=new T.InstancedMesh(fanGeo.rotateX(-Math.PI/2),glowMaterial(0xffffff,.13),20);
  watchFan.instanceColor=new T.InstancedBufferAttribute(new Float32Array(60).fill(1),3);watchFan.name='black-fx-watch-fan-glow';watchFan.count=0;watchFan.frustumCulled=false;
  const debris=new T.InstancedMesh(new T.BoxGeometry(1,1,1),surface,48);debris.name='black-fx-debris';debris.count=0;debris.frustumCulled=false;
  {const g=debris.geometry,n=g.attributes.position.count;g.setAttribute('color',new T.BufferAttribute(new Float32Array(n*3).fill(.6),3));
    g.setAttribute('aKind',new T.BufferAttribute(new Float32Array(n).fill(7),1));}
  group.add(ground,capMesh,deckBody,floorBody,termScreens,ringMesh,bandMesh,screenMesh,lamps,ventFx,irFx,fireFx,sky,shaftLight,
    pulse,beams,watchRing,watchFan,debris,holo,column,haze);
  let closed=false;
  const doorAnim=(m,open,dt,hatch)=>{
    m.k=Math.max(0,Math.min(1,m.k+(open?dt:-dt)/.8));const e=m.k*m.k*(3-2*m.k),d=m.d;
    const cy=(d.bottom+d.h)/2;
    m.leaves.forEach((leaf,i)=>{const sgn=i?1:-1;
      if(hatch)leaf.position.set(d.x+sgn*(d.w/4+e*d.w/2*.98),cy,d.z);
      else leaf.position.set(d.x+sgn*(d.w/4+e*(d.w/2+1)),cy,d.z);});
  };
  doorMeshes.forEach(m=>doorAnim(m,false,0,m.d.kind==='hatch'));doorAnim(exhaustMesh,false,0,false);
  sealMesh.position.set(chamberSeal.x,(chamberSeal.bottom+chamberSeal.h)/2,chamberSeal.z);
  let last=0;
  return {
    async prepare(){await prepareKillswitchKit();},
    update(run){
      if(closed)return;
      claimScene();
      const t=run.combatComplete?run.flightTime??run.time:run.time,a=run.actor,s=run.black;
      const dt=Math.max(0,Math.min(.1,t-last));last=t;
      state.clock.value=t;
      const eye={x:a.x,y:a.y+a.center,z:a.z};
      state.eye.value.set(eye.x,eye.y,eye.z);
      // S16-POLISH: up the vent the night-bunker fog gives way to the daylight haze (the surface reads in air, not black).
      const day=station(a)>vent.s0-12?Math.min(1,Math.max(0,(eye.y-150)/60)):0;
      fog.color.copy(fogBase).lerp(fogDay,day);fog.density=stage.ravenLook.fade+(.0006-stage.ravenLook.fade)*day;
      sky.position.set(eye.x,eye.y,eye.z);
      const alarmed=s?.alarmAt!=null;
      state.alarm.value=alarmed?Math.min(1,(t-s.alarmAt)/1.5):0;
      const f=frontAt(run);state.front.value=f==null?-9999:f;
      const live=s&&!doorOpen(run,doors[3])&&!run.zones.has('black-b');state.ir.value=live?1:0;
      lampMat.color.setHex(alarmed?(Math.sin(t*6.3)>0?0xff2a1f:0x5a0c0a):0x241010);
      // Doors (they follow the sortie's own blocks), the exhaust door, the chamber seal, the vent seal grid.
      for(const m of doorMeshes){const own=s?.doors?.[doors.indexOf(m.d)];doorAnim(m,Boolean(own?.open),dt,m.d.kind==='hatch');}
      doorAnim(exhaustMesh,Boolean(s?.exhaust?.open),dt,false);
      const sealDown=s?.seal?(s.seal.h>0):true;
      sealMesh.position.y+=((sealDown?(chamberSeal.bottom+chamberSeal.h)/2:chamberSeal.h+duct.clear*.5+30)-sealMesh.position.y)*Math.min(1,dt*3);
      sealMesh.visible=sealMesh.position.y<chamberSeal.h+duct.clear*.5+25;
      ventMat.uniforms.fade.value=s?.ventAt!=null?Math.max(0,1-(t-s.ventAt)/1.2):1;ventFx.visible=ventMat.uniforms.fade.value>.01;
      // The fire front wall.
      fireFx.visible=f!=null;
      if(f!=null)fireFx.position.set(0,floorAt(f)+(duct.clear+4)/2,point(f).z);
      pulse.count=beams.count=debris.count=watchRing.count=watchFan.count=0;
      // Sentry watch: a floor ring (drones, all round) or fan (elites, forward) at the live detection reach, unaware only.
      if(s&&!alarmed){
        const noise=s.noise??noiseOf(run);
        for(const u of run.units){
          if(!sentryKinds.has(u.type)||!alive(u)||u.awake)continue;
          if(Math.hypot(u.x-a.x,u.z-a.z)>140)continue;
          const reach=detectReach(u,{x:u.x+Math.sin(u.yaw)*10,y:u.y,z:u.z-Math.cos(u.yaw)*10},noise);
          const g=run.stage.groundHeight(u.x,u.z),y=Math.max(g,u.y>vault.deck+2&&ORIGIN-u.z>vault.s0&&Math.abs(u.x)>vault.deckInner?vault.deck:g)+.15;
          const k=u.suspicion??0,col=k>.5?AMBER:0xbfe3ff;
          if(u.type==='elite'){
            if(watchFan.count<watchFan.instanceMatrix.count){identity.position.set(u.x,y,u.z);identity.rotation.set(0,-u.yaw+Math.PI/2,0);identity.scale.set(reach,1,reach);identity.updateMatrix();
              watchFan.setMatrixAt(watchFan.count,identity.matrix);watchFan.setColorAt(watchFan.count,tint.setHex(col).multiplyScalar(.6+.6*k));watchFan.count++;}
            ringAt(watchRing,u.x,y,u.z,reach*blackRules.stealth.elite.rear,col,.5+.5*k);
          }else ringAt(watchRing,u.x,y,u.z,reach,col,.55+.6*k);
        }
      }
      // Gem's sapphire hologram rings at the next door (pulsing).
      if(s&&!alarmed){
        const st=station(a);
        const next=!run.zones.has('black-c')?doors.find(d=>d.kind==='hatch'?a.y>d.level-2&&st<shaft.s1+2:station(d)>st-4):null;
        if(next){const open=s.doors?.[doors.indexOf(next)]?.open,col=open?SAPPHIRE:0x6f8aa6;
          if(next.kind==='hatch')ringAt(pulse,next.x,next.level+2,next.z,14+2*Math.sin(t*3),col,.7);
          else ringAt(pulse,next.x,(next.bottom+next.h)/2,next.z+2,12+2*Math.sin(t*3),col,.7,Math.PI/2,0);}
        for(const tm of terminals)if(!s.terminals?.has(tm.id)&&Math.hypot(tm.x-a.x,tm.z-a.z)<160)ringAt(pulse,tm.x,tm.ground+.2,tm.z,5+.6*Math.sin(t*2.4),SAPPHIRE,.5);
        if(run.zones.has('black-c-clear')&&!run.zones.has('black-protocol'))ringAt(pulse,monolith.x,monolith.bottom+2.2,monolith.z,12+1.5*Math.sin(t*2),WHITE,.6);
      }
      // The EMP freeze: a sapphire crackle around the pilot.
      if(s?.frozenUntil>t){const k=(s.frozenUntil-t)/blackRules.emp.freeze;
        for(let i=0;i<3;i++)ringAt(pulse,eye.x,eye.y-2+i*1.6,eye.z,4.2+Math.sin(t*30+i)*.4,i===1?WHITE:SAPPHIRE,.6*k);}
      const u=run.units.find(v=>v.id===commanderId&&v.hp>0&&!v.departed);
      // Commander: the pulse tell (a crimson ring tightening on the floor) and the ring itself; the railgun's aim thread.
      if(u?.blackAttack?.kind==='pulse'&&!u.blackAttack.fired){const at=u.blackAttack,left=Math.max(0,at.fire-t),total=at.fire-at.start,g=at.origin;
        const beat=.7+.3*Math.cos(t*Math.PI*8);
        ringAt(pulse,g.x,g.y+.15,g.z,blackRules.pulse.radius,DANGER,.7*beat);
        const inner=impactInner(blackRules.pulse.radius,left,total);if(inner>.2)ringAt(pulse,g.x,g.y+.18,g.z,inner,DANGER,.5);}
      for(const ring of s?.rings??[]){const rad=(t-ring.at)*blackRules.pulse.speed;if(rad>blackRules.pulse.radius)continue;
        ringAt(pulse,ring.origin.x,ring.origin.y+.3,ring.origin.z,rad,WHITE,1-rad/blackRules.pulse.radius*.6);
        ringAt(pulse,ring.origin.x,ring.origin.y+1.6,ring.origin.z,rad*.98,DANGER,.6*(1-rad/blackRules.pulse.radius));}
      if(u?.blackAttack?.kind==='rail'&&u.blackAttack.index<blackRules.rail.count){const p=u.blackAttack.point,c=center(u);
        link(beams,c,p,.06,DANGER,.4+.6*Math.min(1,(t-u.blackAttack.start)/blackRules.rail.tell));}
      // Effects: terminal hacks, the protocol, rails, the EMP, pulses, blasts, the seal and the vent, door twists.
      for(const e of s?.effects??[]){
        const age=t-e.at;if(age>2.4)continue;
        if(e.type==='terminal'){ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,2+age*16,SAPPHIRE,1-age/2.4);ringAt(pulse,e.pos.x,e.pos.y-8,e.pos.z,3+age*20,WHITE,.6*(1-age/2.4));}
        else if(e.type==='protocol'){for(let k=0;k<4;k++)ringAt(pulse,e.pos.x,archive.floor+2+k*14,e.pos.z,8+age*26,WHITE,1-age/2.4);}
        else if(e.type==='alarmRed'){for(let k=0;k<3;k++)ringAt(pulse,e.pos.x,archive.floor+1+k*6,e.pos.z,10+age*40,DANGER,.8*(1-age/2.4));}
        else if(e.type==='rail'&&age<.25&&e.dir){const k=1-age/.25,end={x:e.pos.x+e.dir.x*200,y:e.pos.y+e.dir.y*200,z:e.pos.z+e.dir.z*200};
          link(beams,e.pos,end,.5*k+.15,WHITE,1.2*k);link(beams,e.pos,end,1.4*k,SAPPHIRE,.35*k);}
        else if(e.type==='emp'&&age<1)ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,2+age*14,SAPPHIRE,1-age);
        else if(e.type==='empFire'&&age<.4)ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,1+age*10,WHITE,1-age/.4,Math.PI/2,0);
        else if(e.type==='blastTell'&&age<1.05){const left=Math.max(0,1-age);ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,blackRules.blasts.radius,DANGER,.8);
          const inner=impactInner(blackRules.blasts.radius,left,1);if(inner>.2)ringAt(pulse,e.pos.x,e.pos.y+.05,e.pos.z,inner,DANGER,.55);
          link(beams,{x:e.pos.x,y:e.pos.y,z:e.pos.z},{x:e.pos.x,y:e.pos.y+4,z:e.pos.z},.18,DANGER,1);}
        else if(e.type==='blast'&&age<1.4){const k=1-age/1.4;ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,3+age*22,FIRE,k);ringAt(pulse,e.pos.x,e.pos.y+3,e.pos.z,2+age*14,AMBER,k,Math.PI/2,0);
          for(let i=0;i<6&&debris.count<debris.instanceMatrix.count;i++){const ang=i*1.047+hash(e.at*13+i)*.6,vv=8+hash(i*3.3+e.at)*10;
            identity.position.set(e.pos.x+Math.cos(ang)*vv*age,e.pos.y+1+14*age-19.6*age*age,e.pos.z+Math.sin(ang)*vv*age);if(identity.position.y<e.pos.y-1)identity.position.y=e.pos.y-1;
            identity.rotation.set(age*5+i,i,age*3);const sz=.6+hash(i*5.1)*1.2;identity.scale.set(sz,sz*.6,sz);identity.updateMatrix();debris.setMatrixAt(debris.count++,identity.matrix);}}
        else if(e.type==='vent')for(let k=0;k<4;k++)ringAt(pulse,e.pos.x,e.pos.y+k*14,e.pos.z,10+age*30,SAPPHIRE,1-age/2.4);
        else if(e.type==='seal'&&age<1.4)ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,6+age*24,AMBER,1-age/1.4,Math.PI/2,0);
        else if(e.type==='door'&&e.open&&age<1)ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,6+age*18,SAPPHIRE,1-age,0,0);
        else if(e.type==='phase'&&age<1.6)ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,6+age*20,SAPPHIRE,1-age/1.6,Math.PI/2,0);
      }
      // Fire embers riding up ahead of the front.
      if(f!=null&&Math.abs(station(a)-f)<160)for(let i=0;i<14&&debris.count<debris.instanceMatrix.count;i++){
        const ph=(t*.7+hash(i))%1,s0=f+ph*18,x=(hash(i*7.1)-.5)*duct.half*1.8;
        identity.position.set(x,floorAt(s0)+2+ph*duct.clear*.8,point(s0).z);identity.rotation.set(t*3+i,i,t);identity.scale.setScalar(.25+.2*hash(i*3));
        identity.updateMatrix();debris.setMatrixAt(debris.count++,identity.matrix);}
      for(const m of [pulse,beams,debris,watchRing,watchFan]){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}
    },
    dispose(){
      closed=true;
      group.traverse(o=>{if(o.isMesh||o.isPoints){o.geometry?.dispose();for(const m of [o.material].flat())m?.dispose?.();}});
      group.removeFromParent();
      if(scene?.fog===fog)scene.fog=priorFog??null;
    },
  };
}
export const blackFieldNames={limits,station,countdownLeft,decks};
