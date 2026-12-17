// Desktop instruments. The tactical canvas is drawn at display resolution.
// Every reading comes from flight state. No meshes or canvases per instrument.
import {radarRange} from '../engine/navigation.mjs';
import {mountReadout} from '../engine/armament.mjs';
import {displayMeters} from '../engine/space.mjs';
import {radarTrack,radarInkKey} from './course-hud.mjs';
import {cooldownFraction,lockCharge,trajectoryLeader} from './cockpit-glass.mjs';

const face='"Chakra Petch","Raven KR",sans-serif';
const text='#e6f5fa',ink='#d2e6ef',cool='#8ae5ff',dim='rgba(205,226,237,.78)';
const hot='#ffa26c',red='#ff7462',gold='#ffcf77',ghost='rgba(182,219,233,.37)',under='#03121cc7';
const cap=(n,lo=0,hi=1)=>Math.min(hi,Math.max(lo,n||0));
const rem=n=>Math.ceil(n).toString().padStart(3,'0');
const rad=180/Math.PI;
export function instrumentText(c,label,x,y,size,colour,align='left',weight=500,max=320,stretch=1){
  if(label==null||label==='')return;
  c.save();c.translate(x,y);if(stretch!==1)c.scale(stretch,1);
  c.font=(weight>=580?600:500)+' '+size+'px '+face;
  c.textBaseline='alphabetic';c.textAlign=align;c.lineJoin='round';
  c.shadowColor='#04101acf';c.shadowBlur=1.23;c.shadowOffsetY=.56;
  c.lineWidth=1.95;c.strokeStyle='rgba(3,12,18,.91)';
  // Avoid stroking tiny counter-shapes over their own stems.
  const width=max/stretch;
  if(/[가-힣]/.test(label))c.lineWidth=2.48;
  if(Object.hasOwn(c,'helmet')&&c.helmet){c.lineWidth=3.64;c.strokeStyle='rgba(2,12,18,.90)';}
  if(size>=9.5)c.strokeText(label,0,0,width);
  c.fillStyle=colour;c.fillText(label,0,0,width);
  c.restore();
}
function line(c,x,y,w,h,color){
  c.fillStyle=color;c.fillRect(x,y,w,h);
}
function meter(c,x,y,w,h,ratio,color,edges=false){
  line(c,x-.65,y-.65,w+1.3,h+1.3,under);
  line(c,x,y,w,h,ghost);line(c,x,y,w*cap(ratio),h,color);
  if(edges)for(const end of [x-2.7,x+w+1.9])line(c,end,y-.86,.85,h+1.72,ink);
}
function at(c,rect,u,draw){
  c.save();c.translate(rect[0],rect[1]);c.scale(u,u);
  draw(rect[2]/u,rect[3]/u);c.restore();
}
function shade(c,x,y,w,h,alpha=.38){
  const g=c.createRadialGradient(x,y,.1,x,y,w);
  g.addColorStop(0,'rgba(0,13,26,'+alpha+')');g.addColorStop(1,'rgba(3,15,25,0)');
  c.save();c.translate(x,y);c.scale(1,h/w);c.translate(-x,-y);
  c.fillStyle=g;c.fillRect(x-w,y-w,2*w,2*w);c.restore();
}
function leftInstruments(c,box,run,repairKey,resource){
  const a=run.actor,health=cap(a.hp/a.maxHp),ratio=cap(a.repair/(run.frame.repairKits||3));
  const low=health<=.25;
  at(c,box.deck.health,box.deck.u,w=>{
    shade(c,w*.5,35,w*.589,38,.333);
    instrumentText(c,'AP',0,15,11.5,low?hot:ink);
    instrumentText(c,String(Math.max(0,Math.ceil(a.hp))).padStart(5,'0'),w,16,22,low?red:text,'right',600,w-23,1.28);
    meter(c,2.55,21,w-5.1,3.1,health,low?red:health<.5?gold:ink,true);
    const card=w*.345,group=card+9,detail=w-group;
    instrumentText(c,'EXPANSION',0,38,8.4,dim,'left',500,card);
    c.fillStyle=resource==null?'#12223148':'#263f5288';
    c.fillRect(.5,42.5,card-1,23.5);
    c.lineWidth=.61;c.strokeStyle=resource==null?ghost:dim;c.strokeRect(.5,42.5,card-1,23.5);
    instrumentText(c,resource==null?'—':String(resource),card*.5,59.5,15,resource===0?hot:ink,'center',600,card*.84,1.18);
    instrumentText(c,'REPAIR',group,38,9.2,dim);
    if(repairKey)instrumentText(c,repairKey,group+38,38,9.2,dim,'left',500,detail-63);
    instrumentText(c,String(a.repair),w,38,13.5,ratio?text:hot,'right',600,35,1.19);
    meter(c,group,42,detail,1.54,ratio,ink);
    const scan=run.bossScan?.until>run.time?run.bossScan:null;
    const progress=run.task?.seconds&&run.taskElapsed>0?cap(run.taskElapsed/run.task.seconds):
      scan?cap((scan.until-run.time)/(scan.until-scan.at)):1;
    instrumentText(c,'SCAN',group,59,9.2,dim);
    if(scan)instrumentText(c,'+'+scan.rows.length,w,59,11,cool,'right');
    meter(c,group,63,detail,1.5,progress,scan?cool:ink);
  });
}
function stateWord(a){
  if(a.enDepleted)return 'EN 재시동';
  if(a.stagger>0)return 'ACS 과부하';
  if(a.abPhase==='charge')return 'AB '+Math.round(100*(a.abCharge||0))+'%';
  if(a.ab)return 'ASSAULT';
  if(a.abPhase==='recover')return 'AB 재점화';
  if(a.hovering)return a.qb>0?'HOVER  QB':'HOVER';
  if(a.qb>0)return 'QB';
  if(a.glide)return 'BOOST ON';
  return '';
}
function generator(c,box,a,notice,word){
  const strain=cap(a.impact/a.stability),level=cap(a.en/a.maxEn),danger=level<.213||a.enDepleted,heat=a.stagger>0||strain>.67;
  at(c,box.vitals,box.deck.u,w=>{
    const centre=w*.5,span=w*.599;
    shade(c,centre,28,w*.574,32,.30);
    const alert=a.stagger>0||a.enDepleted;
    if(notice)instrumentText(c,notice,centre,10,10.7,ink,'center',600,w-12);
    if(word){
      const width=Math.max(52,word.length*6.2+9);
      const label=alert?red:a.hovering?cool:text;
      line(c,centre-width*.5,12,width,13,alert?'rgba(87,21,10,.73)':'rgba(9,28,41,.69)');
      instrumentText(c,word,centre,22,10.1,label,'center',600,width-7);
    }
    const left=centre-span*.5;
    instrumentText(c,'ACS',left-6,30.7,8.3,heat?hot:dim,'right');
    meter(c,left,27,span,3,strain,heat?red:gold);
    line(c,left+span*.67,26.5,.66,4,dim);
    meter(c,3,35,w-6,3.51,level,danger?red:ink,true);
    instrumentText(c,'EN',left+span+5.5,31,8.6,danger?red:dim);
    instrumentText(c,String(Math.max(0,Math.round(a.en))),w-2,31,10.8,danger?red:ink,'right',600,left-22);
  });
}
const armorCount=run=>run.frame.assaultArmor==null?null:run.armorSpent?0:
  Math.max(0,(run.frame.assaultArmor.uses??1)-(run.armorUsed??0));
