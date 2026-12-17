import {bossRows} from './boss-hud.mjs';
import {courseCaption,opticalStroke} from './aux-optics.mjs';
import {paintRadar} from './course-hud.mjs';
import {cockpitLayout,quietTrialScale,topColumnLayout} from './visor-layout.mjs';
import {projectorText} from './cockpit-glass.mjs';
import {hudRed} from './threat-glass.mjs';
import {staggerRatio} from '../engine/combat.mjs';
import {bearing,wrap} from '../engine/space.mjs';

// Cockpit coordinates are on the same 800 × 500 optical plane as the sight.
// Two eyes share this draw and its existing texture. Keep its center open.
function word(c,text,x,y,size,color,align,max,glow=3,weight=550){
  c.font=weight+' '+size+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';c.lineJoin='round';
  c.lineWidth=Math.max(2.7,size*.16);c.strokeStyle='rgba(7,20,29,.94)';c.strokeText(text,x,y,max);
  c.save();c.shadowColor=color;c.shadowBlur=glow;c.fillStyle=color;c.fillText(text,x,y,max);c.restore();
}
// HUD-TOP. The boss name lives only in S1: on its first 0.8 s it lights up in place of the old
// separate intro title.
export const bossNameFresh=(u,time)=>Boolean(u.intro?.started&&time-u.intro.start<.8);

export function introFill(u,time){
  return u.intro?Math.max(0,Math.min(1,(time-u.intro.fillAt)/u.intro.fillSeconds)):1;
}

function threatRow(c,u,x,y,w,ink,size,time,distance=null,labelSize=size,xr=false){
  const hp=Math.max(0,Math.min(1,u.hp/u.maxHp)),strain=staggerRatio(u);
  const description=u.bossPhase?u.bossPhase+'단계':'중장';
  const fresh=bossNameFresh(u,time);
  // Locked on this boss: the right label reads the range (the bar ticks still show the phase).
  // Its digits may be set larger than the name so their cap height meets E-07 on the headset.
  const text=(distance!=null?distance+' m · ':description+'  ')+Math.ceil(100*hp)+'%';
  if(xr){
    x+=12;w-=24;
    c.fillStyle='rgba(6,15,23,.58)';c.fillRect(x-5,y-size*.7,w+10,size*1.25);
  }
  c.font='550 '+labelSize+'px system-ui,sans-serif';
  const label=Math.min(w*.56,c.measureText(text).width+2);
  const full=u.intro?.card.name??u.spec.arenaPilot??u.spec.name;
  const title=xr?full.split(/\s+[·／]\s+/)[0]:full;
  word(c,title,x,y,size,fresh?'#ffffff':ink.bright,'left',w-label-size*.4,fresh?9:3,fresh?720:550);
  word(c,text,x+w,y,labelSize,ink.bright,'right',label);
  y+=size*.66;c.beginPath();c.moveTo(x,y);c.lineTo(x+w,y);opticalStroke(c,ink.faint,.65,1.4);
  c.beginPath();c.moveTo(x,y);c.lineTo(x+w*hp*introFill(u,time),y);opticalStroke(c,ink.trace,1.7,2.4);
  c.beginPath();c.moveTo(x,y-1.6);c.lineTo(x,y+2.8);c.moveTo(x+w,y-1.6);c.lineTo(x+w,y+2.8);
  for(const phase of u.spec.boss?.phases?.slice(1)||[]){const m=x+w*phase.at;c.moveTo(m,y-1.2);c.lineTo(m,y+1.9);}
  if(u.spec.retreatAP>1){const m=x+w*u.spec.retreatAP/u.maxHp;c.moveTo(m-2,y-3.8);c.lineTo(m,y-1.2);c.lineTo(m+2,y-3.8);}
  opticalStroke(c,ink.muted,.65,1.35);
  if(strain>.002){
    c.beginPath();c.moveTo(x,y+3);c.lineTo(x+w*strain,y+3);
    opticalStroke(c,u.stagger?'#ffc494':'#d7c8a2',1.25,2);
  }
}

