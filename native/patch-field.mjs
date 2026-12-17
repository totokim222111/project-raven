// S14 chapter 14 field: the Sovereign festival dome at twilight (원안 2.2 / key art / briefing art).
// Zone A: a street of tall neon festival halls with LED façades and patchwork banners, fluorescent patchwork arches,
// giant speaker towers, a wet paver plaza that holds the neon; the dome ahead with the black spire piercing its cap.
// Zone B: the second-floor sound ring inside the dome: the pearl drum wall with LED screens, the steel deck with LED
// lanes, inner truss pylons and the overhead lighting truss with moving heads, road cases, the four METR jam relays
// (matte black, dim red lamps), the jamming curtain over the inner edge while they stand.
// Zone C: the LED equalizer stage (원안 '바닥 전체가 거대한 LED 이퀄라이저 패널'), the seating bowl, eight audio spectrum
// pillars, four speaker stacks, the stepped matte-black METR tower with its interference arcs, sweeping spotlights;
// the tower breaks open when the queen falls.
// S2 rules: seams and fake bevels, material-specific gloss (ceramic, steel, carbon, concrete, LED glass), wear.
// Dynamic lights 0 (emissive and additive only), no post effect, no new HUD element; red is danger: the warned shots
// draw it, the tower keeps only dim warning lamps. Every solid is drawn from the layout numbers (patch-layout.mjs);
// turned and round pieces give their colliders to the extractor (tools/solids_extract.mjs).
import * as T from 'three';
import {mergeGeometries} from '../vendor/three-addons/utils/BufferGeometryUtils.js';
import {center} from '../engine/space.mjs';
import {minimaxId,patchRules} from './patch-combat.mjs';
import {adaptInk,preparePatchKit} from './patch-kit.mjs';
import {arches,barricades,cases,collar,deckH,deckHigh,deckLow,dome,drum,floorY,gateLintel,halls,innerA,limits,plazaAt,point,pylons,railing,
  relays,ringAt,risers,slopes,speakers,spectrum,stacks,station,tower,towerBlocks} from './patch-layout.mjs';

