import * as T from 'three';
import {borderPoint} from './border-layout.mjs';

const stations=[100,214,346,497,589,668,799,935,1038,1148,1246,1388,1555,1678,1800,1935,2070,2215,2280];
const motionNames=['rotating-radar','wind-pennant','sequenced-warning-lamp'];
const faceShade=[.86,.68,1,.55,.93,.72];

export function borderSignals(clock,fog){
  const positions=[],colors=[],sockets=[],motions=[],fixtures=[],offsets=[];
  const box=new T.BoxGeometry(1,1,1);
  const vertices=box.attributes.position,indices=box.index.array,ink=new T.Color();
  function vertex(p,socket,motion){
    positions.push(...p);colors.push(ink.r,ink.g,ink.b);
    sockets.push(socket.x,socket.height,socket.z);motions.push(motion,p[0]-socket.x);
  }
  function part(x,y,z,w,h,d,color,socket,motion=0){
    for(const i of indices){
      ink.setHex(color).multiplyScalar(motion>=2?1:faceShade[Math.floor(i/4)]);
      vertex([x+vertices.getX(i)*w,y+vertices.getY(i)*h,z+vertices.getZ(i)*d],socket,motion);
    }
  }
  for(const [i,s] of stations.entries()){
    offsets.push(positions.length/3);
    const side=i%2?1:-1,runway=s>=1650,accent=runway?(s>2200?0x63e7dc:0xffaa48):s<620?0x68adff:0x38cbcb;
    const p=borderPoint(s,side*(runway?47:28),runway?-8:0),{x,z,height:y}=p;
    const top={...p,height:y+19};
    part(x,y+8,z,2,22,2.3,0x354557,p);
    part(x,y+.6,z,6.4,1.38,5.6,0x66768a,p);
    part(x,y+15.5,z,4,1.15,3.7,0x657488,p);
    part(x,y+19,z,10.5,1.85,.55,0x698095,top,1);
    part(x,y+19.4,z,9.1,.44,.69,accent,top,1);
    part(x,y+20.3,z,6.8,.46,.65,0x849aaa,top,1);
    part(x+4.5,y+12,z,9.9,.23,.35,0x526b7c,p);
    for(let j=0;j<7;j++)for(const [dx,dy] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
      const u=(j+dx)/7;
      ink.setHex(dy?accent:0x23465b).multiplyScalar(.66+.34*u);
      vertex([x+.5+u*8.4,y+12-(1-dy)*(3.8-u*2.1),z],p,2);
    }
    for(let j=0;j<3;j++){
      const light={x:x+(j-1)*2.65,height:y+7,z:z+1.22};
      part(light.x,light.height,light.z,1.56,1.14,.42,accent,light,3+j);
    }
    for(const kind of motionNames)fixtures.push({kind,s,x,y:top.height,z});
  }
  offsets.push(positions.length/3);
  box.dispose();
  const geometry=new T.BufferGeometry();
  for(const [name,values,width] of [['position',positions,3],['ink',colors,3],['socket',sockets,3],['motion',motions,2]])
    geometry.setAttribute(name,new T.Float32BufferAttribute(values,width));
  const material=new T.ShaderMaterial({side:T.DoubleSide,toneMapped:false,uniforms:{clock,fogInk:{value:fog.color}},
    vertexShader:`
      uniform float clock;
      attribute vec3 ink,socket;
      attribute vec2 motion;
      varying vec3 tint,P;
      void main(){
        vec3 p=position-socket;
        float phase=clock+socket.z*.033;
        tint=ink;
        if(motion.x==1.){
          float c=cos(phase),s=sin(phase);
          p.xz=mat2(c,s,-s,c)*p.xz;
        }else if(motion.x==2.){
          float reach=clamp(motion.y/9.,0.,1.);
          p.z+=sin(phase*2.8-reach*7.)*reach*1.55;
          p.y+=sin(phase*1.5-reach*4.)*reach*.54;
        }else if(motion.x>=3.){
          float pulse=1.-smoothstep(.08,.26,abs(fract(phase*.85-(motion.x-3.)/3.)-.5));
          tint*=.23+.92*pulse;
        }
        P=socket+p;
        gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
      }`,
    fragmentShader:`
      uniform vec3 fogInk;
      varying vec3 tint,P;
      void main(){
        float distanceToEye=length(cameraPosition-P)*.00067;
        gl_FragColor=vec4(mix(fogInk,tint,exp(-distanceToEye*distanceToEye)),1.);
        #include <colorspace_fragment>
      }`});
  const mesh=new T.Mesh(geometry,material);
  mesh.name='border-service-signals';mesh.userData.motion=fixtures;
  return {mesh,update(s){
    const first=stations.findIndex(point=>point>=s-450);
    const limit=stations.findIndex(point=>point>s+580);
    const a=offsets[first<0?stations.length:first],b=offsets[limit<0?stations.length:limit];
    geometry.setDrawRange(a,Math.max(0,b-a));
  }};
}
