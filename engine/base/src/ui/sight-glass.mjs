import {drawFlightTapes,flightTapeKey} from './flight-tapes.mjs';
import {missionChecklist} from '../engine/mission-checklist.mjs';
import {radioPortrait,radioSpeaker} from '../engine/radio-voice.mjs';
import {fieldChannels} from '../engine/enemy-radio.mjs';
import {booth,launchLines} from '../content/campaign/transmissions.mjs';
import {bossTransmission} from '../content/campaign/boss-radio.mjs';
import {cockpitLayout,physicalSlots,visorDepth} from './visor-layout.mjs';
import {drawForwardAux} from './forward-aux.mjs';
import {cockpitInk,drawCockpitBore,drawCockpitVitals,projectorText} from './cockpit-glass.mjs';
import {onTarget,sightState} from './target-sight.mjs';
export {glassFootprints,visorDepth,visorWidth} from './visor-layout.mjs';

function line(c,points){
  c.beginPath();for(let i=0;i<points.length;i+=2)i?c.lineTo(points[i],points[i+1]):c.moveTo(points[i],points[i+1]);c.stroke();
}
function checklist(c,rect,rows,scale,ink){
  if(!rows.length)return;
  const [x,y,w,h]=rect,active=rows.find(row=>row.state==='active'),base=y+h*.62;
  const size=Math.max(12.5,10.5/scale),count=active&&active.total>1?active.current+'/'+active.total:'';
  c.save();c.lineWidth=1;c.strokeStyle=ink.trace;
  if(active)line(c,[x+1,base-4,x+4.7,base-7.7,x+8.4,base-4,x+4.7,base-.3,x+1,base-4]);
  else line(c,[x+1,base-4,x+4.4,base-.8,x+8.6,base-6.7]);
  projectorText(c,active?.label||'작전 완료',x+15,base,size,ink.bright,'left',600,w-(count?55:17),'system-ui,sans-serif');
  if(count)projectorText(c,count,x+w-3,base,Math.max(11,9/scale),ink.trace,'right',570,34);
  const y0=base+5.8;
  c.lineWidth=.7;c.strokeStyle=ink.faint;line(c,[x,y0,x+w-3,y0]);
  rows.forEach((row,i)=>{
    const left=x+i*8.4;
    c.lineWidth=row.state==='done'?1.25:.85;
    c.strokeStyle=row.state==='done'?ink.trace:row===active?ink.bright:ink.faint;
    line(c,[left,y0+2.9,left+(row.state==='pending'?1.3:5.3),y0+2.9]);
  });
  c.restore();
}
function splitSpeech(c,text,maxWidth){
  const lines=[];let current='';
  for(const word of text.trim().split(/\s+/)){
    const next=current?current+' '+word:word;
    if(current&&c.measureText(next).width>maxWidth){lines.push(current);current=word;}else current=next;
  }
  if(current)lines.push(current);return lines;
}
function radioSignal(lane,msg,time,reduced){
  if(msg){
    if(lane.packet!==msg){
      lane.packet=msg;lane.on=Math.min(time,Number.isFinite(msg.start)?msg.start:time);
    }
    lane.off=null;
  }else if(lane.packet&&lane.off==null)lane.off=time;
  if(!lane.packet)return null;
  const release=lane.off!=null,reveal=reduced?1:Math.min(1,Math.max(0,(time-lane.on)/.24));
  const light=release?(reduced?0:Math.max(0,1-(time-lane.off)/.16)):1;
  if(!light){lane.packet=null;return null;}
  lane.reveal=reveal;lane.light=light;lane.moving=reveal<1||release;
  return lane;
}
// Budget against the actual per-eye optical field. The viewport is the XR
// render target; devicePixelRatio and the mirrored desktop do not describe it.
export function stereoRasterWidth(eyes,fieldWidth,economy){
  let pixels=0;
  for(const eye of eyes){
    const viewport=eye.viewport,p=eye.projectionMatrix.elements;
    if(!viewport?.z||!viewport.w)continue;
    pixels=Math.max(pixels,fieldWidth/(2*visorDepth)*Math.max(viewport.z*p[0],viewport.w*p[5]));
  }
  if(!pixels)return null;
  return Math.min(economy?1344:1792,Math.max(896,64*Math.ceil(pixels*1.25/64)));
}
export class SightGlass{
  constructor(canvas){
    this.canvas=canvas;canvas.width=1600;canvas.height=1000;
    this.ctx=canvas.getContext('2d');this.setLayout(cockpitLayout);
    this.shortcuts={repair:'R',ab:'F',qb:'Shift',fly:'Space'};this.notice='';
    this.images=new Map();this.channels={ally:{},enemy:{}};
    this.motion=window.matchMedia('(prefers-reduced-motion: reduce)');this.next=-1;this.key='';this.dirty=true;this.mountOrder=physicalSlots;
    document.fonts.load('36px "Gulf Instruments"','APEN0123456789×CS').then(()=>{this.dirty=true;});
  }
  setLayout(layout){
    this.layout=layout;this.radios=layout.radios;this.dirty=true;
    // Match the flat compositing surface to device pixels. XR uses one stable stereo texture.
    const w=layout.width*layout.scale,h=layout.height*layout.scale;
    const density=Math.min(window.devicePixelRatio||1,2,2560/w,1600/h);
    const rasterW=layout===cockpitLayout?(this.stereoWidth??(this.economy?1152:1600)):Math.max(1,Math.round(w*density));
    const rasterH=layout===cockpitLayout?rasterW*5/8:Math.max(1,Math.round(h*density));
    if(this.canvas.width!==rasterW)this.canvas.width=rasterW;
    if(this.canvas.height!==rasterH)this.canvas.height=rasterH;
    const sx=this.canvas.width/layout.width,sy=this.canvas.height/layout.height;
    this.ctx.setTransform(sx,0,0,sy,-layout.x*sx,-layout.y*sy);
  }
  fitStereo(eyes,fieldWidth){
    if(this.layout!==cockpitLayout)return;
    const width=stereoRasterWidth(eyes,fieldWidth,this.economy);
    if(!width||Math.abs(width-(this.stereoWidth??0))<=64)return;
    this.stereoWidth=width;this.setLayout(this.layout);
  }
  image(path){
    if(!path)return null;
    if(this.images.has(path)){const image=this.images.get(path);return image?.complete&&image.naturalWidth?image:null;}
    const image=new Image();this.images.set(path,image);
    image.onload=()=>{if(this.channels.ally.packet?.image===path||this.channels.enemy.packet?.image===path)this.dirty=true;};
    image.onerror=()=>{this.images.set(path,null);};image.src=path;return null;
  }
  primeRadio(run){
    const first=new Set([run.comms.current?.image,run.comms.enemy.current?.image].filter(Boolean));
    if(run.stage.episode===1){
      for(const take of launchLines)first.add(radioPortrait(take.speaker,'./assets/radio/'+booth[take.speaker][1]+'.webp'));
    }
    const paths=new Set(first);
    for(const [name,,face] of Object.values(run.stage.radio))paths.add(radioPortrait(radioSpeaker(name,face),'./assets/radio/'+face+'.webp'));
    for(const spec of Object.values(run.stage.enemies??{})){
      for(let phase=1;phase<=(spec.boss?.phases?.length??0);phase++){
        const line=bossTransmission(run.stage,spec,phase);
        if(line)paths.add('./assets/radio/'+line.face+'.webp');
      }
    }
    for(const key of Object.keys(fieldChannels))paths.add(radioPortrait('intercept-'+key,'./assets/radio/intercept.svg'));
    for(const path of paths)this.image(path);
    // Decode the first senders before the loading cover lifts. Remaining portraits
    // warm in parallel; a missing optional picture never holds the mission open.
    return Promise.allSettled([...first].map(path=>this.images.get(path)?.decode()));
  }
  radio(c,signal,enemy){
    if(!signal)return;
    const {packet:msg,light,reveal}=signal;
    const [x,y,w,h]=this.radios[enemy?'enemy':'ally'];
    const accent=enemy?'#ffc28f':'#a2eff3',px=x+4,py=y+4,ph=h-8,pw=Math.min(w*.26,ph);
    const tx=px+pw+8,available=w-(tx-x)-8;
    c.save();c.globalAlpha=light;
    c.beginPath();
    c.moveTo(x+6,y);c.lineTo(x+w-6,y);c.lineTo(x+w,y+6);c.lineTo(x+w,y+h-5);
    c.lineTo(x+w-5,y+h);c.lineTo(x+5,y+h);c.lineTo(x,y+h-5);c.lineTo(x,y+6);c.closePath();
    c.fillStyle=enemy?'rgba(72,35,29,.53)':'rgba(12,49,60,.49)';c.fill();
    c.strokeStyle=enemy?'rgba(249,171,112,.84)':'rgba(144,226,232,.81)';c.lineWidth=.94;c.stroke();
    c.clip();
    const grad=c.createLinearGradient(px,py,px,py+ph);
    grad.addColorStop(0,enemy?'#6b5047':'#3f6470');grad.addColorStop(1,enemy?'#322428':'#23394b');
    c.fillStyle=grad;c.fillRect(px,py,pw,ph);
    const img=this.image(msg.image);
    if(img){
      const scale=Math.max(pw/img.naturalWidth,ph/img.naturalHeight);
      const dw=img.naturalWidth*scale,dh=img.naturalHeight*scale;
      c.save();c.beginPath();c.rect(px,py,pw,ph);c.clip();
      c.drawImage(img,px+(pw-dw)/2,py+(ph-dh)*.42,dw,dh);c.restore();
    }
    c.strokeStyle=accent;c.lineWidth=.9;
    const scale=this.layout.scale,head=Math.max(13,10.5/scale),divider=head+9;
    line(c,[tx,y+divider,tx+available*(.77+.23*reveal),y+divider]);
    projectorText(c,msg.speaker,tx,y+head+3,head,accent,'left',680,available,'system-ui,sans-serif');
    let size=Math.max(14,11.6/scale),rows;
    const floor=Math.max(11.5,9.6/scale),room=h-divider-5;
    for(;;){
      c.font='610 '+size+'px system-ui,sans-serif';rows=splitSpeech(c,msg.text,available);
      if(rows.length*(size+1)<=room||size<=floor)break;
      size=Math.max(floor,size-.5);
    }
    const n=Math.max(1,Math.floor(room/(size+.4))),visible=rows.slice(0,n);
    if(rows.length>n)visible[n-1]=rows.slice(n-1).join(' ');
    const step=Math.min(size+1.6,room/Math.max(1,visible.length));
    visible.forEach((row,i)=>projectorText(c,row,tx,y+divider+size+i*step,size,'#f4f9f3','left',610,available,'system-ui,sans-serif'));
    c.restore();
  }
  vitals(c,run,ink,time,reduced){
    const box=this.layout,[x,y]=box.vitals,scale=box.vitalScale;
    c.save();c.translate(x,y);c.scale(scale,scale);c.translate(-267,-417);
    drawCockpitVitals(c,run.actor,ink,time,reduced);
    if(!box.projected){
      const key=this.shortcuts.repair;
      if(key&&key!=='터치')projectorText(c,'['+key+']',565,434,10,ink.trace,'left',550,27,'system-ui,sans-serif');
      if(this.notice)projectorText(c,this.notice,417,478,Math.max(12,9.2/(scale*box.scale)),ink.bright,'center',570,296,'system-ui,sans-serif');
    }
    c.restore();
  }
  update(run,keys,contact=null,radarHeading=run.actor.yaw){
    const time=run.arrival?.age??run.time,state=sightState(run),id=onTarget(state)?run.target.id:null;
    if(time<this.lastTime||run.runId!==this.runId){this.next=-1;this.channels={ally:{},enemy:{}};}
    this.lastTime=time;this.runId=run.runId;
    const reduced=this.motion.matches;
    const ally=radioSignal(this.channels.ally,run.comms?.current,time,reduced);
    const enemy=radioSignal(this.channels.enemy,run.comms?.enemy?.current,time,reduced);
    const sweeping=ally?.moving||enemy?.moving;
    const sameRadio=ally?.packet.seq===this.allySeq&&enemy?.packet.seq===this.enemySeq;
    if(!this.dirty&&sameRadio&&state===this.lockState&&id===this.lockId&&time<this.next)return false;
    this.allySeq=ally?.packet.seq;this.enemySeq=enemy?.packet.seq;
    this.lockState=state;this.lockId=id;this.canvas.dataset.lock=state;
    this.next=time+(this.economy?(sweeping?.05:.095):(sweeping?1/34:.075));
    const a=run.actor,target=onTarget(state)?run.target:null,rows=missionChecklist(run);
    // Radar contacts move independently of our craft. Arcs recover on the GPU between raster updates.
    const signature=[run.runId,run.frame.sensor,!!run.arrival,flightTapeKey(run),Math.round(a.hp),Math.round(a.en),
      Math.round(a.impact),!!a.stagger,a.repair,a.enDepleted,a.ab,a.qb>0,a.abPhase,Math.ceil((a.abCharge||0)*25),
      state,id,target&&Math.round(run.targetDistance),target&&Math.round(target.hp),contact?.id,Math.round(radarHeading*100),
      this.mountOrder,this.notice,this.shortcuts.repair,ally?.packet.seq,enemy?.packet.seq,
      Math.floor(time*(sweeping?34:reduced?6:10)),...rows.map(r=>r.id+'/'+r.state+'/'+r.current+'/'+r.total),
      ...run.mounts.map(m=>[m.loaded,m.remaining,m.chainLeft,m.mode].join(','))].join('|');
    if(!this.dirty&&this.key===signature)return false;
    this.dirty=false;this.key=signature;
    const c=this.ctx,box=this.layout,ink=cockpitInk(run.frame.sensor);
    c.clearRect(box.x,box.y,box.width,box.height);c.lineJoin='round';c.lineCap='square';
    if(run.arrival){
      if(box.projected){drawFlightTapes(c,box,run,ink);this.vitals(c,run,ink,time,reduced);}
      this.radio(c,enemy,true);this.radio(c,ally,false);return true;
    }
    checklist(c,box.mission,rows,box.scale,ink);
    c.save();c.translate(400,250);c.scale(box.sightScale,box.sightScale);c.translate(-400,-250);
    drawCockpitBore(c,run,state,ink,box.boreRadius,this.mountOrder);
    if(!box.projected&&target&&!target.spec.elite&&!target.spec.boss){
      projectorText(c,target.spec.name,400,179,Math.max(10.5,8.8/(box.sightScale*box.scale)),ink.trace,'center',550,140,'system-ui,sans-serif');
    }
    c.restore();
    drawFlightTapes(c,box,run,ink);
    drawForwardAux(c,run,contact,ink,box,radarHeading);
    this.vitals(c,run,ink,time,reduced);
    this.radio(c,enemy,true);this.radio(c,ally,false);
    return true;
  }
}
