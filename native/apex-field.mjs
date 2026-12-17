// S11-A chapter 11 field: the white ceramic Apex Frontier headquarters. The security lobby (mirror marble, the Apex emblem
// hologram), the optical-fibre glass shaft (light columns rushing upward, cargo lifts, terminal ledges) and the Omni
// celestial chamber (mirror water floor, the hovering moon ring, platinum pillars). Gpi's panel tells and beams.
// No dynamic lights (emissive / additive only), no full-screen post effect, no new HUD element. Red only for danger.
// Every solid is drawn from the layout numbers (apex-layout.mjs); the round ones give their colliders to the extractor.
// S11-POLISH (key art): opal ceramic with grouted seams, fake bevels, gloss and wear (S2); coffered ceiling light panels;
// the glass curtain walls over the galleries with the night city beyond (ray-cast skyline, no geometry); mirror marble
// and mirror water that reflect the ceiling panels, the walls, the columns, the pillars, the emblem and the dome by ray
// math (no second render); server racks (authored blocks), the security scanner gates' light curtains, fibre bundles up
// the shaft, and the chamber's constellations and orbit rings. Darker platinum bands give the white rooms depth.
import * as T from 'three';
import {gpiId,gpiPanels,gpiRules,guardRules} from './apex-combat.mjs';
import {livePanels,panelState} from './dots-panels.mjs';
import {blocks,columns,dome,gateShutter,hatchLeaves,ink,lifts,lobby,pillars,point,shaft,station,terminals} from './apex-layout.mjs';

