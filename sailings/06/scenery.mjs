import * as T from 'three';
import {Plates,Lenses,stencil} from '../tide-surface.mjs';
import {farWharf,gantry} from '../tide-terminal.mjs';
import {mount} from '../vessel-support.mjs';
import {lensMotion,eye,back} from './mission.mjs';

const {cos,sin,PI}=Math,sea=0x243b40,tar=0x172128,iron=0x35434a,grey=0x54616a,salt=0xc8c4ae,
  bronze=0xa7733d,hull=0xa6422e,ivory=0xe1dac1,flame=0xffc267,blue=0x91e0ed,red=0xff4324,green=0x578079;
export function weather(){
  return {skyLight:new T.Vector3(.435,.602,.743),waterLight:new T.Vector3(.178,.417,.419),
    air:new T.Vector3(.075,.159,.192),sunDir:new T.Vector3(.23,.693,-.688).normalize(),fog:.00437,
    wet:.963,spot:new T.Vector3(4,10,-57),lantern:new T.Vector3(0,6,72),portLight:new T.Vector3(1.56,.724,.254)};
}
function ring(b,x,y,z,r,n,w,c,m=0,h=w){
  let X=x,Z=z+r;
  for(let i=1;i<=n;i++){
    const a=2*PI*i/n,dx=x+r*sin(a),dz=z+r*cos(a);
    b.beam(X,y,Z,dx,y,dz,w,c,m,h);
    X=dx;Z=dz;
  }
}
function gallery(b,l,y,r,n){
  b.tube(0,y-.21,back,r,.42,tar,n);
  ring(b,0,y+1.28,back,r-.27,n,.079,bronze);
  ring(b,0,y+.61,back,r-.27,n,.043,grey);
  for(let i=0;i<n;i++){
    const a=2*PI*i/n,x=sin(a),z=cos(a);
    b.box(x*(r-.27),y+.62,back+z*(r-.27),.089,1.32,.104,iron,0,a);
    if(i%2)continue;
    b.beam(x*(r-2.84),y-2.89,back+z*(r-2.84),x*(r-.499),y-.38,back+z*(r-.499),.318,sea);
    if(i%4===0){
      b.box(x*(r-.31),y-.54,back+z*(r-.31),1.062,.22,.429,flame,4.76,a);
      l.add(x*r,y-.59,back+z*r,flame,2.169,1.04);
    }
  }
}
function lanternHouse(b,l,low){
  const n=low?24:48;
  b.tube(0,1.7,back,13.26,7.41,iron,n,0,11.97);
  b.tube(0,5.48,back,12.3,.71,tar,n);
  // The tapered drum is marked in fading alternate courses. Recessed
  // lights on successive landings trace a stair around the inside.
  for(let j=0;j<6;j++){
    const r=11.22-.75*j,y=9.83+8.01*j;
    b.tube(0,y,back,r,8.018,j===4||j===2?hull:salt,n,0,r-.75,false);
    b.tube(0,y-3.918,back,r+.064,.271,j===4||j===2?0x973526:grey,n,0,r+.051,false);
    for(let i=0;i<3;i++){
      const a=.5235988*(j*3+i),h=y+(i-1)*2.69,R=r-.24*i-.083,x=sin(a),z=cos(a);
      b.box(x*R,h,back+z*R,1.459,2.24,.491,tar,0,a);
      b.box(x*(R+.221),h,back+z*(R+.221),1.14,1.93,.142,(j+i)%4===0?sea:flame,(j+i)%4===0?0:2.35,a);
      b.box(x*(R+.295),h,back+z*(R+.295),1.37,.138,.147,iron,0,a);
      b.box(x*(R+.183),h-1.27,back+z*(R+.183),1.91,.348,.67,grey,0,a);
    }
    if(low)continue;
    for(let i=0;i<18;i++){
      const a=i*.349066,x=sin(a),z=cos(a),Y=y-3.59+(i%4)*.15;
      b.beam(x*(r-.04),Y,back+z*(r-.04),x*(r-.02),y-3.755,back+z*(r-.02),.151,bronze);
    }
  }
  gallery(b,l,32.06,11.33,low?16:32);
  b.tube(0,53.94,back,7.01,1.307,iron,n,0,9.02);
  gallery(b,l,55.04,9.736,low?20:40);
  b.tube(0,55.89,back,6.647,1.74,sea,n);
  b.tube(0,56.87,back,7.25,.417,bronze,n);
  // An open cage with annular steps and an eight-panel condensing lens.
  for(let i=0;i<16;i++){
    const a=PI*i/8,x=6.82*sin(a),z=back+6.82*cos(a);
    b.box(x,eye,z,.154,9.06,.256,tar,0,a);
    if(i%2===0)b.beam(x,65.68,z,6.82*sin(a+.3927),57.22,back+6.82*cos(a+.3927),.097,grey);
  }
  b.tube(0,66.11,back,7.61,.83,tar,n);
  b.tube(0,68.16,back,7.71,3.28,green,n,0,3.48);
  b.tube(0,70.32,back,3.44,1.09,iron,n,0,2.837);
  b.tube(0,71.28,back,2.846,.98,green,n,0,.42);
  b.tube(0,72.621,back,.237,2.501,grey,8);
  b.tube(0,74.32,back,.318,.972,red,8,7.81);
  l.add(0,74.7,back,red,3.21,3.21,true);
  for(const d of [-1,1]){
    b.box(d*3.921,2,-73.11,.641,4.91,2.84,tar);
    b.beam(d*3.96,4,-73,d*3.96,11.21,-75,.822,iron);
    b.box(d*3.086,37,back+7.5,.174,35,.194,bronze);
  }
  b.box(0,4.038,-73.88,7.43,8.124,2.4,tar);
  for(let i=0;i<11;i++)b.box(0,.338+i*.617,-72.584,6.374,.547,.241,sea);
  b.box(0,7.09,-72.39,4.49,.167,.307,flame,5.41);
  l.add(0,7.06,-72.21,flame,4.51,.94);
}
function optic(root,env,low){
  const b=new Plates(),h=new Lenses(),n=low?16:40;
  for(const k of [-1,1]){
    const bands=low?4:9;
    for(let j=0;j<bands;j++){
      const s=j/bands,R=3.744-1.614*s*s,w=3.34/bands;
      b.tube(0,k*(.515+w*(j+.5)),0,R-.18*k,w*.914,j%2?0xffe9b4:0xffcb6d,n,2.91+s*2.2,R+.18*k,false);
    }
  }
  b.tube(0,0,0,3.74,.978,0xfffbe8,n,9.86);
  for(let i=0;i<8;i++){
    const a=i*PI/4;
    b.box(3.809*sin(a),0,3.809*cos(a),.171,8.32,.264,bronze,0,a);
  }
  const lens=mount(b.mesh(root,env.alloy,'turning indicator'),'beacon');
  h.add(0,0,0,0xffbd69,28,21);
  h.add(0,0,0,0xffecab,14,11);
  const glow=h.mesh(root,env);
  // Soft radial falloff on a single, depth-tested, truncated shaft.
  // Local +y is the travel axis. No fullscreen pass in the headset.
  const cone=new T.CylinderGeometry(1,.274,1,low?24:56,1,true).translate(0,.5,0);
  const mat=new T.ShaderMaterial({
    vertexShader:`varying vec3 v,d;varying float axial;
      void main(){
        vec4 wp=modelMatrix*vec4(position,1.);
        v=normalize(normalMatrix*vec3(normal.x,0.,normal.z));
        vec4 eye=viewMatrix*wp;d=eye.xyz;axial=position.y;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`varying vec3 v,d;varying float axial;
      void main(){
        float u=abs(dot(normalize(v),normalize(d)));
        float energy=pow(u,1.52)*pow(max(.0,1.-axial),.87);
        gl_FragColor=vec4(1.,.684,.321,.52*energy);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent:true,depthWrite:false,side:T.BackSide,blending:T.AdditiveBlending
  });
  const beam=new T.Mesh(cone,mat);
  beam.name='signal strip';beam.renderOrder=2;root.add(beam);
  for(const m of [lens,glow,beam])m.position.set(0,eye,back);
  const dir=new T.Vector3(),north=new T.Vector3(0,1,0);
  return (bearing,dark)=>{
    beam.visible=glow.visible=lens.visible=!dark;
    if(dark)return;
    dir.set(bearing.x,9.1-eye,bearing.z-back);
    const depth=dir.length(),edge=2.88+.087*depth;
    beam.scale.set(edge,depth+13,edge);beam.quaternion.setFromUnitVectors(north,dir.normalize());
    lens.rotation.y=Math.atan2(dir.x,dir.z);
  };
}
function receiver(root,env,b,l,low,o,i){
  const n=low?8:16,x=o.x,z=o.z-6;
  b.box(x,1.59,z,8.018,5.13,9,iron);
  b.box(x,4.22,z,8.094,.47,9.097,salt);
  b.tube(x,5.16,z,3.961,1.52,tar,n,0,3.024);
  b.tube(x,7.56,z,2.41,4.52,grey,n);
  for(let j=0;j<5;j++)b.tube(x,6.39+j*.739,z,2.574,.277,j===1?bronze:iron,n);
  for(const k of [-1,1]){
    const X=x+k*3.19;
    b.box(X,2.16,z+4.536,.723,4.389,.392,hull);
    b.beam(x+1.11*k,4.483,z+3.959,X,9.02,z+1.479,.45,sea);
    b.beam(X,9.02,z+1.479,X,13.23,z,.64,grey);
    b.box(X,12.96,z,.813,1.68,1.709,tar);
    b.box(X,13.03,z+1.026,.673,.87,.419,bronze);
    b.box(X,3.47,z+4.814,.359,.246,.231,flame,2.39);
    l.add(X,3.47,z+4.96,flame,1.75,.915);
  }
  b.box(x,13,z,6.41,1.71,1.741,iron);
  b.box(x,16.51,z,2.29,6.244,1.818,sea);
  b.box(x,19.78,z,6.87,.45,2.613,tar);
  // Thin, horizontal receiving slats, each focused on a different course.
  const metal=new Plates(),h=new Lenses();
  for(let j=0;j<7;j++){
    const y=10.02+j*1.34,a=.473*(j-3),d=2.91+.16*cos(a),R=1.987+1.359*cos(a);
    b.box(x,y,z+d,2*R+.31,.977,1.146,iron,0,0,a*.18);
    b.box(x,y,z+d+.61,2*R,.421,.21,green);
    metal.box(x,y,z+d+.747,2*R,.354,.199,0xffdc8e,6.712);
    metal.box(x,y,z-d,2*R,.241,.382,flame,3.89);
  }
  b.box(x,18.82,z,.194,4.18,.197,grey);
  b.box(x,20.75,z,.621,.532,.624,red,4.21);
  l.add(x,21,z,red,2.771,2.16,true);
  h.add(x,14,z+4.021,flame,16,23);
  h.add(x,14,z-4.327,flame,12,18);
  const fins=metal.mesh(root,env.alloy,'signal strip '+i),halo=h.mesh(root,env);
  return weight=>{
    fins.visible=halo.visible=weight>.013;
    if(!fins.visible)return;
    const k=.072+.928*weight;
    fins.scale.x=k;fins.position.x=x*(1-k);
    halo.visible=weight>.399;
  };
}
function relay(b,l,o,low){
  const {x,z,w,h,d}=o;
  b.box(x,h*.38-1,z,w,h*.76+2,d,sea);
  b.box(x,h*.817,z,w-.31,h*.23,d-.43,grey,-1);
  b.box(x,h*.948,z,w+.11,h*.044,d+.03,tar);
  b.box(x,h*.982,z,.53*w,.047*h,d*.674,iron);
  for(const s of [-1,1]){
    const X=x+(w*.5-.458)*s,Z=z+(d*.5-.237)*s;
    b.box(X,h*.47,z,1.051,h*.967,d*.974,iron);
    b.box(X,h*.66,z,1.179,.34,d+.101,salt);
    b.box(X,h*.609,z,1.177,.68,d+.069,hull);
    b.box(x,h*.311,Z,w*.55,h*.61,.59,tar);
    const n=low?6:13;
    for(let i=0;i<n;i++)
      b.box(x,h*.6*(i+.5)/n,Z+s*.312,w*.512,h*.524/n,.168,iron);
    b.box(x,h*.645,Z+s*.34,.334*w,.152,.29,blue,4.63);
    l.add(x,h*.64,Z+s*.593,blue,5.264,1.018);
    for(let j=0;j<d/3.31-1;j++){
      const t=z-d*.5+2.59+j*3.31;
      b.box(X+.402*s,h*.414,t,.634,h*.869,.429,grey);
      if(j%2===0)b.box(X+.785*s,h*.873,t,.281,.289,.254,flame,2.4);
    }
    b.tube(X,h+.594,Z-s*2.11,.212,2.394,iron,6);
    b.tube(X,h+1.787,Z-s*2.11,.293,.32,red,6,4.61);
    l.add(X,h+1.839,Z-s*2.11,red,2.326,2.703,true);
    if(h<25)continue;
    for(let j=0;j<6;j++){
      b.beam(X,h*j/6,z-s*d*.36,X,h*(j+1)/6,z+s*d*.36,.542,grey);
      b.beam(X,h*j/6,z+s*d*.36,X,h*(j+1)/6,z-s*d*.36,.542,grey);
    }
  }
}
export function build(root,env,plan,b,l,low,rng,kit=null){
  const rep=kit?new Plates():b;
  lanternHouse(b,l,low);
  const focus=optic(root,env,low),pipes=plan.receivers.map((o,i)=>receiver(root,env,b,l,low,o,i));
  for(const o of plan.blocks)if(o.id!=='tower'&&!o.id.startsWith('mast-'))relay(b,l,o,low);
  // Dormitory fire escape and the sheltered landing for the last watch.
  for(let j=0;j<13;j++)b.box(-60.81,.219*j,-34+j*.486,2.23,.197,.524,iron);
  b.beam(-59.681,1.033,-34.19,-59.681,3.912,-28.137,.088,bronze);
  b.box(-60.85,2.737,-24,2.57,.381,7.65,iron);
  b.box(-60.85,3.953,-24,2.51,.194,7.71,grey);
  for(let i=0;i<5;i++)b.box(-59.63,3.36,-27.36+i*1.773,.133,1.168,.128,bronze);
  for(const s of [-1,1]){
    gantry(rep,l,s*82,-4,-35,-s,.87,low,kit,root);
    for(let i=0;i<5;i++){
      const x=s*(47+8*i),z=-81.31;
      b.box(x,1.592,z,7.85,6.13,7,grey);
      b.beam(x,4.26,z,x,7.81,z-11,3.39,iron);
    }
    b.line(7.11*s,54.86,back,55*s,31,-68,.131,7.21,tar,low?5:16);
    b.line(49*s,49.12,83,48*s,18,23,.126,5.938,tar,low?5:16);
    b.line(49*s,49.14,83,54*s,29.614,-67,.129,11.97,iron,low?7:23);
    for(let j=0;j<(low?18:35);j++){
      const x=s*(114+j%4*13+23*rng()),z=-164+342*(j+.36)/(low?18:35);
      farWharf(rep,l,x,-25,z,27+17*rng(),56+53*rng(),19+rng()*24,true,kit,root,j+(s>0?1:0));
    }
  }
  if(kit)kit.replace(rep.mesh(root,env.alloy,'s06-skyline-legacy'));
  for(let i=0;i<(low?43:105);i++){
    const angle=i*2.39996,r=132+88*rng(),x=sin(angle)*r,z=cos(angle)*(r+16);
    const h=(18+105*rng())*(.14+.86*Math.pow(Math.abs(sin(angle)),1.15));
    const w=12+13*rng(),d=7+9*rng(),top=h*.981-7;
    b.tube(x,h*.481-7,z,w,h,0x394748,6,0,d);
    b.tube(x,top+1.53,z,d,3.07,sea,6,0,d*.91);
    if(h>42){
      for(let a=0;a<(low?3:6);a++){
        const y=h*(.53+.062*a);
        b.box(x,y,z,d*1.98,.569,2*d,iron);
        b.box(x,y-.847,z,d*1.55,.316,d*2.13,blue,a===i%5?1.96:0);
      }
      b.box(x,top+4.619,z,d*.638,6.344,d*.85,grey);
      b.tube(x,top+9.61,z,.381,9.797,iron,5);
      l.add(x,top+14.51,z,red,3.52,3.73);
    }
  }
  // The two lamp positions disagree by a fraction of one minute.
  stencil(root,'03   17',0,5.75,69.85,5.998,1.498,{tone:'#d8fcff',glow:2.81});
  const lantern=env.uniforms.lantern.value;
  let preview;
  return run=>{
    const s=run.route;
    const {word,weights,mark,dark}=s?.lens??(preview=lensMotion(s,run.time,plan.receivers,preview));
    for(let i=0;i<3;i++)pipes[i](dark?0:weights[i]);
    focus(mark,dark);
    if(word==null)lantern.set(0,5,72);
    else lantern.set(mark.x,dark?-65:6,mark.z+1.89);
  };
}
