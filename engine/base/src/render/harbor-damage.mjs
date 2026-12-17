import * as T from 'three';
import {seeded} from '../engine/space.mjs';
import {Instances} from './instances.mjs';

const decal=new T.PlaneGeometry(1.85,1.85),outward=new T.Vector3(0,0,1),face=new T.Vector3();
const scarMaterial=new T.ShaderMaterial({
  transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,
  uniforms:{glazed:{value:0}},
  vertexShader:`varying vec2 st;void main(){st=2.*uv-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 st;uniform float glazed;
    void main(){float r=length(st),a=atan(st.y,st.x),w=max(fwidth(r),.003);
      float uneven=r*(1.+.16*sin(5.*a+.7)+.08*sin(11.*a-1.1));
      float hole=1.-smoothstep(.13,.23+w,uneven),lip=1.-smoothstep(.012,.038+w,abs(uneven-.21));
      float rays=a*3.5+.37*sin(a*3.)+.17*sin(r*12.+a*3.);float reach=.63+.26*sin(a*8.+.4);
      float line=abs(sin(rays))*max(r,.13),lineAA=min(.06,max(fwidth(line),.002));
      float cracks=(1.-smoothstep(.005,.020+lineAA,line))*(1.-smoothstep(reach-.17,reach,r));
      float ring=1.-smoothstep(.006,.019+w,abs(uneven-(.38+.035*sin(a*8.))));
      ring*=smoothstep(-.3,.5,sin(a*3.+.5));
      float smoke=(1.-smoothstep(.16,.64,uneven))*(.60+.14*sin(a*9.+8.*r));
      vec3 soot=mix(vec3(.052,.040,.030),vec3(.10,.20,.20),glazed),edge=mix(vec3(.60,.40,.22),vec3(.72,1.,.95),glazed);
      float shine=max(lip*.7,max(cracks,ring*.75)*glazed);float alpha=max(shine,max(hole,smoke*(1.-.75*glazed)));
      if(alpha<.018)discard;gl_FragColor=vec4(mix(soot,edge,shine),min(.94,alpha));
      #include <colorspace_fragment>
    }`,
});
const glassScar=scarMaterial.clone();glassScar.uniforms.glazed.value=1;
export function impactScar(spec){
  const mesh=new T.Mesh(decal,spec.kind==='switchbox'?glassScar:scarMaterial);
  mesh.name='impact-scar';mesh.renderOrder=3;mesh.visible=false;return mesh;
}
export function placeScar(mark,p,hp,location){
  mark.visible=hp>0&&hp<p.hp&&!!location;if(!mark.visible)return;
  const [x,y,z]=location,dx=p.w*.5-Math.abs(x),dz=p.d*.5-Math.abs(z),dy=p.h-y;
  mark.position.set(x,y,z);
  if(dy<dx&&dy<dz){face.set(0,1,0);mark.position.y=p.h;}
  else if(dx<dz){face.set(Math.sign(x)||1,0,0);mark.position.x=face.x*p.w*.5;}
  else{face.set(0,0,Math.sign(z)||1);mark.position.z=face.z*p.d*.5;}
  mark.position.addScaledVector(face,.023);mark.quaternion.setFromUnitVectors(outward,face);
  const size=.48+1-hp/p.hp;mark.scale.set(size,size*(p.kind==='switchbox'?.91:.79),1);
}

