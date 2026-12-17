import * as T from 'three';
import {vaultPoint,gardenFingers} from '../content/campaign/museum.mjs';
import {campaignProjection} from './sky.mjs';
import {fieldLight,lightShader} from './environment-light.mjs';
import {spillShader,spillUniforms} from './optics.mjs';

const stone=0xd6bea1,limestone=0xf2d9b4,brass=0xb68b52,patina=0x497b80,night=0x33404b,vein=0x98765e;
const box=(b,x,y,z,w,h,d,c,em=0)=>b.part('box',x,y,z,w,h,d,c,0,0,0,em);
function glassMaterial(sky){
  return new T.ShaderMaterial({transparent:true,side:T.DoubleSide,forceSinglePass:true,depthWrite:false,
    uniforms:{sky:{value:sky},...fieldLight,...spillUniforms},
    vertexShader:'varying vec3 P,N;void main(){P=position;N=normal;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}',
    fragmentShader:campaignProjection+lightShader+spillShader+`uniform sampler2D sky;varying vec3 P,N;
    void main(){vec3 v=normalize(cameraPosition-P),n=faceforward(normalize(N),-v,normalize(N));
      float fres=.08+.78*pow(1.-abs(dot(n,v)),3.);vec2 uv=fieldCoordinates(reflect(-v,n));uv.y=clamp(uv.y,.02,.96);
      vec3 env=sampleFieldSky(sky,uv,1.);float glint=pow(max(0.,dot(n,normalize(v+fieldSun))),96.);
      vec3 coat=mix(vec3(.09,.28,.33),env,.66)+fieldKey*glint*.92+reflectedPulse(P,n,v,vec3(.09,.17,.18),.8);
      gl_FragColor=vec4(coat,.15+.55*fres+glint*.12);
      #include <colorspace_fragment>
    }`});
}
function sheets(root,material,vertices,name){
  if(!vertices.length)return;const mesh=new T.BufferGeometry();
  mesh.setAttribute('position',new T.Float32BufferAttribute(vertices,3));mesh.computeVertexNormals();mesh.computeBoundingSphere();
  const object=new T.Mesh(mesh,material);object.name=name;object.renderOrder=1;root.add(object);
}
function quad(v,a,b,c,d){v.push(...a,...b,...d,...b,...c,...d);}
function galleryWing(b,s,side){
  const x=s.x+side*(s.width/2+4),z=s.z,d=s.depth+5,h=s.spring,face=x-side*4.05;
  box(b,x,h*.5,z,7.9,h,d,stone);box(b,x,1.1,z,9.4,2.2,d+1.6,vein);
  box(b,x,h-1,z,9.3,1.25,d+1.25,limestone);box(b,x,h+.03,z,8.85,.25,d+1.1,brass);
  const bays=s.kind==='arcade'?5:3,spacing=d/bays;
  for(let i=0;i<bays;i++){
    const p=z-d/2+(i+.5)*spacing;
    box(b,face,h*.56,p,.15,h*.62,spacing*.74,night);
    box(b,face-side*.12,h*.60,p,.16,h*.48,spacing*.62,patina);
    for(const k of [-1,1])box(b,face-side*.26,h*.59,p+k*spacing*.32,.44,h*.57,.36,brass);
    box(b,face-side*.28,h*.65,p,.35,.24,spacing*.68,limestone);
    box(b,face-side*.29,h*.48,p,.34,.14,spacing*.68,brass);
    b.part('round',face-side*.48,h*.50,p-spacing*.49,1.15,h*.92,1.15,limestone);
  }
  for(const end of [-1,1]){
    const zz=z+end*(d/2+.12);
    box(b,x,h*.55,zz,5.9,h*.61,.22,vein);box(b,x,h*.55,zz+end*.2,4.8,h*.52,.26,patina);
    box(b,x,h*.53,zz+end*.42,.38,h*.57,.29,brass);
    box(b,x,h*.26,zz+end*.44,5.4,.28,.32,limestone);
    b.part('round',x,h+1.22,zz,1.9,2,1.9,brass);b.part('ball',x,h+2.58,zz,1.38,1.5,1.38,0xffe7bf,0,0,0,.64);
  }
}
function vault(b,s,glass){
  if(s.kind==='garden'){
    for(const k of [-1,1]){
      const x=s.x+k*(s.width*.5+4),z=s.z,h=s.spring;
      b.part('round',x,2.4,z,18,4.8,17,vein);b.part('round',x,6.15,z,16,2.7,15,limestone);
      b.part('plate',x,13,z,7.5,11.8,7,patina,-.07,.13,k*.09);
      b.part('plate',x,21.1,z,13.7,10.4,7.1,patina,-.28,.13,k*.08);
      for(const joints of gardenFingers(s,k))for(let j=1;j<joints.length;j++){
        b.link(joints[j-1],joints[j],j===1?1.6:1.16,j===1?patina:brass);
        const p=joints[j];b.part('ball',p[0],p[1],p[2],1.7,1.7,1.7,brass);
      }
    }
    return;
  }
  const rows=s.kind==='arcade'?5:3;
  const z0=s.z-s.depth/2,z1=s.z+s.depth/2;
  for(const side of [-1,1])galleryWing(b,s,side);
  for(let row=0;row<=rows;row++){
    const z=z0+s.depth*row/rows;
    for(let k=0;k<12;k++){
      const a=vaultPoint(s,k/12,z),c=vaultPoint(s,(k+1)/12,z);
      b.link(a,c,row===0||row===rows?.94:.48,brass,row===0||row===rows?1.12:.42);
      if(row<rows){
        const next=z+s.depth/rows;
        quad(glass,a,c,vaultPoint(s,(k+1)/12,next),vaultPoint(s,k/12,next));
      }
      if(row===0&&(k%2===0||k===11)){
        const [x,y]=a;box(b,x,y,z0+s.depth/2,.32,.35,s.depth,patina);
      }
    }
  }
  if(s.kind==='ticket'){
    // Inset sunburst hangs on the facade. The centre of the entrance is clear below the spring line.
    for(const side of [-1,1])for(let k=1;k<=4;k++){
      const t=.5+side*k*.069,a=vaultPoint(s,t,z1+.17);
      b.link([s.x,s.spring+5,z1+.17],a,.38,brass,.37);
    }
    box(b,s.x,s.spring+5,z1+.18,s.width*.40,.64,.59,brass);
    box(b,s.x,s.spring+6.6,z1+.9,21,7.8,1.45,night);
    box(b,s.x,s.spring+3.3,z1+1.7,20.8,.28,.27,brass);
    b.part('round',s.x,s.spring+7.1,z1+1.73,6.1,.48,6.1,limestone,Math.PI/2);
    b.part('ring',s.x,s.spring+7.1,z1+1.99,7,7,1,brass);
    for(let i=0;i<12;i++){const a=i*Math.PI/6;b.part('box',s.x+Math.sin(a)*2.44,s.spring+7.1+Math.cos(a)*2.44,z1+2.05,.16,.63,.12,night,0,0,-a);}
    b.link([s.x,s.spring+7.1,z1+2.2],[s.x+1.8,s.spring+8,z1+2.2],.19,night);
    b.link([s.x,s.spring+7.1,z1+2.2],[s.x-.25,s.spring+5.6,z1+2.2],.24,night);
  }
  if(s.kind==='conservation'){
    for(const side of [-1,1])for(let i=0;i<4;i++){
      const x=s.x+side*(s.width*.53),z=s.z+(i-1.5)*4.8;
      b.part('round',x,s.spring+2.9,z,3.8,5.4,3.8,patina);
      b.part('cone',x,s.spring+5.9,z,4.3,.9,4.3,brass);
    }
  }
}
export function museumCover(b,v,i){
  const {x,z,w,d,h}=v;
  const slab=(y,sx,sy,sz,c)=>box(b,x,y*h,z,w*sx,h*sy,d*sz,c);
  if(v.name?.includes('조각 기둥')){
    slab(.13,1,.26,1,vein);slab(.39,.78,.36,.75,limestone);
    // Six separate fingers cast their own silhouette, visible on opposite sides of the boss dais.
    const sign=v.name.startsWith('서')?-1:1;
    b.part('plate',x,h*.64,z,w*.64,h*.35,d*.4,patina,-.18,.34,sign*.16);
    for(let j=0;j<6;j++){
      const dx=(j-2.5)*w*.095,len=h*(.15+.085*Math.sin(j*.7)),a=[x+dx,h*.69,z],m=[x+dx*1.27,h*.76+len*.55,z+.45];
      b.link(a,m,.52,brass);b.link(m,[x+dx*1.47+sign*.38,h*.77+len,z+.97],.42,limestone);
    }
    return;
  }
  if(v.kind==='campaign'&&h<=17){
    slab(.10,1,.2,1,vein);slab(.51,.96,.64,.86,i===0?limestone:stone);
    slab(.9,1,.16,1,brass);
    const face=z+d*.44;
    for(let j=0;j<3;j++){box(b,x+(j-1)*w*.29,h*.56,face,w*.23,h*.35,.22,night);box(b,x+(j-1)*w*.29,h*.62,face+.15,w*.17,.18,.18,0xffd09a,.64);}
    return;
  }
  const tall=i%4===1,rotunda=i%4===2;
  if(rotunda){
    for(const [y,r,sy,c] of [[.075,1,.15,vein],[.4,.89,.55,stone],[.72,.95,.10,brass],[.83,.81,.17,patina],[.95,.49,.1,limestone]])
      b.part('round',x,h*y,z,w*r,h*sy,d*r,c);
    for(let j=0;j<8;j++){const a=j*Math.PI/4;b.part('round',x+Math.sin(a)*w*.41,h*.40,z+Math.cos(a)*d*.41,w*.066,h*.54,d*.066,limestone);}
  }else{
    slab(.075,1,.15,1,vein);slab(.45,.94,.63,.87,tall?vein:stone);slab(.80,1,.1,.94,limestone);
    slab(.90,.88,.13,.81,patina);slab(.983,.78,.033,.75,brass);
    for(const side of [-1,1])for(let j=0;j<4;j++){
      const px=x+(j-1.5)*w*.23,pz=z+side*d*.44;
      box(b,px,h*.47,pz,w*.16,h*.45,.23,night);box(b,px,h*.51,pz+side*.14,w*.12,h*.34,.21,patina);
      box(b,px,h*.43,pz+side*.28,w*.14,h*.018,.21,brass);
    }
  }
}
export function museumArchitecture(root,bucket,stage,sky){
  const glass=[];
  for(const site of stage.gallery)vault(bucket(site.x,site.z),site,glass);
  const bridge=stage.features.find(f=>f.name==='겹그림 회랑 유리다리');
  if(bridge){
    const [a,b,c,d]=bridge.polygon,top=bridge.top+.078;
    quad(glass,at(a,top),at(b,top),at(c,top),at(d,top));
    const batch=bucket(a[0],a[1]);for(let i=0;i<=12;i++){
      const t=i/12,left=[a[0]+(d[0]-a[0])*t,top-.24,a[1]+(d[1]-a[1])*t],right=[b[0]+(c[0]-b[0])*t,top-.24,b[1]+(c[1]-b[1])*t];
      batch.link(left,right,.43,brass);
    }
  }
  sheets(root,glassMaterial(sky),glass,'museum-glazing');
}
function at(p,y){return [p[0],y,p[1]];}

