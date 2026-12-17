// S12-A chapter 12 field: the snow sniper canyon, the white tri-wing relay hall (glass walls, server pillars, jammer
// masts), the faceted observation dome, the sealed floor panel and the gray LOGOUT monolith.
// S12-POLISH (key art): an evening sky with pink horizon, cloud streaks and painted snow ranges all round (one sky
// function shared by the sky dome, the dome glass and the wet floor reflections); faceted basalt cliffs with columnar
// joints and snow ledges, snow pines at the cliff feet, an ice stream down the canyon floor and blue snow shade by the
// walls; the relay hall's dark rack banks with blinking LEDs, antennas, amber warning beacons, tri-wing holograms and
// data panels; the dome as a glass shell (metal mullions, braces, cracked panes, snow piled against the base, oculus
// light rings) over a wet floor that mirrors it; the monolith as the key art's round-cornered stone slab with the power
// key, frost and snow. No dynamic lights (emissive / additive only), no full-screen post effect, round particles only,
// every effect fades to <= 0.3 within 8 m of the eye. New HUD: none.
// Every solid is drawn from the layout numbers (hub-layout.mjs): blocks are boxes, pillars, pines and the dome are the
// drawn meshes the collider extractor reads. The dome glass is opaque paint (the sky function along the view ray), so
// the shell stays the picture of its colliders and adds no transparent overdraw.
// The blackout ceasefire dims the scene lights, the shared field light, the fog and every emitter here (X-1: the camera
// stays the pilot's); the evening outside (sky, the glass and its reflections) keeps 60 % of its light, so the dark
// hall stands against it. The HUD goes out (stage hudOff) and the score falls silent (stage musicCue).
import * as T from 'three';
import {mergeGeometries} from '../vendor/three-addons/utils/BufferGeometryUtils.js';
import {fieldLight} from '../render/environment-light.mjs';
import {sniperLineEnd,sniperLineStyle} from '../render/turret-warnings.mjs';
import {center} from '../engine/space.mjs';
import {exaoneId,perchId,snipeId} from './hub-combat.mjs';
import {prepareExaoneKit} from './exaone-kit.mjs';
import {cliffs,corridors,dome,doors,drum,facade,floorY,groundAt,hub,jammers,monolith,outside,perch,pillars,pines,point,racks,
  servers,shell,station} from './hub-layout.mjs';

