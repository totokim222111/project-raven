import {StationPointers} from './hangar-stations.mjs';
import * as T from 'three';
const texW=960,texH=872,physicalW=1.65,physicalH=1.5;
const v=new T.Vector3(),q=new T.Quaternion(),local=new T.Vector3();
function wrap(g,text,x,y,width,step,maxLines){
 let line='',n=0;for(const word of String(text||'').split(/\s+/)){if(line&&g.measureText(line+' '+word).width>width){
   g.fillText(line,x,y+n*step);n++;line='';if(n>=maxLines)return n;}
   line+=line?' '+word:word;}if(line&&n<maxLines){g.fillText(line,x,y+n*step);n++;}return n;
}
export class Panels{
 constructor(view,onAction,onWalk){
   this.view=view;this.onAction=onAction;this.onWalk=onWalk;this.data=null;this.hover=-1;this.hold=null;this.active=true;this.pad=null;
   this.canvas=document.createElement('canvas');this.canvas.width=texW;this.canvas.height=texH;
   this.g=this.canvas.getContext('2d');this.texture=new T.CanvasTexture(this.canvas);this.texture.colorSpace=T.SRGBColorSpace;
   this.texture.minFilter=T.LinearFilter;this.texture.generateMipmaps=false;
   this.board=new T.Mesh(new T.PlaneGeometry(physicalW,physicalH),new T.MeshBasicMaterial({map:this.texture,transparent:true,toneMapped:false,side:T.DoubleSide}));
   this.board.renderOrder=30;this.board.visible=false;view.scene.add(this.board);this.ray=new T.Raycaster();this.ray.far=16;
   this.stations=new StationPointers(view);this.hands=[];
   for(let i=0;i<2;i++){
     const controller=view.renderer.xr.getController(i);view.rig.add(controller);
     const hand=view.renderer.xr.getHand(i);view.rig.add(hand);
     const geo=new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3(0,0,-1)]);
     const ray=new T.Line(geo,new T.LineBasicMaterial({color:0x98e3d0,transparent:true,opacity:.75,depthTest:false}));
     const dot=new T.Mesh(new T.SphereGeometry(.011,8,6),new T.MeshBasicMaterial({color:0xffce87,depthTest:false}));
     ray.renderOrder=31;dot.renderOrder=32;controller.add(ray,dot);
     const h={controller,hand,ray,dot,source:null,armed:null,touched:false};this.hands.push(h);
     controller.addEventListener('connected',e=>h.source=e.data);controller.addEventListener('disconnected',()=>{h.source=null;h.armed=null;});
     controller.addEventListener('selectstart',()=>{if(!this.active){if(this.stations.wristHit(h))onAction('wrist');return;}if(!this.data)return;const hit=this.hit(h);h.armed=hit?{...hit,time:performance.now(),revision:this.revision}:null;});
     controller.addEventListener('selectend',()=>{if(!this.active||!h.armed)return;const a=h.armed;h.armed=null;
       if(a.revision!==this.revision)return;const match=this.hit(h);if(!match||match.index!==a.index)return;
       if(a.index===-2||a.index===-3){onWalk(match.point,match.station);return;}if(a.index===-4){onAction(match.action);return;}
       const item=this.data?.actions[a.index];if(item&&!item.disabled&&(!item.hold||performance.now()-a.time>=560)){this.pulse(h);onAction(item.id);}
     });
   }
 }
 pulse(h){h.source?.gamepad?.hapticActuators?.[0]?.pulse?.(.25,48)?.catch?.(()=>{});}
 transmit(row){
   if(this.row===row)return;this.row=row;
   document.getElementById('hangar-radio').textContent=row?row.speaker+'  ·  '+row.text:'';this.draw();
 }
 set(data){
   this.data=data;this.revision=(this.revision||0)+1;this.hover=-1;this.hold=null;this.draw();
   const qid=id=>document.getElementById(id);qid('eyebrow').textContent=data.eyebrow||'';qid('heading').textContent=data.title;
   qid('copy').textContent=data.copy||'';qid('lines').textContent=(data.lines||[]).join('\n');const list=qid('actions');list.replaceChildren();
   let n=0;for(const item of data.actions){const b=document.createElement('button');b.type='button';b.dataset.action=item.id;
     b.disabled=!!item.disabled;if(!n++&&item.primary!==false)b.className='prime';
     const t=document.createElement('span');t.textContent=item.label;b.append(t);
     if(item.swatch){const i=document.createElement('i');i.style.backgroundColor=item.swatch;b.append(i);}
     if(item.detail){const d=document.createElement('small');d.textContent=item.detail;b.append(d);}
     b.onclick=()=>this.onAction(item.id);list.append(b);}
 }
 show(flag){this.active=flag;this.board.visible=flag&&this.view.renderer.xr.isPresenting;this.hover=-1;}
 place(){
   const rig=this.view.rig,head=this.view.headBase||v.set(0,1.6,0);
   this.board.position.copy(head);rig.localToWorld(this.board.position);
   const facing=this.view.seat.getWorldQuaternion(q),dir=new T.Vector3(0,0,-1).applyQuaternion(facing),right=new T.Vector3(1,0,0).applyQuaternion(facing);
   this.board.position.addScaledVector(dir,2.05).addScaledVector(right,this.view.mode==='hangar'?.37:0);
   this.board.quaternion.copy(facing);this.board.updateMatrixWorld(true);
 }
 hit(h){
   if(!this.board.visible||!h.source)return null;
   const origin=h.controller.getWorldPosition(new T.Vector3()),dir=new T.Vector3(0,0,-1).applyQuaternion(h.controller.getWorldQuaternion(q));
   this.ray.set(origin,dir);const hit=this.ray.intersectObject(this.board,false)[0];
   if(hit){const py=(1-hit.uv.y)*texH,px=hit.uv.x*texW,index=this.rects?.findIndex(r=>px>=r.x&&px<=r.x+r.w&&py>=r.y&&py<=r.y+r.h)??-1;
     return {index,distance:hit.distance,point:hit.point};}
   const station=this.stations.get(this.ray);if(station)return station;
   if(this.view.mode==='hangar'&&dir.y<-.14){
     const d=(.08-origin.y)/dir.y;if(d>0&&d<12){const p=origin.clone().addScaledVector(dir,d);
       if(Math.abs(p.x)<13&&Math.abs(p.z)<12&&Math.hypot(p.x,p.z)>3.6)return {index:-2,distance:d,point:p};}
   }
   return null;
 }
 touch(h){
   const tip=h.hand.joints?.['index-finger-tip'];if(!h.source?.hand||!tip?.visible)return;
   const pt=tip.getWorldPosition(v);local.copy(pt);this.board.worldToLocal(local);
   const px=(local.x/physicalW+.5)*texW,py=(.5-local.y/physicalH)*texH;
   const ix=this.rects.findIndex(r=>px>=r.x&&px<=r.x+r.w&&py>=r.y&&py<=r.y+r.h);
   if(ix>=0&&local.z>-.035&&local.z<.018){
     if(!h.touched){h.touched={ix,start:performance.now(),used:false};}
     const a=this.data.actions[ix];if(!a.disabled&&!h.touched.used&&h.touched.ix===ix&&(!a.hold||performance.now()-h.touched.start>=600)){
       h.touched.used=true;this.onAction(a.id);}
   }else h.touched=false;
 }
 update(){
   this.stations.update(this.hands,this.activePage);const show=this.active&&this.view.renderer.xr.isPresenting;this.board.visible=show;
   let hover=-1,hold=null;
   for(const hand of this.hands){hand.ray.visible=hand.dot.visible=show&&!!hand.source&&!hand.source.hand;
     if(!show)continue;const hit=this.hit(hand);hand.ray.scale.z=hit?.distance??2.5;hand.dot.position.z=-hand.ray.scale.z;
     if(hit?.index>=0)hover=hit.index;
     if(hand.armed&&hand.armed.index>=0&&this.data.actions[hand.armed.index]?.hold)hold=Math.floor(Math.min(1,(performance.now()-hand.armed.time)/600)*12);
     this.touch(hand);
   }
   if(hover!==this.hover||hold!==this.hold){this.hover=hover;this.hold=hold;this.draw();}
 }
 draw(){
   const d=this.data;if(!d)return;const g=this.g;g.clearRect(0,0,texW,texH);
   g.fillStyle='rgba(16,31,35,.97)';g.fillRect(0,0,texW,texH);g.fillStyle='#ca9f68';g.fillRect(0,0,6,texH);
   g.fillStyle='#e4b778';g.font='bold 25px BayType, sans-serif';g.fillText(d.eyebrow||'',38,48);
   g.font='bold 48px "Malgun Gothic",sans-serif';g.fillStyle='#ecf3ed';wrap(g,d.title,38,109,881,53,1);
   g.font='25px "Malgun Gothic",sans-serif';g.fillStyle='#c1d1cc';const lines=wrap(g,d.copy,40,157,880,34,3);
   let bottom=162+lines*32;g.font='22px "Malgun Gothic",sans-serif';g.fillStyle='#aac7bd';
   for(const l of (d.lines||[]).slice(0,3)){g.fillText(l.slice(0,66),40,bottom+19);bottom+=28;}
   const top=Math.min(345,Math.max(203,bottom+22)),step=Math.min(83,(texH-top-24)/Math.max(1,d.actions.length));this.rects=[];
   d.actions.forEach((a,i)=>{
     const y=top+i*step,row={x:38,y,w:884,h:step-6};this.rects.push(row);
     g.fillStyle=a.disabled?'#273333':i===this.hover?'#526864':i===0?'#ac8e63':'#293d40';g.fillRect(row.x,y,row.w,row.h);
     g.fillStyle=a.disabled?'#98aaa2':i===0&&i!==this.hover?'#112328':'#e3eee9';g.font='bold 26px "Malgun Gothic",sans-serif';g.fillText(a.label,54,y+row.h*.63);
     if(a.detail){g.font='20px "Malgun Gothic",sans-serif';g.textAlign='right';g.fillText(a.detail,901,y+row.h*.63);g.textAlign='left';}
     if(a.swatch){g.fillStyle=a.swatch;g.fillRect(840,y+9,60,row.h-18);}
     if(this.hold!==null&&i===this.hover){g.fillStyle='#ffe2a4';g.fillRect(38,y+row.h-5,884*this.hold/12,5);}
   });if(this.row&&this.view.mode==='hangar'){g.fillStyle='#9de6d8';g.font='18px "Malgun Gothic",sans-serif';wrap(g,this.row.speaker+'  ·  '+this.row.text,38,texH-9,881,22,1);}this.texture.needsUpdate=true;
 }
}
