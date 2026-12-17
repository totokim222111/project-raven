import {flightTapeLayout} from './flight-tapes.mjs';

// Coordinates describe the visible field, with the chassis boresight fixed at (400, 250).
export const visorWidth=25.4,visorDepth=18;
export const cockpitField={left:23,right:777,top:19,bottom:476};
export const cockpitRadar=[33,365,104,104],cockpitThreats=[286,72,228,57];
const radar=cockpitRadar,threats=cockpitThreats;
const radios={enemy:[34,62,222,67],ally:[544,62,222,67]};
const mission=[35,130,221,28],vitals=[267,417,300,48];
export const cockpitLayout={
  x:0,y:0,width:800,height:500,...cockpitField,scale:1,projected:true,
  radios,mission,vitals,radar,threats,vitalScale:1,boreRadius:89,sightScale:1,
  footprints:[],
};

const slotOrders=[[0,1,2,3],[1,0,2,3],[0,1,3,2],[1,0,3,2]];
export const physicalSlots=slotOrders[0];
// Quadrants are lower right, lower left, upper right, upper left.
export function sightSlotOrder(device,bindings){
  let hands=false,shoulders=false;
  if(device==='key'){
    const k=bindings.key;
    hands=k.w0.includes('Mouse0')||(!k.w1.includes('Mouse0')&&!k.w0.includes('Mouse2'));
    shoulders=k.w2.includes('KeyQ')||(!k.w3.includes('KeyQ')&&k.w3.includes('KeyE'));
  }else if(device==='pad'){
    const p=bindings.pad,left=b=>b===4||b===6,right=b=>b===5||b===7;
    hands=left(p.w0)||right(p.w1);
    shoulders=left(p.w2)||right(p.w3);
  }
  return slotOrders[Number(hands)+2*Number(shoulders)];
}

function footprints(box){
  const s=box.sightScale;
  const bore=(x,y,w,h)=>[400+(x-400)*s,250+(y-250)*s,w*s,h*s];
  const tape=flightTapeLayout(box),top=tape.midY-tape.half-tape.size-6;
  const tapeH=tape.midY+tape.half+2-top,tapeW=16+3.5*tape.size;
  return [
    {kind:'reticle',rect:bore(299,153,202,194)},
    ...[[508,301],[220,301],[508,165],[220,165]].map(([x,y],slot)=>({kind:'weapon',slot,rect:bore(x,y,72,26)})),
    {kind:'vitals',rect:box.vitals},{kind:'mission',rect:box.mission},
    {kind:'enemy',rect:box.radios.enemy},{kind:'ally',rect:box.radios.ally},
    {kind:'speed',rect:[tape.left-2,top,tapeW,tapeH]},
    {kind:'altitude',rect:[tape.right+2-tapeW,top,tapeW,tapeH]},
    {kind:'heading',rect:[400-tape.compassWidth/2,tape.compassY-tape.size-10,tape.compassWidth,2*tape.size+12]},
    {kind:'radar',rect:box.radar},{kind:'threats',rect:box.threats},
  ];
}
cockpitLayout.footprints=footprints(cockpitLayout);

export function visorLayout(bounds=null,{touch=false,controls=[],insets={}}={}){
  const scale=bounds?Math.min(bounds.width/800,bounds.height/500,1.5):1;
  const width=bounds?bounds.width/scale:800,height=bounds?bounds.height/scale:500;
  const x=400-width/2,y=250-height/2;
  const edge=Math.max(12,Math.min(35,width*.028));
  const left=x+edge+(insets.left||0)/scale,right=x+width-edge-(insets.right||0)/scale;
  const top=y+Math.max(7,height*.027)+(insets.top||0)/scale;
  const bottom=y+height-Math.max(8,height*.036)-(insets.bottom||0)/scale;
  const compact=touch||height*scale<450;
  const sightScale=Math.min(height*(compact?.15:.157)/cockpitLayout.boreRadius,(right-left)/520);
  const radioW=Math.min((right-left)*.30,compact?285:253);
  const radioH=Math.max(65,Math.min(89,compact?56/scale:height*.119));
  const radioY=top+(compact?21:29);
  const radios={enemy:[left,radioY,radioW,radioH],ally:[right-radioW,radioY,radioW,radioH]};
  const mission=[left,top-3,radioW,compact?23:27];
  const threatW=Math.min(262,2*Math.min(400-left-radioW,right-radioW-400)-14);
  const threats=[400-threatW/2,top+(compact?47:61),threatW,60];
  const mid=(bounds?.left||0)+(bounds?.width||width)/2;
  let room=right-left,portTop=bottom,portRight=left;
  for(const control of controls){
    const gap=control.right<=mid?mid-control.right:control.left>=mid?control.left-mid:Infinity;
    room=Math.min(room,Math.max(0,2*(gap-5)/scale));
    if(control.right<=mid){
      portTop=Math.min(portTop,y+(control.top-(bounds?.top||0))/scale);
      portRight=Math.max(portRight,x+(control.right-(bounds?.left||0))/scale);
    }
  }
  const vitalScale=Math.min(compact?1.12:1.2,room/300,height/435);
  const vitalW=300*vitalScale,vitalH=67*vitalScale;
  const vitals=[400-vitalW/2,bottom-vitalH,vitalW,vitalH];
  let radarSize=compact?Math.min(88,68/scale):Math.min(119,height*.20);
  let radarX=left,radarY=bottom-radarSize;
  if(touch&&controls.length){
    const gap=6/scale,above=portTop-gap-radarSize;
    if(above>250+height*.04){
      radarX=left+Math.max(64,66/scale);
      radarY=above;
    }else{
      radarX=portRight+gap;
      const sideRoom=vitals[0]-radarX-gap;
      if(sideRoom>=Math.min(radarSize,52/scale)){
        radarSize=Math.min(radarSize,sideRoom);
        radarY=bottom-radarSize;
      }else{
        radarSize=Math.min(radarSize,Math.max(50,vitals[1]-2*gap-(250+97*sightScale)));
        radarY=vitals[1]-gap-radarSize;
      }
    }
  }
  const radar=[radarX,radarY,radarSize,radarSize];
  const box={x,y,width,height,left,right,top,bottom,scale,sightScale,vitalScale,boreRadius:cockpitLayout.boreRadius,
    mission,radios,vitals,radar,threats,touch,compact,portTop};
  box.footprints=footprints(box);
  return box;
}
export const glassFootprints=visorLayout().footprints;
