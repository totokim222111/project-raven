import {patina} from './patina.mjs';
import * as T from 'three';
import {joinHaze} from '../render/place-light.mjs';

// Cast iron, blued spring steel, nickel, oiled bronze and cut brass.
// Linear values above 1 are small exposed embers, kept in the same batch.
export const iron=0x191820,blue=0x30313a,nickel=0x989193,bronze=0x915530,gold=0xd8a161;
export const ember=new T.Color(3.8,.086,.012),ice=new T.Color(.12,2.1,2.7);
export const turn=2*Math.PI;
export function alloy(low,zone){
  const mat=new T.MeshStandardMaterial({vertexColors:true,metalness:.61,roughness:.33});
  mat.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 work;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nwork=position;');
    s.fragmentShader=joinHaze(s)+'varying vec3 work;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 V=normalize(vViewPosition),R=reflect(-V,normal)*mat3(viewMatrix);
      float fres=pow(1.-clamp(dot(V,normal),0.,1.),3.);
      float rim=max(0.,dot(R,normalize(vec3(-.52,.32,-.79))));
      float ceiling=smoothstep(.11,.58,R.y);
      float grate=smoothstep(.2,.98,cos(R.x*15.+R.z*5.));
      vec3 finish=vColor.rgb;
      float grain=${low?'1.':'.98+.02*sin(work.y*64.+sin(14.*work.z+9.*work.x))*(1.-smoothstep(.01,.05,fwidth(work.y)))'};
      vec3 port=vec3(.28,.33,.48)*ceiling*(.29+grate*.37)+vec3(1.,.51,.21)*(.37*pow(rim,9.)+1.74*pow(rim,84.));
      outgoingLight+=grain*((.29+finish*1.6+fres*.73)*port+fres*vec3(.14,.097,.077));
      if(max(finish.r,finish.b)>1.)outgoingLight=finish;
      outgoingLight=farHaze(outgoingLight,vViewPosition,.72);
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey=()=>low?'machined-mobile':'machined-desktop';
  return patina(mat,low,zone);
}

// One indexed surface per independently moving assembly. Parts have no
// Object3D, texture, material or draw call of their own.
export function casting(low=false){
  const xyz=[],normal=[],rgb=[],idx=[],joints=[],weights=[];
  const col=new T.Color();
  function add(g,c,matrix,joint){
    if(matrix)g.applyMatrix4(matrix);
    const a=g.attributes,n=a.position.count,base=xyz.length/3;
    xyz.push(...a.position.array);normal.push(...a.normal.array);
    col.set(c);
    for(let j=0;j<n;j++){
      rgb.push(col.r,col.g,col.b);
      if(joint!==undefined){joints.push(typeof joint==='number'?joint:joint[j],0,0,0);weights.push(1,0,0,0);}
    }
    if(g.index)for(const k of g.index.array)idx.push(k+base);
    else for(let k=0;k<n;k++)idx.push(base+k);
    g.dispose();
  }
  const rim=(r,width,z,c,n=low?24:48)=>add(new T.TorusGeometry(r,width,low?4:6,n).translate(0,0,z),c);
  const hub=(r,d,z,c,n=low?12:32)=>add(new T.CylinderGeometry(r*.97,r,d,n).rotateX(Math.PI/2).translate(0,0,z),c);
  function teeth(r,w,h,z,depth,count,c,slant=0){
    for(let i=0;i<count;i++)add(new T.BoxGeometry(w,h,depth).rotateZ(slant).translate(0,r,z).rotateZ(i*turn/count),c);
  }
  function geometry(){
    const g=new T.BufferGeometry();
    for(const [key,arr] of [['position',xyz],['normal',normal],['color',rgb]])g.setAttribute(key,new T.Float32BufferAttribute(arr,3));
    if(joints.length){
      g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
      g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
    }
    g.setIndex(idx);return g;
  }
  return {rim,hub,teeth,add,geometry};
}

export function escapement(low,light=ember){
  const wheel=casting(low);
  wheel.rim(.91,.058,0,bronze);
  wheel.rim(.748,.026,0,nickel);
  wheel.teeth(.926,.061,.155,0,.087,low?16:40,gold,.13);
  wheel.teeth(.505,.067,.66,0,.089,6,bronze,.22);
  wheel.hub(.235,.18,.015,iron);
  wheel.rim(.19,.035,.12,gold,16);
  wheel.hub(.098,.045,.118,light,8);
  if(!low){
    wheel.teeth(.806,.044,.104,.05,.047,12,nickel);
    wheel.teeth(.564,.047,.09,.065,.05,3,light);
  }
  return wheel.geometry();
}
export function regulator(parent,mat,low,light=ember){
  const seat=new T.Group();parent.add(seat);
  const plate=casting(low);
  plate.hub(1.15,.24,-.18,iron);
  plate.rim(1.086,.081,-.035,blue);
  plate.rim(1.006,.014,.001,gold);
  plate.teeth(1.087,.053,.083,.04,.057,low?8:24,bronze);
  if(!low)plate.teeth(.886,.024,.16,-.056,.034,48,nickel);
  const dial=new T.Mesh(plate.geometry(),mat);seat.add(dial);
  const cage=new T.Mesh(escapement(low,light),mat);seat.add(cage);
  const cradle=casting(low);
  cradle.rim(.68,.051,0,gold);
  cradle.rim(.61,.018,0,bronze);
  cradle.teeth(.39,.076,.57,0,.1,2,nickel);
  cradle.hub(.21,.19,.087,bronze);
  cradle.hub(.158,.052,.204,light);
  if(!low){
    const pts=[];
    for(let i=0;i<=92;i++){
      const a=.34*i,r=.23+.00346*i;
      pts.push(new T.Vector3(r*Math.cos(a),r*Math.sin(a),.096));
    }
    cradle.add(new T.TubeGeometry(new T.CatmullRomCurve3(pts),99,.014,4,false),gold);
    cradle.teeth(.66,.073,.09,.034,.065,10,blue);
  }
  const balance=new T.Mesh(cradle.geometry(),mat);cage.add(balance);
  balance.position.z=.225;
  return {seat,update(t,charge){
    const beat=t*3.4;
    cage.rotation.z=t*.31+.058*Math.atan(4*Math.sin(beat))+charge*1.38;
    balance.rotation.x=.43*Math.sin(t*1.13);
    balance.rotation.y=.49*Math.cos(t*.98);
    balance.rotation.z=1.36*Math.sin(beat)+charge*2.8;
  },dispose(){seat.removeFromParent();for(const o of [dial,cage,balance])o.geometry.dispose();}};
}

