// S17 chapter 17 field: the white glass greenhouse sanctuary on the storm coast (원안 2.2, key art a, briefing art a).
// The headland: a wet cliff-top lawn with paved promenades, the sanctuary's central geodesic glass dome, three glass wing
// domes on glass corridors, two glass pavilions, the entrance hall and the supply pad, six white lab blocks, the relay
// mast; the black basalt cliffs (strata, runoff falls, moss on the ledges, a foam-whitened foot) falling into a heavy sea
// (rolling swell, crest foam, surf at the cliff foot and round the sea stacks); under the west cliff the quay, two harbour
// cranes, the breakwater and its light (재사용: 1장 항만 · 8장 방파제 해안의 형태 언어). Storm slate sky with real
// variation (cloud masses, a dim dusk band in the west, lightning), wind-driven rain near the eye.
// The glass (brief S17 11): opaque, so it is a picture and a collider at once; it reads as glass through a fake storm-sky
// reflection with a Fresnel rim, the warm protective light of the plants and racks inside, white geodesic ribs; the panes
// crack as the durability falls. Sea, sky and glass each keep well under 25 % of one flat colour.
// S2 rules: seams and fake bevels, material-specific gloss (glass, wet basalt, white composite, galvanized steel, concrete,
// wet lawn), wear. Dynamic lights 0 (emissive and additive only), no post effect, no new HUD element. Red is danger: the
// charging beam's line and its strike ring on the dome, the beam, the pulse ring's tell, the bombs' strike rings and the
// drones' eyes. Every solid is drawn from the layout numbers (rescue-layout.mjs); the domes, the mast, the cranes, the light
// and the sea stacks give their colliders to the extractor (tools/solids_extract.mjs).
import * as T from 'three';
import {mergeGeometries} from '../vendor/three-addons/utils/BufferGeometryUtils.js';
import {center} from '../engine/space.mjs';
import {purgeId} from './rescue-combat.mjs';
import {preparePurgeKit,purgeRules,muzzleOf} from './purge-kit.mjs';
import {breakwater,coast,corridors,cranes,dome,domes,entrance,groundHeight,harbour,inland,labs,lighthouse,limits,mast,pad,plateau,quay,sea,stacks,wings,wobN,wobS} from './rescue-layout.mjs';

