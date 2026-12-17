import * as T from 'three';
import {prepareCanvas} from './xr-budget.mjs';

// A small head-relative display. Only created when diagnostics are enabled.
export class FrameMeter{
  constructor(){
    const canvas=document.createElement('canvas');canvas.width=512;canvas.height=76;
    this.ctx=canvas.getContext('2d',{alpha:false});
    this.map=new T.CanvasTexture(canvas);this.map.colorSpace=T.SRGBColorSpace;
    this.map.generateMipmaps=false;this.map.minFilter=T.LinearFilter;
    this.mesh=new T.Mesh(new T.PlaneGeometry(.62,.092),new T.MeshBasicMaterial({
      map:this.map,toneMapped:false,fog:false,transparent:true,depthTest:false,depthWrite:false}));
    this.mesh.name='xr-frame-meter';this.mesh.frustumCulled=false;this.mesh.renderOrder=10001;this.mesh.position.set(0,.52,-1.4);
    this.seconds=this.frames=0;
  }
  update(r,camera,scene,dt,noMSAA,gpu){
    if(!camera.parent)scene.add(camera);
    if(this.mesh.parent!==camera)camera.add(this.mesh);
    const session=r.xr.getSession();
    if(this.session!==session){this.session=session;this.seconds=this.frames=0;this.ready=false;}
    if(dt>0){this.seconds+=dt;this.frames++;}
    if(this.ready&&this.seconds<1)return;
    const c=this.ctx,ms=this.frames?1000*this.seconds/this.frames:0;
    const summary=r.userDataXRHealthSummary;
    c.fillStyle='#142529';c.fillRect(0,0,512,76);c.fillStyle='#c6f4df';c.font='600 26px system-ui';
    const layer=r.xr.getBaseLayer();
    const antialias=layer&&('textureWidth' in layer?r.getRenderTarget()?.samples>0:layer.antialias);
    const aa=noMSAA?(antialias?' · AA 켜짐':' · AA 꺼짐'):'';
    const gpuTime=gpu.samples?' · GPU '+gpu.ms.toFixed(1):'';
    c.fillText((summary?.code??'측정 중')+' · '+ms.toFixed(1)+' ms'+gpuTime+aa,12,31,488);
    if(summary){
      c.font='500 22px system-ui';
      c.fillText('최대 '+summary.intervalMs.toFixed(1)+' · 지연 '+summary.delayed+' · 포즈 '+summary.staleLeft+'/'+summary.staleRight+
        ' · 제출 '+summary.renders+' · 드로 차 '+summary.drawDelta,12,62,488);
    }
    this.map.needsUpdate=true;prepareCanvas(r,this.map);
    this.frames=this.seconds=0;this.ready=true;
  }
}
