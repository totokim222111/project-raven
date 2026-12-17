import * as T from 'three';
import {sceneryUrl} from './field-landmarks.mjs';
import {campaignRampPose} from '../render/deck-relief.mjs';

const loader=new T.TextureLoader();

export async function fieldTexture(chapter,name,data=false,repeat=true){
  const texture=await loader.loadAsync(sceneryUrl(chapter,name+'.webp'));
  texture.colorSpace=data?T.NoColorSpace:T.SRGBColorSpace;
  texture.wrapS=texture.wrapT=repeat?T.RepeatWrapping:T.ClampToEdgeWrapping;
  texture.magFilter=T.LinearFilter;
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.anisotropy=4;
  return texture;
}

const floorVertex=`
  varying vec3 P;
  #ifdef HIGHWAY_FLOOR
    attribute vec2 roadUV;
    varying vec2 road;
  #endif
  #ifdef DECK_SIDE
    attribute float deckSection;
    attribute vec2 deckFace;
    varying float section;
    varying vec2 face;
  #endif
  #ifdef USE_COLOR
    varying vec3 ink;
    attribute float paintFade;
    varying float paintWeight;
  #endif
  void main(){
    P=(modelMatrix*vec4(position,1.)).xyz;
    #ifdef HIGHWAY_FLOOR
      road=roadUV;
    #endif
    #ifdef DECK_SIDE
      section=deckSection;
      face=deckFace;
    #endif
    #ifdef USE_COLOR
      ink=color;
      paintWeight=paintFade;
    #endif
    gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
  }`;

