import {patina} from './patina.mjs';
import {regulator,alloy,casting,bronze,gold,iron,nickel,blue,turn} from './clockwork.mjs';
import {couplers} from './leviathan-couplers.mjs';
import {buildSurge} from './leviathan-surge.mjs';
import * as T from 'three';
import {mergeGeometries} from '../vendor/three-addons/utils/BufferGeometryUtils.js';
import {buildWorm,poseWorm} from './worm-kit.mjs';
import {coreExposure,ratio,heartTurn,sounderPose,tension,wormAnchor} from './sounder.mjs';
import {coreNode} from './worm-layout.mjs';

// Reuse the original skinned, articulated kit. Scale cues are baked into the
// existing material so both eyes see the same markings without decal passes.
function finish(material){
  const compile=material.onBeforeCompile;
  material.onBeforeCompile=shader=>{
    compile(shader);
    shader.fragmentShader=shader.fragmentShader.replace('diffuseColor.rgb=c;',`
      if(kind<3.5){
        vec2 panel=side*vec2(.77,.42);
        panel.x+=.37*floor(panel.y);
        float lod=1.-smoothstep(.24,.95,max(fwidth(panel.x),fwidth(panel.y)));
        vec2 edge=abs(fract(panel)-.5);
        float aa=min(.17,.5*max(fwidth(panel.x),fwidth(panel.y)));
        float join=smoothstep(.465-aa,.5+aa,max(edge.x,edge.y));
        float bath=smoothstep(.2,.95,-n.y);
        c*=1.-.29*join*lod;
        c*=mix(vec3(.86,.91,.98),vec3(.55,.61,.66),.45*bath);
        float strip=smoothstep(.33,.42,edge.x)*smoothstep(.39,.47,edge.y);
        wGlow+=vec3(1.,.54,.21)*strip*step(.93,wHash(floor(panel)))*lod*.82;
      }
      if(kind<3.5){
        vec3 eyeDir=normalize(vViewPosition);
        vec3 worldEye=eyeDir*mat3(viewMatrix);
        vec3 ray=reflect(-worldEye,n);
        float sunGlint=max(0.,dot(ray,normalize(vec3(.57,.31,-1.))));
        float coat=.48+.52*wNoise(side*vec2(1.2,3.3));
        float collar=exp(-abs(wLocal.z+7.)*1.56);
        float edgeLight=pow(1.-clamp(dot(worldEye,n),0.,1.),3.);
        wGlow+=vec3(1.,.102,.035)*collar*glow*.32*coat;
        wGlow+=vec3(1.43,.56,.32)*(pow(sunGlint,23.)*.47+pow(sunGlint,96.)*1.26)*coat;
        wGlow+=vec3(.21,.16,.23)*edgeLight*(.57+.43*n.y);
        wRough=clamp(wRough*.83+.108*coat,.22,.83);
      }else if(kind<4.5){
        float vents=smoothstep(.14,.32,abs(fract(wUv.x*41.)-.5));
        float hot=.68+.32*cos(wNode*1.83-wClock*2.);
        c=vec3(.21,.027,.016);
        wGlow=vec3(1.,.123,.042)*(.24+vents*1.87)*glow*hot;
      }
      if(kind>5.5&&kind<6.5){
        float fresnel=pow(1.-max(0.,dot(normalize(mat3(viewMatrix)*wWN),normalize(vViewPosition))),2.);
        float fissure=smoothstep(.73,.85,wNoise(wLocal.xy*1.55));
        wGlow=vec3(1.,.047,.011)*(.57+.47*sin(wClock*3.)+.16*fissure)+vec3(1.,.33,.08)*fresnel;
        c=vec3(.33,.008,.021);
      }
      diffuseColor.rgb=c;`)
      .replace('#include <opaque_fragment>',`
        float depthW=length(vViewPosition);
        float saltFog=1.-exp(-.00116*max(0.,depthW-166.));
        outgoingLight=mix(outgoingLight,vec3(.235,.129,.154),saltFog*.85);
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=>'return-leviathan-4';
}

const tau=2*Math.PI;
function colouredBatch(){
  const parts=[];
  function mesh(g,tone){
    const m=g.index?g.toNonIndexed():g;
    if(g!==m)g.dispose();
    const a=new Float32Array(m.attributes.position.count*3),c=new T.Color(tone);
    for(let i=0;i<a.length;i+=3)c.toArray(a,i);
    m.setAttribute('color',new T.BufferAttribute(a,3));parts.push(m);
  }
  function finishBatch(){
    const geometry=mergeGeometries(parts);
    for(const p of parts)p.dispose();
    return geometry;
  }
  return {mesh,finishBatch};
}

// The two moving concentric rings ride the jaw bone. The exposed gaps show
// the recessed, hot inner race even when the sunlight falls behind the head.
function throat(head,low){
  const count=low?32:60;
  function race(inner){
    const {mesh,finishBatch}=colouredBatch();
    const rim=(radius,width,z,tone)=>mesh(new T.TorusGeometry(radius,width,low?4:7,count).translate(0,0,z),tone);
    const base=inner?8.5:14;
    if(!inner){
      mesh(new T.CylinderGeometry(14,13.5,2.5,count).rotateX(Math.PI/2).translate(0,0,-17.15),0x0a090f);
      rim(14.2,1.07,-18.25,0x513835);rim(13,.27,-18.5,0xe3ad6c);
      rim(10.4,.4,-18.5,0xe35325);rim(10.7,.13,-19.2,0xffcf8c);
      rim(16.6,.42,-19.8,0x28262b);
      rim(16.8,.17,-19.2,0x917259);
    }else{
      rim(6,.36,-18.91,0xaf3d23);
      for(let j=0;j<17;j++){
        const angle=j*tau/17;
        mesh(new T.BoxGeometry(1.16,4,.81).rotateZ(-.68).translate(0,4.82,-19.5).rotateZ(angle),j%2?0x362027:0x542f29);
        mesh(new T.BoxGeometry(.21,2.88,.28).rotateZ(-.68).translate(.4,4.9,-20).rotateZ(angle),j%3?0x933923:0xff6f28);
      }
    }
    const n=inner?18:30;
    for(let i=0;i<n;i++){
      const a=i*tau/n;
      // Taper the teeth and cut a shallow bevel across the leading face.
      const w=inner?.97:1.09,h=inner?1.83:2.38,d=inner?1.7:2.65;
      const profile=new T.Shape();
      profile.moveTo(-.94*w,-h);profile.lineTo(.14*w,-h);
      profile.lineTo(.96*w,-h*.39);profile.lineTo(.87*w,h*.88);
      profile.lineTo(.63*w,h);profile.lineTo(-.79*w,h);profile.closePath();
      const plate=new T.ExtrudeGeometry(profile,{depth:d-.26,bevelEnabled:true,bevelThickness:.13,
        bevelSize:.11,bevelSegments:low?1:2}).translate(0,0,-d*.5+.13);
      mesh(plate.rotateZ(inner?-.44:.33).rotateX(.25).translate(0,base,-19).rotateZ(a),i%3?0x413937:0x928575);
      mesh(new T.BoxGeometry(inner?.26:.5,inner?1.74:1.3,.34).translate(0,base+.34,inner?-20.12:-20.65).rotateZ(a),i%3?0x896d5b:0xffb44b);
      if(!inner&&i%2===0){
        mesh(new T.ConeGeometry(1.13,5.3,5).rotateX(-1.16).translate(0,12.68,-22.2).rotateZ(a),0x685345);
      }
      if(!low&&!inner){
        for(const dx of [-.61,.61])mesh(new T.BoxGeometry(.35,.76,.35).translate(dx,base-1.28,-20.56).rotateZ(a),0x171622);
      }
    }
    const face=new T.MeshStandardMaterial({vertexColors:true,metalness:.49,roughness:.48});
    face.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vColor.rgb*(.15+1.8*smoothstep(.45,.93,vColor.r)*(1.-vColor.b));');
    };
    face.customProgramCacheKey=()=>'C03-iris';
    patina(face,low,'brine','jaw');
    const rotor=new T.Mesh(finishBatch(),face);
    rotor.name=inner?'C03 · intake':'C03 · scroll';
    rotor.frustumCulled=false;head.add(rotor);
    return rotor;
  }
  const a=race(false),b=race(true);
  const dial=regulator(head,alloy(low,'brine'),low);
  dial.seat.rotation.y=Math.PI;dial.seat.position.z=-19.92;dial.seat.scale.setScalar(3.26);
  return (t,open)=>{
    a.rotation.z=.12*t+.27*open;b.rotation.z=-.33*t-.82*open;
    dial.update(t,open);dial.seat.position.z=-19.92-2.18*open;
  };
}

function locks(low){
  const b=casting(low);
  const mesh=b.add;
  const count=low?20:40;
  const light=new T.Color(3.35,1.6,.32);
  mesh(new T.CylinderGeometry(11.8,14,7,count).rotateX(Math.PI*.5).translate(0,0,-3.5),blue);
  b.rim(12.7,.64,-2.4,bronze);
  b.rim(12.3,.31,-.69,nickel);
  b.rim(8.42,.28,.21,bronze);
  b.rim(7.32,.43,.32,blue);
  b.teeth(7.51,.68,1.53,.4,.77,low?16:36,gold,.15);
  b.teeth(4.89,1.17,1.86,.59,.89,8,nickel,.12);
  if(!low){
    b.teeth(12.65,.82,3.64,-1.16,1.66,32,iron,.31);
    for(let i=0;i<16;i++){
      mesh(new T.CylinderGeometry(.48,.58,.79,6).rotateX(Math.PI/2).translate(0,9.74,1.).rotateZ(turn*i/16),bronze);
    }
  }
  mesh(new T.TorusGeometry(9.8,1.05,5,count),0xffbf44);
  mesh(new T.TorusGeometry(5.7,.34,4,count).translate(0,0,1.12),new T.Color(2.55,.37,.053));
  mesh(new T.CylinderGeometry(3.6,4.1,1.3,10).rotateX(Math.PI*.5).translate(0,0,.6),light);
  for(let j=0;j<8;j++){
    const a=j*tau/8;
    mesh(new T.BoxGeometry(3.1,4.2,2.7).translate(0,11.2,.2).rotateZ(a),0x776b62);
    mesh(new T.BoxGeometry(1.2,2.9,.45).translate(0,11.2,1.61).rotateZ(a),light);
  }
  const rig=new T.InstancedMesh(b.geometry(),alloy(low,'brine'),3);
  rig.name='C03 · traction catches';rig.frustumCulled=false;
  return rig;
}

export function buildLeviathan(root,low){
  const kit=buildWorm({dredger:true,compact:low}),parts=locks(low),surge=buildSurge(root,low),iris=throat(kit.bones.C03_Head,low);
  const sleeves=couplers(root,low);
  kit.root.scale.setScalar(ratio);
  finish(kit.mesh.material);
  patina(kit.mesh.material,low,'brine','worm');
  const surf=new T.Mesh(new T.RingGeometry(.976,1,low?56:112),new T.MeshBasicMaterial({
    color:0xffb15a,transparent:true,opacity:.76,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending}));
  surf.rotation.x=-Math.PI*.5;surf.visible=false;
  root.add(kit.root,parts,surf);
  const tmp=new T.Object3D(),vec=new T.Vector3(),axis=new T.Vector3(0,0,1);
  let fallback;
  root.userData.retireLandscape=()=>{kit.mesh.skeleton.dispose();parts.dispose();surge.dispose();};
  return r=>{
    const s=r.route,t=r.time,tow=tension(s,t);
    const frames=r.stage.spine??(fallback=sounderPose(t,tow,fallback));
    const heart=r.units.find(u=>u.id==='c03-core'),opened=!!heart;
    const open=opened?(heart.hp<=0?1:coreExposure(t-s.since)):0;
    const front=s?.surge;
    surf.visible=!!front&&front.radius<318;
    if(surf.visible){
      surf.position.set(front.x,.29,front.z);surf.scale.setScalar(Math.max(3,front.radius));
      surf.material.opacity=front.radius>0?.78:.42+.27*Math.sin(t*11);
    }
    surge.update(r.stage.rift,frames,t,tow);
    kit.root.visible=tow.collapse<1;
    sleeves(frames,t,kit.root.visible);
    if(!kit.root.visible){parts.visible=false;return;}
    poseWorm(kit,frames,{heart:open,petal:open,theta:heartTurn});
    iris(t,open);kit.state.clock.value=t;kit.state.heart.value=open*(1-tow.collapse);
    const core=kit.bones.C03_Core;
    const axisCore=frames[coreNode.index+1].side;
    core.position.x-=axisCore.x*coreNode.r*.71*open;
    core.position.z-=axisCore.z*coreNode.r*.71*open;
    kit.state.nodeGlow.fill(1-tow.collapse);
    let count=0;
    for(let i=1;i<=3;i++){
      const part=r.units.find(u=>u.id==='clasp-'+i);
      if(!part)continue;
      if(part.hp<=0){kit.state.nodeGlow[8+i]=.08;continue;}
      const p=wormAnchor(t,i,tow);
      tmp.position.set(p.x,p.y,p.z);
      tmp.quaternion.setFromUnitVectors(axis,vec.set(p.dir.x,p.dir.y,p.dir.z));
      tmp.rotateZ(t*.21+i);tmp.updateMatrix();
      parts.setMatrixAt(count++,tmp.matrix);
    }
    parts.count=count;parts.visible=count>0;parts.instanceMatrix.needsUpdate=true;
  };
}
