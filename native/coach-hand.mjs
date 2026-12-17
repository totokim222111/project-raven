// ONB-2. A small glass plate above the controller in the hand a tutorial step uses, with the
// Quest outline and that control lit in amber. It follows the grip pose; its heading is the
// aligned XR front (never the head yaw), tilted up toward the seated eyes. One mesh, one draw
// call while shown; the canvas repaints only when the lit control changes.
// ONB-2b: the plate sits 4 cm toward the body (it was clipped at the eye edge and by the canopy
// hinge), triggers and grips are filled rather than outlined, and a step that also needs the other
// hand shows that hand small beside the main outline.
import * as T from 'three';
import {drawInteractionIcon,questAnchors} from '../ui/interaction-icon.mjs';
import {frontYaw} from '../render/xr-front.mjs';

const W=320,H=176,inward=.04,lift=.075,amber='#F59E0B';

function litControl(c,spec,x,y,scale,alpha=1){
  if(spec.control!=='trigger'&&spec.control!=='grip')return;
  const [ax,ay]=questAnchors(spec.hand)[spec.control];
  c.save();c.translate(x,y);c.scale(scale,scale);c.globalAlpha=alpha;
  c.fillStyle=amber;c.shadowColor=amber;c.shadowBlur=4;
  c.beginPath();
  if(spec.control==='trigger')c.ellipse(ax,ay+1,4.4,5.6,spec.hand==='left'?.35:-.35,0,2*Math.PI);
  else c.ellipse(ax,ay,3.6,5.8,spec.hand==='left'?-.55:.55,0,2*Math.PI);
  c.fill();c.restore();
}

export class CoachHand{
  constructor(view){
    this.view=view;
    const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
    this.canvas=canvas;this.ctx=canvas.getContext('2d');
    this.texture=new T.CanvasTexture(canvas);this.texture.colorSpace=T.SRGBColorSpace;
    this.texture.generateMipmaps=false;this.texture.minFilter=T.LinearFilter;
    this.mesh=new T.Mesh(new T.PlaneGeometry(.125,.125*H/W),new T.MeshBasicMaterial({map:this.texture,transparent:true,
      depthTest:true,depthWrite:false,toneMapped:false,fog:false}));
    this.mesh.name='coach-hand';this.mesh.visible=false;this.mesh.renderOrder=905;this.mesh.rotation.order='YXZ';
    view.rig.add(this.mesh);view.canvasPanels?.push(this.mesh);
    this.key=null;
  }
  // `spec` is {hand, control, click, assist?} or null. Returns whether the plate is shown this frame.
  update(spec){
    const xr=this.view.renderer.xr;
    if(!spec||!xr.isPresenting){this.mesh.visible=false;return false;}
    const frame=xr.getFrame(),space=xr.getReferenceSpace(),session=xr.getSession();
    const source=[...(session?.inputSources??[])].find(s=>s.handedness===spec.hand&&s.gripSpace);
    const pose=source&&frame?.getPose(source.gripSpace,space);
    if(!pose){this.mesh.visible=false;return false;}
    const p=pose.transform.position,yaw=frontYaw(xr),side=spec.hand==='left'?1:-1;
    // Toward the body along the aligned front's right axis.
    this.mesh.position.set(p.x+Math.cos(yaw)*inward*side,p.y+lift,p.z-Math.sin(yaw)*inward*side);
    this.mesh.rotation.set(-.6,yaw,0);
    const key=[spec.hand,spec.control,spec.click,spec.assist?.hand,spec.assist?.control].join('/');
    if(key!==this.key){
      const c=this.ctx;c.clearRect(0,0,W,H);
      c.fillStyle='rgba(6,20,26,.30)';c.beginPath();c.roundRect(4,4,W-8,H-8,14);c.fill();
      c.strokeStyle='rgba(133,216,211,.55)';c.lineWidth=2;c.stroke();
      const main={device:'xr',hand:spec.hand,control:spec.control,click:spec.click,showMenu:true};
      if(spec.assist){
        // Main hand large on its own side, the other hand small on the other side.
        const scale=2.25,mx=spec.hand==='left'?10:W-10-80*scale,my=(H-55*scale)/2-2;
        drawInteractionIcon(c,main,mx,my,scale,0,true,false);litControl(c,main,mx,my,scale);
        const a={device:'xr',hand:spec.assist.hand,control:spec.assist.control},s=1.25;
        const ax=spec.hand==='left'?W-14-80*s:14,ay=H-22-55*s;
        c.save();c.globalAlpha=.82;drawInteractionIcon(c,a,ax,ay,s,0,true,false);c.restore();litControl(c,a,ax,ay,s,.82);
        c.save();c.strokeStyle='rgba(133,216,211,.5)';c.setLineDash([5,5]);c.lineWidth=1.5;
        c.beginPath();c.moveTo(W/2+side*-8,24);c.lineTo(W/2+side*-8,H-24);c.stroke();c.restore();
      }else{
        const scale=2.6,mx=(W-80*scale)/2,my=(H-55*scale)/2-4;
        drawInteractionIcon(c,main,mx,my,scale,0,true,false);litControl(c,main,mx,my,scale);
      }
      this.texture.needsUpdate=true;this.key=key;
    }
    this.mesh.visible=true;return true;
  }
  hide(){this.mesh.visible=false;}
}
