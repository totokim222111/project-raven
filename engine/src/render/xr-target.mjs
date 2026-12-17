import * as T from 'three';
import {contactGlyph,glyphSize,onTarget} from '../ui/target-sight.mjs';
import {visorDepth} from '../ui/visor-layout.mjs';

function edgeChevron(){
  const c=document.createElement('canvas');c.width=c.height=96;
  const g=c.getContext('2d');g.lineJoin='round';g.lineCap='round';
  for(const [width,color] of [[12,'#35141b'],[6,'#ff7164']]){
    g.beginPath();g.moveTo(29,22);g.lineTo(64,48);g.lineTo(29,74);
    g.strokeStyle=color;g.lineWidth=width;g.stroke();
  }
  return c;
}

export class XrTarget{
  constructor(scene,combiner){
    this.materials=new Map();this.combiner=combiner;
    this.mesh=new T.Mesh(new T.PlaneGeometry(1,1),null);
    this.mesh.name='cockpit-optical-target';this.mesh.visible=false;this.mesh.renderOrder=901;
    this.mesh.frustumCulled=false;scene.add(this.mesh);
    this.inverse=new T.Quaternion();this.screen=new T.Vector3();
  }
  materialFor(state){
    if(!this.materials.has(state)){
      const texture=new T.CanvasTexture(state==='edge'?edgeChevron():contactGlyph(state));texture.colorSpace=T.SRGBColorSpace;
      texture.minFilter=T.LinearMipmapLinearFilter;texture.anisotropy=2;
      this.materials.set(state,this.combiner.inscription(texture));
    }
    return this.materials.get(state);
  }
  update(state,body,indicateEdge=false){
    const mesh=this.mesh,glass=this.combiner.windshield;
    mesh.visible=!!body&&onTarget(state);
    if(!mesh.visible)return;
    mesh.position.set(body.x,body.y+body.center,body.z);
    this.inverse.copy(glass.quaternion).invert();
    const p=this.screen.copy(mesh.position).sub(glass.position).applyQuaternion(this.inverse);
    const depth=visorDepth-p.z,width=glass.scale.x,margin=glyphSize/800*.42;
    if(depth<.5||Math.abs(p.x*visorDepth/depth/width)>.5-margin||
       Math.abs(p.y*visorDepth/depth/width)>.3125-margin){
      if(!indicateEdge){mesh.visible=false;return;}
      let x=p.x,y=p.y;
      if(Math.abs(x)+Math.abs(y)<.001){x=this.lastSide||1;y=0;}
      if(Math.abs(x)>.01)this.lastSide=Math.sign(x);
      const edge=1/Math.max(Math.abs(x)/(.44*width),Math.abs(y)/(.25*width));
      mesh.position.set(x*edge,y*edge,0).applyQuaternion(glass.quaternion).add(glass.position);
      mesh.quaternion.copy(glass.quaternion);mesh.rotateZ(Math.atan2(y,x));
      mesh.material=this.materialFor('edge');mesh.scale.setScalar(width*.068);
      return;
    }
    mesh.material=this.materialFor(state);
    mesh.quaternion.copy(glass.quaternion);
    mesh.scale.setScalar(depth*glyphSize/800*width/visorDepth);
  }
}