// ACTION-3c. Boss scan readout: resist chips in teal, weak chips in amber (red stays danger-only).
const resistInk='#83E5D8',amber='#F59E0B';
function traitGlyph(c,kind,x,y,size,color){
  const h=size*.78,w=h*.84;
  c.save();c.strokeStyle=color;c.lineWidth=Math.max(1.2,size/9);c.lineJoin='round';
  c.beginPath();
  if(kind==='weak'){
    c.moveTo(x+w/2,y-h);c.lineTo(x+w,y-h/2);c.lineTo(x+w/2,y);c.lineTo(x,y-h/2);c.closePath();
    c.moveTo(x+w*.56,y-h*.86);c.lineTo(x+w*.40,y-h*.48);c.lineTo(x+w*.60,y-h*.40);c.lineTo(x+w*.44,y-h*.10);
  }else if(kind==='arc'){
    // TURRET-VISUAL: a traverse fan for an emplacement's yaw range.
    c.moveTo(x+w/2,y);c.lineTo(x,y-h*.62);c.moveTo(x+w/2,y);c.lineTo(x+w,y-h*.62);
    c.moveTo(x+w*.08,y-h*.72);c.quadraticCurveTo(x+w/2,y-h*1.08,x+w*.92,y-h*.72);
  }else{
    c.moveTo(x,y-h);c.lineTo(x+w,y-h);c.lineTo(x+w,y-h*.42);c.quadraticCurveTo(x+w,y-h*.08,x+w/2,y);
    c.quadraticCurveTo(x,y-h*.08,x,y-h*.42);c.closePath();
    if(kind==='shield'){c.moveTo(x+w/2,y-h*.92);c.lineTo(x+w/2,y-h*.06);}
  }
  opticalStroke(c,color,c.lineWidth,c.lineWidth+1.2);
  c.restore();
  return w+size*.32;
}
// TURRET-VISUAL: an emplacement scan row (`row.emplacement`): traverse and elevation ranges from the contract (rad).
const degrees=v=>Math.round(v*180/Math.PI);
// `compact` (headset): the traverse only, so the chip fits between the radio cards at E-07 size.
export function emplacementArc(e,compact=false){
  const [y0,y1]=e.yawRange,[p0,p1]=e.pitchRange,span=y1-y0,full=span>=2*Math.PI-1e-3;
  // TURRET-PLACE: a converted fixed enemy turns and elevates everywhere: say so instead of "-90~90°".
  if(full&&p0<=-80*Math.PI/180&&p1>=80*Math.PI/180)return '사각 없음';
  const yaw=full?'선회 360°':'선회 ±'+degrees(Math.max(Math.abs(y0),Math.abs(y1)))+'°';
  return compact?yaw:yaw+' · 부앙 '+degrees(p0)+'~'+degrees(p1)+'°';
}
export function bossTraitChips(row,compact=false){
  if(row.emplacement)return [['arc',emplacementArc(row.emplacement,compact),resistInk]];
  return [...(row.resist?.length?[['resist','내성 '+row.resist.join('·'),resistInk]]:[]),
    ...(row.weak?.length?[['weak','취약 '+row.weak.join('·'),amber]]:[]),
    ...(row.shield?[['shield','방패',resistInk]]:[])];
}
// Chips centred on cx with the text baseline at y. Returns the drawn width.
export function drawBossTraits(c,row,cx,y,size,name,ink,max=Infinity,compact=false){
  const chips=bossTraitChips(row,compact);
  c.font='700 '+size+'px system-ui,sans-serif';
  const label=name?name+' ':'';
  let gap=size*.7,widths=chips.map(([,text])=>size*1.05+c.measureText(text).width);
  let lead=label?c.measureText(label).width:0;
  const total=()=>lead+widths.reduce((a,b)=>a+b,0)+gap*Math.max(0,chips.length-1);
  const squeeze=Math.min(1,max/Math.max(1,total()));
  if(squeeze<1){widths=widths.map(v=>v*squeeze);lead*=squeeze;gap*=squeeze;}
  let x=cx-total()/2;
  if(label){projectorText(c,label,x,y,size,ink.bright,'left',700,lead+4,'system-ui,sans-serif');x+=lead;}
  for(const [i,[kind,text,color]] of chips.entries()){
    const step=traitGlyph(c,kind,x,y,size,color);
    projectorText(c,text,x+step,y,size,color,'left',700,widths[i]-step+4,'system-ui,sans-serif');
    x+=widths[i]+gap;
  }
  return total();
}