export function desktopVitals(c,box,run,glass,layer){
  const a=run.actor,word=stateWord(a),resource=armorCount(run),key=glass.shortcuts.repair;
  const note=glass.notice||(run.stage.arena&&run.arenaCountdown?run.frame.name:'');
  layer('health',box.deck.health,[Math.ceil(a.hp),a.repair,key,resource,run.bossScan?.at,Math.floor(20*(run.taskElapsed||0)),
    Math.ceil(20*Math.max(0,(run.bossScan?.until||0)-run.time))],()=>leftInstruments(c,box,run,key,resource));
  layer('vitals',box.vitals,[Math.round(a.en),word,note,Math.round(a.impact),a.enDepleted,a.stagger>0],
    ()=>generator(c,box,a,note,word));
}

function tool(c,w,m,run,name,ready,charge,read){
  const {ammo,status,bare}=mountReadout(w,m,run),[top,bottom]=ammo.split('/');
  const hotTool=!bare&&(m.mode==='empty'||!!status||m.heat>.75);
  const color=hotTool?hot:charge>0?gold:text;
  // Shallow dark backing under both ends of the strip for backlit skies.
  shade(c,read*.77,14,read*.5,24,.61);
  shade(c,read*.17,14,read*.42,22,.51);
  instrumentText(c,name,0,11,10.6,dim,'left',600,17);
  c.beginPath();
  if(!bare)trajectoryLeader(c,w.trajectory??w.part?.trajectory,19,9,23,32,7,1,dim,cool);
  instrumentText(c,top,read,11.5,14.7,color,'right',600,read-34,1.16);
  meter(c,0,15,read,1.5,charge>0?charge:ready,color);
  if(bottom!=null)instrumentText(c,bottom,read,28.5,11,ink,'right',500,read*.44,1.1);
  const info=bare?'':status||(m.heat>.233?'열 '+Math.round(100*m.heat)+'%':charge>0?Math.round(charge*100)+'%':'');
  if(info)instrumentText(c,info,0,28.5,9.5,color,'left',600,read*.55);
}
export function desktopTools(c,box,run,order,layer,padKeys=null){
  // Print the bound button at the actual slot in the active pad layout.
  const names=['RA','LA','RB','LB'];
  for(let k=0;k<4;k++){
    const slot=order[k],m=run.mounts[slot],w=run.frame.weapons[slot];
    const bare=slot<2&&run.emptyHands;
    if(!m||!w||!bare&&w.action==='empty')continue;
    const ready=1-cooldownFraction(run,slot),charge=bare?0:lockCharge(w,m);
    const rect=box.deck.weapons[k];
    const name=padKeys?.[slot]?.replace('십자 ','')??names[slot];
    layer('tool-'+k,rect,[slot,name,bare,m.loaded,m.remaining,m.chainLeft,m.mode,Math.round(ready*56),Math.round(charge*48),Math.round((m.heat||0)*100)],
      ()=>at(c,rect,box.deck.u,width=>tool(c,w,m,run,name,ready,charge,width)));
  }
}