const F=floorY;
const identity=new T.Object3D();
const hash=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
const f1=v=>Number(v).toFixed(2);
function eyeClip(material){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace(/void main\s*\(\s*\)\s*\{/,'$&\nif(gl_FragCoord.w>1.)discard;\n');
  };
  material.customProgramCacheKey=()=>key+'-hub-eye';
  return material;
}
// --- shared GLSL: noise, the evening sky (with the painted snow ranges), the dome frame pattern ------------------------
const noiseGlsl=`
float hbHash(vec2 p){p=mod(p,289.);vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float hbNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hbHash(i),hbHash(i+vec2(1,0)),f.x),mix(hbHash(i+vec2(0,1)),hbHash(i+vec2(1,1)),f.x),f.y);}
float hbFbm(vec2 p){return hbNoise(p)*.55+hbNoise(p*2.13+7.)*.3+hbNoise(p*4.7+3.)*.15;}
`;
function skyGlsl(sun){
  const s=new T.Vector3(...sun).normalize();
  return `
const vec3 hbSun=vec3(${f1(s.x)},${f1(s.y)},${f1(s.z)});
vec3 hbLin(vec3 c){return c*c*(c*.3+.7);}
float hbRidge(vec2 p){float n=0.,a=.55;for(int i=0;i<3;i++){float v=1.-abs(hbNoise(p)*2.-1.);n+=v*v*a;p=p*2.07+vec2(5.3,1.7);a*=.5;}return n;}
// One painted range: rock and snow streaks, the sun side warm pink, the shade side cool blue, haze at the feet.
vec3 hbRange(vec3 c,float h,float az,float toward,vec2 seed,float scale,float base,float amp,vec3 rock,float haze,vec3 hor){
  vec2 ring=vec2(sin(az),cos(az));float r=hbRidge(ring*scale+seed);float top=base+amp*r*r;
  if(h>top+.004||h<-.03)return c;
  float t=clamp((top-h)/max(top,.002),0.,1.);
  // Light and shade run in diagonal gullies down from the crests (no vertical walls); the sun side is warmer.
  float g=hbNoise(vec2(az*34.+h*95.,h*30.+seed.x))*.65+hbNoise(vec2(az*80.-h*160.,h*70.))*.35;
  float lit=clamp(.3+1.1*(g-.5)+.45*toward+.25*(1.-t),0.,1.);
  float streak=hbNoise(vec2(az*55.+h*60.,h*150.))*.65+hbNoise(vec2(az*140.,h*360.))*.35;
  float snow=smoothstep(.36,.56,streak+(1.-t)*.45-.12+.3*r);
  vec3 sn=mix(hbLin(vec3(.68,.73,.88)),hbLin(vec3(1.,.88,.89)),lit);
  vec3 m=mix(rock*(.75+.5*lit),sn,snow);
  m=mix(m,hor,clamp(haze+.42*t*t,0.,.9));
  return mix(c,m,1.-smoothstep(top-.0015,top+.0015,h));
}
vec3 hbSkyColor(vec3 d){
  float h=d.y;
  vec3 zen=hbLin(vec3(.33,.39,.56)),mid=hbLin(vec3(.66,.63,.79)),hor=hbLin(vec3(.97,.78,.82));
  vec2 sh=normalize(hbSun.xz);float az=atan(d.x,d.z),saz=atan(sh.x,sh.y);
  float toward=max(0.,dot(normalize(d.xz+vec2(1e-5)),sh));
  vec3 c=mix(hor,mid,smoothstep(.0,.24,h));c=mix(c,zen,smoothstep(.2,.85,h));
  c+=hbLin(vec3(1.,.76,.6))*pow(toward,7.)*(1.-smoothstep(-.03,.32,h))*.6;
  if(h>.02){
    vec2 cp=d.xz/(h+.2);
    float cl=hbNoise(cp*1.15+vec2(3.1,.7))*.62+hbNoise(cp*vec2(2.7,5.4)+1.3)*.38;
    float band=smoothstep(.5,.78,cl)*smoothstep(.03,.17,h)*(1.-smoothstep(.42,.78,h));
    vec3 cc=mix(hbLin(vec3(.58,.56,.71)),hbLin(vec3(1.,.83,.85)),.3+.7*pow(toward,1.6));
    c=mix(c,cc,band*.72);
  }else{
    // Below the horizon: the snow plain fading to cool shade (seen over the cliffs and through the dome glass).
    vec3 plain=mix(hbLin(vec3(.94,.92,.97)),hbLin(vec3(.66,.68,.8)),smoothstep(0.,-.45,h));
    c=mix(hor,plain,smoothstep(.0,-.05,h));
  }
  if(h<.17){
    c=hbRange(c,h,az,toward,vec2(11.,3.),2.4,.02,.2,hbLin(vec3(.46,.48,.58)),.36,hor);
    c=hbRange(c,h,az,toward,vec2(2.,17.),3.6,.0,.12,hbLin(vec3(.36,.4,.5)),.16,hor);
  }
  return c;
}
`;
}
const domeGlsl=`
const vec2 hbDomeC=vec2(${f1(dome.x)},${f1(dome.z)});
const float hbDrumTop=${f1(dome.drum)},hbFloorY=${f1(F)};
// The dome shell's frame: 36 mullions (every third a wide rib), one transom across the 34 m drum, 12 m rings on the
// vault whose panes are braced into triangles (alternating). Line widths are filtered by their screen size (no
// shimmer in the headset).
float hbDomeFrame(vec3 p,out vec2 cell,out vec2 f){
  vec2 rel=p.xz-hbDomeC;float rad=max(length(rel),1.);float az=atan(rel.x,rel.y);
  float u=az/6.2831853*36.+18.;
  bool vault=p.y>hbDrumTop;
  float v=vault?2.+(p.y-hbDrumTop)/12.:(p.y-hbFloorY)/17.;
  cell=floor(vec2(u,v));f=fract(vec2(u,v));
  float au=max(fwidth(u),1e-4),av=max(fwidth(v),1e-4);
  float pu=.9/(6.2831853*rad/36.),pv=vault?.8/12.:.8/17.;
  float k=floor(u+.5);float wu=mod(k,3.)<.5?pu*2.4:pu;
  float lu=(1.-smoothstep(wu*.5-au,wu*.5+au,abs(u-k)))*min(1.,wu/(2.*au));
  float kv=floor(v+.5);float lv=(1.-smoothstep(pv*.5-av,pv*.5+av,abs(v-kv)))*min(1.,pv/(2.*av));
  float ld=0.;
  if(vault){float ad=au+av;float dd=(mod(cell.x,2.)<.5?abs(f.x-f.y):abs(f.x+f.y-1.))*.7;
    ld=(1.-smoothstep(pu*.35-ad,pu*.35+ad,dd))*min(1.,pu*.7/(2.*ad));}
  return clamp(max(max(lu,lv),ld*.85),0.,1.);
}
// Glass seen along a ray: the sky, a cool tint, frost on the lowest panes, cracks in a few panes.
vec3 hbGlass(vec3 p,vec3 ray,vec2 cell,vec2 f){
  vec3 g=hbSkyColor(ray)*vec3(.86,.9,.96);
  float pane=hbHash(cell+vec2(3.7,9.1));
  if(pane>.94){
    // A struck pane: a few irregular fracture lines running out from the impact, a faint craze round it.
    vec2 c=f-vec2(.25+.5*hbHash(cell+1.3),.25+.5*hbHash(cell+5.9));float r=length(c),a=atan(c.y,c.x);
    float n=hbNoise(vec2(a*2.6,pane*40.));
    float aa=fwidth(n)*1.5+.004;
    float crack=(1.-smoothstep(.0,aa+.012,abs(n-.5)))*(1.-smoothstep(.08,.5+.3*pane,r));
    g=mix(g,hbLin(vec3(.88,.9,.97)),crack*.24);
    g=mix(g,hbLin(vec3(.8,.84,.92)),(1.-smoothstep(0.,.1,r))*.2);
  }
  float frost=1.-smoothstep(hbFloorY+2.,hbFloorY+10.,p.y+(hbNoise(vec2(atan(p.x-hbDomeC.x,p.z-hbDomeC.y)*40.,0.))-.5)*7.);
  g=mix(g,hbLin(vec3(.86,.88,.95)),frost*.85);
  return g;
}
`;
// aKind: 0 basalt rock, 1 white panel, 2 frame metal, 3 polished floor (hall / wet dome), 4 dark e-war metal,
// 5 snow ground, 6 server pillar (rack faces between white caps), 7 dome glass shell, 8 pine (needles + snow, bark),
// 10 rack bank (rack faces, dark top).
function surfaceMaterial(state,sun){
  const m=eyeClip(new T.MeshStandardMaterial({vertexColors:true,roughness:.85,metalness:.05}));
  const compile=m.onBeforeCompile;
  m.onBeforeCompile=(shader,renderer)=>{
    compile.call(m,shader,renderer);
    shader.uniforms.hbClock=state.clock;shader.uniforms.hbDim=state.dim;
    shader.vertexShader='attribute float aKind;varying float hbKind;varying vec3 hbWorld;varying vec3 hbN;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nhbKind=aKind;')
        .replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
        vec4 hbW=vec4(transformed,1.);vec3 hbNo=objectNormal;
        #ifdef USE_INSTANCING
        mat3 hbIm=mat3(instanceMatrix);hbW=instanceMatrix*hbW;
        hbNo=hbIm*(hbNo/vec3(dot(hbIm[0],hbIm[0]),dot(hbIm[1],hbIm[1]),dot(hbIm[2],hbIm[2])));
        #endif
        hbWorld=(modelMatrix*hbW).xyz;hbN=normalize(mat3(modelMatrix)*hbNo);`);
    shader.fragmentShader='uniform float hbClock,hbDim;varying float hbKind;varying vec3 hbWorld;varying vec3 hbN;\n'+noiseGlsl+skyGlsl(sun)+domeGlsl+`
vec3 hbPanel(vec3 base,vec2 side,float up,vec3 w,out float rough){
  vec2 g=side/vec2(4.,3.);vec2 f=fract(g);float e=min(min(f.x,1.-f.x),min(f.y,1.-f.y));
  float seam=1.-smoothstep(.0,.035,e);float lip=smoothstep(.035,.09,e)*(1.-smoothstep(.09,.16,e));
  if(up>.6){vec2 r=fract(w.xz/vec2(6.,6.));seam=1.-smoothstep(0.,.02,min(min(r.x,1.-r.x),min(r.y,1.-r.y)));}
  vec3 white=base*(.94+hbHash(floor(g))*.06);white*=1.-.5*seam;white+=lip*.06;
  white*=.86+.14*smoothstep(hbFloorY,hbFloorY+6.,w.y);rough=.38+.3*seam;return white;
}
// Rack faces: dark units with seams and blinking status LEDs (cyan, a few rose and amber).
vec3 hbRack(vec2 side,out vec3 glow){
  vec2 g=side/vec2(1.6,.6);vec2 f=fract(g),id=floor(g);float rnd=hbHash(id);
  float seam=1.-smoothstep(.0,.06,min(f.y,1.-f.y));
  vec3 body=hbLin(vec3(.11,.13,.17))*(.85+.3*hbHash(vec2(id.y,3.)))*(1.-.45*seam);
  float led=1.-smoothstep(.08,.14,length((f-vec2(.82,.5))*vec2(1.,2.4)));
  float on=step(.45,fract(hbClock*(.25+rnd*1.6)+rnd*7.));
  vec3 lc=rnd<.72?vec3(.2,.85,1.):rnd<.9?vec3(1.,.36,.72):vec3(1.,.66,.2);
  float sy=abs(fract(side.y/9.6)-.5);float strip=smoothstep(.485,.497,sy);
  glow=lc*led*on*1.4+vec3(.1,.45,.7)*strip*.35;
  return body;
}
`+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 w=hbWorld;float up=hbN.y;float kind=floor(hbKind+.5);
      vec3 hbV=normalize(w-cameraPosition);
      float hbRough=.85,hbMetal=.04;vec3 hbAdd=vec3(0.),hbOut=vec3(0.);
      vec2 side=abs(hbN.x)>abs(hbN.z)?w.zy:w.xy;
      if(kind<.5){
        // Basalt: columnar joints, strata, cracks and warm/cool tone; snow on ledges and drifts on the tops.
        float joint=1.-smoothstep(.0,.07,abs(fract(side.x*.16+hbNoise(side*vec2(.02,.006))*1.6)-.5)*2.-.86);
        float strata=hbNoise(vec2(side.x*.05,side.y*.6))*.5+hbNoise(side*vec2(.2,1.7))*.5;
        float crack=smoothstep(.93,.99,hbNoise(side*vec2(.35,.08)+3.1));
        vec3 rock=mix(hbLin(vec3(.34,.35,.4)),hbLin(vec3(.58,.57,.6)),strata);
        rock=mix(rock,hbLin(vec3(.5,.43,.4)),smoothstep(.55,.8,hbNoise(side*.012+9.))*.45);
        rock*=(1.-.45*crack)*(1.-.3*joint);
        // Snow clinging to the faces: ledge bands, patches caught in the joints, a frosted upper wall.
        float ledge=smoothstep(.4,.8,hbNoise(side*vec2(.11,.5)+7.))*smoothstep(.25,.85,fract(side.y*.09+hbNoise(side*.03)));
        float clump=smoothstep(.55,.75,hbFbm(side*vec2(.06,.12)+3.))*(1.-joint*.6);
        float snow=max(smoothstep(.5,.78,up),max(ledge*.8,clump*.7)*(1.-abs(up)))*step(-.2,up);
        snow*=.75+.25*hbFbm(w.xz*.15);
        diffuseColor.rgb=mix(rock,hbLin(vec3(.9,.92,.97)),clamp(snow,0.,1.));
        hbRough=mix(.92,.6,snow);
      }else if(kind<1.5){
        diffuseColor.rgb=hbPanel(diffuseColor.rgb,side,up,w,hbRough);hbMetal=.12;
      }else if(kind<2.5){
        diffuseColor.rgb*=.85+.15*hbNoise(side*2.);hbRough=.3;hbMetal=.7;
      }else if(kind<3.5){
        // Polished floor. The dome floor is wet stone that mirrors the glass shell (ray to the drum, the sky beyond);
        // the hall floor mirrors its ceiling light panels. Large tiles, puddles, faint cool guide lines.
        vec2 r=fract(w.xz/8.);float seam=1.-smoothstep(0.,.012,min(min(r.x,1.-r.x),min(r.y,1.-r.y)));
        vec3 R=reflect(hbV,vec3(0.,1.,0.));float fres=.06+.94*pow(1.-clamp(-hbV.y,0.,1.),5.);
        vec2 rel=w.xz-hbDomeC;
        if(length(rel)<${f1(dome.radius+1)}){
          float wet=smoothstep(.42,.68,hbFbm(w.xz*.035+2.));
          diffuseColor.rgb=mix(hbLin(vec3(.5,.53,.6)),hbLin(vec3(.3,.32,.39)),wet)*(1.-.5*seam)*(.84+.32*hbHash(floor(w.xz/8.)+17.))*(.92+.08*hbNoise(w.xz*.08));
          vec2 dd=R.xz;float a=max(dot(dd,dd),1e-4),b=dot(rel,dd),cc=dot(rel,rel)-${f1(dome.radius*dome.radius)};
          float t=(-b+sqrt(max(b*b-a*cc,0.)))/a;vec3 hp=w+R*t;
          vec3 refl;
          if(hp.y<hbDrumTop){vec2 cell,f;float fr=hbDomeFrame(hp,cell,f);refl=mix(hbGlass(hp,R,cell,f),hbLin(vec3(.3,.32,.38)),fr);}
          else refl=hbSkyColor(R)*.85;
          hbOut+=refl*(fres*(.3+.55*wet)+.04+.16*wet);hbRough=mix(.3,.08,wet);hbMetal=.1;
        }else{
          diffuseColor.rgb*=(1.-.35*seam)*(.9+.1*hbNoise(w.xz*.08));
          vec3 hp=w+R*((${f1(hub.ceiling)}-w.y)/max(R.y,.05));float s=${f1(point(0).z)}-hp.z;
          float px=min(min(abs(hp.x+32.),abs(hp.x)),abs(hp.x-32.));float pz=abs(fract((s-790.)/30.+.5)-.5)*30.;
          float lamp=(1.-smoothstep(5.,6.5,px))*(1.-smoothstep(1.,1.8,pz))*step(785.,s)*step(s,1365.);
          hbAdd+=hbLin(vec3(.86,.94,1.))*lamp*fres*.9+hbLin(vec3(.42,.46,.54))*fres*.12;
          hbRough=.18+.2*seam;hbMetal=.08;
        }
      }else if(kind<4.5){
        diffuseColor.rgb*=.8+.2*hbNoise(side*1.3);hbRough=.45;hbMetal=.6;
      }else if(kind<5.5){
        // Snow ground: wind ripples, blue shade toward the cliff feet, rock through thin cover, the frozen stream.
        float st=${f1(point(0).z)}-w.z;
        float ripple=sin(w.x*.21+hbNoise(w.xz*.05)*6.+w.z*.07)*.5+.5;
        float bare=smoothstep(.72,.86,hbFbm(w.xz*.018+2.));
        vec3 snow=mix(hbLin(vec3(.78,.81,.9)),hbLin(vec3(.95,.95,.98)),ripple*.55+.45*hbNoise(w.xz*.4));
        float shade=smoothstep(36.,84.,abs(w.x))*(.55+.45*hbNoise(w.xz*.03));
        snow=mix(snow,hbLin(vec3(.6,.66,.82)),shade*.55);
        snow=mix(snow,hbLin(vec3(.98,.9,.9)),smoothstep(.62,.9,hbNoise(w.xz*.012+4.))*.35*(1.-shade));
        diffuseColor.rgb=mix(snow,hbLin(vec3(.2,.21,.25)),bare*.75);hbRough=mix(.7,.9,bare);
        float xc=14.*sin(st*.012)+7.*sin(st*.031+1.);float wd=4.+2.5*hbNoise(vec2(st*.02,1.));
        float ice=(1.-smoothstep(wd-1.2,wd,abs(w.x-xc)))*step(st,655.);
        if(ice>0.){
          vec3 R=reflect(hbV,vec3(0.,1.,0.));float fres=.08+.92*pow(1.-clamp(-hbV.y,0.,1.),5.);
          vec3 iceCol=mix(hbLin(vec3(.18,.36,.48)),hbLin(vec3(.5,.72,.82)),hbNoise(w.xz*.3)*.6+.2);
          float cr=1.-smoothstep(.0,.04,abs(hbNoise(w.xz*.22)-.5));
          diffuseColor.rgb=mix(diffuseColor.rgb,mix(iceCol,hbLin(vec3(.85,.92,.97)),cr*.6),ice);
          hbOut+=hbSkyColor(R)*fres*ice*.55;hbRough=mix(hbRough,.12,ice);
        }
      }else if(kind<6.5){
        vec3 glow;
        if(w.y<hbFloorY+5.||w.y>${f1(hub.ceiling-10)}||abs(up)>.5){diffuseColor.rgb=hbPanel(diffuseColor.rgb,side,up,w,hbRough);hbMetal=.12;}
        else{diffuseColor.rgb=hbRack(side,glow);hbAdd+=glow;hbRough=.42;hbMetal=.15;}
      }else if(kind<7.5){
        // The dome shell: metal frame over painted glass (the sky along the view ray); a dark base ring, a cyan line.
        vec2 cell,f;float fr=hbDomeFrame(w,cell,f);
        float base=1.-step(hbFloorY+3.5,w.y);
        fr=max(fr,base);
        vec3 metal=hbLin(vec3(.74,.77,.82))*(.85+.15*hbNoise(side*1.7));
        metal=mix(metal,hbLin(vec3(.3,.33,.38)),base);
        diffuseColor.rgb=mix(vec3(.015),metal,fr);
        hbOut+=hbGlass(w,hbV,cell,f)*(1.-fr);
        // Silver frames catch the evening sky (a soft sky term, so they read as metal and not as black lines).
        hbOut+=fr*(1.-base)*hbLin(vec3(.62,.6,.7))*.32;
        hbAdd+=vec3(.2,.75,1.)*(1.-smoothstep(.0,.18,abs(w.y-hbFloorY-3.2)))*.9;
        hbRough=mix(.08,.4,fr);hbMetal=mix(0.,.3,fr);
      }else if(kind<8.5){
        // Pine: dark blue-green needles in tiers, snow sitting on the upper faces; bark below.
        if(diffuseColor.r>diffuseColor.g){diffuseColor.rgb=hbLin(vec3(.23,.17,.14))*(.8+.4*hbNoise(side*3.));hbRough=.95;}
        else{
          float n=hbNoise(w.xz*1.3+w.y*.7)*.6+hbNoise(w.xz*4.)*.4;
          vec3 needle=mix(hbLin(vec3(.07,.15,.15)),hbLin(vec3(.13,.24,.21)),n);
          float snow=smoothstep(.18,.5,up+(n-.5)*.5);
          diffuseColor.rgb=mix(needle,hbLin(vec3(.88,.9,.96)),snow*.9);hbRough=.9;
        }
      }else{
        // Rack bank: rack faces on the sides, dark plate on top.
        vec3 glow;
        if(up>.5){diffuseColor.rgb=hbLin(vec3(.16,.18,.22))*(.85+.15*hbNoise(w.xz));hbRough=.5;hbMetal=.6;}
        else{diffuseColor.rgb=hbRack(side,glow);hbAdd+=glow;hbRough=.42;hbMetal=.15;}
      }`)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(hbRough,.06,1.);')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=clamp(hbMetal,0.,1.);')
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=hbAdd*mix(.22,1.,hbDim)+hbOut*mix(.6,1.,hbDim);');
  };
  m.customProgramCacheKey=()=>'hub-surface-s2p';
  return m;
}
// Emitters (light strips, lamps): unlit, dimmed by the blackout through the material colour. aKind: 0 steady,
// 1 slow warning blink, 2 running chase along the strip, 3 soft breathe.
function emitterMaterial(state){
  const m=eyeClip(new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
  const compile=m.onBeforeCompile;
  m.onBeforeCompile=(shader,renderer)=>{
    compile.call(m,shader,renderer);
    shader.uniforms.hbClock=state.clock;
    shader.vertexShader='attribute float aKind;varying float hbKind;varying vec3 hbWorld;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nhbKind=aKind;')
        .replace('#include <project_vertex>','#include <project_vertex>\nhbWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader='uniform float hbClock;varying float hbKind;varying vec3 hbWorld;\n'+
      shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        float k=floor(hbKind+.5),ph=fract(sin(dot(floor(hbWorld.xz*.25),vec2(12.9,78.2)))*437.5);
        if(k>.5&&k<1.5)diffuseColor.rgb*=.15+.85*step(.55,fract(hbClock*.8+ph));
        else if(k<2.5)diffuseColor.rgb*=.35+.65*smoothstep(.75,1.,fract(hbWorld.y*.06-hbClock*.7+ph));
        else if(k<3.5)diffuseColor.rgb*=.55+.45*sin(hbClock*1.6+ph*6.28);`);
  };
  m.customProgramCacheKey=()=>'hub-emit-blink';
  return m;
}
function glassMaterial(){
  return eyeClip(new T.MeshStandardMaterial({color:0xbcd7ea,roughness:.05,metalness:.6,transparent:true,opacity:.22,depthWrite:false,side:T.DoubleSide}));
}
// Holograms (tri-wing emblems, data panels): additive, flickering scan lines, faded near the eye.
function holoMaterial(state){
  const m=new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.55,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,side:T.DoubleSide});
  m.onBeforeCompile=shader=>{
    shader.uniforms.hbClock=state.clock;shader.uniforms.hbDim=state.dim;
    shader.vertexShader='varying vec3 hbWorld;varying float hbDepth;\n'+shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nhbWorld=(modelMatrix*vec4(transformed,1.)).xyz;hbDepth=-mvPosition.z;');
    shader.fragmentShader='uniform float hbClock,hbDim;varying vec3 hbWorld;varying float hbDepth;\n'+shader.fragmentShader.replace('#include <color_fragment>',
      `#include <color_fragment>
      float scan=.6+.4*step(.5,fract(hbWorld.y*1.6-hbClock*1.3));
      float flick=.85+.15*sin(hbClock*23.+hbWorld.x);
      diffuseColor.a*=scan*flick*mix(.3,1.,smoothstep(8.,16.,hbDepth))*smoothstep(1.,3.,hbDepth)*mix(.2,1.,hbDim);`);
  };
  m.customProgramCacheKey=()=>'hub-holo';
  return m;
}
const glowMaterial=(color,opacity)=>new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,side:T.DoubleSide});

// A batch merges plain geometries per layer: 'solid' (S2 surface, aKind), 'emit' (unlit strips), 'glass', 'holo'.
function batch(group,name,materials,build){
  const layers={solid:[],emit:[],glass:[],holo:[]};
  const put=(source,layer,tint,kind,x,y,z,rx=0,ry=0,rz=0)=>{
    const g=source.index?source.toNonIndexed():source;if(g!==source)source.dispose();
    const n=g.attributes.position.count,c=new Float32Array(n*3),k=new Float32Array(n),col=new T.Color(tint);
    for(let i=0;i<n;i++){col.toArray(c,i*3);k[i]=kind;}
    g.setAttribute('color',new T.BufferAttribute(c,3));g.setAttribute('aKind',new T.BufferAttribute(k,1));
    if(!g.attributes.uv)g.setAttribute('uv',new T.BufferAttribute(new Float32Array(n*2),2));
    if(!g.attributes.normal)g.computeVertexNormals();
    identity.position.set(x,y,z);identity.rotation.set(rx,ry,rz);identity.scale.set(1,1,1);identity.updateMatrix();
    g.applyMatrix4(identity.matrix);layers[layer].push(g);
  };
  const box=(x,y,z,w,h,d,tint,kind=1,layer='solid',ry=0,rx=0,rz=0)=>put(new T.BoxGeometry(w,h,d),layer,tint,kind,x,y,z,rx,ry,rz);
  const drumGeo=(x,y,z,top,bottom,h,n,tint,kind=0,layer='solid')=>put(new T.CylinderGeometry(top,bottom,h,n),layer,tint,kind,x,y,z);
  const geometry=(g,tint,kind=1,layer='solid',x=0,y=0,z=0,rx=0,ry=0,rz=0)=>put(g,layer,tint,kind,x,y,z,rx,ry,rz);
  build({box,drum:drumGeo,geometry});
  const node=new T.Group();node.name=name;group.add(node);
  const suffix={solid:'',emit:'-emissive',glass:'-glass',holo:'-holo'};
  for(const [layer,list] of Object.entries(layers)){
    if(!list.length)continue;
    const mesh=new T.Mesh(mergeGeometries(list),materials[layer]);
    mesh.name=name+suffix[layer];
    node.add(mesh);for(const g of list)g.dispose();
  }
  return node;
}
const boxOf=(b,tint,kind)=>[b.x,(b.bottom+b.h)/2,b.z,b.w,b.h-b.bottom,b.d,tint,kind];
const withKind=(g,tint,kind)=>{
  const n=g.attributes.position.count,c=new Float32Array(n*3),k=new Float32Array(n).fill(kind),col=new T.Color(tint);
  for(let i=0;i<n;i++)col.toArray(c,i*3);
  g.setAttribute('color',new T.BufferAttribute(c,3));g.setAttribute('aKind',new T.BufferAttribute(k,1));
  if(!g.attributes.uv)g.setAttribute('uv',new T.BufferAttribute(new Float32Array(n*2),2));
  return g;
};

// --- pieces ---------------------------------------------------------------------------------------------------------
function canyonGround(material){
  // One strip along the route (x +-180) following the canyon floor; flat at the hub floor from s 660 on.
  const s0=-130,s1=1790,stepsZ=192,stepsX=24,w=360;
  const g=new T.PlaneGeometry(w,s1-s0,stepsX,stepsZ).rotateX(-Math.PI/2);
  const p=g.attributes.position;
  // Under the building the snow sits 0.4 m below the hall and dome floors (no depth fight; only seen through the glass).
  for(let i=0;i<p.count;i++){const z=p.getZ(i)+point((s0+s1)/2).z,st=station(z);p.setZ(i,z);p.setY(i,groundAt(st)-(st>702?.4:0));}
  g.computeVertexNormals();
  const n=p.count,c=new Float32Array(n*3).fill(.9),k=new Float32Array(n).fill(5);
  g.setAttribute('color',new T.BufferAttribute(c,3));g.setAttribute('aKind',new T.BufferAttribute(k,1));
  const mesh=new T.Mesh(g,material);mesh.name='hub-ground';return mesh;
}
// A cliff block as faceted rock: the canyon face is pushed back into the block (0.3~2.6 m) by one function of position
// for every face sharing that edge (no cracks). The top stays on the collider top (a ledge one can stand on).
const rockNoise=(a,b)=>{const s=Math.sin(a*.071+b*.013)*.5+Math.sin(a*.023-b*.051+1.3)*.3+Math.sin(a*.17+b*.11)*.2;return .5+.5*s;};
function rockBlock(c){
  const w=c.w,h=c.h-c.bottom,d=c.d;
  const g=new T.BoxGeometry(w,h,d,1,8,3).translate(c.x,(c.bottom+c.h)/2,c.z);
  const p=g.attributes.position,innerX=c.x-c.side*w/2;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    if(c.side&&Math.abs(x-innerX)<.01&&y>c.bottom+.5&&y<c.h-.01)p.setX(i,x+c.side*(.3+2.3*rockNoise(z,y)));
  }
  const flat=g.toNonIndexed();g.dispose();flat.computeVertexNormals();
  return flat;
}
// A pine: bark trunk and three needle tiers (unit height and radius; instances scale them).
function pineGeometry(){
  const parts=[];
  const add=(g,tint)=>{parts.push(withKind(g.index?g.toNonIndexed():g,tint,8));};
  add(new T.CylinderGeometry(.06,.09,.3,6).translate(0,.15,0),0x5a3f33);
  for(const [r,y0,y1] of [[1,.14,.62],[.76,.36,.82],[.5,.58,1]])add(new T.ConeGeometry(r,y1-y0,9,1).translate(0,(y0+y1)/2,0),0x1f3a36);
  const g=mergeGeometries(parts);for(const p of parts)p.dispose();g.computeVertexNormals();return g;
}
function pineMesh(name,list,material){
  const mesh=new T.InstancedMesh(pineGeometry(),material,list.length);
  list.forEach((p,i)=>{identity.position.set(p.x,p.ground-.3,p.z);identity.rotation.set(0,p.yaw,0);identity.scale.set(p.r,p.h+.3,p.r);identity.updateMatrix();mesh.setMatrixAt(i,identity.matrix);});
  mesh.name=name;return mesh;
}
function rockMesh(name,list,material){
  const g=new T.IcosahedronGeometry(1,1);const p=g.attributes.position;
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),k=.78+.4*hash(Math.round((x*7+y*13+z*17)*100));p.setXYZ(i,x*k,Math.max(-.2,y)*k,z*k);}
  const flat=withKind(g.index?g.toNonIndexed():g,0x30343b,0);flat.computeVertexNormals();
  const mesh=new T.InstancedMesh(flat,material,list.length);
  list.forEach((r,i)=>{identity.position.set(r.x,F-.4,r.z);identity.rotation.set(0,r.yaw,0);identity.scale.set(r.r,r.h,r.r*.8);identity.updateMatrix();mesh.setMatrixAt(i,identity.matrix);});
  mesh.name=name;return mesh;
}
function skyDome(state,sun){
  // The evening sky at infinity (drawn first, no depth): gradient, sun glow, cloud streaks, painted snow ranges.
  const g=new T.SphereGeometry(1,48,24);
  const m=new T.ShaderMaterial({depthTest:false,depthWrite:false,side:T.BackSide,fog:false,
    uniforms:{hbDim:state.dim},
    vertexShader:`varying vec3 vDir;void main(){vDir=position;vec3 wp=cameraPosition+position*1800.;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
    fragmentShader:`uniform float hbDim;varying vec3 vDir;${noiseGlsl}${skyGlsl(sun)}
      void main(){vec3 c=hbSkyColor(normalize(vDir))*mix(.6,1.,hbDim);gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`});
  const mesh=new T.Mesh(g,m);mesh.name='hub-sky-dome';mesh.frustumCulled=false;mesh.renderOrder=-12;return mesh;
}
// Blowing snow: round sprites in a box that follows the eye. Alpha is 0 inside 3 m, at most 0.3 out to 8 m and full
// from 16 m (the effect rule). `big` is the spindrift veil: few large soft puffs beyond 20 m.
function snowLayer(state,name,{count,size,box,near,far,alpha,speed}){
  const pos=new Float32Array(count*3),seed=new Float32Array(count);
  for(let i=0;i<count;i++){pos[i*3]=hash(i+count)*box[0]-box[0]/2;pos[i*3+1]=hash(i*1.7+count)*box[1]-box[1]*.3;pos[i*3+2]=hash(i*2.9+count)*box[0]-box[0]/2;seed[i]=hash(i*4.1+count);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('seed',new T.BufferAttribute(seed,1));
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{clock:state.clock,origin:{value:new T.Vector3()},wind:{value:1},dim:state.dim,
    scale:{value:size},boxSize:{value:new T.Vector3(box[0],box[1],box[0])}},
    vertexShader:`attribute float seed;uniform float clock,wind,scale;uniform vec3 origin,boxSize;varying float vA;
      void main(){vec3 p=position;float t=clock*(.6+seed*.5);
        p.x+=t*${f1(speed)}*wind;p.y-=t*(3.+seed*3.);p.z+=sin(t+seed*6.)*4.;
        vec3 lo=boxSize*vec3(.5,.3,.5);p=mod(p-origin+lo,boxSize)+origin-lo;
        vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;float d=-mv.z;
        vA=(smoothstep(3.,8.,d)*.3+.7*smoothstep(8.,16.,d))*smoothstep(${f1(near)},${f1(near+6)},d)*(1.-smoothstep(${f1(far*.75)},${f1(far)},d))*(.35+.65*seed)*${f1(alpha)};
        gl_PointSize=clamp(scale*(.5+seed*.8)/max(d,1.),1.,64.);
        if(vA<.002)gl_Position=vec4(0.,0.,2.,1.);}`,
    fragmentShader:`uniform float dim;varying float vA;void main(){vec2 c=gl_PointCoord-.5;float r=dot(c,c);if(r>.25)discard;
      gl_FragColor=vec4(vec3(.93,.94,1.)*mix(.25,1.,dim),vA*(1.-r*4.));}`});
  m.userData={speed,near,far,alpha};
  const pts=new T.Points(g,m);pts.name=name;pts.frustumCulled=false;return pts;
}
function sealPanel(){
  const g=new T.CircleGeometry(monolith.seal,72).rotateX(-Math.PI/2);
  const m=eyeClip(new T.MeshStandardMaterial({color:0xd7dde6,roughness:.3,metalness:.25,emissive:0x0b2a3a}));
  const clip=m.onBeforeCompile;
  m.onBeforeCompile=(shader,renderer)=>{
    clip.call(m,shader,renderer);
    shader.vertexShader='varying vec2 hbSeal;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>\nhbSeal=position.xz/${monolith.seal.toFixed(1)};`);
    shader.fragmentShader='varying vec2 hbSeal;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 q=hbSeal;float r=length(q);float ring=step(.96,r)+step(abs(r-.62),.012)+step(abs(r-.3),.01);
      float spokes=step(.985,abs(cos(atan(q.y,q.x)*6.)))*step(.3,r);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.47,.55),clamp(ring+spokes,0.,1.));`);
  };
  const mesh=new T.Mesh(g,m);mesh.name='hub-dome-seal-decal';mesh.position.set(monolith.x,F+.04,monolith.z);return mesh;
}
// The gray button-monolith (key art): an upright stone slab with round corners, the power key cut into both broad faces,
// weathered matte gray with frost streaks and snow on its top. No glow (원안 '무채색'); a faint self light keeps the
// dead gray readable in the blackout. One mesh, one material (the shared finish warm-up walks materials one by one).
function monolithMesh(){
  const {w,d,corner:r,height:H}=monolith,bevel=.8,hw=w/2-bevel,top=-bevel;
  const shape=new T.Shape();
  const x0=-hw,x1=hw,y0=-H+bevel,y1=top;
  shape.moveTo(x0+r,y0);shape.lineTo(x1-r,y0);shape.quadraticCurveTo(x1,y0,x1,y0+r);shape.lineTo(x1,y1-r);
  shape.quadraticCurveTo(x1,y1,x1-r,y1);shape.lineTo(x0+r,y1);shape.quadraticCurveTo(x0,y1,x0,y1-r);shape.lineTo(x0,y0+r);shape.quadraticCurveTo(x0,y0,x0+r,y0);
  const g=new T.ExtrudeGeometry(shape,{depth:d-2*bevel,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2,curveSegments:10});
  g.translate(0,0,-(d-2*bevel)/2);g.computeVertexNormals();
  const m=new T.MeshStandardMaterial({color:0x7d838c,roughness:.9,metalness:.02,emissive:0x23272d});
  m.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 hbP;varying vec3 hbNo;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nhbP=position;hbNo=normal;');
    shader.fragmentShader='varying vec3 hbP;varying vec3 hbNo;\n'+noiseGlsl+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 p=hbP;float up=hbNo.y;
      float weather=hbFbm(p.xy*.09+p.z*.05)*.6+hbNoise(p.xy*.6)*.4;
      float crack=smoothstep(.95,.99,hbNoise(vec2(p.x*.18+p.z*.1,p.y*.05)+4.))*.7;
      vec3 stone=mix(vec3(.24,.25,.28),vec3(.42,.43,.46),weather)*(1.-crack);
      // The power key on the broad faces: a ring open at the top and the bar through the gap, cut 0.6 m deep (dark
      // groove, lit upper lip).
      if(abs(hbNo.z)>.6){
        vec2 q=p.xy-vec2(0.,-11.5);float rr=length(q),a=atan(q.x,q.y);
        float ringK=(1.-smoothstep(.9,1.25,abs(rr-6.6)))*step(.62,abs(a));
        float bar=(1.-smoothstep(.9,1.25,abs(q.x)))*step(-1.2,q.y)*step(q.y,7.6);
        float key=max(ringK,bar);
        float lipK=(1.-smoothstep(1.2,1.7,abs(rr-6.6)))*step(.62,abs(a))*(1.-ringK)*step(rr,6.6);
        stone=mix(stone,vec3(.09,.1,.11),key);stone+=vec3(.06)*lipK;
      }
      float frost=smoothstep(-9.,0.,p.y+(hbNoise(p.xz*.4+p.y*.2)-.5)*6.)*(.4+.6*hbNoise(p.xy*.35));
      float snow=smoothstep(.45,.8,up)*(.75+.25*hbNoise(p.xz*.5));
      stone=mix(stone,vec3(.72,.76,.84),frost*.55);
      diffuseColor.rgb=mix(stone,vec3(.88,.9,.95),snow);`);
  };
  m.customProgramCacheKey=()=>'hub-monolith-slab';
  const mesh=new T.Mesh(g,m);mesh.name='hub-monolith';mesh.position.set(monolith.x,F-.6,monolith.z);
  return mesh;
}
function shards(){
  const g=new T.BoxGeometry(1,1,1);
  const mesh=new T.InstancedMesh(g,new T.MeshStandardMaterial({color:0xd7dde6,roughness:.35,metalness:.2}),48);
  mesh.name='hub-seal-shards';mesh.count=0;mesh.frustumCulled=false;return mesh;
}
// Instanced FX: sight lines (danger red), marker lasers, ring pulses.
function sniperMaterial(){
  const material=new T.MeshBasicMaterial({color:0xffffff,transparent:true,depthWrite:false,toneMapped:false});
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 hbView;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nhbView=mvPosition.xyz;');
    shader.fragmentShader='varying vec3 hbView;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float range=length(hbView);diffuseColor.a*=mix(.26,.75,smoothstep(8.,16.,range))*smoothstep(1.,3.,range);`);
  };
  return material;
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
function rings(name,count,color,opacity){
  const mesh=new T.InstancedMesh(new T.RingGeometry(.92,1,96).rotateX(-Math.PI/2),glowMaterial(color,opacity),count);
  mesh.name=name;mesh.count=0;mesh.frustumCulled=false;return mesh;
}
function ringAt(mesh,x,y,z,r,rx=0,ry=0){
  if(mesh.count>=mesh.instanceMatrix.count)return;
  identity.position.set(x,y,z);identity.rotation.set(rx,ry,0);identity.scale.set(r,1,r);identity.updateMatrix();
  mesh.setMatrixAt(mesh.count++,identity.matrix);
}
// A tri-wing emblem outline (two wide wings and a tall crest from a ring) as thin flat strips in the x-y plane.
function triWing(b,x,y,z,size,color,layer,ry=0,flat=false){
  const place=g=>(flat?g.rotateX(-Math.PI/2):g).rotateY(ry).translate(x,y,z);
  const seg=(x0,y0,x1,y1,wd=.35*Math.max(1,size/12))=>{const dx=x1-x0,dy=y1-y0,len=Math.hypot(dx,dy);
    b.geometry(place(new T.BoxGeometry(len,wd,.08).rotateZ(Math.atan2(dy,dx)).translate((x0+x1)/2,(y0+y1)/2,0)),color,0,layer);};
  const S=size;
  for(const s of [-1,1]){seg(s*.12*S,.05*S,s*1.0*S,.62*S);seg(s*1.0*S,.62*S,s*.62*S,.08*S);seg(s*.62*S,.08*S,s*.12*S,.05*S);}
  seg(0,.15*S,-.12*S,.7*S);seg(-.12*S,.7*S,0,1.05*S);seg(0,1.05*S,.12*S,.7*S);seg(.12*S,.7*S,0,.15*S);
  b.geometry(place(new T.TorusGeometry(.22*S,.03*S,4,32)),color,0,layer);
}

