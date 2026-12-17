// S10-A chapter 10 field: the burning data town at dusk, the cooling-fountain plaza, C-01 and the raid's world cues.
// No dynamic lights (emissive / additive only), no full-screen post effect, round particles only. New HUD: none.
// Every solid here is an axis-aligned box or a drum drawn from the layout numbers (plaza-layout.mjs).
// S10-POLISH: a city on fire (원안·키아트 '화염 시가지'): burning floors with flame tongues licking out of the windows and
// soot above them, roof fires, black smoke columns of round puffs, wind-blown embers, burning wrecks and rubble in the
// street. Strength by zone: the avenue burns (A), the defence crossing smoulders (B), the cooling plaza steams (C).
// Buildings are stacked boxes (setbacks, broken crowns, gutted stubs, rooftop plant) with a semi-real S2 surface:
// fake bevels on every edge, glass / concrete / metal responding differently, grime and chipped wear; roofs carry
// membrane seams, gravel, drains and soot. Effects fade to at most 0.3 within 8 m of the eye.
import * as T from 'three';
import {loadIncinerator} from './incinerator.mjs';
import {anchorWorld} from './giant-parts.mjs';
import {boxEntry} from '../engine/space.mjs';
import {c01Giant,c01Id,gemId,raid,sonnetId} from './plaza-combat.mjs';
import {barricades,c01Scale,c01Start,evacPods,fountain,highRises,ink,massings,plaza,point,rim,roofPlant,roofTanks,sonnetPost,station,
  streetWrecks,towers,wrecks,zoneHeat,zoneOf} from './plaza-layout.mjs';

const identity=new T.Object3D();
const hash=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
function eyeClip(material){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace(/void main\s*\(\s*\)\s*\{/,'$&\nif(gl_FragCoord.w>1.)discard;\n');
  };
  material.customProgramCacheKey=()=>key+'-plaza-eye';
  return material;
}
const glsl=`
float pzHash(vec2 p){p=mod(p,289.);vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float pzNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(pzHash(i),pzHash(i+vec2(1,0)),f.x),mix(pzHash(i+vec2(0,1)),pzHash(i+vec2(1,1)),f.x),f.y);}
float pzFbm(vec2 p){return pzNoise(p)*.55+pzNoise(p*2.13+7.)*.3+pzNoise(p*4.7+3.)*.15;}
// Effects near the eye: at most 0.3 inside 8 m, full from 16 m.
float pzNear(float d){return d<8.?.3*clamp(d/8.,0.,1.):.3+.7*smoothstep(8.,16.,d);}
`;
// World position for instanced and plain meshes.
const worldVarying=`vec4 pzW=vec4(transformed,1.);
#ifdef USE_INSTANCING
pzW=instanceMatrix*pzW;
#endif
pzWorld=(modelMatrix*pzW).xyz;`;
// Lot burn: rows facing the avenue and the plaza burn hardest, ruins are burnt through; scaled by the zone heat.
const lotIndex=new Map([...towers,...rim,...highRises].map((b,i)=>[b.id,i]));
const lotOf=new Map([...towers,...rim,...highRises].map(b=>[b.id,b]));
function burnOf(lot){
  const i=lotIndex.get(lot.id)??0,heat=zoneHeat[zoneOf(station(lot.z))];
  const raw=lot.ruin?.95:lot.row===0?.35+.55*hash(i*3.1):lot.row===1?.2+.5*hash(i*1.7):lot.row===4?.25+.5*hash(i):lot.row===5?.15+.45*hash(i*2.3):.1+.4*hash(i*5.3);
  return Math.min(1,raw*(.45+.75*heat));
}

