/* Shared by the flat schematic and the hangar board. */
export const mechOutline=[
  [['head'],'M69 14 H91 L96 27 L88 36 H72 L64 27 Z M70 25 H90'],
  [['core'],'M62 38 L80 34 L98 38 L105 60 L92 78 H68 L55 60 Z'],
  [['fcs'],'M67 44 L80 41 L93 44 L90 51 H70 Z'],
  [['generator'],'M72 55 H88 L92 63 L87 73 H73 L68 63 Z'],
  [['os'],'M92 55 H98 L100 62 L95 69 L92 64 Z'],
  [['rs'],'M33 34 L55 36 L57 54 L47 61 L27 54 Z'],
  [['ls'],'M127 34 L105 36 L103 54 L113 61 L133 54 Z'],
  [['ra','arms'],'M32 57 L47 63 L44 79 L37 101 H24 L22 92 Z'],
  [['la','arms'],'M128 57 L113 63 L116 79 L123 101 H136 L138 92 Z'],
  [['booster'],'M53 58 L61 76 L57 90 L47 86 Z M107 58 L99 76 L103 90 L113 86 Z'],
  [['legs'],'M66 80 H94 L104 90 L96 102 L103 124 L118 128 V134 H91 L82 112 V101 H78 V112 L69 134 H42 V128 L57 124 L64 102 L56 90 Z M57 124 L70 125 M103 124 L90 125']
];

export const partBoard={width:2000,height:1250,rows:5,stats:8};
const font='"Malgun Gothic","Noto Sans KR",system-ui,sans-serif';
const colors={ink:'#edf5f1',dim:'#b6ced0',faded:'#839a9e',rule:'#3c565e',amber:'#f5a35b',
  gain:'#83e5d8',loss:'#ff9b92',neutral:'#a9babe'};
const num=new Intl.NumberFormat('ko-KR',{maximumFractionDigits:3});

function words(c,value,width){
  const lines=[];
  for(const word of String(value??'').split(/\s+/)){
    const last=lines.at(-1);
    if(last&&c.measureText(last+' '+word).width<=width)lines[lines.length-1]=last+' '+word;
    else lines.push(word);
  }
  return lines;
}
function caption(c,value,x,y,size=36,color=colors.ink,weight=600){
  c.font=weight+' '+size+'px '+font;
  c.fillStyle=color;
  c.fillText(value,x,y);
}
function textBlock(c,value,x,y,width,size,color,weight,maxLines=2){
  c.font=weight+' '+size+'px '+font;
  words(c,value,width).slice(0,maxLines).forEach((line,i)=>caption(c,line,x,y+i*(size+4),size,color,weight));
}
function slab(c,r,b,hover,hit){
  const {x,y,w,h}=b,focus=r.selected||hover.includes(r.action);
  c.fillStyle=focus?'#29434a':r.active?'#213640':'#162a33';
  c.fillRect(x,y,w,h);
  if(focus){
    c.lineWidth=2;c.strokeStyle=colors.amber;c.strokeRect(x+1,y+1,w-2,h-2);
    c.fillStyle=colors.amber;c.fillRect(x,y,7,h);
  }
  hit(r.action,x,y,w,h);
}
function buttons(c,rows,x,y,width,hover,hit,height=57){
  if(!rows.length)return;
  const w=(width-(rows.length-1)*8)/rows.length;
  for(const [i,r] of rows.entries()){
    const left=x+i*(w+8);
    slab(c,r,{x:left,y,w,h:height},hover,hit);
    caption(c,r.label,left+13,y+5,40,r.disabled?colors.faded:colors.ink,680);
  }
}

export function drawEquipmentList(c,title,rows,pager,box,hover,hit){
  const {x,y,w,h}=box;
  caption(c,title,x,y,47,colors.ink,750);
  for(const [i,r] of rows.entries()){
    const top=y+61+i*180;
    slab(c,r,{x,y:top,w,h:175},hover,hit);
    const color=r.disabled?colors.faded:colors.ink;
    c.font='700 48px '+font;
    const nameLines=words(c,r.label,w-26);
    textBlock(c,r.label,x+13,top+1,w-26,48,color,700);
    const meta=[r.price,r.value].filter(Boolean).join(' · ');
    textBlock(c,meta,x+13,top+(nameLines.length>1?102:56),w-26,42,r.disabled?colors.faded:colors.dim,600);

  }
  buttons(c,pager,x,y+h-50,w,hover,hit,47);
}

