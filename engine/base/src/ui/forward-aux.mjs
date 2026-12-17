import {bossWarning} from './boss-hud.mjs';
import {courseCaption,opticalStroke} from './aux-optics.mjs';
import {paintRadar} from './course-hud.mjs';
import {cockpitLayout} from './visor-layout.mjs';
import {staggerRatio} from '../engine/combat.mjs';

// Cockpit coordinates are on the same 800 × 500 optical plane as the sight.
// Two eyes share this draw and its existing texture. Keep its center open.
function word(c,text,x,y,size,color,align,max){
  c.font='550 '+size+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';c.lineJoin='round';
  c.lineWidth=1.7;c.strokeStyle='rgba(16,27,31,.79)';c.strokeText(text,x,y,max);
  c.fillStyle=color;c.fillText(text,x,y,max);
}

function threatRow(c,u,x,y,w,ink){
  const hp=Math.max(0,Math.min(1,u.hp/u.maxHp)),strain=staggerRatio(u);
  const description=u.bossPhase?u.bossPhase+'단계':'중장';
  word(c,u.spec.name,x,y,11.6,ink.bright,'left',w-58);
  word(c,description+'  '+Math.ceil(100*hp)+'%',x+w,y,10.7,ink.trace,'right',77);
  y+=7;c.beginPath();c.moveTo(x,y);c.lineTo(x+w,y);opticalStroke(c,ink.faint,.65,1.4);
  c.beginPath();c.moveTo(x,y);c.lineTo(x+w*hp,y);opticalStroke(c,ink.trace,1.7,2.4);
  c.beginPath();c.moveTo(x,y-1.6);c.lineTo(x,y+2.8);c.moveTo(x+w,y-1.6);c.lineTo(x+w,y+2.8);
  for(const phase of u.spec.boss?.phases?.slice(1)||[]){const m=x+w*phase.at;c.moveTo(m,y-1.2);c.lineTo(m,y+1.9);}
  opticalStroke(c,ink.muted,.65,1.35);
  if(strain>.002){
    c.beginPath();c.moveTo(x,y+3);c.lineTo(x+w*strain,y+3);
    opticalStroke(c,u.stagger?'#ffc494':'#d7c8a2',1.25,2);
  }
}

export function drawForwardAux(c,run,contact,ink,box=cockpitLayout,heading=run.actor.yaw){
  const [rx,ry,rw,rh]=box.radar;
  c.save();c.translate(rx,ry);c.scale(rw/146,rh/146);
  const labelSize=box.projected?17:Math.max(17,9*146/(rw*box.scale));
  paintRadar(c,run,contact,heading,true,ink,labelSize);c.restore();
  const bosses=run.bosses||[];
  const active=bosses.length?bosses:run.target?.spec?.elite&&run.isThreat(run.target)?[run.target]:[];
  const warning=bossWarning(run);
  if(!active.length&&!warning)return;
  const [left,top,width]=box.threats;
  const scale=Math.max(1,.87/box.scale),w=width/scale;
  c.save();c.translate(left,top);c.scale(scale,scale);c.lineCap='butt';
  for(let i=0;i<Math.min(2,active.length);i++)threatRow(c,active[i],0,i*18,w,ink);
  if(warning){
    const h=Math.min(2,active.length)*18+8;
    c.font='580 11.5px system-ui,sans-serif';
    const opportunity=!run.actor.stagger&&bosses.some(b=>b.stagger)&&!bosses.some(b=>b.pattern||b.aim?.volley?.ray);
    const color=opportunity?'#b8e6ce':'#ffd1aa';
    courseCaption(c,warning,w/2,h,color,w-10);
  }
  c.restore();
}

