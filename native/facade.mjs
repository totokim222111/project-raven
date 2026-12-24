// Lit fittings, and the rooms behind the windows. Shading only: no extra geometry, no extra draw.
// Every small feature is averaged away before it falls under a pixel, so a far lamp keeps its energy
// and nothing crawls in a headset. Metres are world metres, taken from the plate the face was cut from.
//
// plates.zw carries the size of the face. Two signs are flags for lit faces only:
//   z<0  a modelled lamp from the kit (its size belongs to the whole part, not to one face)
//   w<0  the round end of a drum lamp (y runs from the rim to the centre)
//
// A number drawn from the size of a face is cut a hair off the round values. Sizes are round numbers, and the last bit of
// an interpolated one differs from pixel to pixel: cut on the value itself, one window was lit and dark at once.
export const facade=/*glsl*/`
float roll(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float within(vec2 p,vec2 lo,vec2 hi,vec2 aa){
  vec2 s=clamp(min(p-lo,hi-p)/aa+.5,0.,1.);
  return s.x*s.y;
}
// Steel lip, cells, tubes, and a diffuser that has not been wiped for years.
vec3 fitting(vec3 glow,float power,vec3 ray,vec3 n){
  float facing=abs(dot(n,ray));
  vec2 p=tile.xy,size=tile.zw;
  vec3 steel=vec3(.040,.046,.050)*skyLight+glow*power*.020;
  if(size.y<0.){
    float r=clamp(1.+p.y/size.y,0.,1.),soft=max(fwidth(r),.003);
    float lens=mix(1.24,.40,r*r)+1.5*exp(-r*r*15.);
    return mix(glow*power*mix(lens,1.,smoothstep(.12,.5,soft)),steel,smoothstep(.83-soft,.88+soft,r)*(1.-smoothstep(.10,.34,soft)));
  }
  if(size.x<0.)return glow*power*mix(.50,1.12,smoothstep(.08,.85,facing));
  bool tall=size.y>size.x;
  vec2 q=tall?p.yx:p,s=max(tall?size.yx:size,vec2(.001));
  vec2 px=max(fwidth(q),vec2(1e-4));
  float seed=floor(s.x*13.+s.y*31.+.005);
  if(s.y<.34){
    // A light bar: hot along the middle, a joint every couple of metres, black end caps.
    float n1=max(1.,floor(s.x/2.1+.5)),c=s.x/n1,cell=floor(q.x/c),u=q.x-cell*c;
    float y=q.y/s.y-.5,far=smoothstep(.10,.42,px.y/s.y);
    float bar=mix(.46+1.05*exp(-y*y*15.),1.,far);
    float gap=min(u,c-u),cap=min(q.x,s.x-q.x);
    float joint=(1.-smoothstep(.014,.022+px.x,gap))*(1.-smoothstep(.02,.12,px.x));
    float stop=(1.-smoothstep(.030,.040+px.x,cap))*step(.6,s.x)*(1.-smoothstep(.03,.16,px.x));
    float k=.84+.30*roll(vec2(cell,seed));
    return mix(glow*power*bar*k,steel,max(joint*.82,stop));
  }
  // A panel. The wider it is, the lower its surface brightness: the same tubes behind more glass.
  float lip=clamp(.060*s.y,.028,.105);
  vec2 n2=max(vec2(1.),floor(s/vec2(s.y<1.1?1.55:1.95)+.5)),c=s/n2;
  vec2 cell=floor(q/c),u=q-cell*c;
  vec2 rim=min(q,s-q),in2=min(u,c-u);
  float aa=max(px.x,px.y),fine=1.-smoothstep(.030,.15,aa);
  float frame=1.-smoothstep(lip-aa*.5,lip+aa*.5+.004,min(rim.x,rim.y));
  float bars=1.-smoothstep(.020,.026+aa,min(in2.x,in2.y));
  float tubes=max(1.,floor(c.y/.46+.5)),ty=fract(u.y/c.y*tubes)-.5;
  float tube=exp(-ty*ty*30.)*smoothstep(.03,.15,in2.x-.05);
  float veil=smoothstep(0.,.40*min(c.x,c.y),min(in2.x,in2.y));
  float h=roll(cell+seed),alive=h<.055?.06:.78+.36*h;
  float body=mix(.94,.30+.30*veil+1.55*tube,fine);
  #ifndef MOBILE
    vec4 film=texture2D(field,q*.19+seed*.137);
    body*=mix(1.,.56+.62*film.g+.10*film.a,fine);
  #endif
  // Louvres hide the tubes from the side.
  body*=mix(.40,1.,smoothstep(.05,.52,facing))*mix(1.,.44,smoothstep(.7,5.,s.y));
  vec3 lamp=mix(glow,vec3(dot(glow,vec3(.30,.55,.15)))*1.25,.34*tube*fine);
  return mix(lamp*power*body*alive,steel,max(frame,bars*.88)*mix(.45,1.,fine));
}

vec3 bayLight=vec3(0.);
float bayGlass=0.;
// Windows are cut to whole bays, so a corner never slices one. The glass sits back from the wall, and
// behind it is a room with its own depth: it slides as the eye moves.
void windowBay(inout vec3 paint,vec3 g0,vec3 ray,float mode,vec4 weather){
  bool plant=mode< -3.;
  vec2 size=max(tile.zw,vec2(.01)),pitch=plant?vec2(1.852,4.132):vec2(2.44,1.2);
  pitch=size/max(vec2(1.),floor(size/pitch+.38));
  vec2 room=floor(tile.xy/pitch),at=tile.xy-room*pitch;
  vec2 px=fwidth(tile.xy),aa=max(px,vec2(.004));
  vec2 lo=plant?vec2(.17,.18*pitch.y):vec2(.15,.21*pitch.y),hi=vec2(pitch.x-lo.x,plant?.60*pitch.y:.79*pitch.y);
  float tower=roll(floor(size*2.3+.0005)+5.),seed=roll(room+floor(size*3.7+.0005)),suite=roll(vec2(floor(room.x*.5),room.y)+floor(size*7.1+.0005)+17.);
  float there=plant?step(.34,fract((room.y+.02)*.335+.12))*step(.19,fract((room.x+1.)*.143)):step(.07,roll(room.yy+tower));
  if(size.x<1.2||size.y<.8)there=0.;
  // Tall blocks carry a plant floor every eleven storeys: louvres instead of glass.
  float rows=floor(size.y/pitch.y+.5),duct=!plant&&rows>9.?1.-step(.5,abs(mod(room.y+floor(tower*9.),11.)-5.)):0.;
  there*=1.-duct;
  float open=within(at,lo,hi,aa)*there;
  // Lamps are on by suite, never window by window. A few single rooms stay up late.
  float on=max(step(.70+.12*tower,suite),step(.925,seed));
  float hue=roll(vec2(suite*91.,tower));
  vec3 tint=hue<.52?vec3(1.,.66,.36):hue<.80?vec3(1.,.87,.68):vec3(.64,.85,1.);
  #ifdef MOBILE
    paint=mix(paint*(1.-.45*duct),vec3(.016,.021,.024),open*.9);
    bayLight=tint*open*on*(.10+.20*seed);
  #else
    float tooSmall=smoothstep(.42,1.1,max(px.x/pitch.x,px.y/pitch.y));
    vec3 U=normalize(cross(vec3(0.,1.,0.),g0)),V=cross(g0,U);
    vec3 wx=dFdx(wp),wy=dFdy(wp);
    vec2 tx=dFdx(tile.xy),ty=dFdy(tile.xy);
    vec2 way=vec2(dot(wx,U)*tx.x+dot(wy,U)*ty.x<0.?-1.:1.,dot(wx,V)*tx.y+dot(wy,V)*ty.y<0.?-1.:1.);
    vec2 slide=vec2(dot(ray,U),dot(ray,V))*way/max(.09,-dot(ray,g0));
    float near=1.-smoothstep(.05,.24,max(px.x,px.y));
    vec2 back=at+slide*.115*near;
    float pane=within(back,lo,hi,aa)*open;
    // Sill in the light, head in the dark, jambs between.
    vec3 jamb=paint*(back.y<lo.y?1.30:back.y>hi.y?.24:.52);
    // Glazing bars on the glass plane.
    vec2 g=back-lo,span=hi-lo;
    float parts=plant?2.:3.,bx=abs(fract(g.x/span.x*parts+.5)-.5)*span.x/parts,by=abs(g.y-span.y*.70);
    float bars=1.-min(smoothstep(.014,.020+aa.x,bx),smoothstep(.012,.018+aa.y,by));
    bars*=1.-smoothstep(.05,.17,max(aa.x,aa.y));
    float rim=1.-within(back,lo+.030,hi-.030,aa);
    // The room.
    float D=mix(1.5,3.4,fract(seed*5.7)),top=pitch.y-.05;
    vec3 o=vec3(back,0.),d=vec3(slide,1.);
    d.x=abs(d.x)<1e-3?1e-3:d.x;d.y=abs(d.y)<1e-3?1e-3:d.y;
    float tX=((d.x>0.?pitch.x:0.)-o.x)/d.x,tY=((d.y>0.?top:.05)-o.y)/d.y;
    float t=min(D,min(tX,tY));
    vec3 hit=o+d*t;
    float fall=1./(1.+.16*hit.z*hit.z),tone,lampHere=0.;
    if(t==tY&&d.y>0.){
      vec2 l=vec2(abs(hit.x-pitch.x*.5),abs(fract(hit.z*.82)-.5));
      lampHere=(1.-smoothstep(pitch.x*.26,pitch.x*.30,l.x))*(1.-smoothstep(.13,.19,l.y));
      tone=.62;
    }else if(t==tY)tone=.16;
    else{
      vec2 w=t==D?hit.xy:hit.zy;
      vec4 stuff=texture2D(field,w*.31+vec2(seed*3.1,suite*1.7));
      float shelf=step(.46,stuff.r*.6+stuff.b*.5)*step(hit.y,pitch.y*(.34+.30*fract(seed*9.1)));
      tone=mix(.36,.86,smoothstep(0.,top,hit.y))*(t==D?1.:.72)*(1.-.66*shelf);
    }
    vec3 inside=tint*(tone*fall*.42+lampHere*1.65);
    vec3 flatRoom=tint*.27;
    inside=mix(flatRoom,inside,near);
    // Blinds: some down, some half way, most of them up.
    float drop=step(.52,fract(seed*17.3))*fract(seed*31.7)*.92,cover=smoothstep(hi.y-drop*span.y-aa.y,hi.y-drop*span.y+aa.y,back.y)*step(.05,drop);
    float slat=mix(1.,.72+.28*smoothstep(.2,.5,abs(fract(back.y*15.)-.5)),1.-smoothstep(.012,.035,aa.y));
    inside=mix(inside,tint*.17*slat,cover);
    float power=on*mix(.62,1.25,fract(seed*3.3));
    vec3 dark=mix(vec3(.010,.014,.016)+tone*.010,vec3(.052,.055,.054)*slat,cover);
    vec3 glassy=mix(dark,vec3(.030,.034,.036),max(bars,rim));
    // Rain drags soot down from every sill. A slab line marks each storey.
    vec4 soot=texture2D(field,vec2(tile.x*.61,tile.y*.047)+tower);
    float weep=smoothstep(.47,.80,soot.g*.72+weather.b*.30)*(1.-open);
    float slab=(1.-smoothstep(.016,.024+aa.y,abs(at.y-.030)))*(1.-smoothstep(.04,.14,aa.y));
    paint*=mix(.80,1.16,tower)*(1.-.40*weep)*(1.-.46*slab);
    paint+=vec3(.020,.021,.021)*(1.-smoothstep(.012,.020+aa.y,abs(at.y-.062)))*(1.-smoothstep(.03,.1,aa.y));
    if(!plant&&size.x>7.){
      // Piers stand proud of the wall between groups of bays: a lit cheek, a dark cheek and the shadow they drop.
      float group=(2.+floor(tower*2.99))*pitch.x,reach=tile.x-floor(tile.x/group+.5)*group,ax=abs(reach),soft=aa.x;
      float seen=1.-smoothstep(.16,.62,px.x),lean=dot(U*way.x,sunDir),side=sign(reach);
      float body=1.-smoothstep(.125,.135+soft,ax),cheek=body*smoothstep(.085,.095+soft,ax);
      float lit=clamp(.5+.9*lean*side,0.,1.);
      paint*=1.+seen*(body-cheek)*.16;
      paint*=1.+seen*cheek*mix(-.55,.62,lit);
      paint*=1.-seen*.42*(1.-body)*(1.-smoothstep(.13,.34,ax))*(1.-lit);
      // Louvres: a dark mouth, thin blades that catch the sky, soot above them.
      float blade=fract(at.y*6.5),fineL=1.-smoothstep(.03,.12,aa.y);
      vec3 mouth=mix(paint*.42,paint*mix(.18,1.05,smoothstep(.35,.9,blade)),fineL);
      float hatch=within(at,vec2(.17,.10),vec2(pitch.x-.17,pitch.y-.10),aa)*duct;
      paint=mix(paint,mouth,hatch);
      // One riser pipe with its collars, tucked beside a pier.
      float bay=(floor(fract(tower*7.3)*max(1.,floor(size.x/group)-1.))+1.)*group+.235,run=tile.x-bay,ar=abs(run)/.062;
      if(ar<2.6&&size.x>group*2.){
        float tube=1.-smoothstep(1.-soft/.062,1.+soft/.062,ar),nx=clamp(run/.062,-1.,1.);
        float collar=1.-smoothstep(.045,.055+aa.y,abs(fract(tile.y/2.2)*2.2-1.1));
        vec3 iron=vec3(.105,.104,.098)*(.62+.8*weather.a)*(.34+1.15*pow(clamp(.5+.5*(nx*sign(lean)*.8+sqrt(max(0.,1.-nx*nx))*.6),0.,1.),2.))*(1.+.5*collar);
        paint=mix(paint*(1.-.45*seen*(1.-smoothstep(1.,2.6,ar))),iron,tube*seen);
        open*=1.-tube*seen;
      }
    }
    // A cooling unit hangs under some of the sills.
    if(!plant&&fract(seed*23.9)>.74&&there>.5){
      vec2 a0=vec2(lo.x+.12,lo.y-.205),a1=a0+vec2(.50,.18);
      float unit=within(at,a0,a1,aa),shade=within(at,a0+vec2(.03,-.07),a1+vec2(.05,-.05),aa+.03)*(1.-unit);
      float fan=length((at-a0-vec2(.17,.09))/vec2(.075));
      vec3 shell=vec3(.150,.156,.150)*(.70+.5*weather.a)*(1.-.62*(1.-smoothstep(.8,1.1,fan)))*(at.y>a1.y-.022?1.5:1.);
      paint=mix(paint*(1.-.55*shade*near),shell,unit*near);
    }
    paint=mix(paint,jamb,open-pane);
    paint=mix(paint,glassy,pane);
    bayGlass=pane*(1.-max(bars,rim))*(1.-tooSmall);
    bayLight=inside*power*pane*(1.-.90*max(bars,rim));
    // Light on the reveal from the lit room.
    bayLight+=tint*(open-pane)*on*.045;
  #endif
}
`;