// HUD-TOP. The status line (S2): boss intrusion WARNING (danger red) first, then a fixed mission reading
// with no progress bar. HUD-DECLUTTER (2026-12-05): the boss tactic line (pattern telegraph, "공략 기회",
// stagger notes, a chapter's mission.warning; boss-hud.mjs bossWarning) is no longer drawn on the glass.
// bossWarning stays for the screen-reader text and the headset status panel.
// HUD-DECLUTTER 2: `alert` (flat glass only, boss-hud.mjs situationAlert) puts a chapter's danger or state notice
// back on this line under the intrusion WARNING: danger red, a state in the amber notice ink.
export function columnStatus(run,heading=run.actor.yaw,fixed=null,alert=null){
  const intrusion=run.bossIntrusion;
  if(intrusion){
    const angle=wrap(bearing(run.actor,intrusion.pos)-heading);
    const arrow=Math.abs(angle)<.16?'▲':angle<0?'◀':'▶';
    return {kind:'intrusion',text:arrow+'  WARNING',color:hudRed('warning',.95)};
  }
  if(alert?.text)return {kind:'alert',text:alert.text,color:alert.danger?hudRed('warning',.95):'#ffd193'};
  return fixed?{kind:'reading',text:fixed.text,color:fixed.color}:null;
}

// One draw for the whole column. `lock` is {id,distance} while a boss in the column is the locked target.
export function drawTopColumn(c,run,ink,column,{bosses,status,scan,lock,tag=null,time=run.time}){
  const {x,width:w,size,rows}=column;
  c.save();c.lineCap='butt';
  bosses.slice(0,rows.length).forEach((u,i)=>threatRow(c,u,x,rows[i],w,ink,size,time,lock?.id===u.id?lock.distance:null,column.labelSize,column.xr));
  const statusY=column.s2,chipY=column.s3??column.s2;
  // Two boss rows share one slot: the telegraph wins over the chips, the chips over a fixed reading.
  const shareSlot=column.merged&&scan&&status;
  if(status&&!(shareSlot&&status.kind==='reading')){
    c.font='680 '+column.statusSize+'px system-ui,sans-serif';
    courseCaption(c,status.text,x+w/2,statusY,status.color,column.merged?column.slotWidth:w-10);
  }
  if(scan&&!(shareSlot&&status.kind!=='reading')){
    const y=chipY+column.chipSize*.36,name=bosses.some(b=>b.id===scan.id)?'':scan.name;
    // HUD-DECLUTTER: on the headset an emplacement chip keeps its name and traverse (the same compact text as
    // the headset emplacement chip outside the column), so it fits the slot at E-07 without being squeezed.
    drawBossTraits(c,scan,x+w/2,y,column.chipSize,name,ink,column.slotWidth,Boolean(column.xr));
  }
  // VR-HUD-SIZE: a non-boss target tag takes the first free slot under the boss rows (S3, then S2).
  // HUD-DECLUTTER: the range tag is already at the E-07 floor; it reads quieter by weight (regular) and ink instead.
  if(tag){
    const free=!scan&&column.s3?column.s3:!status?column.s2:null;
    if(free!=null){
      c.font='560 '+column.statusSize*quietTrialScale()+'px system-ui,sans-serif';
      c.quietElement='tag';
      try{courseCaption(c,tag,x+w/2,free,ink.trace,free===column.s3?column.slotWidth:w-10);}finally{c.quietElement=null;}
    }
  }
  c.restore();
}

export function drawForwardAux(c,run,contact,ink,box=cockpitLayout,heading=run.actor.yaw,part=null){
  if(part!=='boss'){
    const [rx,ry,rw,rh]=box.radar;
    c.save();c.translate(rx,ry);c.scale(rw/146,rh/146);
    // VR-HUD-SIZE: the headset range label is 29 logical units (E-07) on the larger dial.
    const labelSize=box.projected?32*146/rw:Math.max(17,9*146/(rw*box.scale));
    paintRadar(c,run,contact,heading,true,ink,labelSize);c.restore();
    if(part==='radar')return;
  }
  const bosses=bossRows(run),status=columnStatus(run,heading);
  if(!bosses.length&&!status)return;
  drawTopColumn(c,run,ink,topColumnLayout(box,{rows:bosses.length}),{bosses,status,scan:null,lock:null});
}
