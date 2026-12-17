import {clamp} from '../engine/space.mjs';
import {threatBearing} from '../engine/threats.mjs';
import {hudRed} from '../ui/threat-glass.mjs';

export function borderEdgeAlert(run,alerts,closeRange){
  if(!alerts?.lamps.has('rear'))return null;
  const contact=run.threats?.arrows.find(a=>a.id==='c01'&&a.attacking&&a.point.dangerLamp);
  if(!contact)return null;
  const {rear,sector}=threatBearing(contact.vector,run.actor.yaw,run.view.pitch);
  if(!rear)return null;
  const near=clamp(1-Math.hypot(contact.vector.x,contact.vector.z)/closeRange,0,1);
  return {sector,power:.25+.75*near};
}

export function drawBorderEdgeAlert(c,box,layer,{sector,power}){
  const {x,y,width,height}=box,side=sector==='leftRear'?-1:sector==='rightRear'?1:0;
  const vertical=Boolean(side),length=vertical?height*.44:Math.min(width*.29,height*.56);
  const depth=Math.min(72,height*.135),along=vertical?y+height*.73-length/2:x+(width-length)/2;
  const edge=vertical?(side<0?x:x+width):y+height;
  const rect=vertical?[side<0?edge:edge-depth,along,depth,length]:[along,edge-depth,length,depth];
  const strength=Math.round(power*28)/28;
  layer('rear-edge',rect,[sector,strength],()=>{
    // Draw in edge-local coordinates so all three sectors use the same fading rail.
    if(vertical){c.translate(edge,along);c.transform(0,1,-side,0,0,0);}
    else{c.translate(along,edge);c.scale(1,-1);}
    c.save();c.scale(1,2*depth/length);
    const glow=c.createRadialGradient(length/2,0,0,length/2,0,length/2);
    glow.addColorStop(0,hudRed('rearThreatArrow',Math.min(.35,.26+.20*strength)));
    glow.addColorStop(.5,hudRed('rearThreatArrow',.12+.16*strength));
    glow.addColorStop(1,hudRed('rearThreatArrow',0));
    c.fillStyle=glow;c.fillRect(0,0,length,length/2);c.restore();
    const rail=c.createLinearGradient(0,0,length,0);
    rail.addColorStop(.04,hudRed('rearThreatArrow',0));
    rail.addColorStop(.37,hudRed('rearThreatArrow',.49+.44*strength));
    rail.addColorStop(.63,hudRed('rearThreatArrow',.49+.44*strength));
    rail.addColorStop(.96,hudRed('rearThreatArrow',0));
    c.strokeStyle=rail;c.lineWidth=5+3.5*strength;
    c.beginPath();
    c.moveTo(length*.07,2);c.lineTo(length*.21,depth*.16);c.lineTo(length*.44,depth*.16);
    c.moveTo(length*.56,depth*.16);c.lineTo(length*.79,depth*.16);c.lineTo(length*.93,2);
    c.stroke();
    const core=c.createLinearGradient(0,0,length,0);
    core.addColorStop(.16,'rgba(255,230,218,0)');
    core.addColorStop(.37,`rgba(255,230,218,${.64+.25*strength})`);
    core.addColorStop(.63,`rgba(255,230,218,${.64+.25*strength})`);
    core.addColorStop(.84,'rgba(255,230,218,0)');
    c.strokeStyle=core;c.lineWidth=1.6+strength;c.stroke();
  });
}
