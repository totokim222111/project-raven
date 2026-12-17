const degrees=180/Math.PI;
const wrapHeading=value=>(Math.round(value)%360+360)%360;
const directions=['N','E','S','W'];

// Altitude uses the level datum, so crossing a bridge never makes the reading jump.
export function flightTelemetry(run){
  const a=run.actor;
  return {speed:Math.round(3.6*(a.speedMps??Math.hypot(a.vx,a.vy,a.vz))),altitude:Math.round(a.y),
    heading:wrapHeading(a.yaw*degrees)};
}
export function flightTapeKey(run){
  const {speed,altitude,heading}=flightTelemetry(run);return speed+'/'+altitude+'/'+heading;
}

export function flightTapeLayout(box){
  if(box.projected)return {left:41,right:759,midY:250,half:72,compassY:43,compassWidth:236,size:12.5,small:false};
  const {x,y,width,height,scale,compact:small}=box;
  const size=Math.max(small?12:12.5,9.5/scale);
  const inset=Math.max(16,width*(small?.022:.032));
  const left=Math.max(x+inset,box.left+4);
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

function text(c,s,x,y,align,size,brightness=1,ink=null){
  c.textAlign=align;c.font='580 '+size+'px "Gulf Instruments", system-ui, sans-serif';
  c.strokeStyle='rgba(12,28,33,'+(.80*brightness)+')';c.lineWidth=2.1;c.strokeText(s,x,y);
  c.fillStyle=ink?ink.color(.98*brightness,brightness>=.9?.23:.08):'rgba(211,233,230,'+(.91*brightness)+')';c.fillText(s,x,y);
}
function line(c,x1,y1,x2,y2){
  c.moveTo(x1,y1);c.lineTo(x2,y2);
}
function etch(c,ink,stroke){
  c.lineWidth=stroke+1.05;c.strokeStyle='rgba(14,34,38,.49)';c.stroke();
  c.lineWidth=stroke;c.strokeStyle=ink;c.stroke();
}
function vertical(c,x,y,half,side,name,unit,value,step,size,small,ink){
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
  text(c,name,x,y-half-(ink?5:3),align,size*.80,.88,ink);
  const valueX=x+11*side;
  text(c,String(value),valueX,y+size*(ink?.30:.35),align,size*(ink?1.52:1.24),1,ink);
  text(c,unit,valueX,y+size*1.26,align,size*.78,.85,ink);
}

export function drawFlightTapes(c,box,run,ink=null){
  const {left,right,midY,half,compassY,compassWidth,size,small}=flightTapeLayout(box);
  const {speed,altitude,heading}=flightTelemetry(run);
  c.save();c.lineJoin='round';c.lineCap='butt';c.textBaseline='alphabetic';
  vertical(c,left,midY,half,1,'SPD','km/h',speed,10,size,small,ink);
  vertical(c,right,midY,half,-1,'ALT','m',altitude,5,size,small,ink);
  const cx=400,degWidth=compassWidth/88,label=String(heading).padStart(3,'0')+'°';
  c.beginPath();
  for(let i=Math.ceil((heading-42)/5)*5;i<=heading+42;i+=5){
    const x=cx+(i-heading)*degWidth;
    if(Math.abs(x-cx)<size*1.65)continue;
    const major=i%15===0;
    line(c,x,compassY-(major?5:2.6),x,compassY);
  }
  line(c,cx-2,compassY-10,cx,compassY-7);line(c,cx,compassY-7,cx+2,compassY-10);
  etch(c,ink?.muted||'rgba(182,216,214,.69)',ink?1.35:1);
  for(let i=Math.ceil((heading-40)/90)*90;i<=heading+40;i+=90){
    const x=cx+(i-heading)*degWidth;
    if(ink||Math.abs(x-cx)>size*1.95)text(c,directions[wrapHeading(i)/90],x,compassY-7,'center',size*(ink?.93:.83),.86,ink);
  }
  text(c,label,cx,compassY+size*(ink?.8:.42),'center',size*1.08,1,ink);
  c.restore();
}