const identity=new T.Object3D();
const hash=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
const f1=v=>Number(v).toFixed(1);
const rearZ=point(lobby.s0).z,emblemS=261,emblemY=3+13*1.35;
const glsl=`
float axHash(vec2 p){p=mod(p,289.);vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float axNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(axHash(i),axHash(i+vec2(1,0)),f.x),mix(axHash(i+vec2(0,1)),axHash(i+vec2(1,1)),f.x),f.y);}
float axEdge(float u,float span){float f=fract(u/span);return min(f,1.-f)*span;}
// Lobby glass curtain walls: 0 none, .5 mullion, 1 pane (side walls over the galleries, the rear wall above 8 m).
float axGlass(vec3 w,vec3 n){
  vec3 a=abs(n);
  bool side=a.x>.5&&abs(abs(w.x)-${f1(lobby.half)})<.6&&w.x*n.x<0.&&w.y>40.&&w.y<97.;
  bool rear=a.z>.5&&abs(w.z-${f1(rearZ)})<.6&&n.z<0.&&w.y>8.&&w.y<97.;
  if(!side&&!rear)return 0.;
  float u=side?w.z:w.x;
  return min(axEdge(u,7.),axEdge(w.y-1.,9.5))<.24?.5:1.;
}
// The night city beyond the glass: two skyline layers on planes behind the wall, lit windows, a horizon glow.
vec3 axCity(vec3 w,vec3 n){
  vec3 v=normalize(w-cameraPosition);
  bool rear=abs(n.z)>.5;
  float side=sign(w.x);
  vec3 col=vec3(0.);
  for(int L=0;L<2;L++){
    float D=L==0?210.:560.;
    float t=rear?(${f1(rearZ)}+D-cameraPosition.z)/max(v.z,1e-3):(side*(${f1(lobby.half)}+D)-cameraPosition.x)/(abs(v.x)>1e-3?v.x:side*1e-3);
    vec3 h=cameraPosition+v*max(t,0.);
    float u=rear?h.x:h.z,wdt=L==0?26.:38.,bi=floor(u/wdt),fx=fract(u/wdt);
    float top=(L==0?-6.:40.)+axHash(vec2(bi,float(L)*7.+3.))*(L==0?190.:320.);
    if(h.y<top&&fx>.07&&fx<.93){
      vec2 wc=vec2(u/2.6,h.y/3.4),wf=fract(wc);
      float win=step(.22,wf.x)*step(wf.x,.78)*step(.28,wf.y)*step(wf.y,.74);
      float lit=step(L==0?.56:.64,axHash(floor(wc)+bi*1.7));
      vec3 lamp=mix(vec3(1.,.80,.52),vec3(.62,.88,1.),step(.6,axHash(floor(wc)*.37+bi)));
      col=(L==0?vec3(.035,.05,.075):vec3(.028,.042,.075))+lamp*win*lit*(L==0?.95:.55);
      col+=vec3(.72,.88,1.)*(1.-smoothstep(0.,.7,abs(h.y-top+1.2)))*.35;
      return col;
    }
    if(L==1)col=mix(vec3(.11,.22,.33),vec3(.012,.025,.06),smoothstep(-30.,300.,h.y));
  }
  return col;
}
// The chamber dome's tone (diffuse look) and its own light, shared by the dome and its reflection in the water.
vec3 axDomeBase(float az,float el){
  vec3 c=mix(vec3(.23,.28,.35),vec3(.30,.35,.43),smoothstep(.3,.7,el));
  c=mix(c,vec3(.40,.46,.55),smoothstep(.85,1.2,el));
  c=mix(c,vec3(.92,.95,.98),smoothstep(1.3,1.43,el));
  float pa=fract(az/6.2832*96.),pe=fract(el/1.5708*27.);
  float seam=1.-smoothstep(.0,.035,min(min(pa,1.-pa),min(pe,1.-pe)));
  c*=1.-.22*seam*(1.-smoothstep(1.,1.4,el));
  float rib=fract(az/6.2832*32.),ribD=min(rib,1.-rib);
  float ring=fract(el/1.5708*9.),ringD=min(ring,1.-ring);
  c=mix(c,vec3(.34,.40,.48),(1.-smoothstep(.008,.02,ribD))*.85);
  c=mix(c,vec3(.42,.48,.56),(1.-smoothstep(.012,.035,ringD))*.75);
  c*=1.-.07*axNoise(vec2(az*40.,el*30.));
  return c;
}
vec3 axDomeGlow(float az,float el,float y){
  float cell=az/6.2832*32.+.5,ribD=abs(fract(cell)-.5);
  float cyanRib=step(.5,fract(floor(cell)/4.+.13))*(1.-smoothstep(.004,.012,ribD))*(1.-smoothstep(.25,.95,el));
  vec3 g=vec3(.70,.86,1.)*smoothstep(1.25,1.5,el)*.5;
  g+=vec3(.25,.8,1.)*cyanRib*1.5;
  g+=vec3(.5,.85,1.)*step(.985,fract(y/22.))*.45;
  g+=vec3(.25,.8,1.)*(1.-smoothstep(0.,.5,abs(y-2.6)))*1.3;
  return g;
}
`;
function eyeClip(material,tag){
  const compile=material.onBeforeCompile;
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace(/void main\s*\(\s*\)\s*\{/,'$&\nif(gl_FragCoord.w>1.)discard;\n');
  };
  material.customProgramCacheKey=()=>'apex-'+tag+'-v2';
  return material;
}
// --- white ceramic panels (S2: grouted seams with a fake bevel lip, gloss at grazing angles, light wear) -----------------
// aStyle: x panel size, y trim (walls: band strength; galleries/ledges: their top height), z wear seed, w kind:
// 0 wall, 1 ceiling, 2 floor slab, 3 console (terminal, pylon, scanner foot, desk, plinth, lift), 4 shutter, 5 server rack,
// 6 column / pillar, 7 gallery / ledge.
function ceramic(clock){
  const m=new T.MeshStandardMaterial({color:0xffffff,roughness:.32,metalness:.08});
  m.onBeforeCompile=shader=>{
    shader.uniforms.axClock=clock;
    shader.vertexShader='attribute vec4 aStyle;varying vec4 axStyle;varying vec3 axWorld;varying vec3 axN;\n'+
      shader.vertexShader.replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
      vec4 axw=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      axw=instanceMatrix*axw;
      #endif
      axWorld=(modelMatrix*axw).xyz;axStyle=aStyle;
      mat3 axm=mat3(modelMatrix);
      #ifdef USE_INSTANCING
      axm=axm*mat3(instanceMatrix);
      #endif
      axN=normalize(axm*objectNormal);`);
    shader.fragmentShader='uniform float axClock;varying vec4 axStyle;varying vec3 axWorld;varying vec3 axN;\n'+glsl+
      shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 an=abs(axN);float kind=axStyle.w;
      vec2 uv=an.y>.5?axWorld.xz:an.x>.5?axWorld.zy:axWorld.xy;
      float size=max(axStyle.x,1.);
      vec2 cell=floor(uv/size),f=fract(uv/size),g=min(f,1.-f)*size;
      float e=min(g.x,g.y);
      float seam=1.-smoothstep(.03,.10,e);
      float lip=smoothstep(.10,.16,e)*(1.-smoothstep(.16,.34,e));
      vec3 c=mix(vec3(.79,.82,.86),vec3(.95,.96,.975),axNoise(cell*1.7+axStyle.z));
      float glass=0.;
      if(kind<.5){
        if(an.y<.5){
          float u2=an.x>.5?axWorld.z:axWorld.x;
          c=mix(c,vec3(.64,.69,.76),1.-smoothstep(1.0,1.3,axEdge(u2-12.,24.)));
          if(axWorld.y>-.1&&axWorld.y<1.4)c=vec3(.30,.34,.40);
          glass=axGlass(axWorld,axN);
          if(glass>.25&&glass<.75)c=vec3(.74,.78,.85);
        }
        c=mix(c,vec3(.68,.72,.79),axStyle.y*step(.94,fract(axWorld.y/12.+.03)));
      }
      if(kind>.5&&kind<1.5&&axN.y<-.5){
        vec2 q=vec2(axEdge(axWorld.x,18.),axEdge(axWorld.z,14.));
        c=min(q.x,q.y)>2.2?vec3(.93,.95,.98):vec3(.70,.74,.80);
      }
      if(kind>2.5&&kind<3.5)c=vec3(.20,.24,.30)*(.9+.2*axNoise(cell));
      if(kind>3.5&&kind<4.5)c=vec3(.62,.66,.72);
      if(kind>4.5&&kind<5.5){
        if(an.y<.5){
          float u=an.x>.5?axWorld.z:axWorld.x;
          c=vec3(.085,.10,.13);
          if(axEdge(u,1.2)<.06||axEdge(axWorld.y,2.5)<.04)c=vec3(.30,.34,.41);
        }else c=vec3(.34,.38,.45);
        seam=0.;
      }
      if(kind>5.5&&kind<6.5){
        float yl=axWorld.y>300.?axWorld.y-${f1(dome.floor)}:axWorld.y;
        if(yl<1.8||(axWorld.y>300.&&yl>63.5))c=vec3(.40,.45,.52);
      }
      if(kind>6.5&&axN.y<-.5)c*=.80;
      c*=1.-.45*seam;c*=1.+.08*lip;
      float wear=smoothstep(.72,.96,axNoise(uv*.35+axStyle.z*3.))*.09;
      c*=1.-wear-.05*seam*axNoise(uv*3.1);
      if(glass>.75)c=vec3(.018,.025,.035);
      diffuseColor.rgb=c;`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=clamp(.20+.28*axNoise(axWorld.xz*.21+axWorld.y*.1),.16,.55);
      if(axStyle.w>4.5&&axStyle.w<5.5)roughnessFactor=.4;`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      {
        vec3 an2=abs(axN);float kind=axStyle.w;
        vec3 vv=normalize(axWorld-cameraPosition),nn=normalize(axN);
        float fres=pow(1.-clamp(dot(-vv,nn),0.,1.),4.);
        vec3 rr=reflect(vv,nn);
        // Gloss: the coffered ceiling light above, the dim floor below, at grazing angles (no environment map).
        float envL=rr.y>0.?.40+.60*step(.55,fract(rr.x*2.1+rr.z*1.3)):.16;
        if(kind<4.5||kind>5.5)totalEmissiveRadiance+=vec3(.80,.88,.98)*fres*envL*(kind>2.5&&kind<3.5?.45:.24);
        if(kind<.5&&an2.y<.5){
          float glass=axGlass(axWorld,axN);
          if(glass>.75)totalEmissiveRadiance+=axCity(axWorld,axN)+vec3(.55,.70,.85)*fres*.18;
          else{
            float u2=an2.x>.5?axWorld.z:axWorld.x;
            float seamL=1.-smoothstep(.0,.5,axEdge(u2-12.,24.));
            totalEmissiveRadiance+=vec3(.86,.93,1.)*seamL*.5*step(2.,axWorld.y)*step(glass,.1);
            totalEmissiveRadiance+=vec3(.22,.74,.98)*(1.-smoothstep(.0,.35,abs(axWorld.y-38.)))*.9;
            totalEmissiveRadiance+=vec3(.22,.74,.98)*(1.-smoothstep(.0,.12,abs(axWorld.y-1.55)))*.8;
          }
        }
        // Coffered ceiling: big light panels with a thin moon-cyan outline (천장 광원 판).
        if(kind>.5&&kind<1.5&&axN.y<-.5){
          vec2 q=vec2(axEdge(axWorld.x,18.),axEdge(axWorld.z,14.));float m=min(q.x,q.y);
          totalEmissiveRadiance+=vec3(.95,.97,1.)*step(2.2,m)*.9+vec3(.22,.74,.98)*(1.-smoothstep(.0,.25,abs(m-1.95)))*.6;
        }
        if(kind>2.5&&kind<3.5)totalEmissiveRadiance+=vec3(.22,.74,.98)*step(.92,fract(axWorld.y*1.6))*.9;
        if(kind>3.5&&kind<4.5){float sweep=step(.9,fract(axWorld.y*.25-axClock*.6));totalEmissiveRadiance+=vec3(.96,.25,.37)*sweep*.55;}
        // Server racks: blinking status lamps on the cabinet fronts and a cyan strip on top.
        if(kind>4.5&&kind<5.5&&an2.y<.5){
          float u=an2.x>.5?axWorld.z:axWorld.x;
          vec2 q=vec2(u/1.2,axWorld.y/.42),fq=fract(q),id=floor(q);
          float led=step(.74,fq.x)*step(fq.x,.9)*step(.32,fq.y)*step(fq.y,.68)*step(.6,axWorld.y)*step(axWorld.y,9.);
          float blink=step(.3,fract(axClock*(.5+axHash(id*1.3)*2.)+axHash(id*.7)));
          vec3 lc=axHash(id*2.1)>.82?vec3(.95,.97,1.):vec3(.25,.80,1.);
          totalEmissiveRadiance+=lc*led*step(.42,axHash(id))*blink*1.5;
          totalEmissiveRadiance+=vec3(.22,.74,.98)*(1.-smoothstep(.0,.09,abs(axWorld.y-9.45)))*1.1;
        }
        // Columns and pillars: inset vertical moon-cyan light lines (key art).
        if(kind>5.5&&kind<6.5&&an2.y<.5){
          float yl=axWorld.y>300.?axWorld.y-${f1(dome.floor)}:axWorld.y;
          float k=fract(atan(axN.z,axN.x)/6.2832*6.+.5);
          totalEmissiveRadiance+=vec3(.25,.80,1.)*(1.-smoothstep(.015,.04,abs(k-.5)))*step(2.4,yl)*(axWorld.y>300.?step(yl,62.5):1.)*1.2;
        }
        // Galleries and shaft ledges: cyan edge lines on the faces, round downlights underneath.
        if(kind>6.5){
          if(an2.y<.5)totalEmissiveRadiance+=vec3(.22,.74,.98)*(1.-smoothstep(.0,.16,abs(axWorld.y-axStyle.y+.45)))*1.1
            +vec3(.85,.93,1.)*(1.-smoothstep(.0,.1,abs(axWorld.y-axStyle.y+1.7)))*.5;
          if(axN.y<-.5){vec2 q=fract(axWorld.xz/8.)-.5;totalEmissiveRadiance+=vec3(.95,.97,1.)*(1.-smoothstep(.06,.1,length(q)))*.9;}
        }
      }`);
  };
  return eyeClip(m,'ceramic');
}
function boxes(name,rows,material,style){
  const geometry=new T.BoxGeometry(1,1,1).translate(0,.5,0);
  const mesh=new T.InstancedMesh(geometry,material,rows.length);
  const look=new Float32Array(rows.length*4);
  rows.forEach((b,i)=>{
    identity.position.set(b.x,b.bottom??0,b.z);identity.rotation.set(0,b.yaw??0,0);identity.scale.set(b.w,b.h-(b.bottom??0),b.d);identity.updateMatrix();
    mesh.setMatrixAt(i,identity.matrix);look.set(style(b,i),i*4);
  });
  geometry.setAttribute('aStyle',new T.InstancedBufferAttribute(look,4));
  mesh.name=name;mesh.frustumCulled=false;
  return mesh;
}
function cylinders(name,rows,material,style,segments=24){
  const geometry=new T.CylinderGeometry(1,1,1,segments,1).translate(0,.5,0);
  const mesh=new T.InstancedMesh(geometry,material,rows.length);
  const look=new Float32Array(rows.length*4);
  rows.forEach((c,i)=>{
    identity.position.set(c.x,c.bottom??0,c.z);identity.rotation.set(0,0,0);identity.scale.set(c.r,c.h-(c.bottom??0),c.r);identity.updateMatrix();
    mesh.setMatrixAt(i,identity.matrix);look.set(style(c,i),i*4);
  });
  geometry.setAttribute('aStyle',new T.InstancedBufferAttribute(look,4));
  mesh.name=name;mesh.frustumCulled=false;
  return mesh;
}
// --- floors: mirror marble (lobby, ramp, terrace) and the shaft floor. The reflection is ray math against the drawn
// numbers: the coffered ceiling, the side walls (glass, cyan band, pilasters), the gallery fronts, the eight columns,
// the emblem hologram; in the shaft the glass cylinder with its fibre lanes.
function marble(clock){
  const m=new T.MeshStandardMaterial({color:0xffffff,roughness:.10,metalness:.05});
  const colRows=columns.map(c=>`vec2(${f1(c.x)},${f1(c.z)})`).join(',');
  m.onBeforeCompile=shader=>{
    shader.uniforms.axClock=clock;
    shader.vertexShader='varying vec3 axWorld;\n'+shader.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\naxWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader='uniform float axClock;varying vec3 axWorld;\n'+glsl+`
      const vec2 axCols[${columns.length}]=vec2[](${colRows});
      vec3 axLobbyMirror(vec3 p,vec3 rr){
        if(rr.y<=.004)return vec3(.28,.31,.36);
        float t=(${f1(lobby.ceiling)}-p.y)/rr.y,sx=rr.x<0.?-1.:1.;
        int hit=0;
        if(abs(rr.x)>1e-4){
          float tw=(sx*${f1(lobby.half)}-p.x)/rr.x;if(tw>0.&&tw<t){t=tw;hit=1;}
          float tg=(sx*64.-p.x)/rr.x;vec3 h=p+rr*tg;float s=${f1(600)}-h.z;
          if(tg>0.&&tg<t&&h.y>32.&&h.y<36.&&s>40.&&s<440.){t=tg;hit=2;}
        }
        vec3 h=p+rr*t,col;
        if(hit==0){vec2 q=vec2(axEdge(h.x,18.),axEdge(h.z,14.));col=min(q.x,q.y)>2.2?vec3(.80,.83,.88):vec3(.36,.40,.46);}
        else if(hit==2)col=vec3(.78,.82,.88)+vec3(.22,.74,.98)*(1.-smoothstep(0.,.3,abs(h.y-35.55)))*1.3;
        else if(h.y>40.&&h.y<97.){
          float mull=min(axEdge(h.z,7.),axEdge(h.y-1.,9.5));
          col=mull<.28?vec3(.70,.75,.82):vec3(.03,.05,.09)+vec3(1.,.85,.62)*step(.8,axHash(floor(vec2(h.z/2.6,h.y/3.4))))*.3;
        }else{
          col=vec3(.82,.85,.90)*(h.y<1.4?.4:1.)+vec3(.86,.93,1.)*(1.-smoothstep(0.,.6,axEdge(h.z-12.,24.)))*.45;
          col+=vec3(.22,.74,.98)*(1.-smoothstep(0.,.4,abs(h.y-38.)))*1.2;
          if(h.y<10.&&abs(h.x)>78.)col=vec3(.10,.12,.15)+vec3(.22,.74,.98)*(1.-smoothstep(0.,.25,abs(h.y-9.45)))*1.1;
        }
        // The eight nave columns.
        vec2 o=p.xz,d=normalize(rr.xz);float k=max(length(rr.xz),1e-4);
        for(int i=0;i<${columns.length};i++){
          vec2 oc=o-axCols[i];float b=dot(oc,d),cc=dot(oc,oc)-9.,disc=b*b-cc;
          if(disc>0.){float th=-b-sqrt(disc),tt=th/k;
            if(th>0.&&tt<t&&p.y+rr.y*tt<${f1(lobby.ceiling)}){t=tt;vec2 nrm=normalize(oc+d*th);
              float kk=fract(atan(nrm.y,nrm.x)/6.2832*6.+.5);
              col=vec3(.80,.84,.90)*(.72+.28*max(0.,-dot(nrm,d)))+vec3(.25,.8,1.)*(1.-smoothstep(.02,.06,abs(kk-.5)))*1.2;}}
        }
        // The emblem hologram: rings around its axis.
        vec3 E=vec3(0.,${f1(emblemY)},${f1(point(emblemS).z)});float tE=dot(E-p,rr);
        if(tE>0.&&tE<t){float dist=length(p+rr*tE-E);col+=vec3(.35,.82,1.)*(exp(-pow((dist-11.5)/2.2,2.))*1.1+exp(-dist*dist/70.)*.45);}
        return col;
      }
      vec3 axShaftMirror(vec3 p,vec3 rr){
        vec2 c=vec2(${f1(shaft.x)},${f1(shaft.z)}),o=p.xz-c,d=normalize(rr.xz);float k=max(length(rr.xz),1e-4);
        float b=dot(o,d),cc=dot(o,o)-${f1((shaft.r+1)**2)},th=-b+sqrt(max(b*b-cc,0.)),tt=th/k,y=p.y+rr.y*tt;
        if(rr.y<=.004)return vec3(.2,.24,.3);
        if(y<${f1(shaft.gateTop)})return vec3(.78,.82,.88)*(1.-.35*step(.94,fract(y/12.)));
        if(y>${f1(shaft.top)})return vec3(.30,.34,.40);
        vec2 hp=p.xz+rr.xz*tt;float a=atan(hp.x-c.x,c.y-hp.y),u=a*${f1(shaft.r+1)};
        float lane=floor(u/3.),on=step(.55,axHash(vec2(lane,7.)));
        float pulse=fract((y-axClock*(24.+axHash(vec2(lane,3.))*40.))/(60.+axHash(vec2(lane,9.))*90.)+axHash(vec2(lane,1.)));
        float streak=smoothstep(.0,.08,pulse)*(1.-smoothstep(.08,.35,pulse));
        return vec3(.05,.07,.10)+vec3(.15,.65,1.)*on*(.15+1.4*streak)*(1.-smoothstep(.04,.16,abs(fract(u/3.)-.5)));
      }
      `+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 p=axWorld.xz;float s=${f1(600)}-p.y;
      vec2 t=fract(p/vec2(8.,8.));float grout=1.-smoothstep(.0,.025,min(min(t.x,1.-t.x),min(t.y,1.-t.y)));
      float vein=smoothstep(.55,.98,axNoise(p*.09+vec2(axNoise(p*.03)*6.,0.)))*.35;
      vec3 c=mix(vec3(.40,.43,.48),vec3(.50,.53,.58),axNoise(floor(p/8.)*1.3))-vein*vec3(.16,.15,.13);
      c*=1.-.30*grout;
      c=mix(c,vec3(.36,.41,.49),step(abs(p.x),10.)*step(s,350.)*.55);
      if(s>${f1(lobby.rampFrom)}&&s<${f1(lobby.rampTo)}){float step2=step(.85,fract((s-${f1(lobby.rampFrom)})/4.5));c*=1.-.28*step2;}
      diffuseColor.rgb=c;`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      {
        vec3 v=normalize(axWorld-cameraPosition);
        vec2 jit=vec2(axNoise(axWorld.xz*.06),axNoise(axWorld.zx*.06))-.5;
        vec3 rr=normalize(reflect(v,vec3(0.,1.,0.))+vec3(jit.x,0.,jit.y)*.01);
        vec2 d=axWorld.xz-vec2(${f1(shaft.x)},${f1(shaft.z)});float r=length(d);
        bool inShaft=r<${f1(shaft.r+1)}&&axWorld.y>${f1(shaft.floor-1)};
        vec3 refl=inShaft?axShaftMirror(axWorld,rr):axLobbyMirror(axWorld,rr);
        float k=.24+.36*pow(1.-abs(v.y),3.);
        totalEmissiveRadiance+=refl*k;
        if(inShaft){float ring=step(.9,fract(r/10.-axClock*.2));totalEmissiveRadiance+=vec3(.25,.75,1.)*ring*.22;}
      }`);
  };
  return eyeClip(m,'marble');
}
// --- the shaft wall: dark glass with optical fibres rushing upward, silver security rings, mullions ------------------------
function fibreGlass(clock){
  const m=new T.MeshStandardMaterial({color:0x10161d,roughness:.08,metalness:.35,side:T.DoubleSide});
  m.onBeforeCompile=shader=>{
    shader.uniforms.axClock=clock;
    shader.vertexShader='varying vec3 axWorld;\n'+shader.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\naxWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader='uniform float axClock;varying vec3 axWorld;\n'+glsl+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float a=atan(axWorld.x-${f1(shaft.x)},${f1(shaft.z)}-axWorld.z);
      float u=a*${f1(shaft.r+1)},y=axWorld.y;
      float mull=step(.965,fract(u/12.));float ring=step(.93,fract(y/40.+.02));
      vec3 c=vec3(.06,.085,.11)+vec3(.02,.03,.04)*axNoise(vec2(u*.05,y*.02));
      c=mix(c,vec3(.80,.84,.89),max(mull,ring)*.85);
      diffuseColor.rgb=c;`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      {
        float a=atan(axWorld.x-${f1(shaft.x)},${f1(shaft.z)}-axWorld.z);
        float u=a*${f1(shaft.r+1)},y=axWorld.y;
        float lane=floor(u/3.);float on=step(.55,axHash(vec2(lane,7.)));
        float x=fract(u/3.);float core=1.-smoothstep(.04,.16,abs(x-.5));
        float speed=24.+axHash(vec2(lane,3.))*40.;
        float pulse=fract((y-axClock*speed)/(60.+axHash(vec2(lane,9.))*90.)+axHash(vec2(lane,1.)));
        float streak=smoothstep(.0,.08,pulse)*(1.-smoothstep(.08,.35,pulse));
        vec3 cyan=mix(vec3(.12,.62,1.),vec3(.75,.95,1.),streak);
        totalEmissiveRadiance+=cyan*core*on*(.18+1.6*streak);
        float ring=step(.93,fract(y/40.+.02));totalEmissiveRadiance+=vec3(.55,.75,.95)*ring*.25;
      }`);
  };
  return eyeClip(m,'fibre');
}
// --- the dome: ceramic panels, ribs and rings, a darker platinum lower band, cyan rib lines, moonlit toward the oculus ----
function domeMaterial(clock){
  const m=new T.MeshStandardMaterial({color:0xffffff,roughness:.4,metalness:.05,side:T.BackSide});
  m.onBeforeCompile=shader=>{
    shader.uniforms.axClock=clock;
    shader.vertexShader='varying vec3 axWorld;\n'+shader.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\naxWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
    const at=`vec3 p=axWorld-vec3(${f1(dome.x)},${f1(dome.floor)},${f1(dome.z)});
      float az=atan(p.x,-p.z),el=asin(clamp(p.y/${f1(dome.r)},0.,1.));`;
    shader.fragmentShader='uniform float axClock;varying vec3 axWorld;\n'+glsl+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      ${at}
      diffuseColor.rgb=axDomeBase(az,el);`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      {
        ${at}
        totalEmissiveRadiance+=axDomeGlow(az,el,p.y)+vec3(.82,.88,.95)*.06;
      }`);
  };
  return eyeClip(m,'dome');
}
// --- the mirror water: the dome, its pillars and the moon ring reflected by ray math (no second render) ----------------
function mirrorWater(clock,haloY,haloR){
  const m=new T.ShaderMaterial({transparent:false,uniforms:{clock,haloY:{value:haloY},haloR:{value:haloR}},
    vertexShader:'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader:`uniform float clock,haloY,haloR;varying vec3 w;
      ${glsl}
      void main(){
        vec3 v=normalize(w-cameraPosition);
        vec2 rip=vec2(axNoise(w.xz*.18+clock*.3),axNoise(w.zx*.18-clock*.27))-.5;
        vec3 n=normalize(vec3(rip.x*.03,1.,rip.y*.03));
        vec3 r=reflect(v,n);
        vec2 c=vec2(${f1(dome.x)},${f1(dome.z)});
        vec3 col=vec3(.12,.15,.19);
        if(r.y>.002){
          vec3 o=w-vec3(c.x,${f1(dome.floor)},c.y);
          float b=dot(o,r),cc=dot(o,o)-${f1(dome.r*dome.r)},tS=-b+sqrt(max(b*b-cc,0.));
          vec3 hp=o+r*tS;
          float el=asin(clamp(hp.y/${f1(dome.r)},0.,1.)),az=atan(hp.x,-hp.z);
          col=el>${(Math.PI/2-Math.asin(dome.oculus/dome.r)).toFixed(3)}?vec3(.86,.94,1.):axDomeBase(az,el)*.82+axDomeGlow(az,el,hp.y);
          // The sixteen platinum pillars (r 138) with their cyan lines.
          vec2 o2=w.xz-c,d2=normalize(r.xz);float k2=max(length(r.xz),1e-4);
          for(int i=0;i<16;i++){
            float a=(float(i)+.5)/16.*6.2832;vec2 pc=vec2(sin(a),-cos(a))*138.,oc=o2-pc;
            float bb=dot(oc,d2),c2=dot(oc,oc)-10.24,disc=bb*bb-c2;
            if(disc>0.){float th=-bb-sqrt(disc),tt=th/k2;
              if(th>0.&&tt<tS&&r.y*tt<66.){tS=tt;vec2 nn=normalize(oc+d2*th);
                float kk=fract(atan(nn.y,nn.x)/6.2832*6.+.5),hy=r.y*tt;
                col=vec3(.72,.77,.84)*(.7+.3*max(0.,-dot(nn,d2)))*(hy<1.8||hy>63.5?.55:1.)+vec3(.25,.8,1.)*(1.-smoothstep(.02,.07,abs(kk-.5)))*step(2.4,hy)*1.3;}}
          }
          float k=(haloY-w.y)/r.y;
          if(k<tS){vec2 h=w.xz+r.xz*k-c;float d=length(h);
            col+=vec3(.55,.85,1.)*(exp(-pow((d-haloR)/2.2,2.))*1.8+exp(-pow((d-haloR)/9.,2.))*.35);}
        }
        float fres=pow(1.-max(0.,-v.y),3.);
        col=mix(vec3(.06,.08,.11),col,.50+.40*fres);
        float edge=smoothstep(${f1(dome.r-14)},${f1(dome.r-2)},length(w.xz-c));
        col=mix(col,vec3(.36,.42,.50),edge*.6);
        col+=vec3(.25,.8,1.)*(1.-smoothstep(.0,.6,abs(length(w.xz-c)-${f1(dome.r-9)})))*.6;
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`});
  return m;
}
function glowMaterial(color,opacity=.6,side=T.DoubleSide){
  return new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending,side,toneMapped:false});
}
// Additive light shader (instancing aware): `body` sets vec3 col and float a from the world position w and the uv.
function lightShader(clock,body){
  return new T.ShaderMaterial({uniforms:{clock},transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,toneMapped:false,
    vertexShader:`varying vec3 w;varying vec2 vUv;void main(){vUv=uv;vec4 p=vec4(position,1.);
      #ifdef USE_INSTANCING
      p=instanceMatrix*p;
      #endif
      p=modelMatrix*p;w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader:`uniform float clock;varying vec3 w;varying vec2 vUv;
      ${glsl}
      void main(){vec3 col=vec3(0.);float a=0.;${body}
        if(gl_FragCoord.w>1.)discard;
        gl_FragColor=vec4(col*a,1.);
        #include <colorspace_fragment>
      }`});
}
// The Apex emblem hologram (원안 '20m 높이의 아펙스 엠블럼 홀로그램'): three counter-turning rings (the key art's knot),
// the chevron mark, the light column and the plinth's halo.
function emblem(){
  const group=new T.Group();group.name='apex-holo-emblem';
  const ringA=new T.Mesh(new T.TorusGeometry(8.5,.26,6,64),glowMaterial(ink.moon,.6));
  const ringB=new T.Mesh(new T.TorusGeometry(7.6,.22,6,64),glowMaterial(0xbfe9ff,.5));
  const ringC=new T.Mesh(new T.TorusGeometry(6.6,.18,6,64),glowMaterial(0x7dd3fc,.45));
  const shape=new T.Shape();shape.moveTo(0,6.5);shape.lineTo(5.2,-4.8);shape.lineTo(2.6,-4.8);shape.lineTo(0,1.3);shape.lineTo(-2.6,-4.8);shape.lineTo(-5.2,-4.8);shape.closePath();
  const mark=new T.Mesh(new T.ShapeGeometry(shape),glowMaterial(0xe0f2fe,.42));
  const beam=new T.Mesh(new T.CylinderGeometry(9.5,9.5,22,48,1,true).translate(0,11,0),glowMaterial(ink.moon,.07));
  beam.name='apex-holo-beam';
  const base=new T.Mesh(new T.RingGeometry(7.4,10.2,64).rotateX(-Math.PI/2),glowMaterial(ink.moon,.35));base.position.y=.05;
  for(const o of [ringA,ringB,ringC,mark])o.position.y=13;
  group.add(ringA,ringB,ringC,mark,beam,base);
  group.userData.spin=t=>{ringA.rotation.set(Math.PI/2+.2*Math.sin(t*.4),t*.35,0);ringB.rotation.set(.35,-t*.5,1.1);ringC.rotation.set(-.4,t*.42,-1.0);mark.rotation.y=t*.25;};
  return group;
}
// The moon ring halo hovering in the chamber (원안 '천장에 거대한 달빛 링 조명').
function moonHalo(){
  const group=new T.Group();group.name='apex-moon-halo';
  const ring=new T.Mesh(new T.TorusGeometry(56,1.4,8,128),glowMaterial(0xdff4ff,.85));ring.rotation.x=Math.PI/2;
  const soft=new T.Mesh(new T.TorusGeometry(56,7,8,96),glowMaterial(ink.moon,.12));soft.rotation.x=Math.PI/2;
  const inner=new T.Mesh(new T.RingGeometry(40,52,96),glowMaterial(0xbfe9ff,.06));inner.rotation.x=-Math.PI/2;
  group.add(ring,soft,inner);
  return group;
}
// Merge plain geometries (position, uv) into one draw.
function merge(list){
  const parts=list.map(g=>g.index?g.toNonIndexed():g),n=parts.reduce((s,g)=>s+g.attributes.position.count,0);
  const pos=new Float32Array(n*3),uv=new Float32Array(n*2);let k=0;
  for(const g of parts){pos.set(g.attributes.position.array,k*3);if(g.attributes.uv)uv.set(g.attributes.uv.array,k*2);k+=g.attributes.position.count;}
  const out=new T.BufferGeometry();out.setAttribute('position',new T.BufferAttribute(pos,3));out.setAttribute('uv',new T.BufferAttribute(uv,2));
  return out;
}
// The celestial chamber's sky (원안 '천구실'): constellations of stars with their lines on the upper dome, and three
// slow orbit rings around the moon ring. Light only (additive), two draws.
function celestial(clock){
  const R=dome.r-5,c=new T.Vector3(dome.x,dome.floor,dome.z),stars=[],lines=[];
  const on=(az,el)=>new T.Vector3(c.x+Math.sin(az)*Math.cos(el)*R,c.y+Math.sin(el)*R,c.z-Math.cos(az)*Math.cos(el)*R);
  const quad=(p,size)=>{const g=new T.PlaneGeometry(size,size);const o=new T.Object3D();o.position.copy(p);o.lookAt(c.x,c.y+40,c.z);o.updateMatrix();g.applyMatrix4(o.matrix);return g;};
  const ribbon=(a,b,width)=>{const g=new T.PlaneGeometry(1,1);const o=new T.Object3D(),mid=a.clone().add(b).multiplyScalar(.5);
    o.position.copy(mid);o.lookAt(c.x,c.y+40,c.z);o.updateMatrix();
    const local=b.clone().sub(a).applyQuaternion(o.quaternion.clone().invert());
    g.scale(local.length(),width,1);g.rotateZ(Math.atan2(local.y,local.x));g.applyMatrix4(o.matrix);
    const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,.5,uv.getY(i));return g;};
  for(let k=0;k<12;k++){
    let az=hash(k*3.1)*Math.PI*2,el=.55+hash(k*5.7)*.6,prev=null;
    const count=4+Math.floor(hash(k*7.3)*3);
    for(let j=0;j<count;j++){
      const p=on(az,el);stars.push(quad(p,2.2+hash(k*11+j)*1.6));
      if(prev)lines.push(ribbon(prev,p,.55));
      prev=p;az+=(hash(k*13+j)-.3)*.16;el+=(hash(k*17+j)-.5)*.14;
    }
  }
  for(let i=0;i<70;i++){const p=on(hash(i*1.9+.3)*Math.PI*2,.45+hash(i*2.7+.1)*.85);stars.push(quad(p,1.0+hash(i*4.1)*.8));}
  const starMesh=new T.Mesh(merge(stars),lightShader(clock,`vec2 q=vUv-.5;float d=length(q)*2.;
    a=(1.-smoothstep(.0,1.,d))*.9+(1.-smoothstep(.0,.25,d))*.8;a*=.75+.25*sin(clock*1.7+w.x*.3+w.z*.2);col=vec3(.80,.93,1.);`));
  starMesh.name='apex-glow-stars';starMesh.frustumCulled=false;
  const lineMesh=new T.Mesh(merge(lines),lightShader(clock,`a=(1.-smoothstep(.2,.5,abs(vUv.y-.5)))*.55;col=vec3(.35,.82,1.);`));
  lineMesh.name='apex-glow-constellation-lines';lineMesh.frustumCulled=false;
  const orbits=new T.Group();orbits.name='apex-glow-orbits';
  const rings=[[84,.22,.0],[100,-.30,1.3],[118,.16,2.4]].map(([r,tilt,spin])=>{
    const g=new T.TorusGeometry(r,.32,4,160);g.rotateX(Math.PI/2+tilt);g.rotateY(spin);return g;});
  const orbitMesh=new T.Mesh(merge(rings),glowMaterial(0xcfefff,.5));orbitMesh.name='apex-glow-orbit-rings';
  orbits.add(orbitMesh);orbits.position.set(dome.x,dome.floor+112,dome.z);
  return {starMesh,lineMesh,orbits};
}
// Security scanner gates (원안 '보안 게이트'): a light curtain with a sweeping scan line and a header bar of light
// between each pair of scanner feet (the feet are the solid blocks).
function scannerCurtains(clock){
  const mesh=new T.InstancedMesh(new T.PlaneGeometry(1,1),lightShader(clock,`
    float edge=max(1.-smoothstep(.0,.03,min(vUv.x,1.-vUv.x)),1.-smoothstep(.0,.04,1.-vUv.y));
    float scan=1.-smoothstep(.0,.025,abs(fract(vUv.y-clock*.35)-.5)-.47);
    float grid=step(.92,fract(vUv.x*14.))*.25+step(.9,fract(vUv.y*10.))*.15;
    a=.07+grid*.4+scan*.55+edge*.9;col=vec3(.30,.82,1.);`),2);
  [-30,30].forEach((x,i)=>{identity.position.set(x,5.6,point(327).z);identity.rotation.set(0,Math.PI/2,0);identity.scale.set(10,11.2,1);identity.updateMatrix();mesh.setMatrixAt(i,identity.matrix);});
  mesh.name='apex-holo-scanner-curtain';mesh.frustumCulled=false;
  return mesh;
}
// Fibre bundles up the shaft wall (원안 '광섬유 다발'): light conduits inside the glass wall's own shell, pulses rising.
function fibreBundles(clock){
  const count=32,mesh=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,6,1,true).translate(0,.5,0),lightShader(clock,`
    float lane=floor(atan(w.x-${f1(shaft.x)},${f1(shaft.z)}-w.z)*5.1+.5);
    float pulse=fract((w.y-clock*(40.+axHash(vec2(lane,2.))*30.))/70.+axHash(vec2(lane,5.)));
    a=.18+1.1*smoothstep(.0,.06,pulse)*(1.-smoothstep(.06,.3,pulse));col=vec3(.30,.85,1.);`),count);
  for(let i=0;i<count;i++){
    const a=(i+.5)/count*Math.PI*2,r=shaft.r+.35;
    identity.position.set(shaft.x+Math.sin(a)*r,shaft.gateTop,shaft.z-Math.cos(a)*r);identity.rotation.set(0,0,0);
    identity.scale.set(.5,shaft.top-shaft.gateTop,.5);identity.updateMatrix();mesh.setMatrixAt(i,identity.matrix);
  }
  mesh.name='apex-glow-fibre-bundles';mesh.frustumCulled=false;
  return mesh;
}
function columnsFx(name,count,color,opacity){
  const mesh=new T.InstancedMesh(new T.CylinderGeometry(.5,.5,1,8,1,true).translate(0,.5,0),glowMaterial(color,opacity),count);
  mesh.name=name;mesh.count=0;mesh.frustumCulled=false;return mesh;
}
function orbs(name,count,color,opacity){
  const mesh=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),glowMaterial(color,opacity),count);
  mesh.name=name;mesh.count=0;mesh.frustumCulled=false;return mesh;
}
const put=(mesh,i,x,y,z,sx,sy=sx,sz=sx)=>{identity.position.set(x,y,z);identity.rotation.set(0,0,0);identity.scale.set(sx,sy,sz);identity.updateMatrix();mesh.setMatrixAt(i,identity.matrix);};
// A tell line stops `short` metres before its target (it never runs through the pilot's own canopy in VR).
const line=(mesh,i,a,b,width,short=0)=>{
  const from=new T.Vector3(a.x,a.y,a.z),to=new T.Vector3(b.x,b.y,b.z);
  if(short>0){const d=from.distanceTo(to);if(d>short+1)to.lerp(from,short/d);}
  identity.position.copy(from);identity.lookAt(to);identity.rotateX(Math.PI/2);identity.scale.set(width,from.distanceTo(to),width);identity.updateMatrix();
  mesh.setMatrixAt(i,identity.matrix);
};

