import {displayMeters,displaySpeedKmh} from '../engine/space.mjs';
import {quietRatio,quietTrialScale,vrQuiet} from './visor-layout.mjs';
const degrees=180/Math.PI;
const wrapHeading=value=>(Math.round(value)%360+360)%360;
const directions=['N','E','S','W'];

// Altitude uses the level datum, so crossing a bridge never makes the reading jump.
export function flightTelemetry(run){
  const a=run.actor;
  // DISPLAY-SCALE: the cockpit reads km/h and m on the ×3 display scale (engine/space.mjs).
  return {speed:Math.round(displaySpeedKmh(a.speedMps??Math.hypot(a.vx,a.vy,a.vz))),altitude:Math.round(displayMeters(a.y)),
    heading:wrapHeading(a.yaw*degrees)};
}
export function flightTapeKey(run){
  const {speed,altitude,heading}=flightTelemetry(run);return speed+'/'+altitude+'/'+heading;
}

export function flightTapeLayout(box){
  // VR-HUD-SIZE: headset tapes sit beside the bore below the radio cards; their own type table is in vertical().
  // The altitude tape stands 16 units further out than the speed tape (the radar holds the left side) so a
  // three-digit altitude never runs into the lower ammo label on the same row.
  if(box.projected)return {left:120,right:696,midY:290,half:40,compassY:46,compassWidth:224,size:17,small:false,xr:true};
  const {x,y,width,height,scale,compact:small}=box;
  const size=Math.max(small?12:12.5,9.5/scale);
  const inset=Math.max(16,width*(small?.022:.058));
  const radarEdge=box.touch&&box.radioRadar?box.radar[0]+box.radar[2]+7:box.left+4;
  const left=Math.max(x+inset,radarEdge);
  const right=Math.min(x+width-inset,box.right-4);
  let half=Math.min(height*(small?.072:.142),small?40:90),midY=y+height*(small?.465:.50);
  if(box.touch){
    const [,radioY,,radioH]=box.radios.ally;
    const ceiling=radioY+radioH+49/scale, floor=box.portTop-4/scale;
    half=Math.min(half,Math.max(9,(floor-ceiling-size-9)/2));
    midY=Math.max(ceiling+size+6+half,Math.min(midY,floor-half-2));
  }
  const betweenRadios=2*Math.min(400-box.radios.enemy[0]-box.radios.enemy[2],box.radios.ally[0]-400);
  const compassWidth=Math.min(betweenRadios-12,small?186:262);
  return {left,right,midY,half,compassY:box.top+size+6,compassWidth,size,small};
}

export function headingDigitsRect(box){
  const t=flightTapeLayout(box);
  if(t.xr){const base=t.compassY+30;return [400-44,base-23,88,25];}
  const base=t.compassY+t.size*.8;return [400-t.size*1.75,base-t.size*.84,t.size*3.5,t.size*.88];
}
function text(c,s,x,y,align,size,brightness=1,ink=null,primary=false,max=0){
  c.textAlign=align;c.font='580 '+size+'px "Gulf Instruments", system-ui, sans-serif';
  c.save();
  c.strokeStyle=primary?'#08121c':'rgba(12,28,33,'+(.80*brightness)+')';
  c.lineWidth=primary?Math.max(3.2,size*.16):2.7;
  if(primary&&!c.touchGlass){c.shadowColor='#0a1521';c.shadowBlur=4;}
  if(max)c.strokeText(s,x,y,max);else c.strokeText(s,x,y);c.restore();
  c.fillStyle=ink?ink.color(.98*brightness,brightness>=.9?.23:.08):'rgba(211,233,230,'+(.91*brightness)+')';
  c.save();c.shadowColor=c.fillStyle;c.shadowBlur=c.touchGlass?0:2.7;if(max)c.fillText(s,x,y,max);else c.fillText(s,x,y);c.restore();
}
function line(c,x1,y1,x2,y2){
  c.moveTo(x1,y1);c.lineTo(x2,y2);
}
function etch(c,ink,stroke){
  c.lineWidth=stroke+2;c.strokeStyle='rgba(9,24,34,.88)';c.stroke();
  c.lineWidth=stroke;c.strokeStyle=ink;c.stroke();
}
function vertical(c,x,y,half,side,name,unit,value,step,size,small,ink,largeUnits,xr=false){
  const q=quietTrialScale();
  const pitch=half/(small?3:5),first=Math.floor(value/step),fraction=value/step-first;
  c.beginPath();
  for(let n=first-6;n<=first+6;n++){
    if(n<0&&!ink)continue;
    const yy=y-(n-first-fraction)*pitch;
    if(Math.abs(yy-y)>half-.7||Math.abs(yy-y)<5)continue;
    const length=n%5===0?10:4.1;
    line(c,x,yy,x+side*length,yy);
  }
  line(c,x,y-half,x+side*14,y-half);line(c,x,y+half,x+side*10,y+half);
  etch(c,ink?.muted||'rgba(183,216,215,.61)',ink?1.35:1);
  c.beginPath();line(c,x-2*side,y,x+side*7,y);line(c,x+4*side,y-2.4,x+7*side,y);line(c,x+7*side,y,x+4*side,y+2.4);
  etch(c,ink?.bright||'rgba(209,242,233,.91)',1.15);
  const align=side===1?'left':'right';
  const valueX=x+11*side;
  if(xr){
    // VR-HUD-SIZE: name, value and unit each meet E-07 on their own rows.
    // An x-height unit alone ('m') cannot reach 14 eye px at any sane size, so it rides on the value.
    // HUD-DECLUTTER: name and value at the quiet figure size (30), the km/h unit smaller (25), dimmer, the
    // unit row closer to its value. The weight stays: the instrument face has one weight, and its fallback
    // letters (D, L, T, m, km/h) would thin out next to it.
    text(c,name,x,y-half-6,align,vrQuiet.figure*q,.74,ink);
    // Values stay inside their footprint (speed 90, altitude 96 units) and clear of the ammo labels.
    text(c,unit==='m'?value+' m':String(value),valueX,y+12,align,vrQuiet.figure*q,.9,ink,true,unit==='m'?96:90);
    if(unit!=='m')text(c,unit,valueX,y+36,align,vrQuiet.unit*q,.74,ink);
    return;
  }
  // HUD-DECLUTTER: the flat tapes shrink by the headset ratios, with the same dimmer ink.
  text(c,name,x,y-half-(ink?5:3),align,size*(largeUnits?.90:.80)*quietRatio.figure*q,.74,ink);
  text(c,String(value),valueX,y+size*(ink?.30:.35),align,size*(ink?1.52:1.24)*quietRatio.value*q,.9,ink,true);
  text(c,unit,valueX,y+size*1.2,align,size*(largeUnits?1.20:.78)*quietRatio.unit*q,.74,ink);
}

