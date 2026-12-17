// A single exposed frame. Both the screen and the volume use the same
// four corners, so the projector is physically located even from the side.
import * as T from 'three';
import {projection} from './exposure.mjs';
const V=new T.Vector3(0,15.5,41.9);
const vs=/*glsl*/`
varying vec2 xy;
varying vec3 w;
void main(){
  xy=uv;
  vec4 world=modelMatrix*vec4(position,1.);
  w=world.xyz;
  gl_Position=projectionMatrix*viewMatrix*world;
}`;
const picture=/*glsl*/`
varying vec2 xy;
varying vec3 w;
uniform float timer,lamp,printed,jump,fold;
uniform vec3 air;
uniform sampler2D field;
float rect(vec2 p,vec2 size,float r){
  vec2 s=abs(p)-size+r;
  return min(max(s.x,s.y),0.)+length(max(s,0.))-r;
}
float cover(float z,float u){return 1.-smoothstep(-u,u,z);}
float notch(float x,float a,float u){return cover(abs(x)-a,u);}
uniform sampler2D negative;
void main(){
  vec2 p=xy-.5;p.x*=1.92;
  float u=max(.0013,fwidth(p.x)*.83);
  float t=floor(timer*9.);
  float drift=texture2D(field,vec2(t*.07,.21)).r-.5;
  p.y+=drift*.006*lamp;
  vec2 k=vec2(abs(p.x),p.y);
  float frame=cover(rect(p,vec2(.841,.461),.026),u);
  vec3 noise=texture2D(field,p*vec2(.401,.51)+vec2(0.,t*.003)).rgb;
  float grain=texture2D(field,p*2.7+vec2(.13*t,.174*t)).a;
  float perforation=cover(rect(vec2(k.x-.898,fract(p.y*11.)-.5)*vec2(1.,.091),vec2(.025,.017),.006),u);
  float d=length(p*vec2(1.,1.38))-.329;
  float count=notch(d,.003,u)+notch(d+.026,.0017,u);
  float axial=notch(p.x,.002,u)+notch(p.y,.002,u);
  float sweep=step(atan(p.x,p.y),mod(timer*1.86,6.283185)-3.14159);
  float stroke=notch(p.x,.011,u)*notch(p.y,.151,u);
  float lead=clamp(.47-.088*sweep-.36*count-.148*axial-.539*stroke,.0,.7);
  vec3 stock=texture2D(negative,p/vec2(1.74,.922)+.5).rgb;
  vec3 light=vec3(.91,.75,.59)*(.96+.097*drift);
  vec3 positive=stock*vec3(1.81,1.72,1.58)+vec3(.022,.013,.008);
  vec3 reversed=pow(max(vec3(.0),vec3(1.)-sqrt(stock)),vec3(1.46))*vec3(.81,.879,.925);
  vec3 image=mix(positive,reversed,jump*.913);
  float stripe=notch(fract((p.x+.003*noise.r)*4.97+.001*t)-.14,.0014,u*3.);
  vec3 picture=mix(lead*light,image,printed);
  picture=picture*(.91+.077*noise.r)+grain*.017+(noise.b-.5)*.022+.028*stripe;
  vec3 film=picture*frame+.731*perforation*light;
  film*=1.-fold*.54;
  vec3 base=vec3(.079,.084,.107)*(.76+.41*noise.g);
  vec3 outputColor=mix(base,film,lamp);
  outputColor=mix(air,outputColor,exp(-.00268*max(0.,length(cameraPosition-w)-9.)));
  gl_FragColor=vec4(outputColor,1.);
  #include <colorspace_fragment>
}`;
const cone=/*glsl*/`
varying vec2 xy;
varying vec3 w;
uniform float timer,lamp,jump;
uniform sampler2D field;
void main(){
  float t=xy.y,side=xy.x;
  float beam=texture2D(field,vec2(side*.52,t*.033+timer*.009)).g;
  float dust=texture2D(field,vec2(side*.321+.02,t*.534-timer*.027)).b;
  float a=lamp*min(.23,.0074/(.032+t*t))*(.52+beam*.46+dust*.93);
  a*=smoothstep(0.,.032,t)*(1.-.25*jump)*smoothstep(.0,1.,min(side,1.-side)*19.);
  gl_FragColor=vec4(1.,.776,.527,a);
  #include <colorspace_fragment>
}`;
let stock;
export function filmStock(){
  if(!stock){
    stock=new T.TextureLoader().load(new URL('../../assets/flight/tide/frame97.webp',import.meta.url).href);
    stock.colorSpace=T.SRGBColorSpace;stock.anisotropy=2;
  }
  return stock;
}
export function screenLight(parent,env){
  const {field,air}=env.uniforms;
  const u={field,air,negative:{value:filmStock()},timer:{value:0},lamp:{value:0},printed:{value:0},jump:{value:0},fold:{value:0}};
  const plane=new T.Mesh(new T.PlaneGeometry(89.6,46.667),new T.ShaderMaterial({
    uniforms:u,vertexShader:vs,fragmentShader:picture
  }));
  plane.name='one-exposure';plane.position.set(0,29.22,-76.101);parent.add(plane);
  const edges=[[-1,-1],[1,-1],[1,1],[-1,1]];
  const geo=new T.BufferGeometry(),points=[],uv=[];
  for(let i=0;i<4;i++){
    const a=edges[i],b=edges[(i+1)%4];
    for(const [j,f] of [[0,0],[1,0],[0,1],[0,1],[1,0],[1,1]]){
      const coord=j===0?a:b;
      points.push(f?44.8*coord[0]:V.x+.836*coord[0],f?29.22+23.333*coord[1]:V.y+.68*coord[1],f?-76.021:V.z);
      uv.push(j,f);
    }
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const light=new T.Mesh(geo,new T.ShaderMaterial({uniforms:u,vertexShader:vs,fragmentShader:cone,transparent:true,
    depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true}));
  light.name='lamp-to-screen';light.renderOrder=3;parent.add(light);
  return (s,t,fold)=>{
    const level=projection(s,t);
    u.timer.value=t;u.lamp.value=level;u.printed.value=s?.log?.exposed?1:0;
    u.jump.value=s?.jumpCut!=null?Math.max(0,1-(t-s.jumpCut)*1.21):0;
    u.fold.value=fold;light.visible=level>.001&&s?.exposedAt==null;
    env.uniforms.flash.value=level*.188;
  };
}
