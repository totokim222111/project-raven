import * as T from 'three';
import {desk,mountInstrument} from 'gulf/render/cockpit-interior.mjs';
import {parts} from './parts.mjs';
import {dist,clamp,wrap} from './battle.mjs';
import {displayMeters,displaySpeedKmh} from '../engine/src/engine/space.mjs';
import {unitTypes,wreck} from './field.mjs';
import {warningBearing} from './incoming.mjs';
const W=1280,H=768,tau=Math.PI*2;

class ConsoleReadout{
  constructor(cabin){
    this.canvas=document.createElement('canvas');this.canvas.width=640;this.canvas.height=256;
    this.ctx=this.canvas.getContext('2d',{alpha:false});this.texture=new T.CanvasTexture(this.canvas);
    this.texture.colorSpace=T.SRGBColorSpace;this.texture.minFilter=T.LinearMipmapLinearFilter;this.texture.anisotropy=2;
    const display=new T.Mesh(new T.PlaneGeometry(desk.w,desk.h),new T.MeshBasicMaterial({map:this.texture,fog:false,toneMapped:false}));
    mountInstrument(display,desk);display.name='legacy-dump-console';cabin.add(display);this.display=display;
    this.key='';this.next=0;
  }
  update(run,accent,xr){
    const now=performance.now();if(now<this.next)return;this.next=now+250;
    const {p,stats}=run,ap=Math.ceil(p.ap),en=Math.ceil(p.en/10)*10,over=p.stun>0,locked=run.hard;
    const key=[ap,en,p.kits,over,locked,accent,xr].join('/');if(this.key===key)return;this.key=key;
    const g=this.ctx;g.fillStyle='#102026';g.fillRect(0,0,640,256);
    function label(s,x,y,color,size,weight=550){g.font=weight+' '+size+'px "Barlow Condensed","Malgun Gothic",sans-serif';g.fillStyle=color;g.fillText(s,x,y);}
    for(const [i,name,value,max] of [[0,'AP',ap,stats.ap],[1,'EN',Math.min(en,stats.en),stats.en]]){
      const x=15+i*230;label(name,x,36,accent,23);label(String(value),x+48,37,'#f4f4df',32,680);
      g.fillStyle='#31474c';g.fillRect(x,50,204,7);g.fillStyle=accent;g.fillRect(x,50,204*clamp(value/max,0,1),7);
    }
    label('REPAIR',475,33,accent,23);label('×'+p.kits,563,38,'#fff2d6',31,700);
    label(over?'ACS 과부하':locked?'하드 록온':'소프트 록온',15,103,over?'#ff8879':'#b8d8cb',25);
    g.fillStyle='#3b5356';g.fillRect(15,122,610,2);
    if(xr){label('L3  어설트 부스트       R3  록 전환',16,164,'#dbe6db',25);
      label('X  스캔     Y  수리     A  상승     B  퀵부스트',16,214,'#b6cccc',23);}
    else{label(run.marker.label??'항만 항로',16,168,'#dbe6db',25);label('조작 키는 일시정지 메뉴에서 확인',16,215,'#b6cccc',22);}
    this.texture.needsUpdate=true;
  }
}
export class Glass{
  constructor(overlay,seat,cabin){
    this.canvas=overlay;overlay.width=W;overlay.height=H;this.ctx=overlay.getContext('2d');
    this.console=new ConsoleReadout(cabin);
    this.tex=new T.CanvasTexture(overlay);this.tex.colorSpace=T.SRGBColorSpace;this.tex.minFilter=T.LinearFilter;this.tex.generateMipmaps=false;
    this.mesh=new T.Mesh(new T.PlaneGeometry(2.86,1.716),new T.MeshBasicMaterial({map:this.tex,transparent:true,depthWrite:false,depthTest:false,toneMapped:false}));
    this.mesh.position.set(0,0,-2.32);this.mesh.renderOrder=25;this.mesh.frustumCulled=false;seat.add(this.mesh);
    this.faces={};
    for(const [k,file] of Object.entries({clippy:'clippy',warden:'warden',sentry:'intercept-contact',deckhand:'deckhand',survivor:'survivor'})){
      const img=new Image();img.src='./legacy/assets/radio/'+file+'.webp';this.faces[k]=img;
    }
    this.project=new T.Vector3();this.planeOrigin=new T.Vector3();this.planeInv=new T.Matrix4();
  }
  render(run,palette,comms,notice,xr,view){
    const g=this.ctx;g.clearRect(0,0,W,H);this.mesh.visible=xr;
    const p=run.p,accent=palette.light,target=run.targetUnit;const focus=target?'#ff7160':accent;
    if(xr||view.flatFirst)this.console.update(run,accent,xr);
    const line=(x,y,xx,yy,c=accent,width=1.6)=>{g.strokeStyle=c;g.lineWidth=width;g.beginPath();g.moveTo(x,y);g.lineTo(xx,yy);g.stroke();};
    const word=(s,x,y,size=17,c=accent,align='left',bold=500)=>{g.fillStyle=c;g.font=bold+' '+size+'px "Barlow Condensed","Malgun Gothic",sans-serif';g.textAlign=align;g.fillText(s,x,y);};
    const arc=(r,a,b,c,width)=>{g.beginPath();g.arc(W/2,H*.5,r,a,b);g.strokeStyle=c;g.lineWidth=width;g.stroke();};
    const x=W/2,y=H*.5;g.shadowColor='rgba(1,12,15,.83)';g.shadowBlur=3;
    for(let i=0;i<4;i++){
      const s=run.racks[i],part=parts[s.id],left=i===0||i===3,top=i>1;
      const a=top?(left?3.31:4.94):(left?1.80:.18),b=top?(left?4.48:6.08):(left?2.97:1.34);
      arc(72,a,b,part?accent:'#65706f',2.2);
      if(part){const pct=clamp(s.cool/(s.duration||part.cycle),0,1);
        if(pct>0)arc(72,a,a+(b-a)*pct,'#ff745e',4.2);}
      const ammo=!part?'—':part.kind==='blade'?String(s.chainLeft):!part.capacity?'∞':String(s.ammo);
      word(ammo,x+(left?-74:74),y+(top?-57:67),18,part?accent:'#778582',left?'right':'left',600);
    }
    arc(49,0,tau,focus,run.hard&&target?2.4:1.05);
    for(const k of [-1,1]){line(x+k*6,y,x+k*15,y,focus,2);line(x,y+k*6,x,y+k*15,focus,2);}
    if(run.hard&&target){for(let n=0;n<4;n++)arc(87,n*Math.PI/2+.12,n*Math.PI/2+.93,'#ff584e',4);}
    if(target){word(Math.round(displayMeters(dist(p,target)))+' m',x,y+106,16,focus,'center');
      const seeking=run.lockTime/run.stats.missileLock;if(seeking>.01)arc(54,-Math.PI/2,-Math.PI/2+tau*seeking,seeking>=1?'#ff8065':accent,1.9);}
    const deg=(p.yaw*180/Math.PI+3600)%360;word(String(Math.round(deg)%360).padStart(3,'0')+'°',x,48,23,accent,'center',650);
    for(let j=-8;j<=8;j++){const d=Math.floor(deg/5)*5+j*5,px=x+(d-deg)*4;
      line(px,57,px,d%15===0?69:62,accent,1);if(d%30===0)word(String((d+360)%360).padStart(3,'0'),px,83,12,accent,'center');}
    const readout=(side,label,value)=>{const xx=side<0?95:W-95;word(label,xx,330,13,accent,'center');word(value,xx,359,24,accent,'center',650);
      for(let j=-4;j<=4;j++){const k=xx-side*(j%2===0?21:14);line(xx+side*7,382+j*11,k,382+j*11,accent,1);}};
    readout(-1,'SPD',Math.round(displaySpeedKmh(p.speed))+' km/h');readout(1,'ALT',Math.round(displayMeters(p.y))+' m');
    const meter=(label,num,max,yy)=>{
      word(label,464,yy,15,accent);word(Math.ceil(num).toLocaleString('en-US'),515,yy,24,'#ebf4ef','left',650);
      line(610,yy-5,806,yy-5,'rgba(130,149,147,.54)',4);line(610,yy-5,610+196*clamp(num/max,0,1),yy-5,accent,4);};
    meter('AP',p.ap,run.stats.ap,648);meter('EN',p.en,run.stats.en,678);
    const acs=p.stun?1:p.acs/run.stats.stability,ac=acs>.82?'#ff6256':acs>.44?'#f5c564':'#7fdb9b';
    word('ACS',464,704,13,ac);g.beginPath();for(let i=0;i<=140;i+=2){const amp=2+acs*9,yy=699+(Math.sin(i*.17+run.time*10)+Math.sin(i*.31-run.time*7))*.5*amp;if(!i)g.moveTo(513+i,yy);else g.lineTo(513+i,yy);}
    g.strokeStyle=ac;g.lineWidth=1.5;g.stroke();word('REPAIR ×'+p.kits,806,704,16,accent,'right',650);
    if(run.phase!=='clear'){word('OP 01  /  '+run.zone.code,60,68,14,accent);word(run.marker.label,60,94,20,'#d5ebe8','left',630);}
    if(run.boss){const u=run.boss;word(unitTypes.boss.name,x,108,16,'#ffb09b','center',630);line(x-145,120,x+145,120,'#5d4b47',4);line(x-145,120,x-145+290*u.hp/unitTypes.boss.ap,120,'#ff8269',4);}
    if(xr){this.mesh.updateWorldMatrix(true,false);this.planeInv.copy(this.mesh.matrixWorld).invert();view.seat.getWorldPosition(this.planeOrigin);this.planeOrigin.applyMatrix4(this.planeInv);}
    const warning=run.warning;
    if(warning){
      const dir=this.project.set(warning.x-p.x,warning.y-(run.core.actor.y+run.core.actor.center),warning.z-p.z);
      dir.transformDirection(xr?this.planeInv:view.camera.matrixWorldInverse);
      const {angle,rear}=warningBearing(dir.x,dir.y,-dir.z),t=run.time-run.warnBeat;
      g.save();g.globalAlpha=.43+.57*Math.max(0,1-t/(warning.period*.65));
      g.shadowColor='#ff3328';g.shadowBlur=6;
      arc(97,angle-.31,angle+.31,'#ff3e35',6);
      if(rear)arc(105,angle-.23,angle+.23,'#ff7055',2.8);
      const cs=Math.cos(angle),sn=Math.sin(angle);
      g.fillStyle=warning.eta<.4?'#ffd1bb':'#ff6757';g.beginPath();g.moveTo(x+cs*84,y+sn*84);
      g.lineTo(x+cs*98-sn*6,y+sn*98+cs*6);g.lineTo(x+cs*98+sn*6,y+sn*98-cs*6);g.fill();g.restore();
    }
    const project=point=>{
      if(!xr){const v=this.project.set(point.x,point.y,point.z).project(view.camera);
        const visible=v.z<1;if(visible)return [x+v.x*W/2,H/2-v.y*H/2,true];}
      if(xr){const v=this.project.set(point.x,point.y,point.z).applyMatrix4(this.planeInv),origin=this.planeOrigin,span=origin.z-v.z;
        if(span>.001){const t=origin.z/span;return [x+(origin.x+(v.x-origin.x)*t)*W/2.86,H/2-(origin.y+(v.y-origin.y)*t)*H/1.716,true];}}
      const dx=point.x-p.x,dy=point.y-p.y,dz=point.z-p.z;
      const bearing=wrap(Math.atan2(dx,-dz)-p.yaw),tilt=Math.atan2(dy,Math.hypot(dx,dz))-p.pitch;
      return [x+clamp(bearing,-1.65,1.65)*490,H*.5-clamp(tilt,-1.2,1.2)*430,Math.abs(bearing)<1.43];
    };
    const mark=(item,label,main)=>{
      const [px,py,front]=project(item),xx=clamp(px,145,W-145),yy=clamp(py,143,H-189);
      const color=main?'#9df4ed':'#f8c07c',r=main?10:5;
      g.save();g.translate(xx,yy);g.rotate(Math.PI/4);g.strokeStyle=color;g.lineWidth=2;g.strokeRect(-r,-r,r*2,r*2);g.restore();
      if(!front||xx!==px||yy!==py){const a=Math.atan2(py-yy,px-xx);line(xx,yy,xx+Math.cos(a)*20,yy+Math.sin(a)*20,color,3);}
      const tx=clamp(xx,160,W-160);word(Math.round(displayMeters(dist(p,item)))+' m',tx,yy+29,main?17:14,color,'center',650);
      if(!main)word(label,tx,yy-14,14,color,'center');
    };
    if(run.scan>2.45){g.save();g.globalAlpha=Math.min(.86,(run.scan-2.45)*.8);
      for(const u of run.units){if(u.hp<=0||dist(p,u)>run.stats.scanRange)continue;const [xx,yy,front]=project(u);
        if(!front||xx<140||xx>W-140||yy<136||yy>H-190)continue;g.strokeStyle='#ffc58f';g.lineWidth=1.6;g.strokeRect(xx-4,yy-4,8,8);}g.restore();}
    if(run.status==='active')mark(run.marker,'',true);
    if(run.box&&!run.flags.box&&dist(p,run.box)<380)mark(run.box,'블랙박스',false);
    if(run.spawned.canal&&!run.flags.relic&&dist(p,wreck)<310)mark(wreck,'폐선 신호',false);
    const mx=139,my=629,rr=46;g.strokeStyle=accent;g.lineWidth=1;g.beginPath();g.arc(mx,my,rr,0,tau);g.stroke();
    line(mx-rr,my,mx+rr,my,accent,.55);line(mx,my-rr,mx,my+rr,accent,.55);
    for(const u of run.units){if(u.hp<=0)continue;const dx=u.x-p.x,dz=u.z-p.z;
      const xx=(dx*Math.cos(p.yaw)+dz*Math.sin(p.yaw))*.20,zz=(-dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw))*.20;
      if(Math.hypot(xx,zz)>rr-2)continue;g.fillStyle='#ff806b';g.fillRect(mx+xx-2,my+zz-2,4,4);}
    word('▴',mx,my+4,15,accent,'center');
    if(comms){
      const row=comms.row,narr=row.lane==='narrator',enemy=row.lane==='hostile',left=enemy,boxW=narr?840:344;
      const xx=narr?(W-boxW)/2:left?58:W-58-boxW,yy=narr?535:145;
      const words=row.text.split(' '),lines=[];let ln='';
      g.font='550 17px "Malgun Gothic",sans-serif';const textW=narr?boxW-24:boxW-78;
      for(const w of words){if(ln&&g.measureText(ln+' '+w).width>textW){lines.push(ln);ln=w;}else ln=ln?ln+' '+w:w;}if(ln)lines.push(ln);
      if(narr){lines.forEach((s,i)=>word(s,W/2,yy+i*24,19,'#fbf3de','center',600));}
      else{g.fillStyle=left?'rgba(47,21,20,.82)':'rgba(12,39,41,.84)';g.fillRect(xx,yy,boxW,49+lines.length*20);
        const col=left?'#ff927d':'#91e8da';line(xx,yy,xx+boxW,yy,col,2);
        const img=this.faces[row.voice];if(img?.complete&&img.naturalWidth)g.drawImage(img,xx+6,yy+9,53,65);
        else for(let j=0;j<13;j++){const ht=4+Math.abs(Math.sin(j*1.7+run.time*5))*21;line(xx+10+j*3.4,yy+45-ht/2,xx+10+j*3.4,yy+45+ht/2,col,1.5);}
        word(row.speaker,xx+66,yy+25,17,col,'left',700);lines.forEach((s,i)=>word(s,xx+66,yy+50+i*20,16,'#eff7ef'));}
    }
    if(notice)word(notice,W/2,576,17,'#ffdd9a','center',600);
    if(run.scan>4.05){arc(70+(4.5-run.scan)*290,0,tau,'rgba(151,255,235,.45)',1.6);}
    this.tex.needsUpdate=xr;
  }
}