export function drawEquipmentDetail(c,d,box,hover,hit){
  if(!d)return;
  const {x,y,w,h}=box;
  const graphic={x:x+w-172,y:y-12,w:160,h:126};
  if(!d.model){
    c.fillStyle='#111f27';c.fillRect(graphic.x,graphic.y,graphic.w,graphic.h);
    c.strokeStyle=colors.rule;c.lineWidth=2;c.strokeRect(graphic.x,graphic.y,graphic.w,graphic.h);
    c.save();c.translate(graphic.x+14,graphic.y+4);c.scale(.83,.83);
    for(const [slots,path] of mechOutline){
      const active=slots.includes(d.slot);
      c.strokeStyle=active?colors.amber:'#849d9f';c.lineWidth=active?3:1.5;
      c.stroke(new Path2D(path));
    }
    c.restore();
  }else{
    c.textAlign='right';
    caption(c,'기체 옆 ↗',x+w,y+49,40,colors.dim);
    if(d.placeholder)caption(c,'임시 외형',x+w,y+94,38,colors.dim);
    c.textAlign='left';
  }
  caption(c,d.label,x,y-7,47,colors.ink,750);
  caption(c,d.empty?'현재 미장착':'현재 '+d.current,x,y+49,43,colors.dim);
  caption(c,d.status,x,y+94,38,colors.dim);
  let top=y+151;
  const currentX=x+425,deltaX=x+w-5;
  caption(c,'스펙',x,top,38,colors.dim);
  caption(c,d.empty?'새 장비':'현재 → 새 장비',currentX,top,38,colors.dim);
  c.textAlign='right';caption(c,'증감',deltaX,top,38,colors.dim);c.textAlign='left';
  top+=47;
  for(const [i,r] of d.statRows.entries()){
    const yy=top+i*52;
    c.fillStyle=colors.rule;c.fillRect(x,yy,w,1);
    const old=r.unit==='bool'||r.before==null?r.current:num.format(r.before);
    const compare=d.empty?r.candidate:old+' → '+r.candidate;
    c.font='600 38px '+font;
    const valueWidth=deltaX-currentX-c.measureText(r.delta).width-13;
    const compact=r.unit&&r.unit!=='bool'&&c.measureText(compare).width>valueWidth;
    caption(c,compact?r.label+' ('+r.unit+')':r.label,x,yy+2,48);
    caption(c,compact?old+' → '+(r.after==null?'—':num.format(r.after)):compare,currentX,yy+5,38);
    c.textAlign='right';caption(c,r.delta,deltaX,yy+5,38,colors[r.tone]);c.textAlign='left';
  }
  buttons(c,d.statPager,x,top+422,w,hover,hit,48);
  top+=485;
  c.fillStyle=colors.rule;c.fillRect(x,top-6,w,1);
  const totalsColumns=[0,404,760,w];
  for(const [i,r] of d.totals.entries()){
    const left=x+totalsColumns[i],edge=x+totalsColumns[i+1]-8;
    const from=r.limit?.[0],to=r.limit?.[1];
    const limit=to!==undefined?' / '+num.format(to):'';
    const previous=from!==undefined&&from!==to?' / '+num.format(from):'';
    const changed=r.after!==r.before||from!==to;
    caption(c,r.label,left,top+2,38,colors.dim);
    const current=num.format(r.before)+(changed?previous:limit);
    caption(c,current,left,top+45,38);
    c.textAlign='right';caption(c,r.delta,edge,top+(previous?2:45),38,colors[r.tone]);c.textAlign='left';
    if(changed)caption(c,'→ '+num.format(r.after)+limit,left,top+86,38);
  }
  const issues=[d.saleReason,d.reason,d.removeReason,d.moved?d.moved+'에서 이동':''].filter(Boolean);
  for(const [i,issue] of issues.entries()){
    caption(c,issue,x+(i%2)*w*.49,top+140+Math.floor(i/2)*38,38,issue===d.reason||issue===d.removeReason?colors.loss:colors.dim);
  }
  if(d.balance)caption(c,'구매 후 '+d.balance,x+w*.49,top+180,38,colors.dim);
  buttons(c,d.actions,x,y+h-123,w,hover,hit);
  buttons(c,d.browse,x,y+h-60,w,hover,hit);
}