const identity=new T.Object3D();
const hash=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
const f1=v=>Number(v).toFixed(1);
const keyDir=new T.Vector3(-.62,.30,-.72).normalize();
const KEY=`vec3(${keyDir.x.toFixed(4)},${keyDir.y.toFixed(4)},${keyDir.z.toFixed(4)})`;
const DOMES=domes.map(c=>`vec4(${f1(c.x)},${f1(c.cy)},${f1(c.z)},${f1(c.R)})`);
const glsl=`
float rsHash(vec2 p){p=mod(p,289.);vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float rsNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(rsHash(i),rsHash(i+vec2(1,0)),f.x),mix(rsHash(i+vec2(0,1)),rsHash(i+vec2(1,1)),f.x),f.y);}
float rsFbm(vec2 p){return rsNoise(p)*.55+rsNoise(p*2.13+7.)*.3+rsNoise(p*4.7+3.)*.15;}
float rsEdge(float u,float span){float f=fract(u/span);return min(f,1.-f)*span;}
float rsInland(vec2 p){
  float wn=30.*sin(p.x/70.+.5)+14.*sin(p.x/23.+1.3)+3.*sin(p.x/9.1+.4);
  float ws=36.*sin(p.y/83.+1.)+14.*sin(p.y/29.+2.1)+3.*sin(p.y/9.7+.9);
  return min(p.y-(${f1(coast.north)})+wn,${f1(coast.side)}+ws-abs(p.x));
}
// The storm sky a glossy surface sees: slate zenith, a lighter cloud underside band, a dim cold glow toward the key.
vec3 rsSky(vec3 r){
  float up=clamp(r.y,-1.,1.);
  vec3 c=mix(vec3(.30,.35,.42),vec3(.12,.15,.20),smoothstep(.0,.75,up));
  float s=max(dot(normalize(r),${KEY}),0.);
  c+=vec3(.16,.17,.19)*pow(s,6.)+vec3(.20,.12,.07)*pow(max(dot(normalize(r.xz+1e-4),normalize(${KEY}.xz)),0.),12.)*(1.-smoothstep(.0,.25,up));
  c*=.85+.3*rsNoise(r.xz/(abs(r.y)+.25)*2.);
  if(up<0.)c=mix(vec3(.18,.22,.27),vec3(.08,.11,.14),clamp(-up*2.,0.,1.));
  return c;
}
`;
function eyeClip(material,tag){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace(/void main\s*\(\s*\)\s*\{/,'$&\nif(gl_FragCoord.w>1.)discard;\n');
  };
  material.customProgramCacheKey=()=>key+'-rescue-'+tag;
  return material;
}
// --- the S2 surface --------------------------------------------------------------------------------------------------
// aKind: 0 white lab composite (window bands, seams, rain streaks), 1 ground (lawn, paths, the pad, the cliff faces),
// 2 galvanized / painted steel (cranes, mast, light), 3 concrete (quay, breakwater, plinths, entrance base), 4 sea rock
// (stacks: wet basalt, foam band), 5 glass (domes, corridors, the entrance front). The red channel carries a tone.
function surfaceMaterial(state){
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.8,metalness:.05});
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{rsClock:state.clock,rsDamage:state.damage,rsHit:state.hit,rsHitAt:state.hitAt,rsFlash:state.flash});
    shader.vertexShader='attribute float aKind;varying float rsKind;varying vec3 rsWorld;varying vec3 rsN;varying vec2 rsUv;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nrsKind=aKind;rsUv=uv;')
        .replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
        vec4 rsW=vec4(transformed,1.);
        #ifdef USE_INSTANCING
        rsW=instanceMatrix*rsW;
        #endif
        rsWorld=(modelMatrix*rsW).xyz;
        mat3 rsM=mat3(modelMatrix);
        #ifdef USE_INSTANCING
        rsM=rsM*mat3(instanceMatrix);
        #endif
        rsN=normalize(rsM*objectNormal);`);
    shader.fragmentShader='uniform float rsClock,rsDamage,rsHitAt,rsFlash;uniform vec3 rsHit;varying float rsKind;varying vec3 rsWorld;varying vec3 rsN;varying vec2 rsUv;\nvec3 rsGlow;float rsRough,rsMetal;\n'+glsl+
      shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 w=rsWorld,n=normalize(rsN),an=abs(n);float kind=floor(rsKind+.5);float tone=diffuseColor.r;
      // Kind 6 is the cut cliff face (its own strip along the coast): the ground's rock branch.
      bool cliffK=kind>5.5;if(cliffK)kind=1.;
      vec3 v=normalize(w-cameraPosition);float fres=pow(1.-clamp(dot(-v,n),0.,1.),3.);
      vec2 side=an.x>an.z?w.zy:w.xy;
      rsGlow=vec3(0.);rsRough=.8;rsMetal=.05;
      vec3 c=diffuseColor.rgb;
      vec2 q=min(rsUv,1.-rsUv);float bevel=1.-smoothstep(.004,.02,min(q.x,q.y));
      float wetTop=smoothstep(.6,.9,n.y);
      float lit=clamp(dot(n,${KEY})*.5+.5,0.,1.);
      float distE=length(w-cameraPosition),far=smoothstep(180.,900.,distE);
      if(kind<.5){
        // White lab composite: panel grid with recessed seams, horizontal window bands (warm lit or dark), rain streaks
        // running down from the sills, a darker plinth; the roof a grey membrane with drains.
        float seam=1.-smoothstep(.0,.06,min(rsEdge(side.x,4.),rsEdge(side.y,3.6)));
        c=mix(vec3(.70,.73,.76),vec3(.80,.82,.84),rsNoise(side*.11+tone*7.))*(1.-.22*seam);
        float band=step(.42,fract(w.y/4.2))*step(fract(w.y/4.2),.78)*(1.-step(.5,an.y))*step(1.4,w.y);
        float pane=step(.08,fract(side.x/2.2))*band;
        float on=step(.45,rsHash(floor(vec2(side.x/2.2,w.y/4.2))+tone*13.));
        c=mix(c,mix(vec3(.10,.12,.15),vec3(.16,.18,.21),rsNoise(side*.5)),pane);
        rsGlow+=mix(vec3(.95,.72,.36),vec3(.55,.80,.95),step(.85,rsHash(floor(side/vec2(9.,4.2))+3.)))*pane*on*.75;
        float streak=smoothstep(.55,.9,rsNoise(vec2(side.x*1.7,w.y*.08)))*(1.-band)*(1.-wetTop);
        c=mix(c,vec3(.50,.53,.57),streak*.35);
        c=mix(c,vec3(.42,.45,.48),(1.-smoothstep(.0,1.6,w.y))*(1.-wetTop));
        c=mix(c,vec3(.34,.37,.41)*(.9+.2*rsNoise(w.xz*.3)),wetTop);
        c+=bevel*vec3(.18);
        rsRough=mix(.55,.35,pane+wetTop*.6);rsMetal=.05;c+=rsSky(reflect(v,n))*(.06+.25*pane+.12*wetTop)*fres;
      }else if(kind<1.5){
        vec2 p=w.xz;float d=rsInland(p),steep=1.-smoothstep(.55,.85,n.y);
        float rr=length(p);
        if(cliffK){
          // The cut cliff (S17-POLISH, key art): black-grey basalt in uneven strata that the strip's own ledges carry,
          // columnar joints and branching fissures, moss and wet grass on every shelf, a wet sheen running down the face,
          // white runoff falls from the lip, a foam-whitened, glistening foot where the sea breaks.
          float al=rsUv.x;   // metres along the coast (the strip's own coordinate)
          vec2 qq=vec2(al,w.y);
          float warp=rsFbm(qq*vec2(.011,.025))*14.+rsNoise(qq*vec2(.06,.02))*3.;
          float bedH=5.+7.*rsNoise(vec2(al*.006,floor(w.y/17.)+7.));
          float band=(w.y+warp)/bedH,layer=fract(band),lid=floor(band);
          float bedTone=rsHash(vec2(lid,3.));
          vec3 basalt=mix(vec3(.045,.05,.055),vec3(.14,.14,.14),bedTone*.55+rsNoise(qq*vec2(.07,.13))*.45);
          basalt=mix(basalt,vec3(.22,.19,.15),smoothstep(.74,.95,rsNoise(vec2(lid*1.7,al*.025)))*.55);   // ochre-stained beds
          // Columnar joints only in the thick dark beds; a dark recess under each bed's lip, a pale worn lip over it.
          float jw=1.6+1.4*rsNoise(vec2(lid*3.1,al*.02));
          float joint=(1.-smoothstep(.0,.1,abs(fract(al/jw+rsNoise(vec2(lid,w.y*.05))*.6)-.5)-.4))*step(.45,bedTone);
          c=basalt*(1.-.35*joint);
          float under=1.-smoothstep(.0,.14,layer),lipB=smoothstep(.84,.97,layer);
          c*=(1.-.3*under*step(.35,rsNoise(vec2(al*.03,lid))))*(.74+.5*rsNoise(qq*vec2(.9,1.3)));
          // Weathered blocks: pale lichen and salt crust in patches, darker where water seeps.
          c=mix(c,vec3(.24,.25,.23),smoothstep(.68,.9,rsFbm(qq*vec2(.05,.09)+3.))*.45);
          c*=1.-.35*smoothstep(.6,.85,rsNoise(vec2(al*.08,w.y*.01)));
          c+=vec3(.045,.045,.04)*lipB*lit;
          // A few long fissures in broken segments, dark.
          float fis=abs(rsNoise(vec2(al*.045+rsNoise(vec2(w.y*.04,al*.008))*1.8,w.y*.009))-.5);
          float crack=(1.-smoothstep(.0,.012,fis))*step(.5,rsNoise(vec2(al*.012,w.y*.025+4.)))*(1.-far*.7);
          c=mix(c,vec3(.015,.018,.02),crack*.9);
          float shelf=smoothstep(.35,.7,n.y);
          c=mix(c,mix(vec3(.08,.12,.06),vec3(.16,.22,.11),rsNoise(qq*.6)),shelf*.85*smoothstep(${f1(sea)}+12.,${f1(sea)}+22.,w.y));
          float wet=smoothstep(.5,.9,rsNoise(vec2(al*.09,w.y*.012-rsClock*.04)));
          // Runoff falls: thin streams at a few places along the coast, pouring from the lip.
          float fk=floor(al/41.),fx=fract(al/41.),fw=.025+.045*rsHash(vec2(fk,6.));
          float fallX=step(.6,rsHash(vec2(fk,5.)))*(1.-smoothstep(fw*.35,fw,abs(fx-.5)));
          float fall=fallX*(.45+.55*smoothstep(.3,.62,rsNoise(vec2(al*.7,w.y*.08-rsClock*1.8))))*smoothstep(${f1(sea)}+2.,-3.,w.y);
          c=mix(c,vec3(.74,.79,.82),fall*.8);rsGlow+=vec3(.04,.045,.05)*fall;
          float foot=1.-smoothstep(${f1(sea)}+1.,${f1(sea)}+10.,w.y+4.*rsNoise(vec2(al*.1,rsClock*.3)));
          c=mix(c,vec3(.6,.66,.7),foot*(.4+.45*rsNoise(vec2(al*.3,rsClock*1.3))));
          rsRough=mix(.66,.3,max(wet,foot))*(1.-shelf*.3);rsMetal=.0;
          c+=rsSky(reflect(v,n))*(.04+.14*wet+.16*foot)*fres;
          c+=vec3(.55,.6,.72)*rsFlash*(.08+.3*fres);
        }else if(steep>.5||d<-1.){
          if(d<0.)discard;   // the drawn plateau runs on under the cut; past the edge the cliff strip is the picture
          vec2 t2=normalize(vec2(n.z,-n.x)+vec2(1e-4,0.));float al=dot(p,t2);vec2 qq=vec2(al,w.y);
          c=mix(vec3(.10,.11,.12),vec3(.20,.21,.22),rsNoise(qq*.15));rsRough=.6;rsMetal=.0;
        }else{
          if(d<0.)discard;
          // The plateau: a wet storm lawn (wind streaks, darker hollows), paved promenades round the domes and to the
          // wings and labs, the south road, the supply pad with its markings and flush amber lights.
          vec2 wind=vec2(.62,.78);float along=dot(p,wind),across=dot(p,vec2(-wind.y,wind.x));
          c=mix(vec3(.16,.21,.14),vec3(.26,.31,.19),rsFbm(p*.018+tone));
          c=mix(c,vec3(.30,.34,.24),smoothstep(.55,.85,rsNoise(vec2(along*.02,across*.25)))*(1.-far)*.5);
          c*=.85+.15*lit;
          float path=0.;
          path=max(path,1.-smoothstep(5.5,6.5,abs(rr-78.)));
          for(int k=0;k<3;k++){vec2 c2=k==0?vec2(160.,0.):k==1?vec2(-160.,0.):vec2(0.,-165.);path=max(path,1.-smoothstep(5.,6.,abs(length(p-c2)-38.)));}
          path=max(path,(1.-smoothstep(4.,5.,abs(p.x)))*step(90.,p.y));
          path=max(path,(1.-smoothstep(3.,4.,abs(p.y-120.)))*step(abs(p.x),130.));
          float seam=1.-smoothstep(.0,.08,min(rsEdge(p.x,2.4),rsEdge(p.y,2.4)));
          vec3 stone=mix(vec3(.38,.40,.42),vec3(.48,.50,.52),rsNoise(floor(p/2.4)+3.))*(1.-.25*seam);
          // Garden shrubs in the sanctuary grounds (dark clumps with wet lit tops), clear of the paths.
          float shrub=smoothstep(.6,.72,rsFbm(p*.085+21.))*(1.-smoothstep(150.,240.,rr))*smoothstep(70.,90.,rr);
          c=mix(c,mix(vec3(.05,.08,.04),vec3(.13,.19,.08),smoothstep(.4,.9,rsNoise(p*.9))*lit),shrub*.85);
          c=mix(c,stone,path);
          float pd=length(p-vec2(${f1(pad.x)},${f1(pad.z)}));
          float padM=1.-smoothstep(15.,15.5,pd);
          c=mix(c,vec3(.44,.46,.48)*(1.-.2*(1.-smoothstep(.0,.25,abs(pd-12.)))),padM);
          float hring=(1.-smoothstep(.2,.45,abs(pd-12.)))+(1.-smoothstep(.15,.4,abs(abs(p.x-${f1(pad.x)})-3.)))*step(pd,7.)*step(abs(p.y-${f1(pad.z)}),5.)
            +(1.-smoothstep(.15,.4,abs(p.y-${f1(pad.z)})))*step(abs(p.x-${f1(pad.x)}),3.);
          c=mix(c,vec3(.90,.88,.80),clamp(hring,0.,1.)*padM*.8);
          float lamp=step(pd,15.6)*step(14.6,pd)*step(.8,fract(atan(p.y-${f1(pad.z)},p.x-${f1(pad.x)})*2.546));
          rsGlow+=vec3(1.,.66,.25)*lamp*.9;
          // The cliff-top edge (S17-POLISH): broken bare rock toward the cut, outcrops and scree in the grass behind it.
          float rough=rsFbm(p*.06+3.),scrub=rsFbm(p*.21+9.);
          float edge=1.-smoothstep(1.,7.+9.*rough,d);
          float outcrop=smoothstep(.58,.72,rough+.25*(1.-smoothstep(8.,60.,d))-.12*smoothstep(60.,160.,d))*(1.-path);
          vec3 rockTop=mix(vec3(.16,.17,.18),vec3(.30,.31,.31),rsNoise(p*.4))*(.8+.3*lit);
          c=mix(c,rockTop,max(edge*.9,outcrop*.85));
          c=mix(c,vec3(.12,.15,.10),smoothstep(.6,.8,scrub)*(1.-edge)*(1.-path)*.5);

          float puddle=smoothstep(.72,.8,rsFbm(p*.05+11.))*(1.-path*.4);
          c=mix(c,vec3(.12,.15,.18),puddle*.6);
          rsRough=mix(.85,.25,max(puddle,path*.35));rsMetal=.0;c+=rsSky(reflect(v,n))*(.04+.3*puddle+.08*path)*fres;
          c+=vec3(.20,.14,.06)*smoothstep(150.,60.,rr)*.25;
        }
      }else if(kind<2.5){
        // Painted steel: crane yellow-grey or mast white-red-free grey, rivet seams, rust runs, wet sheen.
        float seam=1.-smoothstep(.0,.05,min(rsEdge(side.x,2.),rsEdge(side.y,1.6)));
        c=mix(vec3(.46,.48,.50),vec3(.66,.58,.30),step(.5,tone))*(1.-.25*seam)*(.85+.25*rsNoise(side*2.));
        // tone > .85: the sanctuary's white enamelled frames (dome meridians, corridor arches, the rail).
        c=mix(c,vec3(.80,.83,.86)*(.9+.1*rsNoise(side*3.)),step(.85,tone));
        // tone .7~.85: the coaster's hull (oxide red over a black boot topping, rust weeping from the scuppers).
        float hullK=step(.7,tone)*step(tone,.85);
        c=mix(c,mix(vec3(.30,.09,.07),vec3(.06,.06,.07),1.-smoothstep(${f1(sea)}+1.,${f1(sea)}+2.,w.y))*(.85+.25*rsNoise(side*.7)),hullK);
        c=mix(c,vec3(.36,.24,.16),smoothstep(.6,.9,rsNoise(vec2(side.x*2.,w.y*.2)))*.4);
        c+=bevel*vec3(.2);rsRough=.45;rsMetal=.55;c+=rsSky(reflect(v,n))*.14*fres;
      }else if(kind<3.5){
        // Concrete: form lines, wet dark foot, algae near the sea, chipped edges.
        float lift=1.-smoothstep(.0,.07,rsEdge(w.y,1.8));
        c=mix(vec3(.44,.46,.47),vec3(.56,.57,.58),rsNoise(side*.15+tone*5.))*(1.-.14*lift);
        float wet=1.-smoothstep(${f1(sea)}+.5,${f1(sea)}+5.,w.y);c=mix(c,vec3(.16,.22,.20),wet*.75);
        c=mix(c,vec3(.30,.32,.33),wetTop*.6);c+=bevel*vec3(.12);rsRough=mix(.85,.4,max(wet,wetTop));rsMetal=.0;
        c+=rsSky(reflect(v,n))*.1*fres;
      }else if(kind<4.5){
        float rock=rsFbm(w.xz*.08+w.y*.06+tone*3.);
        c=mix(vec3(.10,.11,.12),vec3(.22,.23,.23),rock);
        float foot=1.-smoothstep(${f1(sea)}+1.,${f1(sea)}+7.,w.y);c=mix(c,vec3(.66,.71,.74),foot*(.5+.4*rsNoise(vec2(w.x+w.z,rsClock)*.3)));
        c=mix(c,vec3(.18,.24,.16),wetTop*.6);rsRough=.35;c+=rsSky(reflect(v,n))*.2*fres;
      }else if(kind>6.5){
        // Kind 7: the cliff-top cypress groves (S17-POLISH): wet dark needles with lighter wind-tossed tips, bark trunks.
        float leaf=step(.45,tone);
        vec3 fol=mix(vec3(.035,.07,.035),vec3(.10,.17,.07),rsNoise(w.xz*.7+w.y*.9))*(.65+.55*lit);
        fol+=vec3(.05,.07,.02)*smoothstep(.62,.9,rsNoise(w.xz*2.3+w.y*1.7))*lit;
        c=mix(vec3(.10,.08,.06)*(.8+.3*rsNoise(w.xy*3.)),fol,leaf);rsRough=.85;rsMetal=.0;c+=rsSky(reflect(v,n))*.05*fres;
      }else{
        // Glass: an opaque shell that reads as glass. Fake storm-sky reflection under a Fresnel rim, the warm protective
        // light inside (plant silhouettes, terraces, server racks), white geodesic ribs (domes) or mullions (corridors);
        // the panes crack as the durability falls; the latest hit flashes orange on the pane it struck.
        vec4 dc=${DOMES[0]};float best=1e9;
        ${DOMES.map(d=>`{vec4 e=${d};float k=abs(distance(w,e.xyz)-e.w);if(k<best){best=k;dc=e;}}`).join('\n        ')}
        bool curved=best<1.5;
        vec2 g;
        if(curved){vec3 qd=w-dc.xyz;float az=atan(qd.x,qd.z),el=asin(clamp(qd.y/dc.w,-1.,1.));g=vec2(az*dc.w*cos(el),el*dc.w)/6.5;}
        else{
          // The vaulted corridors carry their axis in the tone (.38 east-west, .46 north): arches across, purlins along.
          float axisZ=step(.42,tone)*step(tone,.49),corr=step(.34,tone)*step(tone,.49);
          float along=mix(side.x,mix(w.x,w.z,axisZ),corr);
          g=vec2(along/4.2,w.y/(3.2-1.4*corr*smoothstep(.5,.9,an.y)));
        }
        vec2 fw=max(fwidth(g),vec2(1e-4));
        vec2 f=abs(fract(g)-.5);
        float lu=1.-smoothstep(fw.x*.8,fw.x*1.8+.015,.5-f.x),lv=1.-smoothstep(fw.y*.8,fw.y*1.8+.015,.5-f.y);
        float diag=curved?(1.-smoothstep(.0,max(fw.x,fw.y)*1.6+.015,abs(fract(g.x+g.y+.5)-.5))):0.;
        float rib=clamp(max(max(lu,lv),diag)*(1.-far*.6),0.,1.);
        vec3 r=reflect(v,n);
        vec3 refl=rsSky(r);
        float facing=clamp(dot(-v,n),0.,1.);
        // Inside (seen through the glass, strongest face-on): warm protective light between masses of foliage, tree trunks,
        // white terraces, small lamps; a little cooler at the top. The panes keep the storm sky in a Fresnel reflection.
        float around=curved?atan(w.x-dc.x,w.z-dc.z)*dc.w:side.x;
        vec2 ip=vec2(around/7.,w.y/7.);
        float canopy=smoothstep(.40,.72,rsFbm(ip*vec2(.8,1.4)+tone*4.)+.12*sin(w.y*.08));
        float trunk=(1.-smoothstep(.0,.06,abs(fract(around/11.+rsNoise(vec2(around*.02,1.))*.4)-.5)-.44))*(1.-smoothstep(4.,26.,w.y));
        float terrace=(1.-smoothstep(.0,.05,abs(fract(w.y/9.)-.5)-.46))*.6;
        vec3 warm=mix(vec3(1.,.80,.46),vec3(.96,.56,.18),rsNoise(ip*.45+3.));
        // S17-POLISH: the foliage glows in the grow light (yellow-green tops, deep green inside the masses).
        float leafLit=smoothstep(.35,.8,rsNoise(ip*vec2(2.3,3.1)+5.));
        vec3 leaf=mix(vec3(.05,.13,.04),mix(vec3(.30,.55,.12),vec3(.62,.78,.22),leafLit),.35+.65*leafLit);
        vec3 inside=warm*(.45+.55*(1.-canopy));
        inside=mix(inside,leaf,canopy*.85);
        // Blue server racks along the foot of the big dome (briefing art).
        inside=mix(inside,vec3(.20,.42,.75)*(.6+.6*step(.5,fract(around*.9))),(curved?step(60.,dc.w):0.)*(1.-smoothstep(2.,6.,w.y))*step(.6,fract(around/9.))*.7);
        inside=mix(inside,vec3(.08,.07,.05),trunk*.6);
        inside+=vec3(.9,.86,.78)*terrace*(1.-canopy*.6)*.35;
        float lamp=step(.94,rsHash(floor(ip*vec2(3.,4.))))*step(.3,fract(ip.y*4.))*step(fract(ip.y*4.),.55);
        inside+=vec3(1.,.86,.62)*lamp*.9;
        inside*=mix(1.,.65,smoothstep(.5,1.,(w.y)/max(1.,dc.w*.9)));
        float glowK=(.12+.62*smoothstep(.15,.95,facing))*(.85+.15*rsNoise(ip*.3+rsClock*.04));
        c=vec3(.025,.035,.05)+refl*(.16+.84*fres);
        rsGlow+=inside*glowK*(1.-rib)*.8;
        // A sharp glint of the low cold key on the panes, a brighter rim at grazing angles.
        rsGlow+=vec3(.55,.6,.7)*pow(max(dot(r,${KEY}),0.),48.)*.7*(1.-rib)+refl*fres*.18;
        c=mix(c,vec3(.80,.84,.88)*(.4+.65*lit),rib);
        rsGlow+=vec3(.95,.82,.55)*rib*.05*facing;
        // Cracks: a branching net that spreads as the durability falls (white fractures, darker pane behind).
        float crackN=rsFbm(g*.9+3.),crack=(1.-smoothstep(.0,.035,abs(crackN-.5)))*step(.5,rsDamage+.15*rsNoise(g*.2))*smoothstep(.0,1.,rsDamage*1.4);
        c=mix(c,vec3(.92,.94,.96),crack*.8);rsGlow*=1.-crack*.5;
        float hitK=exp(-max(0.,rsClock-rsHitAt)*2.5)*(1.-smoothstep(4.,14.,distance(w,rsHit)));
        rsGlow+=vec3(1.,.45,.15)*hitK*1.2;
        rsGlow+=vec3(.55,.6,.7)*rsFlash*fres;
        rsRough=mix(.08,.4,rib+crack*.5);rsMetal=mix(.1,.3,rib);
      }
      diffuseColor.rgb=c;`)
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=rsGlow;')
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(rsRough,.05,1.);')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=clamp(rsMetal,0.,1.);');
  };
  m.customProgramCacheKey=()=>'rescue-surface-s2';
  return eyeClip(m,'surface');
}
const emitterMaterial=()=>eyeClip(new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}),'emit');
// S17-POLISH (VR glare): additive effects fade near the eye per pixel. Rings and sparks: 0 inside 3 m, at most 0.3 out to
// 8 m, full from 16 m (the rain rule). The beam: 0 inside 4 m, rising to full at 40 m, so a beam taken on the frame never
// floods the headset (or the flat camera) white.
function nearFade(material,tag,[a0,a1,b0,b1]){
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 rsFadeW;'+String.fromCharCode(10)+shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
      vec4 rsFw=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      rsFw=instanceMatrix*rsFw;
      #endif
      rsFadeW=(modelMatrix*rsFw).xyz;`);
    shader.fragmentShader='varying vec3 rsFadeW;'+String.fromCharCode(10)+shader.fragmentShader.replace('#include <dithering_fragment>',`#include <dithering_fragment>
      float rsD=length(rsFadeW-cameraPosition);
      gl_FragColor*=smoothstep(${f1(a0)},${f1(a1)},rsD)*.3+.7*smoothstep(${f1(b0)},${f1(b1)},rsD);`);
  };
  material.customProgramCacheKey=()=>'rescue-fade-'+tag;
  return material;
}
const glowMaterial=(color,opacity)=>nearFade(new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,side:T.DoubleSide}),'ring',[3,8,8,16]);
function tag(g,tint,kind){
  const n=g.attributes.position.count,c=new Float32Array(n*3),k=new Float32Array(n),col=new T.Color(tint);
  for(let i=0;i<n;i++){col.toArray(c,i*3);k[i]=kind;}
  g.setAttribute('color',new T.BufferAttribute(c,3));g.setAttribute('aKind',new T.BufferAttribute(k,1));
  if(!g.attributes.uv)g.setAttribute('uv',new T.BufferAttribute(new Float32Array(n*2),2));
  return g;
}
function batch(group,name,materials,build){
  const layers={solid:[],emit:[]};
  const put=(source,layer,tint,kind,x,y,z,rx=0,ry=0,rz=0)=>{
    const g=source.index?source.toNonIndexed():source;if(g!==source)source.dispose();
    tag(g,tint,kind);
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
  tag(g,new T.Color(tint,0,0).getHex(),kind);
  const mesh=new T.InstancedMesh(g,material,rows.length);mesh.name=name;
  rows.forEach((m,i)=>mesh.setMatrixAt(i,m));
  mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
  return mesh;
}
const matrixOf=(x,y,z,sx,sy,sz,rx=0,ry=0,rz=0)=>{identity.position.set(x,y,z);identity.rotation.set(rx,ry,rz);identity.scale.set(sx,sy,sz);identity.updateMatrix();return identity.matrix.clone();};
const boxOf=(b,tint,kind)=>[b.x,(b.bottom+b.h)/2,b.z,b.w,b.h-b.bottom,b.d,tint,kind];
const TONE=v=>new T.Color(v,0,0).getHex();   // a tone in the red channel (a bare fraction would read as hex 0)

// --- pieces ---------------------------------------------------------------------------------------------------------
// The plateau drawn on 24 m rows (the south hills on 4 m rows). S17-POLISH: it runs on flat 36 m past the cliff edge and the
// shader cuts it exactly at the edge (rsInland); past that the vertices drop under the sea. The cliff face is its own strip.
function axis(lo,hi,fine){
  const out=new Set([lo,hi]);
  for(let v=lo;v<=hi;v+=24)out.add(Math.round(v));
  for(const [a,b] of fine)for(let v=a;v<=b;v+=4)out.add(v);
  return [...out].filter(v=>v>=lo&&v<=hi).sort((p,q)=>p-q);
}
function ground(material){
  const X=limits.x+80,Z=limits.z+80;
  const xs=axis(-X,X,[]),zs=axis(-Z,Z,[[360,Z]]);
  const pos=[],idx=[];
  for(const z of zs)for(const x of xs)pos.push(x,plateau(x,z),z);
  const nx=xs.length;
  for(let j=1;j<zs.length;j++)for(let i=1;i<nx;i++){
    const a=(j-1)*nx+i-1,b=a+1,c=j*nx+i-1,d=c+1;idx.push(a,c,b,b,c,d);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
  const n=pos.length/3,nr=g.attributes.normal;let downN=0;for(let i=0;i<n;i++)if(nr.getY(i)<0)downN++;
  if(downN>n/2){const ix=g.index.array;for(let i=0;i<ix.length;i+=3){const t=ix[i+1];ix[i+1]=ix[i+2];ix[i+2]=t;}g.computeVertexNormals();}
  // Normals from the uncut plateau, then the far vertices drop under the sea (the cut is in the shader).
  const P=g.attributes.position;for(let i=0;i<n;i++)if(inland(P.getX(i),P.getZ(i))<-36)P.setY(i,sea-8);
  g.computeBoundingSphere();
  tag(g,new T.Color(.5,0,0).getHex(),1);
  const mesh=new T.Mesh(g,material);mesh.name='rescue-ground';return mesh;
}
// The coastline as polylines along the cliff edge (inland = 0): the north coast by x, the east and west coasts by z. Each
// point carries its outward normal (toward the sea), the cliff-top height and the distance along the coast.
const smoothInv=f=>{let lo=0,hi=1;for(let k=0;k<30;k++){const m=(lo+hi)/2;(m*m*(3-2*m)<f?lo=m:hi=m);}return (lo+hi)/2;};
function coastLines(){
  const runs=[],step=4;
  const push=(list,pt)=>{if(pt){list.cur??=[];list.cur.push(pt);}else if(list.cur){if(list.cur.length>1)runs.push(list.cur);list.cur=null;}};
  const north={};
  for(let x=-430;x<=430;x+=step){const z=coast.north-wobN(x),e=.5,dz=-(wobN(x+e)-wobN(x-e))/(2*e);
    const ok=coast.side+wobS(z)-Math.abs(x)>=-4,l=Math.hypot(dz,1);push(north,ok&&{x,z,nx:dz/l,nz:-1/l});}
  push(north,null);
  for(const sx of [1,-1]){const side={};
    for(let z=-380;z<=limits.z+80;z+=step){const x=sx*(coast.side+wobS(z)),e=.5,dx=sx*(wobS(z+e)-wobS(z-e))/(2*e);
      const ok=z-coast.north+wobN(x)>=-4,l=Math.hypot(dx,1);push(side,ok&&{x,z,nx:sx/l,nz:-dx/l});}
    push(side,null);}
  for(const run of runs){let a=0;run.forEach((pt,i)=>{if(i)a+=Math.hypot(pt.x-run[i-1].x,pt.z-run[i-1].z);pt.along=a;pt.top=plateau(pt.x-pt.nx,pt.z-pt.nz);});}
  return runs;
}
// The cut cliff: strips down the face in uneven strata (recessed faces, outward shelves), the columns wobbling along the
// coast. Every row stays within 1.6 m of the ground function's 7 m drop (rescue-layout groundHeight) so the face you see is
// the face you hit; the last row goes under the sea.
const STRATA=[[0,0],[.06,-.6],[.18,-.9],[.24,1.],[.40,-.8],[.47,1.1],[.64,-.8],[.71,.9],[.88,-.6],[1,.6],[1.09,1]];
function cliffStrips(runs,material){
  const meshes=[];let serial=0;
  for(const run of runs)for(let i0=0;i0<run.length-1;i0+=60){
    const cols=run.slice(i0,Math.min(run.length,i0+61)),pos=[],uv=[],idx=[],R=STRATA.length;
    for(const pt of cols){
      for(const [ri,[f,relief]] of STRATA.entries()){
        const edge=ri===0||ri===R-1;
        const wob=edge?0:(hash(Math.floor(pt.along/7)+ri*31.7)-.5)*.9+(Math.sin(pt.along/13+ri*1.9)*.5);
        const t=Math.min(coast.cliff,coast.cliff*smoothInv(Math.min(f,1)))+(f>1?2:0)+relief*1.15+wob*.8;
        const H=pt.top-sea,y=f>=1?sea-(f-1)*60:pt.top-H*f+(edge?0:Math.sin(pt.along/23+ri*2.3)*1.2+(hash(Math.floor(pt.along/11)+ri*7.1)-.5)*1.4);
        pos.push(pt.x+pt.nx*Math.max(0,t),y,pt.z+pt.nz*Math.max(0,t));uv.push(pt.along,f);
      }
    }
    for(let i=1;i<cols.length;i++)for(let r=1;r<R;r++){const a=(i-1)*R+r-1,b=a+1,c=i*R+r-1,d=c+1;idx.push(a,b,c,b,d,c);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(idx);g.computeVertexNormals();
    // Face the sea: flip the winding if the strip came out facing inland.
    const nr=g.attributes.normal;let out=0;for(let k=0;k<cols.length;k++){const q=k*R+5;out+=nr.getX(q)*cols[k].nx+nr.getZ(q)*cols[k].nz;}
    if(out<0){const ix=g.index.array;for(let k=0;k<ix.length;k+=3){const t=ix[k+1];ix[k+1]=ix[k+2];ix[k+2]=t;}g.computeVertexNormals();}
    const n=pos.length/3,c=new Float32Array(n*3).fill(.5),k=new Float32Array(n).fill(6);
    g.setAttribute('color',new T.BufferAttribute(c,3));g.setAttribute('aKind',new T.BufferAttribute(k,1));
    const mesh=new T.Mesh(g,material);mesh.name='rescue-cliff-'+(serial++);meshes.push(mesh);
  }
  return meshes;
}
// Breaking surf at the cliff foot: additive spray sheets standing a little off the rock (two rows: the burst and the low
// drift). Alpha 0 inside 3 m of the eye, at most 0.3 out to 8 m (the rain rule). No light.
function surfSpray(runs,state){
  const pos=[],uv=[],idx=[];
  for(const run of runs)for(let i=0;i+2<run.length;i+=2){
    const a=run[i],b=run[i+2];
    for(const [off,h,lift] of [[coast.cliff+3,20,0],[coast.cliff+10,9,1]]){
      const base=pos.length/3,y0=sea-1;
      for(const [pt,u] of [[a,a.along],[b,b.along]]){pos.push(pt.x+pt.nx*off,y0,pt.z+pt.nz*off,pt.x+pt.nx*off,y0+h,pt.z+pt.nz*off);uv.push(u,lift,u,lift+.999);}
      idx.push(base,base+2,base+1,base+1,base+2,base+3);
    }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,fog:false,toneMapped:false,
    uniforms:{clock:state.clock,flash:state.flash},
    vertexShader:'varying vec2 vU;varying vec3 vW;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader:`uniform float clock,flash;varying vec2 vU;varying vec3 vW;${glsl}
      void main(){
        float row=floor(vU.y),v=clamp(fract(vU.y)/.999,0.,1.);
        float along=vU.x;
        // A breaker runs along the foot every few seconds; each burst rises, spreads and falls back.
        float cyc=clock*.38+rsNoise(vec2(along*.012,row*3.))*3.;
        float ph=fract(cyc),id=floor(cyc);
        float burst=smoothstep(.0,.12,ph)*(1.-smoothstep(.35,1.,ph))*step(.35,rsHash(vec2(floor(along/14.),id+row*7.)));
        float top=mix(.25,1.,smoothstep(.0,.3,ph))*(.6+.4*rsNoise(vec2(along*.08,id)));
        float plume=(1.-smoothstep(top*.55,top,v))*smoothstep(.0,.08,v);
        float grain=.55+.45*rsNoise(vec2(along*.35,v*6.-clock*1.2-ph*3.));
        float drift=row>.5?(1.-smoothstep(.2,1.,v))*(.35+.3*rsNoise(vec2(along*.05+clock*.2,v*2.))):0.;
        float a=max(burst*plume*grain,drift*.5)*(row>.5?.35:.55);
        float d=length(vW-cameraPosition);
        a*=(smoothstep(3.,8.,d)*.3+.7*smoothstep(8.,16.,d))*(1.-smoothstep(900.,1300.,d));
        vec3 c=mix(vec3(.62,.68,.74),vec3(.86,.9,.94),grain)+vec3(.4,.45,.55)*flash;
        if(a<.004)discard;
        gl_FragColor=vec4(c*a,a);
      }`});
  const mesh=new T.Mesh(g,m);mesh.name='rescue-fx-surf-spray';mesh.frustumCulled=false;mesh.renderOrder=2;
  return mesh;
}
// A vaulted glass corridor (briefing art: barrel greenhouse halls): 6 m walls under a 4 m elliptic vault inside its block,
// the axis carried in the tone (.38 east-west, .46 north) for the glass's arches and purlins.
function vault(c){
  const alongX=c.w>c.d,L=alongX?c.w:c.d,W=alongX?c.d:c.w,top=c.h,spring=top-4,sec=[];
  sec.push([-W/2,c.bottom,-1,0],[-W/2,spring,-1,0]);
  for(let k=1;k<12;k++){const a=Math.PI-k/12*Math.PI,x=W/2*Math.cos(a),y=spring+4*Math.sin(a);
    const nx=Math.cos(a)/(W/2),ny=Math.sin(a)/4,l=Math.hypot(nx,ny);sec.push([x,y,nx/l,ny/l]);}
  sec.push([W/2,spring,1,0],[W/2,c.bottom,1,0]);
  const pos=[],nor=[],idx=[];
  for(const s of [-L/2,L/2])for(const [x,y,nx,ny] of sec){
    if(alongX){pos.push(c.x+s,y,c.z+x);nor.push(0,ny,nx);}else{pos.push(c.x+x,y,c.z+s);nor.push(nx,ny,0);}
  }
  const n=sec.length;for(let k=1;k<n;k++){const a=k-1,b=k,c2=n+k-1,d=n+k;idx.push(a,c2,b,b,c2,d);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g.setIndex(idx);
  // Wind outward (the normals already point out).
  const tri=g.index.array,P=g.attributes.position,N=g.attributes.normal,A=new T.Vector3(),B=new T.Vector3(),C=new T.Vector3();
  A.fromBufferAttribute(P,tri[0]);B.fromBufferAttribute(P,tri[1]);C.fromBufferAttribute(P,tri[2]);
  const fn=B.clone().sub(A).cross(C.clone().sub(A));if(fn.dot(new T.Vector3().fromBufferAttribute(N,tri[0]))<0)for(let k=0;k<tri.length;k+=3){const t=tri[k+1];tri[k+1]=tri[k+2];tri[k+2]=t;}
  return {geometry:g,sec,alongX,L,W};
}
// White enamelled arch frames over a vault, one every 12.6 m on the glass's arch lines (thin: no collider).
function vaultRibs(b,c,v){
  const along=v.alongX?c.x:c.z,lo=along-v.L/2+2,hi=along+v.L/2-2;
  const sec=v.sec.filter((q,i)=>i<2||i>v.sec.length-3||i%2===0);
  for(let s=Math.ceil((lo-2.1)/12.6)*12.6+2.1;s<=hi;s+=12.6){
    for(let k=1;k<sec.length;k++){
      const [x0,y0,nx0,ny0]=sec[k-1],[x1,y1,nx1,ny1]=sec[k];
      const o=.22,ax=x0+nx0*o,ay=y0+ny0*o,bx=x1+nx1*o,by=y1+ny1*o,len=Math.hypot(bx-ax,by-ay);if(len<.05)continue;
      const mx=(ax+bx)/2,my=(ay+by)/2,ang=Math.atan2(by-ay,bx-ax);
      if(v.alongX)b.box(s,my,c.z+mx,.55,.42,len+.3,TONE(.95),2,'solid',0,-ang,0);
      else b.box(c.x+mx,my,s,len+.3,.42,.55,TONE(.95),2,'solid',0,0,ang);
    }
  }
}
// A spherical cap shell (outside only; the plinth ring joins at the foot). One mesh per dome: the extractor's columns.
function capShell(c,material,index){
  const thetaMax=Math.acos(Math.max(-1,Math.min(1,-c.cy/c.R)));
  const g=new T.SphereGeometry(c.R,c.kind==='main'?72:40,c.kind==='main'?24:14,0,Math.PI*2,0,thetaMax);
  g.translate(c.x,c.cy,c.z);
  const ring=new T.CylinderGeometry(c.r+.6,c.r+.9,c.plinth,c.kind==='main'?72:40,1,true);ring.translate(c.x,c.plinth/2-.4,c.z);
  const top=new T.CylinderGeometry(.9,1.4,c.kind==='main'?10:5,8);top.translate(c.x,c.h+(c.kind==='main'?5:2.5),c.z);
  // The floor inside (hidden under the glass): the extractor's columns run from it to the glass, so the dome is solid.
  const floor=new T.CircleGeometry(c.r,c.kind==='main'?48:24).rotateX(-Math.PI/2);floor.translate(c.x,.2,c.z);
  const parts=[tag(g.toNonIndexed(),new T.Color(.2+index*.1,0,0).getHex(),5),tag(ring.toNonIndexed(),new T.Color(.3,0,0).getHex(),3),
    tag(floor.toNonIndexed(),new T.Color(.3,0,0).getHex(),3)];
  const mesh=new T.Mesh(mergeGeometries(parts),material);mesh.name='rescue-dome-shell-'+index;
  for(const p of [g,ring,floor])p.dispose();
  const spire=new T.Mesh(tag(top.toNonIndexed(),new T.Color(.6,0,0).getHex(),2),material);spire.name='rescue-dome-spire-'+index;top.dispose();
  return [mesh,spire];
}
// Cypress groves on the cliff top (key art: dark trees along the terraces): north of the north wing and along the east and
// west coasts behind the labs, clear of the paths, the buildings and the front of the sanctuary. One cylinder each.
function grove(){
  const out=[],keep=(x,z,r)=>{
    if(inland(x,z)<14)return false;
    for(const l of labs)if(Math.abs(x-l.x)<l.w/2+12&&Math.abs(z-l.z)<l.d/2+12)return false;
    for(const c of domes)if(Math.hypot(x-c.x,z-c.z)<c.r+48)return false;
    if(Math.hypot(x-mast.x,z-mast.z)<14)return false;
    return out.every(t=>Math.hypot(t.x-x,t.z-z)>t.r+r+1.5);
  };
  for(let z=-330;z<=230;z+=8)for(let x=-340;x<=340;x+=8){
    const north=z<-212,side=Math.abs(x)>236&&z>-240;
    if(!north&&!side)continue;
    const n=Math.sin(x*.031+1.7)*Math.sin(z*.027+.4)+(hash(x*.37+z*1.31)-.5)*.6;
    if(n<.25||hash(x*1.9+z*.77)<.45)continue;
    const jx=x+(hash(x+z*3.1)-.5)*6,jz=z+(hash(x*2.3-z)-.5)*6,r=1.7+hash(x*.7+z)*1.1;
    if(keep(jx,jz,r))out.push({x:jx,z:jz,r,h:8.5+hash(x*3.3+z*.9)*6});
  }
  return out.slice(0,110);
}
function cypress(){
  const parts=[];
  const trunk=new T.CylinderGeometry(.09,.12,.22,5,1,true).translate(0,.11,0);parts.push([trunk,.2]);
  for(const [y,r,h] of [[.18,1,.5],[.5,.72,.4],[.78,.42,.26]])parts.push([new T.ConeGeometry(r,h,7,1,true).translate(0,y+h/2,0),.75]);
  const list=parts.map(([g,t])=>{const q=g.toNonIndexed();g.dispose();const n=q.attributes.position.count,c=new Float32Array(n*3);for(let i=0;i<n;i++)c[i*3]=t;q.setAttribute('color',new T.BufferAttribute(c,3));
    q.setAttribute('aKind',new T.BufferAttribute(new Float32Array(n).fill(7),1));q.setAttribute('uv',new T.BufferAttribute(new Float32Array(n*2),2));return q;});
  const g=mergeGeometries(list);for(const q of list)q.dispose();return g;
}
// White enamelled meridian ribs and a crown ring over a dome, just off the glass (thin: no collider; the glass's own
// geodesic lines stay the fine net).
function domeRibs(b,c){
  const n=c.kind==='main'?12:6,steps=c.kind==='main'?8:5,o=.45,w=c.kind==='main'?.9:.7;
  const th0=Math.acos(Math.max(-1,Math.min(1,-c.cy/c.R)));
  for(let k=0;k<n;k++){const az=k/n*Math.PI*2;
    for(let j=0;j<steps;j++){
      const a0=th0*(1-j/steps),a1=th0*(1-(j+1)/steps),r=c.R+o;
      const p0=[Math.sin(a0)*r,Math.cos(a0)*r],p1=[Math.sin(a1)*r,Math.cos(a1)*r];
      const mx=(p0[0]+p1[0])/2,my=(p0[1]+p1[1])/2,len=Math.hypot(p1[0]-p0[0],p1[1]-p0[1]);
      // The rib segment in the meridian plane (tilted about x), turned round the axis to the azimuth.
      const g=new T.BoxGeometry(w,.5,len+.2).rotateX(Math.atan2(-(p1[1]-p0[1]),p1[0]-p0[0])).rotateY(az);
      b.geometry(g,TONE(.95),2,'solid',c.x+Math.sin(az)*mx,c.cy+my,c.z+Math.cos(az)*mx);
    }
  }
  {const y=c.h*.5,rr=Math.sqrt(Math.max(0,c.R*c.R-(y-c.cy)**2))+o;
    b.geometry(new T.TorusGeometry(rr,.35,c.kind==='main'?4:3,c.kind==='main'?48:20).rotateX(Math.PI/2),TONE(.95),2,'solid',c.x,y,c.z);}
}
// The storm sky round the eye: slate zenith, heavy cloud masses with lighter undersides, a dim dusk band in the west, rain
// curtains on the horizon, lightning flashes.
const SKY_R=1400;   // inside the far plane of the tidal base (chapter 10 uses 1,500)
function skyDome(state){
  const m=new T.ShaderMaterial({side:T.BackSide,depthTest:false,depthWrite:false,fog:false,uniforms:{clock:state.clock,flash:state.flash,bolt:state.bolt,boltAz:state.boltAz},
    vertexShader:'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform float clock,flash,bolt,boltAz;varying vec3 vD;${glsl}
      // A forked lightning bolt from the cloud deck to the sea (a picture in the sky; no light).
      float rsBolt(float x,float up,float seed){
        float y=clamp(up,0.,.42);
        float path=(rsNoise(vec2(y*9.,seed))-.5)*.10+(rsNoise(vec2(y*31.,seed+4.))-.5)*.035+(rsNoise(vec2(y*90.,seed+9.))-.5)*.010;
        float core=exp(-abs(x-path)/.0016),halo=exp(-abs(x-path)/.02)*.25;
        float fy=clamp((.30-y)/.30,0.,1.);
        float branch=(rsNoise(vec2(y*14.,seed+2.))-.5)*.06+fy*fy*.09*sign(rsHash(vec2(seed,3.))-.5);
        float fork=exp(-abs(x-path-branch)/.0013)*step(y,.30)*(1.-smoothstep(.0,.30,.30-y)*.6);
        return (core+halo+fork*.8)*smoothstep(.0,.015,up)*(1.-smoothstep(.38,.43,up));
      }
      void main(){
        vec3 d=normalize(vD);float up=d.y;
        vec3 c=mix(vec3(.30,.34,.40),vec3(.12,.15,.20),smoothstep(-.02,.65,up));
        float az=atan(d.x,d.z);
        vec2 q=d.xz/(d.y+.18)*1.4,drift=vec2(clock*.006,clock*.002);
        // Cloud masses at a scale that still breaks up the zenith (a chase camera looking up at the enforcer sees mostly
        // deck), lighter torn rims between them and a fine scud grain over all of it: no single flat slate field.
        float mass=rsFbm(q*1.15+drift),lump=rsFbm(q*3.2+3.+drift*1.7);
        float grain=rsNoise(q*11.+drift*3.)*.6+rsNoise(q*23.+1.)*.4,deck=smoothstep(.02,.4,up);
        c=mix(c,vec3(.05,.07,.10),smoothstep(.40,.76,mass)*.8*deck);
        c=mix(c,vec3(.40,.44,.51),smoothstep(.52,.82,lump)*(1.-smoothstep(.55,.8,mass))*.6*smoothstep(.02,.3,up));
        c*=.80+.40*grain*(.5+.5*deck);
        // The dusk band in the west (toward the key): a narrow warm slot under the cloud deck.
        float west=pow(max(dot(normalize(d.xz+1e-4),normalize(${KEY}.xz)),0.),4.);
        float slot=smoothstep(-.03,.0,up)*(1.-smoothstep(.0,.045,up));
        c+=vec3(.30,.19,.12)*west*slot*(.55+.45*rsNoise(vec2(az*20.,1.)));
        c+=vec3(.12,.13,.15)*west*(1.-smoothstep(.0,.35,up));
        // Rain curtains hanging from the deck near the horizon.
        float curtain=smoothstep(.5,.8,rsNoise(vec2(az*7.+clock*.03,0.)))*(1.-smoothstep(.0,.22,up))*smoothstep(-.02,.05,up);
        c=mix(c,vec3(.22,.26,.31),curtain*.5*(.7+.3*rsNoise(vec2(az*90.,up*40.-clock*3.))));
        // Lightning: the cloud masses light from inside, most round the bolt.
        float bx=mod(az-boltAz+3.14159,6.28318)-3.14159;
        c+=vec3(.55,.6,.72)*flash*smoothstep(.4,.8,mass)*smoothstep(.0,.5,up)*(.4+.6*rsNoise(q*3.))*(.55+.9*exp(-abs(bx)*2.5));
        c+=vec3(.85,.88,1.)*bolt*rsBolt(bx,up,floor(boltAz*7.));
        // Distant rain: fine slanted streaks over the lower sky.
        float slant=az*140.+up*55.;
        c=mix(c,c+vec3(.05,.055,.06),smoothstep(.62,.95,rsNoise(vec2(slant,up*7.-clock*5.)))*(1.-smoothstep(.05,.5,up))*smoothstep(-.02,.03,up));
        if(up<-.02)c=mix(c,vec3(.10,.13,.16),smoothstep(-.02,-.3,up));
        gl_FragColor=vec4(c,1.);
      }`});
  const mesh=new T.Mesh(new T.SphereGeometry(SKY_R,48,24),m);mesh.name='rescue-sky-dome';mesh.renderOrder=-30;mesh.frustumCulled=false;
  return mesh;
}
// The heavy sea: rolling swell (summed sines + noise), crest foam, surf at the cliff foot and round the stacks and the
// breakwater, the storm sky in a Fresnel reflection, fogged like the scene.
function seaSurface(state,fog){
  const m=new T.ShaderMaterial({fog:false,uniforms:{clock:state.clock,fogColor:{value:new T.Color(fog.color)},fogDensity:{value:fog.density},flash:state.flash},
    vertexShader:`uniform float clock;varying vec3 vW;
      void main(){vec4 w=modelMatrix*vec4(position,1.);
        float h=sin(w.x*.045+clock*.9)*.9+sin(w.z*.061-clock*1.1)*.7+sin((w.x+w.z)*.11+clock*1.7)*.35;
        w.y+=h;vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader:`uniform float clock,fogDensity,flash;uniform vec3 fogColor;varying vec3 vW;${glsl}
      float hgt(vec2 p){return sin(p.x*.045+clock*.9)*.9+sin(p.y*.061-clock*1.1)*.7+sin((p.x+p.y)*.11+clock*1.7)*.35
        +(rsFbm(p*.05+vec2(clock*.12,clock*.07))-.5)*1.6+(rsNoise(p*.32-vec2(clock*.6,clock*.4))-.5)*.35;}
      void main(){
        vec2 p=vW.xz;float e=.6,h0=hgt(p);
        vec3 n=normalize(vec3(-(hgt(p+vec2(e,0.))-h0)/e,1.,-(hgt(p+vec2(0.,e))-h0)/e));
        vec3 v=normalize(vW-cameraPosition);float fres=.04+.96*pow(1.-clamp(dot(-v,n),0.,1.),5.);
        vec3 deep=mix(vec3(.04,.08,.11),vec3(.09,.16,.20),smoothstep(-1.5,1.6,h0));
        vec3 c=mix(deep,rsSky(reflect(v,n)),fres*.85);
        float crest=smoothstep(.55,.85,rsFbm(p*.08+vec2(clock*.2,-clock*.1))+h0*.18);
        c=mix(c,vec3(.72,.78,.82),crest*.45);
        float streak=smoothstep(.6,.9,rsNoise(vec2(dot(p,vec2(.62,.78))*.02,dot(p,vec2(-.78,.62))*.4)+clock*.05));
        c=mix(c,vec3(.55,.62,.66),streak*.18);
        float d=-rsInland(p);
        float surf=(1.-smoothstep(${f1(coast.cliff)},${f1(coast.cliff+38)},d))*step(${f1(coast.cliff-6)},d);
        surf*=.55+.45*sin(d*.35-clock*2.2+rsNoise(p*.05)*6.);
        ${stacks.map(s=>`surf=max(surf,(1.-smoothstep(${f1(s.w*.55)},${f1(s.w*.55+16)},distance(p,vec2(${f1(s.x)},${f1(s.z)}))))*(.6+.4*sin(clock*2.+${f1(s.i)})));`).join('\n        ')}
        surf=max(surf,(1.-smoothstep(${f1(breakwater.w*.5)},${f1(breakwater.w*.5+12)},abs(p.x-(${f1(breakwater.x)}))))*step(abs(p.y-(${f1(breakwater.z)})),${f1(breakwater.d*.5)})*(.6+.4*sin(p.y*.2-clock*2.)));
        c=mix(c,vec3(.86,.90,.92),clamp(surf,0.,1.)*(.55+.45*rsNoise(p*.25+clock*.6)));
        c+=vec3(.3,.33,.4)*flash*fres;
        float dist=length(vW-cameraPosition),f=1.-exp(-fogDensity*fogDensity*dist*dist);
        gl_FragColor=vec4(mix(c,fogColor,clamp(f,0.,1.)),1.);
      }`});
  const g=new T.PlaneGeometry(2600,2600,120,120).rotateX(-Math.PI/2);
  const mesh=new T.Mesh(g,m);mesh.name='rescue-sea-surface';mesh.position.y=sea+.35;mesh.frustumCulled=false;
  return mesh;
}
// Wind-driven rain near the eye: thin streak sprites; alpha 0 inside 3 m, at most 0.3 out to 8 m, full from 16 m.
function rainLayer(state,name,{count,size,box,alpha,speed}){
  const pos=new Float32Array(count*3),seed=new Float32Array(count);
  for(let i=0;i<count;i++){pos[i*3]=hash(i+count)*box[0]-box[0]/2;pos[i*3+1]=hash(i*1.7+count)*box[1]-box[1]*.4;pos[i*3+2]=hash(i*2.9+count)*box[0]-box[0]/2;seed[i]=hash(i*4.1+count);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('seed',new T.BufferAttribute(seed,1));
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,fog:false,uniforms:{clock:state.clock,origin:{value:new T.Vector3()},
    scale:{value:size},boxSize:{value:new T.Vector3(box[0],box[1],box[0])},flash:state.flash},
    vertexShader:`attribute float seed;uniform float clock,scale;uniform vec3 origin,boxSize;varying float vA;
      void main(){vec3 p=position;float t=clock*(.85+seed*.3);
        p.x+=t*${f1(speed*.32)};p.z+=t*${f1(speed*.4)};p.y-=t*${f1(speed)};
        vec3 lo=boxSize*vec3(.5,.4,.5);p=mod(p-origin+lo,boxSize)+origin-lo;
        vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;float d=-mv.z;
        vA=(smoothstep(3.,8.,d)*.3+.7*smoothstep(8.,16.,d))*(1.-smoothstep(55.,70.,d))*(.4+.6*seed)*${f1(alpha)};
        gl_PointSize=clamp(scale*(.6+seed*.6)/max(d,1.),1.,48.);
        if(vA<.002)gl_Position=vec4(0.,0.,2.,1.);}`,
    fragmentShader:`uniform float flash;varying float vA;void main(){vec2 c=gl_PointCoord-.5;float x=abs(c.x+c.y*.25);if(x>.06)discard;
      gl_FragColor=vec4(mix(vec3(.66,.72,.80),vec3(.92,.95,1.),flash),vA*(1.-x/.06)*(1.-abs(c.y)*1.6));}`});
  m.userData={rain:true,alpha,speed};   // the stereo probe rebuilds the sprites from these (tests/stereo-probe.js)
  const pts=new T.Points(g,m);pts.name=name;pts.frustumCulled=false;return pts;
}
// A harbour crane (box legs, a portal, the slewing tower and a boom): one compound mesh, the extractor's columns.
function crane(b,c,i){
  const x=c.x,z=c.z,g=quay.h,tint=.6;
  for(const [dx,dz] of [[-5,-6],[5,-6],[-5,6],[5,6]])b.box(x+dx,g+9,z+dz,1.4,18,1.4,tint,2);
  b.box(x,g+18.6,z,12,1.6,14,tint,2);
  b.box(x,g+26,z,4,12,4,tint,2);
  b.box(x+2,g+32.5,z,7,3,6,.62,2);
  const ry=Math.PI+(i?-.35:.3);   // the booms reach out over the berth
  b.box(x+Math.sin(ry)*-.0+20*Math.cos(ry),g+33.5,z-20*Math.sin(ry),40,1.8,2.2,tint,2,'solid',ry);
  b.box(x-10*Math.cos(ry),g+33.5,z+10*Math.sin(ry),14,2.4,3,.4,2,'solid',ry);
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
const qTmp=new T.Quaternion(),nTmp=new T.Vector3();
function ringAt(mesh,x,y,z,r,color=0xffffff,strength=1,normal=null){
  if(mesh.count>=mesh.instanceMatrix.count||r<=.05)return;
  identity.position.set(x,y,z);
  if(normal){nTmp.set(normal.x,normal.y,normal.z).normalize();identity.quaternion.setFromUnitVectors(up,nTmp);}else identity.quaternion.identity();
  identity.scale.set(r,1,r);identity.updateMatrix();
  mesh.setMatrixAt(mesh.count,identity.matrix);mesh.setColorAt(mesh.count,tint.setHex(color).multiplyScalar(strength));mesh.count++;
}
const DANGER=0xff4a3a,HOT=0xffd2b0,AMBER=0xffc469,SHIELD=0x9be8ff,WHITE=0xe8fbff,TEAL=0x5eead4;
const domeNormal=p=>({x:p.x-dome.x,y:p.y-dome.cy,z:p.z-dome.z});

export function attachRescue(root,stage){
  const group=new T.Group();group.name='rescue-coast';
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
  const state={clock:{value:0},damage:{value:0},hit:{value:new T.Vector3(0,-999,0)},hitAt:{value:-99},flash:{value:0},bolt:{value:0},boltAz:{value:0}};
  const surface=surfaceMaterial(state),emit=emitterMaterial(),materials={solid:surface,emit};
  const groundMesh=ground(surface);
  // The sanctuary: the domes (glass + plinth + spire), the glass corridors, the entrance hall, the labs.
  const domeMeshes=domes.flatMap((c,i)=>capShell(c,surface,i));
  // The glass corridors: vaulted greenhouse halls inside their blocks, a concrete sill, white arch frames every 8.4 m.
  const vaults=corridors.map(c=>({c,v:vault(c)}));
  batch(group,'rescue-corridors',materials,b=>{for(const {c,v} of vaults){b.geometry(v.geometry,TONE(v.alongX?.38:.46),5);
    b.box(c.x,c.bottom+1.2,c.z,c.w+.4,2.4,c.d+.4,.3,3);}});
  // Thin white trim (no collider): the corridor arches, the dome meridians and rings, the cliff-top lamp posts, the quay posts.
  const coastRuns=coastLines();
  const railPosts=[];
  for(const run of coastRuns)for(let i=2;i<run.length;i+=6){const pt=run[i],x=pt.x-pt.nx*4.5,z=pt.z-pt.nz*4.5;
    if(Math.abs(x)<335&&z<260&&inland(x,z)>3)railPosts.push({x,z,y:plateau(x,z)});}
  const harbourLamps=[];
  for(let k=0;k<7;k++)harbourLamps.push({x:quay.x-quay.w/2+1.2,z:quay.z-quay.d/2+8+k*17.3,y:quay.h});
  for(let k=0;k<9;k++)harbourLamps.push({x:breakwater.x+breakwater.w/2-1,z:breakwater.z-breakwater.d/2+12+k*24,y:breakwater.h});
  batch(group,'rescue-trim',materials,b=>{
    for(const {c,v} of vaults)vaultRibs(b,c,v);
    for(const c of domes)domeRibs(b,c);
    for(const q of [...railPosts,...harbourLamps]){b.box(q.x,q.y+1.7,q.z,.28,3.4,.28,TONE(.3),2);
      b.box(q.x,q.y+3.5,q.z,.62,.42,.62,0xffd9a0,2,'emit');}
  });
  batch(group,'rescue-entrance',materials,b=>{const e=entrance;b.box(...boxOf(e,.55,0));
    b.box(e.x,e.bottom+e.h*.55,e.z+e.d/2+.12,e.w*.8,e.h*.7,.2,.5,5);});
  batch(group,'rescue-labs',materials,b=>{for(const l of labs)b.box(...boxOf(l,new T.Color((l.tone??0)/6+.05,0,0).getHex(),0));});
  batch(group,'rescue-lights',materials,b=>{
    // Flush lamps: the promenade ring (warm), the corridor sills, the lab roof edges (amber), the mast lamps.
    for(let k=0;k<36;k++){const a=k/36*Math.PI*2;b.box(Math.sin(a)*72,.15,Math.cos(a)*72,.8,.3,.8,0xffd9a0,2,'emit');}
    for(const c of corridors)b.box(c.x,c.h+.1,c.z,c.w*.96,.2,.4,0xffe4b0,2,'emit');
    for(const l of labs)b.box(l.x,l.h+.1,l.z+l.d/2-.3,l.w*.9,.2,.3,0xffc469,2,'emit');
    for(let k=1;k<=4;k++)b.box(mast.x,mast.h*k/4,mast.z,1.1,1.1,1.1,0xffc469,2,'emit');
  });
  // The relay mast (a tapered lattice column = round collider) and its dishes and yards (thin, no collider).
  const mastMesh=instanced('rescue-mast',new T.CylinderGeometry(.9,mast.r,1,4,1),surface,[matrixOf(mast.x,(mast.bottom+mast.h)/2,mast.z,1,mast.h-mast.bottom,1,0,Math.PI/4,0)],2,.3);
  batch(group,'rescue-mast-yards',materials,b=>{
    for(let k=0;k<3;k++){const y=mast.h*(.55+k*.15);b.box(mast.x,y,mast.z,10-k*2,.3,.3,.3,2,'solid',k*.7);}
    for(let k=0;k<2;k++)b.geometry(new T.CircleGeometry(3.2-k*.6,16).rotateY(Math.PI/2+k*1.3),.3,2,'solid',mast.x+Math.sin(k*1.3)*1.6,mast.h*(.62+k*.18),mast.z+Math.cos(k*1.3)*1.6);
  });
  // Under the west cliff: the quay and the breakwater (blocks), the cranes (columns), the light (round), the sea stacks.
  // The harbour (briefing art): quay, pier and lift tower up the cliff face, two warehouses, a moored coaster, the
  // breakwater. All drawn box for box from their blocks.
  batch(group,'rescue-quay',materials,b=>{b.box(...boxOf(quay,.4,3));b.box(...boxOf(breakwater,.5,3));
    for(const h of harbour){
      if(h.kind==='quay')b.box(...boxOf(h,TONE(.4),3));
      else if(h.kind==='lift'){b.box(...boxOf(h,TONE(.35),0));}
      else if(h.kind==='shed')b.box(...boxOf(h,TONE((h.tone??0)/6+.05),0));
      else if(h.kind==='hull'){b.box(h.x,(h.bottom+h.h)/2,h.z,h.w,h.h-h.bottom,h.d,TONE(.78),2);
        b.box(h.x,h.h-.4,h.z,h.w+.1,.8,h.d+.1,TONE(.95),2);}
      else if(h.kind==='bridge')b.box(...boxOf(h,TONE(.6),0));
    }});
  batch(group,'rescue-crates',materials,b=>{for(let k=0;k<6;k++)b.box(quay.x-quay.w/2+4,quay.h+1.2,quay.z-quay.d/2+10+k*20,2.6,2.4,6,new T.Color(hash(k)*.6+.2,0,0).getHex(),0);});
  batch(group,'rescue-cranes',materials,b=>{cranes.forEach((c,i)=>crane(b,c,i));});
  const lightMesh=instanced('rescue-lighthouse',new T.CylinderGeometry(lighthouse.r*.7,lighthouse.r,1,12),surface,[matrixOf(lighthouse.x,(lighthouse.bottom+lighthouse.h)/2,lighthouse.z,1,lighthouse.h-lighthouse.bottom,1)],3,.6);
  const beacon=new T.Mesh(new T.SphereGeometry(2.2,16,10),new T.MeshBasicMaterial({color:0xfff1c8,toneMapped:false}));
  beacon.position.set(lighthouse.x,lighthouse.h+2.4,lighthouse.z);beacon.name='rescue-lighthouse-lamp';group.add(beacon);
  const rock=new T.IcosahedronGeometry(.5,1);{const p=rock.attributes.position;for(let i=0;i<p.count;i++){const k=1+.22*(hash(i*1.7)-.5);p.setXYZ(i,p.getX(i)*k,p.getY(i)*k,p.getZ(i)*k);}rock.computeVertexNormals();}
  const stackMesh=instanced('rescue-stacks',rock,surface,stacks.map(s=>matrixOf(s.x,s.y+s.h*.42,s.z,s.w,s.h*1.2,s.d,0,s.ry,0)),4);
  const sky=skyDome(state),seaMesh=seaSurface(state,fog);
  const rain=rainLayer(state,'rescue-fx-rain-mote',{count:2600,size:260,box:[110,70],alpha:.55,speed:38});
  // FX: the beam's line (danger red: thin and pulsing while charging, thick and blinking once locked), the fired beam
  // (red core, white heart), its strike ring on the glass, the block (a white-cyan flare and sparks where the frame takes
  // it), the pulse ring and its tell, the bombs and their strike rings, hits on the glass, the summon flashes.
  const pulse=rings('rescue-fx-pulse-glow',72,.85);
  const beams=lines('rescue-fx-beam-laser',48,nearFade(new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.9,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}),'beam',[4,14,14,40]));
  const sparks=lines('rescue-fx-spark-glow',96,nearFade(new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.9,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}),'spark',[3,8,8,16]));
  const bombs=new T.InstancedMesh(new T.SphereGeometry(1,10,8),new T.MeshBasicMaterial({color:0xffb0a0,toneMapped:false}),12);
  bombs.name='rescue-fx-bomb-glow';bombs.count=0;bombs.frustumCulled=false;
  const cliffMeshes=cliffStrips(coastRuns,surface),spray=surfSpray(coastRuns,state);
  const trees=grove(),treeMesh=new T.InstancedMesh(cypress(),surface,trees.length);treeMesh.name='rescue-trees';
  trees.forEach((t,i)=>treeMesh.setMatrixAt(i,matrixOf(t.x,plateau(t.x,t.z)-.3,t.z,t.r,t.h,t.r,0,hash(i)*6,0)));
  treeMesh.instanceMatrix.needsUpdate=true;treeMesh.computeBoundingSphere();cliffMeshes.push(treeMesh);
  group.add(groundMesh,...cliffMeshes,...domeMeshes,mastMesh,lightMesh,stackMesh,sky,seaMesh,spray,rain,pulse,beams,sparks,bombs);
  let closed=false,lastHit=null;
  return {
    async prepare(){await preparePurgeKit();},
    update(run){
      if(closed)return;
      claimScene();
      const t=run.combatComplete?run.flightTime??run.time:run.time,a=run.actor,s=run.rescue;
      state.clock.value=t;
      const eye={x:a.x,y:a.y+a.center,z:a.z};
      sky.position.set(eye.x,eye.y,eye.z);
      seaMesh.position.x=Math.round(eye.x/40)*40;seaMesh.position.z=Math.round(eye.z/40)*40;
      rain.material.uniforms.origin.value.set(eye.x,eye.y,eye.z);
      // Lightning in the cloud deck every 7~15 s (a short double flicker and a forked bolt in the sky; dynamic lights stay
      // untouched). A function of the clock, so a frozen picture can be asked for one (lightningAt).
      const k=Math.floor(t/11),flashAt=k*11+2+7*hash(k*3.7),fa=t-flashAt;
      state.flash.value=fa>=0&&fa<.5?(fa<.08?1:fa<.16?.25:fa<.24?.8:Math.max(0,1-(fa-.24)/.26))*.85:0;
      state.bolt.value=fa>=0&&fa<.32?(fa<.06?1:fa<.12?.2:fa<.2?.9:Math.max(0,1-(fa-.2)/.12)):0;
      state.boltAz.value=Math.PI+(hash(k*7.3+1)-.5)*3.6;   // mostly over the sea to the north
      // The glass: cracks spread with the lost durability; the latest hit flashes on its pane.
      state.damage.value=s?Math.min(1,(100-s.dome)/100):0;
      pulse.count=beams.count=sparks.count=bombs.count=0;
      const u=run.units.find(v=>v.id===purgeId&&v.hp>0&&!v.departed),p=u?.purge;
      // The charge: the line from the muzzle to the glass (red, thin and pulsing; thick and blinking at 6 Hz once locked),
      // the strike ring on the dome (pulsing, an inner ring closing on the time left), the red glow at the muzzle.
      if(p?.state==='charge'){
        const left=Math.max(0,p.at+purgeRules.beam.charge-t),locked=left<=purgeRules.beam.lock,blink=Math.floor(t*12)%2===0;
        const k=1-left/purgeRules.beam.charge;
        link(beams,p.from,p.to,locked?.55:.14+.1*k,DANGER,locked?(blink?1:.25):.55+.35*Math.sin(t*14));
        const nrm=domeNormal(p.to);
        ringAt(pulse,p.to.x,p.to.y,p.to.z,9,DANGER,.8*(.7+.3*Math.cos(t*Math.PI*6)),nrm);
        ringAt(pulse,p.to.x,p.to.y,p.to.z,9.6,DANGER,.45,nrm);
        ringAt(pulse,p.to.x,p.to.y,p.to.z,Math.max(.2,9*left/purgeRules.beam.charge),DANGER,.55,nrm);
        ringAt(pulse,p.from.x,p.from.y,p.from.z,3+3*k,DANGER,.6+.4*k,{x:p.to.x-p.from.x,y:p.to.y-p.from.y,z:p.to.z-p.from.z});
      }
      if(p?.state==='fire'||p?.state==='overheat'&&t-p.at<.5){
        const end=p.end??p.to,k=p.state==='fire'?1:1-(t-p.at)/.5;
        link(beams,p.from,end,1.5*k+.25,DANGER,1.05*k);link(beams,p.from,end,.42*k+.08,HOT,.85*k);
      }
      // Effects (age-limited): blocks, burns, the pulse ring, bombs, glass hits, summons, wave marks.
      for(const e of s?.effects??[]){
        const age=t-e.at;if(age>2.8)continue;
        if(e.type==='block'&&age<1.2){const k=1-age/1.2,f=e.from,q=e.pos;
          const nrm={x:f.x-q.x,y:f.y-q.y,z:f.z-q.z};
          for(let i=0;i<3;i++)ringAt(pulse,q.x,q.y,q.z,2.5+age*(9+i*5),i?SHIELD:WHITE,k*(.7-i*.18),nrm);
          for(let i=0;i<14&&sparks.count<sparks.instanceMatrix.count;i++){const ang=i*2.39996,el=hash(i+e.at)*1.2-.3,v=14+hash(i*3.3+e.at)*20;
            const tip={x:q.x+Math.cos(ang)*Math.cos(el)*v*age,y:q.y+Math.sin(el)*v*age-4.9*age*age,z:q.z+Math.sin(ang)*Math.cos(el)*v*age};
            link(sparks,{x:tip.x-(tip.x-q.x)*.12,y:tip.y-(tip.y-q.y)*.12,z:tip.z-(tip.z-q.z)*.12},tip,.12,i%3?HOT:SHIELD,k);}}
        else if(e.type==='burn'&&age<1.6){const k=1-age/1.6,nrm=domeNormal(e.pos);
          for(let i=0;i<3;i++)ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,4+age*(18+i*8),i?AMBER:DANGER,k,nrm);}
        else if(e.type==='pulseTell'&&age<purgeRules.pulse.tell){const k=age/purgeRules.pulse.tell;
          ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,purgeRules.pulse.reach*(.15+.85*k),DANGER,.35+.35*Math.cos(t*Math.PI*8));}
        else if(e.type==='pulse'){const r=age*purgeRules.pulse.speed;if(r<purgeRules.pulse.reach){
          ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,r,AMBER,1-r/purgeRules.pulse.reach*.6);ringAt(pulse,e.pos.x,e.pos.y+purgeRules.pulse.height*.5,e.pos.z,r,DANGER,.5);
          ringAt(pulse,e.pos.x,e.pos.y-purgeRules.pulse.height*.5,e.pos.z,r,DANGER,.5);}}
        else if(e.type==='bomb'&&age<1.4){const k=1-age/1.4,nrm=domeNormal(e.pos);
          for(let i=0;i<2;i++)ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,3+age*(26+i*10),i?AMBER:0xffe0c0,k,nrm);}
        else if(e.type==='domeHit'&&age<.6&&e.cause==='drone'){ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,1+age*7,AMBER,(1-age/.6)*.6,domeNormal(e.pos));}
        else if(e.type==='summon'&&age<1.2)ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,6+age*30,0xbfd6ff,1-age/1.2,{x:0,y:0,z:1});
        else if(e.type==='arrive'&&age<2.4)ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,20+age*40,0xbfd6ff,1-age/2.4);
        else if(e.type==='repair'&&age<1.2)ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,3+age*8,TEAL,1-age/1.2);
        if(e.type==='domeHit'&&(!lastHit||e.at>lastHit)){lastHit=e.at;state.hit.value.set(e.pos.x,e.pos.y,e.pos.z);state.hitAt.value=e.at;}
      }
      // Falling bombs (lit red) and their strike rings on the glass (danger red, closing on the time left).
      for(const k of s?.bombs??[]){
        if(k.done)continue;
        const f=Math.min(1,(t-k.at)/(k.fire-k.at)),y=k.from.y+(k.pos.y-k.from.y)*f*f;
        identity.position.set(k.from.x+(k.pos.x-k.from.x)*f,y,k.from.z+(k.pos.z-k.from.z)*f);identity.quaternion.identity();identity.scale.setScalar(1.3);identity.updateMatrix();
        if(bombs.count<bombs.instanceMatrix.count)bombs.setMatrixAt(bombs.count++,identity.matrix);
        const nrm=domeNormal(k.pos);ringAt(pulse,k.pos.x,k.pos.y,k.pos.z,7,DANGER,.7*(.7+.3*Math.cos(t*Math.PI*6)),nrm);
        ringAt(pulse,k.pos.x,k.pos.y,k.pos.z,Math.max(.2,7*(1-f)),DANGER,.5,nrm);
      }
      for(const m of [pulse,beams,sparks,bombs]){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}
    },
    dispose(){
      closed=true;
      group.traverse(o=>{if(o.isMesh||o.isPoints){o.geometry?.dispose();for(const m of [o.material].flat())m?.dispose?.();}});
      group.removeFromParent();
      if(scene?.fog===fog)scene.fog=priorFog??null;
    },
  };
}
export const rescueFieldNames={purgeId,limits,center,muzzleOf,wings};
// The clock of the k-th lightning flash (for pictures: tools and views ask for a sky with a bolt in it).
export const lightningAt=k=>k*11+2+7*hash(k*3.7)+.03;
