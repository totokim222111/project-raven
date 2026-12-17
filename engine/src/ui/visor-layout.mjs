import {flightTapeLayout,headingDigitsRect} from './flight-tapes.mjs';

// Coordinates describe the visible field, with the chassis boresight fixed at (400, 250).
export const visorWidth=25.4,visorDepth=18;
export const cockpitField={left:123,right:677,top:68,bottom:432};
// VR-HUD-SIZE. The headset glass spends k = 0.672 eye px per unit (20.8 m wide at 18 m in the 1024 x 930
// E-07 frame). For a 14 px glyph a Hangul line needs 23-24 units and digits or capitals 27-28 units, so
// the headset type table and the element positions below are the headset half of the one layout; the
// bore circle keeps its angular size (E-03, 10.7 deg). The whole 800 x 500 glass lies inside the clear
// canopy pane (ray cast from both eyes), so the larger blocks move out from the centre.
// Ammo labels sit beside the bore (upper / lower rows), clear of the radio cards above and the tapes outside.
// HUD-DECLUTTER 2: the alert slot is 300 wide (it sits below the lower ammo row and clear of the tapes), so a
// chapter notice such as "소각 빔 예고 · 좌우 회피" reads at E-07 without being squeezed.
export const vrSlots=Object.freeze({alert:{y:336,width:300},ammo:{upper:249,lower:300,inner:97,label:78}});
// Hangul ink is .94 em, capitals and digits .70 em: Hangul lines 23-24 units, figures 31 units for 14 eye px.
export const vrType=Object.freeze({body:24,radio:23,figure:31,value:32,unit:28,heading:31});
// HUD-DECLUTTER (2026-12-05, the user's "작게"): mission card, heading, speed, altitude and the alert slot at the
// smallest size that still meets E-07 under both measures. Digits and capitals 30 units (the conservative .70 em
// model gives 14.1 eye px; the real fonts measure 14.9–15.1), Hangul 23 (14.5 / 14.8), a slash count such as
// "0/3" 25 (.85 em model 14.3; real 15.2) and the "km/h" unit 25 (14.3 / 14.4), so the unit reads smaller than
// its figure. The flat glass scales the same elements by the same ratios (quietRatio).
export const vrQuiet=Object.freeze({figure:30,label:23,count:25,unit:25});
// HUD-DECLUTTER 2: a dev-only size trial (?dev=1&hudSmall=0.85, main.mjs) multiplies the glyph size of exactly
// these "작게" elements (mission card, heading, speed, altitude, target range tag, alert slot); positions stay.
// The default 1 leaves the release unchanged.
// WEAPON-CLASS (user decision 2026-12-07): these six elements now default to 85 %. They are the only E-07 exception
// (12 eye px floor, listed by name in `quietElements`); every other glyph keeps 14 px. The dev argument still overrides.
export const quietDefault=.85;
export const quietElements=Object.freeze(['mission','heading','speed','altitude','tag','vr-alert']);
export const quietFloorPx=12;
let quietTrial=quietDefault;
export function setQuietTrial(value){const v=Number(value);quietTrial=Number.isFinite(v)&&v>0?Math.min(1.2,Math.max(.4,v)):quietDefault;return quietTrial;}
export const quietTrialScale=()=>quietTrial;
export const quietRatio=Object.freeze({figure:vrQuiet.figure/vrType.figure,value:vrQuiet.figure/vrType.value,
  label:vrQuiet.label/vrType.body,unit:vrQuiet.unit/vrType.unit});
