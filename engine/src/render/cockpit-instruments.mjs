import * as T from 'three';
import {flightPage,paintFlightPage,startupPage} from '../ui/pressure-panel.mjs';
import {terms} from '../ui/control-terms.mjs';
import {desk,mountInstrument,ravenDesk} from './cockpit-interior.mjs';
import {staggerRatio} from '../engine/combat.mjs';
import {drawInteractionIcon,interactionIcon} from '../ui/interaction-icon.mjs';
import {frontEpoch,frontPlacement,frontYaw} from './xr-front.mjs';

const menuOffset=new T.Vector3(0,-.045,-1.29);

function screen(width,height,w,h){
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.minFilter=T.LinearMipmapLinearFilter;tex.anisotropy=4;
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex,toneMapped:false,transparent:true,depthTest:false,depthWrite:false,fog:false}));
  mesh.visible=false;return {mesh,tex,canvas,ctx:canvas.getContext('2d',{alpha:false})};
}
const menuHeight=640;
const drawText=(c,text,x,y,size,tint='#e8f3ec',width=1050,bold=false)=>{
  c.fillStyle=tint;c.font=(bold?'700 ':'500 ')+size+'px system-ui,sans-serif';c.fillText(text,x,y,width);
};
export class CockpitInstruments{
  constructor(cabin){
    this.raven=Boolean(cabin.userData.hull.userData.canopy);
    const socket=this.raven?ravenDesk:desk;
    Object.assign(this,screen(this.raven?528:1056,this.raven?238:476,socket.w,socket.h));
    if(this.raven){
      this.tex.generateMipmaps=false;this.tex.minFilter=T.LinearFilter;this.tex.anisotropy=1;
      this.mesh.material.transparent=false;
    }this.mesh.name='cockpit-instruments';mountInstrument(this.mesh,socket);this.mesh.renderOrder=910;cabin.add(this.mesh);
    // The menu plate is 1.21 m wide; 640 px tall leaves the pause list room for 1.3x line spacing at E-07 size.
    this.menu=screen(960,menuHeight,1.21,1.21*menuHeight/960);this.menu.mesh.name='cockpit-menu';cabin.add(this.menu.mesh);
    this.menu.mesh.renderOrder=920;
    this.menu.tex.generateMipmaps=false;this.menu.tex.minFilter=T.LinearFilter;this.menu.tex.anisotropy=1;
    // A campaign controls guide replaces the menu plate while its page is open. Same anchor, same depth rules.
    this.guide=screen(1024,592,1.21*1.15,1.21*1.15*592/1024);this.guide.mesh.name='cockpit-guide';cabin.add(this.guide.mesh);
    this.guide.mesh.renderOrder=920;
    this.guide.tex.generateMipmaps=false;this.guide.tex.minFilter=T.LinearFilter;this.guide.tex.anisotropy=1;this.guideKey=null;
    this.cabin=cabin;this.point=new T.Vector3();this.eye=new T.Vector3();this.direction=new T.Vector3();
    this.rotation=new T.Quaternion();this.other=new T.Quaternion();this.key=null;this.next=0;
  }
  leave(){this.menu.mesh.visible=this.guide.mesh.visible=this.mesh.visible=false;this.menuAnchorPending=false;this.key=this.guideKey=null;this.next=0;}
  reanchorMenu(){this.menu.mesh.visible=this.guide.mesh.visible=false;this.menuAnchorPending=true;}
  anchorMenu(eyes){
    if(this.menuEpoch!==frontEpoch()&&(this.menu.mesh.visible||this.guide.mesh.visible))this.menuAnchorPending=true;
    if(!this.menuAnchorPending||!(this.menu.mesh.visible||this.guide.mesh.visible)||!eyes.length)return;
    this.placeMenu(eyes);this.menuAnchorPending=false;
  }
  placeMenu(eyes){
    if(!eyes.length)return;
    // The menu and guide plates face the aligned XR front (the seat front in the
    // cockpit), level at eye height, wherever the head looks when they open.
    frontPlacement(eyes,frontYaw(),menuOffset,this.point,this.rotation);this.menuEpoch=frontEpoch();
    this.cabin.updateWorldMatrix(true,false);
    this.menu.mesh.position.copy(this.cabin.worldToLocal(this.point));
    this.cabin.getWorldQuaternion(this.other);this.menu.mesh.quaternion.copy(this.other.invert().multiply(this.rotation));
    this.guide.mesh.position.copy(this.menu.mesh.position);this.guide.mesh.quaternion.copy(this.menu.mesh.quaternion);
  }
  showGuide(guide){
    if(!this.menu.mesh.visible&&!this.guide.mesh.visible)this.menuAnchorPending=true;
    this.menu.mesh.visible=false;this.guide.mesh.visible=true;this.key=null;
    if(this.guideKey===guide.key)return;
    const c=this.guide.ctx,{width,height}=this.guide.canvas;
    c.fillStyle='#0d2129';c.fillRect(0,0,width,height);c.fillStyle='#f4aa59';c.fillRect(0,0,width,5);
    this.guideLayout=guide.paint(c,22,11,width-44,height-22);
    this.guide.tex.needsUpdate=true;this.guideKey=guide.key;
  }
  showStartup(frame){
    this.mesh.visible=true;this.flightKey=null;
    paintFlightPage(this.ctx,startupPage(frame),{left:'L3 '+terms.ab,right:'R3 '+terms.hard});
    this.tex.needsUpdate=true;
  }
  showRavenControls(view){
    this.mesh.visible=true;
    const page=flightPage(view.run,view.glass?.mountOrder);
    const key=JSON.stringify(page);
    if(this.flightKey===key)return;
    this.flightKey=key;
    paintFlightPage(this.ctx,page,{AB:terms.ab,QB:terms.qb,HOVER:'호버링',EN:'EN 재시동',ACS:'자세 붕괴'});
    this.tex.needsUpdate=true;
  }
  update(rows,menu,view,art,icons){
    if(!view.renderer.xr.isPresenting){this.leave();return;}
    this.mesh.visible=true;
    if(menu&&rows.guide){this.showGuide(rows.guide);return;}
    this.guide.mesh.visible=false;
    if(menu){
      if(!this.menu.mesh.visible&&!this.guideKey)this.menuAnchorPending=true;
      this.guideKey=null;
      this.menu.mesh.visible=true;
      const image=art?view.glass.image(art):null;
      const key=rows.join('|')+(image?art:'')+(icons?'|hints':'');
      if(this.key!==key){
        const c=this.menu.ctx,H=menuHeight;c.fillStyle='#10252d';c.fillRect(0,0,960,H);c.fillStyle='#f4aa59';c.fillRect(0,0,960,6);
        let textX=34;
        if(image){
          const crop=Math.min(image.naturalWidth,image.naturalHeight*1.08);
          c.drawImage(image,(image.naturalWidth-crop)/2,0,crop,image.naturalHeight,0,6,350,H-6);
          c.fillStyle='#43636b';c.fillRect(350,6,2,H-6);textX=376;
        }
        if(icons){
          // Pause list: 36 px rows (E-07 at 1.29 m), at least 1.3x the glyph height apart, and the
          // confirm / back legend in its own band at the bottom.
          const list=rows.slice(1),band=92,top=118,pitch=Math.min(58,Math.max(46,(H-band-top-14)/Math.max(1,list.length-1)));
          drawText(c,rows[0],textX,62,44,'#ffc181',926-textX,true);
          list.forEach((s,n)=>{
            const y=top+n*pitch,selected=s.startsWith('› ');
            if(selected){c.fillStyle='#23464a';c.fillRect(20,y-pitch*.74,920,pitch);c.fillStyle='#9de4da';c.fillRect(20,y-pitch*.74,4,pitch);}
            drawText(c,s,textX,y,36,selected?'#c1fff0':'#edf6ee',926-textX,selected);
          });
          c.fillStyle='#375059';c.fillRect(20,H-band+8,920,2);
          for(const [i,[action,label]] of [['confirm','확인'],['back','뒤로']].entries()){
            const x=470+i*240;
            drawInteractionIcon(c,interactionIcon({action},'xr'),x,H-band+20,1.06,0,true,false);
            drawText(c,label,x+96,H-band+64,36,'#bdcfd1',130,true);
          }
        }else{
          const selectable=rows.some(s=>s.startsWith('› '));
          const gap=Math.min(52,Math.floor((H-76)/Math.max(1,rows.length-1)));
          rows.forEach((s,n)=>{
            const y=n?56+n*gap:57,selected=s.startsWith('› ');
            const hint=s.startsWith('입력 확인')||selectable&&n>=rows.length-(rows.at(-1).startsWith('입력 확인')?2:1);
            const reading=s.startsWith('최근 비행');
            if(selected){c.fillStyle='#23464a';c.fillRect(20,y-gap+1,920,gap);c.fillStyle='#9de4da';c.fillRect(20,y-gap+1,4,gap);}
            if(reading){c.fillStyle='#375059';c.fillRect(32,y-gap+1,894,1);}
            drawText(c,s,textX,y,n?Math.min(gap,hint?24:reading?27:32):41,n?(selected?'#c1fff0':hint?'#bdcfd1':reading?'#a9d6d3':'#edf6ee'):'#ffc181',926-textX,!n||selected);
          });
        }
        this.menu.tex.needsUpdate=true;this.key=key;
      }
      return;
    }
    this.menu.mesh.visible=false;
    const repairAvailable=view.run.frame.repairKits!==0;
    const repairControls='Y 리페어'+(repairAvailable?'':' 불가')+(view.run.stage.mission?.scanner?' · X 스캔':'');
    if(this.raven){
      const interval=this.deskInterval??.122;
      if(this.key==='flight'&&view.time<this.next&&view.time>=this.next-(interval+.02))return;
      this.key='flight';this.next=view.time+interval;this.showRavenControls(view);return;
    }
    if(this.key==='flight'&&view.time<this.next)return;
    this.key='flight';this.next=view.time+.105;
    const r=view.run,a=r.actor,c=this.ctx;
    const hp=Math.ceil(a.hp),en=Math.round(a.en);
    const target=r.target,ratio=staggerRatio(a);
    const alert=a.stagger||(r.bosses||[]).some(b=>b.pattern||b.aim||b.stagger);
    const state=[hp,a.maxHp,en,Math.round(a.maxEn),a.enDepleted,a.repair,Math.round(a.impact),a.stability,!!a.stagger,r.hard,
      target&&Math.round(staggerRatio(target)*100),!!target?.stagger,repairAvailable,rows[0],alert?rows[3]:rows[2],!alert&&rows[5]].join('|');
    if(state===this.flightKey)return;
    this.flightKey=state;
    c.fillStyle='#0b191e';c.fillRect(0,0,1056,476);c.fillStyle='#43656b';c.fillRect(0,0,1056,4);
    for(const [x,label,value,pct,color] of [[22,'AP',hp+' / '+a.maxHp,a.hp/a.maxHp,'#a8bfa1'],
      [367,'EN',en+' / '+Math.round(a.maxEn),a.en/a.maxEn,a.enDepleted?'#ff9d68':'#77bfb9']]){
      drawText(c,label,x,48,31,color,53,true);drawText(c,value,x+65,48,35,'#effbf3',246,true);
      c.fillStyle='#314951';c.fillRect(x,61,303,8);c.fillStyle=color;c.fillRect(x,61,303*Math.max(0,pct),8);
    }
    const repair=!repairAvailable?'불가':a.repair===0?'소진':a.hp<a.maxHp?'사용 가능':'대기';
    drawText(c,'리페어 '+a.repair+' / '+(r.frame.repairKits??2),706,47,34,'#ffbe7c',322,true);drawText(c,repair,708,78,24,'#f2d2a8',270);
    drawText(c,rows[0],22,116,26,r.hard?'#ffbd80':'#a9e5df',604,true);
    drawText(c,a.stagger?'ACS 과부하':'ACS '+Math.round(a.impact)+' / '+a.stability,676,113,26,ratio>.8?'#ffaf84':'#dfd4ad',354,true);
    c.fillStyle='#32444b';c.fillRect(677,122,350,5);c.fillStyle='#ffc37d';c.fillRect(677,122,350*ratio,5);
    drawText(c,alert?rows[3]:rows[2],22,157,25,'#dbe8df',rows[5]?689:1000);
    if(!alert&&rows[5])drawText(c,rows[5],712,157,23,'#9ad9bd',316);
    if(target)drawText(c,target.stagger?'표적 스태거':'표적 ACS '+Math.round(staggerRatio(target)*100)+'%',700,191,22,'#ffc37d',310);
    c.fillStyle='#3a535c';c.fillRect(22,219,1009,2);
    drawText(c,'왼손',22,255,39,'#f4bd88',98,true);
    drawText(c,'스틱 이동 · L3 돌입',133,255,36,'#d3dddd',388);
    drawText(c,repairControls,133,300,35,'#d3dddd',388);
    drawText(c,'오른손',542,255,39,'#f4bd88',130,true);
    drawText(c,'스틱 회전 / 표적 전환',684,255,36,'#d3dddd',352);
    drawText(c,'A 상승 · B 회피',684,300,36,'#d3dddd',352);
    drawText(c,'R3 록 전환',684,345,35,'#d3dddd',352);
    drawText(c,'≡ 메뉴 · L3+R3 예비',133,345,34,'#d3dddd',388);
    drawText(c,'트리거 · 손 무장     그립 · 어깨 무장',133,424,35,'#d3dddd',840);
    this.tex.needsUpdate=true;
  }
}
