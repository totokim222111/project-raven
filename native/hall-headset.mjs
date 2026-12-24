// The hangar on a headset, and on the lightest desktop tier.
// The same room as native/bay-light.mjs: the lamps modelled in the hall light it. What the desktop solves lamp by lamp
// is folded here into closed forms. Two roof strips count as endless, the service frames as one short lamp, and the
// polish reads the baked hall instead of a second render. Five texture reads at most, no extra pass, one program.
import * as T from 'three';
import {plateSheet} from '../render/field-surface.mjs';
import {fieldMap} from './tide-surface.mjs';

export const headsetHall=/*glsl*/`
varying vec2 ambient;
varying vec3 P,N,C,Q;
varying float E;
uniform float contactAlpha,progress,hallReady,gate;
uniform vec3 haze,zenith,sun,direction;
uniform vec4 cradlePose,frontPad,rearPad;
uniform sampler2D grain,plating,floorShadow,hallView;
float sat(float x){return clamp(x,0.,1.);}
vec3 hallPanel(vec2 uv,float lod){vec3 a=textureLod(hallView,uv*.5,lod).rgb;return 4.*a*a;}
// The baked hall along r, taken from where that ray meets the walls.
vec3 hallLook(vec3 r,float lod){
  vec3 s=vec3(r.x<0.?-1.:1.,r.y<0.?-1.:1.,r.z<0.?-1.:1.);
  vec3 wall=vec3(13.9*s.x,s.y>0.?7.2:0.,s.z>0.?10.:-17.9),t=(wall-P)/(r+s*.0001);
  vec3 q=normalize(P+r*max(0.,min(t.x,min(t.y,t.z)))-vec3(0.,2.5,-5.6));
  vec2 panel=vec2(.5+atan(q.x,-q.z)*.159154943,.5+asin(clamp(q.y,-1.,1.))*.318309886);
  vec2 pad=min(vec2(.24),exp2(ceil(lod))*.55/vec2(256.,128.));
  vec3 a=hallPanel(clamp(panel,pad,1.-pad),lod);
  float seam=.5*smoothstep(.5-3.2*pad.x,.5,abs(panel.x-.5));
  if(seam>.001)a=mix(a,hallPanel(vec2(panel.x<.5?1.-pad.x:pad.x,clamp(panel.y,pad.y,1.-pad.y)),lod),seam);
  return a;
}
void main(){
  vec3 g=normalize(N),n=g,view=cameraPosition-P;
  float range=length(view);view/=range;
  vec3 an=abs(g);
  vec2 plane=an.y>max(an.x,an.z)?P.xz:an.x>an.z?vec2(P.z,P.y):P.xy;
  float tone=dot(C,vec3(.25,.60,.15)),warm=smoothstep(.02,.10,C.r-C.b);
  float deck=step(.72,g.y)*step(P.y,.004),print=step(.72,g.y)*step(.004,P.y)*step(P.y,.075);
  #ifdef BERTH
  deck=print=0.;
  #endif
  vec4 big=texture2D(grain,plane*.053+.17),fine=texture2D(grain,plane*.57);
  vec3 base;float metal=0.,rough=.5,open=1.;
  vec2 centre=P.xz-vec2(0.,-6.);
  // Polished floors mirror by their slow swell. Their grain only decides how soft the picture is.
  vec3 swell=normalize(g+vec3(big.g-.5,0.,big.b-.5)*.010);
  if(deck>.5||print>.5&&E<.1){
    // Poured slabs under a clear coat, polished by traffic and dulled where oil and rubber lay.
    vec2 slab=vec2(3.5,5.5),cell=P.xz/slab+vec2(.5,.045),edge=(.5-abs(fract(cell)-.5))*slab;
    base=mix(vec3(.040,.043,.047),vec3(.076,.079,.081),sat(big.r*.95+fine.g*.25-.12));
    base*=.90+.20*fract(sin(dot(floor(cell),vec2(12.99,78.23)))*43758.5);
    float seam=1.-smoothstep(.012,.030+range*.0016,min(edge.x,edge.y));
    float oil=smoothstep(.55,.78,big.b*.75+fine.r*.35)*exp(-.018*dot(centre,centre));
    float tyre=abs(abs(P.x)-2.95-.16*(big.g-.5)),tyres=exp(-9.*tyre*tyre)*smoothstep(.36,.62,fine.b);
    float gloss=sat(.52+.62*(big.g-.5)+.14*(fine.r-.5));
    base=mix(mix(base,vec3(.018,.017,.016),.72*oil+.50*tyres),vec3(.012),seam*.8);
    rough=clamp(mix(.44,.17,gloss)+.22*tyres-.10*oil+.4*seam,.13,.8);
    n=normalize(g+vec3(fine.g-.5,0.,fine.b-.5)*.026*(1.-smoothstep(5.,18.,range)));
    vec2 baked=texture2D(floorShadow,vec2((P.x+16.)/32.,1.-(P.z+61.)/71.)).rg;
    open=1.-.72*baked.g;
    if(deck<.5){
      // Lines and rails laid on the floor. The paint is scuffed through where wheels cross it.
      float worn=smoothstep(.44,.64,big.r*.45+fine.g*.60),bright=step(.30,tone)*(1.-warm);
      metal=bright*.8*(1.-worn);
      base=mix(mix(vec3(tone),C,.5+.5*warm)*mix(.58,.50,warm),base,worn*.85);rough=mix(.42,rough,worn);
    }
  }else{
    // Painted steel: quiet colours, with orange and yellow kept for what must be seen.
    float bare=smoothstep(.34,.46,tone)*(1.-warm);
    metal=mix(.10,.86,bare);rough=mix(.52,.38,bare)+(big.g-.5)*.15+(fine.r-.5)*.13;
    base=mix(mix(C,vec3(tone),.70)*vec3(.94,1.,1.05),C*vec3(.86,.78,.66),warm)*mix(.52,.78,bare)*mix(.80,1.16,big.r);
    vec2 sheet=plane*(tone<.03?.150:.235)+vec2(.07,.21);
    vec3 drawn=texture2D(plating,sheet).rgb;
    float line=dot(drawn,vec3(.3,.5,.2)),broad=1.-smoothstep(.30,.46,tone),gap=(1.-smoothstep(.40,.72,line))*broad*mix(1.,.55,step(5.6,P.y));
    base=mix(base,base*.78,smoothstep(.79,.74,line)*broad*(1.-gap));base=mix(base,vec3(.010,.010,.011),gap*.80);
    base=mix(base,vec3(.34,.19,.045),smoothstep(.10,.26,drawn.r-drawn.b)*broad*.55);
    open=1.-.40*gap;rough+=.12*gap;
    // Years of drips under every ledge, and dirt that climbs from the floor.
    float streak=smoothstep(.56,.86,big.b*.6+fine.a*.45)*(1.-smoothstep(.55,.85,an.y));
    base=mix(base,base*vec3(.46,.40,.35)+vec3(.006,.004,.002),streak*.42);
    base*=mix(.62,1.,smoothstep(0.,1.3,P.y));
  }
  base=max(base,vec3(.008));rough=clamp(rough,.13,1.);
  n=normalize(n-view*min(0.,dot(n,view)-.05)*1.01);
  // A flat face seen edge-on is a hairline on screen. Left at full gloss it would flash white along every beam.
  float nv=sat(dot(n,view)),e=1.-nv,e2=e*e,lean=mix(smoothstep(.02,.16,dot(g,view)),1.,deck);
  vec3 F0=mix(vec3(.045),base,metal),paint=base*(1.-metal),sheen=F0+(max(vec3(1.-rough),F0)-F0)*e2*e2*e*lean;
  vec3 R1=reflect(-view,swell),R=deck>.5?R1:reflect(-view,n);
  if(P.y>.14&&P.y<.248&&g.y>.65){
    // What the soles of the machine keep dark on the cradle.
    vec2 d=P.xz-cradlePose.zw,local=mat2(cradlePose.x,cradlePose.y,-cradlePose.y,cradlePose.x)*d;
    local.x=abs(local.x);
    vec2 clipD=max(abs(local-frontPad.xy)-frontPad.zw,vec2(0.));
    float pad=dot(clipD,clipD);
    if(rearPad.z>0.){clipD=max(abs(local-rearPad.xy)-rearPad.zw,vec2(0.));pad=min(pad,dot(clipD,clipD));}
    open*=1.-contactAlpha*(.66*exp(-30.*pad)+.22*exp(-4.6*pad));
  }
  // The bounced light of the room, then the lamps: two long roof strips, the lit frames behind the cradle, the sconces
  // along both walls and the pair of panels on the front of the cradle.
  vec3 rgb=(paint+base*metal*.4)*mix(vec3(.064,.067,.073),vec3(.168,.190,.214),n.y*.5+.5)*open;
  float ends=smoothstep(10.,4.,P.z)*smoothstep(-60.,-50.,P.z);
  vec2 a=vec2(-6.2,7.12)-P.xy,b=vec2(6.2,7.12)-P.xy;
  vec3 fall=vec3(1.,.80,.56)*ends*(1.24*sat(dot(n.xy,a))/(dot(a,a)+.3)+.76*sat(dot(n.xy,b))/(dot(b,b)+.3));
  vec3 q=vec3(0.,4.3,clamp(P.z,-16.4,-9.3))-P;float qq=dot(q,q)+1.4;
  fall+=vec3(.70,.87,1.)*27.*sat(dot(n,q)*inversesqrt(qq)*.86+.14)/(qq*(1.+.05*qq));
  q=vec3((P.x<0.?-13.35:13.35),5.86,floor((P.z-3.)/5.5+.5)*5.5+3.)-P;qq=dot(q,q);
  fall+=vec3(.80,.94,1.)*4.9*sat(dot(n,q)*inversesqrt(qq)*.86+.14)/(.7+qq);
  q=vec3(P.x<0.?-2.47:2.47,3.78,-6.52)-P;qq=dot(q,q);
  fall+=vec3(.72,.88,1.)*6.6*sat(dot(n,q)*inversesqrt(qq))*smoothstep(-.4,1.2,P.z+6.5)/(.5+qq);
  // Floods over the cradle, with the machine's own shadow thrown away from them.
  float reach=1.-smoothstep(2.7,7.6,length((P.xz-vec2(0.,-5.9))*vec2(1.,.80)));
  reach*=smoothstep(5.5,4.7,P.y);
  if(reach>.001){
    const vec3 key=vec3(-.3580,.8354,.4177);
    vec2 away=P.xz-cradlePose.zw;float along=clamp(dot(away,vec2(.651,-.759)),0.,2.7);
    away-=along*vec2(.651,-.759);
    float shade=1.-.80*contactAlpha*exp(-1.05*dot(away,away))*step(P.y,.6);
    float nh=sat(dot(n,normalize(key+view))),r2=rough*rough*rough*rough,den=nh*nh*(r2-1.)+1.;
    rgb+=vec3(.63,.66,.69)*2.2*sat(dot(n,key))*reach*shade*open*(paint+min(vec3(4.),F0*r2/max(.00001,3.14159*den*den)*.25));
  }
  rgb+=fall*(paint*1.02+base*metal*.22)*mix(.5,1.,open);
  float marker=exp(-6.5*abs(abs(P.x)-1.45))*smoothstep(-17.6,-16.,P.z)*smoothstep(-7.4,-8.2,P.z)*exp(-2.2*max(0.,P.y));
  rgb+=vec3(1.,.42,.10)*marker*(paint+.02);
  // The launch door: once it moves, the sky outside is the largest lamp in the hall, and its shape stands in the polish.
  float inside=smoothstep(-19.4,-17.86,P.z),wide=4.1*gate;
  vec3 dawnFace=vec3(0.);float face=0.;
  if(gate>.001&&inside>0.){
    q=vec3(clamp(P.x,-wide,wide),clamp(P.y,.5,5.6),-17.92)-P;qq=dot(q,q)+.01;
    vec3 l=q*inversesqrt(qq);
    rgb+=haze*14.6*gate/(14.6+qq)*sat(dot(n,l)*.85+.15)*sat(-l.z+.12)*(paint+base*metal*.3)*inside*mix(.5,1.,open);
    if(R.z<-.01){
      vec3 hit=P+R*((-17.92-P.z)/R.z);float soft=.12+rough*(1.+.16*(P.z+18.));
      face=smoothstep(wide+soft,wide-soft,abs(hit.x))*smoothstep(-soft,soft,hit.y)*smoothstep(5.9+soft,5.9-soft,hit.y)*inside;
      dawnFace=haze*1.05;
    }
  }
  // What stands in the polish. The roof strips are too thin for the baked picture, so they are drawn over it.
  vec3 seen=mix(vec3(.030,.036,.043),hallLook(R,.5+rough*4.2+.7*deck),hallReady)*(1.-.5*step(P.y,.3)*step(R.y,0.));
  seen=min(seen,mix(vec3(4.),vec3(.42),deck));
  if(R1.y>.04&&P.y<6.9){
    vec3 hit=P+R1*((7.12-P.y)/R1.y);
    float w=.24+(.045+rough*rough)*(hit.y-P.y)*1.25,d=abs(hit.x)-6.2;
    seen+=vec3(1.,.82,.60)*(hit.x<0.?1.7:1.1)*(.24/w)*exp(-d*d/(w*w))*smoothstep(12.,5.,hit.z)*smoothstep(-58.,-48.,hit.z);
  }
  rgb+=mix(seen,dawnFace,face)*sheen*open*(1.12-.45*rough);
  #ifdef BERTH
  if(gate>.001&&inside<1.){
    // Out on the apron: the chapter's own sun and sky.
    float r2=rough*rough*rough*rough,nh=sat(dot(n,normalize(direction+view))),den=nh*nh*(r2-1.)+1.;
    // Amber lamps sunk in the deck beside the rails draw the way out to sea.
    float led=exp(-4.6*abs(abs(P.x)-1.73))*(.55+.45*cos(6.48*P.z+1.3))*(1.-smoothstep(0.,.61,P.y));
    vec3 out3=(paint+base*metal*.35)*(mix(haze*.55,haze*.62+zenith*.70,.5+.5*n.y)*mix(.55,1.,open)+vec3(1.,.42,.10)*led*2.6)+vec3(.23,.088,.014)*led;
    out3+=sun*sat(dot(n,direction))*(paint+min(vec3(4.),F0*r2/max(.00001,3.14159*den*den)*.25));
    out3+=mix(haze,zenith,sat(R.y*1.4))*sheen*(1.-.55*rough);
    out3=mix(out3,haze,1.-exp(-max(0.,range-14.)*.010));
    rgb=mix(out3,rgb,inside);
  }
  #endif
  // Air between here and the far end.
  rgb=mix(rgb,vec3(.031,.040,.050),(1.-exp(-max(0.,range-4.)*.011))*inside);
  // Fittings that shine by themselves.
  vec3 lamp=mix(vec3(1.26,.56,.14),vec3(.86,1.06,1.22),step(.47,C.b));
  float dim=mix(.24,1.,smoothstep(.1,.39,P.y));
  #ifdef BERTH
  // Tubes and markers of the berth keep the colour they were built with. Seen edge-on they fade instead of breaking into dashes.
  float full=smoothstep(.01,.20,dot(g,view));
  rgb=mix(rgb,mix(lamp,C*1.35,.6)*(1.05+1.2*step(.60,C.b)*full),step(.5,E)*mix(.12,1.,full));
  #else
  rgb+=base*E*.8;
  rgb=mix(rgb,lamp*(1.05+1.7*E*step(.47,C.b)+.7*E)*dim,smoothstep(.52,.93,E));
  if(E>.65&&abs(P.x)<2.2)rgb+=progress*vec3(.09,.22,.16);
  #endif
  gl_FragColor=vec4(max(rgb,vec3(0.)),1.);
  #include <colorspace_fragment>
}`;