export function attachApex(root,stage){
  const group=new T.Group();group.name='apex-central-core';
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
  const clock={value:0};
  const tile=ceramic(clock);
  const kinds={ceiling:1,floor:2,terminal:3,pylon:3,scanner:3,desk:3,plinth:3,shutter:4,rack:5,gallery:7,ledge:7};
  const kindOf=b=>kinds[b.kind]??0;
  const solidRows=blocks.filter(b=>b.id!==gateShutter.id);
  const blockMesh=boxes('apex-blocks',solidRows,tile,(b,i)=>[b.kind==='floor'?10:b.kind==='wall'?6:b.kind==='ceiling'?9:b.kind==='rack'?2:3,
    b.kind==='gallery'||b.kind==='ledge'?b.h:b.kind==='wall'?1:0,hash(i*3.7)*9,kindOf(b)]);
  const shutter=boxes('apex-gate-shutter',[gateShutter],tile,()=>[2,0,1,4]);
  const columnMesh=cylinders('apex-columns',columns,tile,(c,i)=>[4,1,hash(i)*9,6],32);
  const pillarMesh=cylinders('apex-pillars',pillars,tile,(c,i)=>[3,1,hash(i*2.1)*9,6],32);
  // The shaft gate ring: wall segments from the terrace up to the glass, the lobby gate left open (±30°).
  const segments=[];
  for(let i=0;i<24;i++){
    const a=(i*15+7.5)*Math.PI/180;if(Math.abs(a-Math.PI)<Math.PI/6+1e-6)continue;
    const R=shaft.r+1;
    segments.push({x:shaft.x+Math.sin(a)*R,z:shaft.z-Math.cos(a)*R,w:2*R*Math.sin(7.5*Math.PI/180)+.4,d:2,bottom:shaft.floor,h:shaft.gateTop,yaw:-a});
  }
  const ringMesh=boxes('apex-ring',segments,tile,(b,i)=>[5,1,hash(i*5.3)*9,0]);
  const glass=new T.Mesh(new T.CylinderGeometry(shaft.r+1,shaft.r+1,shaft.top-shaft.gateTop,96,1,true).translate(0,(shaft.top+shaft.gateTop)/2,0),fibreGlass(clock));
  glass.position.set(shaft.x,0,shaft.z);glass.name='apex-shaft-wall';
  // The chamber: a hemisphere from the floor to the oculus (its colliders: one cone shell per ring band).
  const theta0=Math.asin(dome.oculus/dome.r);
  const domeMesh=new T.Mesh(new T.SphereGeometry(dome.r,64,8,0,Math.PI*2,theta0,Math.PI/2-theta0),domeMaterial(clock));
  domeMesh.position.set(dome.x,dome.floor,dome.z);domeMesh.name='apex-dome-shell';
  // Floors (pictures of the ground function): lobby marble, ramp, terrace and the shaft floor disk.
  const marbleMat=marble(clock);
  const lobbyFloor=new T.Mesh(new T.PlaneGeometry(lobby.half*2,lobby.s1-lobby.s0,1,1).rotateX(-Math.PI/2),marbleMat);
  lobbyFloor.position.set(0,0,point((lobby.s0+lobby.s1)/2).z);lobbyFloor.name='apex-ground-lobby';
  {
    // Ramp vertices follow the ground function exactly.
    const g=lobbyFloor.geometry,pos=g.attributes.position;
    const fine=new T.PlaneGeometry(lobby.half*2,lobby.s1-lobby.s0,4,(lobby.s1-lobby.s0)/4).rotateX(-Math.PI/2);
    const p=fine.attributes.position;
    for(let i=0;i<p.count;i++){const z=p.getZ(i)+lobbyFloor.position.z,s=station(z);
      p.setY(i,s<=lobby.rampFrom?0:s>=lobby.rampTo?lobby.terrace:lobby.terrace*(s-lobby.rampFrom)/(lobby.rampTo-lobby.rampFrom));}
    fine.computeVertexNormals();lobbyFloor.geometry=fine;g.dispose();void pos;
  }
  const shaftFloor=new T.Mesh(new T.CircleGeometry(shaft.r+1,96).rotateX(-Math.PI/2),marbleMat);
  shaftFloor.position.set(shaft.x,shaft.floor+.02,shaft.z);shaftFloor.name='apex-ground-shaft';
  const water=new T.Mesh(new T.CircleGeometry(dome.r-.5,128).rotateX(-Math.PI/2),mirrorWater(clock,430,56));
  water.position.set(dome.x,dome.floor+.04,dome.z);water.name='apex-mirror-water';
  const halo=moonHalo();halo.position.set(dome.x,430,dome.z);
  // The oculus opens on a pale moonlit sky (a light disc above the opening, not the fog colour).
  const oculus=new T.Mesh(new T.CircleGeometry(dome.oculus+6,48).rotateX(Math.PI/2),new T.MeshBasicMaterial({color:0xdff3ff,toneMapped:false,fog:false}));
  oculus.position.set(dome.x,dome.floor+dome.r+6,dome.z);oculus.name='apex-glow-oculus';
  const holo=emblem();holo.position.set(0,3,point(emblemS).z);holo.scale.setScalar(1.35);
  const sky=celestial(clock),curtains=scannerCurtains(clock),bundles=fibreBundles(clock);
  // Lifts (moving platforms, dynamic blocks) and the hatch leaves (drawn once they move).
  const liftMat=ceramic(clock);
  const liftMeshes=lifts.map((l,i)=>{const m=boxes('apex-lift-'+i,[{...l,bottom:-2,h:0}],liftMat,()=>[3.5,1,i,3]);return m;});
  const leafMeshes=hatchLeaves.map(l=>{const m=boxes(l.id,[{...l,x:0,z:0,bottom:-dome.slab,h:0}],tile,()=>[10,0,4,2]);m.visible=false;return m;});
  // Terminal screens (cyan locked, pale green hacked) and the hack meter ring.
  const screens=orbs('apex-fx-terminal-glow',terminals.length,0x7fe3ff,.5);
  const meter=new T.Mesh(new T.RingGeometry(2.6,3.1,48,1,0,Math.PI*2),glowMaterial(0x7fe3d4,.8));meter.name='apex-fx-hack-meter';meter.visible=false;
  // Panel tells (scarlet aim lines = danger), the converged beam's tell and shot, Gpi's saber blade, guard shields.
  const aim=columnsFx('apex-fx-panel-aim-laser',8,ink.scarlet,.55);
  const tellLine=columnsFx('apex-fx-converge-tell-laser',1,ink.scarlet,.5);
  const convergeBeam=columnsFx('apex-fx-converge-beam',2,0xe6f7ff,.85);
  const blade=columnsFx('apex-fx-saber-beam',1,0xa5f3ff,.9);
  const shields=orbs('apex-fx-guard-shield-glow',4,0xcfefff,.16);
  const vent=orbs('apex-fx-vent-glow',1,0x9be7ff,.25);
  group.add(blockMesh,shutter,columnMesh,pillarMesh,ringMesh,glass,domeMesh,lobbyFloor,shaftFloor,water,halo,oculus,holo,
    sky.starMesh,sky.lineMesh,sky.orbits,curtains,bundles,...liftMeshes,...leafMeshes,
    screens,meter,aim,tellLine,convergeBeam,blade,shields,vent);
  let closed=false,beamShot=null;
  return {
    prepare(){return Promise.resolve();},
    update(run){
      claimScene();
      const t=run.combatComplete?run.flightTime??run.time:run.time,a=run.actor,s=run.apex;
      clock.value=t;
      holo.userData.spin(t);
      halo.rotation.y=t*.03;
      sky.orbits.rotation.y=t*.02;
      shutter.visible=!run.zones.has('apex-a-clear');
      if(s?.lifts)s.lifts.forEach((l,i)=>{liftMeshes[i].position.set(0,l.h,0);});
      if(s?.leaves)s.leaves.forEach((l,i)=>{const m=leafMeshes[i];m.visible=true;m.position.set(l.x,dome.floor,l.z);});
      // Terminals.
      screens.count=0;
      for(const q of terminals){
        const done=run.zones.has(q.id);
        put(screens,screens.count++,q.x,q.height+3.2,q.z,done?.9:1.3+.15*Math.sin(t*4));
      }
      screens.instanceMatrix.needsUpdate=true;
      const hack=s?.hacking,target=hack&&terminals.find(q=>q.id===hack.id);
      meter.visible=Boolean(target&&hack.progress>0);
      if(meter.visible){meter.position.set(target.x,target.height+3.2,target.z);meter.lookAt(a.x,a.y+2,a.z);
        meter.geometry.dispose();meter.geometry=new T.RingGeometry(2.6,3.1,48,1,0,Math.PI*2*Math.min(1,hack.progress/2.4));}
      // Gpi's attacks.
      const u=run.units.find(v=>v.id===gpiId),live=u&&u.hp>0&&!u.departed;
      aim.count=tellLine.count=convergeBeam.count=blade.count=vent.count=0;
      if(live&&s){
        const ps=panelState(run,gpiPanels),panels=livePanels(run,gpiPanels);
        if(ps.mode==='aim'){
          const locked=t>=ps.lockAt,goal=ps.frozen??{x:a.x,y:a.y+a.center,z:a.z};
          aim.material.opacity=locked?.85:.25+.2*Math.sin(t*22);
          for(const p of panels)line(aim,aim.count++,{x:p.x,y:p.y+p.center,z:p.z},goal,locked?.22:.12,6);
        }
        if(ps.mode==='charge'&&panels.length){
          const from=panels.at(-1),goal=ps.frozen??{x:a.x,y:a.y+a.center,z:a.z},locked=t>=ps.lockAt;
          tellLine.material.opacity=locked?.9:.3+.25*Math.sin(t*18);
          line(tellLine,tellLine.count++,{x:from.x,y:from.y+from.center,z:from.z},goal,locked?1.2:.5,8);
        }
        if(u.apexAttack?.kind==='saber'&&u.apexAttack.phase!=='tell'){
          const yaw=u.yaw,k=u.apexAttack.phase==='slash'?1:.4,sw=Math.sin(t*28)*.6;
          const hand={x:u.x+Math.cos(yaw)*2.4,y:u.y+u.center,z:u.z+Math.sin(yaw)*2.4};
          const tip={x:hand.x+Math.sin(yaw+sw)*9*k,y:hand.y+1.5*Math.cos(t*20),z:hand.z-Math.cos(yaw+sw)*9*k};
          line(blade,blade.count++,hand,tip,.55);
        }
        if(u.apexVentUntil>t)put(vent,vent.count++,u.x,u.y+u.center,u.z,8+Math.sin(t*12));
        // The converged beam while it holds (the engine ray draws its core as well).
        if(ps.mode==='beam'&&panels.length&&ps.frozen){
          const from=panels.at(-1),o={x:from.x,y:from.y+from.center,z:from.z},d=new T.Vector3(ps.frozen.x-o.x,ps.frozen.y-o.y,ps.frozen.z-o.z).normalize();
          beamShot={from:o,to:{x:o.x+d.x*gpiPanels.converge.reach,y:o.y+d.y*gpiPanels.converge.reach,z:o.z+d.z*gpiPanels.converge.reach},at:beamShot?.from===o?beamShot.at:t};
          if(!beamShot.started){beamShot.started=t;}
        }
      }
      if(beamShot&&t-beamShot.at<.45){
        const k=1-(t-beamShot.at)/.45;
        line(convergeBeam,convergeBeam.count++,beamShot.from,beamShot.to,6.4*k+1);
        convergeBeam.material.opacity=.9*k;
      }
      shields.count=0;
      for(const v of run.units)if(v.type==='guard'&&v.hp>0&&!v.departed&&v.shieldUntil>t&&shields.count<4)
        put(shields,shields.count++,v.x,v.y+v.center,v.z,(v.radius+2.2)*(v.spec.hullScale??1)+.2*Math.sin(t*9));
      for(const m of [aim,tellLine,convergeBeam,blade,shields,vent])m.instanceMatrix.needsUpdate=true;
      void guardRules;void gpiRules;void ink;
    },
    dispose(){
      closed=true;
      group.traverse(o=>{if(o.isMesh||o.isPoints){o.geometry?.dispose();for(const m of [o.material].flat())m?.dispose?.();}});
      group.removeFromParent();
      if(scene?.fog===fog)scene.fog=priorFog??null;
      void closed;
    },
  };
}