const floorFragment=`
  uniform sampler2D floorColor,floorNR,floorMacro;
  uniform vec3 skyHigh,skyLow,fogColor,sunDirection,sunTint,cloudLow,cloudHigh;
  uniform vec2 cloudBand;
  uniform float fogDensity,detailFade,exposure;
  #ifdef DECK_SIDE
    uniform float clock;
    varying float section;
    varying vec2 face;
  #endif
  #ifdef GALLERY_FLOOR
    uniform vec3 galleryViolet;
  #endif
  uniform vec4 pools[4];
  uniform vec3 poolTint[4];
  varying vec3 P;
  #ifdef HIGHWAY_FLOOR
    varying vec2 road;
  #endif
  #ifdef USE_COLOR
    varying vec3 ink;
    varying float paintWeight;
  #endif

  void main(){
    vec3 eye=cameraPosition-P;
    float distanceToEye=length(eye);
    vec3 view=normalize(eye);
    vec3 dx=dFdx(P),dy=dFdy(P);
    vec3 normal=normalize(cross(dx,dy));
    #ifndef DECK_SIDE
      normal*=mix(-1.,1.,step(0.,normal.y));
      vec3 tangent=normalize(vec3(1.,-normal.x/max(.01,normal.y),0.));
    #else
      vec3 tangent=abs(normal.y)>.9?vec3(1.,0.,0.):normalize(cross(vec3(0.,1.,0.),normal));
    #endif
    vec3 bitangent=normalize(cross(normal,tangent));

    // The dihedral transform is constant in each world cell. Use the gradients of
    // the original world UV, since differences across cell borders are discontinuous.
    vec2 tile=vec2(P.x,-P.z)/16.;
    #ifdef DECK_SIDE
      if(section<.5||(section>2.5&&section<3.5)||section>4.5){
        vec3 U=vec3(normal.z,0.,-normal.x);
        tile=vec2(dot(P,U),P.y)/8.;
        dx=vec3(dot(dx,U),0.,-dx.y)*2.;
        dy=vec3(dot(dy,U),0.,-dy.y)*2.;
      }
    #endif
    vec2 cell=floor(tile),local=fract(tile)-.5;
    float key=floor(fract(sin(dot(cell,vec2(91.73,163.31)))*4375.729)*8.);
    float swap=mod(key,2.);
    float sx=1.-2.*mod(floor(key*.5),2.);
    float sy=1.-2.*floor(key*.25);
    mat2 rotation=mat2((1.-swap)*sx,swap*sy,swap*sx,(1.-swap)*sy);
    vec2 uv=rotation*local+.5;
    vec2 gradX=rotation*(vec2(dx.x,-dx.z)/16.);
    vec2 gradY=rotation*(vec2(dy.x,-dy.z)/16.);
    vec3 color=textureGrad(floorColor,uv,gradX,gradY).rgb;
    vec3 nr=textureGrad(floorNR,uv,gradX,gradY).rgb;
    vec3 macro=texture2D(floorMacro,(vec2(P.x,-P.z)+vec2(39.,97.))/123.).rgb;
    vec3 average=textureLod(floorColor,vec2(.5),10.).rgb;
    float detail=1.-smoothstep(detailFade*.30,detailFade,distanceToEye);
    float soot=.30;
    #ifdef QUARANTINE_FLOOR
      soot=mix(.30,.15,1.-smoothstep(-130.,-96.,P.z));
    #endif
    #ifdef WORKSHOP_BOUNCE
      soot=mix(.15,.30,smoothstep(153.,184.,P.z));
    #endif
    color=mix(average,color,.45+.55*detail)*macro.r*(255./128.)*(1.-soot*macro.b);
    vec2 mapNormal=transpose(rotation)*(nr.rg*2.-1.)*detail;
    vec3 N=normalize(tangent*mapNormal.x+bitangent*mapNormal.y
      +normal*sqrt(max(.01,1.-dot(mapNormal,mapNormal))));
    float wet=macro.g,rough=max(.14,nr.b*(1.-.7*wet));
    vec3 ray=reflect(-view,N);
    float fresnel=.04+.96*pow(1.-max(0.,dot(normal,view)),5.);
    float gloss=mix(.05,.5,wet)*mix(1.,.52,rough);
    vec3 sky=mix(skyLow,skyHigh,smoothstep(-.08,.72,ray.y+rough*.17));
    float above=smoothstep(cloudBand.x,cloudBand.y,cameraPosition.y);
    sky=mix(sky,mix(cloudLow,cloudHigh,smoothstep(-.08,.72,ray.y)),above);
    vec3 reflected=gloss*(.18+.82*fresnel)*sky;
    float keyLight=pow(max(0.,dot(ray,sunDirection)),mix(44.,8.,rough));
    reflected+=sunTint*gloss*keyLight*.42;
    // Reuse the authored light-pool positions as broad, static reflected images.
    for(int i=0;i<4;i++){
      vec3 offset=pools[i].xyz-P;
      vec2 separation=offset.xz-ray.xz/max(.22,ray.y)*min(6.,max(.8,offset.y));
      float falloff=clamp(1.-dot(separation,separation)*pools[i].w,0.,1.);
      float localLight=clamp(1.-dot(offset.xz,offset.xz)*pools[i].w*.46,0.,1.);
      localLight*=1.-smoothstep(9.,24.,abs(offset.y));
      reflected+=poolTint[i]*localLight*falloff*falloff*gloss*(.24+.76*fresnel);
      #ifdef WORKSHOP_BOUNCE
        float contact=1.-smoothstep(.02,.78,dot(offset.xz,offset.xz)*pools[i].w);
        reflected+=poolTint[i]*contact*contact*localLight*(.073+.08*wet);
      #endif
    }
    #ifdef QUARANTINE_FLOOR
      reflected*=1.-.46*(1.-smoothstep(33.,106.,distance(P.xz,vec2(-49.,151.))));
    #endif

    vec3 base=color*(1.02+.38*max(0.,dot(N,sunDirection)))+reflected;
    #ifdef BORDER_FLOOR
      float station=1150.-P.z;
      float shoulder=abs(P.x);
      float zoneA=1.-smoothstep(605.,650.,station);
      float zoneB=smoothstep(600.,637.,station)*(1.-smoothstep(1020.,1110.,station));
      float plaza=1.-smoothstep(137.,144.,abs(station-1350.));
      float hexWidth=140.-.5*abs(station-1350.);
      float court=plaza*(1.-smoothstep(hexWidth-2.,hexWidth+1.,shoulder));
      float shore=smoothstep(30.,49.,shoulder);
      vec2 grid=vec2(P.x+3.6*mod(floor(station/10.),2.),station)/vec2(7.2,10.);
      vec2 slab=abs(fract(grid)-.5);
      float seam=smoothstep(.456,.495,max(slab.x,slab.y));
      float panelGrain=.82+.30*fract(sin(dot(floor(grid),vec2(18.2,73.5)))*18573.89);
      float traction=smoothstep(6.,6.8,shoulder)*(1.-smoothstep(16.,17.4,shoulder));
      base*=mix(1.,.73,traction)*panelGrain*(1.-.42*seam)*mix(1.,.77,court);
      base=mix(base,base*vec3(.88,1.06,1.16)+vec3(.018,.019,.020),shore*.67);
      float barrierLane=1.-smoothstep(1.8,3.1,abs(shoulder-31.5));
      float strip=1.-smoothstep(.64,.73,fract(station*.074));
      float chipped=mix(.52,1.,smoothstep(.13,.65,macro.r*(1.1-.42*macro.b)));
      vec3 laneInk=mix(vec3(.011,.105,.46),vec3(.025,.21,.42),step(0.,P.x));
      base=mix(base,laneInk,zoneA*barrierLane*(.33+.46*strip)*chipped*(1.-seam*.75));
      float customsGuide=1.-smoothstep(.56,1.5,abs(shoulder-10.5));
      base=mix(base,laneInk,zoneA*customsGuide*(.52+.27*strip)*chipped);
      float surveyTicks=(1.-smoothstep(.50,1.02,abs(fract(station/22.)*22.-11.)))*
        (1.-smoothstep(7.5,9.5,abs(P.x-63.)));
      float serviceLine=(1.-smoothstep(.64,1.48,abs(shoulder-15.)))*strip;
      base+=zoneB*(serviceLine*.77+surveyTicks*.85)*vec3(.014,.27,.31)*chipped;
      float stencil=1.-smoothstep(.25,.36,abs(fract(station/13.+shoulder*.016)-.5));
      float channel=1.-smoothstep(1.8,2.7,abs(shoulder-8.5));
      float podPath=1.-smoothstep(1.4,2.3,abs(P.x-44.));
      float serviceBay=1.-smoothstep(2.2,3.1,abs(P.x-24.));
      float ridgePath=1.-smoothstep(1.8,2.7,abs(P.x-54.));
      float routes=max(max(channel,podPath),max(serviceBay,ridgePath)*smoothstep(659.,699.,station));
      vec3 surveyPaint=vec3(.013,.29,.33)*(.75+.25*macro.r);
      base=mix(base,surveyPaint,zoneB*routes*stencil*(.73+.24*chipped)*(1.-.60*seam));
      float approach=(1.-smoothstep(1.15,2.35,abs(shoulder-16.)))*smoothstep(815.,902.,station)*
        (1.-smoothstep(1205.,1240.,station));
      base+=vec3(.007,.31,.37)*approach*(.19+.68*strip)*chipped;
      float rim=exp(-pow((shoulder-(hexWidth-3.))/3.8,2.))*court;
      float coolant=(1.-smoothstep(4.,7.5,abs(shoulder-41.)))*strip*court;
      float serverLine=(1.-smoothstep(2.1,4.9,abs(shoulder-12.)))*court*strip;
        base+=mix(vec3(.012,.18,.65),vec3(.006,.44,.16),step(0.,P.x))*(rim*.29+coolant*.29+serverLine*.315);
      float exitGuide=smoothstep(2287.,2298.,station)*(1.-smoothstep(2365.,2390.,station));
      float exitEdge=1.-smoothstep(1.45,3.05,abs(shoulder-21.));
      base+=mix(vec3(.009,.30,.29),vec3(.29,.50,.46),strip)*exitGuide*exitEdge;
    #endif
    #ifdef HIGHWAY_FLOOR
      float lane=abs(road.x-8.*round(road.x/8.));
      float fade=1.-smoothstep(120.,420.,distanceToEye);
      float dash=fract((road.y+1.3)/20.);
      float glint=exp(-lane*lane*2.9)*smoothstep(.02,.18,dash)*(1.-smoothstep(.57,.94,dash));
      float edge=abs(abs(road.x)-24.);
      float lamp=abs(fract((road.y+130.)/40.)-.5)*40.;
      float wash=exp(-edge*edge*.28-lamp*lamp*.006);
      vec3 cool=vec3(.003,.32,.55),warm=vec3(.73,.176,.014);
      float verify=1.-smoothstep(4.,32.,abs(road.y-200.));
      vec3 lampInk=mix(road.x<0.?cool:warm,vec3(.023,.114,.48),verify);
      float shoulder=abs(abs(road.x)-27.8);
      float railWash=exp(-shoulder*shoulder*.45)*(.43+.57*exp(-lamp*lamp*.004));
      base+=wet*fade*(cool*glint*.68+lampInk*(wash+railWash*.55))*(1.+fresnel*.7);
    #endif
    #ifdef DECK_SIDE
      if(section>1.5&&section<2.5){
        float radius=length(P.xz),angle=atan(P.z,P.x);
        float segment=abs(fract(angle*3.81972+.5)-.5);
        float joint=smoothstep(.016,.038,segment);
        float plate=fract(radius/11.);
        float rivet=smoothstep(.35,.47,segment)*(1.-smoothstep(.046,.095,abs(plate-.82)));
        base=base*(.62+.40*joint)*mix(.65,1.22,smoothstep(.015,.10,plate))+.036*rivet;
        float lightRing=min(abs(radius-24.),min(abs(radius-49.),abs(radius-74.)));
        float lamp=(1.-smoothstep(.23,.68,lightRing))*
          (.12+.88*smoothstep(.31,.75,sin(angle*16.-clock*2.2)));
        base+=vec3(.52,.22,.081)*lamp*joint;
      }else if(section<.5||(section>2.5&&section<3.5)){
        float bay=fract(face.x/(section>2.5?13.1:7.5));
        float rib=1.-smoothstep(.024,.062,min(bay,1.-bay));
        float edge=min(face.y,1.-face.y);
        float seam=1.-smoothstep(.025,.062,abs(face.y-.46));
        float panelLight=sin(floor(face.x/(section>2.5?13.1:7.5))*18.7);
        base=mix(vec3(.054,.070,.088),base,.27);
        base*=1.+.22*panelLight-.45*seam;
        base=mix(base,vec3(.032,.047,.062),rib*.88);
        base+=vec3(.49,.119,.043)*(1.-smoothstep(.022,.068,abs(edge-.10)))*
          smoothstep(.11,.23,bay)*(1.-smoothstep(.78,.90,bay));
      }else if(section>4.5){
        float joint=smoothstep(.018,.063,abs(fract(tile.x)-.5));
        float chine=smoothstep(.015,.04,abs(fract(tile.y*4.)-.5));
        base*=.58+.42*joint*chine;
      }else if(section<1.5){
        vec2 bay=abs(fract(P.xz*.19)-.5);
        float joint=smoothstep(.012,.061,.5-max(bay.x,bay.y));
        float diagonal=1.-smoothstep(.015,.06,abs(bay.x-bay.y));
        base=base*(.57+.49*joint)+vec3(.047,.071,.075)*diagonal*joint;
        float rib=1.-smoothstep(.019,.063,abs(fract(face.x/7.5)-.5));
        float edge=min(face.y,1.-face.y);
        float flange=1.-smoothstep(.004,.011,min(abs(edge-.022),abs(edge-.064)));
        float fold=1.-smoothstep(.005,.018,abs(edge-.041));
        float jointSmall=1.-smoothstep(.030,.13,abs(fract(face.x/1.4+.22)-.5));
        jointSmall*=1.-smoothstep(9.,24.,distanceToEye);
        base=mix(base,vec3(.022,.032,.050),rib*.76);
        base=mix(base,vec3(.029,.040,.054),fold*.68);
        base*=1.-.48*jointSmall;
        base+=vec3(.40,.117,.042)*flange*(1.-jointSmall)*smoothstep(.12,.24,fract(face.x/7.5));
      }
    #endif
    #ifdef WORKSHOP_BOUNCE
      float workshop=(1.-smoothstep(52.,173.,abs(P.z-835.)))*(1.-smoothstep(27.,93.,abs(P.x-22.)));
      base+=vec3(.017,.023,.025)*workshop;
      float quay=1.-smoothstep(28.,46.,abs(P.x));
      float apron=(1.-smoothstep(133.,164.,P.z))*smoothstep(-131.,-108.,P.z);
      vec2 panel=abs(fract((P.xz+vec2(3.,5.))/vec2(12.,18.))-.5);
      float joints=smoothstep(.469,.494,max(panel.x,panel.y));
      float patches=.80+.31*macro.r+.08*cos(floor(P.z/18.)*3.2+floor(P.x/12.)*2.6);
      base*=mix(1.,patches*(1.-.36*joints),apron);
      float lane=1.-smoothstep(1.28,1.62,abs(abs(P.x)-9.));
      float dash=1.-smoothstep(.54,.62,fract((P.z+4.)/21.));
      float edge=1.-smoothstep(.55,.90,abs(abs(P.x)-24.));
      float bay=1.-smoothstep(.10,.16,abs(fract((P.z+18.)/32.)-.5));
      float deck=1.-smoothstep(1.5,6.0,abs(P.y));
      float berth=(1.-smoothstep(2.4,3.1,abs(fract((P.z+6.)/32.)*32.-16.)))*
        smoothstep(5.,6.,abs(P.x))*(1.-smoothstep(29.,33.,abs(P.x)));
      vec3 lanePaint=mix(vec3(.68,.275,.024),vec3(.012,.49,.66),step(0.,P.x));
      float scuffs=.69+.31*smoothstep(.15,.63,macro.r*(1.18-.48*macro.b));
      float markings=quay*deck*(lane*dash+edge*(.38+.62*bay))+apron*(.67*berth+.61*edge);
      base=mix(base,lanePaint,clamp(markings*scuffs,0.,.87));
      float apronX=P.x-96.,apronZ=P.z-750.;
      float shopDeck=smoothstep(13.,14.,P.y)*(1.-smoothstep(25.,30.,abs(apronZ)));
      float parking=1.-smoothstep(1.30,1.57,abs(abs(apronX)-7.5));
      float crossing=(1.-smoothstep(1.18,1.49,abs(apronZ+13.)))*(1.-smoothstep(13.,15.,abs(apronX)));
      vec3 shopPaint=mix(vec3(.70,.30,.02),vec3(.012,.53,.63),step(0.,apronX));
      base=mix(base,shopPaint,shopDeck*max(parking,crossing)*scuffs*.82);
    #endif
    vec3 deckHaze=mix(fogColor,cloudLow*.45,above);
    #ifdef GALLERY_FLOOR
      float gallery=smoothstep(-165.,-80.,P.z);
      base=mix(base,galleryViolet+base*vec3(.37,.24,.50),gallery*.72);
      float dome=smoothstep(-453.,-398.,P.z)*(1.-smoothstep(-96.,-45.,P.z));
      base=mix(base,vec3(.009,.0047,.017)+base*vec3(.24,.16,.27),dome*.92);
      // The dark stone on the sheltered walkway picks up the open-sky haze
      // towards its ends. The lower, purple local fill leaves the joints visible.
      float localFog=gallery*(1.-smoothstep(120.,390.,distanceToEye));
      deckHaze=mix(deckHaze,galleryViolet+.23*fogColor,localFog);
    #endif
    float haze=1.-exp(-distanceToEye*fogDensity);
    #ifdef USE_COLOR
      // Thin painted inlays stay legible close up and lose contrast at grazing mips.
      float pigment=smoothstep(.15,.61,max(ink.r,max(ink.g,ink.b)));
      float brightPaint=smoothstep(.67,.91,min(ink.r,min(ink.g,ink.b)));
      float opacity=mix(.72,.94,brightPaint);
      #ifdef GALLERY_FLOOR
        float glassInlay=smoothstep(.78,1.,ink.b)*smoothstep(.47,.57,ink.r);
        opacity=mix(opacity,.96,glassInlay*dome);
      #endif
      base=mix(base,mix(base,ink,opacity),pigment*(.28+.72*detail)*paintWeight);
      #ifdef RELAY_FLOOR
        float amber=step(.6,ink.r)*step(.32,ink.g)*step(ink.b,.14)*step(116.,P.z);
        base=mix(base,ink,amber*paintWeight*.52);
      #endif
    #endif
    base=mix(base,deckHaze,haze*.76);
    #if defined(GALLERY_FLOOR) && defined(USE_COLOR)
      float sapphire=step(.7,ink.b)*step(ink.r,.04)*step(ink.g,.17)*step(P.z,-576.);
      base=mix(base,ink,sapphire*paintWeight*.96);
    #endif
    gl_FragColor=vec4(base*exposure,1.);
    #include <colorspace_fragment>
  }`;

