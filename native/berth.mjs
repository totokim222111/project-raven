import * as T from 'three';
import {GLTFLoader} from '../vendor/three-addons/loaders/GLTFLoader.js';
import {berthSteel} from './hall-headset.mjs';

// One immutable geometry set per tier. Animation uniforms belong to the bay, not the cache.
const kits=new Map();
const mobile=()=>/Android|Mobile|Quest|OculusBrowser/i.test(globalThis.navigator?.userAgent??'');
function load(compact){
  if(!kits.has(compact)){
    const job=new GLTFLoader().loadAsync('./assets/flight/berth'+(compact?'-mobile':'')+'.glb').then(doc=>{
      const parts={};
      doc.scene.traverse(o=>{if(o.isMesh){parts[o.name]=o.geometry;o.material.dispose();}});
      for(const key of ['GALLERY','SHUTTER','APRON','WHARF'])if(!parts[key]?.attributes.color)throw Error('missing berth component '+key);
      return {parts};
    });
    kits.set(compact,job);job.catch(()=>kits.delete(compact));
  }
  return kits.get(compact);
}
export function fitBerth(stage,runway,room){
  const compact=mobile(),copy=new T.Group();copy.name='Berth 09';stage.add(copy);
  let loaded=false,disposed=false,steel,lamps,fenders;
  // The door and the sky behind it belong to the hall: they light its floor as much as the berth.
  const inputs={...room.uniforms,lamp:{value:0}};
  const leaf=[],outdoor=[];
  // The working door positions and deck coordinate system are shared by both tiers.
  const ready=load(compact).then(({parts})=>{
    if(disposed)return;
    steel=berthSteel(inputs);
    const put=(name,parent=copy)=>{
      const node=new T.Mesh(parts[name],steel);node.name='berth-'+name;parent.add(node);return node;
    };
    put('GALLERY');
    for(const sign of [-1,1]){
      const node=put('SHUTTER');node.scale.x=sign;leaf.push(node);
    }
    for(const k of ['APRON','WHARF'])outdoor.push(put(k));
    // Round lens diffusion, a single draw across all of the approaches.
    const pos=[],radiance=[],radius=[];
    const lens=(x,y,z,c,r)=>{pos.push(x,y,z);radiance.push(...c);radius.push(r);};
    for(const s of [-1,1]){
      for(let j=0;j<3;j++)lens(s*3.79,2.84,-6.55-2.42*j,[.44,.64,.76],1.05);
      for(let j=0;j<4;j++)lens(s*2.68,4.32,-9.39-2.42*j,[.56,.78,.92],.72);
      for(let j=0;j<7;j++)lens(s*4.78,.47,-18.18-2.065*j,[1,.49,.10],.54);
      for(let j=0;j<3;j++)lens(s*5.10,2.03,-19.58-4.7*j,[.53,.89,1],.67);
      lens(s*3.74,4.97,-16.87,[1,.06,.019],1.3);
    }
    // Rubber pile fenders on the water side of the two near caissons.
    // The offsets follow the bevels in WHARF. One batch and the existing
    // glare field, with the bronze collars at the working water line.
    if(!compact){
      const bank=[[-10.50,-57,-1],[17.50,-81,1]];
      const rows=[[-2.10,8.68,.47,0x192328],[2.28,.24,.51,0xb2783a],
        [1.82,.42,.5,0xc4b28c],[.84,.42,.5,0x91673c],[-2.06,.29,.5,0x485559]];
      fenders=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,12),
        new T.MeshStandardMaterial({color:0xe3e8e6,metalness:.28,roughness:.59}),bank.length*4*rows.length);
      let k=0;
      const mat=new T.Matrix4();
      for(const [wall,z,side] of bank)for(const offset of [-7.2,-2.4,2.4,7.2]){
        const x=wall-.28*side;
        for(const [h,length,r,color] of rows){
          fenders.setMatrixAt(k,mat.makeScale(r,length,r).setPosition(x,h,z+offset));
          fenders.setColorAt(k++,new T.Color(color));
        }
        lens(x-.43*side,2.22,z+offset,[1,.47,.14],1.7);
      }
      fenders.name='Berth 09 · impact piles';copy.add(fenders);outdoor.push(fenders);
    }
    const g=new T.BufferGeometry();
    for(const [k,data,size] of [['position',pos,3],['tint',radiance,3],['span',radius,1]])g.setAttribute(k,new T.Float32BufferAttribute(data,size));
    lamps=new T.Points(g,new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      uniforms:inputs,toneMapped:false,vertexShader:`
      attribute vec3 tint;attribute float span;varying vec3 C;uniform float lamp;
      void main(){vec4 p=modelViewMatrix*vec4(position,1.);C=tint*(tint.g<.1?lamp:.36);
       gl_Position=projectionMatrix*p;gl_PointSize=clamp(span*620./max(.1,-p.z),2.,152.);}`,
      fragmentShader:`varying vec3 C;void main(){vec2 d=gl_PointCoord-.5;float r=length(d);
      gl_FragColor=vec4(C,(exp(-r*10.)+.31*exp(-abs(d.y)*85.-abs(d.x)*8.))*(1.-smoothstep(.38,.50,r)));}`}));
    copy.add(lamps);loaded=true;
  }).catch(e=>{if(!disposed)console.warn('Berth 09',e.message);});
  return {ready,update(p,active){
    const show=loaded&&!!active&&!active.pod;
    copy.visible=show;
    if(runway.berthLit)runway.berthLit.value=show?1:0;
    for(const d of runway.doors)d.visible=!show;
    inputs.gate.value=show?p.door??0:0;
    if(!show)return;
    const palette=runway.sky.palette;
    if(palette){
      inputs.sun.value.copy(palette.sun);inputs.direction.value.copy(palette.sunDir);
      inputs.haze.value.copy(palette.haze);inputs.zenith.value.copy(palette.zenith);
    }
    inputs.lamp.value=p.lamp??0;
    for(let i=0;i<2;i++)leaf[i].position.copy(runway.doors[i].position);
    runway.exterior.visible=false;
    for(const n of outdoor)n.visible=p.door>0;
    lamps.visible=!!p.seated||p.orbit!=null;
  },dispose(){
    if(fenders){fenders.geometry.dispose();fenders.material.dispose();fenders.dispose();}
    disposed=true;copy.removeFromParent();steel?.dispose();lamps?.geometry.dispose();lamps?.material.dispose();
  }};
}
