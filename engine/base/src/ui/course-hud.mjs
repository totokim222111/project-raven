import {courseCaption,courseColor,courseGlyph,opticalStroke} from './aux-optics.mjs';
import {placeCourseCallout,radarPosition,radarRange,rangeLabel,receivesSignal} from '../engine/navigation.mjs';

export const radarDial=Object.freeze({span:146,cx:73,cy:64,radius:58});

export class CourseOverlay{
  constructor(marker,blockers){
    this.marker=marker;this.blockers=blockers;
    this.name=marker.querySelector('b');this.range=marker.querySelector('small');
    this.frame=marker.parentElement;this.dirty=true;this.glyphKey='';
    this.symbol=document.createElement('canvas');this.symbol.width=this.symbol.height=72;
    this.symbol.setAttribute('aria-hidden','true');marker.querySelector('i').append(this.symbol);
    this.leader=document.createElement('s');this.leader.setAttribute('aria-hidden','true');marker.append(this.leader);
    const resize=new ResizeObserver(()=>{this.dirty=true;});
    for(const el of [this.frame,marker,...blockers])resize.observe(el);
  }
  measure(){
    const bounds=this.frame.getBoundingClientRect(),css=getComputedStyle(this.frame),pad=8;
    this.width=bounds.width;this.height=bounds.height;
    this.safe={left:pad+parseFloat(css.paddingLeft),top:pad+parseFloat(css.paddingTop),
      right:this.width-pad-parseFloat(css.paddingRight),bottom:this.height-pad-parseFloat(css.paddingBottom)};
    this.reservations=[];
    for(const el of this.blockers){
      const r=el.getBoundingClientRect();if(!r.width||!r.height)continue;
      this.reservations.push({left:r.left-bounds.left-5,right:r.right-bounds.left+5,top:r.top-bounds.top-5,bottom:r.bottom-bounds.top+5});
    }
    this.box={w:this.marker.offsetWidth,h:this.marker.offsetHeight};
    this.glyphSize=this.symbol.parentElement.offsetWidth;this.dirty=false;
  }
  draw(contact,bearing){
    const el=this.marker;
    if(!contact){el.hidden=true;return;}
    const name=(bearing.front?'':'후방 · ')+contact.name;
    if(el.hidden||this.name.textContent!==name){this.name.textContent=name;this.dirty=true;}
    el.hidden=false;
    const detail=rangeLabel(contact.distance);
    if(this.range.textContent!==detail){
      if(this.range.textContent.length!==detail.length)this.dirty=true;
      this.range.textContent=detail;
    }
    if(this.dirty)this.measure();
    if(!this.width||!this.height)return;
    const {pin,reading,side,leader}=placeCourseCallout(bearing,this.width,this.height,this.safe,this.box,this.reservations,this.side,this.glyphSize);
    this.side=side;
    el.dataset.placement=pin.edge?'edge':'field';el.dataset.kind=contact.kind;el.dataset.contact=contact.id;
    const key=[contact.kind,pin.edge].join('/');
    if(this.glyphKey!==key){
      const c=this.symbol.getContext('2d'),ink=courseColor(contact.kind);
      c.clearRect(0,0,72,72);courseGlyph(c,36,36,contact.kind,pin.edge?0:null,43,ink);
      el.style.setProperty('--course-color',ink);this.glyphKey=key;
    }
    el.style.setProperty('--course-angle',pin.angle+'rad');
    el.style.setProperty('--pin-x',(pin.x-reading.x)+'px');el.style.setProperty('--pin-y',(pin.y-reading.y)+'px');
    el.style.left=reading.x+'px';el.style.top=reading.y+'px';
    this.leader.style.left='calc(50% + '+(leader.x-reading.x)+'px)';this.leader.style.top='calc(50% + '+(leader.y-reading.y)+'px)';
    this.leader.style.width=Math.min(42,leader.length)+'px';this.leader.style.transform='rotate('+(leader.angle+Math.PI)+'rad)';
    el.setAttribute('aria-label',name+' '+detail);
  }
}

