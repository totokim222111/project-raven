// The sky of one chapter. The clouds are a picture (tools/clouds), marched once under that chapter's own sun.
// It keeps light and colour apart, so weather, lightning and the harbour lamps still tint it here:
//   R sqrt(sun scatter / 4)   G sqrt(sky scatter / 4)   B how much open sky shows through
// u = azimuth with north in the middle, v = sqrt((elevation + 1.5 deg) / 91.5 deg), row 0 = horizon.
import * as T from 'three';
// stars, harbour glow under the clouds, ice halo round the sun, low scud, size of the sun (0 hides it)
const moods={
  0:[0,.50,0,.42,.9], // the title
  1:[0,.55,0,.55,0],2:[0,.30,0,.85,0],3:[.25,.60,0,.10,1],4:[0,.10,0,.25,1],5:[0,.35,0,.15,1],6:[0,.30,0,.70,0],
  7:[0,.05,0,.45,0],8:[0,.10,0,.15,1],9:[0,.05,0,.10,1],10:[0,.20,0,.40,0],11:[0,.45,0,.75,.8],12:[0,.75,0,.55,1],
  13:[0,.30,0,.10,1],14:[1,.45,0,.05,.8],15:[0,.45,0,.20,1],16:[0,0,1,.10,1],17:[0,.15,0,.40,0],18:[0,.10,0,.80,0],
  19:[0,.35,0,.30,1],20:[0,.50,0,.45,1],21:[.15,.20,0,.05,1],22:[0,.50,0,.80,0],23:[0,.55,0,.35,1],24:[0,.25,0,.55,1],
  25:[0,.05,.35,.05,1],26:[0,.55,0,.20,.8],27:[0,.15,0,.35,1],28:[0,.40,0,.80,0],29:[0,.60,0,.55,1],30:[0,.10,.2,.05,1]
};
export const skyMood=episode=>moods[episode]??[0,.2,0,.3,1];
const shelf=new Map();
// What a screen can show between two columns of the picture: heads, creases and wisps (tools/clouds/billow.py).
// One for all skies. An even grey stands in until it has come, or if it never does.
export const headsUniform={value:new T.DataTexture(new Uint8Array([133,133,113,255]),1,1)};
headsUniform.value.needsUpdate=true;
let heads;
const cloudHeads=()=>heads??=new Promise(done=>{
  new T.TextureLoader(new T.LoadingManager()).load(new URL('../../assets/flight/tide/billow.webp',import.meta.url).href,t=>{
    t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;t.name='cloud heads';headsUniform.value=t;done();
  },undefined,()=>done());
});
export function hang(t){
  t.flipY=false;t.wrapS=T.RepeatWrapping;t.wrapT=T.ClampToEdgeWrapping;
  t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.anisotropy=1;
  return t;
}
// The headset takes every other column. All rows stay: high up one row already covers a quarter of a degree.
// The copy is made here rather than shipped twice.
async function shrink(image,w=2048,h=1024){
  if(globalThis.createImageBitmap)try{
    return await createImageBitmap(image,{resizeWidth:w,resizeHeight:h,resizeQuality:'medium',premultiplyAlpha:'none',colorSpaceConversion:'none'});
  }catch{/* an older browser without the size options: draw it small instead */}
  const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(image,0,0,w,h);return c;
}
// A retry of the same chapter builds its world anew. The picture stays until the last world lets go of it.
export function skyChart(episode,low){
  const key=String(episode).padStart(2,'0')+(low?'-m':'');
  let entry=shelf.get(key);
  if(!entry){
    entry={users:0,texture:null};shelf.set(key,entry);
    const picture=new Promise(done=>{
      // Its own manager: the chapter waits for the picture, but a picture that never comes leaves the painted sky, not a dead chapter.
      const url='./assets/flight/tide/clouds'+key.slice(0,2)+'.webp',own=new T.LoadingManager();
      if(!low)entry.texture=hang(new T.TextureLoader(own).load(url,done,undefined,()=>done(null)));
      else{
        const small=entry.texture=hang(new T.Texture());
        new T.ImageLoader(own).load(url,image=>shrink(image).then(picture=>{small.image=picture;small.needsUpdate=true;done(small);},()=>done(null)),undefined,()=>done(null));
      }
      entry.texture.name='cloudscape '+key;
    });
    entry.loaded=Promise.all([picture,cloudHeads()]).then(([t])=>t);
  }
  entry.users++;
  let held=true;
  return {loaded:entry.loaded,release(){if(!held)return;held=false;if(--entry.users<=0){entry.texture.dispose();shelf.delete(key);}}};
}
// The part every material may ask: how bright the sky stands behind a point.
export const skyTone=/*glsl*/`
uniform sampler2D clouds;
uniform float cloudsReady;
vec2 dome(vec3 d){
  return vec2(.5+atan(d.x,-d.z)*.159154943,sqrt(clamp((asin(clamp(d.y,-1.,1.))+.02618)/1.59698,0.,1.)));
}
// Sky and cloud without stars, disc or moving detail: what a rough surface sees.
vec3 skyOver(vec3 d,float lod){
  vec3 seen=textureLod(clouds,dome(d),lod).rgb;vec2 lit=4.*seen.rg*seen.rg;
  float up=sat(d.y),facing=max(0.,dot(d,sunDir));
  vec3 rgb=(skyLight*mix(vec3(.40,.42,.44),vec3(.105,.140,.205),sqrt(up))+waterLight*(.24*pow9(facing)+.42*power(facing,64.)))*seen.b;
  rgb+=waterLight*lit.x*.62+skyLight*lit.y*.190;
  return mix(rgb,air*1.19+waterLight*.72*power(facing,12.),exp(-up*8.5));
}
`;
export const cloudscape=/*glsl*/`
uniform vec4 skyMood;
uniform float sunSize;
uniform sampler2D billow;
#ifdef CLEARING
uniform float clearing;
#endif
float spark(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 cloudAt(vec3 d){
  // One texel covers less than a pixel only round the zenith, where the picture pinches together.
  float lod=max(0.,log2(.115/max(.012,length(d.xz))));
  return textureLod(clouds,dome(d),lod).rgb;
}
#if !defined(MOBILE)||defined(CLEARING)
// Stars are points on a sphere: the distance to each is an angle, so none is drawn out where the cells of the map stretch.
// Most are barely there and a few are bright. A pixel is the smallest they get; below that they only grow fainter.
vec3 starfield(vec3 d,float pixel){
  vec3 a=abs(d),sum=vec3(0.);
  for(int k=0;k<2;k++){
    float n=k==0?26.:61.,axis=a.y>=max(a.x,a.z)?0.:a.x>=a.z?1.:2.;
    vec3 q=axis<.5?d.xzy:axis<1.5?d.zyx:d.xyz;
    float side=q.z<0.?-1.:1.;vec2 g=q.xy/abs(q.z)*n,id=floor(g);
    vec2 key=id+vec2(axis*211.+side*37.,float(k)*97.+axis*13.);
    float h=spark(key+17.3);
    if(h<(k==0?.72:.79))continue;
    vec2 c=(id+.5+(vec2(spark(key+3.1),spark(key+71.7))-.5)*.84)/n;
    vec3 s=normalize(vec3(c,side));s=axis<.5?s.xzy:axis<1.5?s.zyx:s;
    float m=spark(key+131.9);m*=m;m*=m;
    float power2=k==0?.10+2.6*m*m:.035+.20*m,size=pixel*(k==0?.72+.55*m:.62);
    float r=length(cross(d,s));
    sum+=mix(vec3(1.,.80,.62),vec3(.70,.84,1.),spark(key+211.))*power2*exp(-r*r/(size*size))*min(1.,.00115/pixel);
  }
  return sum;
}
#endif
vec3 chapterSky(vec3 d){
  float up=sat(d.y),arc=dot(d,sunDir),facing=max(0.,arc),dawn=power(facing,12.);
  vec3 seen;
  // The fine grain lies on a flat deck overhead: flattened towards the horizon, even above. Wrapped by azimuth and height
  // like the picture itself, it was drawn out into vertical streaks from 35 degrees up.
  vec2 deck=d.xz/(up+.35);
  // head: 1 on the crown of a small head of cloud, 0 in the crease between two. turned: how far it faces the sun.
  float head,fibre,turned=0.;
  #ifdef MOBILE
    seen=cloudAt(d);
    vec3 puff=texture2D(billow,deck*1.5+time*.0009).rgb;
    head=puff.r*.80+puff.g*.20;fibre=puff.b;
  #else
    // Two slow drifts, half a turn apart, cross-faded: the deck moves without ever snapping back.
    vec2 wind=vec2(.052,.021)/(.35+up);
    float a=time*.017,p0=fract(a)-.5,p1=fract(a+.5)-.5;
    vec3 side=vec3(wind.x,0.,wind.y);
    seen=mix(cloudAt(normalize(d+side*p0)),cloudAt(normalize(d+side*p1)),abs(p0)*2.);
    vec2 q=deck*1.05+vec2(.0011,.0004)*time,way=sunDir.xz/(max(0.,sunDir.y)+.35)-deck;
    way*=.021/max(.25,length(way));
    vec3 puff=texture2D(billow,q).rgb,past=texture2D(billow,q+way).rgb;
    head=puff.r*.80+puff.g*.20;turned=head-(past.r*.80+past.g*.20);
    fibre=texture2D(billow,mat2(.83,.56,-.56,.83)*deck*.62+vec2(.0007,.0003)*time).b*.7+puff.b*.3;
  #endif
  #ifdef CLEARING
    // The ceiling breaks open from its thin places, overhead first.
    float hole=0.;
    if(clearing>.001){
      float thin=texture2D(billow,deck*.19+vec2(.31,.07)).r*.75+texture2D(billow,deck*.47).r*.25,from=1.-1.16*clearing;
      hole=smoothstep(from,from+.30,thin)*mix(.35,1.,smoothstep(.04,.30,up));
      seen.b=mix(seen.b,1.,hole*.97);seen.rg*=1.-.90*hole;
    }
  #endif
  // Finer than the picture. Thick cloud is worn away from its rim inwards, so that the rim follows the heads; a thin veil
  // only gathers into them.
  float cover=1.-seen.b,wear=(1.-head)*.29;
  float torn0=sat((cover+.55*cover*(1.-cover)-wear)/(1.-wear));torn0=mix(torn0,smoothstep(.16,.80,torn0),.75);
  float now=mix(cover*(.66+.76*fibre),torn0,smoothstep(.16,.62,cover));
  seen.rg*=sqrt(min(1.7,now/max(.03,cover)));
  seen.b=1.-now;
  // Until the picture is in, an even grey ceiling.
  seen=mix(vec3(.10,.40,.45),seen,cloudsReady);
  float open=seen.b;
  vec2 lit=4.*seen.rg*seen.rg;
  // The side of a head that looks at the sun, and the crease that sees little of the sky.
  float body=smoothstep(.25,.85,1.-open);
  lit*=mix(vec2(1.),vec2(max(.7,1.+turned*.62),.92+.15*head),body);
  // Open sky: deeper overhead, brighter towards the sun.
  float lift=sqrt(up);
  vec3 clear=skyLight*mix(vec3(.40,.42,.44),vec3(.105,.140,.205),lift);
  clear+=waterLight*(.24*pow9(facing)+.42*power(facing,64.));
  #if !defined(MOBILE)||defined(CLEARING)
  #ifdef CLEARING
    float starlight=max(skyMood.x,1.35*clearing);clear*=1.-.52*clearing; // a night sky, once it opens
  #else
    float starlight=skyMood.x;
  #endif
  if(starlight>.01&&up>.02){
    // Only in real gaps of the cloud, and not in the glow round the moon.
    float gap=smoothstep(.74,.985,open)*smoothstep(.05,.42,up)*(1.-.92*smoothstep(.55,.97,facing));
    if(gap>.01)clear+=starfield(d,length(fwidth(d))*.7)*starlight*gap;
  }
  #endif
  vec3 rgb=clear*open;
  // Clouds: the sun's share, the sky's share, and what the harbour throws up from below.
  rgb+=waterLight*lit.x*.62+skyLight*lit.y*.190;
  rgb+=portLight*skyMood.y*(1.-open)*(.030+.085*exp(-up*5.5))*(.35+lit.y);
  if(sunSize>.0){
    // Sun or moon: a small hard disc that thick cloud can hide, with a soft bloom of its own.
    float rad=.0088*sunSize,edge=acos(clamp(arc,-1.,1.));
    float disc=1.-smoothstep(rad*.90,rad*1.06,edge);
    rgb+=waterLight*(disc*9.+.55*exp(-edge*30.)+.16*exp(-edge*7.))*open*open;
  }
  if(skyMood.z>.0){
    float ring=acos(clamp(arc,-1.,1.))-.384;
    rgb+=(waterLight*.5+skyLight*.2)*skyMood.z*.34*exp(-ring*ring*(ring<0.?5200.:620.))*(.4+.6*open);
  }
  // Torn low cloud, fast and dark, under the still deck.
  if(skyMood.w>.01){
    vec2 plane=d.xz/(up+.11);
    vec4 s0=texture2D(field,plane*.052-vec2(.0031,.0009)*time);
    #ifdef MOBILE
      float torn=s0.r*.62+s0.g*.42;
    #else
      vec4 s1=texture2D(field,plane*.137-vec2(.0060,.0016)*time+s0.r*.05);
      float torn=s0.r*.48+s0.g*.26+s1.r*.22+s1.g*.12;
    #endif
    float scud=smoothstep(.56,.80,torn)*skyMood.w*smoothstep(.03,.20,up);
    #ifdef CLEARING
      scud*=1.-.92*hole;
    #endif
    vec3 dark=skyLight*.075+air*.16+waterLight*(.030+.22*dawn)+portLight*skyMood.y*.030*exp(-up*4.);
    rgb=mix(rgb,dark,scud*.72);
  }
  vec3 bottom=air*1.19+waterLight*.72*dawn;
  rgb=mix(rgb,bottom,exp(-up*8.5));
  if(flash>.001)rgb+=vec3(.65,.84,1.)*flash*(1.-open)*(.10+lit.y)*(.30+1.2*pow8(max(0.,dot(d,normalize(vec3(-.39,.24,-1.))))));
  return rgb;
}
`;
