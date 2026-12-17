// Convert both tracked controller rays with this frame's actual seat transform.
// The display hit plate follows the same actuator as the mesh and contact.
import * as T from 'three';
const colors={off:'#bbc7ce',armed:'#fff5dd',locked:'#eab160'};
const core=new T.Vector3(),gaze=new T.Vector3(),dir=new T.Vector3(),controller=new T.Matrix4(),origin=new T.Vector3(),to=new T.Vector3(),axis=new T.Vector3();
function ray(o,d,point){
  to.subVectors(point,o);const travel=to.dot(d);
  return travel>0?Math.sqrt(Math.max(0,to.lengthSq()-travel*travel)):Infinity;
}
function projector(root,spare){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=192;
  const c=canvas.getContext('2d'),map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.minFilter=T.LinearFilter;map.generateMipmaps=false;
  const m=new T.SpriteMaterial({map,depthTest:true,transparent:true,depthWrite:false,toneMapped:false,fog:false});
  const sprite=new T.Sprite(m);sprite.renderOrder=15;root.add(sprite);sprite.visible=false;
  sprite.name=spare?'retrieval-tag':'station-tag';
  let key;
  return (site,a,spec,device,read,meters)=>{
    sprite.visible=!!site;
    if(!site)return;
    const linked=spec?.linked,focus=!!spec;
    const fraction=linked?Math.min(1,read/(site.seconds??.48)):0;
    const range=Math.hypot(site.x-a.x,site.z-a.z);
    if(!focus&&(!spare||range>26)){sprite.visible=false;return;}
    const board=linked?site.verb:(spare?(site.short??'인수증'):site.name);
    const grip=spec?.hand==='left'?'왼손 트리거 길게':spec?.hand==='right'?'오른손 트리거 길게':'X 또는 오른쪽 트리거 길게';
    const prompt=linked?(device==='xr'?grip:device==='pad'?(spec.access??'Y')+' 길게':device==='touch'?'스캔 길게':(spec.control??'G')+' 또는 좌클릭 길게'):focus?'조작부를 조준':meters+' m';
    const code=board+prompt+Math.round(fraction*32);
    const w=Math.min(5.94,Math.max(3.25,range*(device==='xr'?.488:.422)));
    const ratio=site.carrier?Math.min(.21,1.48/Math.max(.01,range)):0;
    const rise=site.carrier?Math.min(2.672,range*.274):Math.min(3.01,1.724+range*.216);
    sprite.position.set(site.x+(a.x-site.x)*ratio,site.y+rise,site.z+(a.z-site.z)*ratio);
    const scale=w*(1-ratio);sprite.scale.set(scale,scale*.375,1);
    if(code===key)return;key=code;
    c.clearRect(0,0,512,192);
    c.fillStyle='#0b121ce8';c.fillRect(12,4,488,151);
    c.fillStyle=linked?colors.locked:colors.off;
    c.fillRect(12,4,7,151);
    c.textAlign='center';c.textBaseline='middle';
    c.font='600 56px "Raven KR","Malgun Gothic",sans-serif';
    c.fillStyle=colors.armed;c.fillText(board,256,53,451);
    c.font='500 40px "Raven KR","Malgun Gothic",sans-serif';
    c.fillStyle=linked?'#ffd59a':'#b8c9cf';c.fillText(prompt,256,115,447);
    c.beginPath();c.moveTo(238,166);c.lineTo(274,166);c.lineTo(256,189);c.closePath();c.fill();
    if(fraction>0){c.fillStyle='#f99e43';c.fillRect(12,149,488*fraction,8);}
    map.needsUpdate=true;
  };
}
export function inspectAt(root,plan){
  const label=projector(root,false),bonus=projector(root,true);
  const dash=new T.Mesh(new T.CylinderGeometry(.007,.004,1,6),new T.MeshBasicMaterial({color:0xffb859,fog:false,transparent:true,opacity:.89,depthWrite:false}));
  dash.renderOrder=11;dash.name='contact-ray';dash.visible=false;root.add(dash);
  const dot=new T.Mesh(new T.SphereGeometry(1,10,6),new T.MeshBasicMaterial({color:0xfff3c9,fog:false}));
  root.add(dot);dot.name='contact-hit';dot.visible=false;
  const up=new T.Vector3(0,1,0),end=new T.Vector3(),sourcePos=new T.Vector3();
  return (run,view)=>{
    const s=run.route,stage=run.stage,xr=view?.renderer.xr,vr=!!xr?.isPresenting;
    run.receiver=null;run.trackedGaze=vr;dash.visible=dot.visible=false;
    const hit=!run.combatComplete&&stage.mission.inspection?.(run);
    if(view&&hit){
      const o=hit.site,q=o.yaw??0;
      core.set(o.x+.96*Math.sin(q),o.y+.23,o.z+.96*Math.cos(q));
      let pick=null;
      if(vr){
        const frame=xr.getFrame(),space=xr.getReferenceSpace();
        let best=Infinity;
        for(const source of xr.getSession()?.inputSources??[]){
          const pose=frame&&space&&source.targetRaySpace?frame.getPose(source.targetRaySpace,space):null;
          if(!pose)continue;
          controller.fromArray(pose.transform.matrix).premultiply(view.rig.matrixWorld);
          origin.setFromMatrixPosition(controller);dir.set(0,0,-1).transformDirection(controller);
          const dist=ray(origin,dir,core);
          const held=source.gamepad?.buttons?.[0]?.pressed;
          // A valid ray with the trigger down wins over a closer idle hand.
          const score=dist-(held?4:0);
          if(dist>1.95||score>=best)continue;
          best=score;pick=source.handedness;
          dot.visible=false;
          sourcePos.copy(origin);axis.copy(dir);end.copy(core);
          if(dist<1.26){
            end.copy(origin).addScaledVector(dir,core.distanceTo(origin)-.12);
            dot.visible=true;dot.position.copy(end);dot.scale.setScalar(.024+.009*hit.d);
          }
        }
        if(pick){
          dash.visible=true;axis.subVectors(end,sourcePos);
          dash.scale.y=axis.length();dash.position.copy(sourcePos).lerp(end,.5);
          dash.quaternion.setFromUnitVectors(up,axis.normalize());
        }
      }
      const eye=vr&&xr.getCamera().cameras.length?xr.getCamera().cameras[0]:view.camera;
      // XR eye cameras have no parent. Calling getWorldPosition on one would
      // reset its rig-relative transform just before the stereo submission.
      gaze.setFromMatrixPosition(eye.matrixWorld);
      dir.set(0,0,-1).transformDirection(eye.matrixWorld);
      if(!pick&&ray(gaze,dir,core)<(vr?2.11:2.54))pick='sight';
      if(pick)run.receiver={id:o.id,stamp:run.time,hand:pick};
    }
    const focus=run.combatComplete?null:stage.mission.inspection?.(run);
    const device=vr?'xr':view?.stationInput?.device??(navigator.maxTouchPoints?'touch':'keyboard');
    if(focus){focus.control=view?.stationInput?.control;focus.access=view?.stationInput?.cap;}
    label(focus&&focus.site!==plan.optional?focus.site:null,run.actor,focus,device,s.read);
    const opt=plan.optional;
    if(opt)bonus(s.log.receipt||s.step?.kind==='flight'||s.step?.kind==='wait'||s.step?.kind==='service'&&focus?.site!==opt||run.combatComplete?null:opt,run.actor,focus?.site===opt?focus:null,device,s.read,
      Math.round(3*Math.hypot(run.actor.x-opt.x,run.actor.z-opt.z)));
  };
}
