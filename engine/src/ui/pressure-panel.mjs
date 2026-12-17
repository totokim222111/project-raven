// Raven MFD. One 528 × 238 texture on the original, seat-fixed display.
// The attitude is the machine's sight pitch. Head roll never tips the horizon.
import {mountReadout} from '../engine/armament.mjs';
import {physicalSlots} from './visor-layout.mjs';
import {flightTelemetry} from './flight-tapes.mjs';

const white='#e4f5f3',ice='#91d9dc',dim='#6c929f',edge='#36515d',signal='#f7b76b',black='#071018';
const names=['RA','LA','RB','LB'];
const cap=v=>Math.min(1,Math.max(0,v));
export function flightPage(run,order=physicalSlots){
  const a=run.actor,t=flightTelemetry(run),pitch=Math.round((run.view?.pitch||0)*180/Math.PI);
  const sockets=order.map(slot=>{
    const w=run.frame.weapons[slot],m=run.mounts[slot];
    if(!w||w.action==='empty'||!m)return {slot,open:true};
    const {ammo,status,ready}=mountReadout(w,m,run);
    const short=(w.part?.id||w.code||w.part?.name||w.name||'').toUpperCase();
    const delay=status&&m.cool>0?Math.ceil(m.cool*10)*.1:0;
    return {slot,short,ammo,status,delay,segments:Math.round(12*cap(ready)),heat:Math.round(10*cap(m.heat||0))};
  });
  const drive=a.stagger?'ACS':a.enDepleted?'EN':a.qb>0?'QB':a.ab?'AB':a.hovering?'HOVER':a.glide?'BOOST':a.grounded?'GROUND':'AIR';
  const contact=run.stage.mission?.inspection?.(run);
  return {...t,pitch,sockets,drive,rate:Math.round((a.vy||0)*3),
    range:contact?Math.round(contact.d*3):null,aligned:!!contact?.linked,
    progress:contact?Math.round(20*cap((run.route?.read||0)/(contact.site.seconds??.48))):0};
}
function text(c,value,x,y,px,color=white,align='left',max=138){
  c.textAlign=align;c.textBaseline='alphabetic';c.fillStyle=color;
  c.font='600 '+px+'px "Chakra Petch","Raven KR",Consolas,"Malgun Gothic",sans-serif';
  c.fillText(String(value),x,y,max);
}
function bar(c,x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h);}
function row(c,s,x,y){
  const active=!s.open,busy=!!s.status,ink=active?(busy?signal:ice):dim;
  bar(c,x,y,146,26,active?'#132933':'#0e1a22');
  bar(c,x,y,4,26,ink);
  text(c,names[s.slot],x+10,y+20,21,ink);
  text(c,s.short||'—',x+139,y+19,18,active?white:dim,'right',90);
  if(!active){
    bar(c,x+27,y+50,92,2,edge);return;
  }
  const value=busy?s.status+(s.delay?' '+s.delay.toFixed(1):''):s.ammo;
  text(c,value,x+135,y+61,busy?24:32,busy?signal:white,'right',125);
  for(let i=0;i<12;i++)bar(c,x+8+i*11,y+70,9,5,i<s.segments?ink:edge);
  if(s.heat>0)bar(c,x+8,y+78,13*s.heat,3,signal);
}
function attitude(c,p){
  c.save();c.translate(264,104);
  c.beginPath();c.arc(0,0,74,0,Math.PI*2);c.clip();
  bar(c,-75,-75,150,150,'#184157');
  const shift=p.pitch*2.2;
  bar(c,-75,shift,150,295,'#493a32');
  for(let i=-90;i<=90;i+=10){
    const y=shift-i*2.2;
    if(Math.abs(y)>61)continue;
    if(!i){bar(c,-76,y,152,2,'#d1f3f8');continue;}
    const w=i%20?26:43;
    bar(c,-w,y,w*2,1.6,'#cbebecae');
    if(i%20===0)text(c,Math.abs(i),w+3,y+5,15,white,'left',22);
  }
  bar(c,-49,-3,32,5,black);bar(c,17,-3,32,5,black);
  bar(c,-47,-2,29,3,signal);bar(c,18,-2,29,3,signal);
  bar(c,-19,0,4,9,signal);bar(c,15,0,4,9,signal);bar(c,-3,-3,6,6,signal);
  c.restore();
  for(let j=-5;j<=5;j++){
    c.save();c.translate(264,104);c.rotate(j*.262);
    bar(c,-1,-82,2,j%2?5:10,j?dim:white);c.restore();
  }
  bar(c,219,0,90,29,black);text(c,String(p.heading).padStart(3,'0')+'°',264,24,27,white,'center');
  const rate=p.rate>0?'+'+p.rate:p.rate;
  text(c,rate+' m/s',264,161,19,white,'center',98);
}
export function startupPage(frame){
  const sockets=physicalSlots.map(slot=>{
    const w=frame.weapons?.[slot];
    if(!w||w.action==='empty')return {slot,open:true};
    return {slot,short:(w.id||w.name).toUpperCase(),ammo:w.chainMax||w.capacity||'∞',segments:12};
  });
  return {sockets,drive:'출격 대기',pitch:0,heading:0,rate:0,altitude:0,speed:0,parked:true};
}
export function paintFlightPage(c,p,labels={}){
  c.save();
  bar(c,0,0,528,238,black);
  for(let i=0;i<4;i++)row(c,p.sockets[i],i%2?9:373,i<2?98:8);
  bar(c,162,0,1,182,edge);bar(c,365,0,1,182,edge);
  if(p.range!=null){
    const colour=p.aligned?signal:ice;
    text(c,p.progress?'연결 중':p.aligned?'접속 대기':'조준',264,43,22,colour,'center');
    text(c,p.range+' m',264,113,42,white,'center',170);
    for(let i=0;i<20;i++)bar(c,185+i*8,148,6,8,i<p.progress?colour:edge);
  }else if(p.parked){
    text(c,'RAVEN',264,63,29,ice,'center');bar(c,193,79,142,2,edge);
    text(c,'00',264,145,67,white,'center');
  }else attitude(c,p);
  bar(c,9,182,510,1,dim);
  const drive=labels[p.drive]??p.drive;
  text(c,drive,264,207,23,['EN','ACS'].includes(p.drive)?signal:ice,'center',179);
  text(c,p.parked?labels.left:p.speed+' km/h',12,207,p.parked?18:23,white,'left',143);
  text(c,p.parked?labels.right:p.altitude+' m',514,207,p.parked?18:23,white,'right',144);
  c.restore();
}
