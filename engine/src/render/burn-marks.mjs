// What a fight leaves on the deck: soot blown outward from where something went up, a few coals still alive in the middle.
// One premultiplied instanced draw. A mark only darkens what it lies on, so it never needs to know the deck's own colour.
import * as T from 'three';
import {terrainHeight} from '../engine/space.mjs';
import {dustShader,dustUniforms} from './air-dust.mjs';

const up=new T.Vector3(0,1,0),lean=new T.Vector3(),spot=new T.Vector3(),scale=new T.Vector3();
const tilt=new T.Quaternion(),turn=new T.Quaternion(),matrix=new T.Matrix4();
const feet={x:0,y:0,z:0,radius:.2};

export class BurnMarks{
  constructor(scene,capacity=56){
    const face=new T.CircleGeometry(1,20).rotateX(-Math.PI/2);
    this.mark=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage);
    face.setAttribute('mark',this.mark);
    this.uniforms={now:{value:0},...dustUniforms};
    const material=new T.ShaderMaterial({uniforms:this.uniforms,transparent:true,depthWrite:false,toneMapped:false,
      polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4,
      blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
      vertexShader:/*glsl*/`
        attribute vec4 mark; // seed, born, life, heat
        uniform float now;
        varying vec2 at;varying float seed,age,left,heat,depth;
        void main(){
          at=position.xz;seed=mark.x;age=now-mark.y;heat=mark.w;left=smoothstep(0.,7.,mark.z-age)*smoothstep(0.,.30,age);
          vec4 eye=viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);
          depth=-eye.z;gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:dustShader+/*glsl*/`
        varying vec2 at;varying float seed,age,left,heat,depth;
        void main(){
          float r=length(at);vec2 dir=at/max(r,.001);
          // The blast throws soot along uneven rays; the middle is burnt through.
          float ray=dustCloud(dir*2.7+seed*17.3)*.62+dustCloud(dir*8.1+seed*31.7)*.38;
          float fine=dustCloud(at*5.3+seed*11.),grit=dustCloud(at*19.+seed*7.);
          float reach=.36+.64*ray,edge=r+(fine-.5)*.20;
          float soot=1.-smoothstep(reach*.22,reach,edge),core=1.-smoothstep(.12,.46,edge+(grit-.5)*.10);
          float cover=soot*(.40+.30*grit)+core*(.34+.16*fine);
          float air=1.-dustPlace*min(.90,1.-exp(-max(0.,depth-11.)*dustFog));
          cover=min(cover,.84)*left*air*(1.-smoothstep(130.,210.,depth));
          if(cover<.012)discard;
          // Pale ash lies where it burnt longest and takes the light of the place.
          vec3 ash=mix(vec3(.010,.009,.009),vec3(.15,.145,.135)*dustLight(.5,1.),core*smoothstep(.52,.86,fine)*.55);
          // What still glows is broken coal: uneven patches at first, then fewer and fewer points as it cools.
          float bed=dustCloud(at*8.3+seed*23.+(fine-.5)*1.4),speck=dustCloud(at*31.+seed*41.);
          float cool=exp(-age*.62)*heat,open=.77-.24*cool,hot=bed*.52+speck*.48;
          float coal=smoothstep(open,open+.13,hot)*smoothstep(.25,.60,grit)*core;
          vec3 glow=mix(vec3(1.5,.16,.016),vec3(3.1,.95,.17),smoothstep(open+.08,open+.24,hot))*coal*min(1.,cool*1.5);
          gl_FragColor=vec4(ash*cover+glow*left*air,cover);
          #include <colorspace_fragment>
        }`});
    this.mesh=new T.InstancedMesh(face,material,capacity);this.mesh.name='burn-marks';this.mesh.frustumCulled=false;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);this.mesh.renderOrder=1;scene.add(this.mesh);
    this.capacity=capacity;this.clear();
  }
  clear(){this.list=[];this.next=0;this.clock=0;this.mesh.count=0;this.mesh.visible=false;}
  // A mark needs a flat enough bed as wide as itself. It shrinks once for a kerb, then gives up; open water keeps nothing.
  lay(at,size,stage,heat=1,life=60){
    const deck=terrainHeight({x:at.x,y:at.y+.4,z:at.z,radius:.2},stage);
    if(!Number.isFinite(deck)||stage.afloat?.(at,deck))return false;
    for(const b of this.list)if(this.clock-b.born<b.life-8&&Math.abs(b.y-deck)<.4&&Math.hypot(b.x-at.x,b.z-at.z)<Math.max(b.size,size)*.42){
      // Burnt ground does not get much blacker. It only heats up again.
      if(size<b.size*1.25){this.mark.setW(b.slot,heat);this.mark.setY(b.slot,this.clock-.3);this.mark.setZ(b.slot,b.life=Math.max(b.life-(this.clock-b.born),life));b.born=this.clock-.3;this.touch(b.slot);return true;}
    }
    for(let tries=0;tries<2;tries++,size*=.56){
      const d=size*.72,y=[[d,0],[-d,0],[0,d],[0,-d]].map(([x,z])=>{feet.x=at.x+x;feet.y=deck+.4;feet.z=at.z+z;return terrainHeight(feet,stage);});
      const rise=(y[0]-y[1])/(2*d),run=(y[2]-y[3])/(2*d),bed=Math.max(...y.map((h,i)=>Math.abs(h-deck-(i<2?rise:run)*(i%2?-d:d))));
      if(bed>.12||Math.abs(rise)>.7||Math.abs(run)>.7)continue;
      lean.set(-rise,1,-run).normalize();
      const slot=this.next;this.next=(this.next+1)%this.capacity;
      const seed=(slot*.61803+this.clock*.37)%1,b={x:at.x,y:deck,z:at.z,size,slot,born:this.clock,life};
      this.list=this.list.filter(o=>o.slot!==slot);this.list.push(b);
      tilt.setFromUnitVectors(up,lean).multiply(turn.setFromAxisAngle(up,seed*6.283));
      this.mesh.setMatrixAt(slot,matrix.compose(spot.set(at.x,deck+.06,at.z),tilt,scale.set(size,1,size)));
      this.mark.setXYZW(slot,seed,this.clock,life,heat);this.touch(slot);
      this.mesh.count=Math.max(this.mesh.count,slot+1);this.mesh.visible=true;
      return true;
    }
    return false;
  }
  touch(slot){
    for(const a of [this.mark,this.mesh.instanceMatrix]){a.addUpdateRange(slot*a.itemSize,a.itemSize);a.needsUpdate=true;}
  }
  // A round that bursts within reach of the deck burns it. Hits high on a wall or a hull do not.
  blast(e,stage,plain=false){
    const reach=Math.min(e.radius||e.size*.8||2.6,9);if(plain&&reach<4)return;
    const drop=e.pos.y-terrainHeight({...e.pos,radius:.2},stage);
    if(drop<-.6||drop>reach*.55+.4)return;
    this.lay(e.pos,Math.max(.8,Math.min(4.6,reach*(.62-.20*Math.max(0,drop)/reach))),stage,.75,plain?24:46);
  }
  update(dt){
    this.clock+=dt;this.uniforms.now.value=this.clock;
    if(!this.list.length)return;
    this.list=this.list.filter(b=>this.clock-b.born<b.life);
    if(!this.list.length){this.mesh.count=0;this.next=0;this.mesh.visible=false;}
  }
}