function tape(c,box,kind,number){
  const speed=kind==='speed',u=box.deck.u,x=speed?box.left-4*u:box.right-42*u;
  const half=box.deck.tapeHalf/u,right=speed?33:13,s=speed?-1:1;
  const step=speed?20:10,offset=((number%step)+step)%step/step;
  c.save();c.translate(x,250);c.scale(u,u);
  const fade=c.createLinearGradient(0,-half,0,half);
  for(const [k,v] of [[0,.18],[.15,.53],[.5,.92],[.85,.53],[1,.18]])fade.addColorStop(k,'rgba(219,237,245,'+v+')');
  c.shadowColor='#051421';c.shadowBlur=1.4;
  c.lineWidth=.85;c.strokeStyle=fade;c.beginPath();
  for(let i=-16;i<=16;i++){
    const y=(offset-i)*7.31;
    if(Math.abs(y)>=half||Math.abs(y)<9.5)continue;
    const major=((Math.floor(number/step)+i)%5)===0;
    c.moveTo(right,y);c.lineTo(right+s*(major?7:3.16),y);
  }
  c.stroke();
  for(const end of [-half,half])line(c,speed?5:13,end,28,.86,dim);
  instrumentText(c,speed?'SPD':'ALT',speed?5:41,-half-3.4,9.1,dim,speed?'left':'right');
  c.beginPath();
  const shift=speed?1:45;
  c.moveTo(shift,-7.3);c.lineTo(shift-s*31,-7.3);c.lineTo(shift-s*38,0);
  c.lineTo(shift-s*31,7.3);c.lineTo(shift,7.3);c.closePath();
  c.fillStyle='#0a1c2d6f';c.fill();c.strokeStyle='#c7dde4b3';c.lineWidth=.72;c.stroke();
  instrumentText(c,String(number),speed?17:29,4,11.5,text,'center',600,28,1.035);
  instrumentText(c,speed?'km/h':'m',speed?4:42,half-4.1,8.2,dim,speed?'left':'right');
  c.restore();
}
function bearingTape(c,rect,angle,u){
  at(c,rect,u,w=>{
    const mid=w/2;
    shade(c,mid,7,w*.608,26,.26);
    const gradient=c.createLinearGradient(0,0,w,0);
    for(const [k,v] of [[0,0],[.25,.54],[.50,.8],[.75,.54],[1,0]])gradient.addColorStop(k,'rgba(218,244,255,'+v+')');
    c.beginPath();c.lineWidth=.71;c.strokeStyle=gradient;
    for(let i=-37;i<=37;i++){
      const heading=(Math.floor(angle/5)+i)*5,x=mid+(heading-angle)*w/360;
      if(Math.abs(x-mid)<16)continue;
      const main=heading%45===0;
      c.moveTo(x,2.4);c.lineTo(x,main?9.2:heading%15===0?6.7:4.93);
    }
    c.stroke();
    c.fillStyle='#0c25345e';c.fillRect(mid-14,1,28,13.3);
    c.lineWidth=.57;c.strokeStyle=dim;c.strokeRect(mid-14,1,28,13.3);
    instrumentText(c,rem(Math.round(angle)%360),mid,11.7,11.4,ink,'center',500,24,1.09);
  });
}
export function desktopTapes(c,box,telemetry,layer,starting=false){
  for(const kind of ['speed','altitude']){
    const rect=box.footprints.find(p=>p.kind===kind).rect,n=telemetry[kind];
    layer(kind,rect,[n],()=>tape(c,box,kind,n));
  }
  if(!starting)layer('heading',box.deck.heading,[telemetry.heading],
    ()=>bearingTape(c,box.deck.heading,telemetry.heading,box.deck.u));
}
// Azimuth runs from -180° to +180°. Close contacts sit against the ticks.
// Opposite bearings wrap across the far ends instead of clamping to the sides.
export function contactBearing(a,p,yaw){
  const r=Math.atan2(p.x-a.x,a.z-p.z)-yaw;
  return Math.atan2(Math.sin(r),Math.cos(r))*rad;
}
function contacts(c,box,run,contact,heading){
  const a=run.actor,range=radarRange(a,contact);
  const attackers=new Set(run.threats?.arrows?.filter(b=>b.attacking).map(b=>b.id));
  at(c,box.radar,box.deck.u,w=>{
    const coord=p=>cap(.5+contactBearing(a,p,heading)/360,.013,.987)*w;
    line(c,0,13,w,.51,'#ccedf452');
    c.shadowColor='#08141c';c.shadowBlur=2;
    for(const b of run.units){
      if(b.hp<=0||b.departed)continue;
      const distance=Math.hypot(b.x-a.x,b.z-a.z);
      if(distance>range)continue;
      const x=coord(b),y=10.4-cap(distance/range)*7.02;
      const track=radarTrack(run,b,heading,b.y+(b.center||0)-a.y-(a.center||0),attackers);
      const focus=b===run.target,selected=focus&&run.hard&&!run.occluded;
      const color=track.attacking?gold:selected?text:track.hostile?red:'#89dfcc';
      const r=focus?3.29:b.spec?.boss?2.87:2.24;
      c.save();c.translate(x,y);c.rotate(track.yaw);
      c.fillStyle=color;c.globalAlpha=focus||track.attacking?1:.86;
      c.beginPath();c.moveTo(0,-r);c.lineTo(r*.867,r*.698);c.lineTo(-r*.867,r*.698);c.closePath();c.fill();
      c.restore();
      if(focus){c.strokeStyle=color;c.lineWidth=.77;c.strokeRect(x-4,y-3.6,8,7.2);}
      if(track.altitude)line(c,x-.51,y+track.altitude*(r+.37),1,track.altitude*1.88,color);
    }
    if(contact?.point){
      const x=coord(contact.point);
      c.translate(x,7);c.rotate(.785398);c.lineWidth=1.34;c.strokeStyle=cool;c.strokeRect(-3,-3,6,6);
    }
  });
}
export function desktopContacts(c,box,run,contact,heading,layer){
  layer('radar',box.radar,[radarInkKey(run,contact,heading)],()=>contacts(c,box,run,contact,heading));
}