const F=floorY;
const identity=new T.Object3D();
const hash=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
const f1=v=>Number(v).toFixed(1);
const sunDir=new T.Vector3(-.55,.28,-.79).normalize();
const SUN=`vec3(${sunDir.x.toFixed(4)},${sunDir.y.toFixed(4)},${sunDir.z.toFixed(4)})`;
const DOME=`vec2(${f1(dome.x)},${f1(dome.z)})`;
const glsl=`
float pwHash(vec2 p){p=mod(p,289.);vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float pwNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(pwHash(i),pwHash(i+vec2(1,0)),f.x),mix(pwHash(i+vec2(0,1)),pwHash(i+vec2(1,1)),f.x),f.y);}
float pwFbm(vec2 p){return pwNoise(p)*.55+pwNoise(p*2.13+7.)*.3+pwNoise(p*4.7+3.)*.15;}
float pwEdge(float u,float span){float f=fract(u/span);return min(f,1.-f)*span;}
// The festival colours (원안 2.2) and a patchwork pick per cell.
vec3 pwFest(float k){k=fract(k);return k<.25?vec3(.98,.44,.52):k<.5?vec3(.18,.83,.75):k<.75?vec3(.98,.80,.08):vec3(.88,.35,.54);}
// S14-POLISH: the festival night a glossy surface sees (key art): an indigo zenith, a magenta-violet city glow low on
// the horizon, dark below.
vec3 pwSky(vec3 r){
  float up=clamp(r.y,-1.,1.);
  vec3 c=mix(vec3(.13,.04,.20),vec3(.012,.012,.045),smoothstep(.0,.45,up));
  float s=max(dot(normalize(vec3(r.x,0.,r.z)),normalize(vec3(${SUN}.x,0.,${SUN}.z))),0.);
  c+=vec3(.30,.06,.26)*pow(s,4.)*(1.-smoothstep(.0,.25,up))*.8;
  if(up<0.)c=vec3(.02,.015,.04)+vec3(.08,.03,.10)*(1.+up);
  return c;
}
// The hall façades a wet plaza mirrors (fake reflection): the reflected ray meets the façade plane |x| = 82; the LED
// bands, sign frames and window grid there, blurred with the distance travelled.
vec3 pwFacadeMirror(vec3 w,vec3 r,float t){
  if(abs(r.x)<.02||r.y<.0)return vec3(0.);
  float d=(sign(r.x)*82.-w.x)/r.x;if(d<0.||d>420.)return vec3(0.);
  vec3 h=w+r*d;float blur=.02+d*.0012;
  float band=fract(h.y/26.);float led=1.-smoothstep(.0,.05+blur,abs(band-.12));
  vec3 c=pwFest(floor(h.z/9.)*.13+t*.08)*led*1.4;
  vec2 g=vec2(h.z/3.2,h.y/4.5);float win=step(.55,pwHash(floor(g)))*(1.-smoothstep(.3,.5+blur*8.,length(fract(g)-.5)));
  c+=vec3(.35,.45,.85)*win*.18;
  float sign_=step(.7,pwHash(floor(vec2(h.z/22.,h.y/30.))+5.));vec2 sf=fract(vec2(h.z/22.,h.y/30.));
  float frame=1.-smoothstep(.0,.04+blur*2.,min(min(sf.x,1.-sf.x)*1.4,min(sf.y,1.-sf.y)));
  c+=pwFest(pwHash(floor(vec2(h.z/22.,h.y/30.))))*frame*sign_*1.2;
  return c*(1.-smoothstep(120.,420.,d))*step(h.y,w.y+260.);
}
// The drum's inner LED screens a glossy dome floor mirrors: the reflected ray meets the drum (r ${dome.wall[0]}); bars in
// the festival colours where it lands in the screen band, the crown lamps above.
vec3 pwDrumMirror(vec3 w,vec3 r,float t){
  if(r.y<0.)return vec3(0.);
  vec2 o=w.xz-${DOME},dd=r.xz;float a=dot(dd,dd);if(a<1e-4)return vec3(0.);
  float b=dot(o,dd),cc=dot(o,o)-${f1(dome.wall[0] * dome.wall[0])};float disc=b*b-a*cc;if(disc<0.)return vec3(0.);
  float d=(-b+sqrt(disc))/a;vec3 h=w+r*d;
  float ang=atan(h.x-${f1(dome.x)},h.z-${f1(dome.z)});
  float deck=${f1(F)}+55.*clamp((abs(ang)-.2)/2.7,0.,1.),yl=h.y-deck,blur=.01+d*.0009;
  vec3 c=vec3(0.);
  if(yl>12.&&yl<52.){
    vec2 g=vec2(ang*${f1(dome.wall[0])}/22.,(yl-12.)/20.),cell=floor(g),f=fract(g);
    float col=floor(f.x*10.),lvl=.25+.6*(.5+.5*sin(t*(2.+pwHash(cell)*2.)+col*.7+pwHash(cell+col)*6.));
    float bar=smoothstep(.1,.18+blur*6.,fract(f.x*10.))*(1.-smoothstep(.82-blur*6.,.9,fract(f.x*10.)))*step(f.y,lvl);
    c=pwFest(pwHash(cell)+floor(t*.2+pwHash(cell+1.)*4.)*.27)*bar*.9;
  }
  c+=vec3(1.,.85,.6)*(1.-smoothstep(.0,1.5+d*.01,abs(h.y-${f1(dome.top - 8)})))*.8;
  return c*(1.-smoothstep(200.,520.,d));
}
// The eight spectrum pillars a glossy stage floor mirrors: the reflected ray passes within the pillar half-width;
// the lit level climbs the reflection like the pillar's own bars.
vec3 pwPillarMirror(vec3 w,vec3 r,float t){
  vec3 c=vec3(0.);
  if(r.y<.0)return c;
  for(int i=0;i<8;i++){
    float a=(float(i)+.5)/8.*6.2832;vec2 p=${DOME}+vec2(sin(a),cos(a))*${f1(dome.pillarR)};
    vec2 o=p-w.xz;float along=dot(o,normalize(r.xz+1e-5));if(along<0.)continue;
    float side=length(o-normalize(r.xz+1e-5)*along);
    float hy=r.y/max(length(r.xz),1e-3)*along;
    float seed=fract(sin(float(i)*3.7*127.1+311.7)*43758.5453);
    float level=(.35+.5*(.5+.5*sin(t*(3.+seed*2.)+seed*9.))*(.6+.4*sin(t*1.3+seed*4.)))*120.;
    float width=1.-smoothstep(3.5,5.5+along*.012,side);
    float y=hy/120.;vec3 col=mix(vec3(.18,.83,.75),vec3(.98,.44,.52),smoothstep(.2,.9,y));col=mix(col,vec3(.98,.80,.08),step(.85,y));
    c+=col*width*step(hy,level)*step(.18,fract(hy*28./120.))*(1.-smoothstep(80.,260.,along));
  }
  return c;
}
// Neon streaks a wet or glossy surface reflects (view dependent, soft).
vec3 pwNeon(vec3 w,vec3 r,float t){
  float lane=fract(dot(r.xz,vec2(.71,.7))*5.+w.y*.003+t*.01);
  float k=step(.5,fract(lane*3.1));
  return mix(vec3(.18,.83,.75),vec3(.98,.44,.52),k)*(1.-smoothstep(.0,.04,abs(lane-.5)))*smoothstep(-.4,.1,r.y)*(1.-smoothstep(.15,.6,r.y));
}
`;
function eyeClip(material,tag){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace(/void main\s*\(\s*\)\s*\{/,'$&\nif(gl_FragCoord.w>1.)discard;\n');
  };
  material.customProgramCacheKey=()=>key+'-patch-'+tag;
  return material;
}
// --- the S2 surface --------------------------------------------------------------------------------------------------
// aKind: 0 festival hall façade (LED bands, window grid, banner panels), 1 pearl ceramic (drum, collar, lintel),
// 2 dark steel (trusses, pylons, cases, cabinets, risers, barricades), 3 the ground (plaza pavers, ring deck grating,
// seating bowl; picked by the radius from the dome centre), 5 matte carbon (the METR tower, relays), 6 patchwork
// enamel (arches). The red channel of the vertex colour carries a per-object tone.
function surfaceMaterial(state){
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.8,metalness:.05});
  m.onBeforeCompile=shader=>{
    shader.uniforms.pwClock=state.clock;shader.uniforms.pwFall=state.fall;
    shader.vertexShader='attribute float aKind;varying float pwKind;varying vec3 pwWorld;varying vec3 pwN;varying vec2 pwUv;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npwKind=aKind;pwUv=uv;')
        .replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
        vec4 pwW=vec4(transformed,1.);
        #ifdef USE_INSTANCING
        pwW=instanceMatrix*pwW;
        #endif
        pwWorld=(modelMatrix*pwW).xyz;
        mat3 pwM=mat3(modelMatrix);
        #ifdef USE_INSTANCING
        pwM=pwM*mat3(instanceMatrix);
        #endif
        pwN=normalize(pwM*objectNormal);`);
    shader.fragmentShader='uniform float pwClock,pwFall;varying float pwKind;varying vec3 pwWorld;varying vec3 pwN;varying vec2 pwUv;\nvec3 pwGlow;float pwRough,pwMetal,pwSpec;\n'+glsl+
      shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 w=pwWorld,n=normalize(pwN),an=abs(n);float kind=floor(pwKind+.5);float tone=diffuseColor.r;
      vec3 v=normalize(w-cameraPosition);float fres=pow(1.-clamp(dot(-v,n),0.,1.),3.);
      vec2 side=an.x>an.z?w.zy:w.xy;
      pwGlow=vec3(0.);pwRough=.8;pwMetal=.05;pwSpec=1.;
      vec3 c=diffuseColor.rgb;
      vec2 q=min(pwUv,1.-pwUv);float bevel=1.-smoothstep(.004,.02,min(q.x,q.y));
      if(kind<.5){
        // Festival hall: dark composite cladding, a window grid lit warm, horizontal LED bands that cycle the festival
        // colours, a few patchwork banner panels; roof edge lights.
        float seam=1.-smoothstep(.0,.08,min(pwEdge(side.x,6.),pwEdge(side.y,4.5)));
        c=mix(vec3(.045,.035,.06),vec3(.08,.065,.10),pwNoise(side*.11))*(1.-.35*seam);pwRough=.82;pwMetal=.05;
        if(an.y<.5){
          // S14-POLISH: cool lit windows (fewer, blue-white with a magenta few), brighter LED bands, neon sign frames
          // (key art '간판 네온': tube outlines around dark sign panels with glyph bars) and patchwork banners.
          vec2 g=side/vec2(3.2,4.5),cell=floor(g),f=fract(g);
          float win=step(.2,f.x)*step(f.x,.8)*step(.25,f.y)*step(f.y,.75)*step(.55,pwHash(cell+tone*31.));
          vec3 wc=mix(vec3(.45,.55,1.),vec3(1.,.4,.85),step(.8,pwHash(cell+9.)));
          pwGlow+=wc*win*.16*(.35+.65*pwHash(cell+3.));
          float band=fract(w.y/26.+tone*.37);
          float led=(1.-smoothstep(.0,.05,abs(band-.12)));
          pwGlow+=pwFest(floor(side.x/9.)*.13+pwClock*.08+tone)*led*2.;
          vec2 sg=side/vec2(22.,30.),sc=floor(sg),sf=fract(sg);
          float sign_=step(.7,pwHash(sc+5.))*step(${f1(F+8)},w.y);
          float frame=1.-smoothstep(.0,.035,min(min(sf.x,1.-sf.x)*1.4,min(sf.y,1.-sf.y)));
          float panel=step(.06,sf.x)*step(sf.x,.94)*step(.06,sf.y)*step(sf.y,.94);
          vec3 neon=pwFest(pwHash(sc));
          float glyph=step(.5,pwHash(floor(vec2(sf.x*7.,sf.y*4.))+sc*3.))*step(.2,fract(sf.x*7.))*step(.25,fract(sf.y*4.))*step(.18,sf.y)*step(sf.y,.82)*step(.12,sf.x)*step(sf.x,.88);
          float flick=.75+.25*step(.08,fract(pwClock*.7+pwHash(sc+1.)*9.));
          c=mix(c,vec3(.015,.01,.025),sign_*panel);
          pwGlow+=neon*(frame*1.8+glyph*panel*.7)*sign_*flick;
          float pcell=step(.84,pwHash(floor(side/vec2(14.,18.))+tone*7.))*(1.-sign_);
          vec2 pf=fract(side/vec2(14.,18.));
          float inner=step(.08,pf.x)*step(pf.x,.92)*step(.08,pf.y)*step(pf.y,.92);
          c=mix(c,pwFest(pwHash(floor(side/vec2(14.,18.))))*.2,pcell*inner);pwGlow+=pwFest(pwHash(floor(side/vec2(14.,18.))))*pcell*inner*(.3+.2*sin(pwClock*1.3+pwHash(floor(side/vec2(14.,18.)))*6.));
        }else{c=vec3(.05,.045,.07);}
        c+=pwSky(reflect(v,n))*.05*fres;
      }else if(kind<1.5){
        // Pearl ceramic: big panels with recessed seams and a lit lip, warm pearl, a faint grime fade at the foot;
        // inner faces of the drum carry LED screens (patchwork, slowly cycling).
        float seam=1.-smoothstep(.0,.07,min(pwEdge(side.x,8.),pwEdge(side.y,6.)));
        c=mix(vec3(.30,.28,.34),vec3(.38,.35,.42),pwNoise(side*.07))*(1.-.45*seam)*(.86+.14*smoothstep(${f1(F)},${f1(F+30)},w.y));
        pwGlow+=vec3(.55,.4,.9)*seam*.05;
        c+=bevel*vec3(.12,.1,.13);pwRough=.55;pwMetal=.04;
        float rr=length(w.xz-${DOME});
        if(rr<${f1(dome.wall[0]+1)}&&an.y<.5){
          // Inside the dome: dark acoustic panels with thin lit seams.
          float ang=atan(w.x-${f1(dome.x)},w.z-${f1(dome.z)});
          float deck=${f1(F)}+55.*clamp((abs(ang)-.2)/2.7,0.,1.),yl=w.y-deck;
          c=vec3(.03,.025,.045)*(1.-.4*seam)*(.8+.4*pwNoise(side*.05));pwRough=.85;
          pwGlow+=vec3(.5,.35,.6)*seam*.06;
          if(yl>12.&&yl<52.){
            vec2 g=vec2(ang*${f1(dome.wall[0])}/22.,(yl-12.)/20.),cell=floor(g),f=fract(g);
            float frame=1.-smoothstep(.015,.04,min(min(f.x,1.-f.x),min(f.y,1.-f.y)));
            float col=floor(f.x*10.),lvl=.25+.6*(.5+.5*sin(pwClock*(2.+pwHash(cell)*2.)+col*.7+pwHash(cell+col)*6.));
            float bar=step(.18,fract(f.x*10.))*step(fract(f.x*10.),.82)*step(f.y,lvl)*step(.06,fract(f.y*12.));
            vec3 tint=pwFest(pwHash(cell)+floor(pwClock*.2+pwHash(cell+1.)*4.)*.27);
            c=mix(vec3(.012,.01,.02),vec3(.12,.1,.14),frame);pwGlow+=tint*bar*(1.-frame)*1.15;pwRough=.3;
          }
        }
        c+=pwSky(reflect(v,n))*.12*fres;
      }else if(kind<2.5){
        // Dark steel: brushed panels, rivet seams, a polished edge, chipped paint on the rims.
        float seam=1.-smoothstep(.0,.05,min(pwEdge(side.x,2.4),pwEdge(side.y,1.8)));
        c=vec3(.085,.08,.105)*(1.-.4*seam)*(.85+.3*pwNoise(side*1.7));c+=bevel*vec3(.2,.19,.24);
        c+=pwSky(reflect(v,n))*.06*fres+pwNeon(w,reflect(v,n),pwClock)*.22;pwRough=.55;pwMetal=.25;pwSpec=.18;
      }else if(kind<3.5){
        float rr=length(w.xz-${DOME});
        vec3 r=reflect(v,n);
        if(rr>${f1(dome.wall[0])}){
          // Plaza: 4 m concrete pavers with seams, patchwork painted cells, a wet film that holds the neon and the sky.
          vec2 g=w.xz/4.,cell=floor(g),f=fract(g);float e=min(min(f.x,1.-f.x),min(f.y,1.-f.y))*4.;
          float seam=1.-smoothstep(.04,.14,e);
          // S14-POLISH: dark wet stone; the puddles mirror the hall neon (fake reflection) and the night sky.
          c=mix(vec3(.035,.032,.05),vec3(.06,.055,.08),pwHash(cell))*(1.-.5*seam);
          float paint=step(.9,pwHash(floor(w.xz/12.)));c=mix(c,pwFest(pwHash(floor(w.xz/12.)+3.))*.16,paint*.7);
          float wet=smoothstep(.3,.7,pwFbm(w.xz*.025))*(1.-seam*.7);
          vec3 rr2=normalize(r+vec3(pwNoise(w.xz*.25)-.5,0.,pwNoise(w.zx*.25)-.5)*.018);
          pwGlow+=(pwSky(rr2)*.5+pwFacadeMirror(w,rr2,pwClock)*.75+pwNeon(w,rr2,pwClock)*.25)*(.15+.85*wet)*(.3+.7*fres);
          // Guide lanes toward the dome gate.
          float lane=1.-smoothstep(.3,.6,abs(abs(w.x)-26.));pwGlow+=vec3(.18,.83,.75)*lane*.6*step(w.z,${f1(point(-20).z)});
          pwRough=mix(.85,.2,wet);pwMetal=.02;pwSpec=.2;
        }else if(rr>${f1(dome.deck[0])}){
          // Ring deck: steel grating, LED lanes along the ring, amber-black hazard stripes on the inner edge.
          vec2 g=w.xz*1.4;float grid=max(1.-smoothstep(.0,.12,abs(fract(g.x)-.5)),1.-smoothstep(.0,.12,abs(fract(g.y)-.5)));
          c=vec3(.05,.045,.065)*(1.-.4*grid);c+=pwSky(r)*.04*fres;pwRough=.45;pwMetal=.2;pwSpec=.06;
          // S14-POLISH: the polished deck mirrors the drum's LED screens (fake reflection, broken by the grating).
          pwGlow+=pwDrumMirror(w,r,pwClock)*(.25+.75*fres)*(1.-.6*grid);
          float lane=1.-smoothstep(.15,.4,abs(rr-${f1(dome.deck[0]+8)}));float outer=1.-smoothstep(.15,.4,abs(rr-${f1(dome.wall[0]-6)}));
          float ang=atan(w.x-${f1(dome.x)},w.z-${f1(dome.z)});
          pwGlow+=vec3(.18,.83,.75)*lane*(.6+.4*step(.5,fract(ang*60.-pwClock*.8)))+vec3(.98,.44,.52)*outer*.6;
          float edge=1.-smoothstep(${f1(dome.deck[0]+1.5)},${f1(dome.deck[0]+3)},rr);
          c=mix(c,mix(vec3(.05,.05,.05),vec3(.85,.62,.12),step(.5,fract(ang*110.+rr*.2))),edge);
        }else{
          // Seating bowl: concentric seat rows and steps, patchwork seat colours, radial aisles.
          float row=fract(rr/1.4);float step_=step(.55,row);
          float ang=atan(w.x-${f1(dome.x)},w.z-${f1(dome.z)});float aisle=1.-smoothstep(.0,.004,abs(fract(ang*5.73)-.5)-.49);
          vec3 seat=pwFest(pwHash(vec2(floor(ang*18.),floor(rr/1.4))))*.16+vec3(.02);
          c=mix(seat,vec3(.06,.05,.07),step_);c=mix(c,vec3(.1,.09,.11),aisle);pwRough=.8;
          pwGlow+=vec3(.98,.80,.08)*(1.-smoothstep(.0,.08,abs(row-.55)))*.05;
        }
      }else if(kind<5.5){
        // Matte carbon (the METR tower, the relays): a fine twill weave, faint dark red seams, an oily sheen.
        vec2 g=side*3.;float weave=step(.5,fract(g.x+floor(g.y)*.5))*.5+.25;
        c=vec3(.035,.04,.05)*(.75+.3*weave)*(1.-.2*pwNoise(side*.3));
        float seam=1.-smoothstep(.0,.05,min(pwEdge(side.x,5.),pwEdge(side.y,7.)));
        c=mix(c,vec3(.02),seam*.6);c+=pwSky(reflect(v,n))*.05*fres;
        pwGlow+=vec3(.42,.04,.06)*seam*(.3+.3*sin(w.y*.1-pwClock*2.))*(1.-pwFall);
        pwRough=.55;pwMetal=.3;
      }else if(kind<6.5){
        // Patchwork enamel (the arches): bright painted patches in the festival colours, stitched seams.
        vec2 g=side/vec2(3.,3.),cell=floor(g),f=fract(g);float e=min(min(f.x,1.-f.x),min(f.y,1.-f.y))*3.;
        c=pwFest(pwHash(cell))*.2;float stitch=1.-smoothstep(.04,.1,e);c=mix(c,vec3(.5,.48,.5),stitch*.6);
        pwGlow+=pwFest(pwHash(cell))*.62*(1.-stitch);pwRough=.45;pwMetal=.0;
      }else{
        // S14-POLISH: speaker cabinets (the plaza towers, the bowl stacks; key art): the face toward the plaza axis or
        // the stage carries stacked cabinets, two woofers each (dark cones, a gloss crescent, a rim lit in the festival
        // colour that pumps with the beat) and a tweeter horn slot; the other faces are cabinet sides.
        float rr=length(w.xz-${DOME});
        vec2 ctr=rr<${f1(dome.wall[0])}?${DOME}:vec2(0.,w.z);
        vec2 to=normalize(ctr-w.xz+1e-4);float front=step(.6,dot(normalize(n.xz+1e-4),to))*step(an.y,.5);
        vec2 cg=vec2(pwUv.x*2.,w.y/9.),cc=floor(cg),cf=fract(cg);
        float seam=1.-smoothstep(.0,.03,min(min(cf.x,1.-cf.x),min(cf.y,1.-cf.y)));
        c=vec3(.03,.028,.04)*(1.-.5*seam)*(.85+.3*pwNoise(side*2.3));pwRough=.6;pwMetal=.2;pwSpec=.4;
        if(front>.5){
          vec2 q2=(cf-vec2(.5,.44))*vec2(7.5,9.);float rad=length(q2);
          float beat=.5+.5*sin(pwClock*6.2+cc.y*.6+pwHash(cc)*3.);
          float cone=1.-smoothstep(2.9,3.05,rad);
          vec3 coneC=vec3(.012,.01,.016)*(1.+.8*smoothstep(.4,2.9,rad));
          c=mix(c,coneC,cone);
          float rim=(1.-smoothstep(.0,.22,abs(rad-3.15)));
          vec3 ink=pwFest(pwHash(cc+2.));
          pwGlow+=ink*rim*(.8+1.2*beat);
          pwGlow+=vec3(.6,.55,.8)*cone*smoothstep(.6,.0,length(q2-vec2(-1.,1.1)*(1.+.1*beat)))*.08;
          pwGlow+=ink*(1.-smoothstep(.0,.5,rad))*.5*beat;
          float horn=step(abs(q2.x),2.2)*step(abs(q2.y-3.9),.35);
          c=mix(c,vec3(.01),horn);pwGlow+=vec3(1.,.9,.75)*horn*.25;
        }
      }
      diffuseColor.rgb=c;`)
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=pwGlow;')
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(pwRough,.05,1.);')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=clamp(pwMetal,0.,1.);')
      .replace('#include <lights_fragment_end>','#include <lights_fragment_end>\nreflectedLight.directSpecular*=pwSpec;');
  };
  m.customProgramCacheKey=()=>'patch-surface-s2';
  return eyeClip(m,'surface');
}
// The LED equalizer stage floor: 6 m glass tiles, each a column of bars whose level follows a festival beat; rings at
// the stage edge; the shockwave rings bend through it; dims to amber embers when the tower breaks.
function stageMaterial(state){
  return eyeClip(new T.ShaderMaterial({uniforms:{clock:state.clock,shock:state.shock,shockAt:state.shockAt,fall:state.fall,
    fogColor:{value:new T.Color(0x0e0a22)},fogDensity:{value:.0008}},fog:false,
    vertexShader:'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader:`uniform float clock,fall;uniform vec4 shock;uniform float shockAt;uniform vec3 fogColor;uniform float fogDensity;varying vec3 vW;${glsl}
      void main(){
        vec3 v=normalize(vW-cameraPosition);
        vec2 rel=vW.xz-${DOME};float rad=length(rel),ang=atan(rel.x,rel.y);
        vec2 g=vW.xz/6.,cell=floor(g),f=fract(g);float e=min(min(f.x,1.-f.x),min(f.y,1.-f.y))*6.;
        float seam=1.-smoothstep(.05,.16,e);
        // Each tile: 6 bars; the level rides a beat that runs out from the centre.
        float beat=.5+.5*sin(clock*6.2-rad*.06+pwHash(cell)*2.)*.7+.3*sin(clock*2.3+ang*3.);
        float bars=step(.15,fract(f.x*6.))*step(fract(f.x*6.),.85);
        float level=smoothstep(f.y-.03,f.y,beat*(.55+.45*pwHash(cell+2.)));
        vec3 col=pwFest(pwHash(vec2(floor(ang*3.82),floor(rad/30.)))+clock*.02);
        vec3 c=vec3(.006,.005,.012)+col*bars*level*.95*(1.-fall*.85);
        c=mix(c,vec3(.02,.018,.03),seam);
        // S14-POLISH: polished LED glass (key art): the pillars, the drum screens and the crown lamps mirror in it (fake
        // reflections along the reflected ray), rippled a little; the sheen grows toward grazing.
        float fres=.18+.82*pow(1.-clamp(-v.y,0.,1.),3.);
        vec3 nr=normalize(vec3((pwNoise(vW.xz*.35)-.5)*.05,1.,(pwNoise(vW.zx*.35+4.)-.5)*.05));
        vec3 rf=reflect(v,nr);
        c+=pwSky(rf)*.25*fres+(pwPillarMirror(vW,rf,clock)*.6+pwDrumMirror(vW,rf,clock)*.7)*fres*(1.-fall*.6);
        // Gloss streaks of the stage lights across the glass toward the eye.
        float streak=pow(max(dot(normalize(rf.xz+1e-4),normalize(rel+1e-4)),0.),40.)*(1.-smoothstep(.0,.25,abs(rf.y-.12)));
        c+=vec3(.9,.7,1.)*streak*.12*fres;
        // Stage rings: turquoise at the edge, gold inner, the tower plinth.
        c+=vec3(.18,.83,.75)*(1.-smoothstep(.0,.5,abs(rad-${f1(dome.arena-1)})))*1.2+vec3(.98,.80,.08)*(1.-smoothstep(.0,.35,abs(rad-96.)))*.5;
        c+=vec3(.98,.44,.52)*(1.-smoothstep(.0,.3,abs(rad-40.)))*.45*(.6+.4*step(.5,fract(ang*3.82+clock*.2)));
        // The shockwave: magenta rings racing out to 35 m from where she struck.
        if(shock.w>0.){float age=clock-shockAt;float d=length(vW.xz-shock.xz);
          for(int k=0;k<2;k++){float a=age-float(k)*${f1(patchRules.shock.interval)};if(a<0.||a>.9)continue;float front=a*${f1(patchRules.shock.speed)};
            c+=vec3(1.,.37,.82)*(1.-smoothstep(.0,1.8,abs(d-front)))*step(front,${f1(patchRules.shock.radius+1)})*1.6;}}
        // The tower broken: amber embers.
        c+=vec3(.9,.45,.15)*fall*(1.-smoothstep(10.,40.,rad))*.25*pwNoise(vW.xz*.4+clock);
        float fog=1.-exp(-pow(fogDensity*length(vW-cameraPosition),2.));
        gl_FragColor=vec4(mix(c,fogColor,fog*.8),1.);
        #include <colorspace_fragment>
      }`}),'stage');
}
// Audio spectrum pillars: lit bar segments climbing each face to a level that dances (one draw).
function spectrumMaterial(state){
  return eyeClip(new T.ShaderMaterial({uniforms:{clock:state.clock,fall:state.fall},
    vertexShader:`attribute float seed;varying vec3 vL;varying float vS;varying vec3 vN;void main(){vL=position;vS=seed;vN=normal;
      vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader:`uniform float clock,fall;varying vec3 vL;varying float vS;varying vec3 vN;${glsl}
      void main(){
        float y=vL.y+.5;vec2 face=abs(vN.x)>.5?vL.zy:vL.xy;
        float seg=fract(y*28.),col=fract((face.x+.5)*3.);
        float level=.35+.5*(.5+.5*sin(clock*(3.+vS*2.)+vS*9.))*(.6+.4*sin(clock*1.3+vS*4.));
        float lit=step(.18,seg)*step(col,.86)*step(.14,col)*step(y,level)*(1.-fall*.8);
        vec3 c=mix(vec3(.18,.83,.75),vec3(.98,.44,.52),smoothstep(.2,.9,y));c=mix(c,vec3(.98,.80,.08),step(.85,y));
        vec3 base=vec3(.05,.045,.06)+vec3(.12,.1,.14)*step(abs(vN.y),.5)*(1.-step(.06,min(col,1.-col)));
        gl_FragColor=vec4(base+c*lit*1.3,1.);
        #include <colorspace_fragment>
      }`}),'spectrum');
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
  // S14-POLISH (triangles 46k -> 0.6k): the plaza is piecewise linear along the route, so one strip with a row at each
  // slope break; the ring deck and the seating bowl are linear in the radius and in the deck angle, so one polar ring with
  // a spoke at each deck break; a skirt below the dome footprint. Same heights as groundHeight (the solids rule).
  const pos=[],tri=(a,b,c)=>pos.push(...a,...b,...c),quad=(a,b,c,d)=>{tri(a,b,c);tri(a,c,d);};
  const origin=point(0).z,zg=dome.z+dome.wall[0],rows=[-130,...slopes.map(s=>s[0]),origin-zg].filter((s,i,a)=>a.indexOf(s)===i).sort((a,b)=>a-b);
  const xs=[-300,-150,0,150,300];
  for(let j=0;j+1<rows.length;j++)for(let i=0;i+1<xs.length;i++){
    const z0=origin-rows[j],z1=origin-rows[j+1],y0=plazaAt(rows[j]),y1=plazaAt(rows[j+1]);
    quad([xs[i],y0,z0],[xs[i+1],y0,z0],[xs[i+1],y1,z1],[xs[i],y1,z1]);
  }
  const spokes=[...Array.from({length:120},(_,i)=>-Math.PI+i/120*Math.PI*2),-deckHigh,-deckLow,deckLow,deckHigh,Math.PI].sort((a,b)=>a-b)
    .filter((a,i,s)=>i===0||a-s[i-1]>1e-4);
  const radii=[dome.arena,dome.deck[0],dome.wall[1]];
  const heightAt=(phi,r)=>r<=dome.arena?F:r<dome.deck[0]?F+(deckH(phi)-F)*(r-dome.arena)/(dome.deck[0]-dome.arena):deckH(phi);
  const at=(phi,r)=>[dome.x+Math.sin(phi)*r,heightAt(phi,r),dome.z+Math.cos(phi)*r];
  for(let k=0;k+1<spokes.length;k++)for(let j=0;j+1<radii.length;j++){
    const a0=spokes[k],a1=spokes[k+1],r0=radii[j],r1=radii[j+1];
    quad(at(a0,r0),at(a0,r1),at(a1,r1),at(a1,r0));
  }
  const zs=dome.z-dome.wall[1]-12;quad([-300,F-.6,zg],[300,F-.6,zg],[300,F-.6,zs],[-300,F-.6,zs]);
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.computeVertexNormals();
  const n=pos.length/3;
  g.setAttribute('uv',new T.BufferAttribute(new Float32Array(n*2),2));
  g.setAttribute('color',new T.BufferAttribute(new Float32Array(n*3).fill(.5),3));g.setAttribute('aKind',new T.BufferAttribute(new Float32Array(n).fill(3),1));
  const mesh=new T.Mesh(g,material);mesh.name='patch-ground';return mesh;
}
function stageFloor(material){
  const mesh=new T.Mesh(new T.CircleGeometry(dome.arena,128).rotateX(-Math.PI/2),material);
  mesh.position.set(dome.x,F,dome.z);mesh.name='patch-stage-floor';return mesh;
}
// Twilight around the eye: violet zenith, the coral sunset low in the west, thin lit cloud bands.
const SKY_R=2380;
function skyDome(state){
  const m=new T.ShaderMaterial({side:T.BackSide,depthTest:false,depthWrite:false,fog:false,uniforms:{clock:state.clock},
    vertexShader:'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform float clock;varying vec3 vD;${glsl}
      void main(){
        // S14-POLISH: the festival night (key art): indigo zenith, a magenta-violet city glow on the horizon, storm
        // clouds lit from below by the festival, a few soft stars.
        vec3 d=normalize(vD);float up=d.y;
        vec3 c=mix(vec3(.16,.045,.22),vec3(.014,.014,.05),smoothstep(-.02,.42,up));
        float s=max(dot(normalize(vec3(d.x,0.,d.z)),normalize(vec3(${SUN}.x,0.,${SUN}.z))),0.);
        c+=vec3(.42,.08,.36)*pow(s,3.)*(1.-smoothstep(.0,.22,up))*.7+vec3(.05,.12,.24)*pow(1.-s,3.)*(1.-smoothstep(.0,.3,up))*.6;
        if(up>-.03){vec2 q=d.xz/(d.y+.25)*1.8;float k=pwFbm(q*.8+vec2(clock*.003,0.));
          float band=smoothstep(.45,.85,k)*(1.-smoothstep(.2,.8,up));
          vec3 lit=mix(vec3(.10,.05,.16),vec3(.36,.10,.34),pow(s,2.))+vec3(.03,.08,.14)*pow(1.-s,2.);
          c=mix(c,lit*(.6+.6*pwNoise(q*3.)),band*.75);
          vec2 sc=d.xz/(d.y+.6)*90.;vec2 cell=floor(sc);float star=step(.965,pwHash(cell))*(1.-smoothstep(.05,.32,length(fract(sc)-.5)));
          c+=vec3(.75,.8,1.)*star*.5*smoothstep(.12,.5,up)*(1.-band);}
        if(up<-.02)c=mix(c,vec3(.03,.02,.05),smoothstep(-.02,-.2,up));
        gl_FragColor=vec4(c,1.);
      }`});
  const mesh=new T.Mesh(new T.SphereGeometry(SKY_R,48,24),m);mesh.name='patch-sky-dome';mesh.renderOrder=-30;mesh.frustumCulled=false;
  return mesh;
}
// The city around the festival: tower silhouettes with lit windows on a ring beyond every reachable point.
function skyline(){
  // S14-POLISH: night towers, the foot lit violet by the festival, a few neon-lit corners (magenta, cyan).
  const geos=[],col=new T.Color(),foot=new T.Color(0x1a0c2a),top=new T.Color(0x0a0818),neon=[new T.Color(0xff3fb4),new T.Color(0x2de2ff),new T.Color(0x8b5cf6)];
  for(let k=0;k<90;k++){
    const a=k/90*Math.PI*2+hash(k)*.05,r=1900+hash(k*3.1)*300,h=120+hash(k*5.7)*420,w=50+hash(k*2.3)*90;
    const g=new T.BoxGeometry(w,h,w*.8).toNonIndexed();g.rotateY(hash(k*9.1)*3);g.translate(Math.sin(a)*r,h/2-60,Math.cos(a)*r);
    const n=g.attributes.position.count,c=new Float32Array(n*3),p=g.attributes.position;
    for(let i=0;i<n;i++){col.copy(foot).lerp(top,T.MathUtils.smoothstep(p.getY(i),0,500));if(hash(i+k*7)>.84&&p.getY(i)>0)col.lerp(neon[k%3],.45);col.toArray(c,i*3);}
    g.setAttribute('color',new T.BufferAttribute(c,3));geos.push(g);
  }
  const mesh=new T.Mesh(mergeGeometries(geos),new T.MeshBasicMaterial({vertexColors:true,fog:false}));mesh.name='patch-backdrop-panorama';mesh.frustumCulled=false;
  for(const g of geos)g.dispose();
  return mesh;
}
// The dome cap: a geodesic lattice (pale gold seams on dark glass panels) from the drum top to the apex; the spire
// pierces it. One mesh, both faces (inside: the concert dark; outside: the twilight on the glass).
function domeCap(state){
  const y0=80.4,R=dome.cap-y0,theta=Math.acos((dome.top-y0)/R);
  const m=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{clock:state.clock,fogColor:{value:new T.Color(0x2a1c3c)}},fog:false,
    vertexShader:'varying vec3 vW;varying vec3 vN;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader:`uniform float clock;varying vec3 vW;varying vec3 vN;${glsl}
      void main(){
        vec3 v=normalize(vW-cameraPosition);vec3 d=normalize(vW-vec3(${f1(dome.x)},${f1(y0)},${f1(dome.z)}));
        float lon=atan(d.x,d.z)*9.55,lat=acos(clamp(d.y,-1.,1.))*24.;
        vec2 g=vec2(lon+lat*.5,lat);vec2 f=abs(fract(g)-.5);float tri=abs(fract(g.x-g.y*.5+.5)-.5);
        // S14-POLISH: thin anti-aliased seams (the first cut's 6 % bands averaged into a pale lattice at range).
        float sd=min(min(.5-f.x,.5-f.y),.5-tri),sw=fwidth(g.x)+fwidth(g.y);
        float seam=(1.-smoothstep(sw*.2,sw*.7,sd))*.85*(1.-.7*smoothstep(.06,.18,sw));
        bool inside=dot(v,vN)>0.;
        // S14-POLISH: glass you read (key art): from inside, the night sky through dark glass panels with a faint sheen
        // of the stage below, gold seams, lamps at the lattice nodes and twelve heavy ribs; from outside the glass holds
        // the sky and glows with the concert inside.
        float node=1.-smoothstep(.0,.05+sw,length(f-.5)*1.4);
        float rib=smoothstep(.955,.985,abs(fract(atan(d.x,d.z)*1.9099)-.5)*2.);
        vec3 through=pwSky(-v)*.55;
        vec3 sheen=pwFest(pwHash(floor(g*.25))+clock*.03)*.05*(.5+.5*sin(lat*.3-clock));
        vec3 panel=inside?through+sheen+vec3(.008,.006,.016):pwSky(reflect(v,vN))*.5+vec3(.05,.02,.08)+pwFest(pwHash(floor(g*.5)))*.06;
        vec3 c=panel*(1.-.6*max(seam,rib))+vec3(1.,.8,.55)*seam*(inside?.6:.4)+vec3(.6,.55,.75)*rib*(inside?.35:.25)
          +(inside?vec3(.18,.83,.75)*seam*(.25+.25*sin(lon*.4+clock*1.5))+vec3(1.,.9,.7)*node*.9:vec3(1.,.5,.85)*node*.5);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`});
  const g=new T.SphereGeometry(R,72,14,0,Math.PI*2,0,theta);
  const mesh=new T.Mesh(g,m);mesh.position.set(dome.x,y0,dome.z);mesh.name='patch-dome-cap';mesh.frustumCulled=false;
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
function rings(name,count,color,opacity){
  const mesh=new T.InstancedMesh(new T.RingGeometry(.9,1,96).rotateX(-Math.PI/2),glowMaterial(color,opacity),count);
  mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(count*3).fill(1),3);
  mesh.name=name;mesh.count=0;mesh.frustumCulled=false;return mesh;
}
function ringAtMesh(mesh,x,y,z,r,color=0xffffff,rx=0,ry=0){
  if(mesh.count>=mesh.instanceMatrix.count)return;
  identity.position.set(x,y,z);identity.rotation.set(rx,ry,0);identity.scale.set(r,1,r);identity.updateMatrix();
  mesh.setMatrixAt(mesh.count,identity.matrix);mesh.setColorAt(mesh.count,tint.setHex(color));mesh.count++;
}

export function attachPatch(root,stage){
  const group=new T.Group();group.name='patch-dome';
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
  const state={clock:{value:0},fall:{value:0},shock:{value:new T.Vector4(0,0,0,0)},shockAt:{value:-99}};
  const surface=surfaceMaterial(state),emit=emitterMaterial(),materials={solid:surface,emit};
  const groundMesh=ground(surface),stage14Floor=stageFloor(stageMaterial(state));
  // Zone A halls (the red channel carries a per-hall tone).
  const half=Math.ceil(halls.length/2);
  for(let q=0;q<2;q++)batch(group,'patch-halls',materials,b=>{
    for(const h of halls.slice(q*half,(q+1)*half))b.box(...boxOf(h,new T.Color((h.tone??0)/5+.05,0,0).getHex(),0));
  });
  batch(group,'patch-hall-lights',materials,b=>{
    for(const h of halls)if(h.row===0&&h.side){
      const x=h.side*(h.inner+.2),g=plazaAt(station(h));
      b.box(x,g+30,h.z,.3,.6,h.d*.9,[0xfb7185,0x2dd4bf,0xfacc15][Math.abs(Math.round(h.z))%3],2,'emit');
      b.box(x,Math.min(h.h,limits.ceiling)-6,h.z,.3,.4,h.d*.9,0xffd6a8,2,'emit');
    }
  });
  // Patchwork arches (enamel patches) with pennant strings and marquee bulbs.
  batch(group,'patch-arches',materials,b=>{
    for(const a of arches){for(const l of a.legs)b.box(...boxOf(l,.5,6));b.box(...boxOf(a.beam,.5,6));}
  });
  batch(group,'patch-arch-lights',materials,b=>{
    for(const a of arches){
      const z=point(a.s).z;
      for(let x=-a.half;x<=a.half;x+=4)b.box(x,a.top-5.3,z-3.1,.6,.6,.2,[0xfacc15,0xfb7185,0x2dd4bf][Math.abs(Math.round(x/4))%3],2,'emit');
      for(const l of a.legs)for(let y=a.g+3;y<a.top-6;y+=4)b.box(l.x,y,z-3.1,.5,.5,.2,0xfff1c2,2,'emit');
      // Pennant string: triangles hanging between the legs under the beam.
      for(let k=0;k<22;k++){const x=-a.half+3+k*(2*a.half-6)/21,sag=Math.sin(k/21*Math.PI)*6;
        b.geometry(new T.ConeGeometry(1.1,2.4,3).rotateZ(Math.PI),[0xfb7185,0x2dd4bf,0xfacc15,0xe0588a][k%4],2,'emit',x,a.top-9-sag,z);}
    }
  });
  // S14-POLISH: festival bunting (key art '페스티벌 깃발 줄'): strings of pennants from hall to hall across the plaza,
  // crossing in pairs, high over the speaker towers (no collider: cloth and cord, like the arch pennants).
  batch(group,'patch-flags',materials,b=>{
    const hallAt=(side,s)=>halls.find(h=>h.row===0&&h.side===side&&Math.abs(h.z-point(s).z)<=h.d/2)?.inner??78;
    const colors=[0xfb7185,0x2dd4bf,0xfacc15,0xe0588a,0x8b5cf6,0xff3fb4];
    [[60,96],[120,128],[170,104],[250,118],[300,100],[380,126],[420,108],[500,120],[545,102]].forEach(([s,lift],k)=>{
      for(const flip of [0,1]){
        const sL=s+(flip?28:0),sR=s+(flip?0:28),xL=-hallAt(-1,sL)+.4,xR=hallAt(1,sR)-.4;
        const yL=plazaAt(sL)+lift+(flip?6:0),yR=plazaAt(sR)+lift+(flip?0:6),sag=9+3*(k%3);
        const at=t=>({x:xL+(xR-xL)*t,y:yL+(yR-yL)*t-Math.sin(t*Math.PI)*sag,z:point(sL+(sR-sL)*t).z});
        const N=12;
        for(let i=0;i<N;i++){const p=at(i/N),q=at((i+1)/N),d=new T.Vector3(q.x-p.x,q.y-p.y,q.z-p.z),len=d.length();
          const cord=new T.BoxGeometry(.14,.14,len).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),d.normalize()));
          b.geometry(cord,0x8b8099,2,'emit',(p.x+q.x)/2,(p.y+q.y)/2,(p.z+q.z)/2);}
        const M=30;
        for(let i=1;i<M;i++){const p=at(i/M);
          b.geometry(new T.ConeGeometry(1.3,3,3,1,true).rotateZ(Math.PI).rotateY(i*.7),colors[(i+k+flip)%colors.length],2,'emit',p.x,p.y-1.6,p.z);}
      }
    });
  });
  // Speaker towers: cabinet stacks with woofer cones (dark) and lit rims.
  // S14-POLISH: the woofers, rims and horns are drawn by the cabinet surface (kind 7) on the tower's own box (was cone
  // and torus geometry, 20k triangles); a lit cap line and a line-array crown on top.
  batch(group,'patch-speakers',materials,b=>{for(const s of speakers){b.box(...boxOf(s,.5,7));
    b.box(s.x,s.h+.2,s.z,s.w*.9,.3,s.d*.9,0xfacc15,2,'emit');
    for(let k=0;k<3;k++)b.box(s.x-s.side*(s.w/2+.06),s.h-1.4-k*1.6,s.z,.12,.5,s.d*.8,[0xff3fb4,0x2de2ff,0xfacc15][k],2,'emit');}});
  const riserMesh=instanced('patch-risers',new T.BoxGeometry(1,1,1),surface,risers.map(k=>matrixOf(k.x,k.y+k.h/2-.5,k.z,k.w,k.h+1,k.d,0,k.ry,0)),2);
  // The drum wall (turned segments), the collar annex, the gate lintel and its frame lights.
  const drumMesh=instanced('patch-drum',new T.BoxGeometry(1,1,1),surface,drum.map(c=>matrixOf(c.x,(c.bottom+c.h)/2,c.z,c.w,c.h-c.bottom,c.d,0,c.angle,0)),1);
  const collarMesh=instanced('patch-collar',new T.BoxGeometry(1,1,1),surface,collar.map(c=>matrixOf(c.x,(c.bottom+c.h)/2,c.z,c.w,c.h-c.bottom,c.d,0,c.angle,0)),1);
  batch(group,'patch-gate-lintel',materials,b=>{b.box(...boxOf(gateLintel,.5,1));});
  batch(group,'patch-drum-lights',materials,b=>{
    // Outer face: lit patchwork banners and a crown line of warm lamps (seen from the plaza); the gate frame.
    for(const c of drum){const r=dome.wall[1]+.15;const x=dome.x+Math.sin(c.angle)*r,z=dome.z+Math.cos(c.angle)*r;
      b.box(x,dome.top-8,z,c.w*.9,.6,.15,0xffd6a8,2,'emit',c.angle);
      if(c.i%2===0)b.box(x,F+60+(c.i%6)*6,z,c.w*.55,22,.15,[0xfb7185,0x2dd4bf,0xfacc15][c.i%3],2,'emit',c.angle);}
    const gz=gateLintel.z+gateLintel.d/2+.1;
    for(let x=-dome.gate.half;x<=dome.gate.half;x+=3)b.box(x,dome.gate.top-.6,gz,1,1,.2,0xfacc15,2,'emit');
    for(const sx of [-1,1])for(let y=F+2;y<dome.gate.top;y+=3)b.box(sx*(dome.gate.half-.6),y,gz,.8,.8,.2,0x2dd4bf,2,'emit');
  });
  // The ring: pylons (cylinders), the railing (turned boxes), the overhead lighting truss (thin, no collider), moving
  // heads, road cases, the barricade screen towers.
  const pylonMesh=instanced('patch-pylons',new T.CylinderGeometry(1,1,1,10),surface,pylons.map(p=>matrixOf(p.x,(p.bottom+p.h)/2,p.z,p.r,p.h-p.bottom,p.r)),2);
  const railMesh=instanced('patch-railing',new T.BoxGeometry(1,1,1),surface,railing.map(r=>matrixOf(r.x,(r.bottom+r.h)/2,r.z,r.w,r.h-r.bottom,r.d,0,r.angle,0)),2);
  const caseMesh=instanced('patch-cases',new T.BoxGeometry(1,1,1),surface,cases.map(k=>matrixOf(k.x,k.y+k.h/2-.5,k.z,k.w,k.h+1,k.d,0,k.ry,0)),2);
  const barricadeMesh=instanced('patch-barricades',new T.BoxGeometry(1,1,1),surface,barricades.map(k=>matrixOf(k.x,(k.bottom+k.h)/2,k.z,k.w,k.h-k.bottom,k.d,0,k.angle,0)),2);
  batch(group,'patch-fx-truss',materials,b=>{
    // The truss ring at pylon top + 0, a second chord 4 m above; cross members; the outer chord on the drum.
    for(const p of pylons){
      const a0=p.angle,a1=a0+Math.PI*2/60,g0=p.h,g1=deckH(a1)+dome.pylonTop;
      for(const [r,dy] of [[dome.pylonR,0],[dome.pylonR,4],[dome.wall[0]-2,6],[dome.wall[0]-2,10]]){
        const s=ringAt(a0,r),e=ringAt(a1,r),y0=g0+dy+(r>220?4:0),y1=g1+dy+(r>220?4:0);
        const len=Math.hypot(e.x-s.x,e.z-s.z,y1-y0);
        b.box((s.x+e.x)/2,(y0+y1)/2,(s.z+e.z)/2,.5,.5,len,0x2a2732,2,'solid',Math.atan2(e.x-s.x,e.z-s.z),-Math.atan2(y1-y0,Math.hypot(e.x-s.x,e.z-s.z)));
      }
      const o=ringAt(a0,dome.wall[0]-2),i=ringAt(a0,dome.pylonR);
      const len=Math.hypot(o.x-i.x,o.z-i.z);
      b.box((o.x+i.x)/2,g0+5,(o.z+i.z)/2,.4,.4,len,0x2a2732,2,'solid',a0);
      // Moving heads under the truss (lamp bodies) and the lit lens.
      if(p.i%2===0){b.box(i.x,g0-1.4,i.z,1.6,1.6,1.6,0x1c1a22,2,'solid',a0);b.box(i.x,g0-2.3,i.z,1.1,.2,1.1,[0xfff1c2,0xfb7185,0x2dd4bf][p.i%3],2,'emit');}
    }
  });
  batch(group,'patch-ring-lights',materials,b=>{
    for(const r of railing){const p=ringAt(r.angle,dome.deck[0]+.15);b.box(p.x,r.h+.1,p.z,r.w*.95,.18,.25,0x2dd4bf,2,'emit',r.angle);}
    for(const k of cases){b.box(k.x,k.y+k.h-.3,k.z,k.w*1.01,.25,k.d*1.01,0xfacc15,2,'emit',k.ry);}
    for(const k of barricades){const inward=ringAt(k.angle,dome.deck[0]+k.w*.0,0);
      for(const side of [-1,1]){const p=ringAt(k.angle+side*(k.d/2+.1)/ (dome.deck[0]+k.w/2),(dome.deck[0]+dome.wall[0])/2);
        for(let y=k.bottom+8;y<k.h-20;y+=22)b.box(p.x,y,p.z,k.w*.86,14,.2,[0xfb7185,0x2dd4bf,0xfacc15][(Math.round(y)>>4)%3],2,'emit',k.angle);}
      void inward;}
  });
  // Relays: bases (blocks), masts (dynamic: a destroyed one hides) with the black emitter box and dim red lamps.
  batch(group,'patch-relay-base',materials,b=>{for(const re of relays){b.box(...boxOf(re.base,.5,5));
    b.box(re.x,re.base.h-.4,re.z,8.2,.3,8.2,0xf5b041,2,'emit');}});
  const masts=relays.map(re=>batch(group,'patch-relay-mast-'+re.id.slice(-1),materials,b=>{
    b.box(...boxOf(re.mast,.5,5));
    b.box(re.x,re.top+2,re.z,6,4,6,.5,5);
    for(let y=re.mast.bottom+3;y<re.top;y+=6)b.box(re.x,y,re.z,3.3,.2,3.3,0x7f1d1d,2,'emit');
    b.box(re.x,re.top+4.3,re.z,.5,5,.5,0x2a2732,2);b.box(re.x,re.top+7,re.z,.9,.9,.9,0x991b1b,2,'emit');
  }));
  // Zone C: spectrum pillars (equalizer shader), speaker stacks, the tower.
  const specGeo=new T.BoxGeometry(1,1,1);specGeo.setAttribute('seed',new T.InstancedBufferAttribute(new Float32Array(spectrum.map(s=>hash(s.i*3.7))),1));
  const specMesh=new T.InstancedMesh(specGeo,spectrumMaterial(state),spectrum.length);specMesh.name='patch-spectrum';
  spectrum.forEach((s,i)=>specMesh.setMatrixAt(i,matrixOf(s.x,(s.bottom+s.h)/2,s.z,s.w,s.h-s.bottom,s.d,0,s.angle,0)));specMesh.instanceMatrix.needsUpdate=true;
  const stackMesh=instanced('patch-stacks',new T.BoxGeometry(1,1,1),surface,stacks.map(s=>matrixOf(s.x,(s.bottom+s.h)/2,s.z,s.w,s.h-s.bottom,s.d,0,s.angle,0)),7);
  const towerTiers=towerBlocks.map((t,i)=>batch(group,'patch-tower-'+i,materials,b=>{
    b.box(0,0,0,t.w,t.h-t.bottom,t.d,.5,5);
    // Dim warning lamps on the corners, a dark red seam band per tier.
    for(const sx of [-1,1])for(const sz of [-1,1])for(let y=-(t.h-t.bottom)/2+4;y<(t.h-t.bottom)/2-2;y+=10)
      b.box(sx*(t.w/2+.05),y,sz*(t.d/2+.05),.4,.6,.4,0x7f1d1d,2,'emit');
  }));
  const spire=batch(group,'patch-tower-spire',materials,b=>{
    const t=tower.tiers.at(-1),top=t[2];
    b.geometry(new T.CylinderGeometry(.4,t[0]/2*1.41,tower.spire-top,4,1).rotateY(Math.PI/4),.5,5,'solid',0,(tower.spire+top)/2,0);
    b.box(0,tower.spire-4,0,.6,.6,.6,0x991b1b,2,'emit');
  });
  spire.position.set(tower.x,0,tower.z);
  // Spotlight beams from the moving heads onto the stage (narrow additive cones, a few) and the jamming curtain /
  // the duel ward (patches near the pilot only).
  // S14-POLISH: sixteen beams (was ten), brighter, soft at the edges like a lit haze shaft (the view angle to the
  // cone wall), fading down the beam; gone near the eye.
  const beamCount=16,beams=new T.InstancedMesh(new T.CylinderGeometry(.5,5.5,1,12,1,true).translate(0,-.5,0),new T.ShaderMaterial({transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,side:T.DoubleSide,vertexShader:`varying vec3 vC;varying float vY;varying float vD;varying float vE;void main(){vC=vec3(1.);
      #ifdef USE_INSTANCING_COLOR
      vC=instanceColor;
      #endif
      vY=position.y;vec4 mv=modelViewMatrix*instanceMatrix*vec4(position,1.);vD=-mv.z;
      vec3 n=normalize(mat3(modelViewMatrix*instanceMatrix)*vec3(position.x,0.,position.z));vE=abs(dot(n,normalize(-mv.xyz)));
      gl_Position=projectionMatrix*mv;}`,
    fragmentShader:'varying vec3 vC;varying float vY;varying float vD;varying float vE;void main(){float a=.2*(1.+vY*.8)*smoothstep(20.,60.,vD)*pow(vE,1.5);gl_FragColor=vec4(vC,a);}'}),beamCount);
  beams.instanceColor=new T.InstancedBufferAttribute(new Float32Array(beamCount*3),3);beams.name='patch-fx-spot-glow';beams.frustumCulled=false;
  const patchShader=(colorA,colorB,cell)=>new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
    uniforms:{clock:state.clock,eye:{value:new T.Vector3()},fade:{value:1}},
    vertexShader:'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader:`uniform float clock,fade;uniform vec3 eye;varying vec3 vW;${glsl}void main(){
      // S14-POLISH: a lit grid on a band 10~60 m from the eye (was a filled noise sheet at full strength right at the
      // eye: the C-entry yellow-green wash). Nothing within 6 m, at most 0.3 at 8 m (VR rule).
      float dist=distance(vW,cameraPosition),near=smoothstep(6.,14.,dist)*(1.-smoothstep(34.,64.,distance(vW,eye)));if(near<.01)discard;
      vec2 q=vec2(atan(vW.x-(${f1(dome.x)}),vW.z-(${f1(dome.z)}))*${cell},vW.y*.25);
      // (The first cut took min() of the two cell offsets, so 'grid' was 1 over the whole sheet and 0 only at the cell
      // corners: a filled wash with dark crosses. The lines are where either offset nears the cell edge.)
      float n=pwNoise(q*vec2(1.,3.)+vec2(0.,clock*4.));float edge=.5-max(abs(fract(q.x)-.5),abs(fract(q.y)-.5)),fw=fwidth(q.x)+fwidth(q.y);
      float grid=1.-smoothstep(fw*.6,fw*1.6+.008,edge);
      float a=(grid*.22+n*grid*.14+n*.02)*near*fade;
      gl_FragColor=vec4(mix(${colorA},${colorB},n),a);}`});
  const curtainArc=.5,curtainH=80;
  const curtain=new T.Mesh(new T.CylinderGeometry(dome.curtain,dome.curtain,curtainH,20,1,true,-curtainArc/2,curtainArc),patchShader('vec3(.55,.12,.75)','vec3(.95,.3,.75)','42.'));
  curtain.name='patch-fx-curtain-glow';curtain.visible=false;curtain.frustumCulled=false;
  const ward=new T.Mesh(new T.CylinderGeometry(dome.arena-2,dome.arena-2,70,20,1,true,-.6,1.2),patchShader('vec3(.18,.83,.75)','vec3(.98,.80,.08)','30.'));
  ward.name='patch-fx-ward-glow';ward.visible=false;ward.frustumCulled=false;
  // S14-POLISH: searchlights into the night sky from the hall roofs and behind the dome (key art, briefing): long thin
  // additive cones, soft-edged, fading up the beam, sweeping slowly (outside the dome only; the roofs are over the ceiling).
  const lampRows=[[40,-1],[120,1],[200,-1],[280,1],[360,-1],[440,1],[520,-1],[90,1],[330,1],[470,-1]].map(([s,side],i)=>{
    const h=halls.find(q=>q.row===1&&q.side===side&&Math.abs(q.z-point(s).z)<=q.d/2+6)??halls.find(q=>q.row===0&&q.side===side);
    return {x:side*(Math.abs(h.x)),y:Math.max(h.h,limits.ceiling+30),z:point(s).z,seed:hash(i*7.3),color:[0xd8d0ff,0x2de2ff,0xff3fb4][i%3]};
  });
  for(const [x,z] of [[-170,-120],[170,-120],[-60,-210],[60,-210]])lampRows.push({x,y:F+260,z,seed:hash(x*.37+z),color:0xd8d0ff});
  const search=new T.InstancedMesh(new T.CylinderGeometry(16,.8,1,10,1,true).translate(0,.5,0),new T.ShaderMaterial({transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,side:T.DoubleSide,vertexShader:`varying vec3 vC;varying float vY;varying float vE;void main(){vC=vec3(1.);
      #ifdef USE_INSTANCING_COLOR
      vC=instanceColor;
      #endif
      vY=position.y;vec4 mv=modelViewMatrix*instanceMatrix*vec4(position,1.);
      vec3 n=normalize(mat3(modelViewMatrix*instanceMatrix)*vec3(position.x,0.,position.z));vE=abs(dot(n,normalize(-mv.xyz)));
      gl_Position=projectionMatrix*mv;}`,
    fragmentShader:'varying vec3 vC;varying float vY;varying float vE;void main(){float a=.22*pow(1.-vY,1.4)*pow(vE,1.5);gl_FragColor=vec4(vC,a);}'}),lampRows.length);
  search.instanceColor=new T.InstancedBufferAttribute(new Float32Array(lampRows.length*3),3);search.name='patch-fx-searchlight-glow';search.frustumCulled=false;
  lampRows.forEach((l,i)=>search.setColorAt(i,tint.setHex(l.color)));
  batch(group,'patch-sky-searchlamps',materials,b=>{for(const l of lampRows){b.box(l.x,l.y+1.2,l.z,3.2,2.4,3.2,.5,2);b.box(l.x,l.y+2.5,l.z,2.4,.3,2.4,0xffffff,2,'emit');}});
  // S14-POLISH: haze (key art: smoke on the stage floor, a lit mist down the street). Additive vertical sheets of soft
  // noise: three across the plaza, a low ring at the stage edge and one round the tower foot. Nothing within 6 m of the eye,
  // at most 0.3 at 8 m.
  const hazeMaterial=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
    uniforms:{clock:state.clock,fall:state.fall},
    vertexShader:'attribute float aTint;varying vec3 vW;varying float vV;varying float vT;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vV=uv.y;vT=aTint;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader:`uniform float clock,fall;varying vec3 vW;varying float vV;varying float vT;${glsl}void main(){
      float dist=distance(vW,cameraPosition),near=smoothstep(6.,16.,dist);if(near<.01)discard;
      float n=pwFbm(vW.xz*.03+vec2(vW.y*.02,clock*.05))*pwNoise(vec2(vW.x+vW.z,vW.y*2.)*.05+clock*.08);
      float body=(1.-smoothstep(.0,1.,vV))*smoothstep(.0,.08,vV);
      vec3 c=mix(vec3(.42,.22,.75),pwFest(vT+n*.4),.45);
      float a=n*body*near*.3*(1.-fall*.4);
      gl_FragColor=vec4(c,a);}`});
  const hazeGeos=[];
  const sheet=(g,tintKey)=>{g=g.index?g.toNonIndexed():g;g.setAttribute('aTint',new T.BufferAttribute(new Float32Array(g.attributes.position.count).fill(tintKey),1));hazeGeos.push(g);};
  for(const [s,k] of [[160,.1],[300,.35],[440,.6]]){const g0=plazaAt(s),half=innerA(s)+4;
    sheet(new T.PlaneGeometry(2*half,60,1,1).translate(0,30+g0,point(s).z),k);}
  sheet(new T.CylinderGeometry(dome.arena+1,dome.arena+1,16,48,1,true).translate(dome.x,F+8,dome.z),.2);
  sheet(new T.CylinderGeometry(30,30,12,24,1,true).translate(dome.x,F+6,dome.z),.7);
  const haze=new T.Mesh(mergeGeometries(hazeGeos),hazeMaterial);haze.name='patch-fx-haze-glow';haze.frustumCulled=false;
  for(const g of hazeGeos)g.dispose();
  // The sky: twilight, the city ring, the dome cap.
  const sky=skyDome(state),city=skyline(),cap=domeCap(state);
  // FX: warned lines (danger red), shock rings (magenta), adaptation bursts (in the learned colour), relay pulses,
  // missile halos, interference arcs at the tower top (dark red), tower debris.
  const pulse=rings('patch-fx-pulse-glow',24,0xffffff,.8);
  const arcs=lines('patch-fx-arc-laser',24,new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.85,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
  const halos=lines('patch-fx-halo-flash',12,new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.9,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
  const debris=new T.InstancedMesh(new T.BoxGeometry(1,1,1),surface,40);debris.name='patch-fx-tower-debris';debris.count=0;debris.frustumCulled=false;
  {const g=debris.geometry,n=g.attributes.position.count;g.setAttribute('color',new T.BufferAttribute(new Float32Array(n*3).fill(.5),3));
    g.setAttribute('aKind',new T.BufferAttribute(new Float32Array(n).fill(5),1));}
  group.add(groundMesh,stage14Floor,riserMesh,drumMesh,collarMesh,pylonMesh,railMesh,caseMesh,barricadeMesh,specMesh,stackMesh,
    sky,city,cap,beams,curtain,ward,pulse,arcs,halos,debris,search,haze);
  let closed=false;
  const spots=Array.from({length:beamCount},(_,i)=>({a:(i+.5)/beamCount*Math.PI*2,seed:hash(i*4.1),color:[0xfff1c2,0xff3fb4,0x2de2ff,0xfacc15,0xb388ff][i%5]}));
  return {
    async prepare(){await preparePatchKit();},
    update(run){
      if(closed)return;
      claimScene();
      const t=run.combatComplete?run.flightTime??run.time:run.time,a=run.actor,s=run.patch;
      state.clock.value=t;
      const eye={x:a.x,y:a.y+a.center,z:a.z};
      sky.position.set(eye.x,eye.y,eye.z);city.position.set(eye.x,F-60,eye.z);
      const rEye=Math.hypot(a.x-dome.x,a.z-dome.z),inside=rEye<dome.wall[0]+2;
      // Relay masts and the tower tiers (they collapse with their blocks).
      relays.forEach((re,i)=>{const u=run.units.find(v=>v.id===re.id);masts[i].visible=!(u&&u.hp<=0)&&!run.priorDefeats?.has(re.id);});
      const fallAge=s?.towerFallAt!=null?t-s.towerFallAt:-1;
      state.fall.value=fallAge<0?0:Math.min(1,fallAge/2.4);
      (s?.tower??towerBlocks).forEach((b,i)=>{const full=towerBlocks[i],k=Math.max(.001,(b.h-b.bottom)/(full.h-full.bottom));
        towerTiers[i].position.set(b.x,b.bottom+(full.h-full.bottom)*k/2,b.z);towerTiers[i].scale.set(1,k,1);towerTiers[i].visible=k>.01;});
      spire.visible=fallAge<0;
      // The curtain while the relays stand; the ward while the duel runs (near the pilot only).
      const curtainOn=s&&run.zones.has('patch-b')&&!run.zones.has('patch-relays')&&inside;
      curtain.visible=Boolean(curtainOn)&&rEye<dome.curtain+48;
      if(curtain.visible){curtain.rotation.y=Math.atan2(a.x-dome.x,a.z-dome.z);curtain.position.set(dome.x,Math.max(F+curtainH/2,Math.min(limits.ceiling-curtainH/2,a.y)),dome.z);
        curtain.material.uniforms.eye.value.set(eye.x,eye.y,eye.z);}
      const wardOn=s?.duelAt!=null&&!run.zones.has('patch-queen-down')&&!run.combatComplete;
      ward.visible=wardOn&&rEye>dome.arena-50;
      if(ward.visible){ward.rotation.y=Math.atan2(a.x-dome.x,a.z-dome.z);ward.position.set(dome.x,Math.max(F+35,a.y),dome.z);ward.material.uniforms.eye.value.set(eye.x,eye.y,eye.z);}
      // Spotlights sweep the stage from the truss (inside the dome only).
      beams.visible=inside;beams.count=0;
      if(inside)spots.forEach((sp,i)=>{
        const p=ringAt(sp.a,dome.pylonR-1),top=deckH(sp.a)+dome.pylonTop-2.5;
        const ang=sp.a+Math.sin(t*.35+sp.seed*6)*.5,rad=40+60*(.5+.5*Math.sin(t*.27+sp.seed*9));
        const target={x:dome.x+Math.sin(ang)*rad,y:F,z:dome.z+Math.cos(ang)*rad};
        dir.set(target.x-p.x,target.y-top,target.z-p.z);const len=dir.length();
        identity.position.set(p.x,top,p.z);identity.quaternion.setFromUnitVectors(new T.Vector3(0,-1,0),dir.normalize());identity.scale.set(1,len,1);identity.updateMatrix();
        beams.setMatrixAt(beams.count,identity.matrix);beams.setColorAt(beams.count,tint.setHex(sp.color).multiplyScalar(fallAge>0?.4:1));beams.count++;
      });
      beams.instanceMatrix.needsUpdate=true;if(beams.instanceColor)beams.instanceColor.needsUpdate=true;
      // Searchlights sweep the sky (outside the dome).
      search.visible=!inside;
      if(search.visible){
        lampRows.forEach((l,i)=>{
          const yaw=l.seed*6.28+Math.sin(t*.18+l.seed*9)*1.1,tilt=.28+.22*(.5+.5*Math.sin(t*.23+l.seed*5));
          dir.set(Math.sin(yaw)*Math.sin(tilt),Math.cos(tilt),Math.cos(yaw)*Math.sin(tilt));
          identity.position.set(l.x,l.y+2.6,l.z);identity.quaternion.setFromUnitVectors(up,dir);identity.scale.set(2,1300,2);identity.updateMatrix();
          search.setMatrixAt(i,identity.matrix);
        });
        search.instanceMatrix.needsUpdate=true;
      }
      // Shockwave rings on the stage floor (shader) from the latest strike.
      const ring=s?.rings?.at(-1);
      if(ring){state.shock.value.set(ring.origin.x,ring.origin.y,ring.origin.z,1);state.shockAt.value=s.rings[0].at;}
      else state.shock.value.w=0;
      pulse.count=arcs.count=halos.count=debris.count=0;
      // Pulses: adaptation (the learned colour), shock tell (magenta), curtain fall and landing (gold), tower (amber).
      for(const e of s?.effects??[]){
        const age=t-e.at;if(age>2.2)continue;
        if(e.type==='adapt'){for(let k=0;k<2;k++)ringAtMesh(pulse,e.pos.x,e.pos.y-3+k*3,e.pos.z,4+age*(22+k*8),adaptInk[e.attribute??0]);}
        else if(e.type==='tell'){ringAtMesh(pulse,e.pos.x,e.pos.y+.4,e.pos.z,patchRules.shock.radius*(1-Math.min(1,age/patchRules.shock.tell))+2,0xff5fd0);
          ringAtMesh(pulse,e.pos.x,e.pos.y+.4,e.pos.z,patchRules.shock.radius,0xff5fd0);}
        else if(e.type==='curtain')ringAtMesh(pulse,e.pos.x,e.pos.y+40,e.pos.z,dome.curtain*(1-age/2.2*.4),0xc084fc);
        else if(e.type==='land')ringAtMesh(pulse,e.pos.x,F+.3,e.pos.z,6+age*40,0xfacc15);
        else if(e.type==='tower')ringAtMesh(pulse,e.pos.x,F+.3,e.pos.z,10+age*55,0xf59e0b);
      }
      // Relays broadcast dark pulses while the curtain stands.
      if(curtainOn)for(const re of relays){const u=run.units.find(v=>v.id===re.id);if(!u||u.hp<=0||run.priorDefeats?.has(re.id))continue;
        if(Math.hypot(re.x-a.x,re.z-a.z)>360)continue;const ph=(t*.6+re.angle)%1;ringAtMesh(pulse,re.x,re.top+3,re.z,2+ph*16,0xc084fc);}
      // Interference arcs crackling around the spire top (dark red, the tower's own) until it breaks.
      if(fallAge<0){const top=tower.tiers.at(-1)[2];
        for(let k=0;k<6;k++){const seed=Math.floor(t*7)+k*13,ang=hash(seed)*6.28,h=top+hash(seed+1)*120;
          let last={x:tower.x,y:h,z:tower.z};
          for(let j=1;j<=3;j++){const p={x:tower.x+Math.sin(ang+j*.3)*j*9,y:h+(hash(seed+j*3)-.5)*14,z:tower.z+Math.cos(ang+j*.3)*j*9};
            link(arcs,last,p,.35,j%2?0x991b1b:0xc026d3,.9);last=p;}}}
      // Missile halos: a glow in each round's festival colour.
      for(const p of run.projectiles)if(p.patchMissile)link(halos,{x:p.x,y:p.y,z:p.z},{x:p.x-p.vx*.03,y:p.y-p.vy*.03,z:p.z-p.vz*.03},1.4,adaptInk[[0,1,2][p.patchColor??0]],1);
      // The queen's adaptation flash: a ring of her learned colour around her for a moment.
      const q=run.units.find(u=>u.id===minimaxId&&u.hp>0&&!u.departed);
      if(q&&s?.flashAt!=null&&t-s.flashAt<.8){const c=center(q);ringAtMesh(pulse,c.x,c.y,c.z,5+(t-s.flashAt)*14,adaptInk[s.flashAttr??0],Math.PI/2,Math.atan2(eye.x-c.x,eye.z-c.z));}
      // Tower debris: carbon slabs spilling from the broken tiers.
      if(fallAge>=0&&fallAge<4)for(let i=0;i<40;i++){
        const ang=i*2.39996,el=hash(i)*.9,v=6+hash(i*3.3)*14,age=fallAge;
        identity.position.set(tower.x+Math.cos(ang)*v*age*Math.cos(el),F+40+hash(i*7)*60+Math.sin(el)*v*age-9.8*age*age*.5,tower.z+Math.sin(ang)*v*age*Math.cos(el));
        if(identity.position.y<F+1)identity.position.y=F+1;
        identity.rotation.set(age*2+i,age+i*.3,i);const sz=2+hash(i*5.1)*4;identity.scale.set(sz,sz*.4,sz*.8);identity.updateMatrix();
        debris.setMatrixAt(debris.count++,identity.matrix);
      }
      for(const m of [pulse,arcs,halos,debris]){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}
    },
    dispose(){
      closed=true;
      group.traverse(o=>{if(o.isMesh||o.isPoints){o.geometry?.dispose();for(const m of [o.material].flat())m?.dispose?.();}});
      group.removeFromParent();
      if(scene?.fog===fog)scene.fog=priorFog??null;
    },
  };
}
export const patchFieldNames={minimaxId,limits};