export function drawFlightTapes(c,box,run,ink=null,part=null,foldDigits=false){
  const {left,right,midY,half,compassY,compassWidth,size,small,xr}=flightTapeLayout(box);
  const {speed,altitude,heading}=flightTelemetry(run);
  c.save();c.lineJoin='round';c.lineCap='butt';c.textBaseline='alphabetic';
  if(!part||part==='speed')vertical(c,left,midY,half,1,'SPD','km/h',speed,10,size,small,ink,box.projected,xr);
  if(!part||part==='altitude')vertical(c,right,midY,half,-1,'ALT','m',altitude,5,size,small,ink,box.projected,xr);
  if(part&&part!=='heading'){c.restore();return;}
  const cx=400,degWidth=compassWidth/88,label=String(heading).padStart(3,'0')+'°',q=quietTrialScale();
  c.beginPath();
  for(let i=Math.ceil((heading-42)/5)*5;i<=heading+42;i+=5){
    const x=cx+(i-heading)*degWidth;
    if(Math.abs(x-cx)<size*1.65)continue;
    const major=i%15===0;
    line(c,x,compassY-(major?5:2.6),x,compassY);
  }
  line(c,cx-2,compassY-10,cx,compassY-7);line(c,cx,compassY-7,cx+2,compassY-10);
  etch(c,ink?.muted||'rgba(182,216,214,.69)',ink?1.35:1);
  if(xr){
    // VR-HUD-SIZE: bearing letters and digits share one row under the ticks (28 units); letters give way
    // to the digits near the centre.
    const base=compassY+30;
    for(let i=Math.ceil((heading-40)/90)*90;i<=heading+40;i+=90){
      const x=cx+(i-heading)*degWidth;
      if(foldDigits||Math.abs(x-cx)>62)text(c,directions[wrapHeading(i)/90],x,base,'center',vrQuiet.figure*q,.74,ink);
    }
    // HUD-DECLUTTER: heading digits at the quiet figure size, dimmer.
    if(!foldDigits)text(c,label,cx,base,'center',vrQuiet.figure*q,.9,ink);
    c.restore();return;
  }
  for(let i=Math.ceil((heading-40)/90)*90;i<=heading+40;i+=90){
    const x=cx+(i-heading)*degWidth;
    if(ink||Math.abs(x-cx)>size*1.95)text(c,directions[wrapHeading(i)/90],x,compassY-7,'center',size*(ink?.93:.83)*quietRatio.figure*q,.74,ink);
  }
  // HUD-TOP: while the top column needs this band (headset), the digits fold; the ticks stay.
  if(!foldDigits)text(c,label,cx,compassY+size*(ink?.8:.42),'center',size*1.08*quietRatio.figure*q,.9,ink);
  c.restore();
}
