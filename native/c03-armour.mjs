// C-03 in the field: a train a mile long. Nineteen cars wear one of two builds of the same ring, the head, the car with the
// vault, the tail and the clamps are drawn once. The shape and how open every corner lies are baked (tools/bake_c03.py); its
// plating, rust, weed and lights are painted here by the chapter's own light (render/place-light.mjs). c03-rig.mjs moves its
// parts, sounder.mjs its spine. Everything is drawn in the layout's units; `ratio` of the world's go into one of them.
import * as T from 'three';
import {placeShader,placeUniforms} from '../render/place-light.mjs';
import {fetchArmour} from './c01-armour.mjs';
import {lightVeil} from './socket-radiance.mjs';
import {nodes} from './worm-layout.mjs';
import {ratio} from './sounder.mjs';
import {rings,ringBones,trunkBones,trunkPose,nodePose,thinner,middle,pitch,hinge,hull} from './c03-rig.mjs';

const {PI,sin,cos,exp,abs,max,min,sqrt,hypot}=Math;
const {clamp,smoothstep}=T.MathUtils;
const fire=new T.Color(1,.205,.038);

const vertex=/*glsl*/`
attribute vec4 lean,kind;attribute vec2 ink;
uniform float unit;
#ifdef TRUNK
uniform vec4 joints[JOINTS];uniform vec2 lives[PARTS];
#else
uniform vec4 car;uniform float thin,chain;
#endif
varying vec3 at,facing,seat,seatN,body,bodyN;varying vec2 st,dec;varying float open;
flat varying vec3 part;flat varying vec4 node;
void main(){
  vec4 p=vec4(position*unit,1.);vec3 n=lean.xyz;float code=kind.z;
  seat=body=p.xyz;seatN=bodyN=n;
  #ifdef TRUNK
    int bone=int(kind.x+.5),row=bone*3;
    vec4 a=joints[row],b=joints[row+1],c=joints[row+2];
    vec3 q=p.xyz;
    // The vault lies on its side: its own up is the flank that faces the quay. Doors are drawn round their hinges.
    if(bone==4)q+=vec3(HINGE,0.);else if(bone==5)q+=vec3(-1.,1.,1.)*vec3(HINGE,0.);
    if(bone>2&&bone<6){body=vec3(-q.y,q.x,q.z);bodyN=vec3(-n.y,n.x,n.z);}
    vec4 w=modelMatrix*vec4(dot(a,p),dot(b,p),dot(c,p),1.);
    facing=mat3(modelMatrix)*vec3(dot(a.xyz,n),dot(b.xyz,n),dot(c.xyz,n));
    node=vec4(lives[bone],kind.x*7.3,.25);
  #else
    if(kind.x>.5){p.z+=chain;seat.z=body.z=p.z;}
    vec4 w=modelMatrix*p;
    facing=mat3(modelMatrix)*(n/vec3(thin*thin,thin*thin,1.));
    node=car;
  #endif
  at=w.xyz;st=uv;dec=ink/4096.;open=max(0.,lean.w);part=vec3(kind.x,kind.y,code>254.5?-1.:code);
  gl_Position=projectionMatrix*viewMatrix*w;
}`;