// Draw in a 146 × 146 instrument coordinate system. The flat sight, visor and
// physical console each supply their own pixel density and placement.
export function paintRadar(c,run,contact,heading,printedLabel=true,ink=null,labelSize=17){
  const range=radarRange(run.actor,contact),r=radarDial.radius;
  const point=p=>radarPosition(p,run.actor,heading,range,r);
  c.save();c.translate(radarDial.cx,radarDial.cy);c.lineCap='round';c.lineJoin='round';

  // No dark screen underneath the optic. Broken survey arcs and terrain edges
  // become quiet behind the individual aircraft and the active course.
  c.beginPath();
  for(const radius of [r*.5,r]){
    for(let quadrant=0;quadrant<4;quadrant++){
      const angle=quadrant*Math.PI/2+.075;
      c.moveTo(radius*Math.cos(angle),radius*Math.sin(angle));c.arc(0,0,radius,angle,angle+Math.PI/2-.15);
    }
  }
  opticalStroke(c,ink?.trace||'rgba(205,231,232,.58)',ink?1.35:.96,2.25);
  c.beginPath();
  for(let i=0;i<24;i++){
    const angle=i*Math.PI/12,s=Math.sin(angle),v=Math.cos(angle),outer=r-(i%6===0?6:i%3===0?3.8:2.2);
    c.moveTo(s*outer,v*outer);c.lineTo(s*r,v*r);
  }
  opticalStroke(c,ink?.muted||'rgba(204,227,231,.72)',1.02,2.1);
  c.beginPath();c.arc(0,0,r-1,0,Math.PI*2);c.clip();
  for(const b of run.stage.blocks){
    if(Math.hypot(b.x-run.actor.x,b.z-run.actor.z)-Math.hypot(b.w,b.d)/2>range)continue;
    const p=point(b),w=b.w*r/range,h=b.d*r/range;if(Math.max(w,h)<1.65)continue;
    c.save();c.translate(p.x,p.y);c.rotate(-heading);
    c.fillStyle=ink?ink.color(.065):'rgba(172,205,205,.075)';c.fillRect(-w/2,-h/2,w,h);
    c.strokeStyle=ink?ink.color(.27):'rgba(177,205,210,.28)';c.lineWidth=.72;c.strokeRect(-w/2,-h/2,w,h);c.restore();
  }
  if(run.waypoint){
    c.beginPath();c.moveTo(0,0);
    const bends=run.waypoint.via||[];
    for(let i=run.routeIndex||0;i<bends.length;i++){
      const p=point({x:bends[i].at[0],z:bends[i].at[1]});c.lineTo(p.x,p.y);
    }
    const end=point(run.waypoint);c.lineTo(end.x,end.y);opticalStroke(c,ink?.muted||'rgba(171,220,216,.68)',1.15,2.15);
  }
  if(contact){
    const p=point(contact.point);c.beginPath();c.moveTo(0,0);c.lineTo(p.x,p.y);
    c.setLineDash([2.4,4.2]);opticalStroke(c,ink?.muted||'rgba(208,228,225,.70)',1.0,2);c.setLineDash([]);
  }
  const ownY=run.actor.y+(run.actor.center||0);
  for(const unit of run.units){
    if(unit.hp<=0||unit.departed||unit.id===contact?.id)continue;
    const p=point(unit);if(Math.hypot(p.x,p.y)>r-1.5)continue;
    const selected=unit===run.target,tracked=selected&&run.hard&&!run.occluded;
    const height=unit.y+(unit.center||0)-ownY;
    const mark=unit.spec.boss?4.8:selected?3.9:2.8;
    const friendly=unit.faction==='ally'||unit.faction==='delivery';
    const color=friendly?'#96eed6':tracked?'#ff9c91':selected?'#f2e6d3':ink?'#f1a294':'#ead4c5';
    c.beginPath();c.moveTo(p.x-mark,p.y+1);c.lineTo(p.x,p.y-mark*.63);c.lineTo(p.x+mark,p.y+1);
    if(Math.abs(height)>7){const dir=height>0?-1:1;c.moveTo(p.x,p.y+dir*(mark+.6));c.lineTo(p.x,p.y+dir*(mark+3.5));}
    opticalStroke(c,color,selected?2.05:1.75,selected?3.7:3.05);
  }
  for(const zone of run.stage.zones||[]){
    if(run.zones.has(zone.id)||!receivesSignal(run.actor,zone))continue;
    const p=point(zone);c.beginPath();c.moveTo(p.x-2.7,p.y);c.lineTo(p.x+2.7,p.y);c.moveTo(p.x,p.y-2.7);c.lineTo(p.x,p.y+2.7);
    opticalStroke(c,'#c3e9cc',1.6,2.8);
  }
  if(contact){
    const p=point(contact.point);c.beginPath();c.moveTo(p.x,p.y-4.9);c.lineTo(p.x+4.9,p.y);
    c.lineTo(p.x,p.y+4.9);c.lineTo(p.x-4.9,p.y);c.closePath();
    opticalStroke(c,courseColor(contact.kind),2.2,3.9);
  }
  c.beginPath();c.moveTo(-3.7,3.4);c.lineTo(0,-5);c.lineTo(3.7,3.4);c.lineTo(0,1.4);c.closePath();
  c.fillStyle=ink?.bright||'#e3f4eb';c.fill();c.strokeStyle='#27383b';c.lineWidth=1.1;c.stroke();c.restore();
  const label=rangeLabel(range);
  if(printedLabel){
    c.font='560 '+labelSize+'px "Barlow C",system-ui,sans-serif';
    courseCaption(c,label,73,135,ink?.bright||'#dce9e5',95);
  }
  return label;
}

export function drawRadar(canvas,run,contact,heading=run.view.yaw){
  // The DOM canvas can be 108 CSS pixels on a Retina screen. Scene textures
  // already have a fixed backing store which must not change under WebXR.
  if(canvas.isConnected&&canvas.width===146){canvas.width=292;canvas.height=292;}
  const c=canvas.getContext('2d');c.clearRect(0,0,canvas.width,canvas.height);
  c.save();c.scale(canvas.width/radarDial.span,canvas.height/radarDial.span);
  const label=paintRadar(c,run,contact,heading);c.restore();
  canvas.setAttribute('aria-label','레이더 반경 '+label+(contact?' · '+contact.name+' '+rangeLabel(contact.distance):''));
}

