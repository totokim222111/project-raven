import * as T from 'three';
import {prepareCanvas} from './xr-budget.mjs';

export class TrialDisplay{
  constructor(){
    const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=144;
    this.ctx=canvas.getContext('2d');this.map=new T.CanvasTexture(canvas);
    this.map.colorSpace=T.SRGBColorSpace;this.map.generateMipmaps=false;this.map.minFilter=T.LinearFilter;
    this.mesh=new T.Mesh(new T.PlaneGeometry(1.38,.194),new T.MeshBasicMaterial({
      map:this.map,depthWrite:false,depthTest:false,toneMapped:false,fog:false,transparent:true}));
    this.mesh.frustumCulled=false;this.mesh.renderOrder=20000;this.mesh.name='xr-self-test';
    this.mesh.position.set(0,.55,-2);
  }
  update(renderer,camera,c,index,count,remaining,measuring,answer,reentry=false){
    if(this.mesh.parent!==camera)camera.add(this.mesh);
    const key=[c.id,remaining,measuring,answer].join('/');
    if(key===this.key)return;
    this.key=key;const g=this.ctx;
    g.fillStyle='#11262c';g.fillRect(0,0,1024,144);
    g.fillStyle='#eff8f6';g.font='bold 52px system-ui';g.fillText('구성 '+c.id+' · '+c.name,26,63,835);
    g.font='32px system-ui';g.fillStyle='#bfe1d5';
    const prompt=reentry&&remaining<=2?'다시 들어오면 이어집니다':'A 떨림 있음　 B 없음'+(answer?'　✓ '+answer:'');
    g.fillText(prompt+'　 ·　'+(index+1)+' / '+count,26,120);
    g.textAlign='right';g.fillText(remaining+'초',998,61);g.textAlign='left';
    if(measuring){g.beginPath();g.arc(980,108,9,0,Math.PI*2);g.fill();}
    this.map.needsUpdate=true;prepareCanvas(renderer,this.map);
  }
  dispose(){this.mesh.removeFromParent();this.map.dispose();this.mesh.material.dispose();this.mesh.geometry.dispose();}
}