const berthVertex=/*glsl*/`
varying vec2 ambient;varying vec3 P,N,C,Q;varying float E;
void main(){
  vec4 w=modelMatrix*vec4(position,1.);P=w.xyz;Q=position;N=normalize(mat3(modelMatrix)*normal);
  C=color.rgb;ambient=vec2(1.);E=step(75.,uv.x);
  gl_Position=projectionMatrix*viewMatrix*w;
}`;
/** The launch berth is its own mesh with its own attributes. It wears the same steel under the same lamps. */
export const berthSteel=uniforms=>new T.ShaderMaterial({name:'berth-steel',vertexColors:true,toneMapped:false,
  defines:{BERTH:1},uniforms,vertexShader:berthVertex,fragmentShader:headsetHall});

/** Give the hall its headset steel. The baked view arrives behind it; until then the polish shows an even dusk. */
export function dressHeadset(room){
  const u=room.uniforms;
  Object.assign(u,{grain:{value:fieldMap()},plating:{value:plateSheet()},hallReady:{value:0},hallView:{value:null},
    gate:{value:0},haze:{value:new T.Vector3(.5,.55,.6)},zenith:{value:new T.Vector3(.2,.3,.5)},
    sun:{value:new T.Vector3(1,.74,.50)},direction:{value:new T.Vector3(.18,.22,-.9).normalize()}});
  const view=new T.TextureLoader(new T.LoadingManager()).load('./assets/flight/bay-radiance.webp',()=>{u.hallReady.value=1;});
  view.flipY=false;view.minFilter=T.LinearMipmapLinearFilter;view.name='baked hall';
  u.hallView.value=view;
  room.addEventListener('dispose',()=>view.dispose());
  room.fragmentShader=headsetHall;room.needsUpdate=true;
}