export function attachHub(root,stage){
  const group=new T.Group();group.name='elysion-neutral-hub';
  let scene=root.parent,priorFog=scene?.fog;const fog=new T.FogExp2(stage.ravenLook.fog,stage.ravenLook.fade);
  const fogBase=new T.Color(stage.ravenLook.fog);
  let baseSky=null;
  const claimScene=()=>{
    let s=root.parent;while(s&&!s.isScene)s=s.parent;
    if(s&&s!==scene){scene=s;priorFog=s.fog;}
    if(scene?.isScene&&scene.fog!==fog)scene.fog=fog;
    // The shared field sky sits under this chapter's own sky dome: hide it (no double full-screen pass).
    if(scene?.isScene&&!baseSky){baseSky=scene.getObjectByName('field-sky');if(baseSky){baseSky.userData.hubWasVisible=baseSky.visible;baseSky.visible=false;}}
  };
  claimScene();
  const paint=root.getObjectByName('panorama-paint');if(paint)paint.visible=false;
  for(const child of root.children)if(child.name==='operation-flight-deck'||child.name.startsWith('operation-sector-'))child.visible=false;
  if(root.children[0])root.children[0].visible=false;
  root.add(group);
  const sun=stage.ravenLook.direction??[.74,.42,.3];
  const state={clock:{value:0},dim:{value:1}};
  const surface=surfaceMaterial(state,sun),emit=emitterMaterial(state),glass=glassMaterial(),holo=holoMaterial(state);
  const materials={solid:surface,emit,glass,holo};
  const ground=canyonGround(surface);
  // Canyon cliffs and the mouth: faceted rock blocks (the same numbers as the blocks).
  batch(group,'hub-cliffs',materials,b=>{
    for(const c of cliffs)b.geometry(rockBlock(c),c.row?0x3a3e46:0x30343b,0);
  });
  // Basalt pillars: seven-sided columns with a slight lean of their facets (drawn = collided cylinders).
  const basalt=new T.Group();basalt.name='hub-basalt';group.add(basalt);
  for(const p of pillars){
    const g=new T.CylinderGeometry(p.r*.94,p.r,p.h-p.bottom,7,1);g.translate(0,(p.h-p.bottom)/2,0);g.rotateY(hash(p.r*13)*3);
    const n=g.attributes.position.count,c=new Float32Array(n*3).fill(.22),k=new Float32Array(n);
    g.setAttribute('color',new T.BufferAttribute(c,3));g.setAttribute('aKind',new T.BufferAttribute(k,1));
    const mesh=new T.Mesh(g,surface);mesh.name=p.id;mesh.position.set(p.x,p.bottom,p.z);basalt.add(mesh);
  }
  // Snow pines at the cliff feet (cylinder colliders, family hub-pine) and, out of reach, beyond the hall glass.
  const pineField=pineMesh('hub-pines',pines,surface);
  const outsidePines=pineMesh('hub-outside-pines',outside.trees,surface);
  const outsideRocks=rockMesh('hub-outside-rocks',outside.rocks,surface);
  // The citadel: facade, crown and perch ledge; the triangle-wing relief and lamp lines on the face.
  batch(group,'hub-citadel',materials,b=>{
    for(const f of facade)b.box(...boxOf(f,0xeef2f6,1));
    b.box(...boxOf(perch.ledge,0xdfe5ec,1));
    // Light lines tracing the three wings on the facade face (flush, unlit).
    const z=point(697).z-.1;
    for(const [x0,y0,x1,y1] of [[-96,236,0,328],[96,236,0,328],[-60,182,-14,236],[60,182,14,236],[0,240,0,326]]){
      const dx=x1-x0,dy=y1-y0,len=Math.hypot(dx,dy);
      b.box((x0+x1)/2,(y0+y1)/2,z,len,.7,.3,0x7dd3fc,2,'emit',0,0,Math.atan2(dy,dx));
    }
    for(const x of [-30,30])b.box(x,206,z,10,1,.3,0xf472b6,0,'emit');
    // Amber warning beacons either side of the entry shutter (blink).
    for(const x of [-16,16])b.box(x,corridors.entry.top-3,z-.3,1.6,1.6,.6,0xfbbf24,1,'emit');
  });
  // Above the ceiling: the wing fins and the antenna spire seen from the canyon (out of reach above the flight limit).
  batch(group,'hub-upper-skyline',materials,b=>{
    for(const side of [-1,1]){
      const g=new T.BufferGeometry();const z=point(700).z;
      g.setAttribute('position',new T.Float32BufferAttribute([0,350,z-6, side*150,336,z-30, 0,420,z-40, 0,350,z-6, 0,420,z-40, side*150,336,z-30],3));
      g.computeVertexNormals();b.geometry(g,0xf1f5f9,1);
    }
    b.drum(dome.x,360,dome.z,1.2,3.4,150,8,0xdfe5ec,1);
    b.box(dome.x,436,dome.z,1.4,2,1.4,0xf472b6,1,'emit');
  });
  // The relay hall: glass walls between mullions, white masses, darker coffered ceiling with light panels, server
  // pillars with rack faces, the rack banks with antennas, warning beacons, the floor tri-wing and holograms.
  batch(group,'hub-hall',materials,b=>{
    for(const s of shell){
      if(s.kind==='glasswall'){
        const x=s.x;
        b.box(x,F+3,s.z,s.w,6,s.d,0xc9d0d9,1);
        b.box(x,hub.roof-4,s.z,s.w,8,s.d,0xc9d0d9,1);
        for(let k=0;k<=63;k++){const z=s.z-s.d/2+k*s.d/63;b.box(x,(F+hub.roof)/2,z,s.w+.2,hub.roof-F,.8,0x9aa6b4,2);}
        for(const y of [F+18,F+34])b.box(x,y,s.z,s.w+.15,.6,s.d,0x9aa6b4,2);
      }else b.box(...boxOf(s,s.kind==='ceiling'?0xc3cbd5:0xd3dae2,1));
    }
    // Corridor walls: a cyan guide line and a dark e-war band at pilot height, amber chase strips at the floor edge.
    for(const [c,s0,s1] of [[corridors.entry,corridors.entry.s0,corridors.entry.s1],[corridors.exit,corridors.exit.s0,corridors.exit.s1]]){
      const z=point((s0+s1)/2).z,len=s1-s0-2;
      for(const side of [-1,1]){
        const x=side*(c.half-.08);
        b.box(x,F+9,z,.14,4,len,0x2a3340,4);
        b.box(side*(c.half-.16),F+11.2,z,.12,.3,len,0x38bdf8,2,'emit');
        b.box(side*(c.half-.16),F+6.8,z,.12,.2,len,0x38bdf8,0,'emit');
        b.box(side*(c.half-.16),F+.6,z,.12,.25,len,0xfbbf24,2,'emit');
      }
    }
    for(const s of servers){
      b.box(...boxOf(s,0xf3f5f8,6));
      for(const side of [-1,1]){b.box(s.x+side*3.05,(F+hub.ceiling)/2,s.z,.12,hub.ceiling-F-6,.5,0x38bdf8,2,'emit');
        b.box(s.x,(F+hub.ceiling)/2,s.z+side*3.05,.5,hub.ceiling-F-6,.12,0x38bdf8,2,'emit');}
      // Amber warning beacon on each pillar's cap.
      b.box(s.x,hub.ceiling-8.5,s.z,6.4,.8,6.4,0xfbbf24,1,'emit');
    }
    for(const r of racks){
      b.box(...boxOf(r,0x1e2530,10));
      const face=r.x-r.side*(r.w/2+.06);
      b.box(face,r.h-.4,r.z,.12,.3,r.d-1,0x38bdf8,0,'emit');
      b.box(face,r.bottom+.5,r.z,.12,.25,r.d-1,0xf472b6,3,'emit');
      // Antennas on the bank: thin masts (under 1 m) with blinking tips, one cross-whip each.
      for(const [dz,hgt] of [[-11,7],[2,10],[12,6]]){
        const z=r.z+dz,x=r.x+r.side*1.2;
        b.box(x,r.h+hgt/2,z,.32,hgt,.32,0x94a3b8,2);
        b.box(x,r.h+hgt*.72,z,.18,.18,2.4,0x94a3b8,2);
        b.box(x,r.h+hgt+.3,z,.5,.5,.5,dz>0?0xf472b6:0xfbbf24,1,'emit');
      }
    }
    // Ceiling light panels and the floor guide lines (flush).
    for(let s=790;s<1360;s+=30)for(const x of [-32,0,32])b.box(x,hub.ceiling-.05,point(s).z,12,.1,3,0xe0f2fe,0,'emit');
    for(const x of [-8,8])b.box(x,F+.03,point(1070).z,.4,.06,600,0x7dd3fc,2,'emit');
    // Floor tri-wing (flush light strips) at the hall centre, and amber beacons on the exit corridor mouth.
    triWing(b,0,F+.06,point(1040).z,26,0x7dd3fc,'emit',0,true);
    for(const x of [-18,18])b.box(x,corridors.exit.top-3,point(1368).z,1.6,1.6,.6,0xfbbf24,1,'emit');
  });
  // Holograms over the hall middle: three tri-wing emblems high between the server rows, data panels by the pillars.
  const hallHolo=batch(group,'hub-holo-hall',materials,b=>{
    for(const s of [875,1055,1235])triWing(b,0,F+30,point(s).z,9,0xf9a8d4,'holo');
    for(const s of [830,920,1010,1100,1190,1280])for(const x of [-32,32]){
      const g=new T.PlaneGeometry(9,5).rotateY(x<0?Math.PI/2:-Math.PI/2).translate(x,F+15,point(s+45).z);b.geometry(g,0x67e8f9,0,'holo');
      for(let k=0;k<5;k++){const gg=new T.PlaneGeometry(1+hash(s+k*3+x)*5,.35).translate(-3.5+hash(s+k)*1,1.7-k*.8,.02).rotateY(x<0?Math.PI/2:-Math.PI/2).translate(x,F+15,point(s+45).z);b.geometry(gg,0xbae6fd,0,'holo');}
    }
  });
  batch(group,'hub-hall-windows',materials,b=>{
    for(const s of shell.filter(s=>s.kind==='glasswall'))b.box(s.x,(F+6+hub.roof-8)/2,s.z,.3,hub.roof-8-F-6,s.d,0xbcd7ea,1,'glass');
  });
  batch(group,'hub-hall-floor',materials,b=>{
    b.box(0,F-.25,point(1078).z,2*hub.inner,.5,756,0xe2e7ee,3);
    b.drum(dome.x,F-.25,dome.z,dome.radius,dome.radius,.5,72,0xdfe5ec,3);
  });
  // Jammer masts (lattice-like mast, rose emitters) and their bases; a broken mast shows its stub.
  batch(group,'hub-jammer-base',materials,b=>{for(const j of jammers)b.box(...boxOf(j.base,0x475569,4));});
  const masts=jammers.map(j=>batch(group,'hub-jammer-mast-'+j.id.slice(-1),materials,b=>{
    b.box(...boxOf(j.mast,0x334155,4));
    for(let y=j.mast.bottom+3;y<j.mast.h;y+=4)b.box(j.x,y,j.z,4.3,.3,4.3,0xf472b6,2,'emit');
    b.box(j.x,j.mast.h+.6,j.z,1,1.2,1,0xf472b6,1,'emit');
  }));
  // Doors: shutters that rise (their blocks rise with them).
  const shutter=(id,d)=>batch(group,id,materials,b=>{b.box(0,0,0,d.w,d.h-d.bottom,d.d,0xcbd5e1,2);b.box(0,-(d.h-d.bottom)/2+1.2,-d.d/2-.05,d.w*.8,.5,.1,0xf472b6,1,'emit');});
  const doorMeshes={entry:shutter('hub-door-entry',doors.entry),exit:shutter('hub-door-exit',doors.exit)};
  // The dome: drum segments (turned boxes), the faceted vault bands, the cap; all painted glass in metal frames.
  const drumMesh=new T.InstancedMesh(new T.BoxGeometry(1,1,1),surface,drum.length);
  withKind(drumMesh.geometry,0xeef2f6,7);
  drum.forEach((d,i)=>{identity.position.set(d.x,(d.bottom+d.h)/2,d.z);identity.rotation.set(0,d.angle,0);identity.scale.set(d.w,d.h-d.bottom,d.d);identity.updateMatrix();drumMesh.setMatrixAt(i,identity.matrix);});
  drumMesh.name='hub-dome-drum';
  const vault=new T.Group();vault.name='hub-dome-vault';group.add(vault);
  const vaultMat=surface.clone();vaultMat.side=T.DoubleSide;vaultMat.onBeforeCompile=surface.onBeforeCompile;vaultMat.customProgramCacheKey=()=>surface.customProgramCacheKey()+'-2s';
  dome.vault.slice(0,-1).forEach(([r0,y0],j)=>{
    const [r1,y1]=dome.vault[j+1],n=36,pos=[];
    for(let i=0;i<n;i++){
      const a0=i/n*Math.PI*2,a1=(i+1)/n*Math.PI*2,p=(r,a,y)=>[dome.x+Math.sin(a)*r,y,dome.z+Math.cos(a)*r];
      // Inner faces (seen from inside) as two triangles per facet, wound toward the centre.
      pos.push(...p(r0,a0,y0),...p(r1,a1,y1),...p(r0,a1,y0), ...p(r0,a0,y0),...p(r1,a0,y1),...p(r1,a1,y1));
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.computeVertexNormals();
    withKind(g,0xeef2f6,7);
    const mesh=new T.Mesh(g,vaultMat);mesh.name='hub-dome-vault-band-'+j;vault.add(mesh);
  });
  const capSource=new T.CylinderGeometry(dome.cap.r,dome.cap.r,dome.cap.h-dome.cap.bottom,36).translate(0,(dome.cap.h+dome.cap.bottom)/2,0);
  const capGeometry=withKind(capSource.toNonIndexed(),0xeef2f6,7);capSource.dispose();
  const cap=new T.Mesh(capGeometry,surface);
  cap.position.set(dome.x,0,dome.z);cap.name='hub-dome-cap';
  batch(group,'hub-dome-ribs',materials,b=>{
    for(let i=0;i<12;i++){const a=i/12*Math.PI*2+Math.PI/36,r=dome.radius-.3;
      b.box(dome.x+Math.sin(a)*r,(F+dome.drum)/2,dome.z+Math.cos(a)*r,.5,dome.drum-F-4,.3,i%3?0x7dd3fc:0xf472b6,2,'emit',a);}
    // Oculus light rings (key art) just inside the vault: a bright white ring round the cap, thin cyan rings below.
    b.geometry(new T.TorusGeometry(dome.cap.r+1.2,.9,6,96).rotateX(Math.PI/2),0xf0f9ff,3,'emit',dome.x,dome.cap.bottom-1.2,dome.z);
    for(const [r,y] of [[dome.vault[3][0]-1.6,dome.vault[3][1]-1.4],[dome.vault[2][0]-1.8,dome.vault[2][1]-1.6],[dome.vault[1][0]-1.8,dome.vault[1][1]-1.4]])
      b.geometry(new T.TorusGeometry(r,.35,4,120).rotateX(Math.PI/2),0x7dd3fc,0,'emit',dome.x,y,dome.z);
  });
  // Snow blown in against the drum base (low drifts under knee height, no colliders) and the broken floor slabs that
  // lie tilted round the opening once the seal breaks.
  const drifts=(()=>{
    const g=withKind(new T.SphereGeometry(1,12,5,0,Math.PI*2,0,Math.PI/2).toNonIndexed(),0xeef2f6,5);
    const list=[];for(let i=0;i<30;i++){const a=hash(i*3.3)*Math.PI*2;if(Math.abs(Math.atan2(Math.sin(a),Math.cos(a)))<.2)continue;list.push(a);}
    const mesh=new T.InstancedMesh(g,surface,list.length);
    list.forEach((a,i)=>{const r=dome.radius-6-hash(i*7.1)*7,s=7+hash(i*5.3)*10;identity.position.set(dome.x+Math.sin(a)*r,F-.1,dome.z+Math.cos(a)*r);
      identity.rotation.set(0,a,0);identity.scale.set(s*.55,.9,s);identity.updateMatrix();mesh.setMatrixAt(i,identity.matrix);});
    mesh.name='hub-dome-snowdrift';return mesh;
  })();
  const rubble=(()=>{
    const mesh=new T.InstancedMesh(withKind(new T.BoxGeometry(1,1,1).toNonIndexed(),0xb8c0cb,3),surface,22);
    for(let i=0;i<22;i++){const a=i/22*Math.PI*2+hash(i)*.2,r=monolith.seal-2+hash(i*2.7)*7;
      identity.position.set(monolith.x+Math.sin(a)*r,F+.25,monolith.z+Math.cos(a)*r);identity.rotation.set((hash(i*4.4)-.5)*.5,a,(hash(i*6.6)-.5)*.4);
      identity.scale.set(4+hash(i*8.8)*5,.7,3+hash(i*9.9)*4);identity.updateMatrix();mesh.setMatrixAt(i,identity.matrix);}
    mesh.name='hub-dome-rubble';mesh.visible=false;return mesh;
  })();
  // Vault cracks (the ceasefire breaks the dome's shell: light seams spreading over the facets).
  const crackMat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
    uniforms:{grow:{value:0},clock:state.clock},
    vertexShader:'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform float grow,clock;varying vec3 vP;${noiseGlsl}
      void main(){vec2 q=vP.xz*.035;float n=hbFbm(q*3.+vec2(vP.y*.02));float c=1.-smoothstep(.0,.018,abs(n-.5));
        float reach=smoothstep(grow*160.,grow*160.-30.,length(vP.xz-vec2(${dome.x.toFixed(1)},${dome.z.toFixed(1)})));if(c*reach<.02)discard;
        gl_FragColor=vec4(vec3(.8,.86,.95)*c*reach*(.35+.15*sin(clock*3.+n*20.)),c*reach*.5);}`});
  const cracks=new T.Group();cracks.name='hub-fx-vault-cracks-glow';group.add(cracks);
  for(const band of vault.children){const m=new T.Mesh(band.geometry,crackMat);m.name='hub-fx-crack-glow';m.renderOrder=2;cracks.add(m);}
  cracks.visible=false;
  const mono=monolithMesh(),seal=sealPanel(),shardMesh=shards();
  const motes=snowLayer(state,'hub-snow-mote',{count:2000,size:150,box:[120,70],near:0,far:62,alpha:.82,speed:14});
  const veils=snowLayer(state,'hub-snow-drift-mote',{count:150,size:2600,box:[220,90],near:20,far:115,alpha:.13,speed:22});
  const sky=skyDome(state,sun);
  const snipe=lines('hub-fx-sniper-laser',4,sniperMaterial()),marks=lines('hub-fx-marker-laser',4,sniperMaterial());
  const pulse=rings('hub-fx-pulse-glow',16,0x7dd3fc,.7),rosePulse=rings('hub-fx-ring-glow',8,0xf472b6,.75);
  const glints=lines('hub-fx-glint-flash',2,new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.9,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
  group.add(sky,ground,pineField,outsidePines,outsideRocks,drumMesh,cap,drifts,rubble,mono,seal,shardMesh,motes,veils,snipe,marks,pulse,rosePulse,glints);
  // Blackout: the scene lights, the shared field light and the fog fade together (restored on dispose).
  const lights=[];let fieldBase=null;
  const captureLights=()=>{
    if(lights.length||!scene)return;
    scene.traverse(o=>{if(o.isLight)lights.push([o,o.intensity]);});
    fieldBase={key:fieldLight.fieldKey.value.clone(),shade:fieldLight.fieldShade.value.clone()};
  };
  let closed=false;
  return {
    async prepare(){await prepareExaoneKit();},
    update(run){
      if(closed)return;
      claimScene();captureLights();
      const t=run.combatComplete?run.flightTime??run.time:run.time,a=run.actor,s=run.hub,st=station(a.z);
      state.clock.value=t;
      motes.material.uniforms.origin.value.set(a.x,a.y,a.z);veils.material.uniforms.origin.value.set(a.x,a.y,a.z);
      // Indoors the wind drops (the hall); in the dome only after the vault cracks.
      const indoor=st>702&&st<1455,inDomeNow=st>=1455;
      motes.visible=!indoor&&(!inDomeNow||s?.ceaseAt!=null);
      veils.visible=!indoor&&!inDomeNow;
      motes.material.uniforms.wind.value=inDomeNow?.25:1;
      hallHolo.visible=st>690&&st<1470;
      // Doors.
      for(const [key,mesh] of Object.entries(doorMeshes)){
        const d=s?.doors?.[key]??doors[key];
        mesh.position.set(d.x,(d.bottom+d.h)/2,d.z);mesh.scale.set(1,Math.max(.02,(d.h-d.bottom)/(doors[key].h-doors[key].bottom)),1);
        mesh.visible=d.h-d.bottom>.6;
      }
      // Jammer masts: a destroyed tower hides its mast (the stub base stays).
      jammers.forEach((j,i)=>{const u=run.units.find(v=>v.id===j.id);masts[i].visible=!(u&&u.hp<=0)&&!run.priorDefeats?.has(j.id);});
      // Monolith rise and the seal.
      const m=s?.monolith;
      mono.position.y=m?m.h:F-.6;mono.visible=Boolean(m&&m.h>F-.5);
      const broke=s?.sealBreakAt!=null&&t>=s.sealBreakAt;
      seal.visible=!broke;rubble.visible=broke;
      shardMesh.count=0;
      if(broke){
        const age=t-s.sealBreakAt;
        for(let i=0;i<48&&age<3.2;i++){
          const ang=i*2.39996,r=4+hash(i)*monolith.seal*.9,v=6+hash(i*3.3)*14;
          identity.position.set(monolith.x+Math.cos(ang)*(r+age*v*.6),F+Math.max(0,v*age-9.8*age*age*.9)+.3,monolith.z+Math.sin(ang)*(r+age*v*.6));
          identity.rotation.set(age*3+i,age*2,i);const sz=(1.2+hash(i*5.1)*2.6)*Math.max(0,1-age/3.2);identity.scale.set(sz,.25,sz*.7);identity.updateMatrix();
          shardMesh.setMatrixAt(shardMesh.count++,identity.matrix);
        }
        shardMesh.instanceMatrix.needsUpdate=true;
      }
      cracks.visible=Boolean(s?.ceaseAt!=null);
      if(cracks.visible)crackMat.uniforms.grow.value=Math.min(1,(t-s.ceaseAt)/4);
      // The blackout ramp (1.6 s to 22 % light).
      const dim=s?.ceaseAt!=null?1-.78*Math.min(1,(t-s.ceaseAt)/1.6):1;
      state.dim.value=dim;
      for(const [light,base] of lights)light.intensity=base*dim;
      if(fieldBase){fieldLight.fieldKey.value.copy(fieldBase.key).multiplyScalar(dim);fieldLight.fieldShade.value.copy(fieldBase.shade).multiplyScalar(.35+.65*dim);}
      fog.color.copy(fogBase).multiplyScalar(.2+.8*dim);
      emit.color.setScalar(.25+.75*dim);
      // FX: the warned sight line (danger red; thin while tracking, thick and blinking once locked).
      snipe.count=marks.count=glints.count=pulse.count=rosePulse.count=0;
      const shot=run.announcedShots?.find(r=>r.id===snipeId);
      const eye={x:a.x,y:a.y+a.center,z:a.z};
      if(shot?.line){
        const end=sniperLineEnd(shot.line,eye,shot.miss?0:6);
        const style=sniperLineStyle(shot.line,shot.blink);
        if(end)link(snipe,shot.line.start,end,style.width*(st<700?3.2:1.6),0xff4a3a,style.strength);
        link(glints,shot.line.start,{...shot.line.start,y:shot.line.start.y+.01},1.6+Math.sin(t*20),0xff8a7a,1);
      }
      // Drone markers: a steady red laser from the drone's emitter to the pilot.
      for(const u of run.units)if(u.marking!=null&&u.hp>0&&!u.departed){
        const k=Math.min(1,(run.time-u.marking)/1.8);
        link(marks,center(u),eye,.06+.1*k,0xff4a3a,.5+.5*k);
      }
      // Pulses: jammer and ECM rings (ice blue), the Tri-Wing ring (rose) at Exaone.
      for(const e of run.hub?.effects??[]){
        const age=t-e.at;if(age>1.4)continue;
        if(e.type==='ring')ringAt(rosePulse,e.pos.x,e.pos.y,e.pos.z,6+age*70,Math.PI/2,e.yaw??0);
        else ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,3+age*(e.type==='jam'?100:68));
      }
      snipe.instanceMatrix.needsUpdate=marks.instanceMatrix.needsUpdate=glints.instanceMatrix.needsUpdate=true;
      if(snipe.instanceColor)snipe.instanceColor.needsUpdate=true;if(marks.instanceColor)marks.instanceColor.needsUpdate=true;
      if(glints.instanceColor)glints.instanceColor.needsUpdate=true;
      pulse.instanceMatrix.needsUpdate=rosePulse.instanceMatrix.needsUpdate=true;
    },
    dispose(){
      closed=true;
      for(const [light,base] of lights)light.intensity=base;
      if(fieldBase){fieldLight.fieldKey.value.copy(fieldBase.key);fieldLight.fieldShade.value.copy(fieldBase.shade);}
      if(baseSky)baseSky.visible=baseSky.userData.hubWasVisible??true;
      group.traverse(o=>{if(o.isMesh||o.isPoints){o.geometry?.dispose();for(const m of [o.material].flat())m?.dispose?.();}});
      group.removeFromParent();
      if(scene?.fog===fog)scene.fog=priorFog??null;
    },
  };
}
export const hubFieldNames={perchId,exaoneId};