const fragment='#define PLACE_FLEET\n#define PLACE_RUNS .34\n'+placeShader+/*glsl*/`
uniform sampler2D trim,marks;
uniform float clock,alive,hurt,beat,doors;
uniform vec3 kettle;
varying vec3 at,facing,seat,seatN,body,bodyN;varying vec2 st,dec;varying float open;
flat varying vec3 part;flat varying vec4 node;
const vec3 fire=vec3(1.,.205,.038),amber=vec3(1.,.50,.12),warm=vec3(1.,.66,.35);
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float waver(vec3 p){return .5+.5*sin(p.x*1.7+clock*2.3)*sin(p.y*2.1-clock*3.1+p.z*.9);}
// A joint of the given half width. Narrower than a pixel it gets fainter, never thinner.
float joint(float d,float wide,float fw){fw=max(fw,1e-5);return pSat((wide-d)/fw+.5)*min(1.,2.*wide/fw);}
// The shell of a ship: strakes of uneven width, their butts anywhere. q: along the hull and round it.
// x: joints, y: how this plate's tone differs, z: its lot, w: the same for one plate in eight that was put in later.
vec4 shell(vec2 q,vec2 size,float wide,out vec2 seat_){
  vec2 fw=fwidth(q);q.y+=.27*size.y*sin(q.y*2.3/size.y+node.z);
  vec2 k=q/size;float row=floor(k.y);k.x+=hash(vec2(row,node.z+3.7));seat_=fract(k)-.5;
  vec2 cell=vec2(floor(k.x),row),e=(.5-abs(seat_))*size;
  float lot=hash(cell+node.z),clear_=pSat(1.7-3.*max(fw.x/size.x,fw.y/size.y));
  return vec4(max(joint(e.x,wide,fw.x),joint(e.y,wide,fw.y)),(lot-.5)*clear_,lot,step(.875,lot)*clear_);
}
#ifndef PLACE_LITE
// Tilts the normal by the slope of a height drawn in the coordinates q.
vec3 dent(vec3 N,vec2 q,vec2 slope){
  vec2 sx=dFdx(q),sy=dFdy(q);
  vec3 a=cross(dFdy(at),N),b=cross(N,dFdx(at)),tx=a*sx.x+b*sy.x,ty=a*sx.y+b*sy.y;
  float k=max(dot(tx,tx),dot(ty,ty));
  return k>0.?normalize(N-(tx*slope.x+ty*slope.y)*inversesqrt(k)):N;
}
#endif
// How many units one cell of the sheet is stretched over, along either side of it.
vec2 stretch(){
  vec2 sx=dFdx(st),sy=dFdy(st);vec3 px=dFdx(seat),py=dFdy(seat);
  return .25*vec2(length(px*sy.y-py*sx.y),length(py*sx.x-px*sy.x))/max(abs(sx.x*sy.y-sx.y*sy.x),1e-14);
}
// A row of tubes in a tray. x: how bright, y: 1 on glass and 0 on the tray.
vec2 tubes(vec2 size){
  vec2 c=fract(st*4.),d=(.5-abs(c-.5))*size;float px=length(fwidth(seat))*.6;bool lies=size.x>size.y;
  float narrow=.5*min(size.x,size.y),across=lies?d.y:d.x,along=lies?(c.x-.5)*size.x:(c.y-.5)*size.y;
  float inside=pSat((min(d.x,d.y)-.17*narrow)/px+.5),u=1.-across/narrow;
  float gap=joint((.5-abs(fract(along/.86)-.5))*.86,.02,px);
  float small_=smoothstep(.45,1.1,px/narrow);
  return vec2(mix((.42+1.25*exp(-u*u*5.5))*(1.-.75*gap),.85,small_),mix(inside,1.,small_));
}
// One of five signs on the sheet. The badge takes up its left half.
float sign_(float id,vec2 q){
  if(q.x<=0.||q.x>=1.||q.y<=0.||q.y>=1.)return 0.;
  vec4 slot=id<.5?vec4(0.,0.,.5,1.):vec4(.5+.25*mod(id-1.,2.),.5*floor((id-1.)*.5),.25,.5);
  return texture2D(marks,slot.xy+q*slot.zw).a;
}
void main(){
  vec3 toward=cameraPosition-at;float depth=length(toward);
  vec3 V=toward/max(depth,.01),g=normalize(facing),N=g;
  vec3 sheet=texture2D(trim,vec2(st.x,st.y*.5)).rgb;
  float id=part.y,shade=sheet.r,wear=sheet.b,metal=.04,rough=.60,paint=0.,flare=0.,glass=0.,lit=node.x;
  #ifndef PLACE_LITE
  if(id<18.5){
    vec3 relief=texture2D(trim,vec2(st.x,st.y*.5+.5)).rgb*2.-1.;
    vec2 sx=dFdx(st),sy=dFdy(st);
    vec3 a=cross(dFdy(at),N),b=cross(N,dFdx(at)),tx=a*sx.x+b*sy.x,ty=a*sx.y+b*sy.y;
    float k=max(dot(tx,tx),dot(ty,ty));
    if(k>0.)N=normalize(N*max(.35,relief.z)+(tx*relief.x-ty*relief.y)*inversesqrt(k)*1.3);
  }
  #endif
  // Where on the hull this is: along it, round it from the top, and how far out.
  #ifdef PLACE_LITE
  wear*=.55;
  #else
  if(id<18.5){vec2 big=stretch();wear*=1.-.78*smoothstep(1.3,4.6,max(big.x,big.y));}
  #endif
  float far=length(body.xy),round_=atan(body.x,body.y)*18.5,down=-abs(round_);
  vec2 out_=body.xy/max(far,.01);float outward=dot(bodyN.xy,out_);
  #ifdef TRUNK
  bool skin=(part.x<.5||(part.x>2.5&&part.x<5.5))&&far>15.;
  #else
  bool skin=part.x<.5;
  #endif
  vec3 base;
  if(id<2.5){base=vec3(.030,.034,.038);metal=.55;rough=.50;}
  else if(id<3.5){base=vec3(.128,.134,.140);metal=.74;rough=.42;}
  else if(id<4.5){base=vec3(.215,.240,.250);paint=1.;rough=.43;}
  else if(id<5.5){base=vec3(.050,.064,.076);paint=1.;rough=.45;}
  else if(id<6.5){
    // Tubes along the bucket ladders and round the gate, small deck lamps between the windows.
    base=part.z>90.?amber:warm;flare=lit*(part.z>90.?1.1:1.75);
    vec2 t=tubes(stretch());flare*=t.x;
    if(t.y<.5){flare=0.;base=vec3(.055,.058,.062);metal=.6;rough=.46;}
  }
  else if(id<8.5){base=vec3(.013,.0135,.014);metal=.1;rough=.88;}
  else if(id<9.5){
    // Collar lights run round the hull and from car to car.
    base=amber;flare=.04+5.5*alive*max(lit,.25)*pow(.5+.5*sin(clock*2.1-part.z*.0314159-node.z*.55),18.);
    #ifdef TRUNK
    if(part.x>17.5)flare=lit*(1.2+1.1*sin(clock*5.2+part.x));
    #endif
    vec2 c=fract(st*4.)*2.-1.;flare*=.40+1.5*exp(-dot(c,c)*2.6);glass=1.;
  }
  else if(id<10.5){base=vec3(.42,.42,.41);metal=.93;rough=.28;}
  else if(id<11.5){
    float swirl=waver(vec3(down*.9+node.z,body.z*1.3,far))*.6+waver(vec3(down*2.3,node.z,body.z*2.7+3.))*.4;
    base=mix(vec3(1.,.105,.014),vec3(1.,.42,.10),swirl*swirl);
    float call=part.z<70.?.85:part.z<130.?1.35:part.z<170.?.30+1.9*doors:1.25;
    flare=.012+max(lit,part.z>130.&&part.z<170.?alive*doors:0.)*call*(.34+1.15*swirl*swirl)*(.30+.95*open);
  }
  else if(id<12.5){base=vec3(.300,.150,.036);paint=1.;}
  else if(id<13.5){base=vec3(.225,.118,.066);metal=.88;rough=.42;}
  else if(id<14.5){base=vec3(.016,.016,.017);rough=.86;}
  else if(id<15.5){base=vec3(.55,.555,.56);metal=1.;rough=.17;}
  #ifdef TRUNK
  else if(id<16.5){
    // Lenses: black glass, a bright iris deep inside.
    float r=1.;
    if(part.x>17.5)r=length(seat.xz)/.42;
    else if(part.x>11.5)r=length(seat.xz)/1.08;
    else{
      vec3 p=vec3(abs(seat.x),seat.yz),c=p.x<17.6&&p.y>9.5?vec3(15.233,13.242,-10.688):vec3(19.083,6.572,p.z<-10.1?-11.488:-8.788),n=c.y>9.?vec3(.6197,.5387,-.5708):vec3(.7764,.2673,-.5708);
      p-=c;r=length(p-n*dot(p,n))/(c.y>9.?1.85:.851);
    }
    float iris=1.7*exp(-r*r*13.)+.8*smoothstep(.11,.0,abs(r-.62))+.10*(.5+.5*cos(r*42.));
    base=mix(part.x>17.5?amber:fire,vec3(1.,.86,.62),exp(-r*r*17.));
    flare=.006+(part.x>17.5?lit*2.1:part.x>11.5?alive*(.3+2.4*doors):alive*2.2)*iris;glass=1.;
  }
  #endif
  else if(id<18.5){base=vec3(.021,.0225,.024);paint=.55;rough=.72;}
  else if(id<19.5){
    // Rooms: two windows to a unit, a frame round each, somebody home in most.
    vec2 k=vec2(dec.x*2.,dec.y),fw=fwidth(k);float room=floor(k.x),lot=hash(vec2(room+.5,part.z*1.7+node.z)),kind_=hash(vec2(room+9.5,part.z+node.z*3.1));
    vec2 e=.5-abs(vec2(fract(k.x),k.y)-.5);
    float pane=pSat((e.x-.09)/max(fw.x,.004)+.5)*pSat((e.y-.15)/max(fw.y,.004)+.5),all_=step(185.,part.z);
    float on=max(step(.36,lot),all_)*(.45+.75*kind_),shut=step(.72,fract(lot*7.7))*step(k.y,.35+.4*kind_)*(1.-all_);
    float soft=smoothstep(.45,1.1,fw.x);
    base=mix(mix(vec3(1.,.60,.27),vec3(1.,.40,.11),step(.62,kind_)),vec3(.62,.84,1.),step(.93,kind_)*(1.-all_));
    flare=(.004+lit*mix(on*(1.-.8*shut)*(.55+.55*k.y)*pane,.36,soft)*(all_>.5?.95:.80))*(hurt>.6?step(.25,fract(clock*3.7+lot*9.)):1.);
    if(pane<.5&&soft<.5){glass=0.;flare=0.;base=vec3(.050,.055,.060);metal=.5;rough=.5;}else glass=1.;
  }
  else{
    // The kettle: what everything else on this train is there to feed.
    float swirl=waver(seat*2.1)*.6+waver(seat.zxy*4.3+2.)*.4;
    base=mix(vec3(1.,.055,.010),vec3(1.,.46,.13),swirl*swirl);flare=.01+alive*(.20+.55*beat+doors*(1.0+1.7*beat)*(.45+.75*swirl));
  }
  vec3 rgb;
  if(id>5.5&&id<6.5&&lit<.9)glass=1.;
  if(flare>0.&&glass<.5)rgb=base*flare;
  else if(glass>.5)rgb=base*flare+placeRadiance(at,g,g,V,vec3(.012,.014,.017),0.,.10,open)*.8;
  else{
    float joints=0.,lot=.5,wall_=1.-abs(g.y);
    // Plating the drawing is too large to show. It says how big this is.
    if(skin&&outward>.45&&(paint>.4||id>2.5&&id<3.5)){
      vec2 q=vec2(body.z,round_),mid_;vec4 s=shell(q,vec2(2.31,1.047),.011,mid_);joints=s.x*.52;lot=s.z;
      base*=1.+s.y*.10+s.w*(fract(lot*37.)>.5?.30:-.28);rough+=s.y*.10;
      #ifndef PLACE_LITE
      vec2 mids;vec4 fine=shell(q+vec2(3.1,.4),vec2(.83,.349),.0058,mids);joints=max(joints,fine.x*.34);rough+=fine.y*.12;
      // Welded plate is never quite flat: it sags between the frames it hangs on.
      float ribs=pSat(1.6-fwidth(body.z)*14.);
      N=dent(N,q,vec2(mid_.x*.075+.026*ribs*sin(body.z*17.95),mid_.y*.095)*smoothstep(.3,.8,wall_));
      // Portholes, one in thirty plates.
      if(id<4.5&&fine.z>.966){
        vec2 q=mids*vec2(.83,.349);float r=length(q),fw=max(fwidth(body.z),.002);
        float hole=pSat((.052-r)/fw+.5)*min(1.,.1/fw);
        flare=hole*lit*1.5;base=mix(base,vec3(.02),pSat((.080-r)/fw+.5)*min(1.,.1/fw));
      }
      #endif
      shade*=1.-.55*joints;
    }
    if(part.z>-.5&&(paint>0.)){
      float ink=sign_(part.z,dec)*(1.-smoothstep(.12,.36,wear));
      base=mix(base,id>4.5&&(id<5.5||id>17.5)?vec3(.40,.385,.35):vec3(.026,.030,.034),ink*.9);
    }
    #ifdef TRUNK
    // Its badge goes across both leaves of the gate, burning when what lies behind is awake.
    float brand=0.;
    if(part.x>3.5&&part.x<5.5&&bodyN.x<-.55&&far>17.){
      vec2 q=vec2(.5+body.z/8.6,.5-body.y/8.6);
      brand=sign_(0.,q);
      base=mix(base,vec3(.33,.30,.255),brand*.8*(1.-.5*wear));
    }
    #endif
    base*=mix(1.,shade*shade,.95);
    // Below the water line she is painted red, or was.
    float up=body.y,sea_=0.;
    #ifdef TRUNK
    if(part.x>17.5)up=2.;
    #endif
    #ifdef PLACE_LITE
    float ragged=.5;
    #else
    vec2 lies=abs(bodyN.z)>.7?vec2(round_,far):abs(outward)>.5?vec2(body.z,round_):vec2(body.z,far);
    vec4 grain=texture2D(placeGrain,lies*.071+node.z*.13),fine4=texture2D(placeGrain,lies*.43+node.z*.37);
    float ragged=grain.g*.6+fine4.r*.4;
    #endif
    if(paint>.4&&far>15.){
      float red=smoothstep(-4.98,-5.04,up),boot=smoothstep(-4.26,-4.30,up)*(1.-red);
      base=mix(base,vec3(.178,.040,.026)*(.55+.45*shade)*(.75+.5*lot),red*.92);base=mix(base,vec3(.020,.022,.024),boot*.9);
      float weed=smoothstep(.40,.72,ragged+.30*smoothstep(-5.6,-7.6,up))*smoothstep(-4.9,-6.2,up);
      base=mix(base,mix(vec3(.030,.048,.026),vec3(.135,.140,.118),smoothstep(.62,.80,ragged)*.7),weed*.85);rough=mix(rough,.86,weed*.6);
      sea_=smoothstep(-2.2,-6.4,up);
    }
    float bloom=smoothstep(.04,.40,wear)*mix(.30,.80,paint),flake=smoothstep(.50,.66,wear)*mix(.3,.8,paint);
    base=mix(base,vec3(.140,.060,.026)*(.6+.7*shade),bloom);rough=mix(rough,.82,bloom);metal*=1.-.6*bloom;
    base=mix(base,vec3(.17,.172,.175),flake);metal=mix(metal,.78,flake);rough=mix(rough,.40,flake);
    float lie=smoothstep(.12,.78,g.y),wall=1.-smoothstep(.45,.85,abs(g.y));
    #ifdef PLACE_LITE
    if(paint>.4){
      float streak=pSat(sin(body.z*5.3+3.*sin(body.z*1.9+node.z))*.5+.18)*pSat(.6-.3*lot)*wall;
      base=mix(base,vec3(.115,.052,.024),streak*.42*pSat(.3+joints));
    }
    #else
    if(placeOn>.5){
      float edge=.42*placeEdge(facing,at*.5);
      if(skin&&outward>.6){
        // The hull unrolled: rain and rust run down from the keel plate at the top, on either side.
        vec3 p=vec3(far,down,body.z)*2.5+vec3(0.,node.z*3.7,node.z*11.3);
        placeWeather(p,normalize(vec3(max(abs(outward),.72),clamp(g.y,-.68,.68),bodyN.z)),open-.18,edge,mix(.45,.85,paint),base,metal,rough);
        // Every joint weeps a little below itself.
        float weep=smoothstep(.52,.74,texture2D(placeGrain,vec2(body.z*2.9,down*.11)+node.z).g*.66+fine4.b*.34)*smoothstep(.42,.66,grain.r)*wall*paint;
        base=mix(base,vec3(.165,.060,.020)*(.55+.8*fine4.a),weep*(.34+.4*joints)*(1.-.6*sea_));rough=mix(rough,.84,weep*.4);
      }else placeWeather(body*2.5+part.x*3.1,normalize(bodyN),open-.18,edge,mix(.40,.75,paint),base,metal,rough);
      // Salt dries white on every ledge and under every overhang that drips.
      float salt=pSat(lie*.55+.35*(1.-open))*smoothstep(.52,.80,grain.b*.55+fine4.g*.45)*(1.-sea_);
      base=mix(base,vec3(.40,.415,.42),salt*.34);rough=mix(rough,.9,salt*.5);
    }
    #endif
    // It came out of the sea a moment ago: water still runs off it.
    float soak=pSat(node.w+.55*sea_);
    base*=1.-.34*soak*(1.-metal);rough=mix(rough,.20,soak*.72);
    #ifndef PLACE_LITE
    if(skin&&soak>.02&&outward>.5){
      float run=texture2D(placeGrain,vec2(body.z*.83,down*.045+clock*(.10+.05*lot))+node.z*.7).g,thread=smoothstep(.56,.72,run)*wall*soak;
      rough=mix(rough,.07,thread);base=mix(base,base*.6+vec3(.030,.036,.042),thread*.6);
    }
    #endif
    float ao=open*mix(.62,1.,shade);
    rgb=placeRadiance(at,g,N,V,base,metal,rough,ao);
    // ---- the light it brings along ----
    vec3 give=base*1.5+.010;
    float breath=.72+.28*waver(vec3(down*.35,node.z,clock*.13));
    #ifdef TRUNK
    float tail=part.x<.5?15.9:7.45,nose=part.x<.5?-40.:-8.45;
    if(part.x<.5||(part.x>2.5&&part.x<5.5))
    #else
    float tail=7.45,nose=-8.45;
    #endif
    {
      float glow=exp(-abs(body.z-tail)*1.55)+.50*exp(-max(0.,body.z-nose)*1.35);
      rgb+=fire*give*lit*breath*glow*smoothstep(15.5,17.4,far)*(.35+.65*open)*(.55+.45*abs(bodyN.z))*1.7;
    }
    #ifndef TRUNK
    {
      // Tubes on either side of the ladder, and the glow of the rooms on the galleries in front of them.
      float t=abs(abs(round_)-29.53);
      if(t<3.6&&abs(body.z)<7.2){
        vec2 d=vec2(t-2.04,far-18.12);
        rgb+=warm*give*lit*.62*(.45+.35*abs(bodyN.z))/(.22+dot(d,d))*smoothstep(7.2,5.4,abs(body.z));
      }
      float r=abs(abs(round_)-21.86);
      if(r<2.1&&far<18.4&&node.y<.5)rgb+=warm*give*lit*.42*smoothstep(18.5,17.1,far)*smoothstep(2.1,1.7,r);
    }
    #else
    if(brand>0.)rgb+=(fire*.55+amber*.20)*brand*alive*(.30+.55*beat+1.2*doors)*max(lit,.3);
    #endif
    {
      // The heart lights its vault, the inside of its doors and, once it is out, the hull around it.
      vec3 L=(kettle-at)/RATIO;float d=dot(L,L);
      float shine=alive*(.16+.30*beat+doors*(1.5+1.1*beat));
      // Outside the vault there is nothing to see of it until the doors have opened.
      #ifdef TRUNK
      if(part.x<2.5||part.x>14.5||far>17.4)
      #endif
      shine*=smoothstep(.25,.9,doors);
      rgb+=mix(fire,vec3(1.,.42,.12),.35)*give*shine*pSat(dot(g,L*inversesqrt(d+.01))*.75+.25)*26./(5.+d)*mix(.4,1.,open);
    }
    float rim=pow(1.-pSat(dot(g,V)),2.5);
    rgb+=node.y*(amber*(.03+.09*open)+vec3(1.,.92,.80)*rim*.7);
    if(hurt>.35&&skin)rgb+=alive*fire*joints*smoothstep(.35,.9,hurt)*smoothstep(.42,.62,ragged)*(.9+.5*sin(clock*6.+body.z*1.3));
    rgb+=warm*flare;
  }
  rgb=placeHaze(rgb,at,depth,g.y*.5+.5,flare>0.?.55:.70);
  gl_FragColor=vec4(rgb,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---- signs: a serpent that is the rim of a gear and eats its own end, round the wheel it cuts the sea bed with; its number;
// what a hand should stay out of; tape; the marks that tell how deep it lies ----
export function signs(){
  const c=document.createElement('canvas');c.width=1024;c.height=512;
  const g=c.getContext('2d');g.fillStyle=g.strokeStyle='#fff';
  const TAU=2*PI,shape=pts=>{g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fill();};
  const cell=(i,draw)=>{g.save();g.translate(512+(i%2)*256+128,(i>>1)*256+128);draw();g.restore();};
  const font=(px,weight=800)=>{g.font=weight+' '+px+'px "Raven KR","Malgun Gothic",sans-serif';g.textAlign='center';g.textBaseline='middle';};
  g.save();g.translate(256,256);
  {
    const R=158,from=-.92,sweep=5.78,wide=u=>6+34*Math.pow(min(1,u*1.18),.62),n=160,outer=[],inner=[];
    // u: 0 at the tip of the tail, 1 behind the head. It runs clockwise.
    for(let i=0;i<=n;i++){const u=i/n,a=from+sweep*u,w=wide(u);outer.push([(R+w*.55)*cos(a),(R+w*.55)*sin(a)]);inner.unshift([(R-w*.45)*cos(a),(R-w*.45)*sin(a)]);}
    shape([...outer,...inner]);
    // Teeth of the gear stand on its back.
    for(let i=0;i<25;i++){
      const u=.10+.86*i/25,a=from+sweep*u,w=wide(u),r=R+w*.55-3,k=.055;
      shape([[r*cos(a-k),r*sin(a-k)],[(r+23)*cos(a-k*.62),(r+23)*sin(a-k*.62)],[(r+23)*cos(a+k*.62),(r+23)*sin(a+k*.62)],[r*cos(a+k),r*sin(a+k)]]);
    }
    // Plates along its flank.
    g.globalCompositeOperation='destination-out';g.lineWidth=5;
    for(let i=1;i<26;i++){const u=.06+.90*i/26,a=from+sweep*u,w=wide(u);g.beginPath();g.moveTo((R+w*.42)*cos(a),(R+w*.42)*sin(a));g.lineTo((R-w*.30)*cos(a+.055),(R-w*.30)*sin(a+.055));g.stroke();}
    g.globalCompositeOperation='source-over';
    // The head, jaws open round the tail.
    const a=from+sweep;g.save();g.translate(R*cos(a),R*sin(a));g.rotate(a+PI/2);
    shape([[-14,-26],[20,-36],[58,-30],[96,-11],[92,-3],[50,-7],[30,3],[-14,3]]);shape([[-14,8],[26,9],[46,16],[80,18],[84,25],[42,38],[4,30],[-14,22]]);
    shape([[2,-34],[-30,-54],[-22,-28]]);
    for(const [x,y,d] of [[62,-7,12],[78,-6,10],[60,17,-11]])shape([[x-6,y],[x+6,y],[x,y+d]]);
    g.globalCompositeOperation='destination-out';shape([[24,-25],[46,-21],[28,-16]]);g.globalCompositeOperation='source-over';
    g.restore();
    // The cutter.
    for(let i=0;i<5;i++){g.save();g.rotate(i*TAU/5);g.beginPath();g.moveTo(8,-22);g.bezierCurveTo(16,-62,46,-88,84,-74);g.bezierCurveTo(74,-44,52,-22,25,-4);g.closePath();g.fill();g.restore();}
    g.globalCompositeOperation='destination-out';g.beginPath();g.arc(0,0,20,0,TAU);g.fill();g.globalCompositeOperation='source-over';
    g.beginPath();g.arc(0,0,12,0,TAU);g.fill();
  }
  g.restore();
  cell(0,()=>{font(94);g.fillText('C-03',0,-34);g.fillRect(-106,24,212,9);font(38,700);g.fillText('리바이어던',0,64);});
  cell(1,()=>{g.lineWidth=13;g.lineJoin='miter';g.beginPath();g.moveTo(0,-92);g.lineTo(98,74);g.lineTo(-98,74);g.closePath();g.stroke();
    for(let i=0;i<8;i++){g.save();g.translate(0,20);g.rotate(i*TAU/8);g.fillRect(-7,-40,14,16);g.restore();}
    g.lineWidth=11;g.beginPath();g.arc(0,20,23,0,TAU);g.stroke();});
  g.save();g.beginPath();g.rect(512,256,256,256);g.clip();g.translate(512,256);for(let k=-5;k<5;k++)shape([[k*64,256],[k*64+32,256],[k*64+288,0],[k*64+256,0]]);g.restore();
  cell(3,()=>{font(44,800);for(let k=0;k<5;k++){g.fillText(String(48-2*k),-4,-100+k*50);g.fillRect(28,-102+k*50,14,6);g.fillRect(28,-77+k*50,8,5);}});
  const t=new T.CanvasTexture(c);t.colorSpace=T.NoColorSpace;t.flipY=false;t.anisotropy=8;return t;
}

/** The same corners, only the triangles whose first corner passes. */
function part(source,takes){
  const from=source.index.array,kind=source.attributes.kind.array;let n=0;
  for(let i=0;i<from.length;i+=3)if(takes(kind,4*from[i]))n+=3;
  const to=new from.constructor(n),g=new T.BufferGeometry();
  for(let i=0,k=0;i<from.length;i+=3)if(takes(kind,4*from[i])){to[k++]=from[i];to[k++]=from[i+1];to[k++]=from[i+2];}
  for(const name of ['position','lean','uv','kind','ink'])g.setAttribute(name,source.attributes[name]);
  g.setIndex(new T.BufferAttribute(to,1));g.boundingSphere=new T.Sphere(new T.Vector3(),25);
  return g;
}

/** The body of chapter 20's boss. low: the headset and the light tiers. */
export async function loadTrain(low=false){
  const [far,near]=await Promise.all([fetchArmour('c03',true,1),low?null:fetchArmour('c03',false,1)]);
  if(near)far.trim.dispose();
  const own={unit:{value:far.unit},clock:{value:0},alive:{value:1},hurt:{value:0},beat:{value:0},doors:{value:0},kettle:{value:new T.Vector3(0,-9999,0)},
    trim:{value:(near??far).trim},marks:{value:signs()}};
  const rows=new Float32Array(12*trunkBones.length),lives=Array.from({length:trunkBones.length},()=>new T.Vector2(1,0));
  const lite={RATIO:ratio.toFixed(3),HINGE:hinge.map(v=>v.toFixed(4)).join(','),...low?{PLACE_LITE:1}:{}};
  const make=(name,defines,extra)=>new T.ShaderMaterial({name,vertexShader:vertex,fragmentShader:fragment,defines:{...defines,...lite},uniforms:{...placeUniforms,...own,...extra}});
  // Not one of the names the moving-shadow pass looks for: a hill does not belong into a map of a few yards.
  const carPaint=make('leviathan-car',{},{car:{value:new T.Vector4()},thin:{value:1},chain:{value:0}});
  const trunkPaint=make('leviathan-trunk',{TRUNK:1,JOINTS:3*trunkBones.length,PARTS:trunkBones.length},{joints:{value:rows},lives:{value:lives}});
  const builds=set=>set&&[0,1].map(b=>part(set.parts[0],(kind,k)=>(kind[k+3]>.5?1:0)===b));
  const cars=builds(far),full=builds(near),bones=(near??far).parts[1];
  const span=(a,b)=>part(bones,(kind,k)=>kind[k]>=trunkBones.indexOf(a)&&kind[k]<=trunkBones.indexOf(b));
  const group=new T.Group();group.name='C-03 · armour';group.scale.setScalar(ratio);
  const add=(geometry,material,name)=>{const x=new T.Mesh(geometry,material);x.name=name;group.add(x);return x;};
  const trunk={head:add(span('head','intake'),trunkPaint,'C-03 · head'),core:add(span('core','rotorB'),trunkPaint,'C-03 · vault'),
    tail:add(span('tail0','tail2'),trunkPaint,'C-03 · tail'),locks:add(span('lock1','wheel3'),trunkPaint,'C-03 · clamps')};
  const train=rings.map((node,i)=>{
    const build=i%2,state=new T.Vector4(1,0,node*1.618%7,.2),thin=thinner(node);
    const wear=x=>{x.matrixAutoUpdate=false;x.onBeforeRender=()=>{carPaint.uniforms.car.value.copy(state);carPaint.uniforms.thin.value=thin;carPaint.uniformsNeedUpdate=true;};return x;};
    return {node,thin,state,lit:1,last:null,far:wear(add(cars[build],carPaint,'C-03 · car')),near:full&&wear(add(full[build],carPaint,'C-03 · car'))};
  });
  const poses=Array.from({length:trunkBones.length},()=>new T.Matrix4()),at=name=>poses[trunkBones.indexOf(name)];

  // Halos: the eyes, the heart and the three clamps.
  const seat=name=>({pose:at(name),matrixWorld:new T.Matrix4()}),flame=new T.Color(1,.30,.07),yellow=new T.Color(1,.55,.16),lamps=[];
  for(const s of [-1,1])lamps.push({bone:seat('head'),point:new T.Vector3(s*15.4,13.4,-10.9),w:6.4,h:4.0,color:flame,brightness:0});
  const kettle={bone:seat('heart'),point:new T.Vector3(0,.6,0),w:9,h:7,color:flame,brightness:0};lamps.push(kettle);
  const holds=[1,2,3].map(i=>({bone:seat('wheel'+i),point:new T.Vector3(0,.5,0),w:2.6,h:1.9,color:yellow,brightness:0}));lamps.push(...holds);
  const veil=lightVeil(group,lamps);

  const row=(m,i)=>{const e=m.elements,j=12*i;for(let k=0;k<3;k++){rows[j+4*k]=e[k];rows[j+4*k+1]=e[4+k];rows[j+4*k+2]=e[8+k];rows[j+4*k+3]=e[12+k];}};
  const seen={last:null,struck:0,hp:null,lit:1,holds:[0,1,2].map(()=>({hp:null,struck:0,lit:1}))},near_=(a,b,rate,dt)=>a+(b-a)*(1-exp(-rate*dt));
  const p=new T.Vector3();
  // Lamps that lose their power stutter before they go.
  const gutter=(lit,t,k)=>lit>.97||lit<.13?lit:lit*(.45+.55*Math.max(0,Math.sign(sin(t*37+k)*sin(t*17+2*k)+.3)));
  /** frames: the spine. o: {open, collapse, eye: the pilot, locks: clamp poses, dead: [is clamp i gone], holds: their units, heart: its unit} */
  function update(frames,t,o){
    const dt=clamp(t-(seen.last??t),0,.1);seen.last=t;
    const open=o.open,alive=clamp(1-1.15*o.collapse,0,1)*(o.collapse>0?.6+.4*Math.max(0,Math.sign(sin(t*31)*sin(t*13)+.35)):1);
    const pulse=t*(open>.5?1.45:.72)%1,beat=exp(-pulse*7)+.62*exp(-Math.abs(pulse-.24)*11);
    trunkPose(poses,frames,{open,clock:t,locks:o.locks});
    for(let i=0;i<poses.length;i++)row(poses[i],i);
    own.clock.value=t%3600;own.alive.value=alive;own.doors.value=open;own.beat.value=beat;
    own.kettle.value.setFromMatrixPosition(at('heart')).multiplyScalar(ratio);
    carPaint.uniforms.chain.value=t*.62%pitch;
    if(o.heart){if(seen.hp!=null&&o.heart.hp<seen.hp)seen.struck=1;seen.hp=o.heart.hp;}
    seen.struck*=exp(-dt*9);own.hurt.value=o.heart?.maxHp?1-max(0,o.heart.hp)/o.heart.maxHp:0;
    seen.holds.forEach((h,i)=>{
      const u=o.holds?.[i];if(u){if(h.hp!=null&&u.hp<h.hp)h.struck=1;h.hp=u.hp;}
      h.struck*=exp(-dt*9);h.lit=near_(h.lit,o.dead?.[i]?.08:1,2.2,dt);
      for(const n of ['lock','wheel'])lives[trunkBones.indexOf(n+(i+1))].set(o.dead?.[i]?0:alive,h.struck);
      holds[i].brightness=o.dead?.[i]||!o.locks?.[i]?0:.30*alive*(.8+.2*sin(t*5.2+i));
    });
    // Each clamp feeds the car it holds: with it go that car's lights.
    trunkBones.forEach((n,i)=>{if(i<18)lives[i].set(i>2&&i<15?alive*gutter(seen.holds[1].lit,t,1):alive,i>11&&i<15?seen.struck:0);});
    kettle.brightness=alive*open*(.42+.4*beat);lamps[0].brightness=lamps[1].brightness=.30*alive;
    for(const c of train){
      const fr=frames[c.node],r=20*c.thin,side=sqrt(max(0,1-fr.f.y*fr.f.y)),top=(fr.c.y+abs(fr.f.y)*8.6+side*r)*ratio,shown=top>-2;
      if(c.last!=null&&top>-2&&c.last<=-2)c.state.w=1;c.last=top;
      const hold=c.node===middle-1?0:c.node===middle+1?2:-1;
      c.state.x=alive*(hold<0?1:gutter(seen.holds[hold].lit,t,c.node));c.state.y=0;c.state.w=near_(c.state.w,.16,.16,dt);
      const close=c.near&&o.eye&&hypot(fr.c.x*ratio-o.eye.x,fr.c.y*ratio-o.eye.y,fr.c.z*ratio-o.eye.z)<(c.close?400:370);c.close=close;
      c.far.visible=shown&&!close;if(c.near)c.near.visible=shown&&close;
      if(shown){const x=close?c.near:c.far;nodePose(x.matrix,fr,0,c.thin);x.matrixWorldNeedsUpdate=true;}
    }
    const place=(mesh,m,r,y=0)=>{mesh.geometry.boundingSphere.center.setFromMatrixPosition(m);mesh.geometry.boundingSphere.radius=r;mesh.visible=(m.elements[13]+r-y)*ratio>-2;};
    place(trunk.head,at('head'),38);place(trunk.core,at('core'),36);place(trunk.tail,at('tail1'),36);
    place(trunk.locks,at('core'),64);trunk.locks.visible&&=!!o.locks?.some(Boolean);
    group.updateMatrixWorld();for(const l of lamps)l.bone.matrixWorld.multiplyMatrices(group.matrixWorld,l.bone.pose);
    veil.update();
  }
  return {group,update,low,parts:{trunk,train},triangles:()=>[...train.map(c=>c.near?.visible?c.near:c.far),...Object.values(trunk)].reduce((n,x)=>n+(x.visible?x.geometry.index.count/3:0),0),
    prepare(renderer){renderer?.initTexture(own.trim.value);renderer?.initTexture(own.marks.value);},
    dispose(){veil.dispose();group.removeFromParent();for(const x of [...cars,...full??[],...Object.values(trunk).map(m=>m.geometry),carPaint,trunkPaint,own.trim.value,own.marks.value])x.dispose();}};
}
