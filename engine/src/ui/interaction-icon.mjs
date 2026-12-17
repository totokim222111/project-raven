import {keyName,padName,padFamily} from '../engine/bindings.mjs';
import {terms} from './control-terms.mjs';

const amber='#F59E0B', cyan='#85D8D3', tau=2*Math.PI;
const labels={scan:terms.scan,return:terms.return,supply:terms.supply,assaultArmor:'어설트 아머',repair:terms.repair,confirm:'확인',back:terms.back};
const menu=action=>action==='confirm'||action==='back';

export function interactionIcon(prompt,device,bindings){
  if(!prompt)return null;
  const {action}=prompt,back=action==='back',repair=action==='repair';
  if(action==='poke')return {...prompt,device:'poke',label:'직접 누르기'};
  const bind=repair?'repair':'scan';
  const label=prompt.hangar?({confirm:'선택',back:'뒤로',move:'이동'})[action]:labels[action];
  if(prompt.hangar&&action==='move'){
    if(device==='xr')return {...prompt,device,label,hand:'left',control:'stick'};
    if(device==='pad')return {...prompt,device,label,control:prompt.axes?'axes':prompt.horizontal?'horizontal':'vertical'};
    return {...prompt,device:'key',label,control:prompt.axes?'←↑↓→':prompt.horizontal?'← →':'↑ ↓'};
  }
  if(device==='touch')return {...prompt,device,label,control:repair?'repair':'scan'};
  if(device==='xr'){
    const control=menu(action)?(back?'B':'trigger'):repair?'Y':'X';
    const hold=prompt.pulse?{seconds:0,held:false}:prompt;
    return {...prompt,...hold,device,label:menu(action)?label:control+(hold.seconds?' 길게 · ':' · ')+label,
      hand:menu(action)?'right':'left',control};
  }
  if(device==='pad'){
    const access=prompt.physical||action==='return';
    const control=menu(action)?Number(back):access?(bindings.pad.access??bindings.pad.scan):bindings.pad[bind];
    const family=padFamily(bindings),cap=padName(control,true,bindings);
    return {...prompt,device,control,cap,family,label:access?cap+' 길게 · '+label:label};
  }
  const code=menu(action)?back?'Escape':'Enter':bindings.key[bind]?.find(Boolean);
  if(!code)return null;
  return {...prompt,device:code.startsWith('Mouse')?'mouse':'key',label,control:code.startsWith('Mouse')?Number(code.at(-1)):keyName(code,true)};
}

export function iconProgress(icon,time,reduced){
  if(icon.held)return icon.progress;
  return reduced?0:Math.min(1,time%(1/1.2)/(icon.seconds||1));
}