function deckSides(stage,material){
  const vertices=[],section=[],face=[];
  const quad=(corners,kind,x0,x1,y0=0,y1=1)=>{
    const uv=[[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
    for(const i of [0,1,2,2,3,0]){
      vertices.push(...corners[i]);face.push(...uv[i]);section.push(kind);
    }
  };
  const point=new T.Vector3();
  for(const ramp of stage.ramps.slice(1)){
    if(!ramp.relayPanels){
      const {a,b,dx,dz,width,depth,length}=ramp;
      for(const side of [-1,1]){
        const x=-dz*side*(width/2+.06),z=dx*side*(width/2+.06);
        const near=[a.x+x,a.height-.08,a.z+z],far=[b.x+x,b.height-.08,b.z+z];
        const nearLow=[near[0],a.height-depth+.22,near[2]],farLow=[far[0],b.height-depth+.22,far[2]];
        quad(side===1?[far,near,nearLow,farLow]:[near,far,farLow,nearLow],5,0,length);
      }
      const bottom=(p,s)=>[p.x+dz*width/2*s,p.height-depth-.10,p.z-dx*width/2*s];
      quad([bottom(a,1),bottom(b,1),bottom(b,-1),bottom(a,-1)],1,0,length,.5,.5);
      continue;
    }
    const {center,rotation,run}=campaignRampPose(ramp);
    const box=new T.BoxGeometry(ramp.width,ramp.depth,run);
    const position=box.attributes.position;
    for(const [i,kind] of [0,0,4,1,0,0].entries()){
      if(i===2)continue; // The shared apron mesh supplies the running surface.
      for(let j=i*6;j<i*6+6;j++){
        point.fromBufferAttribute(position,box.index.array[j]);
        face.push(i<4?point.z+run/2:point.x+ramp.width/2,kind===1?
          point.x/ramp.width+.5:.5-point.y/ramp.depth);
        point.applyEuler(rotation);
        vertices.push(point.x+center[0],point.y+center[1],point.z+center[2]);section.push(kind);
      }
    }
    box.dispose();
  }
  for(const {x,z,height,radius,depth} of stage.disks){
    for(let i=0;i<48;i++){
      const edge=(i,y)=>[x+Math.sin(i*Math.PI/24)*(radius+.16),y,z+Math.cos(i*Math.PI/24)*(radius+.16)];
      const arc=Math.PI*radius/24;
      quad([edge(i+1,height-.05),edge(i,height-.05),edge(i,height-depth+.04),edge(i+1,height-depth+.04)],
        height===160?3:5,(i+1)*arc,i*arc);
      const y=height-depth-.065,a=edge(i,y),b=edge(i+1,y);
      vertices.push(x,y,z,...b,...a);
      section.push(2,2,2);
      face.push(0,0,0,0,0,0);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('deckSection',new T.Float32BufferAttribute(section,1));
  geometry.setAttribute('deckFace',new T.Float32BufferAttribute(face,2));
  const mesh=new T.Mesh(geometry,material);mesh.name='raven-textured-deck-sides';
  return mesh;
}

function wetReflections(chapter,macro,spots,height){
  const ranges=[[576,275,-82],[1510,895,580],[125,0,0],[498,-123,-524],[1700,200,-1370],[530,50,-500]][chapter-1];
  const batches=Array.from({length:4},()=>[]);
  for(const row of spots){
    const [,z,,,,y]=row;
    const zone=chapter===3?(y>=200?3:y>=159?2:z<125?1:0):ranges.filter(cut=>z<cut).length;
    batches[zone].push(row);
  }
  const material=new T.ShaderMaterial({transparent:true,depthWrite:false,
    side:T.DoubleSide,forceSinglePass:true,blending:T.AdditiveBlending,
    uniforms:{floorMacro:{value:macro}},vertexShader:`
      attribute vec3 tint;
      attribute vec4 shape;
      attribute vec2 slope;
      varying vec3 P,ink;
      varying vec2 q;
      varying vec3 lamp;
      varying float power;
      void main(){
        q=uv;ink=tint;power=shape.z;lamp=position;
        vec2 eye=cameraPosition.xz-position.xz;
        vec2 axis=length(eye)>1.?normalize(eye):vec2(0.,1.);
        vec2 offset=axis*q.y*shape.y+vec2(-axis.y,axis.x)*q.x*shape.x;
        P=position+vec3(offset.x,dot(offset,slope),offset.y);
        gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
      }`,fragmentShader:`
      uniform sampler2D floorMacro;
      varying vec3 P,ink,lamp;
      varying vec2 q;
      varying float power;
      void main(){
        float lengthFade=(1.-q.y)*(1.-q.y*.74);
        float widthFade=1.-smoothstep(.14,1.,abs(q.x));
        float bands=.62+.38*sin(q.y*74.+sin(P.x*1.7-P.z*2.)*1.4);
        float splits=.53+.47*smoothstep(.0,.95,cos(q.x*14.+q.y*5.));
        float wet=texture2D(floorMacro,(vec2(P.x,-P.z)+vec2(39.,97.))/123.).g;
        float dist=1.-smoothstep(95.,360.,distance(cameraPosition,lamp));
        float view=1.-.5*abs(normalize(cameraPosition-P).y);
        float energy=power*mix(.22,1.,pow(wet,.92))*lengthFade*widthFade*bands*splits*dist*view;
        gl_FragColor=vec4(ink,energy);
        #include <colorspace_fragment>
      }`});
  const group=new T.Group();group.name='raven-wet-reflections';
  for(const [zone,rows] of batches.entries()){
    const position=[],uv=[],tint=[],shape=[],slope=[],indices=[],color=new T.Color();
    const bounds=new T.Box3(),point=new T.Vector3();
    for(const [x,z,rx,rz,hex,base,gain] of rows){
      const y=height(x,z,base);
      if(Math.abs(y-base)>1)continue;
      const sx=height(x+.30,z,y)-height(x-.30,z,y),sz=height(x,z+.30,y)-height(x,z-.30,y);
      const width=Math.min(3.4,.27*Math.min(rx,rz));
      const length=width*(chapter===3?7.7:12.4)+width*Math.abs(Math.sin(x+z))*4.5;
      color.setHex(hex);
      const i=position.length/3;
      for(const [u,v] of [[-1,0],[-1,1],[1,0],[1,1]]){
        position.push(x,y+.17,z);uv.push(u,v);tint.push(...color);
        shape.push(width,length,Math.min(1.68,gain*(chapter===3?1.75:2.65)),0);
        slope.push(T.MathUtils.clamp(sx/.60,-.50,.50),T.MathUtils.clamp(sz/.60,-.50,.50));
      }
      bounds.expandByPoint(point.set(x-length,y-length*.5,z-length));
      bounds.expandByPoint(point.set(x+length,y+length*.5,z+length));
      indices.push(i,i+1,i+2,i+2,i+1,i+3);
    }
    if(!indices.length)continue;
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geometry.setAttribute('tint',new T.Float32BufferAttribute(tint,3));
    geometry.setAttribute('shape',new T.Float32BufferAttribute(shape,4));
    geometry.setAttribute('slope',new T.Float32BufferAttribute(slope,2));geometry.setIndex(indices);
    geometry.boundingSphere=bounds.getBoundingSphere(new T.Sphere());
    const mesh=new T.Mesh(geometry,material);mesh.name=`raven-wet-reflections-${'ABCD'[zone]}`;
    mesh.renderOrder=2;group.add(mesh);
  }
  return group;
}

function topSurfaces(stage){
  const patches=[];
  for(const {a,b,dx,dz,width,length,grade} of stage.ramps??[]){
    const x=-dz*width/2,z=dx*width/2;
    const corners=[[a.x-x,a.height,a.z-z],[a.x+x,a.height,a.z+z],
      [b.x+x,b.height,b.z+z],[b.x-x,b.height,b.z-z]];
    patches.push({corners,height(px,pz){
      const x=px-a.x,z=pz-a.z,along=x*dx+z*dz;
      if(along>=0&&along<=length&&Math.abs(x*dz-z*dx)<=width/2)return a.height+along*grade;
    }});
  }
  const decks=stage.blocks.filter(b=>b.kind==='landing'&&stage.episode===2||b.id?.startsWith('quarantine-terrace/')||
    ['shop-platform','library-floor','lower','middle','upper','lift-1','lift-2','lift-3','spire-launch'].includes(b.id));
  for(const {x,z,h,w,d,kind} of decks){
    const corners=kind==='landing'?null:
      [[x-w/2,h,z+d/2],[x+w/2,h,z+d/2],[x+w/2,h,z-d/2],[x-w/2,h,z-d/2]];
    patches.push({corners,height(px,pz){if(Math.abs(px-x)<=w/2&&Math.abs(pz-z)<=d/2)return h;}});
  }
  for(const {x,z,height,radius} of stage.disks??[])patches.push({height(px,pz){
    if(Math.hypot(x-px,z-pz)<=radius-.35)return height;
  }});
  return patches;
}

export async function loadFieldFloor(root,stage,spots,exposure,clock){
  const chapter=stage.episode,look=stage.ravenLook;
  const textures=stage.appearanceChapter??chapter;
  const [color,nr,macro]=await Promise.all([
    fieldTexture(textures,'floor'),fieldTexture(textures,'floor-nr',true),fieldTexture(textures,'floor-macro',true),
  ]);
  const pools=Array.from({length:4},()=>new T.Vector4(0,0,0,1)),poolTint=pools.map(()=>new T.Color(0));
  const lights=spots.map(([x,z,rx,rz,c,y,gain])=>({x,z,y,radius:Math.max(rx,rz)*1.8,
    color:new T.Color(c).multiplyScalar(gain*2.95),distance:0}));
  const uniforms={
    floorColor:{value:color},floorNR:{value:nr},floorMacro:{value:macro},
    skyHigh:{value:new T.Color(look.zenith)},skyLow:{value:new T.Color(look.horizon)},
    fogColor:{value:new T.Color(look.fog)},sunDirection:{value:new T.Vector3(...look.direction).normalize()},
    sunTint:{value:new T.Color(look.key)},fogDensity:{value:look.fade},detailFade:{value:chapter===3?82:chapter===4?126:180},
    exposure,
    cloudBand:{value:new T.Vector2(chapter===3?190:10000,chapter===3?233:10001)},
    cloudLow:{value:new T.Color(0xd9b595)},cloudHigh:{value:new T.Color(0x6798cb)},
    galleryViolet:{value:new T.Color(0x171021)},
    pools:{value:pools},poolTint:{value:poolTint},
  };
  const defines=[{QUARANTINE_FLOOR:1},{WORKSHOP_BOUNCE:1},{RELAY_FLOOR:1},{GALLERY_FLOOR:1},{HIGHWAY_FLOOR:1},
    {BORDER_FLOOR:1}][chapter-1];
  const mats=[
    new T.ShaderMaterial({uniforms,defines,vertexShader:floorVertex,fragmentShader:floorFragment}),
    new T.ShaderMaterial({uniforms,defines,vertexShader:floorVertex,fragmentShader:floorFragment,
      vertexColors:true,side:T.DoubleSide}),
  ];
  const patches=topSurfaces(stage),positions=[];
  for(const {corners} of patches){
    if(!corners)continue;
    for(const i of [0,1,2,0,2,3]){
      const [x,y,z]=corners[i];
      positions.push(x,y+.035,z);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  const tops=new T.Mesh(geometry,mats[0]);
  tops.name='raven-textured-aprons';
  const ground=root.getObjectByName(chapter===1?'quay-flight-deck':'operation-flight-deck');
  const raised=root.children.filter(m=>m.name==='raven-deck-inlays'||m.name==='raven-deck-cap');
  const sides=chapter===3?deckSides(stage,new T.ShaderMaterial({uniforms:{...uniforms,clock},defines:{DECK_SIDE:1},
    vertexShader:floorVertex,fragmentShader:floorFragment})):null;
  const reflections=wetReflections(chapter,macro,spots,height);

  function attach(){
    if(stage.floorMeshes){
      for(const mesh of stage.floorMeshes)mesh.material=mats[0];
      root.add(reflections);
      return;
    }
    ground.material.dispose();
    ground.material=mats[0];
    for(const mesh of raised){
      mesh.material.dispose();
      mesh.material=mats[1];
      if(!mesh.geometry.hasAttribute('paintFade'))mesh.geometry.setAttribute('paintFade',
        new T.Float32BufferAttribute(new Float32Array(mesh.geometry.attributes.position.count).fill(1),1));
    }
    root.add(tops,reflections);
    if(sides)root.add(sides);
  }
  function height(x,z,h){
    if(stage.floorHeight)return stage.floorHeight(x,z,h);
    let result=stage.groundHeight?.(x,z)??0;
    for(const patch of patches){
      const y=patch.height(x,z);
      if(y!==undefined&&(Math.abs(y-h)<Math.abs(result-h)||y===h))result=y;
    }
    return result;
  }
  function update({actor:a}){
    for(const light of lights)light.distance=Math.hypot(a.x-light.x,a.z-light.z,1.7*(a.y-light.y))-light.radius*.28;
    lights.sort((a,b)=>a.distance-b.distance);
    for(let i=0;i<pools.length;i++){
      const l=lights[i];
      pools[i].set(l.x,l.y+4,l.z,1/(l.radius*l.radius));
      poolTint[i].copy(l.color);
    }
  }
  function dispose(){
    tops.removeFromParent();
    geometry.dispose();
    sides?.removeFromParent();sides?.geometry.dispose();sides?.material.dispose();
    reflections.removeFromParent();
    for(const mesh of reflections.children)mesh.geometry.dispose();
    reflections.children[0]?.material.dispose();
    for(const mat of mats)mat.dispose();
    for(const texture of [color,nr,macro])texture.dispose();
  }
  return {attach,height,update,dispose,uniforms,detail:{color,nr},textures:[color,nr,macro],reflections,sides};
}