// HUD-TOP: the headset top column (boss row, status line, scan chips) spans 260–540 under the heading tape.
export const cockpitRadar=[14,292,104,104],cockpitThreats=[260,95,280,84];
const radar=cockpitRadar,threats=cockpitThreats;
const radios={enemy:[10,100,248,120],ally:[542,100,248,120]};
const mission=[30,24,244,72],vitals=[43,400,714,86];
export const cockpitLayout={
  x:0,y:0,width:800,height:500,...cockpitField,scale:1,projected:true,
  radios,radioTextScale:1,mission,vitals,radar,threats,vitalScale:1.95,boreRadius:74,sightScale:.88,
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

export function radioFootprint(box,lane){
  const [x,y,w,h]=box.radios[lane];
  return [x,y,w*(box.radioTextScale??1),h];
}

function footprints(box){
  const s=box.sightScale;
  const bore=(x,y,w,h)=>[400+(x-400)*s,250+(y-250)*s,w*s,h*s];
  const tape=flightTapeLayout(box),top=tape.midY-tape.half-tape.size-6;
  const tapeH=tape.midY+tape.half+2-top,tapeW=16+3.5*tape.size;
  if(box.projected){
    // VR-HUD-SIZE: headset rectangles follow the headset type table (ammo 25 units, tapes 28-30, labels 28).
    const {upper,lower,inner,label}=vrSlots.ammo;
    const ammo=[[400+inner,lower],[400-inner-label,lower],[400+inner,upper],[400-inner-label,upper]];
    return [
      {kind:'reticle',rect:bore(389-box.boreRadius,243-box.boreRadius,2*box.boreRadius+22,2*box.boreRadius+14)},
      ...ammo.map(([x,y],slot)=>({kind:'weapon',slot,rect:[x,y-26,label,34]})),
      {kind:'vitals',rect:box.vitals},{kind:'mission',rect:box.mission},
      {kind:'enemy',rect:radioFootprint(box,'enemy')},{kind:'ally',rect:radioFootprint(box,'ally')},
      {kind:'speed',rect:[tape.left-2,tape.midY-tape.half-32,104,tape.half*2+50]},
      {kind:'altitude',rect:[tape.right-108,tape.midY-tape.half-32,110,tape.half*2+50]},
      {kind:'heading',rect:[400-tape.compassWidth/2,tape.compassY-12,tape.compassWidth,48]},
      {kind:'radar',rect:box.radar},{kind:'threats',rect:box.threats},
    ];
  }
  return [
    {kind:'reticle',rect:bore(389-box.boreRadius,243-box.boreRadius,2*box.boreRadius+22,2*box.boreRadius+14)},
    ...[[508,301],[220,301],[508,165],[220,165]].map(([x,y],slot)=>({kind:'weapon',slot,rect:bore(x,y,72,26)})),
    {kind:'vitals',rect:box.vitals},{kind:'mission',rect:box.mission},
    {kind:'enemy',rect:radioFootprint(box,'enemy')},{kind:'ally',rect:radioFootprint(box,'ally')},
    {kind:'speed',rect:[tape.left-2,top,tapeW,tapeH]},
    {kind:'altitude',rect:[tape.right+2-tapeW,top,tapeW,tapeH]},
    {kind:'heading',rect:[400-tape.compassWidth/2,tape.compassY-tape.size-10,tape.compassWidth,2*tape.size+12]},
    {kind:'radar',rect:box.radar},{kind:'threats',rect:box.threats},
  ];
}
cockpitLayout.footprints=footprints(cockpitLayout);

// The flat, widescreen plate has a separate AP block and a lower instrument
// strip. Reserve what is actually painted so world markers can steer around it.
function fitDeck(box){
  const {width,height,left,right,bottom,top}=box;
  const u=Math.max(.907,Math.min(width/915,height/525,1.56));
  const gutter=Math.min(46*u,width*.032),x=left+gutter,end=right-gutter;
  const span=end-x,side=Math.min(212*u,span*.224),mid=Math.min(328*u,span*.392);
  const floor=bottom-6*u,base=floor-69*u;
  const unit=(side-12*u)*.5;
  const weapons=[[end-unit,base+36*u],[end-side,base+36*u],[end-unit,base],[end-side,base]]
    .map(([x,y])=>[x,y,unit,32*u]);
  const bars=[400-mid/2,floor-73*u,mid,41*u];
  const dial=[400-mid*.599,floor-32*u,mid*1.198,14*u];
  const heading=[dial[0],floor-18*u,dial[2],19*u];
  const health=[x,base,side,68*u];
  const tapeHalf=Math.min(107*u,.201*height);
  const tapeRect=x=>[x,250-tapeHalf-12*u,46*u,2*tapeHalf+17*u];
  box.deck={u,weapons,health,heading,tapeHalf};
  box.vitals=bars;box.radar=dial;
  box.threats[1]=top+21*u;
  box.mission[0]=left+6*u;box.mission[1]=top+10*u;
  for(const radio of Object.values(box.radios))radio[1]+=11*u;
  box.footprints=footprints(box).map(p=>{
    if(p.kind==='weapon')return {...p,rect:weapons[p.slot]};
    if(p.kind==='speed')return {...p,rect:tapeRect(left-4*u)};
    if(p.kind==='altitude')return {...p,rect:tapeRect(right-42*u)};
    if(p.kind==='heading')return {...p,rect:heading};
    return p;
  });
  box.footprints.push({kind:'health',rect:health});
  return box;
}
export function visorLayout(bounds=null,{touch=false,controls=[],insets={},radioRadar=false,desktop=false}={}){
  const scale=bounds?Math.min(bounds.width/800,bounds.height/500,1.5):1;
  const width=bounds?bounds.width/scale:800,height=bounds?bounds.height/scale:500;
  const x=400-width/2,y=250-height/2;
  const edge=Math.max(12,Math.min(35,width*.028));
  const left=x+edge+(insets.left||0)/scale,right=x+width-edge-(insets.right||0)/scale;
  const top=y+Math.max(7,height*.027)+(insets.top||0)/scale;
  const bottom=y+height-Math.max(8,height*.036)-(insets.bottom||0)/scale;
  const compact=touch||height*scale<450;
  const sightScale=Math.min(height*(compact?.123:.126)/cockpitLayout.boreRadius,(right-left)/570);
  const radioW=Math.min((right-left)*.30,compact?285:236);
  const radioH=radioRadar?Math.max(77,Math.min(89,compact?64/scale:height*.135)):Math.max(65,Math.min(89,compact?56/scale:height*.119));
  const radioY=top+(compact?21:29)+(radioRadar?11/scale:0);
  // The pause control is 44 CSS pixels tall even on short landscape screens.
  const allyY=touch?Math.max(radioY,y+(Math.max(6,insets.top||0)+48)/scale):radioY;
  const radios={enemy:[left,radioY,radioW,radioH],ally:[right-radioW,allyY,radioW,radioH]};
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
  let radarSize=compact?Math.min(88,68/scale):Math.min(104,height*.18);

  let radarX=left,radarY=bottom-radarSize;

  if(touch&&radioRadar)radarY=radioY+radioH+7;
  else if(touch&&controls.length){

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
    mission,radios,vitals,radar,threats,touch,compact,portTop,radioRadar,room};
  if(desktop&&!compact&&bounds?.width>=800&&bounds.width>=bounds.height*1.23)return fitDeck(box);
  box.footprints=footprints(box);
  return box;
}
export const glassFootprints=visorLayout().footprints;

export function lockLostLayout(box){
  if(box.projected){const {y,width}=vrSlots.alert;return {x:400,y,size:vrQuiet.figure*quietTrial,rect:[400-width/2,y-24,width,28]};}
  // HUD-DECLUTTER: the flat LOCK LOST shrinks by the headset ratio (31 -> 30).
  const size=Math.min(16/box.scale,22*box.sightScale)*quietRatio.figure*quietTrial;
  const y=250+43*box.sightScale;
  return {x:400,y,size,rect:[400-size*3.5,y-size,7*size,1.3*size]};
}

// ONB-2b. The interaction prompt and the tutorial coach share the band between the sight and the
// vitals. One placement serves desktop, touch and the headset; only the numbers come from the box.
export function promptLayout(box){
  if(box.projected){
    // Headset: one centred row (small controller outline + label) just above the vitals.
    const y=box.vitals[1]-7;
    return {kind:'row',x:400,y,size:vrType.body,iconScale:.5,top:y-24.5,bottom:y+3.5};
  }
  const size=Math.min(1.05,(box.vitals[1]-250-90*box.sightScale)/62),y=box.vitals[1]-57*size;
  // The smoke box spans y-4 … y+58·size; the key cap itself is drawn from y+9·size to y+45·size.
  return {kind:'box',size,y,top:y+7*size,bottom:y+47*size,rect:[400-83*size,y-6,168*size,62*size+3]};
}
export function coachSize(box){
  // Touch lines are at least as tall as the AP · EN numbers of the same screen (18 vitals units).
  return box.projected?vrType.body:box.touch?Math.max(15,18*box.vitalScale):13;
}
export function coachMaxWidth(box){
  let width=box.projected?560:440;
  const [rx,ry,rw,rh]=box.radar,band=[box.vitals[1]-64,box.vitals[1]];
  if(ry<band[1]&&ry+rh>band[0])width=Math.min(width,2*(400-(rx+rw)-10));
  if(box.touch&&box.room)width=Math.min(width,box.room-12);
  return width;
}
// Baselines of the coach lines (top to bottom). `prompt` is the prompt kind on the glass, if any.
export function coachPlacement(box,{lines=1,size=coachSize(box),prompt=null}={}){
  if(box.projected){
    // Headset stack under the bore: alert slot (336), coach line(s), prompt row (vitals - 9), vitals.
    const v=box.vitals[1],last=prompt?v-38:lines>1?v-11:v-32;  // prompt row baseline v-7
    const baselines=Array.from({length:lines},(_,i)=>last-(lines-1-i)*25);
    return {size,lead:25,baselines,top:baselines[0]-size*.82,bottom:last+size*.13};
  }
  const lead=box.projected?25:size*1.24;
  let bottom;
  if(prompt&&box.projected)bottom=promptLayout(box).top-2;
  else if(prompt==='box')bottom=promptLayout(box).top-4;
  // Headset: the band under the alert slot below the bore (see vrSlots), one or two lines.
  else bottom=box.vitals[1]-(box.projected?(lines>1?3:28):box.touch?8:14);
  const last=bottom-size*.3;
  const baselines=Array.from({length:lines},(_,i)=>last-(lines-1-i)*lead);
  return {size,lead,baselines,top:baselines[0]-size*1.02,bottom:last+size*.3};
}
// Split a coach line at the separator nearest the middle so both halves fit; two lines at most.
export function wrapCoach(text,measure,maxWidth,maxLines=2){
  if(maxLines<2||measure(text)<=maxWidth)return [text];
  const cuts=[];
  for(const sep of [' · ',' / ']){
    let at=text.indexOf(sep);
    while(at>0){cuts.push([at,sep]);at=text.indexOf(sep,at+1);}
  }
  let best=null;
  for(const [at,sep] of cuts){
    const head=text.slice(0,at).trim(),tail=text.slice(at+sep.length).trim();
    const width=Math.max(measure(head),measure(tail));
    if(!best||width<best.width)best={width,lines:[head,tail]};
  }
  return best?best.lines:[text];
}

// HUD-TOP. One column under the heading tape holds the boss information in fixed slots: S1 the boss
// row(s) (name, right label, AP bar, ACS), S2 one status line, S3 the scan chips. Every element reads
// its height from this table instead of its own fixed coordinate, so nothing slides into a neighbour
// when the platform scale changes. With two boss rows S2 and S3 share one slot.
export function topColumnLayout(box,{rows=1}={}){
  const [x,top,width]=box.threats,xr=Boolean(box.projected);
  const grow=xr?1:Math.max(1,.87/box.scale);
  const size=(xr?24:12.5)*grow,row=(xr?31:19)*grow,n=Math.max(1,Math.min(2,rows));
  const first=xr?top+13:top,rowsY=n>1?[first,first+row]:[first];
  const s2=rowsY.at(-1)+(xr?35:25*grow);
  const s3=n>1?null:s2+(xr?25:17.5*grow);
  const chipSize=xr?24:Math.max(12.5*grow,11.5/box.scale);
  const columnTop=first-(xr?13:10.5*grow),bottom=(s3??s2)+(xr?size*.45:11*grow);
  const digits=headingDigitsRect(box),digitsBottom=digits[1]+digits[3]+2;
  // The lowest slot may reach the upper ammo labels (sight-local 170…187, anchored at 288 / 512);
  // then its text keeps to the gap between them.
  // HUD-DECLUTTER: the headset ammo labels sit lower (vrSlots.ammo.upper, ink from 24 units above), so the
  // headset slot keeps the full column width (the scan chip was squeezed to 39 % of its width before).
  const ammoTop=xr?vrSlots.ammo.upper-24:250+(170-250)*box.sightScale,last=s3??s2;
  const slotWidth=last+chipSize*.45>ammoTop?Math.min(width-8,2*(512-400)*box.sightScale-10):width-8;
  // Headset digits (range, percent) have a small cap height; 30 units keeps them at E-07 like the 24 unit Hangul.
  const labelSize=xr?30:size;
  return {x,width,top:columnTop,bottom,size,labelSize,row,rows:rowsY,s2,s3,merged:n>1,statusSize:size,chipSize,slotWidth,xr,
    foldHeading:!box.deck&&columnTop<digitsBottom,rect:[x,columnTop,width,bottom-columnTop]};
}
// Sight-local spot (before the sight scale) of the mission reading line: above the bore, clear of the
// upper ammo labels (local 185). With a target name tag at 150 the reading moves up a line.
export function readingSpot(scanSize,tagged,box=null){
  if(box?.projected){
    // Headset: tag baseline at 182, reading line at 154 (logical), expressed in sight-local units.
    const local=y=>250+(y-250)/box.sightScale;
    return tagged?local(154):local(182);
  }
  return tagged?150-(scanSize+8):150;
}
export function vrTagSpot(box){return 250+(182-250)/box.sightScale;}
// VR-HUD-SIZE. Headset slots below the bore circle: B1 (one alert line: LOCK LOST, WARNING, or the flight
// state and tactic) between the lower ammo labels, then the coach band and the prompt row (promptLayout).
