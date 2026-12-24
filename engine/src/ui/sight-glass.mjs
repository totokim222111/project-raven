import {desktopTools,desktopVitals,desktopTapes,desktopContacts,instrumentText} from './flight-instruments.mjs';
import {helmetTask,helmetVitals,helmetHeading,helmetTape} from './helmet.mjs';
import {radarInkKey} from './course-hud.mjs';
import {bossRows,situationAlert} from './boss-hud.mjs';
import {targetTactic,isAimSocket} from './target-sight.mjs';
import {drawFlightTapes,flightTelemetry,headingDigitsRect} from './flight-tapes.mjs';
import {missionChecklist} from '../engine/mission-checklist.mjs';
import {radioPortrait,radioSpeaker} from '../engine/radio-voice.mjs';
import {fieldChannels} from '../engine/enemy-radio.mjs';
import {booth,launchLines} from '../content/campaign/transmissions.mjs';
import {bossTransmission} from '../content/campaign/boss-radio.mjs';
import {quietElements} from './visor-layout.mjs';
const quietLayers=new Set(quietElements.filter(id=>id!=='tag'));
import {coachMaxWidth,coachPlacement,coachSize,cockpitLayout,lockLostLayout,physicalSlots,promptLayout,quietRatio,quietTrialScale,radioFootprint,readingSpot,topColumnLayout,visorDepth,vrQuiet,vrSlots,vrType,wrapCoach} from './visor-layout.mjs';
import {drawInteractionIcon} from './interaction-icon.mjs';
import {lockLostSeconds} from '../engine/armament.mjs';
import {displayMeters} from '../engine/space.mjs';
import {hudTerms} from './control-terms.mjs';
// DISPLAY-SCALE: every range on the glass is the cockpit reading (world m × 3), rounded to 1 m.
const shownRange=run=>Math.round(displayMeters(run.targetDistance));
// A held target past the capture range (kept up to display 365 m) says so after its range.
const rangeTag=(run,target,marks)=>target.spec.name+' · '+shownRange(run)+' m'+(marks?.outOfRange?' · '+hudTerms.outOfRangeShort:marks?.ricochetRange?' · '+hudTerms.ricochetRange:'');
import {bossNameFresh,columnStatus,drawBossTraits,drawForwardAux,drawTopColumn} from './forward-aux.mjs';
export {bossTraitChips} from './forward-aux.mjs';
import {clearOfRing,cockpitInk,cooldownFraction,drawCockpitBore,drawCockpitVitals,lockCharge,projectorText,salvoInk} from './cockpit-glass.mjs';
import {onTarget,sightState} from './target-sight.mjs';
import {opticalStroke,smoke} from './aux-optics.mjs';
import {hudRed,paintThreats,threatInkKey,threatLabel} from './threat-glass.mjs';
export {glassFootprints,visorDepth,visorWidth} from './visor-layout.mjs';

function line(c,points){
  c.beginPath();for(let i=0;i<points.length;i+=2)i?c.lineTo(points[i],points[i+1]):c.moveTo(points[i],points[i+1]);c.stroke();
}
const amber='#F59E0B',white='#E8F4F8',lostInk='#A0ADB5',tau=2*Math.PI;
const systemFont='system-ui,sans-serif';
const numberFormat=new Intl.NumberFormat('ko-KR');

function arenaCardLayout(box,bench=false){
  // Keep a fixed panel for the entire countdown. Leave Doseon's channel clear
  // on the right. In the cockpit the record is already below the radio.
  const limit=bench&&!box.projected?box.radios.ally[0]-16:Infinity;
  const width=box.projected?546:Math.min(550,box.width-80,limit-box.radios.enemy[0]);
  const center=Math.min(400,limit-width/2);
  const row=box.projected?30:Math.max(22,15/box.scale);
  const y=box.projected?320:box.top+19;
  return {center,x:center-width/2,y,width,row,font:box.projected?vrType.figure:Math.max(16,12/box.scale)};
}
function arenaVersus(glass,run,ink,{center,x,y,width,row,font}){
  const c=glass.ctx,arena=run.stage.arena,gap=28,side=width/2-gap;
  const portrait=glass.image(arena.portrait),picture=portrait?Math.min(62,row*2.55):0;
  const enemy='#'+arena.palette.accent.toString(16).padStart(6,'0');
  const panel=(start,tint)=>{
    c.beginPath();
    c.moveTo(start,y+10);c.lineTo(start,y+4);c.lineTo(start+4,y);c.lineTo(start+side,y);
    c.moveTo(start,y+row*3+.5);c.lineTo(start+side,y+row*3+.5);
    opticalStroke(c,tint,1.15,2.35);
  };
  panel(x,enemy);panel(center+gap,ink.trace);
  if(portrait){
    c.globalAlpha=.88;
    c.drawImage(portrait,x+3,y+(3*row-picture)/2,picture,picture);
    c.globalAlpha=1;
  }
  const label=(text,start,index,size,tint,weight=620,max=side-12)=>
    projectorText(c,text,start,y+row*(index+1)-.5,size,tint,'left',weight,max,systemFont);
  const textX=x+picture+(portrait?10:6),available=side-(textX-x)-2;
  label((run.stage.benchmark?.rank??arena.format)+'   AP '+numberFormat.format(arena.ap),textX,0,font,enemy,720,available);
  label(arena.name,textX,1,font,'#f7faf7',750,available);
  label(arena.frame,textX,2,font,'#e6eced',620,available);
  const friendly=center+gap+7;
  label('RAVEN',friendly,0,font,ink.trace,720);
  label(run.frame.name,friendly,1,font,'#f7faf7',750);
  label(run.stage.benchmark?'지능 벤치　/　도전자':'도전자',friendly,2,font,'#e6eced');
  projectorText(c,'VS',center,y+row*1.94,font,white,'center',780,gap*1.55,systemFont);
}

const pad=([x,y,w,h],n)=>[x-n,y-n,w+2*n,h+2*n];
const bossTraitChipsFor=row=>Boolean(row.resist?.length||row.weak?.length||row.shield||row.emplacement);
// ONB-2b. Coach glyphs: one weight heavier than the HUD labels and a dark halo inside the same
// canvas, so the line holds over floor light, scan beams and booster flame without a backing plate.
function coachText(c,text,x,y,size,color,max){
  c.font='800 '+size+'px '+systemFont;c.textAlign='center';c.textBaseline='alphabetic';c.lineJoin='round';
  c.save();c.shadowColor='rgba(1,6,10,.95)';c.shadowBlur=size*.55;c.lineWidth=Math.max(3,size*.3);
  c.strokeStyle='rgba(2,9,14,.9)';c.strokeText(text,x,y,max);c.restore();
  c.save();c.shadowColor=color;c.shadowBlur=c.touchGlass?0:3;c.fillStyle=color;c.fillText(text,x,y,max);c.restore();
}
// Progress cells drawn as squares (not font glyphs): filled = done.
function progressCells(c,x,y,size,filled,total,color){
  const side=size*.58,step=size*.78;
  c.save();c.lineJoin='miter';
  for(let i=0;i<total;i++){
    const left=x+i*step,top=y-side;
    c.lineWidth=Math.max(2.4,size*.2);c.strokeStyle='rgba(2,9,14,.85)';c.strokeRect(left,top,side,side);
    c.lineWidth=Math.max(1.2,size*.09);c.strokeStyle=color;c.shadowColor=color;c.shadowBlur=2.5;
    if(i<filled){c.fillStyle=color;c.fillRect(left,top,side,side);}
    c.strokeRect(left,top,side,side);c.shadowBlur=0;
  }
  c.restore();
}
const intersects=([x,y,w,h],[l,t,s,v])=>x<l+s&&x+w>l&&y<t+v&&y+h>t;

export function repaintGlass(c,previous,layers,box,full=false,changedRegions=null){
  const dirty=full?[[box.x,box.y,box.width,box.height]]:[];
  if(!full){
    for(const [id,old] of previous){
      const layer=layers.get(id);
      if(!layer||layer.rect.some((value,i)=>value!==old.rect[i]))dirty.push(old.rect);
    }
    for(const [id,layer] of layers){
      const old=previous.get(id);
      if(!old||old.key!==layer.key||layer.rect.some((value,i)=>value!==old.rect[i]))dirty.push(layer.rect);
    }
  }
  if(!dirty.length)return false;
  if(changedRegions)changedRegions.push(...dirty);
  c.save();c.beginPath();
  for(const rect of dirty){c.clearRect(...rect);c.rect(...rect);}
  c.clip();c.lineJoin='round';c.lineCap='square';
  for(const [id,{rect,draw}] of layers){
    if(!dirty.some(d=>intersects(d,rect)))continue;
    // WEAPON-CLASS: the six quiet elements mark their glyphs for the E-07 exception audits (quietElements).
    c.save();c.beginPath();c.rect(...rect);c.clip();c.quietElement=quietLayers.has(id)?id:null;
    try{draw();}finally{c.quietElement=null;c.restore();}
  }
  c.restore();
  return true;
}

function glassLabel(c,text,x,y,size,color,weight,max){
  c.font=weight+' '+size+'px '+systemFont;
  const width=Math.min(max,c.measureText(text).width)+size*.8;
  smoke(c,x-width*.63,y-size*1.6,width*1.26,size*2.15);
  projectorText(c,text,x,y,size,color,'center',weight,max,systemFont);
  return width;
}