function path(c,points){
  c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke();
}
function round(c,x,y,w,h,r){c.beginPath();c.roundRect(x,y,w,h,r);c.stroke();}
function disc(c,x,y,r){c.beginPath();c.arc(x,y,r,0,tau);c.stroke();}
function roundOutline(x,y,w,h,r){
  const outline=new Path2D();
  outline.moveTo(x+w/2,y);outline.arcTo(x+w,y,x+w,y+h,r);outline.arcTo(x+w,y+h,x,y+h,r);
  outline.arcTo(x,y+h,x,y,r);outline.arcTo(x,y,x+w,y,r);outline.closePath();
  return [outline,2*(w+h-4*r)+tau*r];
}
function circleOutline(x,y,r){
  const outline=new Path2D();outline.arc(x,y,r,-Math.PI/2,1.5*Math.PI);
  return [outline,tau*r];
}
function letter(c,text,x,y,size=10,max=Infinity){
  c.font=`750 ${size}px system-ui,sans-serif`;c.textAlign='center';c.textBaseline='middle';
  // A dark rim under the glyph keeps key names readable over bright floor light (glass HUD, no plate).
  const ink=c.strokeStyle,width=c.lineWidth;
  // fillText draws nothing for a non-finite maxWidth, so only pass a real fitting width.
  const fit=Number.isFinite(max)?[max]:[];
  c.save();c.shadowBlur=0;c.lineWidth=Math.max(2.2,size*.24);c.strokeStyle='rgba(3,10,16,.86)';c.strokeText(text,x,y+.5,...fit);c.restore();
  c.lineWidth=width;c.fillStyle=ink;c.fillText(text,x,y+.5,...fit);
}
function part(c,active,squash,x,y,draw){
  c.save();c.strokeStyle=active?amber:cyan;
  if(active){c.translate(x,y+1.6*squash);c.scale(1-.13*squash,1-.20*squash);c.translate(-x,-y);}
  draw();c.restore();
}
function quest(c,icon,press){
  const left=icon.hand==='left',ix=x=>left?x:80-x;
  c.beginPath();c.ellipse(40,17,24,12,0,0,tau);c.stroke();
  path(c,[[ix(15),19],[ix(17),10],[ix(27),4],[ix(50),4],[ix(62),11],[ix(63),24],[ix(58),31],[ix(48),32],[ix(38),50],[ix(29),54],[ix(17),50],[ix(15),43],[ix(23),27],[ix(15),19]]);
  for(const [x,y,key] of [[45,18,left?'X':'A'],[55,12,left?'Y':'B']])part(c,icon.control===key,press,ix(x),y,()=>{
    disc(c,ix(x),y,4.9);letter(c,key,ix(x),y,7);
  });
  part(c,icon.control==='stick',press,ix(28),16,()=>{
    disc(c,ix(28),16,6);disc(c,ix(28)+(icon.direction??0)*3*press,16,3.7);
    if(icon.direction)path(c,[[ix(28)+8*icon.direction,16],[ix(28)+14*icon.direction,16],[ix(28)+11*icon.direction,13]]);
    // L3/R3: a press arrow above the stick cap, sinking with the press animation.
    if(icon.click)stickClick(c,ix(28),16-9+2*press);
  });
  if(left&&(icon.showMenu||icon.control==='menu'))part(c,icon.control==='menu',press,ix(36),27,()=>{
    disc(c,ix(36),27,2.9);path(c,[[ix(34.6),26.1],[ix(37.4),26.1]]);path(c,[[ix(34.6),27.9],[ix(37.4),27.9]]);
  });
  part(c,icon.control==='trigger',press,ix(57),31,()=>path(c,[[ix(60),26],[ix(60)-Math.sign(ix(57)-40)*3*press,34],[ix(55),37],[ix(51),34]]));
  part(c,icon.control==='grip',press,ix(42),39,()=>path(c,[[ix(47),34],[ix(41),44],[ix(38),45]]));
  if(icon.control==='X')return circleOutline(ix(45),18,6.3);
}
function stickClick(c,x,y){path(c,[[x,y-4],[x,y]]);path(c,[[x-2,y-2],[x,y],[x+2,y-2]]);}
// Outline anchors in icon units (80 x 55), shared with the controls guide leader lines.
const padButtons=[[60,27],[68,20],[52,20],[60,13],[19,8],[61,8],[13,12],[67,12],[34,16],[43,16],[23,17],[45,32],[26,28],[26,38],[21,33],[31,33]];
const psButtons=[...padButtons.slice(0,8),[29,14],[50,14],[32,32],[48,32],[17,15],[17,25],[12,20],[22,20]];
export const padAnchors=family=>(family==='ps'?psButtons:padButtons).map(([x,y])=>[x,y]);
export function questAnchors(hand){
  const left=hand==='left',ix=x=>left?x:80-x;
  return {stick:[ix(28),16],X:[ix(45),18],Y:[ix(55),12],A:[ix(45),18],B:[ix(55),12],trigger:[ix(58),31],grip:[ix(42),41],menu:[ix(36),27]};
}
export const mouseAnchors={0:[30,14],1:[40,15],2:[50,14],move:[40,47]};
function pad(c,icon,press){
  path(c,[[23,7],[57,7],[68,10],[75,22],[78,42],[73,49],[67,49],[55,38],[25,38],[13,49],[7,49],[2,42],[5,22],[12,10],[23,7]]);
  const buttons=icon.family==='ps'?psButtons:padButtons;
  if(icon.family==='ps')round(c,32,10,15,11,1.8);
  for(const [x,y] of buttons.slice(10,12))disc(c,x,y,4.7);
  for(let i=0;i<buttons.length;i++){
    const [x,y]=buttons[i],active=icon.control===i||icon.control==='axes'&&i>=12||icon.control==='horizontal'&&i>=14||icon.control==='vertical'&&[12,13].includes(i);
    part(c,active,press,x,y,()=>{
      if(i>=12)round(c,x-2.7,y-2.7,5.4,5.4,.8);
      else if(i<4){disc(c,x,y,3.8);letter(c,padName(i,true,icon.family),x,y,icon.family==='ps'?6:5);}
      else disc(c,x,y,2);
      if((i===10||i===11)&&active&&icon.click)stickClick(c,x,y-7.4+1.6*press);
    });
  }
  const point=buttons[icon.control];
  if(point){const [x,y]=point;return icon.control>=12?roundOutline(x-3.8,y-3.8,7.6,7.6,1.5):circleOutline(x,y,icon.control<4?5:icon.control>=10?5.7:3.6);}
}
function mouse(c,icon,press){
  round(c,21,3,38,49,16);path(c,[[21,25],[59,25]]);path(c,[[40,4],[40,9]]);path(c,[[40,22],[40,25]]);
  const halves=[{id:0,x:30,left:true},{id:2,x:50,left:false}];
  let outline;
  for(const {id,x,left} of halves)if(icon.control===id)part(c,true,press,x,16,()=>{
    const edge=left?23:57,mid=left?36:44;
    const face=new Path2D();face.moveTo(mid,5);
    if(left){face.lineTo(mid,23);face.lineTo(edge,23);face.lineTo(edge,18);face.quadraticCurveTo(edge,7,mid,5);}
    else{face.quadraticCurveTo(edge,7,edge,18);face.lineTo(edge,23);face.lineTo(mid,23);}
    face.closePath();c.stroke(face);outline=[face,55.5];
  });
  part(c,icon.control===1,press,40,15,()=>round(c,37,10,6,11,3));
  if(icon.control===3||icon.control===4){
    for(const [i,y] of [[3,25],[4,34]])part(c,icon.control===i,press,19,y,()=>round(c,16,y-3,6,6,2));
  }
  if(icon.control===1)return roundOutline(36,9,8,13,3);
  if(icon.control===3||icon.control===4)return roundOutline(15,icon.control===3?21:30,8,8,2);
  return outline;
}
function key(c,icon,press){
  // Long names (Space, L Shift) shrink to fit the cap instead of spilling past it.
  const text=String(icon.control),size=text.length>3?Math.max(10,Math.min(15,56/(text.length*.62))):15;
  part(c,true,press,40,27,()=>{round(c,12,9,56,36,6);path(c,[[18,41],[62,41]]);letter(c,text,40,25,size,50);});
  return roundOutline(10,7,60,40,8);
}
function poke(c){
  path(c,[[26,43],[22,36],[25,31],[34,35],[34,14],[38,11],[42,14],[42,25],[48,23],[55,27],[55,35],[50,43]]);
  disc(c,38,6,2);path(c,[[24,7],[31,7]]);path(c,[[45,7],[52,7]]);
}