// Bent sheet material has two skins and a folded bright rim. The cut glass uses
// the same closed profile with a different perimeter, thickness and optical response.
function segmentGeometry(glass){
  const rim=glass?[[-.45,-.22],[-.27,-.5],[.41,-.38],[.50,-.26],[-.13,.49],[-.36,.27]]:
    [[-.51,-.38],[-.36,-.48],[.34,-.48],[.54,-.30],[.44,-.06],[.52,.11],[.33,.14],[.38,.40],[-.40,.46],[-.50,.31]];
  const pos=[],tone=[];const tri=(a,b,c,value)=>{pos.push(...a,...b,...c);tone.push(value,value,value);};
  const bend=(x,z)=>glass?0:Math.max(0,x-z*.48)*1.06;
  const ring=(scale,layer)=>rim.map(([x,z])=>[x*scale,layer+bend(x,z),z*scale]);
  const a=ring(.90,-.42),b=ring(1,-.22),c=ring(1,.18),d=ring(.87,.45);
  const upper=[-.1,.50,.07],lower=[-.08,-.39,.06];
  for(let i=0;i<a.length;i++){
    const k=(i+1)%a.length;
    tri(d[k],d[i],upper,.76+.14*(i%3));tri(a[i],a[k],lower,.48);
    for(const [lo,hi,value] of [[a,b,.60],[b,c,.48],[c,d,1.18]]){
      tri(lo[k],lo[i],hi[i],value);tri(lo[k],hi[i],hi[k],value);
    }
  }
  if(!glass){
    // The folded reinforcement and surviving stud heads keep a plate recognisable
    // as torn equipment, including when back-lit against an empty piece of apron.
    const at=(x,z,h)=>[x,.55+bend(x,z)+h,z];
    const lo=at(-.30,-.40,0),hi=at(-.30,.35,0),ribLo=at(-.23,-.40,.65),ribHi=at(-.23,.35,.65);
    const inLo=at(-.14,-.40,.12),inHi=at(-.14,.35,.12);
    tri(lo,hi,ribHi,.45);tri(lo,ribHi,ribLo,.54);tri(ribLo,ribHi,inHi,1.34);tri(ribLo,inHi,inLo,1.25);
    for(const z of [-.26,.21]){
      const head=at(-.005,z,.57);
      for(let j=0;j<5;j++){
        const a=j*2*Math.PI/5,b=(j+1)*2*Math.PI/5;
        tri(at(-.005+Math.cos(a)*.068,z+Math.sin(a)*.068,.16),head,at(-.005+Math.cos(b)*.068,z+Math.sin(b)*.068,.16),j%2?.60:1.48);
      }
    }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('facet',new T.Float32BufferAttribute(tone,1));g.computeVertexNormals();return g;
}
const objectVertex=`varying vec3 worldP,worldN,Tint;attribute float facet;varying float edge;
 void main(){mat3 m=mat3(instanceMatrix);mat3 normalM=mat3(m[0]/dot(m[0],m[0]),m[1]/dot(m[1],m[1]),m[2]/dot(m[2],m[2]));
  vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);worldP=p.xyz;worldN=normalize(mat3(modelMatrix)*normalM*normal);
  Tint=instanceColor;edge=facet;gl_Position=projectionMatrix*viewMatrix*p;}`;
function fragmentMaterial(glass){
  return new T.ShaderMaterial({transparent:glass,depthWrite:!glass,side:T.DoubleSide,uniforms:{glass:{value:+glass}},vertexShader:objectVertex,
    fragmentShader:`varying vec3 worldP,worldN,Tint;varying float edge;uniform float glass;void main(){
      vec3 n=normalize(gl_FrontFacing?worldN:-worldN),v=normalize(cameraPosition-worldP),sun=normalize(vec3(-.69,.81,-.55));
      float facing=abs(dot(n,v)),lit=smoothstep(-.14,.68,dot(n,sun)),shine=pow(max(0.,dot(normalize(sun+v),n)),23.);
      vec3 sky=mix(vec3(.27,.38,.44),vec3(.99,.88,.70),lit),ink=Tint*sky*(.66+.5*edge);
      ink+=vec3(.61,.63,.58)*(shine*.78+max(0.,edge-.97)*.47);
      float rim=pow(1.-facing,2.);vec3 ray=reflect(-v,n);float skyBand=smoothstep(-.03,.35,ray.y);
      vec3 pane=mix(Tint*.38,Tint*.61+vec3(.19,.25,.23),skyBand)+vec3(.72,.96,.94)*(rim*.44+shine*.8+max(0.,edge-.84)*.75);
      gl_FragColor=vec4(mix(ink,pane,glass),mix(1.,.28+rim*.43+smoothstep(.79,1.1,edge)*.20,glass));
      #include <colorspace_fragment>
    }`});
}
const mistMaterial=new T.ShaderMaterial({transparent:true,depthWrite:false,vertexShader:`varying vec3 N,P,tint;
 void main(){vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);N=normalize(mat3(modelMatrix*instanceMatrix)*normal);
 P=p.xyz;tint=instanceColor;gl_Position=projectionMatrix*viewMatrix*p;}`,
 fragmentShader:`varying vec3 N,P,tint;void main(){vec3 n=normalize(N);float f=max(0.,dot(n,normalize(cameraPosition-P)));
  float sky=.67+.28*max(0.,n.y);gl_FragColor=vec4(tint*sky+.025,.24*smoothstep(.06,.84,f));
  #include <colorspace_fragment>
 }`});
const chipAngle=new T.Euler(),chipOrientation=new T.Quaternion();
const gravity=22;
function parts(p){
  const seed=Array.from(p.id).reduce((h,c)=>(Math.imul(31,h)+c.charCodeAt(0))>>>0,37),rand=seeded(seed);
  const panel=p.kind==='switchbox',coolant=p.kind==='coolant';
  return Array.from({length:10},(_,i)=>{
    const glass=panel&&i%3===1,a=rand()*Math.PI*2,h=.68+rand()*(p.h-.80),up=2.9+rand()*4.7;
    const t1=(up+Math.sqrt(up*up+2*gravity*h))/gravity,v1=(gravity*t1-up)*(.18+rand()*.13),t2=2*v1/gravity;
    const speed=2.5+rand()*4.8,sx=(glass?.75:.64)+rand()*(i===0?1.15:.76),sy=glass?.09:.19+rand()*.21;
    return {glass,h,up,t1,v1,t2,a,x:Math.cos(a)*p.w*(.16+rand()*.23),z:Math.sin(a)*p.d*(.18+rand()*.20),
      vx:Math.cos(a)*speed,vz:Math.sin(a)*speed,sx,sy,sz:.57+rand()*.91,roll:(rand()-.5)*11,pitch:(rand()-.5)*10,yaw:rand()*6.28,
      tint:glass?0x90d9d5:panel?[0xb5986a,0x718a91,0xcecab0,0x526875][i%4]:coolant?[0x76aeaa,0xc2c2a7,0x66838a,0xaf7a53][i%4]:[0xb98456,0x92a3a5,0xa78c6c,0x586b75][i%4]};
  });
}
function scatter(pool,shadows,p,k,t){
  const air=Math.min(t,k.t1),bounce=Math.max(0,Math.min(t-k.t1,k.t2));
  const slide=Math.min(.49,Math.max(0,t-k.t1-k.t2)),settle=slide/.49;
  const d=air+bounce*.56+(slide-slide*slide/1.0)*.30;
  const elevation=t<k.t1?k.h+k.up*t-gravity*t*t*.5:k.v1*bounce-gravity*bounce*bounce*.5;
  const spin=air+bounce*.47,roll=k.roll*spin,pitch=k.pitch*spin;
  const prone=v=>Math.atan2(Math.sin(v),Math.cos(v));
  const groundRoll=roll-prone(roll)*settle,groundPitch=pitch-prone(pitch)*settle;
  chipOrientation.setFromEuler(chipAngle.set(groundPitch,k.yaw+.74*spin,groundRoll,'YXZ'));
  const support=(Math.abs(Math.sin(groundPitch))*k.sz+Math.abs(Math.sin(groundRoll))*k.sx)*.31;
  const x=p.x+k.x+k.vx*d,z=p.z+k.z+k.vz*d,y=k.sy*.52+Math.max(0,elevation)+support;
  pool.add(x,y,z,k.sx,k.sy,k.sz,k.tint,chipOrientation);
  if(y<2.6){
    const penumbra=1+y*.16,shade=Math.round(255*Math.max(0,1-y/2.7));
    shadows.add(x+y*.41,.057,z+y*.29,k.sx*1.42*penumbra,1,k.sz*1.40*penumbra,shade*0x010101);
  }
}
function release(mist,p,burst,t,reduced){
  const coolant=p.kind==='coolant',panel=p.kind==='switchbox';
  const px=burst.pos.x,py=Math.min(p.h-.2,Math.max(.6,burst.pos.y)),pz=burst.pos.z;
  const normal=Math.atan2(px-p.x,pz-p.z),dx=Math.sin(normal),dz=Math.cos(normal);
  const onset=coolant?0:.14,life=coolant?1.38:.80;
  for(let i=0;i<(reduced?2:5);i++){
    const age=t-onset-i*(coolant?.075:.048);if(age<=0||age>=life)continue;
    const k=age/life,w=(.32+1.85*k)*(1.-k*k),side=Math.sin(i*3.7+1)*age;
    const push=(coolant?6.8:2.1)*(1-Math.exp(-age*2.4));
    const x=px+dx*push+dz*side,y=(coolant?py:.28)+(coolant?.9:1.35)*age+.2*Math.sin(i),z=pz+dz*push-dx*side;
    mist.add(x,y,z,w*(coolant?1.04:1.7),w*(coolant?.79:.71),w*1.24,coolant?0xb7e3dc:panel?0x99aba5:0xb5a795);
  }
}
export function harborDebris(root,specs){
  const metal=new Instances(root,segmentGeometry(false),fragmentMaterial(false),96),glass=new Instances(root,segmentGeometry(true),fragmentMaterial(true),36);
  const mist=new Instances(root,new T.IcosahedronGeometry(1,1),mistMaterial,24),shards=new Map(specs.map(p=>[p.id,parts(p)]));
  const contactMaterial=new T.ShaderMaterial({transparent:true,depthWrite:false,vertexShader:`varying vec2 st;varying float shade;void main(){st=2.*uv-1.;shade=instanceColor.r;
    gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 st;varying float shade;void main(){float a=(1.-smoothstep(.26,1.,length(st)))*shade*.32;if(a<.015)discard;gl_FragColor=vec4(.034,.050,.050,a);}`});
  const shadows=new Instances(root,new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),contactMaterial,130);
  metal.mesh.name='harbor-fragments';glass.mesh.name='harbor-glass-shards';mist.mesh.name='coolant-vapour';glass.mesh.material.forceSinglePass=true;
  shadows.mesh.name='harbor-chip-shadows';shadows.mesh.renderOrder=-1;
  return (run,reduced)=>{
    if(run.harbor?.revision)for(const [id,state] of run.harbor.props){
      const p=state.spec;if(state.hp!==0||(run.actor.x-p.x)**2+(run.actor.z-p.z)**2>165**2)continue;
      const burst=run.harbor.breaks.find(e=>e.id===id),t=burst?Math.max(0,run.time-burst.time):4;
      const list=shards.get(id),count=reduced?4:list.length;
      for(let i=0;i<count;i++){const k=list[i];scatter(k.glass?glass:metal,shadows,p,k,Math.min(3,t));}
      if(burst&&t<2)release(mist,p,burst,t,reduced);
    }
    metal.end();glass.end();mist.end();shadows.end();
  };
}