// Compare the label and the sight in the same logical plane. Leave room
// for the diamond, capture sweep and the label's dark backing on both sides.
// Keep the usual slot until the horizontal and vertical spans intersect.
export function clearAimReading(box,point,base,width,font){
  if(!point||box.projected)return base;
  // A touch bracket is at most 18 CSS px from its centre. The
  // tracking sweep and outline add 5 px. Desktop can afford more air.
  const s=box.sightScale,clear=(box.scale<1?23:35)/box.scale;
  if(Math.abs(point.x-400)>width*.5*s+clear)return base;
  const y=250+(point.y-250)/s,buffer=clear/s;
  if(y-buffer>=base+font*.55||y+buffer<=base-font*1.45)return base;
  const above=Math.max(91,base-Math.max(52,2*buffer+font*2));
  // Very short screens cannot fit the full jump above the weapon circle.
  // The column allocator takes over when the new slot reaches the boss bar.
  return y-buffer>above+font*.47?above:Math.min(224,Math.ceil(y+buffer+font*1.3));
}
function lockMarks(c,marks,lock,ink,box,readyAge,reduced,reserved,socket,touch){
  const {bore,radius,primary,ring}=marks;
  const trackedPart=socket&&primary&&lock.phase!=='lost',focused=(touch||box.deck)&&primary&&lock.phase!=='lost'&&!socket;
  const ready=lock.phase==='ready',lost=lock.phase==='lost';
  const unit=box.projected?1:1/box.scale;
  const stroke=(color,width)=>opticalStroke(c,color,width*unit,(width+2)*unit);
  c.save();
  c.lineCap='round';
  // Reservations protect instruments from the world-space contact, leaving the
  // secondary ring free to travel across the inside of the capture circle.
  if(primary){
    c.save();
    for(const [x,y,w,h] of reserved){
      c.beginPath();c.rect(box.x,box.y,box.width,box.height);c.rect(x,y,w,h);c.clip('evenodd');
    }
    const {x,y}=primary,r=marks.side/2;
    c.beginPath();
    for(const angle of [0,Math.PI]){
      c.moveTo(x+r*Math.cos(angle-.48),y+r*Math.sin(angle-.48));
      c.arc(x,y,r,angle-.48,angle+.48);
    }
    if(trackedPart){
      // The diamond is pinned to the joint, including its capture progress.
      const edge=Math.max(18*unit,Math.min(r,29*unit));
      c.beginPath();
      for(const d of [-1,1]){
        const gap=edge*.46;
        c.moveTo(x-gap,y+d*(edge-gap));c.lineTo(x,y+d*edge);c.lineTo(x+gap,y+d*(edge-gap));
        c.moveTo(x+d*(edge-gap),y-gap);c.lineTo(x+d*edge,y);c.lineTo(x+d*(edge-gap),y+gap);
      }
      stroke(ready?'#7effe3':'#ffe5a6',ready?2.6:1.9);
      if(!ready&&lock.progress>0){
        c.beginPath();c.arc(x,y,edge+3*unit,-Math.PI/2,tau*lock.progress-Math.PI/2);
        stroke('#7effe3',1.8);
      }
      if(ready){
        c.beginPath();c.arc(x,y,1.85*unit,0,tau);stroke('#cbfff6',1.5);
      }
    }else if(focused){
      // An amber bracket is the target of the guns. Red chevrons
      // outside it warn about a different machine opening fire.
      const outer=Math.max((touch?15:21)*unit,r+3*unit),arm=outer*.54;
      c.beginPath();
      for(const a of [-1,1])for(const b of [-1,1]){
        c.moveTo(x+a*outer,y+b*(outer-arm));c.lineTo(x+a*outer,y+b*outer);c.lineTo(x+a*(outer-arm),y+b*outer);
      }
      stroke(ready?'#ffda67':ink.bright,2.15);
      if(!ready){c.beginPath();c.arc(x,y,outer+3*unit,-Math.PI/2,tau*lock.progress-Math.PI/2);stroke(salvoInk,1.5);}
      if(ready&&touch){
        c.beginPath();c.moveTo(x-4*unit,y-outer-6*unit);c.lineTo(x,y-outer-2*unit);c.lineTo(x+4*unit,y-outer-6*unit);
        stroke('#ffda67',2);
      }
    }else stroke(lost?lostInk:ready?amber:ink.bright,1.35);
    c.restore();
  }
  if(marks.far){
    // DISPLAY-SCALE: an unlockable contact beyond the capture range. Faint broken bracket (four short
    // corners, never the lock arcs), its cockpit range and the out-of-range word below it.
    const {x,y,side}=marks.far,r=side/2,arm=r*.42;
    c.save();
    for(const [rx,ry,rw,rh] of reserved){c.beginPath();c.rect(box.x,box.y,box.width,box.height);c.rect(rx,ry,rw,rh);c.clip('evenodd');}
    c.beginPath();
    for(const sx of [-1,1])for(const sy of [-1,1]){c.moveTo(x+sx*r,y+sy*(r-arm));c.lineTo(x+sx*r,y+sy*r);c.lineTo(x+sx*(r-arm),y+sy*r);}
    stroke(ink.faint,1.15);
    const size=box.projected?vrType.body:Math.max(14,14/box.scale),text=Math.round(displayMeters(marks.far.distance))+' m';
    // MISSILE-2: the two lines keep clear of the weapon arcs and the restore ring around the bore.
    c.font='650 '+size+'px '+systemFont;
    const wide=Math.min(box.projected?150:110,Math.max(c.measureText(text).width,c.measureText(hudTerms.outOfRange).width))+6;
    const lift=clearOfRing([x-wide/2,y+r+size*.05,wide,size*2.4],box,reserved);
    projectorText(c,text,x,y+r+size*1.05+lift,size,ink.muted,'center',650,box.projected?120:90,systemFont);
    projectorText(c,hudTerms.outOfRange,x,y+r+size*2.15+lift,size,ink.muted,'center',600,box.projected?150:110,systemFont);
    c.restore();
  }
  for(const mark of marks.locks??[]){
    if(mark.salvo){
      if(!mark.held){
        // A secondary weapon contact is not the lead solution.
        const d=3.5*unit;
        c.beginPath();c.arc(mark.x,mark.y,d,0,tau);stroke(mark.done?salvoInk:ink.bright,1.55);
        continue;
      }
      // WEAPON-CLASS salvo mark: four yellow corners around the contact, a filling arc while the charge runs, and the
      // rounds dealt to it (all charging weapons added up) as "×N" above the mark, at the E-07 figure size.
      const {x,y}=mark,r=box.projected?16:14*unit,arm=r*.47;
      if(!trackedPart&&!focused){
      c.beginPath();
      for(const sx of [-1,1])for(const sy of [-1,1]){c.moveTo(x+sx*r,y+sy*(r-arm));c.lineTo(x+sx*r,y+sy*r);c.lineTo(x+sx*(r-arm),y+sy*r);}
      stroke(salvoInk,mark.done?1.9:1.4);
      if(!mark.done){c.beginPath();c.arc(x,y,r+3*unit,-Math.PI/2,tau*mark.progress-Math.PI/2);stroke(salvoInk,1.3);}
      }
      const size=box.projected?vrType.figure:Math.max(14,14/box.scale);
      // Keep the quantity on a fixed rail. The leading bracket stays hollow.
      const rail=400+(box.boreRadius+27)*box.sightScale;
      // In the headset the upper ammunition plate stands on that rail: the count goes above it.
      projectorText(c,(socket?'MSL ×':'×')+mark.n,rail,box.projected?vrSlots.ammo.upper-31:250-7*box.sightScale,size,salvoInk,'left',740,box.projected?72:55,systemFont);
      continue;
    }
    // Multi-lock pod: a small diamond per extra contact with its order (2, 3, ...). Amber when complete.
    const {x,y}=mark,r=box.projected?7:6*unit,color=mark.done?amber:ink.bright;
    c.beginPath();c.moveTo(x,y-r);c.lineTo(x+r,y);c.lineTo(x,y+r);c.lineTo(x-r,y);c.closePath();
    stroke(color,mark.done?1.5:1.1);
    if(!mark.done){c.beginPath();c.arc(x,y,r+3*unit,-Math.PI/2,tau*mark.progress-Math.PI/2);stroke(ink.muted,1);}
    const size=box.projected?vrType.body:Math.max(14,14/box.scale);
    projectorText(c,String(mark.n),x+r+3*unit,y-r*.2,size,color,'left',700,40,systemFont);
  }
  if(bore&&radius>0&&(!trackedPart||box.projected)&&!focused){
    c.beginPath();c.arc(bore.x,bore.y,radius,0,tau);opticalStroke(c,ink.color(.63,.26),1*unit,2.15*unit);
  }
  // A physical component carries its own capture progress. A clamped
  // lead ring would paint a second, false weak point on the same machine.
  if(focused&&ring&&ready&&Math.hypot(primary.x-ring.x,primary.y-ring.y)>22*unit){
    // Only show a detached lead pip when it actually clears the target.
    c.beginPath();c.arc(ring.x,ring.y,3*unit,0,tau);stroke('#ffc582',1.6);
  }
  if(ring&&!lost&&!trackedPart&&!focused){
    const {x,y}=ring,r=marks.ringRadius;
    const color=hudRed('secondaryLockRing');
    const pulse=ready&&!reduced?Math.max(0,1-readyAge/.22):0;
    c.beginPath();c.arc(x,y,r,0,tau);stroke(color,1.55+pulse*.95);
    if(!ready&&lock.progress>0){
      c.beginPath();c.arc(x,y,r+3*unit,-Math.PI/2,tau*lock.progress-Math.PI/2);
      stroke(color,2.1);
    }else if(ready){
      // Inward notches leave the point of impact open at every range.
      c.beginPath();
      for(const side of [-1,1]){
        c.moveTo(x+side*r,y);c.lineTo(x+side*(r+3*unit),y);
      }
      stroke(color,1.4+pulse*.8);
    }
  }
  c.restore();
}
const h0=([,,,h])=>h*.62;
// HUD-DECLUTTER: `quiet` (the mission card) sets the label in the regular weight and the trace ink.
function checklist(c,rect,rows,scale,ink,fixed=0,figure=fixed,quiet=false){
  if(!rows.length)return;
  const [x,y,w,h]=rect,active=rows.find(row=>row.state==='active'),base=y+h*.62;
  const size=fixed||Math.max(14,10.5/scale),count=active&&active.total>1?active.current+'/'+active.total:'';
  // VR-HUD-SIZE: headset rows give the label exactly the room left of the count (10 units apart).
  let room=w-(count?(fixed?76:55):17);
  if(fixed&&count){c.font='570 '+figure+'px "Gulf Instruments", system-ui, sans-serif';room=w-18-Math.min(66,c.measureText(count).width)-10;}
  c.save();c.lineWidth=1;c.strokeStyle=ink.trace;
  if(active)line(c,[x+1,base-4,x+4.7,base-7.7,x+8.4,base-4,x+4.7,base-.3,x+1,base-4]);
  else line(c,[x+1,base-4,x+4.4,base-.8,x+8.6,base-6.7]);
  projectorText(c,active?.label||'작전 완료',x+15,base,size,quiet?ink.trace:ink.bright,'left',quiet?560:600,room,'system-ui,sans-serif');
  if(count)projectorText(c,count,x+w-3,base,figure||Math.max(14,10/scale),ink.trace,'right',570,fixed?66:34);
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
// ONB-3-VISUAL: the training checklist shows every condition, each with its own count or time at the right,
// in the same glyphs and inks as the single-row checklist. Returns the bottom of the block.
function checklistRows(c,x,first,w,rows,step,size,figure,ink){
  const active=rows.find(row=>row.state==='active');
  c.save();c.lineWidth=1;
  rows.forEach((row,i)=>{
    const base=first+i*step,count=row.text??(row.total>1?row.current+'/'+row.total:'');
    const tint=row.state==='done'?ink.trace:row===active?ink.bright:ink.muted;
    c.strokeStyle=row.state==='done'?ink.trace:row===active?ink.bright:ink.faint;
    if(row.state==='done')line(c,[x+1,base-4,x+4.4,base-.8,x+8.6,base-6.7]);
    else line(c,[x+1,base-4,x+4.7,base-7.7,x+8.4,base-4,x+4.7,base-.3,x+1,base-4]);
    c.font='570 '+figure+'px "Gulf Instruments", system-ui, sans-serif';
    const room=count?Math.min(w*.58,c.measureText(count).width+2):0;
    projectorText(c,row.label,x+15,base,size,tint,'left',600,w-18-(room?room+10:0),systemFont);
    if(count)projectorText(c,count,x+w-3,base,figure,row.state==='done'?ink.trace:ink.bright,'right',570,room);
  });
  c.restore();
  return first+(rows.length-1)*step;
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
// VR-HUD-SIZE. Headset notice (toast, cinematic skip hint): one 24 unit line in the coach band.
function vrNotice(glass,c,ink,layer,at=null){
  const box=glass.layout,text=glass.systemNotice,y=at??coachPlacement(box,{lines:1}).baselines[0];
  c.font='800 '+vrType.body+'px '+systemFont;
  const width=Math.min(coachMaxWidth(box),c.measureText(text).width+40),x=400-width/2;
  layer('system-notice',[x-4,y-28,width+8,38],[text,Math.round(width),Math.round(y)],()=>{
    smoke(c,x,y-26,width,34,.4);coachText(c,text,400,y,vrType.body,ink.bright,width-16);
  });
}
function vrAlert(glass,c,run,ink,layer,lock,alerts,target,time,reduced){
  const {y,width}=vrSlots.alert,a=run.actor;
  let text='',color=ink.bright;
  if(lock?.hold>0){
    const age=lockLostSeconds-lock.hold,step=Math.floor((age+1e-8)/.10);
    if(reduced||step%2===0){text='LOCK LOST';color=white;}
  }
  // TURRET-VISUAL: an announced shot also lights WARNING; a locked one blinks it with the 6 Hz mark.
  if(!text&&(alerts?.locks?.length||alerts?.shots?.length)){
    const locked=alerts.shots?.find(s=>s.locked);
    text=threatLabel(alerts.locks?.[0]);color=hudRed('warning',locked&&!reduced&&!locked.blink?.45:.95);
  }
  // HUD-DECLUTTER 2: a danger or state notice (ACS overload, a chapter's hazard) under LOCK LOST and WARNING.
  if(!text){
    const situation=situationAlert(run);
    if(situation){text=situation.text;color=situation.danger?hudRed('warning',.95):ink.warning;}
  }
  if(!text){
    const flight=a.abPhase==='charge'?`AB ${Math.round(a.abCharge*100)}%`:a.enDepleted?'EN 재시동':a.ab?'AB':a.hovering?(a.qb>0?'HOVER · QB':'HOVER'):a.abPhase==='recover'?'AB 재점화':a.qb>0?'QB':'';
    const tactic=target?targetTactic(target,a,run):'';
    text=[flight,tactic].filter(Boolean).join(' · ');
    color=a.enDepleted?ink.warning:(tactic==='정면 장갑'||tactic==='도탄 거리')&&!flight?'#ffd393':ink.bright;
  }
  if(!text)return false;
  // HUD-DECLUTTER: the alert slot at the quiet sizes (capitals and digits 30, Hangul 23); WARNING keeps its red and blink.
  const size=(/[A-Z0-9]/.test(text)?vrQuiet.figure:vrQuiet.label)*quietTrialScale();
  layer('vr-alert',[400-width/2-4,y-size-2,width+8,size+8],[text,color],()=>{
    coachText(c,text,400,y,size,color,width);
  });
  return true;
}
// FLOW-FIX B: credit earned during the sortie (run.credit, filled from the settlement's own functions).
const credits=n=>Math.round(n).toLocaleString('en-US');
function creditPop(run,mark,actionClock){
  const feed=run.credit,t=run.time;
  if(!feed)return null;
  const chain=mark?.until>actionClock&&mark.chain>=3?'×'+mark.chain:'';
  const bonus=feed.bonusPop?.until>t?feed.bonusPop:null,bounty=feed.pop?.until>t?feed.pop:null;
  const lead=(figure,tail,dim)=>({figure:[chain,figure].filter(Boolean).join(' · '),tail:tail?'· '+tail:'',dim});
  if(bonus)return {key:['bonus',bonus.at,bonus.amount,chain],...lead('+'+credits(bonus.amount)+' CR',bonus.name,false)};
  if(bounty)return {key:['bounty',bounty.at,bounty.amount,bounty.capped,chain],...lead('+'+credits(bounty.amount)+' CR',bounty.capped?'격파 수당 상한':'',bounty.capped)};
  return chain?{key:['chain',chain],...lead('','',false)}:null;
}
// One centred line: the figures (with the chain count) at the figure size, an optional name at the text size.
function creditLine(c,pop,cx,y,figureSize,textSize,ink,max){
  const gap=textSize*.3,figureFont='720 '+figureSize+'px '+systemFont,textFont='700 '+textSize+'px '+systemFont;
  c.font=figureFont;const fw=c.measureText(pop.figure).width;
  c.font=textFont;const tw=pop.tail?c.measureText(pop.tail).width:0;
  const total=Math.min(max,fw+(tw?gap+tw:0)),squeeze=total/(fw+(tw?gap+tw:0)),left=cx-total/2;
  const color=pop.figure.startsWith('×')&&!pop.figure.includes('CR')?'#ffcf80':ink.bright;
  if(pop.figure)projectorText(c,pop.figure,left,y,figureSize,color,'left',720,fw*squeeze,systemFont);
  if(tw)projectorText(c,pop.tail,left+(fw+gap)*squeeze,y,textSize,pop.dim?ink.muted:ink.bright,'left',700,tw*squeeze,systemFont);
  return total;
}
// HUD-DECLUTTER (2026-12-05, "격파수당은 획득시 잠깐 떴다 사라지면 됨"): the bounty / bonus totals stay off
// the glass until either grows (a kill bounty, an optional goal, an emplacement bonus); then they show for
// creditTotalSeconds, and every further gain extends that. `memo` keeps the last seen totals per feed.
// Returns the run time until which the totals show.
export const creditTotalSeconds=2.6;
export function creditTotalsUntil(memo,feed,time){
  if(memo.feed!==feed||!(time>=memo.time)){memo.feed=feed;memo.bounty=feed.bounty;memo.bonus=feed.bonus;memo.until=-Infinity;}
  let until=memo.until;
  if(feed.bounty>memo.bounty||feed.bonus>memo.bonus)until=time+creditTotalSeconds;
  const popAt=Math.max(feed.pop?.last??feed.pop?.at??-Infinity,feed.bonusPop?.at??-Infinity);
  if(popAt>-Infinity)until=Math.max(until,popAt+creditTotalSeconds);
  Object.assign(memo,{until,bounty:feed.bounty,bonus:feed.bonus,time});
  return until;
}
function creditRows(feed){
  const rows=[{label:'격파 수당',value:credits(feed.bounty)+' / '+credits(feed.limit),dim:feed.bounty>=feed.limit}];
  if(feed.bonus)rows.push({label:'보너스',value:(feed.bonus>0?'+':'')+credits(feed.bonus),dim:false});
  return rows;
}
export class SightGlass{
  constructor(canvas,tiled=false){
    this.canvas=canvas;this.tiled=tiled;this.changedRegions=[];
    this.ctx=canvas.getContext('2d',tiled?{willReadFrequently:true}:undefined);this.setLayout(cockpitLayout);
    this.shortcuts={repair:'R',ab:'F',qb:'Shift',fly:'Space'};this.notice='';this.systemNotice='';
    // Optional coaching line {text, icon?, progress?}. Nothing draws while it is null.
    this.coach=null;
    this.images=new Map();this.channels={ally:{},enemy:{}};
    this.motion=window.matchMedia('(prefers-reduced-motion: reduce)');this.next=-1;this.dirty=true;this.mountOrder=physicalSlots;
    document.fonts.load('36px "Gulf Instruments"','APEN0123456789×CS').then(()=>{this.dirty=true;});
  }
  setLayout(layout){
    this.layout=layout;this.radios=layout.radios;this.dirty=true;
    this.ctx.touchGlass=!!layout.touch;
    this.ctx.instrument=layout.deck?instrumentText:null;
    this.ctx.helmet=layout.projected?instrumentText:null;
    if(layout.deck||layout.projected)Promise.all([500,600].map(n=>document.fonts.load(n+' 21px "Chakra Petch"','AP0123456789'))).then(()=>{this.dirty=true;});
    // Match the flat compositing surface to device pixels. XR uses one stable stereo texture.
    const w=layout.width*layout.scale,h=layout.height*layout.scale;
    const density=Math.min(window.devicePixelRatio||1,2,2560/w,1600/h);
    const rasterW=layout===cockpitLayout?(this.tiled?800:this.stereoWidth??(this.economy?1152:1600)):Math.max(1,Math.round(w*density));
    const rasterH=layout===cockpitLayout?rasterW*5/8:Math.max(1,Math.round(h*density));
    if(this.canvas.width!==rasterW)this.canvas.width=rasterW;
    if(this.canvas.height!==rasterH)this.canvas.height=rasterH;
    const sx=this.canvas.width/layout.width,sy=this.canvas.height/layout.height;
    this.ctx.setTransform(sx,0,0,sy,-layout.x*sx,-layout.y*sy);
  }
  fitStereo(eyes,fieldWidth){
    if(this.layout!==cockpitLayout||this.tiled)return;
    const width=stereoRasterWidth(eyes,fieldWidth,this.economy);
    if(!width||Math.abs(width-(this.stereoWidth??0))<=64)return;
    this.stereoWidth=width;this.setLayout(this.layout);
  }
  image(path){
    if(!path)return null;
    if(this.images.has(path)){const image=this.images.get(path);return image?.complete&&image.naturalWidth?image:null;}
    const image=new Image();this.images.set(path,image);
    image.onload=()=>{if(this.arenaPortrait===path||this.channels.ally.packet?.image===path||this.channels.enemy.packet?.image===path)this.dirty=true;};
    image.onerror=()=>{this.images.set(path,null);};image.src=path;return null;
  }
  primeRadio(run){
    const first=new Set([run.comms.current?.image,run.comms.enemy.current?.image].filter(Boolean));
    if(run.stage.arena?.portrait)first.add(run.stage.arena.portrait);
    if(run.stage.episode===1){
      for(const take of launchLines)first.add(radioPortrait(take.speaker,'./assets/radio/'+booth[take.speaker][1]+'.webp'));
    }
    const paths=new Set(first);
    for(const [name,,face,,,mood] of Object.values(run.stage.radio)){
      const image=run.comms.portrait?run.comms.portrait(name,face,mood).image:radioPortrait(radioSpeaker(name,face),'./assets/radio/'+face+'.webp');
      if(image)paths.add(image);
    }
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
    const lane=enemy?'enemy':'ally';
    const [x,y,w,h]=radioFootprint(this.layout,lane);
    const mirrorFrame=msg.face==='raven-mythos',accent=mirrorFrame?'#ddd6fe':this.layout.projected&&!enemy?'#99e0e9':'#ffc28f',px=x+4,py=y+4,ph=h-8,pw=this.layout.projected&&(!msg.image||msg.face==='raven-handler')?0:Math.min(w*.23,ph);
    const tx=px+pw+8,available=w-(tx-x)-8;
    c.save();c.globalAlpha=light;
    c.beginPath();
    c.moveTo(x+6,y);c.lineTo(x+w-6,y);c.lineTo(x+w,y+6);c.lineTo(x+w,y+h-5);
    c.lineTo(x+w-5,y+h);c.lineTo(x+5,y+h);c.lineTo(x,y+h-5);c.lineTo(x,y+6);c.closePath();
    if(this.layout.projected){
      c.strokeStyle=accent;c.lineWidth=1.1;c.stroke();
    }else opticalStroke(c,'rgba(249,171,112,.82)',1.05,1.7);
    c.clip();
    const grad=c.createLinearGradient(px,py,px,py+ph);
    grad.addColorStop(0,enemy?'#6b5047':'#3f6470');grad.addColorStop(1,enemy?'#322428':'#23394b');
    if(this.layout.projected){
      c.globalAlpha=light*.35;c.fillStyle='#030b15';c.fillRect(x,y,w,h);c.globalAlpha=light;
      c.strokeStyle=accent;c.lineWidth=3;line(c,[enemy?x+w-2:x+2,y+7,enemy?x+w-2:x+2,y+h-7]);
    }else{
      c.globalAlpha=light*.32;c.fillStyle=grad;c.fillRect(px,py,pw,ph);c.globalAlpha=light;
    }
    const hasPortrait=Boolean(msg.image&&msg.face!=='raven-handler');
    const img=hasPortrait?this.image(msg.image):null;
    if(img){
      const [sx,sy,sw,sh]=msg.crop??[0,0,img.naturalWidth,img.naturalHeight];
      const scale=Math.max(pw/sw,ph/sh);
      const dw=sw*scale,dh=sh*scale;
      c.save();c.beginPath();c.rect(px,py,pw,ph);c.clip();
      c.drawImage(img,sx,sy,sw,sh,px+(pw-dw)/2,py+(ph-dh)*.42,dw,dh);c.restore();
    }else if(!hasPortrait&&pw){
      c.beginPath();
      for(let i=0;i<=20;i++){
        const x=px+3+(pw-6)*i/20;
        const height=1+ph*.24*Math.sin(Math.PI*i/20)*Math.abs(Math.sin(i*.77)*Math.cos(i*1.63));
        c.moveTo(x,py+ph/2-height);c.lineTo(x,py+ph/2+height);
      }
      opticalStroke(c,enemy?'#ffc28f':'#a8eddf',1,1.7);
    }
    c.strokeStyle=accent;c.lineWidth=.9;
    const {scale,projected}=this.layout,head=projected?vrType.radio:Math.max(13,10.5/scale);
    const self=projected&&(!msg.receiver||msg.receiver==='레이븐'||msg.receiver==='RAVEN');
    const title=self?msg.speaker:msg.receiver?msg.speaker+' → '+msg.receiver:msg.speaker;
    // VR-HUD-SIZE: at 23 units a long "speaker → receiver" line splits after the arrow instead of squeezing.
    c.font='680 '+head+'px system-ui,sans-serif';
    const split=projected&&c.measureText(title).width>available*1.08&&title.includes(' → ');
    const titleRows=split?[title.slice(0,title.indexOf(' → ')+2),title.slice(title.indexOf(' → ')+3)]:[title];
    const divider=head*titleRows.length+(projected?6:8)+(titleRows.length-1)*5;
    line(c,[tx,y+divider,tx+available*(.77+.23*reveal),y+divider]);
    // A receiver row with no Hangul (e.g. UNREGISTERED) uses the figure size so its capitals reach E-07.
    const rowSize=row=>projected&&!/[가-힣]/.test(row)?vrType.figure:head;
    titleRows.forEach((row,i)=>projectorText(c,row,tx,y+head+3+i*(head+5),rowSize(row),accent,'left',680,available,'system-ui,sans-serif'));
    const size=projected?vrType.radio:Math.max(13,11/scale),step=size+(projected?5:2),perPage=projected?4-titleRows.length:3;
    c.font='610 '+size+'px system-ui,sans-serif';
    const logicalWidth=this.radios[lane][2];
    // Keep authored voice pages at their original wrap width. The projection
    // fits each complete line into the visible column beside the signal slot.
    const wrapWidth=projected&&!pw?available:logicalWidth-(msg.pages&&!hasPortrait?18:20+Math.min(logicalWidth*.23,ph));
    const rows=splitSpeech(c,msg.text,wrapWidth),pages=Math.max(1,Math.ceil(rows.length/perPage));
    const start=Number.isFinite(msg.start)?msg.start:signal.on;
    const seconds=Math.max(.01,msg.duration??(Number.isFinite(msg.until)?msg.until-start:6))/pages;
    const page=Math.max(0,Math.min(pages-1,Math.floor((this.radioAge-start)/seconds)));
    signal.pageAt=page<pages-1?start+(page+1)*seconds:Infinity;
    rows.slice(page*perPage,(page+1)*perPage).forEach((row,i)=>
      projectorText(c,row,tx,y+divider+size+i*step,size,'#f4f9f3','left',610,available,'system-ui,sans-serif'));
    if(pages>1)for(let i=0;i<pages;i++){
      c.beginPath();c.arc(x+w-8-(pages-1-i)*7,y+h-6,i===page?2:1.35,0,Math.PI*2);
      c.strokeStyle=i===page?accent:'#ac9d90';c.lineWidth=.9;c.stroke();
    }
    c.restore();
  }
  vitals(c,run,ink,time,reduced){
    const box=this.layout,[x,y]=box.vitals,scale=box.vitalScale;
    if(box.projected)return helmetVitals(c,run);
    c.save();c.translate(x,y);c.scale(scale,scale);c.translate(-267,-417);
    drawCockpitVitals(c,run.actor,ink,time,reduced||(!run.actor.impact&&!run.actor.stagger),box.projected);
    const identity=run.stage.arena&&!run.arenaCountdown?run.frame.name:'';
    // VR-HUD-SIZE: the headset band has no room under the EN row; the arena versus card names both frames.
    const notice=box.projected?'':this.notice||(run.actor.hovering?(run.actor.qb>0?'HOVER  /  QB':'HOVER'):identity);
    if(notice)projectorText(c,notice,417,box.projected?470:478,box.projected?vrType.figure/scale:Math.max(12,9.2/(scale*box.scale)),ink.bright,'center',570,296,systemFont);
    if(!box.projected){
      const key=this.shortcuts.repair;
      if(!run.stage.mission&&key&&key!=='터치')projectorText(c,'['+key+']',565,434,10,ink.trace,'left',550,27,'system-ui,sans-serif');
    }
    c.restore();
  }
  // FLOW-FIX B. The kill / goal credit sits under the bore in one line with the chain count; the totals
  // sit under the mission block while no enemy radio card holds that corner (HUD-DECLUTTER: only for a
  // moment after they grow, see creditTotalsUntil). Headset: the line takes the
  // coach band when it is free, else the alert slot when that is free (the coach line has priority).
  creditLayers(run,{box,c,ink,layer,local,sight,alertOn,prompt,mark,actionClock}){
    const feed=run.credit;
    if(!feed)return;
    const pop=creditPop(run,mark,actionClock);
    if(pop){
      if(box.projected){
        const ribbon=run.checkpointCue&&run.time-run.checkpointCue.at<1.5;
        const band=Boolean(this.coach?.text||ribbon||this.systemNotice||run.combatComplete);
        const promptRow=prompt?.device==='xr'?'row':null;
        const y=!band?coachPlacement(box,{lines:1,prompt:promptRow}).baselines[0]:!alertOn?vrSlots.alert.y:null;
        if(y!=null){
          const fs=vrType.figure,ts=vrType.body,max=coachMaxWidth(box);
          c.font='720 '+fs+'px '+systemFont;let w=c.measureText(pop.figure).width;
          if(pop.tail){c.font='700 '+ts+'px '+systemFont;w+=ts*.3+c.measureText(pop.tail).width;}
          w=Math.min(max,w);
          const rect=[400-w/2-8,y-fs-3,w+16,fs+11];
          this.reserved.push(rect);this.topInk.credit=rect;
          layer('credit',rect,[...pop.key,Math.round(y),Math.round(w)],()=>creditLine(c,pop,400,y,fs,ts,ink,max));
        }
      }else{
        const rect=local(250,278,300,28);
        this.reserved.push(rect);this.topInk.credit=rect;
        layer('credit',rect,pop.key,sight(()=>creditLine(c,pop,400,298,17,15,ink,290)));
      }
    }
    const shown=run.time<creditTotalsUntil(this.creditMemo??={},feed,run.time);
    if(!shown||this.enemyCard||run.combatComplete||run.stage.checklistAll)return;
    const rows=creditRows(feed),[mx,my,mw,mh]=box.mission;
    if(box.projected){
      // Headset: label 24, figures 31 (E-07), in the corner the enemy card uses, clear of the boss column.
      const x=mx+4,width=220,bonus=rows[1];
      const rect=[mx,101,width+8,bonus?98:66];
      this.reserved.push(rect);this.topInk.creditTotal=rect;
      layer('credit-total',rect,rows.map(r=>[r.label,r.value,r.dim]).flat(),()=>{
        const [bounty]=rows;
        projectorText(c,bounty.label,x,127,vrType.body,bounty.dim?ink.muted:ink.trace,'left',650,width,systemFont);
        projectorText(c,bounty.value,x,160,vrType.figure,bounty.dim?ink.muted:ink.bright,'left',650,width,systemFont);
        if(bonus){
          c.font='650 '+vrType.body+'px '+systemFont;
          const lw=c.measureText(bonus.label).width;
          projectorText(c,bonus.label,x,193,vrType.body,ink.trace,'left',650,lw+1,systemFont);
          projectorText(c,bonus.value,x+lw+10,193,vrType.figure,ink.bright,'left',650,width-lw-10,systemFont);
        }
      });
      return;
    }
    const size=Math.max(14,10.5/box.scale),top=my+mh,x=mx+15,width=mw-17;
    const rect=[mx,top+1,mw,size*1.25*rows.length+size*.5];
    this.reserved.push(rect);this.topInk.creditTotal=rect;
    layer('credit-total',rect,[size,...rows.map(r=>[r.label,r.value,r.dim]).flat()],()=>rows.forEach((row,i)=>{
      const y=top+size*(1.15+1.25*i);
      c.font='600 '+size+'px '+systemFont;
      const lw=c.measureText(row.label).width;
      projectorText(c,row.label,x,y,size,row.dim?ink.muted:ink.trace,'left',600,lw+1,systemFont);
      projectorText(c,row.value,x+lw+size*.5,y,size,row.dim?ink.muted:ink.bright,'left',600,width-lw-size*.5,systemFont);
    }));
  }
  update(run,_keys,contact=null,radarHeading=run.actor.yaw,marks=null){
    const opening=this.openingAge;
    const time=opening??run.arrival?.age??(run.route?.director?.film?run.actionClock:null)??run.flightTime??run.time,state=sightState(run),id=onTarget(state)?run.target.id:null;
    const lock=run.fireControl,phase=lock?.phase,assist=Boolean(lock&&run.hard);
    const assistState=assist?(lock.engaged&&run.target?'tracking':'waiting'):'off';
    if(time<this.lastTime||run.runId!==this.runId){
      this.next=-1;this.channels={ally:{},enemy:{}};this.lockPhase=null;
    }
    this.lastTime=time;this.runId=run.runId;
    this.radioAge=run.comms?.play?run.comms.time:time;
    const reduced=this.motion.matches;
    const friendly=run.comms?.current??(opening==null?run.comms?.narrator:null),hostile=run.comms?.enemy?.current;
    const ally=radioSignal(this.channels.ally,friendly,this.radioAge,reduced||!!run.comms?.play&&!friendly);
    const enemy=radioSignal(this.channels.enemy,hostile,this.radioAge,reduced||!!run.comms?.play&&!hostile);
    const sameRadio=ally?.packet.seq===this.allySeq&&enemy?.packet.seq===this.enemySeq;
    this.enemyCard=Boolean(enemy);
    const compact=this.economy&&this.layout===cockpitLayout;
    const complete=Boolean(run.combatComplete);
    const film=Boolean(run.cinematic&&!run.cinematic.viewOnly)&&!this.layout.projected;
    const intro=run.benchBrief?-1:run.arenaCountdown??0;
    if(!this.dirty&&this.systemNotice===this.lastSystemNotice&&film===this.film&&intro===this.intro&&complete===this.complete&&sameRadio&&state===this.lockState&&id===this.lockId&&phase===this.lockPhase&&
       lock?.id===this.fireContact&&assistState===this.assistState&&
       this.radioAge<Math.min(ally?.pageAt??Infinity,enemy?.pageAt??Infinity)&&time<this.next)return false;
    // A switch to radio-only glass invalidates the *entire* sight. A
    // partial repaint can leave arcs from a previous target outside its bounds.
    const filmChanged=this.film!==film;
    this.film=film;
    this.intro=intro;this.complete=complete;this.arenaPortrait=intro?run.stage.arena.portrait:null;
    this.allySeq=ally?.packet.seq;this.enemySeq=enemy?.packet.seq;
    if(phase==='ready'&&(this.lockPhase!==phase||this.lockId!==id))this.readyAt=time;
    const readyAge=phase==='ready'?time-this.readyAt:Infinity;
    this.lockState=state;this.lockId=id;this.canvas.dataset.lock=state;
    this.lockPhase=phase;this.fireContact=lock?.id;this.assistState=assistState;
    if(lock){
      this.canvas.dataset.fireControl=phase;
      this.canvas.dataset.assist=String(assist);
      this.canvas.dataset.assistState=assistState;
      this.canvas.dataset.fireContact=lock.id??'';
    }else delete this.canvas.dataset.fireContact;
    const movingLock=phase==='tracking'||phase==='lost'||readyAge<.22;
    const prompt=this.interaction,promptKey=prompt&&[prompt.action,prompt.device,prompt.control,prompt.label,Math.floor((prompt.progress??0)*100),reduced?0:Math.floor(time*24)].join('/');
    this.next=time+(movingLock||run.actor.ab||this.threats?.hits.length||prompt?this.tiled?.05:1/24:compact?.074:.05);
    const a=run.actor,target=onTarget(state)?run.target:null,rows=missionChecklist(run);
    const c=this.ctx,box=this.layout,ink=cockpitInk(box.projected?0xd6e9f4:box.deck?0xc9e0ec:lock?0x85d8d3:run.frame.sensor),layers=new Map();
    const layer=(id,rect,key,draw)=>{
      if(opening!=null){
        // The narrator uses the lower glass until the HUD transfers to the pilot.
        const at=({speed:2.2,altitude:2.2,heading:2.2,bore:3.6,radar:7.6})[id];
        if(at==null||opening<at)return;
      }
      layers.set(id,{rect,key:key.join('|'),draw});
    };
    const bounds=(kind,n=6)=>pad(box.footprints.find(p=>p.kind===kind).rect,n);
    const scale=box.sightScale,sx=x=>400+(x-400)*scale,sy=y=>250+(y-250)*scale;
    const local=(x,y,w,h)=>pad([sx(x),sy(y),w*scale,h*scale],5);
    this.lastSystemNotice=this.systemNotice;
    if(box.projected&&this.systemNotice){
      // VR-HUD-SIZE: one 24 unit line in the coach band (a chapter may move it with the y argument).
      // The title card of a scene takes the lower band: the skip hint stands on top of it.
      vrNotice(this,c,ink,layer,run.route?.director?.film?286:null);
    }
    // The handset and the lenses share one range test. Only suppress flight
    // readouts for a safe close approach to an actual instrument.
    const atStation=box.projected&&run.route&&!run.combatComplete&&run.route.step?.kind!=='flight'&&
      (!!run.stage.mission?.inspection?.(run)||(run.route.haul?.insert!=null&&run.route.haul.release==null));
    const telemetry=flightTelemetry(run);
    // HUD-TOP: one top column for the boss row(s), the status line and the scan chips.
    // HUD-DECLUTTER: the boss tactic line is gone (columnStatus), so a telegraph alone no longer opens the column.
    // HUD-DECLUTTER 2: on the flat glass a chapter notice returns to the column status line (it opens the column, as before).
    const bosses=bossRows(run,target),situation=box.projected?null:situationAlert(run);
    const column=!run.arenaCountdown&&(bosses.length||situation||run.bossIntrusion)?topColumnLayout(box,{rows:bosses.length}):null;
    this.column=column;
    if(box.deck&&!film&&!run.arrival){
      this.headingDigits=intro?null:box.deck.heading;
      desktopTapes(c,box,telemetry,layer,intro);
      desktopVitals(c,box,run,this,layer);
      desktopTools(c,box,run,this.mountOrder,layer,this.padKeys);
    }else if(!film&&(!run.arrival||box.projected)){
      for(const [kind,key] of [['speed','speed'],['altitude','altitude'],['heading','heading']]){
        if(atStation){this.headingDigits=null;continue;}
        const fold=kind==='heading'&&Boolean(column?.foldHeading);
        if(kind==='heading')this.headingDigits=fold||intro?null:headingDigitsRect(box);
        if(!intro||kind!=='heading')layer(kind,bounds(kind,11),[telemetry[key],fold],()=>{
          if(!box.projected)return drawFlightTapes(c,box,run,ink,kind,fold);
          if(kind==='heading')return helmetHeading(c,telemetry.heading,fold);
          helmetTape(c,telemetry[key],kind==='speed');
        });
      }
      const [vx,vy,vw,vh]=box.vitals,readout=[vx-13,vy-11,vw+34,vh+22];
      layer('vitals',readout,[Math.ceil(a.hp),Math.round(a.en),a.repair,Math.round(a.impact),!!a.stagger,a.enDepleted,a.hovering,a.qb>0,a.ab,run.frame.qb?.cost,this.notice,
        this.shortcuts.repair,run.stage.arena&&intro,!reduced&&(a.stagger||a.impact>0)&&Math.floor(time*10)],()=>this.vitals(c,run,ink,time,reduced));
    }
    this.reserved=[];this.topInk={};
    if(!film&&!run.arrival){
      this.flightLayers({run,contact,radarHeading,marks,state,target,lock,phase,readyAge,movingLock,rows,prompt,promptKey,time,reduced,
        box,c,ink,scale,sx,sy,local,layer,bounds,column,bosses,situation,atStation});
    }
    if(intro){
      const card=arenaCardLayout(box,!!run.stage.benchmark),{x,y,width,row,font}=card,size=Math.max(42,(box.projected?19:font)*3.4);
      layer('arena-versus',[x-7,y-6,width+14,row*3+15],[run.stage.id,run.frame.name],()=>arenaVersus(this,run,ink,card));
      if(!run.benchBrief)layer('arena-count',[346,250-size*.64,108,size*1.1],[intro],()=>
        projectorText(c,String(intro),400,250+size*.32,size,white,'center',760,80,systemFont));
    }
    if(film)run.stage.mission?.filmGlass?.(run,c,box,layer,reduced);
    const checkpoint=run.checkpointCue;
    if(!film&&checkpoint&&run.time-checkpoint.at<1.5){
      const [x,y,w]=box.vitals,center=x+w/2,baseline=box.projected?coachPlacement(box,{lines:1}).baselines[0]:y-16;
      layer('checkpoint-ribbon',box.projected?[center-96,baseline-26,192,32]:[center-69,baseline-17,138,24],[checkpoint.id,checkpoint.at],()=>{
        projectorText(c,'체크포인트',center,baseline,box.projected?vrType.body:13/box.scale,ink.bright,'center',720,180,systemFont);
      });
    }
    for(const [lane,signal] of [['enemy',enemy],['ally',ally]]){
      if(!signal)continue;
      if(this.radioAge>=signal.pageAt){signal.pageVersion=(signal.pageVersion??0)+1;signal.pageAt=Infinity;}
      layer(lane,bounds(lane,12),[signal.packet.seq,signal.packet.text,signal.pageVersion,Math.round(signal.reveal*12),Math.round(signal.light*16)],
        ()=>this.radio(c,signal,lane==='enemy'));
    }
    if(opening!=null){
      const scan=Math.floor(Math.max(0,opening-1.2)*48);
      if(opening<1.8){
        const start=box.y+box.height*.66;
        const y=start+(66-start)*Math.min(1,scan/29);
        layers.set('opening-sweep',{rect:[75,y,650,2],key:String(scan),draw:()=>{
          c.fillStyle='rgba(131,229,216,.34)';c.fillRect(75,y,650,2);
        }});
      }
      const label=opening>=10.8?'UNREGISTERED':opening>=8.6&&opening<11?'신경망 동기화':opening>=2.2&&opening<4.8?'센서 점검':'';
      const spot=box.projected?{rect:[28,26,330,40],x:30,y:58,size:vrType.figure}:{rect:[89,76,250,33],x:92,y:103,size:16};
      if(label)layers.set('opening-status',{rect:spot.rect,key:label,draw:()=>
        projectorText(c,label,spot.x,spot.y,spot.size,ink.bright,'left',650,spot.rect[2]-6,systemFont)});
    }
    const full=filmChanged||this.dirty||this.ink!==ink||this.paintRun!==run.runId;
    this.changedRegions.length=0;
    const changed=repaintGlass(c,this.layers??new Map(),layers,box,full,this.changedRegions);
    this.layers=layers;this.ink=ink;this.paintRun=run.runId;this.dirty=false;
    return changed;
  }
  flightLayers({run,contact,radarHeading,marks,state,target,lock,phase,readyAge,movingLock,rows,prompt,promptKey,time,reduced,
    box,c,ink,scale,sx,sy,local,layer,bounds,column,bosses,situation,atStation}){
    const mission=box.mission,q=quietTrialScale();
    const callsign=run.stage.mission?.callsign&&run.callsign;
    const [mx,my,mw,mh]=mission;
    if(atStation){
      // The object already identifies itself in space.
    }else if(run.stage.checklistAll){
      // Training: a heading (subject and time left) above every condition row (VR: label and count 24, E-07).
      const heading=run.stage.mission?.heading?.(run)??'';
      const size=box.projected?vrType.body:Math.max(14,10.5/box.scale),step=box.projected?30:Math.round(size*13)/10;
      const head=box.projected?my+28:my+mh*.62,first=heading?head+(box.projected?36:step):head;
      const bottom=first+(rows.length-1)*step+size*.3;
      // Headset: the block stops short of the top column (boss row, status, chips at 260–540).
      const width=box.projected?Math.min(mw,237-mx):mw;
      const rect=pad([mx,my-17,width,bottom-my+17],5);
      this.reserved.push(rect);this.topInk.mission=rect;
      layer('mission',rect,[heading,...rows.map(r=>[r.id,r.state,r.current,r.total,r.text,r.label])],()=>{
        if(box.projected){c.fillStyle='rgba(4,14,23,.43)';c.fillRect(mx,my+1,width+3,bottom-my);}
        if(heading)projectorText(c,heading,mx+15,head,size,box.projected?'#c2e0e7':ink.trace,'left',650,width-18,systemFont);
        checklistRows(c,mx,first,width,rows,step,size,size,ink);
      });
    }else layer('mission',pad([mx,my-17,mw,mh+24],5),[callsign,...rows.map(r=>[r.id,r.state,r.current,r.total,r.label])],()=>{
      if(box.projected){
        // VR-HUD-SIZE / HUD-DECLUTTER: callsign 30, checklist row 23, count 25 (E-07, the quiet sizes) in the
        // top-left block, regular weight in the trace ink and the rows closer together.
        const [x,y,w]=mission;
        if(run.route)return helmetTask(c,rows,box);
        if(callsign&&!run.route)projectorText(c,callsign,x+15,y+27,vrQuiet.figure*q,ink.trace,'left',560,w-15,systemFont);
        checklist(c,[x,y+(callsign&&!run.route?59:38)-h0(mission),Math.min(w,234-x),mission[3]],rows,box.scale,ink,vrQuiet.label*q,vrQuiet.count*q,true);
        return;
      }
      // HUD-DECLUTTER: the flat card keeps its 14 px floor; the callsign shrinks by the headset ratio.
      // (the size trial scales the flat rows from their 14 px floor; at 1 the arguments are the old defaults)
      const flatRow=q===1?0:Math.max(14,10.5/box.scale)*q,flatCount=q===1?0:Math.max(14,10/box.scale)*q;
      if(!callsign){checklist(c,mission,rows,box.scale,ink,flatRow,flatCount,true);return;}
      const [x,y,w,h]=mission,tag=box.projected?16:12/box.scale*quietRatio.figure*q,step=Math.max(12.5,10.5/box.scale);
      const baseline=Math.max(box.y+tag+2/box.scale,y+h*.62-step-4/box.scale);
      projectorText(c,callsign,x+15,baseline,tag,ink.trace,'left',560,w-15,systemFont);
      checklist(c,[x,baseline+step+4/box.scale-h*.62,w,h],rows,box.scale,ink,flatRow,flatCount,true);
    });
    const scanSize=box.projected?vrType.body/scale:Math.max(13,10/(scale*box.scale));
    const scanWidth=Math.max(208,250/scale/box.scale);
    // VR-HUD-SIZE: on the headset a line without Hangul uses the figure size (capitals and digits reach
    // E-07). A meter reading keeps its label and bar there; its figure (e.g. the train speed) stays flat-only,
    // since label and figure at E-07 do not fit between the radio cards and the bar already shows the ratio.
    const readingText=l=>l.text;
    const readingSize=l=>box.projected&&!/[가-힣]/.test(l.text)?vrType.figure/scale:scanSize;
    // HUD-TOP: a boss shown in the column has no separate name tag; its range moves to the S1 label.
    const columnBoss=Boolean(column&&target&&bosses.some(b=>b.id===target.id));
    const touch=!box.projected&&typeof document!=='undefined'&&document.body?.classList?.contains('touch-play');
    const socket=isAimSocket(target);
    const tagged=Boolean(lock&&target&&!columnBoss&&(!socket||box.projected||marks?.outOfRange));
    // Headset: the tag sits just above the bore (logical 182); with the top column up it moves into the
    // column's free S3 or S2 slot instead (drawn by the column, see tagInColumn below).
    const tagSpot=box.projected?250+(182-250)/scale:150;
    const label=run.scanLabel;
    // The mission reading sits above the bore (it used to share the upper ammo row at local 184).
    // Where the column reaches down into that spot (headset), a fixed reading joins the column's S2.
    const spot=readingSpot(scanSize,tagged,box);
    const scanY=label&&label.meter==null&&!tagged
      ?clearAimReading(box,marks?.primary,spot,scanWidth+scanSize,scanSize):spot;
    const labelInColumn=Boolean(label&&column&&column.bottom+3>sy(scanY-scanSize*1.15));
    const status=column?columnStatus(run,radarHeading,labelInColumn&&label.meter==null?label:null,situation):null;
    if(marks&&!atStation){
      const points=[marks.primary,marks.ring,marks.bore,...(marks.locks??[])].filter(Boolean);
      for(const m of marks.locks??[])if(m.salvo&&m.held)
        points.push({x:sx(box.boreRadius+427)+(box.projected?72:55),y:sy(215)});
      if(marks.far){const r=marks.far.side/2,size=box.projected?vrType.body:Math.max(14,14/box.scale);
        points.push({x:marks.far.x-Math.max(r,box.projected?75:55),y:marks.far.y-r},{x:marks.far.x+Math.max(r,box.projected?75:55),y:marks.far.y+r+size*2.6});}
      const margin=Math.max(marks.radius||0,(marks.side||0)*.95)+32/box.scale;
      const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
      const left=Math.max(box.x,Math.min(...xs)-margin),right=Math.min(box.x+box.width,Math.max(...xs)+margin);
      const top=Math.max(box.y,Math.min(...ys)-margin),bottom=Math.min(box.y+box.height,Math.max(...ys)+margin);
      const reserved=box.footprints.filter(({kind})=>kind==='weapon'||kind==='vitals'||kind==='health'||kind==='speed'||kind==='altitude'||
        kind==='enemy'&&this.channels.enemy.packet||kind==='ally'&&this.channels.ally.packet||
        kind==='threats'&&column).map(({kind,rect})=>kind==='threats'?column.rect:rect);
      if(target&&tagged&&!(box.projected&&column)){
        const labelSize=(box.projected?vrType.body/scale:Math.max(13,11/(scale*box.scale)))*q,tagY=box.projected?tagSpot:150;
        reserved.push([sx(255),sy(tagY-labelSize),290*scale,scale*(labelSize+14)]);
      }
      if(lock.hold>0&&!box.projected)reserved.push(lockLostLayout(box).rect);
      if(run.scanLabel&&!labelInColumn){
        const size=readingSize(run.scanLabel);c.font='650 '+size+'px '+systemFont;
        const w=(Math.min(scanWidth,c.measureText(readingText(run.scanLabel)).width)+size*.8)*scale;
        reserved.push([400-w/2,sy(scanY-size),w,1.3*size*scale]);
      }
      if(right>left&&bottom>top)layer('lock',[left,top,right-left,bottom-top],
        [lock.id,phase,touch,socket,lock.engaged,Math.floor(lock.progress*100),movingLock&&Math.floor(time*24),Math.round(marks.side),Math.round(marks.radius),
          points.map(p=>[Math.round(p.x),Math.round(p.y)]),reserved,lock.engaged,Math.round(marks.ringRadius),
          marks.far&&[marks.far.id,Math.round(displayMeters(marks.far.distance))],(marks.locks??[]).map(m=>[m.id,m.n,m.done,m.held,Math.floor(m.progress*8)])],
        ()=>lockMarks(c,marks,lock,ink,box,readyAge,reduced,reserved,socket,touch));
    }
    const sight=draw=>()=>{
      c.translate(400,250);c.scale(scale,scale);c.translate(-400,-250);draw();
    };
    const a=run.actor;
    const bossTarget=Boolean(target?.spec.boss),bossTagY=Math.min(143,250-box.boreRadius-37);
    if(!atStation&&!run.stage.mission?.hideBore?.(run))layer('bore',box.projected?local(180,140,440,201):local(210,140,385,201),[state,touch,target?.id,target&&shownRange(run),Math.round(target?.hp??0),
      Math.round(target?.impact??0),!!target?.stagger,target&&targetTactic(target,a,run),a.enDepleted,a.ab,a.hovering,a.qb>0,a.abPhase,Math.round((a.abCharge??0)*100),
      this.mountOrder,run.emptyHands,run.emptyHands&&Math.round(cooldownFraction(run,0)*40),...run.mounts.map((m,i)=>[m.loaded,m.remaining,m.chainLeft,m.mode,box.projected&&['vent','chainReset','reload'].includes(m.mode)?Math.ceil(10*m.cool):0,Math.floor(lockCharge(run.frame.weapons[i],m)*72)])],
      sight(()=>drawCockpitBore(c,run,lock&&state==='locked'?'tracked':state,ink,box.boreRadius,this.mountOrder,box.projected,touch)));
    const mark=run.actionMark,actionClock=run.actionClock??run.time;
    if(mark?.until>actionClock){
      const chain=mark.chain>=3,finish=mark.mark==='kill',point=mark.mark==='weak',glanced=mark.mark==='ricochet';
      const alpha=Math.min(1,(mark.until-actionClock)/Math.min(.11,mark.markSeconds));
      const color=glanced?'#d2e2ec':chain||point||mark.mark==='stagger'?'#ffcf80':finish?'#85f1e4':'#f4ffff';
      layer('strike',local(332,213,136,108),[mark.at,mark.mark,mark.chain,Math.round(alpha*16)],sight(()=>{
        c.globalAlpha=alpha;c.strokeStyle=color;c.lineWidth=finish||point?1.8:glanced?1.2:1.35;
        c.beginPath();
        if(glanced){
          for(const x of [-1,1]){
            c.moveTo(400+x*13,250-7);c.lineTo(400+x*21,250);c.lineTo(400+x*13,250+7);
          }
          c.stroke();
          projectorText(c,hudTerms.ricochet,400,box.projected?288:284,box.projected?vrType.body/scale:13.5,color,'center',700,80,systemFont);
        }else{
          const radius=point?24:finish?29:mark.mark==='heavy'?21:16;
          for(const x of [-1,1])for(const y of [-1,1]){
            c.moveTo(400+x*radius,250+y*radius);
            c.lineTo(400+x*(radius-(finish?9:5)),250+y*(radius-(point?0:finish?9:5)));
            if(finish||point)c.lineTo(400+x*(radius-(point?9:0)),250+y*(radius-11));
          }
          if(mark.mark==='stagger'){c.moveTo(425,250);c.arc(400,250,25,0,2*Math.PI);}
          c.stroke();
          if(chain&&!run.credit)projectorText(c,'×'+mark.chain,400,box.projected?300:298,box.projected?vrType.figure/scale:17,color,'center',720,box.projected?90:65,systemFont);
        }
      }));
    }
    if(this.assistState!=='off'){
      const y=250-box.boreRadius-3,size=Math.max(10.5,9/(scale*box.scale));
      const color=this.assistState==='tracking'?ink.bright:ink.muted;
      if(box.projected){
        // HUD-TOP: the headset cannot carry readable Latin type here (the top column needs the band),
        // so two small chevrons sit on the empty upper arc of the bore circle instead.
        layer('assist',local(350,180,100,20),[this.assistState],sight(()=>{
          c.save();c.lineJoin='round';c.lineCap='round';
          for(const side of [-1,1]){
            const a=-Math.PI/2+side*.55,x=400+Math.cos(a)*box.boreRadius,cy=250+Math.sin(a)*box.boreRadius+5;
            c.beginPath();c.moveTo(x-4,cy-2.5);c.lineTo(x,cy+2);c.lineTo(x+4,cy-2.5);opticalStroke(c,color,1.6,3);
          }
          c.restore();
        }));
      }else{
        // HUD-TOP: ten units lower, between the reading line and the bore circle.
        layer('assist',local(358,y-size-2,84,size+8),[size,y,this.assistState],sight(()=>
          projectorText(c,'ASSIST',400,y,size,color,'center',700,84,systemFont)));
      }
    }
    const readingLabel=labelInColumn?null:label;
    // HUD-TOP: course markers (flat DOM and headset) steer around these drawn boxes.
    const reservedTop=this.reserved,topInk=this.topInk={};
    if(column){reservedTop.push(topInk.column=column.rect);reservedTop.column=column.rect;}
    const tagInColumn=Boolean(box.projected&&column&&tagged);
    if(tagged&&!tagInColumn){
      const labelSize=(box.projected?vrType.body/scale:Math.max(13,11/(scale*box.scale)))*q;
      c.font='560 '+labelSize+'px '+systemFont;
      const w=Math.min(box.projected?330:290,c.measureText(rangeTag(run,target,marks)).width)*scale;
      reservedTop.push(topInk.tag=[400-w/2,sy((bossTarget&&!box.projected?bossTagY:tagSpot)-labelSize*.82),w,scale*labelSize*.95]);
    }
    if(readingLabel){
      const size=readingSize(readingLabel);c.font='650 '+size+'px '+systemFont;
      const w=(Math.min(scanWidth,c.measureText(readingText(readingLabel)).width)+size*1.2)*scale;
      reservedTop.push(topInk.reading=[400-w/2,sy(scanY-size*1.25),w,size*(readingLabel.meter!=null&&!box.projected?2.4:1.7)*scale]);
    }
    if(this.assistState!=='off'){
      const size=Math.max(10.5,9/(scale*box.scale)),y=250-box.boreRadius-3;
      topInk.assist=box.projected?[sx(400-44),sy(187),88*scale,10*scale]:[sx(400-size*2.3),sy(y-size*.74),size*4.6*scale,size*.78*scale];
    }
    if(tagged&&!tagInColumn||readingLabel||!lock&&!box.projected&&target&&!target.spec.elite&&!target.spec.boss)
      layer('reading',local(400-Math.max(165,scanWidth*.67),68,Math.max(330,scanWidth*1.34),Math.max(155,scanY-53)),
        [target?.id,target&&shownRange(run),tagged,marks?.outOfRange,marks?.ricochetRange,readingLabel?.text,readingLabel?.color,readingLabel?.meter,readingLabel?.value,scanY],sight(()=>{
          if(tagged&&!tagInColumn){
            const labelSize=(box.projected?vrType.body/scale:Math.max(13,11/(scale*box.scale)))*q;
            // HUD-DECLUTTER: the tag is at the E-07 floor already; regular weight and the trace ink instead.
            c.quietElement='tag';
            try{projectorText(c,rangeTag(run,target,marks),400,bossTarget&&!box.projected?bossTagY:tagSpot,labelSize,marks?.outOfRange?ink.muted:marks?.ricochetRange?ink.warning:ink.trace,'center',560,box.projected?330:290,systemFont);}
            finally{c.quietElement=null;}
          }
          if(readingLabel){
            const label=readingLabel;
            // Without the column (a chapter that draws its own boss glass) the old tag spot stays.
            const y=bossTarget&&!column&&scanY===spot&&label.meter==null?bossTagY+(tagged?21:0):scanY;
            if(box.projected){
              // VR-HUD-SIZE: one line; a meter reading adds a 3-unit bar under it (see readingSize).
              const text=readingText(label),size=readingSize(label);
              glassLabel(c,text,400,y,size,label.color,650,scanWidth);
              if(label.meter!=null){
                const left=351,width=98,barY=y+5;
                c.fillStyle='#926945';c.fillRect(left,barY,width,2);
                c.fillStyle=label.color;c.fillRect(left,barY-.5,width*label.meter,3);
              }
            }else{
            glassLabel(c,label.text,400,y,scanSize,label.color,650,scanWidth);
            if(label.meter!=null){
              const left=351,width=98,barY=y+9;
              c.fillStyle='rgba(8,15,24,.85)';c.fillRect(left-1,barY-1,width+2,6);
              c.fillStyle='#926945';c.fillRect(left,barY,width,2);
              c.fillStyle=label.color;c.fillRect(left,barY,width*label.meter,4);
              projectorText(c,label.value,left+width+7,barY+5,scanSize*.91,label.color,'left',650,74);
            }
            }
          }
          else if(!lock&&target)projectorText(c,target.spec.name,400,179,Math.max(10.5,8.8/(scale*box.scale)),ink.trace,'center',550,140,systemFont);
        }));
    const scan=run.bossScan?.until>run.time?run.bossScan:null;
    const scanRow=scan&&!run.combatComplete?scan.rows.find(r=>r.id===target?.id)??scan.rows[0]:null;
    if(scan&&!run.combatComplete&&!column){
      const row=scan.rows.find(r=>r.id===target?.id)??scan.rows[0];
      if(row.emplacement){
        // TURRET-PLACE: an emplacement row (no boss column) shows only for the turret being targeted (its name is
        // already on the range tag), one line above the tag and the mission reading, at the tag size (E-07 on the
        // headset). The headset keeps the traverse only, so the line stays between the radio cards and under the
        // heading tape.
        if(target&&row.id===target.id){
          const vr=box.projected,size=vr?vrType.body/scale:Math.max(13,11/(scale*box.scale)),step=size*1.32;
          const base=readingLabel?scanY:tagged&&!tagInColumn?tagSpot:null;
          const y=base==null?scanY:base-step,max=vr?300:460,top=y-size-4,height=size*1.45;
          layer('boss-scan',local(400-max/2,top,max,height),[scan.at,row.id,Math.round(y),Math.round(size*4)],
            sight(()=>drawBossTraits(c,row,400,y,size,'',ink,max,vr)));
          reservedTop.push(topInk.scan=[400-max*scale/2,sy(top),max*scale,height*scale]);
        }
      }else{
        const onTag=Boolean(lock&&target&&row.id===target.id&&target.spec.boss);
        const size=Math.max(14,11.5/(scale*box.scale));
        const y=onTag?bossTagY-size-5:bossTagY;
        if(bossTraitChipsFor(row))layer('boss-scan',local(170,y-size-6,460,size+12),
          [scan.at,row.id,onTag,Math.round(y),Math.round(size*4)],
          sight(()=>drawBossTraits(c,row,400,y,size,onTag?'':row.name,ink)));
      }
    }
    const alerts=this.threats;
    if(alerts&&(alerts.arrows.length||alerts.locks.length||alerts.hits.length||alerts.bullet||alerts.shots?.length||alerts.others?.length)){
      const targetReading=tagged||!!readingLabel;
      const bossReading=tagged&&Boolean(target?.spec.boss);
      const raised=!!readingLabel&&scanY<spot;
      layer('alerts',local(195,70,410,360),[threatInkKey(alerts,time,reduced),targetReading,bossReading,raised],
        sight(()=>paintThreats(c,alerts,box.boreRadius,time,reduced,targetReading,bossReading,ink,!box.projected,raised)));
    }
    // VR-HUD-SIZE: the headset puts LOCK LOST, WARNING or the flight state with the target tactic in one
    // alert slot below the bore (vrSlots.alert), at E-07 size.
    const alertOn=box.projected&&vrAlert(this,c,run,ink,layer,lock,alerts,target,time,reduced);
    this.creditLayers(run,{box,c,ink,layer,scale,local,sight,alertOn,prompt,mark,actionClock});
    // A target that was shot down is paid for on this very line. Nothing was lost, so nothing says so.
    if(!box.projected&&lock?.hold>0&&!creditPop(run,mark,actionClock)){
      const age=lockLostSeconds-lock.hold,step=Math.floor((age+1e-8)/.10);
      if(reduced||step%2===0){
        const {x,y,size}=lockLostLayout(box);
        layer('lost',pad(lockLostLayout(box).rect,size),['lost'],()=>projectorText(c,'LOCK LOST',x,y,size,white,'center',800,6.2*size,systemFont));
      }
    }
    const promptSpot=promptLayout(box);
    if(prompt?.device==='xr'&&box.projected){
      // ONB-2b: the headset prompt is one centred row above the vitals, directly under the coach
      // line, clear of the ACS trace and the repair count on the right.
      const {y,size,iconScale}=promptSpot,iconW=80*iconScale;
      c.font='800 '+size+'px '+systemFont;
      const labelW=Math.min(300,c.measureText(prompt.label).width),left=400-(iconW+8+labelW)/2;
      this.reserved.push([left-8,promptSpot.top-4,iconW+labelW+24,promptSpot.bottom-promptSpot.top+8]);
      layer('prompt',[left-8,promptSpot.top-4,iconW+labelW+24,promptSpot.bottom-promptSpot.top+8],[promptKey],()=>{
        drawInteractionIcon(c,prompt,left,y-55*iconScale+4,iconScale,time,reduced,false);
        c.save();c.textAlign='left';coachText(c,prompt.label,left+iconW+8+labelW/2,y,size,white,300);c.restore();
      });
    }else if(prompt){
      const {size,y}=promptSpot;
      if(size>0&&prompt.device!=='touch'){
        this.reserved.push(promptSpot.rect);
        layer('prompt',[400-83*size,y-6,168*size,62*size+3],[promptKey],()=>{
          smoke(c,400-83*size,y-4,166*size,62*size);
          drawInteractionIcon(c,prompt,400-72*size,y,size,time,reduced);
        });
      }
    }
    const coach=this.coach,ribbon=run.checkpointCue&&run.time-run.checkpointCue.at<1.5;
    const promptOnGlass=prompt&&(box.projected?prompt.device==='xr':prompt.device!=='touch'&&promptSpot.size>0)?promptSpot.kind:null;
    // One coach line (or two when it is long) above the vitals. The checkpoint ribbon owns the band
    // for its 1.5 s. A flat interaction prompt owns the band too: a companion line (an addition to the
    // prompt) sits directly above its key cap, any other line waits. The headset stacks line and prompt.
    if(coach?.text&&!(touch&&coach.id==='port-ch1-boss'&&(run.hard||run.incoming||run.comms?.active))&&!(coach.id==='port-stagger-punish'&&(target?.stagger>0||bosses.some(b=>b.stagger>0)))&&!ribbon&&(!promptOnGlass||coach.companion||box.projected)&&!run.combatComplete){
      const size=coachSize(box);
      c.font='800 '+size+'px '+systemFont;
      const cells=coach.progress?{filled:coach.progress[0],total:coach.progress[1]}:null;
      const cellW=cells?cells.total*size*.78+size*.5:0;
      const iconScale=size*2.3/55,iconW=coach.icon?iconScale*80+10:0;
      const maxW=coachMaxWidth(box),room=maxW-size*1.6-iconW-cellW;
      // Beside a prompt the band holds one line (squeezed if it must be); alone it may wrap once.
      const lines=wrapCoach(coach.text,t=>c.measureText(t).width,room,promptOnGlass?1:2);
      const textW=Math.min(room,Math.max(...lines.map(t=>c.measureText(t).width)));
      const width=Math.min(maxW,textW+size*1.6+iconW+cellW);
      const place=coachPlacement(box,{lines:lines.length,size,prompt:promptOnGlass});
      // The headset band is tight (alert slot above, prompt row below): the haze hugs the glyphs there.
      const margin=box.projected?2:size*.2,left=400-width/2,top=place.top-margin,height=place.bottom-place.top+2*margin;
      const coachKey=[coach.id,coach.text,cells?.filled,coach.icon?.device,coach.icon?.control,coach.icon?.family,coach.check,Math.round(place.baselines[0]),lines.length,Math.round(width)];
      this.reserved.push([left,top,width,height]);
      layer('coach',[left-4,top-4,width+8,height+8],coachKey,()=>{
        smoke(c,left,top,width,height,.4);
        if(coach.icon)drawInteractionIcon(c,coach.icon,left+6,top+(height-55*iconScale)/2,iconScale,0,true,false);
        const color=coach.check?amber:ink.bright,textBox=width-iconW-cellW,cx=left+iconW+textBox/2;
        lines.forEach((text,i)=>coachText(c,text,cx,place.baselines[i],size,color,textBox-size*.8));
        if(cells)progressCells(c,left+width-cellW+size*.1,place.baselines.at(-1)-size*.02,size,cells.filled,cells.total,color);
      });
    }
    if(run.combatComplete){
      const y=212-45*scale;
      // VR-HUD-SIZE: the headset banner sits above the tag / reading lines (182 / 154).
      const bannerY=box.projected?128:y;
      layer('complete',[296,bannerY-45,208,65],['complete'],()=>glassLabel(c,'작전 완료',400,bannerY,box.projected?vrType.body:17/box.scale,amber,750,180));
    }
    if(box.deck)desktopContacts(c,box,run,contact,radarHeading,layer);
    else if(!atStation)layer('radar',bounds('radar'),[radarInkKey(run,contact,radarHeading)],()=>drawForwardAux(c,run,contact,ink,box,radarHeading,'radar'));
    if(column){
      const chips=scanRow&&bossTraitChipsFor(scanRow)?scanRow:null;
      const bossLock=columnBoss?{id:target.id,distance:shownRange(run)}:null;
      layer('boss',pad(column.rect,8),
        [status?.text,status?.color,chips&&[scan.at,chips.id],bossLock?.id,bossLock?.distance,tagInColumn&&[target.id,shownRange(run)],
          ...bosses.slice(0,2).map(b=>[b.id,Math.ceil(100*b.hp/b.maxHp),Math.round(b.impact),!!b.stagger,b.bossPhase,bossNameFresh(b,run.time),
          b.intro&&Math.max(0,Math.min(20,Math.floor(20*(run.time-b.intro.fillAt)/b.intro.fillSeconds)))])],
        ()=>drawTopColumn(c,run,ink,column,{bosses,status,scan:chips,lock:bossLock,
          tag:tagInColumn?rangeTag(run,target,marks):null}));
    }
  }
}
