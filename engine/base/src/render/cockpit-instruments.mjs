import * as T from 'three';
import {desk,mountInstrument} from './cockpit-interior.mjs';
import {staggerRatio} from '../engine/combat.mjs';

function screen(width,height,w,h){
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.minFilter=T.LinearMipmapLinearFilter;tex.anisotropy=4;
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex,toneMapped:false}));
  mesh.visible=false;return {mesh,tex,canvas,ctx:canvas.getContext('2d',{alpha:false})};
}
const drawText=(c,text,x,y,size,tint='#e8f3ec',width=1050,bold=false)=>{
  c.fillStyle=tint;c.font=(bold?'700 ':'500 ')+size+'px system-ui,sans-serif';c.fillText(text,x,y,width);
};
export class CockpitInstruments{
  constructor(cabin){
    Object.assign(this,screen(1056,476,desk.w,desk.h));this.mesh.name='cockpit-instruments';mountInstrument(this.mesh,desk);cabin.add(this.mesh);
    this.menu=screen(960,340,1.21,1.21*340/960);this.menu.mesh.name='cockpit-menu';cabin.add(this.menu.mesh);
    // Paint the opaque controls after the harbor's transparent rain and light volumes.
    Object.assign(this.menu.mesh.material,{transparent:true,depthTest:false,depthWrite:false,fog:false});
    this.menu.mesh.renderOrder=19;
    this.cabin=cabin;this.point=new T.Vector3();this.eye=new T.Vector3();this.direction=new T.Vector3();
    this.rotation=new T.Quaternion();this.other=new T.Quaternion();this.key=null;this.next=0;
  }
  leave(){this.menu.mesh.visible=this.mesh.visible=false;this.key=null;this.next=0;}
  reanchorMenu(){this.menu.mesh.visible=false;}
  placeMenu(eyes){
    if(!eyes.length)return;
    this.point.set(0,0,0);for(const e of eyes)this.point.add(this.eye.setFromMatrixPosition(e.matrixWorld));
    this.point.divideScalar(eyes.length);this.rotation.setFromRotationMatrix(eyes[0].matrixWorld);
    if(eyes[1])this.rotation.slerp(this.other.setFromRotationMatrix(eyes[1].matrixWorld),.5);
    this.direction.set(0,-.045,-1.29).applyQuaternion(this.rotation);
    this.menu.mesh.position.copy(this.cabin.worldToLocal(this.point.add(this.direction)));
    this.cabin.getWorldQuaternion(this.other);this.menu.mesh.quaternion.copy(this.other.invert().multiply(this.rotation));
  }
  update(rows,menu,view,art){
    if(!view.renderer.xr.isPresenting){this.leave();return;}
    this.mesh.visible=true;
    if(menu){
      if(!this.menu.mesh.visible)this.placeMenu(view.renderer.xr.getCamera().cameras);
      this.menu.mesh.visible=true;
      const image=art?view.glass.image(art):null;
      const key=rows.join('|')+(image?art:'');
      if(this.key!==key){
        const c=this.menu.ctx;c.fillStyle='#10252d';c.fillRect(0,0,960,340);c.fillStyle='#f4aa59';c.fillRect(0,0,960,6);
        let textX=34;
        if(image){
          const crop=Math.min(image.naturalWidth,image.naturalHeight*1.08);
          c.drawImage(image,(image.naturalWidth-crop)/2,0,crop,image.naturalHeight,0,6,350,334);
          c.fillStyle='#43636b';c.fillRect(350,6,2,334);textX=376;
        }
        const selectable=rows.some(s=>s.startsWith('› '));
        const gap=Math.min(52,Math.floor(264/Math.max(1,rows.length-1)));
        rows.forEach((s,n)=>{
          const y=n?56+n*gap:57,selected=s.startsWith('› '),hint=selectable&&n===rows.length-1;
          const reading=rows[0]==='설정'&&n===rows.length-2&&!selected&&!s.startsWith('  ');
          if(selected){c.fillStyle='#23464a';c.fillRect(20,y-32,920,39);c.fillStyle='#9de4da';c.fillRect(20,y-32,4,39);}
          if(reading){c.fillStyle='#375059';c.fillRect(32,y-32,894,1);}
          drawText(c,s,textX,y,n?(hint?24:reading?27:32):41,n?(selected?'#c1fff0':hint?'#bdcfd1':reading?'#a9d6d3':'#edf6ee'):'#ffc181',926-textX,!n||selected);
        });
        this.menu.tex.needsUpdate=true;this.key=key;
      }
      return;
    }
    this.menu.mesh.visible=false;
    if(this.key==='flight'&&view.time<this.next)return;
    this.key='flight';this.next=view.time+.105;
    const r=view.run,a=r.actor,c=this.ctx;
    const hp=Math.ceil(a.hp),en=Math.round(a.en);
    const target=r.target,ratio=staggerRatio(a);
    const alert=a.stagger||(r.bosses||[]).some(b=>b.pattern||b.aim||b.stagger);
    const state=[hp,a.maxHp,en,Math.round(a.maxEn),a.enDepleted,a.repair,Math.round(a.impact),a.stability,!!a.stagger,r.hard,
      target&&Math.round(staggerRatio(target)*100),!!target?.stagger,rows[0],alert?rows[3]:rows[2],!alert&&rows[5]].join('|');
    if(state===this.flightKey)return;
    this.flightKey=state;
    c.fillStyle='#0b191e';c.fillRect(0,0,1056,476);c.fillStyle='#43656b';c.fillRect(0,0,1056,4);
    for(const [x,label,value,pct,color] of [[22,'AP',hp+' / '+a.maxHp,a.hp/a.maxHp,'#a8bfa1'],
      [367,'EN',en+' / '+Math.round(a.maxEn),a.en/a.maxEn,a.enDepleted?'#ff9d68':'#77bfb9']]){
      drawText(c,label,x,48,31,color,53,true);drawText(c,value,x+65,48,35,'#effbf3',246,true);
      c.fillStyle='#314951';c.fillRect(x,61,303,8);c.fillStyle=color;c.fillRect(x,61,303*Math.max(0,pct),8);
    }
    const repair=a.repair===0?'소진':a.hp<a.maxHp?'사용 가능':'대기';
    drawText(c,'수리 '+a.repair+' / 2',706,47,34,'#ffbe7c',322,true);drawText(c,repair,708,78,24,'#f2d2a8',270);
    drawText(c,rows[0],22,116,26,r.hard?'#ffbd80':'#a9e5df',604,true);
    drawText(c,a.stagger?'ACS 과부하':'ACS '+Math.round(a.impact)+' / '+a.stability,676,113,26,ratio>.8?'#ffaf84':'#dfd4ad',354,true);
    c.fillStyle='#32444b';c.fillRect(677,122,350,5);c.fillStyle='#ffc37d';c.fillRect(677,122,350*ratio,5);
    drawText(c,alert?rows[3]:rows[2],22,157,25,'#dbe8df',rows[5]?689:1000);
    if(!alert&&rows[5])drawText(c,rows[5],712,157,23,'#9ad9bd',316);
    if(target)drawText(c,target.stagger?'표적 스태거':'표적 ACS '+Math.round(staggerRatio(target)*100)+'%',700,191,22,'#ffc37d',310);
    c.fillStyle='#3a535c';c.fillRect(22,219,1009,2);
    drawText(c,'왼손',22,273,29,'#8adbd3',88,true);
    drawText(c,'스틱 이동   ·   L3 돌입',119,273,26,'#d3dddd',402);
    drawText(c,'X 수리   ·   Y 활주',119,315,25,'#b0c4c3',405);
    drawText(c,'오른손',550,273,29,'#d4ad87',95,true);
    drawText(c,'스틱 회전 / 표적 전환',657,273,26,'#d3dddd',365);
    drawText(c,'A 상승   ·   B 퀵부스트',657,315,26,'#b0c4c3',359);
    drawText(c,'R3 록 전환',657,357,25,'#b0c4c3',345);
    drawText(c,'메뉴 · 왼손 ≡ 또는 Y 0.6초',119,357,24,'#a8bbbb',420);
    drawText(c,'트리거 · 손 무장     그립 · 어깨 무장',119,424,25,'#b0c4c3',800);
    this.tex.needsUpdate=true;
  }
}