// Draw one device outline in icon units with the caller's transform and stroke style.
export function drawDeviceOutline(c,icon,press=0){
  const draw={xr:quest,pad,mouse,key,poke}[icon?.device];
  return draw?draw(c,icon,press):undefined;
}

export function drawInteractionIcon(c,icon,x,y,scale,time,reduced=false,withLabel=true){
  if(!icon||icon.device==='touch')return;
  const press=icon.seconds||reduced?0:(1-Math.cos(time*1.2*tau))/2;
  // Button letters inside the outline are part of the picture (the label beside it carries the words);
  // glyph audits skip what is drawn while iconGlyphs is set.
  c.iconGlyphs=true;
  c.save();c.translate(x,y);c.scale(scale,scale);c.lineWidth=1.6;c.lineJoin='round';c.lineCap='round';c.strokeStyle=cyan;
  c.shadowColor=cyan;c.shadowBlur=3;
  if(icon.device==='poke'){c.strokeStyle=amber;c.shadowBlur=0;}
  const draw={xr:quest,pad,mouse,key,poke}[icon.device],outline=draw(c,icon,press);
  if(icon.seconds&&outline){
    const [shape,length]=outline,portion=iconProgress(icon,time,reduced);
    c.globalAlpha=.35;c.strokeStyle=amber;c.stroke(shape);c.globalAlpha=1;
    if(portion){c.setLineDash([length*portion,length]);c.stroke(shape);c.setLineDash([]);}
  }
  c.iconGlyphs=false;
  if(withLabel){c.strokeStyle=cyan;letter(c,icon.label,113,27,15);}
  c.restore();
}