// --- facades: S2 server towers on fire --------------------------------------------------------------------------------
function facadeMaterial(clock){
  const m=eyeClip(new T.MeshStandardMaterial({color:0xffffff,roughness:.8,metalness:.1}));
  m.onBeforeCompile=shader=>{
    shader.uniforms.pzClock=clock;
    shader.vertexShader=`attribute vec3 aSize;attribute vec4 aStyle;attribute vec4 aExtra;varying vec3 pzLocal;varying vec3 pzN;varying vec3 pzSize;varying vec4 pzStyle;varying vec4 pzExtra;varying vec3 pzWorld;\n`+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npzLocal=position;pzN=normal;pzSize=aSize;pzStyle=aStyle;pzExtra=aExtra;')
        .replace('#include <worldpos_vertex>','#include <worldpos_vertex>\n'+worldVarying);
    shader.fragmentShader=`uniform float pzClock;varying vec3 pzLocal;varying vec3 pzN;varying vec3 pzSize;varying vec4 pzStyle;varying vec4 pzExtra;varying vec3 pzWorld;\n`+glsl+
      shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float burn=pzStyle.x,tone=pzStyle.y,seed=pzStyle.z,kind=pzStyle.w;
      float base=pzExtra.x,lotTop=pzExtra.y,heat=pzExtra.z,part=pzExtra.w;
      bool roof=pzN.y>.5,under=pzN.y<-.5;
      float u=abs(pzN.x)>.5?(pzLocal.z+.5)*pzSize.z:(pzLocal.x+.5)*pzSize.x;
      float v=base+pzLocal.y*pzSize.y;
      float faceW=abs(pzN.x)>.5?pzSize.z:pzSize.x;
      // Bay and floor grid (high-rises: tighter curtain wall).
      vec2 grid=kind>2.5?vec2(3.,4.2):vec2(3.4,3.8);
      vec2 cell=floor(vec2(u,v)/grid),f=fract(vec2(u,v)/grid);
      float window=step(.16,f.x)*step(f.x,.84)*step(.24,f.y)*step(f.y,.8);
      if(kind>2.5)window=step(.08,f.x)*step(f.x,.92)*step(.12,f.y)*step(f.y,.9);
      float slab=step(.88,f.y);
      float fin=step(.93,fract(u/(grid.x*2.)+.035));
      // Concrete tone per lot (ivory server towers; darker rim blocks; pale stone high-rises).
      vec3 stone=mix(vec3(.42,.39,.35),vec3(.24,.23,.215),tone);
      if(kind>1.5&&kind<2.5)stone=mix(vec3(.30,.28,.26),vec3(.18,.175,.17),tone);
      if(kind>2.5)stone=mix(vec3(.50,.48,.44),vec3(.34,.33,.31),tone);
      // Wear: rain grime under the sills, chipped light edges, panel seams.
      float grime=smoothstep(.45,.95,pzNoise(vec2(u*1.1+seed*9.,v*.07)))*(1.-f.y*.6);
      float seam=step(.97,fract(u/(grid.x*2.)))+step(.985,fract(v/(grid.y*3.)));
      // Fake bevel: vertical box edges, the crown edge and the slab lips catch light.
      float ex=min(u,faceW-u),ey=base+pzSize.y-v;
      float bevel=max(1.-smoothstep(0.,.55,ex),1.-smoothstep(0.,.45,ey));
      float chip=bevel*step(.62,pzNoise(vec2(u*2.7,v*2.1)+seed));
      vec3 albedo=stone*(1.-.32*fin)*(1.-.14*slab)*(1.-.35*grime)*(1.-.4*seam);
      albedo=mix(albedo,stone*1.45+.04,bevel*.55+chip*.3);
      // Fire: a band of burning floors below the crown, more cells catch on hotter lots; soot climbs above them.
      float band=lotTop*(1.-.18*burn)-v,depth=lotTop*(.25+.55*burn);
      float inBand=step(0.,band)*step(band,depth);
      // Fire spreads in clusters of floors and bays (low-frequency noise over the cell grid), not cell by cell.
      float spread=1.-burn*heat*.62;
      float cellRoll=pzHash(cell+seed*13.1);
      float onFire=inBand*step(spread,pzNoise(cell*vec2(.42,.55)+seed*3.7))*step(cellRoll,.86)*(roof||under?0.:1.);
      float aboveFire=0.;
      {
        vec2 below=cell-vec2(0.,1.);
        float bandB=lotTop*(1.-.18*burn)-(below.y+.5)*grid.y;
        aboveFire=step(0.,bandB)*step(bandB,depth)*step(spread,pzNoise(below*vec2(.42,.55)+seed*3.7))*step(pzHash(below+seed*13.1),.86);
      }
      // Gutted windows (burnt out): black openings with a dying ember line at the sill.
      float gutted=inBand*(1.-onFire)*step(pzHash(cell*2.9+seed),burn*heat*.7);
      float scorch=smoothstep(depth+6.,depth*.4,band)*burn*heat;
      float sootRise=max(onFire*smoothstep(.55,.95,f.y),aboveFire*(1.-smoothstep(.0,.7,f.y)));
      vec3 glass=vec3(.02,.025,.03);
      albedo=mix(albedo,glass,window*.94);
      albedo=mix(albedo,vec3(.015,.013,.012),clamp(scorch*.85+sootRise*.8+gutted*.5,0.,1.));
      if(part>3.5)albedo=mix(albedo,vec3(.03,.026,.024),.55+.3*pzNoise(vec2(u,v)*.4));
      albedo*=.6+.4*smoothstep(0.,5.,v);
      float pzRoughV=mix(.88,.14,window)-bevel*.25;
      float pzMetalV=window*.15+fin*.35;
      if(roof){
        // Roof: membrane sheets with seams, gravel, drains, parapet lip, soot and burn holes.
        vec2 r=vec2((pzLocal.x+.5)*pzSize.x,(pzLocal.z+.5)*pzSize.z);
        vec2 sheet=fract(r/vec2(4.,2.6));
        float rseam=step(.95,sheet.x)+step(.94,sheet.y);
        float gravel=pzNoise(r*3.1+seed)*.5+pzNoise(r*.37+seed)*.5;
        vec2 edgeD=min(r,vec2(pzSize.x,pzSize.z)-r);float lip=1.-smoothstep(.6,1.4,min(edgeD.x,edgeD.y));
        float drain=1.-smoothstep(.25,.5,length(fract(r/9.)-.5)*9.);
        vec3 membrane=mix(vec3(.13,.125,.12),vec3(.22,.205,.19),gravel)*(1.-.35*rseam);
        membrane=mix(membrane,vec3(.36,.34,.31),lip);
        membrane=mix(membrane,vec3(.03),drain*.8);
        float rs=smoothstep(.5,.85,pzFbm(r*.06+seed))*burn;
        albedo=mix(membrane,vec3(.02,.018,.017),rs*.85);
        pzRoughV=.92-lip*.3;pzMetalV=.05;
      }
      if(under){albedo=vec3(.03);pzRoughV=.95;}
      diffuseColor.rgb=albedo;`)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(pzRoughV,.08,1.);')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=clamp(pzMetalV,0.,1.);')
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      {
        float flick=.62+.38*sin(pzClock*(5.+pzHash(cell)*6.)+pzHash(cell*4.1)*6.28)*(.7+.3*sin(pzClock*13.+cell.x));
        // Burning window: hotter at the sill, a flame tongue licking out over the slab into the floor above.
        float hot=onFire*window,kick=.5+.5*pzHash(cell*3.7+seed);
        // The opening burns from the sill up; smoke darkens its top; brightness differs room to room.
        float wy=(f.y-.24)/.56;
        vec3 fireCol=mix(vec3(1.,.62,.2),vec3(.75,.12,.02),smoothstep(.1,.95,wy));
        float roll=smoothstep(.35,.7,pzNoise(vec2(f.x*4.+cell.x*7.,wy*3.-pzClock*1.7)));
        totalEmissiveRadiance+=fireCol*hot*flick*kick*(1.5-.9*wy)*(.6+.6*roll);
        totalEmissiveRadiance+=vec3(.9,.25,.03)*window*gutted*(1.-smoothstep(.0,.12,wy))*.6;
        // Flame tongues out of some burning windows, licking up over the slab into the floor above.
        float lick=step(.42,pzHash(cell*5.3+seed));
        float wob=(pzNoise(vec2(cell.x*3.1+f.y*2.,pzClock*2.2-f.y*3.))-.5)*.35;
        float tongue=onFire*lick*step(.8,f.y)*(1.-smoothstep(.06,.26,abs(f.x-.5+wob)));
        float lickB=step(.42,pzHash((cell-vec2(0.,1.))*5.3+seed));
        float reach=.25+.35*pzNoise(vec2(cell.x*1.7,pzClock*1.3+cell.y));
        float tongueUp=aboveFire*lickB*(1.-smoothstep(reach*.5,reach,f.y))*(1.-smoothstep(.04,.2+.08*pzNoise(vec2(u*1.7,v*.9-pzClock*3.)),abs(f.x-.5+wob)));
        totalEmissiveRadiance+=mix(vec3(1.,.55,.15),vec3(.9,.2,.03),f.y)*(tongue+tongueUp*(1.-window*.5))*flick*1.6;
        // Interior glow next to a burning cell, embers in the soot, a dim emergency light on the cooler lots.
        totalEmissiveRadiance+=vec3(.75,.2,.03)*window*inBand*(1.-onFire)*burn*heat*.35;
        float ember=scorch*smoothstep(.74,.95,pzFbm(vec2(u*.23,v*.19)+seed+pzClock*.06))*(1.-window);
        totalEmissiveRadiance+=vec3(.95,.22,.03)*ember*.9;
        float lamp=window*(1.-inBand)*step(.94-.12*(1.-heat),pzHash(cell*1.9+seed))*(roof?0.:1.);
        totalEmissiveRadiance+=mix(vec3(.30,.55,.75),vec3(.9,.55,.25),step(.6,pzHash(cell+seed)))*lamp*.22;
        if(kind>2.5){
          float crown=step(lotTop-7.,v)*step(v,lotTop-4.5)*(roof?0.:1.);
          totalEmissiveRadiance+=mix(vec3(.23,.51,.96),vec3(.96,.62,.04),step(.5,fract(seed)))*crown*1.2;
        }
        // Glass reflects the burning horizon (fake environment: smoke-dark above, orange low), stronger at grazing angles.
        if(window>.5&&!roof){
          vec3 view=normalize(pzWorld-cameraPosition),refl=reflect(view,normalize(pzN));
          float fres=pow(1.-max(0.,dot(-view,normalize(pzN))),3.);
          vec3 sky=mix(vec3(.42,.12,.03),vec3(.04,.03,.03),smoothstep(-.05,.3,refl.y));
          totalEmissiveRadiance+=sky*(.03+.32*fres)*(1.-onFire)*(1.-gutted)*(1.-scorch*.8);
        }
        if(roof){
          vec2 r=vec2((pzLocal.x+.5)*pzSize.x,(pzLocal.z+.5)*pzSize.z);
          totalEmissiveRadiance+=vec3(1.,.32,.05)*burn*heat*smoothstep(.8,.95,pzFbm(r*.17+seed+pzClock*.03))*1.4;
        }
      }`);
  };
  m.customProgramCacheKey=()=>'plaza-facade-s2';
  return m;
}
const partCode={base:0,tier:1,crown:2,stub:4,ruin:4};
function massingMesh(material){
  const rows=massings,geometry=new T.BoxGeometry(1,1,1).translate(0,.5,0);
  const mesh=new T.InstancedMesh(geometry,material,rows.length);
  const size=new Float32Array(rows.length*3),look=new Float32Array(rows.length*4),extra=new Float32Array(rows.length*4);
  rows.forEach((b,i)=>{
    const lot=lotOf.get(b.lot),li=lotIndex.get(b.lot)??i,h=b.h-(b.bottom??0);
    identity.position.set(b.x,b.bottom??0,b.z);identity.rotation.set(0,0,0);identity.scale.set(b.w,h,b.d);identity.updateMatrix();
    mesh.setMatrixAt(i,identity.matrix);
    const kind=lot.ruin?1:lot.row===4?2:lot.row===5?3:0;
    size.set([b.w,h,b.d],i*3);
    look.set([burnOf(lot),hash(li*7.7),hash(li*2.9)*9+(kind===3?li*.5:0),kind],i*4);
    extra.set([b.bottom??0,b.kind==='stub'?b.h:lot.h,zoneHeat[zoneOf(station(lot.z))],partCode[b.kind]??0],i*4);
  });
  geometry.setAttribute('aSize',new T.InstancedBufferAttribute(size,3));
  geometry.setAttribute('aStyle',new T.InstancedBufferAttribute(look,4));
  geometry.setAttribute('aExtra',new T.InstancedBufferAttribute(extra,4));
  mesh.name='plaza-towers';mesh.frustumCulled=false;
  return mesh;
}
// --- rooftop plant, tanks, street wrecks: worn metal / charred S2 ------------------------------------------------------
function plantMaterial(clock,mode){
  const m=eyeClip(new T.MeshStandardMaterial({color:0xffffff,roughness:.55,metalness:.45,vertexColors:false}));
  m.onBeforeCompile=shader=>{
    shader.uniforms.pzClock=clock;
    shader.vertexShader='varying vec3 pzLocal;varying vec3 pzN;varying vec3 pzWorld;varying vec3 pzTint;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\npzLocal=position;pzN=normal;\n#ifdef USE_INSTANCING_COLOR\npzTint=instanceColor;\n#else\npzTint=vec3(1.);\n#endif')
      .replace('#include <worldpos_vertex>','#include <worldpos_vertex>\n'+worldVarying);
    shader.fragmentShader='uniform float pzClock;varying vec3 pzLocal;varying vec3 pzN;varying vec3 pzWorld;varying vec3 pzTint;\n'+glsl+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
      vec3 q=pzWorld;float n=pzNoise(q.xz*1.7+q.y*.9);
      float grille=step(.5,fract((abs(pzN.x)>.5?q.z:q.x)*2.2))*step(abs(pzN.y),.5)*step(.25,pzLocal.y)*step(pzLocal.y,.8);
      vec3 c=pzTint*(.75+.35*n);
      ${mode==='wreck'?'float char=smoothstep(.3,.8,pzNoise(q.xz*.9+q.y));c=mix(c,vec3(.025,.022,.02),(.55+.4*char)*(1.-step(.5,pzTint.r)));':''}
      c*=1.-.45*grille;
      float edge=1.-smoothstep(.0,.06,min(.5-abs(pzLocal.x),min(.5-abs(pzLocal.z),abs(pzLocal.y-1.))));
      ${mode==='tank'?'edge=1.-smoothstep(.0,.06,abs(pzLocal.y-.5)-.44);':''}
      float rust=smoothstep(.55,.9,pzNoise(q.xz*.6+q.y*.4+3.));
      c=mix(c,vec3(.26,.11,.05),rust*.55);
      c=mix(c,c*1.6+.05,edge*.6);
      diffuseColor.rgb=c;
      float pzRoughV=mix(.5,.9,rust)-edge*.2,pzMetalV=mix(.6,.15,rust);`)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(pzRoughV,.1,1.);')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=pzMetalV;')
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      ${mode==='wreck'?'totalEmissiveRadiance+=vec3(1.,.35,.05)*smoothstep(.8,.97,pzFbm(pzWorld.xz*1.3+pzClock*.15))*step(pzLocal.y,.9)*(1.-step(.5,pzTint.r))*1.6;':''}`);
  };
  m.customProgramCacheKey=()=>'plaza-plant-'+mode;
  return m;
}
function plantMesh(name,rows,geometry,material,color){
  const mesh=new T.InstancedMesh(geometry,material,rows.length);
  rows.forEach((b,i)=>{
    identity.position.set(b.x,b.bottom??0,b.z);identity.rotation.set(0,0,0);
    identity.scale.set(b.r?b.r:b.w,b.h-(b.bottom??0),b.r?b.r:b.d);identity.updateMatrix();
    mesh.setMatrixAt(i,identity.matrix);mesh.setColorAt(i,new T.Color(color(b,i)));
  });
  mesh.name=name;mesh.frustumCulled=false;
  return mesh;
}
// --- ground: asphalt avenue, crossings, the paved plaza; soot, rubble grit, ember cracks; the wet cooled plaza -------------
function groundMaterial(clock,heat){
  const m=eyeClip(new T.MeshStandardMaterial({color:0xffffff,roughness:.86,metalness:.05}));
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{pzClock:clock,pzHeat:heat});
    shader.vertexShader='varying vec3 pzWorld;\n'+shader.vertexShader.replace('#include <worldpos_vertex>',
      '#include <worldpos_vertex>\npzWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader=`uniform float pzClock,pzHeat;varying vec3 pzWorld;\n`+glsl+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 p=pzWorld.xz;float s=${(820).toFixed(1)}-p.y,ax=abs(p.x);
      vec2 pc=p-vec2(${plaza.x.toFixed(1)},${plaza.z.toFixed(1)});float pr=length(pc);
      bool cross=(s>292.&&s<326.)||(s>808.&&s<884.);
      float zoneA=1.-smoothstep(600.,700.,s),zoneC=smoothstep(1000.,1080.,s);
      vec3 asphalt=vec3(.028,.026,.028)*(.8+.4*pzNoise(p*.35));
      vec3 c=vec3(.045,.042,.040)*(.75+.5*pzNoise(p*.2));
      if(ax<30.||cross)c=asphalt;
      if(!cross&&ax<30.){
        float lane=step(abs(mod(ax,10.)-0.),.18)*step(1.,ax)*step(ax,29.)*step(.5,fract(s/12.));
        float center=step(abs(ax-.45),.14);
        c=mix(c,vec3(.36,.34,.30),lane*.8);c=mix(c,vec3(.60,.32,.03),center*.85);
      }
      if(ax>=30.&&ax<38.&&!cross){vec2 t=fract(vec2(p.x,s)/2.);c=vec3(.075,.07,.065)*(.85+.25*pzNoise(p*.6));c*=1.-.35*(step(.95,t.x)+step(.95,t.y));c=mix(c,vec3(.16,.15,.13),step(abs(ax-30.2),.25));}
      if(cross&&ax<30.){float zebra=step(.5,fract(p.x/3.))*(step(abs(s-296.),3.)+step(abs(s-322.),3.)+step(abs(s-812.),3.)+step(abs(s-880.),3.));c=mix(c,vec3(.30,.29,.26),zebra*.75);}
      if(pr<${plaza.radius.toFixed(1)}){
        float ring=step(.94,fract(pr/8.)),ray=step(.97,fract(atan(pc.y,pc.x)/6.2832*60.));
        c=vec3(.075,.068,.062)*(.8+.35*pzNoise(p*.25));
        c*=1.-.40*max(ring,ray*step(40.,pr));
        c=mix(c,vec3(.17,.14,.11),step(abs(pr-36.),1.2)+step(abs(pr-120.),1.4)+step(abs(pr-232.),1.6));
      }
      // Rubble grit and broken glass at the building feet; soot fans; the wet plaza around the fountain.
      float grit=step(.62,pzNoise(p*1.9))*smoothstep(26.,36.,ax)*(1.-smoothstep(38.,44.,ax))*(1.-zoneC);
      c=mix(c,vec3(.12,.11,.10)*(.7+.6*pzNoise(p*5.)),grit*.7);
      float scorch=smoothstep(.5,.8,pzFbm(p*.018+3.1))*(.6+.4*pzNoise(p*.11));
      c*=1.-(.55+.25*zoneA)*scorch;
      float wet=zoneC*(1.-smoothstep(60.,170.,pr))*(.55+.45*smoothstep(.35,.7,pzFbm(p*.05+9.)));
      c=mix(c,c*.55,wet);
      diffuseColor.rgb=c;
      float pzRoughV=mix(.88,.18,wet);`)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=pzRoughV;')
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      {
        vec2 p=pzWorld.xz;vec2 pc=p-vec2(${plaza.x.toFixed(1)},${plaza.z.toFixed(1)});float pr=length(pc);float s=${(820).toFixed(1)}-p.y;
        float zoneA=1.-smoothstep(600.,700.,s),zoneC=smoothstep(1000.,1080.,s);
        float crack=1.-smoothstep(.0,.035,abs(pzNoise(p*.09)-.5));
        float near=(1.-smoothstep(40.,200.,pr))*pzHeat*zoneC+.25*smoothstep(.62,.9,pzFbm(p*.018+3.1))+.35*zoneA*smoothstep(.55,.85,pzFbm(p*.031+1.7));
        float flick=.75+.25*sin(pzClock*3.+pzNoise(p*.05)*12.);
        totalEmissiveRadiance+=vec3(.95,.28,.05)*crack*near*flick*.9;
        totalEmissiveRadiance+=vec3(.9,.25,.04)*smoothstep(.86,.97,pzFbm(p*.05+pzClock*.02))*(.25+.3*zoneA);
        // Wet plaza: the burning sky and the fires shimmer in the coolant film.
        float wet=zoneC*(1.-smoothstep(60.,170.,pr))*(.55+.45*smoothstep(.35,.7,pzFbm(p*.05+9.)));
        vec3 view=normalize(pzWorld-cameraPosition);
        float fres=pow(1.-abs(view.y),4.);
        float ripple=.8+.2*sin(pzNoise(p*.8)*12.+pzClock*1.5);
        totalEmissiveRadiance+=mix(vec3(.10,.16,.20),vec3(.55,.2,.06),fres)*wet*(.08+.5*fres)*ripple;
      }`);
  };
  m.customProgramCacheKey=()=>'plaza-ground-v3';
  return m;
}
// --- flames: one instanced card set; roof and street fires turn to the eye around Y, facade tongues lie on the wall --------
function flameCards(clock,fog,sites){
  const g=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1,1,1).translate(0,.5,0));
  const at=new Float32Array(sites.length*4),dir=new Float32Array(sites.length*4);
  sites.forEach((f,i)=>{at.set([f.x,f.y,f.z,f.seed??hash(i*1.7)],i*4);dir.set([f.w,f.h,f.face??-9,f.power??1],i*4);});
  g.setAttribute('aAt',new T.InstancedBufferAttribute(at,4));g.setAttribute('aDir',new T.InstancedBufferAttribute(dir,4));
  g.instanceCount=sites.length;
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,side:T.DoubleSide,
    uniforms:{clock,fogDensity:{value:fog.density}},
    vertexShader:`attribute vec4 aAt;attribute vec4 aDir;uniform float clock;varying vec2 vUv;varying float vSeed;varying float vFade;
      void main(){
        vUv=uv;vSeed=aAt.w;
        vec3 c=aAt.xyz;vec3 right;
        if(aDir.z<-8.){vec3 to=cameraPosition-c;to.y=0.;right=normalize(vec3(to.z,0.,-to.x)+1e-5);}
        else right=vec3(cos(aDir.z),0.,-sin(aDir.z));
        float sway=sin(clock*(2.+vSeed*2.)+vSeed*30.)*.12*position.y;
        vec3 p=c+right*(position.x+sway)*aDir.x+vec3(0.,position.y*aDir.y*(.9+.1*sin(clock*3.+vSeed*20.)),0.);
        vec4 eye=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*eye;
        float d=length(eye.xyz);
        vFade=pzNearV(d)*aDir.w*exp(-pow(fogDensity*d*.8,2.));
      }`.replace('void main(){',`uniform float fogDensity;float pzNearV(float d){return d<8.?.3*clamp(d/8.,0.,1.):.3+.7*smoothstep(8.,16.,d);}\nvoid main(){`),
    fragmentShader:glsl+`uniform float clock;varying vec2 vUv;varying float vSeed;varying float vFade;void main(){
      float y=vUv.y,x=(vUv.x-.5)*2.;
      float n=pzFbm(vec2(vUv.x*2.6+vSeed*7.,y*2.1-clock*(1.7+vSeed*.8)));
      float width=mix(.95,.18,y);
      float body=1.-smoothstep(width*.45,width,abs(x+(n-.5)*.7*y));
      float tip=1.-smoothstep(.35+.45*n,1.,y);
      float a=body*tip*smoothstep(0.,.06,y)*(.55+.6*n);
      float h=a*(1.-y*.65);
      vec3 col=mix(vec3(.85,.16,.02),vec3(1.,.5,.1),smoothstep(.15,.55,h));
      col=mix(col,vec3(1.,.9,.62),smoothstep(.55,.95,h));
      gl_FragColor=vec4(col*a*vFade*1.5,1.);
    }`});
  const mesh=new T.Mesh(g,m);mesh.name='plaza-fire-flames-glow';mesh.frustumCulled=false;mesh.renderOrder=4;
  return mesh;
}
// --- smoke and steam: round soft puffs rising in columns (alpha), lit orange at a fire's foot -------------------------------
// MERGE-S11 (VR overdraw, rooftop-view 4.34 screens > 4): each puff is an octagon around its round sprite instead of a
// square (the discard circle is the same, 17% fewer fragments), and a puff whose alpha factor is below `cull` (born or
// dying, or at the eye) collapses in the vertex shader and draws nothing (its brightest texel was under 3% alpha).
function puffCard(){
  const R=.5/Math.cos(Math.PI/8),position=[],uv=[],index=[];
  for(let k=0;k<8;k++){const a=(k+.5)/8*Math.PI*2,x=Math.cos(a)*R,y=Math.sin(a)*R;position.push(x,y,0);uv.push(x+.5,y+.5);}
  for(let k=1;k<7;k++)index.push(0,k,k+1);
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);
  return g;
}
function puffColumns(clock,fog,columns){
  const per=14,n=columns.length*per;
  const g=new T.InstancedBufferGeometry().copy(puffCard());
  const col=new Float32Array(n*4),puff=new Float32Array(n*4);
  columns.forEach((c,ci)=>{for(let k=0;k<per;k++){const i=ci*per+k;col.set([c.x,c.y,c.z,c.h],i*4);puff.set([k/per+hash(ci)*.1,hash(ci*3.3+k),c.r,c.steam?1:0],i*4);}});
  g.setAttribute('aColumn',new T.InstancedBufferAttribute(col,4));g.setAttribute('aPuff',new T.InstancedBufferAttribute(puff,4));
  g.instanceCount=n;
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,toneMapped:false,
    uniforms:{clock,wind:{value:new T.Vector2(.42,-.18)},fogDensity:{value:fog.density},fogColor:{value:fog.color},cull:{value:.05}},
    vertexShader:`attribute vec4 aColumn;attribute vec4 aPuff;uniform float clock;uniform vec2 wind;uniform float fogDensity;uniform float cull;
      varying vec2 vUv;varying float vAlpha;varying float vTint;varying float vT;varying float vSeed;varying float vFog;
      void main(){
        vUv=uv;vTint=aPuff.w;vSeed=aPuff.y;
        float speed=mix(.032,.075,aPuff.w)*(.8+.4*aPuff.y);
        float t=fract(clock*speed+aPuff.x);vT=t;
        vec3 c=aColumn.xyz+vec3(0.,t*aColumn.w,0.);
        c.xz+=wind*t*t*aColumn.w*.55+vec2(sin(aPuff.y*40.+t*3.),cos(aPuff.y*31.+t*2.5))*aPuff.z*.35;
        float r=aPuff.z*(.6+mix(2.6,1.6,aPuff.w)*t);
        vec4 eye=viewMatrix*vec4(c,1.);
        float dc=length(eye.xyz),life=smoothstep(0.,.14,t)*(1.-smoothstep(.55,1.,t));
        bool culled=life*(dc<8.?.3*clamp(dc/8.,0.,1.):.3+.7*smoothstep(8.,16.,dc))<cull;
        float rot=aPuff.y*6.28+t*.8;
        eye.xy+=mat2(cos(rot),-sin(rot),sin(rot),cos(rot))*position.xy*r*2.;
        gl_Position=projectionMatrix*eye;
        float d=length(eye.xyz);
        float near=d<8.?.3*clamp(d/8.,0.,1.):.3+.7*smoothstep(8.,16.,d);
        vAlpha=life*near;
        vFog=1.-exp(-pow(fogDensity*d,2.));
        // The whole card (decided at its centre, the same for all its vertices) moves past the far plane.
        if(culled)gl_Position=vec4(0.,0.,2.,1.);
      }`,
    fragmentShader:glsl+`uniform vec3 fogColor;varying vec2 vUv;varying float vAlpha;varying float vTint;varying float vT;varying float vSeed;varying float vFog;void main(){
      float d=length(vUv-.5)*2.;if(d>1.)discard;
      float n=pzFbm(vUv*2.4+vSeed*13.+vT*1.3);
      float a=(1.-smoothstep(.3,1.,d+(n-.5)*.55))*vAlpha*mix(.6,.34,vTint);
      vec3 smoke=mix(vec3(.62,.22,.06),vec3(.075,.065,.062),smoothstep(.0,.28,vT))*(.75+.45*n);
      smoke+=vec3(.25,.07,.02)*(1.-smoothstep(.0,.5,vT))*(1.-d);
      vec3 steam=vec3(.58,.6,.62)*(.82+.3*n);
      vec3 c=mix(mix(smoke,steam,vTint),fogColor,vFog*.85);
      gl_FragColor=vec4(c,a);
    }`});
  const mesh=new T.Mesh(g,m);mesh.name='plaza-smoke-puffs';mesh.frustumCulled=false;mesh.renderOrder=3;
  return mesh;
}
function embers(clock){
  const count=640,positions=new Float32Array(count*3),seeds=new Float32Array(count);
  for(let i=0;i<count;i++){positions.set([hash(i)*240-120,hash(i+.3)*90,hash(i+.7)*240-120],i*3);seeds[i]=hash(i+1.9);}
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(positions,3));g.setAttribute('seed',new T.BufferAttribute(seeds,1));
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,
    uniforms:{clock,origin:{value:new T.Vector3()},scale:{value:420},heat:{value:1}},
    vertexShader:`uniform float clock,scale,heat;uniform vec3 origin;attribute float seed;varying float glow;
      void main(){
        // Embers ride the hot air up and the wind across (gusting), drifting in small eddies.
        vec3 p=position;float gust=.6+.4*sin(clock*.23+seed*3.);
        p.y+=clock*(1.6+seed*2.6);p.x+=clock*(4.2*gust+seed*1.5)+sin(clock*1.1+seed*30.)*2.2;p.z+=-clock*1.4+cos(clock*.8+seed*20.)*1.8;
        p=mod(p-origin+vec3(120.,20.,120.)*20.,vec3(240.,90.,240.))+origin-vec3(120.,20.,120.);
        vec4 eye=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*eye;
        float d=-eye.z,near=d<8.?.3*clamp(d/8.,0.,1.):.3+.7*smoothstep(8.,16.,d);
        gl_PointSize=clamp(scale*(.3+seed*.55)/max(d,.1),1.,8.);
        glow=(.55+.45*sin(clock*5.+seed*40.))*near*step(seed,.25+.75*heat);
      }`,
    fragmentShader:`varying float glow;void main(){vec2 c=gl_PointCoord-.5;float d=dot(c,c);if(d>.25||glow<=0.)discard;
      gl_FragColor=vec4(vec3(1.,.5,.13)*glow*(1.-d*4.),1.);}`});
  const points=new T.Points(g,m);points.name='plaza-ember-motes';points.frustumCulled=false;
  return points;
}
function skyline(clock){
  // The whole sky: smoke-dark zenith, the burning horizon glow, two far skyline layers with fire points (beyond the limits).
  const m=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,toneMapped:false,uniforms:{clock},
    vertexShader:`varying vec3 vDir;void main(){vDir=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:glsl+`uniform float clock;varying vec3 vDir;void main(){
      float a=atan(vDir.z,vDir.x),h=vDir.y;
      vec3 zenith=vec3(.035,.026,.028),mid=vec3(.11,.055,.045),low=vec3(.46,.16,.06);
      vec3 c=mix(low,mid,smoothstep(0.,.10,h));c=mix(c,zenith,smoothstep(.10,.55,h));
      float smoke=pzFbm(vec2(a*3.,h*6.-clock*.01));
      c=mix(c,c*.4,smoothstep(.32,.8,smoke)*smoothstep(.02,.25,h));
      // Far smoke plumes leaning with the wind over the skyline.
      float plume=smoothstep(.62,.9,pzNoise(vec2(a*7.+h*2.5,h*1.5-clock*.004)))*smoothstep(.0,.06,h)*(1.-smoothstep(.12,.45,h));
      c=mix(c,vec3(.04,.032,.03),plume*.75);
      float far=.035+.03*pzNoise(vec2(a*18.,1.))+.025*step(.66,pzNoise(vec2(a*52.,3.)));
      float near=.02+.04*pzNoise(vec2(a*9.,5.))*step(.45,pzNoise(vec2(a*27.,9.)));
      if(h<far)c=mix(vec3(.10,.05,.04),vec3(.22,.08,.04),pzNoise(vec2(a*90.,h*200.))*.6);
      if(h<near)c=vec3(.025,.02,.02)+vec3(1.,.32,.05)*step(.82,pzHash(floor(vec2(a*420.,h*900.))))*.7;
      c+=vec3(.75,.22,.04)*exp(-max(h,0.)*24.)*(.55+.45*sin(clock*.5+a*2.));
      if(h<0.)c=vec3(.03,.024,.022);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`});
  const mesh=new T.Mesh(new T.SphereGeometry(1500,48,24),m);
  mesh.name='plaza-skyline-panorama';mesh.renderOrder=-5;mesh.frustumCulled=false;
  return mesh;
}
function waterfalls(clock){
  // Coolant spilling over the two upper drums (원안 '냉각 분수대'): scrolling additive sheets.
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,side:T.DoubleSide,uniforms:{clock},
    vertexShader:`varying vec2 vUv;varying float vD;void main(){vUv=uv;vec4 eye=modelViewMatrix*instanceMatrix*vec4(position,1.);vD=length(eye.xyz);gl_Position=projectionMatrix*eye;}`,
    fragmentShader:glsl+`uniform float clock;varying vec2 vUv;varying float vD;void main(){
      float n=pzNoise(vec2(vUv.x*90.,vUv.y*3.+clock*2.6));
      float a=(.25+.75*smoothstep(.45,.9,n))*(1.-vUv.y*.0)*smoothstep(0.,.25,vUv.y)*pzNear(vD);
      gl_FragColor=vec4(vec3(.45,.75,.9)*a*.32,1.);}`});
  const mesh=new T.InstancedMesh(new T.CylinderGeometry(1,1.04,1,72,1,true).translate(0,.5,0),m,2);
  fountain.slice(1).forEach((d,i)=>{identity.position.set(d.x,i===0?2.6:6.4,d.z);identity.scale.set(d.r+.15,d.h-(i===0?2.6:6.4),d.r+.15);
    identity.rotation.set(0,0,0);identity.updateMatrix();mesh.setMatrixAt(i,identity.matrix);});
  mesh.name='plaza-fountain-water-fall';mesh.frustumCulled=false;
  return mesh;
}
// --- raid cues: additive world cards --------------------------------------------------------------------------
function glowMaterial(color,opacity=.6,side=T.DoubleSide){
  return new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending,side,toneMapped:false});
}
function waveRing(){
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,side:T.DoubleSide,
    uniforms:{clock:{value:0},fade:{value:1}},
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:glsl+`uniform float clock,fade;varying vec2 vUv;void main(){
      float n=pzNoise(vec2(vUv.x*80.,vUv.y*3.-clock*4.));
      float a=(1.-vUv.y)*(.55+.45*n)*fade;
      gl_FragColor=vec4(mix(vec3(1.,.55,.12),vec3(1.,.16,.06),vUv.y)*a,a);}`});
  const mesh=new T.Mesh(new T.CylinderGeometry(1,1,1,96,1,true).translate(0,.5,0),m);
  mesh.name='plaza-fx-wave-glow';mesh.visible=false;mesh.frustumCulled=false;
  return mesh;
}
function fireSheet(){
  // The rotating beam: a vertical sheet of fire from the head down to the floor, out to the beam reach.
  const g=new T.PlaneGeometry(1,1,24,1).translate(.5,.5,0);
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,side:T.DoubleSide,
    uniforms:{clock:{value:0},power:{value:1}},
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:glsl+`uniform float clock,power;varying vec2 vUv;void main(){
      float n=pzFbm(vec2(vUv.x*12.-clock*3.,vUv.y*4.+clock));
      float a=power*(.35+.65*n)*(1.-smoothstep(.75,1.,vUv.x))*smoothstep(0.,.05,vUv.x);
      vec3 c=mix(vec3(1.,.82,.45),vec3(1.,.2,.05),vUv.x*.7+(1.-vUv.y)*.3);
      gl_FragColor=vec4(c*a,a);}`});
  const mesh=new T.Mesh(g,m);mesh.name='plaza-fx-beam';mesh.visible=false;mesh.frustumCulled=false;
  return mesh;
}
function orbs(name,count,color,opacity){
  const mesh=new T.InstancedMesh(new T.SphereGeometry(1,14,10),glowMaterial(color,opacity,T.FrontSide),count);
  mesh.name=name;mesh.count=0;mesh.frustumCulled=false;
  return mesh;
}
function rings(name,count,color,opacity){
  const mesh=new T.InstancedMesh(new T.TorusGeometry(1,.05,6,48).rotateX(Math.PI/2),glowMaterial(color,opacity),count);
  mesh.name=name;mesh.count=0;mesh.frustumCulled=false;
  return mesh;
}
function columns(name,count,color,opacity){
  const mesh=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,16,1,true).translate(0,.5,0),glowMaterial(color,opacity),count);
  mesh.name=name;mesh.count=0;mesh.frustumCulled=false;
  return mesh;
}
// S10-POLISH: the METR close-up (assets/keyart/stage10-metr.png, shipped as the chapter's closeupArt) is the engraving
// plate the scan reveals on the wreck: cropped to the engraved band, it lights on the burnt armour (no HUD element).
function metrPlate(art){
  const mesh=new T.Mesh(new T.PlaneGeometry(22,3.62),new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0,
    depthWrite:false,toneMapped:false,side:T.DoubleSide}));
  mesh.name='plaza-fx-metr-emissive';mesh.visible=false;
  const fallback=()=>{
    const c=typeof document!=='undefined'?document.createElement('canvas'):null,x=c?.getContext('2d');
    if(!x)return;
    c.width=1024;c.height=170;x.font='600 92px "Barlow C",system-ui,sans-serif';x.textAlign='center';x.textBaseline='middle';
    x.shadowColor='rgba(120,240,220,.9)';x.shadowBlur=24;x.fillStyle='#d8fff6';x.fillText('[METR — AUDIT UNIT C-01]',512,85);
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;mesh.material.map=t;mesh.material.blending=T.AdditiveBlending;mesh.material.needsUpdate=true;
  };
  if(art&&typeof document!=='undefined'){
    new T.TextureLoader().load(art,t=>{
      t.colorSpace=T.SRGBColorSpace;t.repeat.set(.823,.24);t.offset.set(.0885,.4167);
      mesh.material.map=t;mesh.material.needsUpdate=true;
    },undefined,fallback);
  }else fallback();
  return mesh;
}
// MERGE-S10P: where the METR plate reads. The hull is stage.cameraWalls (the wreck's leg and body slices, c01-hull.mjs):
// from over the wreck toward the pilot, the first spot whose sight lines (centre and both ends) clear every slice.
const METR_WIDTH=22,metrA={x:0,y:0,z:0},metrB={x:0,y:0,z:0};
function sightBlocked(walls,eye,p){
  for(const w of walls){
    const s=Math.sin(w.yaw),c=Math.cos(w.yaw);
    for(const [q,o] of [[eye,metrA],[p,metrB]]){const x=q.x-w.x,z=q.z-w.z;o.x=w.x+x*c-z*s;o.y=q.y;o.z=w.z+x*s+z*c;}
    const t=boxEntry(metrA,metrB,w,.4);
    if(t>0&&t<1)return true;
  }
  return false;
}
export function metrSpot(run,wreck,a){
  const eye={x:a.x,y:a.y+(run.frame?.sightHeight??a.center),z:a.z},walls=run.stage?.cameraWalls??[];
  let dx=wreck.x-eye.x,dz=wreck.z-eye.z;const dist=Math.hypot(dx,dz)||1;dx/=dist;dz/=dist;
  let spot=null;
  for(const f of [1,.82,.68,.55,.44,.34,.26,.18]){
    const d=Math.max(16,dist*f),scale=Math.max(.6,Math.min(1.35,.9*d/METR_WIDTH)),half=METR_WIDTH*scale*.42;
    const p={x:eye.x+dx*d,y:eye.y+Math.max(3,Math.min(14,d*.18)),z:eye.z+dz*d,scale,eye};
    spot=p;
    const ends=[{x:p.x-dz*half,y:p.y,z:p.z+dx*half},{x:p.x+dz*half,y:p.y,z:p.z-dx*half}];
    if(![p,...ends].some(q=>sightBlocked(walls,eye,q)))break;
    if(d<=16)break;
  }
  return spot;
}
export function attachPlaza(root,stage){
  const group=new T.Group();group.name='alpha7-data-town';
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
  const clock={value:0},heat={value:0};
  const facade=facadeMaterial(clock);
  const towersMesh=massingMesh(facade);
  // Rooftop plant (fans, duct housings) and water tanks; burnt cars, rubble, pods, carriers and barricades in the street.
  const plant=plantMesh('plaza-roof-plant',roofPlant,new T.BoxGeometry(1,1,1).translate(0,.5,0),plantMaterial(clock,'plant'),(b,i)=>[0x8a8f8c,0x6f7471,0x9b958a][i%3]);
  const tanks=plantMesh('plaza-roof-tanks',roofTanks,new T.CylinderGeometry(1,1,1,16).translate(0,.5,0),plantMaterial(clock,'tank'),(b,i)=>[0x6a5d50,0x7b7a74][i%2]);
  const streetRows=[...streetWrecks,...evacPods,...wrecks,...barricades];
  const props=plantMesh('plaza-props',streetRows,new T.BoxGeometry(1,1,1).translate(0,.5,0),plantMaterial(clock,'wreck'),
    b=>b.kind==='pod'?0x3a3936:b.kind==='carrier'?0x33312e:b.kind==='car'?0x2a2522:b.kind==='rubble'?0x4a4540:0x5a5040);
  // Pods keep their clean ivory shells (Sonnet's shield line), the rest is charred.
  streetRows.forEach((b,i)=>{if(b.kind==='pod')props.setColorAt(i,new T.Color(0xd8d6cf));});
  // Ground: one plane under the whole town; the avenue, crossings and the paved plaza are drawn in the shader.
  const ground=new T.Mesh(new T.PlaneGeometry(760,1760,1,1).rotateX(-Math.PI/2).translate(0,0,point(800).z),groundMaterial(clock,heat));
  ground.name='plaza-ground';
  // The cooling fountain: three stone drums, water in the basin and spilling over the drums (원안 '중앙 대형 분수대').
  const stone=eyeClip(new T.MeshStandardMaterial({color:0x8d8378,roughness:.62,metalness:.08,emissive:0x1a0802}));
  const drums=fountain.map((d,i)=>{const mesh=new T.Mesh(new T.CylinderGeometry(d.r,d.r,d.h,48).translate(0,d.h/2,0),stone);
    mesh.position.set(d.x,0,d.z);mesh.name='plaza-fountain-'+i;return mesh;});
  const water=new T.Mesh(new T.RingGeometry(17.4,29.4,64).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0x5fd3ff,transparent:true,opacity:.24,
    depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
  water.position.set(plaza.x,2.65,plaza.z);water.name='plaza-fountain-water';
  const falls=waterfalls(clock);
  // Fires and smoke from the layout: roof fires on burning crowns, tongues on the burning faces, burning wrecks and rubble,
  // ground fires along the avenue; black smoke over the hottest roofs, far plumes past the limits, steam in the plaza.
  const flames=[],smokeCols=[],smokeCount={};
  const lots=[...towers,...rim,...highRises];
  const ranked=lots.map(lot=>({lot,heat:burnOf(lot)*zoneHeat[zoneOf(station(lot.z))]})).sort((p,q)=>q.heat-p.heat);
  for(const [k,{lot,heat:h}] of ranked.entries()){
    const li=lotIndex.get(lot.id),crowns=massings.filter(m=>m.lot===lot.id&&m.h===(lot.ruin?lot.h:lot.h));
    if(h<.3||!crowns.length)continue;
    const fires=lot.ruin?2:1+Math.floor(h*2.2);
    for(let f=0;f<fires;f++){
      const c=crowns[f%crowns.length],sx=(hash(li*5.1+f)-.5)*c.w*.7,sz=(hash(li*6.3+f)-.5)*c.d*.7;
      flames.push({x:c.x+sx,y:c.h-.4,z:c.z+sz,w:5+h*9*hash(li+f*1.3)+3,h:7+h*14*hash(li*2.2+f),power:.8+.4*h});
    }
    // Tongues on the face toward the avenue (A, B) or the plaza (C), at the burning floors.
    if(!lot.ruin&&h>.4){
      const toward=station(lot.z)<1050?{x:-Math.sign(lot.x),z:0}:{x:Math.sign(plaza.x-lot.x)*(Math.abs(plaza.x-lot.x)>Math.abs(plaza.z-lot.z)?1:0),z:Math.sign(plaza.z-lot.z)*(Math.abs(plaza.z-lot.z)>=Math.abs(plaza.x-lot.x)?1:0)};
      const yaw=Math.atan2(-toward.x,-toward.z);
      for(let f=0;f<1+Math.floor(h*2.5);f++){
        const y=lot.h*(1-.18*burnOf(lot))-lot.h*(.1+.45*hash(li*3.7+f));
        const along=(hash(li*9.1+f)-.5)*(toward.x?lot.d:lot.w)*.75;
        flames.push({x:lot.x+toward.x*(lot.w/2+.4)+(toward.z?along:0),y:Math.max(4,y),z:lot.z+toward.z*(lot.d/2+.4)+(toward.x?along:0),
          w:5+6*hash(li+f*7.1),h:8+9*hash(li*1.9+f),face:yaw,power:.9});
      }
    }
    // Smoke quotas per zone so the plaza rim smokes too: A 18, B 8, C 10 columns.
    const zone=zoneOf(station(lot.z)),quota={A:18,B:8,C:10}[zone];
    if((smokeCount[zone]??0)<quota&&(k%2===0||zone==='C')){smokeCount[zone]=(smokeCount[zone]??0)+1;smokeCols.push({x:lot.x,y:lot.h+2,z:lot.z,h:120+lot.h*.8,r:7+Math.max(lot.w,lot.d)*.18});}
  }
  streetWrecks.forEach((b,i)=>{
    if(hash(i*4.4)<(b.kind==='car'?.75:.45))flames.push({x:b.x,y:b.h*.6,z:b.z,w:b.kind==='car'?4:3.2,h:b.kind==='car'?5.5:3.6,power:1});
    if(b.kind==='car'&&i%3===0)smokeCols.push({x:b.x,y:b.h,z:b.z,h:70,r:3.5});
  });
  wrecks.forEach((b,i)=>{flames.push({x:b.x,y:b.h*.7,z:b.z,w:4.5,h:6,power:.85});if(i%2===0)smokeCols.push({x:b.x,y:b.h,z:b.z,h:80,r:4.5});});
  barricades.forEach((b,i)=>{if(i>=2)flames.push({x:b.x+(i%2?-3:3),y:0,z:b.z+2.5,w:3,h:3.5,power:.8});});
  for(let k=0;k<22;k++){
    const s=40+k*27+hash(k*2.7)*14,x=(hash(k*3.9)<.5?-1:1)*(28+hash(k*1.3)*8),p=point(s,x);
    flames.push({x:p.x,y:0,z:p.z,w:3+hash(k)*4,h:2.5+hash(k*5.1)*3,power:.9});
  }
  // Far plumes beyond the flight limits keep the horizon burning; the plaza steams (fountain ring and coolant vents).
  for(let k=0;k<8;k++){const s=80+k*190,p=point(s,(k%2?-1:1)*(320+hash(k*8.1)*70));smokeCols.push({x:p.x,y:20,z:p.z,h:260,r:26});}
  for(let k=0;k<6;k++){const a=k/6*Math.PI*2+.3;smokeCols.push({x:plaza.x+Math.sin(a)*24,y:2.6,z:plaza.z+Math.cos(a)*24,h:46,r:5,steam:true});}
  for(let k=0;k<5;k++){const a=k/5*Math.PI*2+1.1,r=118+hash(k*2.2)*40;smokeCols.push({x:plaza.x+Math.sin(a)*r,y:0,z:plaza.z+Math.cos(a)*r,h:38,r:4,steam:true});}
  const fire=flameCards(clock,fog,flames);
  const smoke=puffColumns(clock,fog,smokeCols);
  const sky=skyline(clock);
  const sparks=embers(clock);
  // Sonnet's amber shield over the pod line until she joins (원안 '피난 포드를 방패로').
  const shield=new T.Mesh(new T.PlaneGeometry(34,9,1,1),glowMaterial(ink.amber,.22));
  shield.position.set(sonnetPost.x,4.6,sonnetPost.z+7);shield.name='plaza-fx-shield-holo';
  // Raid cues.
  const wave=waveRing(),sheet=fireSheet(),tellSheet=fireSheet();tellSheet.name='plaza-fx-beam-tell';
  // Flat floor bands so the wave and the beam read from above too (edge-on walls vanish from altitude).
  const waveFloor=new T.Mesh(new T.RingGeometry(.9,1,128).rotateX(-Math.PI/2),glowMaterial(0xff5a14,.75));
  waveFloor.name='plaza-fx-wave-floor-glow';waveFloor.visible=false;waveFloor.frustumCulled=false;
  const beamFloor=new T.Mesh(new T.PlaneGeometry(1,1).translate(.5,0,0).rotateX(-Math.PI/2),glowMaterial(0xff4a10,.6));
  beamFloor.name='plaza-fx-beam-floor-glow';beamFloor.visible=false;beamFloor.frustumCulled=false;
  // The sheet's top edge as a flat ribbon: seen edge-on (the sweep coming at the pilot) the wall still reads.
  const beamTop=new T.Mesh(new T.PlaneGeometry(1,1).translate(.5,0,0).rotateX(-Math.PI/2),glowMaterial(0xffb066,.7));
  beamTop.name='plaza-fx-beam-top-glow';beamTop.visible=false;beamTop.frustumCulled=false;
  const jointGlow=orbs('plaza-fx-joint-glow',8,0xff7a2a,.45),coreGlow=orbs('plaza-fx-core-glow',2,0xffc06a,.6);
  const markRings=rings('plaza-fx-mark-marker',4,ink.sapphire,.85),markBeams=columns('plaza-fx-mark-beam',4,ink.sapphire,.20);
  const gemBeam=columns('plaza-fx-gem-beam',2,0x7fb6ff,.55),stormDome=orbs('plaza-fx-storm-glow',1,0xff5a1f,.18);
  const breakSparks=orbs('plaza-fx-break-sparks',24,0xffb35c,.7);
  const metr=metrPlate(stage.closeupArt);
  group.add(sky,ground,towersMesh,plant,tanks,props,...drums,water,falls,fire,smoke,sparks,shield,wave,waveFloor,beamFloor,beamTop,sheet,tellSheet,
    jointGlow,coreGlow,markRings,markBeams,gemBeam,stormDome,breakSparks,metr);
  let c01=null,preparing=null,closed=false,wreck=null;
  const dormant={x:c01Start.x,y:0,z:c01Start.z,yaw:0,hp:1,departed:false,center:30};
  const breaks=new Map();
  const put=(mesh,i,x,y,z,sx,sy=sx,sz=sx)=>{identity.position.set(x,y,z);identity.rotation.set(0,0,0);identity.scale.set(sx,sy,sz);identity.updateMatrix();mesh.setMatrixAt(i,identity.matrix);};
  return {
    prepare(renderer){
      return preparing??=(async()=>{
        const model=await loadIncinerator({scale:c01Scale});
        if(closed){model.dispose();return;}
        c01=model;c01.group.rotation.order='YXZ';group.add(c01.group);c01.prepare(renderer);
      })();
    },
    update(run){
      claimScene();
      const t=run.combatComplete?run.flightTime??run.time:run.time,a=run.actor,s=station(a.z),p=run.plaza;
      clock.value=t;
      sky.position.set(a.x,0,a.z);
      sparks.material.uniforms.origin.value.set(a.x,a.y,a.z);
      sparks.material.uniforms.heat.value=zoneHeat[zoneOf(s)];
      const u=run.units.find(v=>v.id===c01Id);
      const live=u&&u.hp>0&&!u.departed;
      heat.value=live?(u.hatchOpen?1:.45):p?.duelAt!=null?.2:.12;
      shield.visible=!run.zones.has('plaza-allies');
      if(shield.visible)shield.material.opacity=.16+.06*Math.sin(t*3.1);
      // C-01: dormant at the fountain until the raid, then the live body; after the defeat, the collapsed wreck.
      if(c01){
        if(u&&u.hp<=0&&!wreck)wreck={x:u.x,z:u.z,yaw:u.yaw,at:t};
        const body=live?u:wreck?{...dormant,x:wreck.x,z:wreck.z,yaw:wreck.yaw}:dormant;
        const broken=new Set(c01Giant.parts.filter(q=>q.leg&&(run.units.find(v=>v.id===q.id)?.giantBroken||wreck)).map(q=>q.leg));
        const front=['L1','R1'].filter(l=>broken.has(l)).length+(wreck?2:0);
        const collapse=wreck?Math.min(1,(t-wreck.at)/2.2):0;
        c01.update(body,run,null,null,{
          ground:()=>0,walking:live&&Math.abs((u.gait??0)-(c01.lastGait??0))>1e-4,limp:broken,
          crouch:live?u.crouch??0:wreck?13+9*collapse:0,pitch:front*.07+collapse*.16,range:[260,300],
          heat:live?(u.hatchOpen?.35:0):wreck?.35*Math.max(0,1-collapse):0,
          ignition:live&&u.raidStorm?Math.min(1,(t-u.raidStorm.start)/raid.storm.charge):live&&u.raidAttack?.kind==='beam'&&t<u.raidAttack.at?.8:0,
        });
        c01.lastGait=u?.gait??0;
      }
      // Joints: heat glow on live joints, sapphire mark (ring + orbital column), a spark burst when one breaks.
      jointGlow.count=coreGlow.count=markRings.count=markBeams.count=gemBeam.count=breakSparks.count=stormDome.count=0;
      if(live){
        for(const q of c01Giant.parts){
          const v=run.units.find(w=>w.id===q.id);if(!v)continue;
          const pos={x:v.x,y:v.y+v.center,z:v.z};
          if(v.giantBroken&&!breaks.has(v.id))breaks.set(v.id,{t,pos});
          if(q.kind==='joint'&&v.hp>0){
            put(jointGlow,jointGlow.count++,pos.x,pos.y,pos.z,2.6+.4*Math.sin(t*5+q.at[0]));
            if(v.markedUntil>t){
              const pulse=1+.12*Math.sin(t*6);
              put(markRings,markRings.count++,pos.x,pos.y,pos.z,q.radius*1.25*pulse);
              put(markBeams,markBeams.count++,pos.x,pos.y,pos.z,1.4,170-pos.y,1.4);
            }
          }
          if(q.kind==='core'&&!v.untargetable)put(coreGlow,coreGlow.count++,pos.x,pos.y,pos.z,4.2+.8*Math.sin(t*7));
        }
        if(u.raidStorm){
          const core=run.units.find(w=>w.id==='raid-c01-core'),k=Math.min(1,(t-u.raidStorm.start)/raid.storm.charge);
          if(core)put(stormDome,stormDome.count++,core.x,core.y+core.center,core.z,6+k*22);
          const gem=run.units.find(w=>w.id===gemId);
          if(gem&&gem.hp>0&&!gem.departing&&core){
            const from=new T.Vector3(gem.x,gem.y+gem.center,gem.z),to=new T.Vector3(core.x,core.y+core.center,core.z);
            identity.position.copy(from);identity.lookAt(to);identity.rotateX(Math.PI/2);identity.scale.set(.7,from.distanceTo(to),.7);identity.updateMatrix();
            gemBeam.setMatrixAt(gemBeam.count++,identity.matrix);
          }
        }
      }
      for(const [id,b] of breaks){
        const age=t-b.t;if(age>2.4){breaks.delete(id);continue;}
        for(let k=0;k<6&&breakSparks.count<24;k++){
          const ang=k*1.05+hash(k+b.t)*2,r=age*14;
          put(breakSparks,breakSparks.count++,b.pos.x+Math.cos(ang)*r,b.pos.y+age*6-age*age*5,b.pos.z+Math.sin(ang)*r,.8*(1-age/2.4));
        }
      }
      for(const m of [jointGlow,coreGlow,markRings,markBeams,gemBeam,breakSparks,stormDome])m.instanceMatrix.needsUpdate=true;
      // Attacks: floor wave ring, the beam sheet (thin red tell first), the storm.
      const attack=live?u.raidAttack:null;
      wave.visible=attack?.kind==='wave'&&attack.radius!=null;
      if(wave.visible){
        wave.position.set(u.x,0,u.z);wave.scale.set(attack.radius,raid.wave.height+1.2,attack.radius);
        wave.material.uniforms.clock.value=t;wave.material.uniforms.fade.value=1-Math.min(1,attack.radius/raid.wave.reach)*.6;
      }
      waveFloor.visible=wave.visible||attack?.kind==='wave'&&t<attack.at;
      if(waveFloor.visible){
        // The tell: a pulsing ring at the feet; then the band rides the wave front.
        const r0=wave.visible?attack.radius:12+8*Math.sin(t*14);
        waveFloor.position.set(u.x,.25,u.z);waveFloor.scale.set(r0+3,1,r0+3);
        waveFloor.material.opacity=wave.visible?.8:.35+.25*Math.sin(t*18);
      }
      sheet.visible=attack?.kind==='beam'&&t>=attack.at;
      tellSheet.visible=attack?.kind==='beam'&&t<attack.at;
      if(sheet.visible||tellSheet.visible){
        const head=attack.head??anchorWorld(c01Giant,u,[0,21.6,21.6],(u.crouch??0)*.9);
        const mesh=sheet.visible?sheet:tellSheet,yaw=sheet.visible?attack.angle:attack.from;
        mesh.position.set(head.x,0,head.z);mesh.rotation.set(0,Math.PI/2-yaw,0);
        mesh.scale.set(raid.beam.reach,head.y+4,1);
        mesh.material.uniforms.clock.value=t;mesh.material.uniforms.power.value=sheet.visible?1:.18+.1*Math.sin(t*20);
        beamFloor.visible=true;beamFloor.position.set(head.x,.3,head.z);beamFloor.rotation.set(0,Math.PI/2-yaw,0);
        beamFloor.scale.set(raid.beam.reach,1,sheet.visible?8:2.4);beamFloor.material.opacity=sheet.visible?.75:.4;
        beamTop.visible=sheet.visible;
        if(beamTop.visible){beamTop.position.set(head.x,head.y+4,head.z);beamTop.rotation.set(0,Math.PI/2-yaw,0);beamTop.scale.set(raid.beam.reach,1,7);}
      }else beamFloor.visible=beamTop.visible=false;
      // The wreck scan: the METR engraving plate lights on the burnt armour after the scan.
      metr.visible=Boolean(wreck&&run.zones.has('plaza-scanned'));
      if(metr.visible){
        // MERGE-S10P: over the wreck's centre the plate sat behind the collapsed hull. It now floats on the pilot's side
        // of the wreck, where the sight lines from the cockpit eye to its centre and both ends clear the hull, a little
        // over the eye line and sized to the reading distance, turned to the pilot.
        const spot=metrSpot(run,wreck,a);
        metr.position.set(spot.x,spot.y,spot.z);metr.rotation.set(0,Math.atan2(spot.eye.x-spot.x,spot.eye.z-spot.z),0);metr.scale.setScalar(spot.scale);
        metr.material.opacity=Math.min(1,(t-(p?.scanAt??t))*1.5+.3);
      }
      if(p&&run.zones.has('plaza-scanned'))p.scanAt??=t;
    },
    dispose(){
      closed=true;
      c01?.dispose();
      group.traverse(o=>{if(o.isMesh||o.isPoints){o.geometry?.dispose();for(const m of [o.material].flat())m?.dispose?.();}});
      group.removeFromParent();
      if(scene?.fog===fog)scene.fog=priorFog??null;
    },
  };
}
