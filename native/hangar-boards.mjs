import {MissionBoard} from '../render/mission-board.mjs';
import {surfaceHold} from '../render/frame-budget.mjs';
import {WorkshopBoard} from '../render/workshop-board.mjs';
import {drawInteractionIcon,interactionIcon} from '../ui/interaction-icon.mjs';
import {menuIcons,primaryAction,traitChips} from './hangar.mjs';
import {cardStatus,creditsInThousands,displayChange,format,listPageControls,partArtId,shopSorts,xrSpecPages,xrStatPageSize} from './parts-bench.mjs';
import {scrollLists} from './hangar.mjs';
import {loadPartThumbs,partThumb,partStatusIcon,partThumbCount,statusIcon,typeGlyphs} from './part-panels.mjs';
import {mechOutline} from '../ui/part-board.mjs';

const W=1408,H=1296,pad=42,edge=W-pad,amber='#ffb269',ink='#f1f5f7',dim='#adbfcb';
const type='"Raven KR","Malgun Gothic","Noto Sans KR",sans-serif',mono='Consolas,'+type;
const compact='"Arial Narrow","Roboto Condensed",'+mono;
const partNumbers='RavenPartNumbers,'+type;
const exact={exact:true};
const cardText={exact:true,min:38};
const tableNumber={exact:true,min:38,uniform:true};
let partFont;
const fmt=n=>Math.round(n).toLocaleString('ko-KR');
const glyphs=new Map(Object.entries(menuIcons).map(([key,path])=>[key,new Path2D(path)]));
const partGlyphs=new Map(Object.entries(typeGlyphs).map(([key,path])=>[key,new Path2D(path)]));
const framePaths=mechOutline.map(([slots,path])=>({slots,shape:new Path2D(path)}));
const changed=new WeakMap();
const reports=new Set(['operations','arena']);
const changeColor={gain:'#83e5d8',loss:'#ffc17a',neutral:dim};
const boardTab=tab=>({...tab,label:tab.label.replace(' · 미읽음 ',' · ')});
function sameWorkshopPage(before,after){
  if(!before||before.screen!==after.screen||before.title!==after.title||before.kicker!==after.kicker)return false;
  const a=before.equipment,b=after.equipment;
  if(!a||!b)return !a&&!b&&before.lines?.map(row=>row.action).join()===after.lines?.map(row=>row.action).join();
  return a.slot===b.slot&&a.column===b.column&&a.detail?.id===b.detail?.id&&
    a.detail?.statRows[0]?.key===b.detail?.statRows[0]?.key&&
    (a.column?a.listRows:a.slotRows)[0]?.id===(b.column?b.listRows:b.slotRows)[0]?.id;
}
function label(c,text,x,y,size,color=ink,weight=650,family=type){
  c.font=weight+' '+size+'px '+family;c.fillStyle=color;c.fillText(String(text??''),x,y);
}
export function ellipsis(c,value,width){
  const text=String(value??'');
  if(c.measureText(text).width<=width)return text;
  const letters=Array.from(text);
  while(letters.length){
    letters.pop();
    const shortened=letters.join('').trimEnd()+'…';
    if(c.measureText(shortened).width<=width)return shortened;
  }
  return '';
}
// Measure with the same font used to paint. Keep Korean words whole unless
// a single word exceeds the column, and reserve the full height of each line.
function textBox(c,value,width,{size=44,color=dim,weight=600,family=type,leading=size+8,limit=Infinity}={}){
  const font=weight+' '+size+'px '+family;
  c.font=font;
  const lines=[];
  for(const paragraph of String(value??'').split('\n')){
    let line='';
    for(const word of paragraph.trim().split(/\s+/).filter(Boolean)){
      const joined=line?line+' '+word:word;
      if(c.measureText(joined).width<=width){line=joined;continue;}
      if(line)lines.push(line);
      line='';
      for(const char of word){
        if(line&&c.measureText(line+char).width>width){lines.push(line);line='';}
        line+=char;
      }
    }
    if(line)lines.push(line);
  }
  if(lines.length>limit){
    lines.length=limit;
    let last=lines.at(-1);
    while(last&&c.measureText(last+'…').width>width)last=last.slice(0,-1);
    lines[limit-1]=last.trimEnd()+'…';
  }
  return {
    lines,
    height:lines.length*leading,
    paint(x,y){
      c.font=font;c.fillStyle=color;
      lines.forEach((line,i)=>c.fillText(line,x,y+i*leading));
    }
  };
}
function copy(c,value,x,y,width,style){
  const box=textBox(c,value,width,style);
  box.paint(x,y);return box.height;
}
function radioCaption(board,call,x,y,width,write){
  const c=board.ctx;
  const caption=[call.speaker,call.text].filter(Boolean).join(' · ');
  if(!caption)return;
  const lines=textBox(c,caption,width-59,{size:33,weight:650}).lines;
  const middle=Math.ceil(lines.length/2);
  const balanced=lines.length>2?[lines.slice(0,middle).join(' '),lines.slice(middle).join(' ')]:lines;
  c.fillStyle='#25353d';c.fillRect(x,y,width,61);
  c.fillStyle=amber;c.fillRect(x,y,3,61);
  glyph(c,'radio',x+10,y+16,27);
  balanced.forEach((line,i)=>write(line,x+46,y+i*30+1,width-58,32));
}
function fitted(c,value,x,y,width,size,color=ink,weight=650,family=type){
  c.font=weight+' '+size+'px '+family;
  c.fillStyle=color;c.fillText(ellipsis(c,value,width),x,y);
}
function inkLabel(c,value,x,center,width,size,color,weight,inkHeight,family=type,align='left',fit=''){
  c.save();c.textBaseline='alphabetic';c.font=weight+' '+size+'px '+family;c.fillStyle=color;
  if(inkHeight){
    const sample=c.measureText(String(value??''));
    const height=sample.actualBoundingBoxAscent+sample.actualBoundingBoxDescent;
    if(height>inkHeight||height>size*.48&&height<inkHeight){
      size=Math.ceil(size*inkHeight/height);
      c.font=weight+' '+size+'px '+family;
    }
  }
  const text=fit==='compact'?String(value??''):ellipsis(c,value,width);
  let m=c.measureText(text);
  const ink=m.actualBoundingBoxAscent+m.actualBoundingBoxDescent;
  if(fit&&ink>0&&ink<inkHeight){
    size=Math.ceil(size*inkHeight/ink);
    c.font=weight+' '+size+'px '+family;
    m=c.measureText(text);
  }
  const ascent=m.actualBoundingBoxAscent,descent=m.actualBoundingBoxDescent;
  const squeeze=fit?Math.min(1,width/Math.max(1,m.width)):1;
  if(align==='right')x+=width-m.width*squeeze;
  else if(align==='center')x+=(width-m.width*squeeze)/2;
  const height=ascent+descent;
  if(squeeze<1)c.fillText(text,x,center+(ascent-descent)/2,width);
  else c.fillText(text,x,center+(ascent-descent)/2);
  c.restore();
  return {value:text,size,x:x-m.actualBoundingBoxLeft*squeeze,y:center-height/2,
    w:Math.max(0,m.actualBoundingBoxLeft+m.actualBoundingBoxRight)*squeeze,height};
}
function glyph(c,key,x,y,size=35,part=false,color){
  c.save();c.translate(x,y);c.scale(size/20,size/20);
  c.strokeStyle=color??(part?'#c2d9d9':key==='shield'?'#f3cb61':key==='whale'?'#83e5d8':amber);
  c.lineWidth=1.35;
  c.stroke((part&&partGlyphs.get(key))||glyphs.get(key)||glyphs.get('operations'));c.restore();
}
function partPicture(c,id,slot,x,y,w,h){
  id=partArtId(id,slot);
  const tile=partThumb(id),width=Math.min(w,h*1.6),height=width/1.6;
  const left=x+(w-width)/2,top=y+(h-height)/2;
  if(tile){
    c.drawImage(tile.atlas.image,tile.x,tile.y,tile.width,tile.height,left,top,width,height);
  }else if(id){
    c.fillStyle='#162731';c.fillRect(left,top,width,height);
    const size=Math.min(48,height*.67);
    glyph(c,'slot-'+slot,x+(w-size)/2,y+(h-size)/2,size);
  }else{
    c.save();c.setLineDash([5,5]);c.strokeStyle='#526a73';
    c.strokeRect(left+2,top+2,width-4,height-4);c.restore();
  }
  return {x:left,y:top,w:width,h:height,art:Boolean(tile)};
}
function cardPicture(c,id,slot,x,y,w,h){
  const tile=partThumb(partArtId(id,slot)),bounds=tile?.card?.xr;
  if(!bounds)return partPicture(c,id,slot,x,y,w,h);
  const [width,height,dx,dy,angle]=bounds;
  const scale=Math.min(w/width,h/height);
  c.save();
  c.beginPath();c.rect(x,y,w,h);c.clip();
  c.translate(x+w/2-dx*scale,y+h/2-dy*scale);
  c.rotate(angle*Math.PI/180);
  c.drawImage(tile.atlas.image,tile.x,tile.y,tile.width,tile.height,
    -tile.width*scale/2,-tile.height*scale/2,tile.width*scale,tile.height*scale);
  c.restore();
  return {w,h,art:true,inkWidth:width*scale,inkHeight:height*scale,angle};
}

// Equipment boards retain square canvas pixels. Fit with font size and ellipsis only.
function equipmentInk(c,value,x,y,width,size,color,weight,height,family,align,options={}){
  const valueText=String(value??'');
  c.save();
  c.textBaseline='alphabetic';
  c.fillStyle=color;
  const baseSize=size;
  const setFont=()=>{c.font=weight+' '+size+'px '+family;};
  const inkHeight=m=>m.actualBoundingBoxAscent+m.actualBoundingBoxDescent;
  const reference=text=>/[0-9A-Za-z가-힣]/u.test(text)?text:'H';
  const measure=text=>inkHeight(c.measureText(reference(text)));
  const minimum=Math.max(options.min??41,height||0);
  function metrics(text){
    size=baseSize;setFont();
    const sample=options.uniform?'0':text;
    const measured=measure(sample);
    // Keep typographic height stable for punctuation, and record its separate ink bounds.
    if(measured){
      size=Math.ceil(size*minimum/measured);setFont();
      while(measure(sample)<minimum){size++;setFont();}
      if(options.uniform){
        do{size--;setFont();}while(size>1&&measure(sample)>=minimum);
        size++;setFont();
      }
    }
    return c.measureText(text);
  }
  let text=valueText,m=metrics(text);
  const edges=()=>[Math.max(0,m.actualBoundingBoxLeft),Math.max(m.width,m.actualBoundingBoxRight)];
  const fits=()=>edges()[0]+edges()[1]<=width;
  if(options.exact&&!options.uniform){
    while(!fits()&&size>1){
      size--;setFont();
      if(measure(text)<minimum){size++;setFont();break;}
      m=c.measureText(text);
    }
  }else if(!options.exact&&!fits()){
    const chars=Array.from(valueText);
    do{
      chars.pop();
      text=chars.join('').trimEnd()+'…';
      m=metrics(text);
    }while(chars.length&&!fits());
    if(!fits()){text='';m=c.measureText(text);}
  }
  const [left,right]=edges();
  const baseline=y+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2;
  const paintX=align==='right'?x+width-right:align==='center'?x+(width-left-right)/2+left:x+left;
  if(text&&!options.probe)c.fillText(text,paintX,baseline);
  const naturalWidth=m.actualBoundingBoxLeft+m.actualBoundingBoxRight;
  const naturalHeight=inkHeight(m);
  const mark={value:text,source:valueText,size,x:paintX-m.actualBoundingBoxLeft,y:y-naturalHeight/2,
    w:naturalWidth,height:naturalHeight,naturalWidth,naturalHeight,angularHeight:Math.max(naturalHeight,measure(text)),
    advance:left+right,fits:fits(),exact:Boolean(options.exact),minimumDegrees:minimum>=61?2.1:1.2};
  c.restore();
  return mark;
}

const xrShortType={'4각 호버':'4각','4각 중장':'4각','이각 경량':'이각','이각 중량':'이각'};
const quickTypes={'기관단총':'기관총','플라즈마':'플라즈','고속 회복':'회복','EN 특화':'EN형',
  '발진 가속':'발진','순항 고속':'순항','수중 추진':'수중'};
const quickStat={'AP 증가량':'AP','EN 용량':'EN 용량','드론 발당 공격력':'발당 공격','유도 선회율':'선회율'};
// WEAPON-CLASS: the headset card shows the ballistic class as a symbol badge (no letters; the detail board names
// it): straight line = direct, curved arrow = guided, lob with a ground tick = arc, blade = melee, ring = auto.
const trajectoryInk={direct:'#a9e7ea',guided:'#ffe14d',arc:'#ffbe7a',melee:'#d9dfe2',auto:'#a9dcb5'};
export function trajectorySymbol(c,kind,x,y,w=44,h=28){
  const color=trajectoryInk[kind];
  if(!color)return null;
  c.save();c.strokeStyle=color;c.lineWidth=2.4;c.lineCap='round';c.lineJoin='round';
  c.fillStyle='#081218b8';c.fillRect(x,y,w,h);c.strokeRect(x+1,y+1,w-2,h-2);
  const l=x+6,r=x+w-6,mid=y+h/2;
  c.beginPath();
  if(kind==='direct'){c.moveTo(l,mid);c.lineTo(r,mid);c.moveTo(r-6,mid-5);c.lineTo(r,mid);c.lineTo(r-6,mid+5);}
  else if(kind==='guided'){c.moveTo(l,y+h-7);c.quadraticCurveTo(l,y+7,r,y+8);c.moveTo(r-7,y+3);c.lineTo(r,y+8);c.lineTo(r-6,y+14);}
  else if(kind==='arc'){c.moveTo(l,y+h-7);c.quadraticCurveTo((l+r)/2,y-6,r,y+h-7);c.moveTo(r-6,y+h-4);c.lineTo(r+3,y+h-4);}
  else if(kind==='melee'){c.moveTo(l,y+h-6);c.lineTo(r,y+6);c.moveTo(l+4,y+h-12);c.lineTo(l+10,y+h-6);}
  else {c.arc(x+w/2,mid,h/2-7,0,Math.PI*2);c.moveTo(x+w/2+h/2-3,mid);c.arc(x+w/2,mid,2,0,Math.PI*2);}
  c.stroke();c.restore();
  return {x,y,w,h};
}
function triangle(c,x,y,size,tone,refHeight){
  const up=tone==='gain',tip=y+(up?0:size),base=y+(up?size:0);
  c.fillStyle=changeColor[tone];
  c.beginPath();c.moveTo(x+size/2,tip);c.lineTo(x+size,base);c.lineTo(x,base);c.closePath();c.fill();
  return {x,y,w:size,height:size,refHeight,tone};
}
function directionalChange(c,write,delta,left,y,width,tone,uniform=false){
  const symbol=delta[0],dir=symbol==='▲'||symbol==='▼';
  const reserve=dir?41:0;
  const numeric=uniform&&dir;
  const mark=write(dir?delta.slice(1).trim():delta,left+reserve,y,width-reserve,
    41,changeColor[tone],700,partNumbers,numeric?38:41,'right',numeric?tableNumber:exact);
  if(dir&&mark.value){
    const size=Math.ceil(mark.height*.75);
    mark.triangle=triangle(c,mark.x-size-5,y+(41-size)/2,size,tone,mark.height);
  }
  return mark;
}
function measurePartInk(c,value,minimum=41,family=partNumbers,options=exact){
  return equipmentInk(c,value,0,0,Infinity,41,ink,700,minimum,family,'left',{...options,probe:true}).advance;
}
function partGrid(c,card,hover,x,w,height,write,bar,hit,rows,rails=[]){
  const e=card.equipment,rail=214,gridX=x+rail,gridW=w-rail,footer=height-75;
  const filters=[{action:'sort',label:shopSorts[e.sort]+'순'}];
  if(card.screen==='shop'){
    filters.unshift({action:'shop-mode/buy',label:'구매',selected:!e.selling},{action:'shop-mode/sell',label:'판매',selected:e.selling});
    if(!e.selling)filters.push({action:'filter/affordable',label:'예산 내',selected:e.affordable});
  }
  else if(!card.retry)filters.unshift({action:'loadouts',label:'구성 저장'});
  bar(filters,gridX,8,gridW,61,{chip:true});
  if(e.filters.length){
    const widths=e.filters.map(row=>(row.label==='방어·지원'?4.3:row.label.length)*44+16);
    const spare=(gridW-6*(widths.length-1)-widths.reduce((sum,n)=>sum+n,0))/widths.length;
    bar(e.filters,gridX,74,gridW,61,{chip:true,widths:widths.map(width=>width+spare)});
  }
  const focusY=e.filters.length?142:77;
  const representative=e.listRows.find(row=>row.id===(e.previewPart??e.selected))?.representative;
  const priceUnit=e.listRows.some(row=>row.price)?205:0;
  const listNoteW=e.listNote?330:0;
  write(e.detail?.label??e.slotLabel,gridX,focusY,gridW-listNoteW-(listNoteW?8:0),42,ink,750);
  if(listNoteW)write(e.listNote,gridX+gridW-listNoteW,focusY+2,listNoteW,38,amber,700,type,36,'right');
  if(representative){
    const stat=quickStat[representative.label]??representative.label;
    const diff=displayChange(representative),statW=gridW-priceUnit-194;
    write(stat,gridX,focusY+44,statW,40,dim,650);
    directionalChange(c,write,diff,gridX+statW,focusY+44,184,representative.tone);
  }
  if(priceUnit)write('단위 천 CR',gridX+gridW-priceUnit,focusY+44,priceUnit,40,dim,650,partNumbers,38,'right',cardText);
  let y=5,family;
  for(const slot of e.slotRows){
    if(slot.family!==family){
      write(slot.family,x+5,y+1,rail-12,40,'#8faebe',600,type,38,'left',{min:38});
      y+=44;family=slot.family;
    }
    c.fillStyle=slot.active?'#e0e9ee':'#152631';c.fillRect(x,y+2,rail-9,66);
    if(slot.active){c.fillStyle=amber;c.fillRect(x+rail-14,y+2,5,66);}
    if(slot.action===hover)rowCursor(c,x,y,rail-8,70);
    // FLOW-FIX: every slot shows its fitted part in a picture column at the right. Names keep the board's
    // minimum letter size, so a name too long to sit beside the picture (제너레이터) runs under a smaller
    // picture raised to the top of the row, clear of the new-part dot.
    const beside=equipmentInk(c,slot.label,0,0,160,42,ink,690,38,type,'left',{...cardText,probe:true}).fits;
    const picture=beside?partPicture(c,slot.equippedId,slot.id,x+163,y+10,40,50):
      partPicture(c,slot.equippedId,slot.id,x+160,y+3,36,22);
    const name=write(slot.label,x+5,beside?y+14:y+26,beside?158:200,42,slot.active?'#111d26':ink,640,type,38,'left',cardText);
    rails.push({action:slot.action,slot:slot.id,y,height:70,thumb:slot.equippedId,picture,beside,
      name:{x:name.x,y:name.y,w:name.w,height:name.height}});
    if(slot.rewardNew){c.fillStyle=amber;c.fillRect(x+rail-19,y+4,10,32);}
    else if(slot.fresh){c.fillStyle=amber;c.fillRect(x+rail-16,y+5,5,5);}
    hit(slot.action,x,y,rail-8,70,true);
    y+=70;
  }
  // HANGAR-SHOP: the action strip sits under the cards, above the footer, on this same board.
  const stripH=118,stripTop=footer-stripH;
  // SORTIE-SKY-SHOP: one continuous list. Card rows slide by `listScroll` (rows) inside the card window, which
  // clips them; a thin bar at the right shows where the window is. Only the visible part of a card takes the laser.
  const shownRows=e.listRowsShown??4,scroll=e.listScroll??0,scrolling=(e.listScrollMax??0)>0;
  const lane=scrolling?14:0,columns=e.columns,span=(gridW-lane)/columns,gridTop=focusY+91,step=(stripTop-gridTop-4)/shownRows;
  const viewBottom=gridTop+shownRows*step-4;
  c.save();c.beginPath();c.rect(gridX,gridTop,gridW-lane,viewBottom-gridTop);c.clip();
  for(const [i,row] of e.listRows.entries()){
    const left=gridX+i%columns*span,top=gridTop+(Math.floor(i/columns)-scroll)*step;
    if(top+step<=gridTop||top>=viewBottom)continue;
    const width=span-4,h=step-4,pointed=hover===row.action,marks=[];
    c.fillStyle=row.active?'#3b5161':'#1b2c37';c.fillRect(left,top,width,h);
    if(row.active){
      c.fillStyle='#d8e7ed';c.fillRect(left,top,width,5);
      c.strokeStyle='#d8e7ed';c.lineWidth=3;c.strokeRect(left+2,top+2,width-4,h-4);
    }
    const picture=cardPicture(c,row.id,e.slot,left+7,top+9,width-14,h-56);
    const shade=c.createLinearGradient(0,top,0,top+h);
    shade.addColorStop(0,'#07121d20');shade.addColorStop(.52,'#07121d00');
    shade.addColorStop(.66,'#07121d24');shade.addColorStop(1,'#07121dc2');
    c.fillStyle=shade;c.fillRect(left+2,top+2,width-4,h-4);
    if(pointed)rowCursor(c,left,top,width,h);
    const short=row.type?.short??(partArtId(row.id,e.slot)?'기본':'미장착');
    const hasDiff=['gain','loss'].includes(row.representative?.tone);
    // The focus row names the part. Keep its render clear between the status
    // marks and the model code. Stock replaces the trajectory icon when owned.
    const indicator=hasDiff?triangle(c,left+width-39,top+12,30,row.representative.tone,39):null;
    const title=row.id==='-'?(partArtId(row.id,e.slot)?'기본':'미장착'):row.id.toUpperCase();
    const y=top+h-48,modelWidth=width-12;
    const probe=(value,w)=>equipmentInk(c,value,0,0,w,41,ink,700,38,partNumbers,'left',{...cardText,probe:true});
    let status=cardStatus(row);
    const price=row.price?creditsInThousands(row.price):'';
    const priceWidth=price?probe(price,Infinity).advance+4:0;
    const topPrice=price&&!row.stock&&!probe(title,modelWidth-priceWidth-5).fits;
    const priceTone=status==='CR 부족'?amber:dim;
    if(price&&['NEW','CR 부족'].includes(status))status='';
    if(topPrice){
      c.fillStyle='#0b1924cd';c.fillRect(left+4,top+6,priceWidth+8,44);
      marks.push(write(price,left+8,top+8,priceWidth,41,priceTone,690,partNumbers,38,'left',cardText));
    }else if(!row.stock){
      glyph(c,row.type?.icon??'slot-'+e.slot,left+9,top+11,27,true,'#c3d6e2');
      trajectorySymbol(c,row.type?.trajectory,left+43,top+10,36,28);
    }
    const reserve=status?21:priceWidth&&!topPrice?priceWidth+5:0;
    // HANGAR-SHOP: owned units on the card ('보유 2 · 장착 1') above the model number.
    if(row.stock){
      const label=row.stock.replace(/ · /g,' ').replace(/(장착|보유) /g,'$1');
      const room=modelWidth-(hasDiff?38:0);
      const fits=probe(label,room).fits;
      const stock=fits?label:row.stock.split(' · ')[0];
      c.fillStyle='#0c1b25d6';c.fillRect(left+4,top+6,Math.min(room,probe(stock,room).advance+10),44);
      marks.push(write(stock,left+8,top+8,room,41,'#b7f2e7',700,partNumbers,38,'left',cardText));
    }
    const mark=write(title,left+5,y,modelWidth-reserve,41,ink,700,partNumbers,38,'left',cardText);
    marks.push(mark);
    if(status==='NEW'){
      c.fillStyle=amber;c.fillRect(left+width-17,y+16,8,8);
    }else if(status){
      glyph(c,statusIcon(status),left+width-20,y+11,17,false,
        status==='CR 부족'||/. 장착 중/u.test(status)?amber:status==='장착 중'?changeColor.gain:dim);
    }else if(price&&!topPrice){
      marks.push(write(price,left+width-priceWidth-6,y,priceWidth,41,priceTone,700,partNumbers,38,'right',cardText));
    }
    const shownTop=Math.max(top,gridTop),shownBottom=Math.min(top+h,viewBottom);
    if(shownBottom-shownTop>=h*.45)hit(row.action,left,shownTop,width,shownBottom-shownTop,true);
    // Text checks (E-07, laser height) read the cards that are fully in the window.
    if(top>=gridTop-.5&&top+h<=viewBottom+.5)rows.push({action:row.action,x:left,y:top,width,height:h,divider:top+h,marks,labels:[mark],size:mark.size,
      thumb:row.id,picture,indicator,hasDiff,status});
  }
  c.restore();
  if(scrolling){
    const trackX=gridX+gridW-9,trackH=viewBottom-gridTop,rowsTotal=e.listRowCount??shownRows;
    c.fillStyle='#1b2b33';c.fillRect(trackX,gridTop,6,trackH);
    const thumbH=Math.max(36,trackH*shownRows/rowsTotal),thumbY=gridTop+(trackH-thumbH)*scroll/Math.max(1e-6,e.listScrollMax);
    c.fillStyle='#9fb7b9';c.fillRect(trackX,thumbY,6,thumbH);
  }
  actionStrip(c,e.strip,gridX,stripTop,gridW,stripH-6,write,bar,rows);
  const actions=[{action:'back',label:'뒤로'}];
  if(card.screen==='assembly'&&!card.direct&&!card.retry)actions.push({action:'shop-part',label:'부위 상점'});
  if(!card.direct&&!card.retry)actions.push({action:'hangar-travel',label:'이동 지점'});
  if(card.retryAction)actions.push(card.retryAction);
  bar(actions,gridX,footer,gridW,66);
  return {step,top:gridTop,bottom:viewBottom};
}

// One line naming the chosen part with its price and balance change, then the primary and secondary
// buttons (or 확정 / 취소 while a purchase or sale waits for confirmation).
function actionStrip(c,strip,x,y,w,h,write,bar,rows){
  const confirming=!!strip?.confirm;
  c.fillStyle=confirming?'#2b2219':'#0f1d24';c.fillRect(x,y,w,h);
  c.strokeStyle=confirming?amber:'#304951';c.strokeRect(x+.5,y+.5,w-1,h-1);
  if(confirming){c.fillStyle=amber;c.fillRect(x,y,5,h);}
  if(!strip){write('부품을 고르십시오',x+12,y+8,w-24,41,dim,690,type,38,'left',cardText);return;}
  // Two text lines at the left (what, then the money or the hardpoint), the two buttons at the right.
  const buttons=strip.controls.map(row=>({...row,primary:row.primary&&!row.disabled}));
  // Each button is as wide as its label needs (34-unit board letters), so the text keeps the rest of the row.
  const widths=buttons.map(row=>Math.max(108,equipmentInk(c,row.label,0,0,Infinity,34,ink,740,34,type,'left',{...cardText,probe:true}).advance+26));
  const buttonW=widths.reduce((sum,n)=>sum+n,0)+6*Math.max(0,widths.length-1),textW=w-buttonW-(buttons.length?18:24);
  // The headset letters keep the board minimum, so the price rides on the first line and the cards carry the stock.
  const price=strip.credits?format(Math.abs(strip.amount))+' CR':'';
  const first=confirming?strip.title:[strip.name,price].filter(Boolean).join(' · ');
  const second=confirming?strip.detail:strip.credits?(strip.balance<0?'보유 '+format(strip.credit):'잔액 '+format(strip.balance)):strip.place;
  const title=write(first,x+12,y+8,textW,41,confirming?amber:ink,700,partNumbers,38,'left',cardText);
  const detail=second?write(second,x+12,y+h/2+4,textW,41,confirming?ink:dim,690,partNumbers,38,'left',cardText):null;
  rows.push({action:'strip',x,y,width:w,height:h,marks:[title,detail].filter(Boolean),size:Math.min(title.size,detail?.size??title.size),
    strip:confirming?'confirm':'ready'});
  if(buttons.length)bar(buttons,x+w-buttonW-6,y+(h-62)/2,buttonW,62,{exactLabels:true,widths});
}

function stripe(c,x,y,width,height,color){
  c.save();
  c.beginPath();c.rect(x,y,width,height);c.clip();
  c.fillStyle=color;
  for(let left=x-height;left<x+width;left+=8){
    c.beginPath();c.moveTo(left,y+height);c.lineTo(left+height,y);
    c.lineTo(left+height+4,y);c.lineTo(left+4,y+height);c.fill();
  }
  c.restore();
  c.strokeStyle=color;c.strokeRect(x+.5,y+.5,Math.max(1,width-1),height-1);
}

function partInspector(c,card,hover,x,w,height,write,bar,hit,block,rows,cells){
  const e=card.equipment,footer=height-69,view=e.xrSpecView;
  const frame=view==='frame',summary=view==='summary';
  const d=e.detail??{label:e.slotLabel,current:e.slotRows.find(row=>row.active).value,
    currentId:e.slotRows.find(row=>row.active).equippedId,mounts:[],actions:[],tiles:[],displayStats:[]};
  // HANGAR-SHOP: information only. Part actions and their confirmation live on the list board strip.
  const creditShortfall=/^[0-9,]+ CR 부족$/u.test(d.saleReason??'');
  let hasPager=false;
  bar(xrSpecPages.map((page,i)=>({action:'spec-view/'+page,label:['요약','상세 스펙','기체 스펙'][i],selected:view===page})),
    x,8,w,62,{chip:true});
  // WEAPON-CLASS: with the class name the summary line uses the short type, so all three fit unsqueezed.
  const typeText=[summary&&!d.type?.badge?d.type?.label:d.type?.short,d.type?.attribute,d.type?.badge].filter(Boolean).join(' · ');
  if(summary){
    const artW=Math.round(w*.357),headX=x+artW+24,headW=w-artW-24;
    const itemName=d.label||e.slotLabel;
    write(itemName,x+4,84,w-8,50,ink,720,type,46);
    c.fillStyle='#162832';c.fillRect(x,148,artW,174);
    partPicture(c,d.id,e.slot,x+8,145,artW-16,177);
    if(typeText){
      glyph(c,d.type.icon,headX,156,37,true);
      write(typeText,headX+52,150,headW-54,42,dim,610);
    }
    const money=d.price&&!e.selling?format(d.price)+' CR':'';
    const cost=[money,creditShortfall?d.saleReason:d.status].filter(Boolean).join('   ');
    if(cost)write(cost,headX,210,headW,44,d.status==='CR 부족'||creditShortfall?amber:ink,700,partNumbers,41);
    write('현재',headX,271,105,41,dim,570);
    write(d.current||'미장착',headX+116,271,headW-116,41,ink,670,partNumbers);
    if(d.placeholder&&!d.fieldCasing){
      c.fillStyle='#09131a';c.fillRect(x+2,271,226,51);
      write('임시 외형',x+10,275,210,42,dim,680);
    }
    const entries=d.tiles.flatMap(tile=>tile.extra?[tile,tile.extra]:[tile]);
    const metrics=e.frameStats.filter(row=>row.tone!=='neutral'&&!['mass','load','payload','enOutput','payloadSpare','enSpare'].includes(row.key)
      &&!entries.some(t=>t.key===row.key)).slice(0,2);
    const gaugeY=footer-(metrics.length?239:158);
    let tableY=339;
    if(d.movedNote){write(d.movedNote,x,tableY,w,40,amber,700);tableY+=48;}
    if(entries.length){
      const bands=[0,.327,.536,.793,1].map(f=>x+w*f);
      const pad=9;
      const textAt=(value,i,y,options={})=>{
        const {header,tone='neutral',key='header',bounds=bands}=options;
        const lo=bounds[i]+pad,span=bounds[i+1]-bounds[i]-2*pad;
        const size=header?39:i===2?49:41,style=header?dim:i===2?ink:i===0?'#d7e2e8':'#acbcc8';
        const mark=!header&&i===3&&value&&value!=='—'?
          directionalChange(c,write,value,lo,y,span,tone,true):
          write(value,lo,y+(41-size)*.5,span,size,style,i>0?700:600,i>0?partNumbers:type,header?38:i===2?45:38,
            i===0?'left':'right',i&&!header?tableNumber:{min:38});
        if(mark?.value)cells.push({row:key,column:i,x:mark.x,y:mark.y,w:mark.w,h:mark.height});
      };
      for(const [i,label] of ['주요 스펙','현재','후보','차이'].entries())textAt(label,i,tableY+1,{header:true});
      tableY+=52;
      c.fillStyle='#627581';c.fillRect(x,tableY-3,w,2);
      const pitch=Math.min(92,(gaugeY-tableY-18)/entries.length);
      for(const [i,row] of entries.entries()){
        const y=tableY+pitch*i,baseline=y+(pitch-41)*.5;
        c.fillStyle=i%2?'#172832':'#11202b';c.fillRect(x,y,w,pitch-2);
        c.fillStyle='#adc7de11';c.fillRect(bands[2],y,bands[3]-bands[2],pitch-2);
        const prior=row.key==='ammo'?row.before==null?'—':format(row.before):row.current??row.values?.[0]?.text;
        const candidate=row.key==='ammo'?format(row.after):row.candidate??row.values?.[1]?.text??'—';
        const change=row.tone==='neutral'?'—':row.delta??'—';
        const bounds=[...bands],minWidth=(v,H)=>measurePartInk(c,v,H,partNumbers,tableNumber)+pad*2+5;
        const reserve=minWidth(change.replace(/^[▲▼] /u,''),38)+(/^[▲▼]/u.test(change)?42:0);
        bounds[3]=Math.min(bounds[3],x+w-reserve);
        bounds[2]=Math.min(bounds[2],bounds[3]-minWidth(candidate,45));
        bounds[1]=Math.min(bounds[1],bounds[2]-minWidth(prior??'—',38));
        for(const [j,val] of [row.label,prior??'—',candidate,change].entries())
          textAt(val,j,baseline,{key:row.key,tone:row.tone,bounds});
        rows.push({action:row.key,y,height:pitch-2,size:41});
      }
    }
    for(const [i,m] of e.totals.filter(row=>row.limit).entries()){
      const bw=(w-12)/2,mx=x+i*(bw+12),limit=m.limit[1],oldLimit=m.limit[0];
      const scale=bw/Math.max(limit*1.15,oldLimit,m.before,m.after);
      const changed=m.tone!=='neutral',limitChanged=limit!==oldLimit;
      write(m.label,mx,gaugeY,bw*.49,41,dim,690);
      if(changed)directionalChange(c,write,m.delta,mx+bw*.5,gaugeY,bw*.5,m.tone);
      const amounts=format(m.after)+' / '+format(limit);
      const spare=limit-m.after>=0?'여유 '+format(limit-m.after):'초과 '+format(m.after-limit);
      write(amounts,mx,gaugeY+45,bw,43,changed||limitChanged?ink:dim,700,partNumbers,41,'left',exact);
      write(spare,mx,gaugeY+88,bw,41,limit<m.after?'#ff8d93':dim,650,partNumbers,38,'left',cardText);
      const y=gaugeY+132;
      c.fillStyle='#32464e';c.fillRect(mx,y,bw,8);
      c.fillStyle='#789690';c.fillRect(mx,y,Math.min(m.before,m.after,limit)*scale,8);
      const from=Math.min(m.before,m.after,limit)*scale,to=Math.min(Math.max(m.before,m.after),limit)*scale;
      if(changed&&to>from)stripe(c,mx+from,y,Math.max(3,to-from),8,changeColor[m.tone]);
      c.fillStyle='#f4e8da';c.fillRect(mx+limit*scale,y-3,2,14);
      if(m.after>limit){c.fillStyle='#ef636c';c.fillRect(mx+limit*scale,y,(m.after-limit)*scale,8);}
      rows.push({action:m.label,y:gaugeY,height:141,size:41});
    }
    for(const [i,row] of metrics.entries()){
      const top=gaugeY+143+Math.floor(i/2)*87,bw=(w-12)/2,mx=x+i%2*(bw+12);
      write(row.label+(row.unit?' · '+row.unit:''),mx,top,bw,41,dim,680);
      const before=row.values[0].number,after=row.values[1].number;
      write(before+'→'+after,mx,top+43,bw*.60,44,ink,700,partNumbers,41,'left',exact);
      directionalChange(c,write,row.delta,mx+bw*.61,top+43,bw*.39,row.tone);
      rows.push({action:row.key,y:top,height:85,size:41});
    }
    if(!e.detail)copy(c,e.empty??'입고된 부품이 없습니다.',x,548,w,{size:44,color:dim,weight:680});
  }else{
    write(d.label,x,81,w*.64-8,42,ink,750);
    if(typeText)write(typeText,x+w*.64,81,w*.36,42,dim,680,type,41,'right');
    const stats=frame?e.frameStats:d.displayStats,pageSize=xrStatPageSize(stats.length),pages=Math.ceil(stats.length/pageSize);
    const page=Math.min(e.statPage??0,Math.max(0,pages-1));
    const cols=[0,.365,.524,.738,.948,1].map(fraction=>x+w*fraction);
    const statText=(value,column,y,key,color=dim,unit='',edges=cols)=>{
      const left=edges[column]+6,right=edges[column+1]-6;
      const unitWidth=unit?measurePartInk(c,unit)+6:0;
      if(unit)write(unit,right-unitWidth+6,y,unitWidth,41,color,700,partNumbers,41,'right',exact);
      const numeric=column&&key!=='header'&&typeof value==='string'&&!/[가-힣]/u.test(value);
      const mark=column===3&&value!==undefined&&typeof value==='object'?
        directionalChange(c,write,value.delta,left,y,right-left,value.tone,true):
        write(value,left,y,right-left-unitWidth,42,color,700,column?partNumbers:type,numeric?38:41,
          column?'right':'left',numeric?tableNumber:exact);
      if(mark.value)cells.push({row:key,column,x:mark.x,y:mark.y,w:mark.w,h:mark.height});
    };
    const start=127,step=55;
    if(stats.length)for(const [i,name] of ['스펙','현재',frame?'장착 후':'후보','차이'].entries())statText(name,i,start,'header');
    else write('비교할 스펙이 없습니다.',x,start,w,42,dim,680);
    for(const [i,row] of stats.slice(page*pageSize,(page+1)*pageSize).entries()){
      const y=start+(i+1)*step,muted=frame&&row.tone==='neutral';
      block(y,step-1,i%2?'#14252c':'#0b171e');
      const name=frame&&row.key==='qbCost'?'QB 소모':row.label.replace('제너레이터 출력 보정','EN 출력 보정').replace('소프트 2차 락','소프트 락');
      const current=row.values[0].number;
      const candidate=row.values[1];
      const unit=candidate.unit.replace(/^EN\/초$/u,'/초');
      const change=displayChange(row);
      const directional=/^[▲▼]/u.test(change);
      const changeWidth=measurePartInk(c,change.replace(/^[▲▼] /u,''),38,partNumbers,tableNumber)+(directional?41:0);
      const candidateWidth=measurePartInk(c,candidate.number,38,partNumbers,tableNumber)+(unit?measurePartInk(c,unit)+6:0);
      const edges=[...cols];
      const labelWidth=measurePartInk(c,name,41,type)+13;
      const previousWidth=measurePartInk(c,current,38,partNumbers,tableNumber)+14;
      edges[1]=Math.max(cols[1],Math.min(x+labelWidth,cols[2]-previousWidth));
      edges[3]=Math.min(Math.max(cols[3],cols[2]+candidateWidth+14),cols[4]-changeWidth-14);
      statText(name,0,y,row.key,muted?'#9daeb0':ink,'',edges);
      row.values.forEach((value,j)=>{
        statText(value.number,j+1,y,row.key,muted?'#899c9f':j?ink:dim,j?unit:'',edges);
      });
      statText(row.tone==='neutral'?change:row,3,y,row.key,muted?'#899c9f':changeColor[row.tone],'',edges);
      for(const [j,fraction] of row.bars.entries()){
        c.fillStyle=muted?'#40535b':j?changeColor[row.tone]:'#91a0a4';
        c.fillRect(cols[4]+6,y+17+j*13,(cols[5]-cols[4]-12)*Math.min(1,fraction),5);
      }
      hit('help/'+row.key,x,y,cols[1]-x,step);
      rows.push({action:row.key,y,height:step,size:41});
    }
    if(pages>1){
      hasPager=true;
      bar([{action:'stat-page/prev',label:'‹',disabled:page===0}],x+w-230,footer+2,53,55);
      write((page+1)+'/'+pages,x+w-172,footer+8,111,42,dim,700,compact,41,'center');
      bar([{action:'stat-page/next',label:'›',disabled:page+1===pages}],x+w-53,footer+2,53,55);
    }
  }
  const helping=(frame?e.frameStats:d.displayStats).find(row=>'help/'+row.key===hover)?.help;
  const issue=e.overload?'출격 불가 · '+e.overload:(!summary||!creditShortfall?d.saleReason:'')||e.note||e.caution||helping||(!summary&&!frame?d.note:'');
  if(issue)write(issue,x,footer+9,hasPager?w-246:w,39,
    e.overload?'#ff8d93':d.saleReason?amber:dim,700,d.saleReason?partNumbers:type,41,'left',
    /^[0-9,]+ CR 부족$/u.test(issue)?exact:undefined);
}
function frameDiagram(c,x,y,h,active){
  c.save();c.translate(x,y);c.scale(h/142,h/142);
  c.lineWidth=1.35;
  for(const {slots,shape} of framePaths){
    c.fillStyle=slots.includes(active)?'#488c86':'#203e46';
    c.strokeStyle=slots.includes(active)?'#adfff1':'#77a8aa';
    c.fill(shape);c.stroke(shape);
  }
  c.restore();
}
function slab(c,x,y,w,h,active,cut=0){
  c.beginPath();c.moveTo(x,y);c.lineTo(x+w-cut,y);c.lineTo(x+w,y+cut);c.lineTo(x+w,y+h);c.lineTo(x,y+h);c.closePath();
  c.fillStyle=active?'#344e60':'#172731';c.fill();
  c.lineWidth=active?2:1;c.strokeStyle=active?'#8ba5b4':'#354857';c.stroke();
  if(active){c.fillStyle='#e2edf1';c.fillRect(x,y,6,h);}
}
function rowCursor(c,x,y,w,h){
  c.strokeStyle='#8ceadf';c.lineWidth=3;
  c.strokeRect(x+5,y+5,w-10,h-10);
}
function badge(c,x,y){
  c.fillStyle=amber;c.fillRect(x,y,103,38);
  label(c,'NEW',x+12,y-1,36,'#171b1d',750,mono);
}
function panelArt(board,path,x,y,w,h,physical){
  if(!path)return;
  if(physical){board.image(path,x,y,w,h);return;}
  const images=board.portraitImages??board.images;
  if(!images.has(path)){
    const image=new Image();image.onload=()=>{board.dirty=true;};image.src=path;
    images.set(path,image);
  }
  const image=images.get(path),iw=image.naturalWidth,ih=image.naturalHeight;
  if(!iw||!ih)return;
  const scale=Math.max(w/iw,h/ih),sw=w/scale,sh=h/scale;
  board.ctx.drawImage(image,(iw-sw)*.5,(ih-sh)*.35,sw,sh,x,y,w,h);
}
function frameStatus(c,p,x,y,w){
  label(c,'기체 상태',x,y,52,amber,720);
  c.textAlign='right';label(c,'LEGACY-DUMP',x+w,y+7,39,ink,690,mono);c.textAlign='left';
  for(const [i,m] of p.frameStatus.metrics.entries()){
    const at=y+60+i*54;
    label(c,m.label,x,at,53);
    c.textAlign='right';label(c,fmt(m.value)+(m.unit?' '+m.unit:''),x+w,at,53,ink,650,mono);c.textAlign='left';
    c.fillStyle='#343e43';c.fillRect(x,at+52,w,3);
    c.fillStyle=amber;c.fillRect(x,at+52,w*Math.min(1,m.value/m.max),3);
  }
  label(c,'B 진행  '+p.ravenProgress+' / 100',x,y+284,52,dim);
  let at=y+343;
  p.frameStatus.slots.forEach((s,i)=>{
    glyph(c,'weapon',x,at+9,36);
    at+=Math.max(61,copy(c,s.value,x+46,at,w-46,{size:43,limit:1}));
  });
  const last=p.frameStatus.last;
  copy(c,last?'직전 출격 '+last.grade+' · '+fmt(last.net??0)+' CR':'직전 출격 기록 없음',x,at+10,w,{size:43,color:ink,limit:2});
  return at+112;
}
function previewPanel(board,p,x,y,w,physical){
  if(!p)return y;
  const c=board.ctx,art=p.image??p.portraits?.[0],px=x+16,pw=w-32,artH=184;
  const title=textBox(c,p.title,pw,{size:50,color:ink,weight:730,limit:2});
  const sponsor=textBox(c,p.sponsor,pw,{size:39,limit:1});
  const status=textBox(c,p.gate||p.status,pw-(p.locked?39:0),{size:39,limit:2});
  const height=24+(art?artH+12:0)+49+title.height+sponsor.height+(p.reward?56:0)+status.height;
  c.fillStyle='#1a272e';c.fillRect(x,y,w,height);
  c.fillStyle='#8b674b';c.fillRect(x,y,w,2);
  let at=y+12;
  if(art){
    const tile=p.portraits?.[1]?(pw-7)/2:pw;
    panelArt(board,art,px,at,tile,artH,physical);
    if(p.portraits?.[1])panelArt(board,p.portraits[1],px+tile+7,at,tile,artH,physical);
    at+=artH+12;
  }
  fitted(c,p.kicker,px,at,pw,42,amber,720);at+=49;
  title.paint(px,at);at+=title.height;
  sponsor.paint(px,at);at+=sponsor.height;
  if(p.reward){fitted(c,p.reward,px,at,pw,49,ink,750,mono);at+=56;}
  if(p.locked)glyph(c,'lock',px,at+4,33);
  status.paint(px+(p.locked?39:0),at);
  return y+height;
}

function buttonRow(c,buttons,x,y,w,h,hover,hit,large=false){
  const gap=h*.15,cell=(w-gap*(buttons.length-1))/buttons.length;
  buttons.forEach((b,i)=>{
    const bx=x+i*(cell+gap);
    slab(c,bx,y,cell,h,b.selected&&!b.disabled,h*.13);
    if(b.primary&&!b.disabled){
      c.fillStyle='#245657';c.fillRect(bx+2,y+2,cell-4,h-4);
    }
    if(hover===b.action)rowCursor(c,bx,y,cell,h);
    c.textAlign='center';
    const color=b.disabled?'#89999d':ink;
    if(large)inkLabel(c,b.label,bx+cell/2,y+h/2,cell-18,64,color,710);
    else fitted(c,b.label,bx+cell/2,y+h*.19,cell-18,h*.56,color,710);
    c.textAlign='left';
    if(!b.primary||!b.disabled)hit(b.action,bx,y,cell,h);
  });
}
function legend(c,y,w,physical){
  const spec=interactionIcon({action:'poke',hangar:true},'xr');
  if(physical){
    drawInteractionIcon(c,spec,pad,y,1.52,0,true,false);
    label(c,spec.label,pad+91,y+14,40,dim);
  }else{
    for(const [i,action] of ['confirm','back','move'].entries()){
      const x=pad+i*w/3,key=interactionIcon({action,hangar:true},'xr');
      drawInteractionIcon(c,key,x,y,2.45,0,true,false);
      fitted(c,key.label,x+178,y+34,w/3-186,50,dim);
    }
  }
}
function brackets(c,width,height,inset=15,arm=27,leg=18){
  c.lineWidth=inset===15?3:2;c.strokeStyle='#a2866d';c.beginPath();
  for(const x of [inset,width-inset])for(const y of [inset,height-inset]){
    c.moveTo(x+(x<width/2?arm:-arm),y);c.lineTo(x,y);c.lineTo(x,y+(y<height/2?leg:-leg));
  }
  c.stroke();
}

function drawDispatch(board,p,left,right,physical=false){
  const c=board.ctx,hub=p.screen==='dock',settlement=p.screen==='act1',hover=right||left;
  const scale=physical?Math.min(board.canvas.width/W,board.canvas.height/H):1;
  const margin=(board.canvas.width-W*scale)/2;
  const hit=(action,x,y,w,h)=>board.regions.push({action,x:x*scale+margin,y:y*scale,w:w*scale,h:h*scale});
  const inner=edge-pad;
  c.fillStyle='#111d25';c.fillRect(0,0,board.canvas.width,board.canvas.height);
  c.save();c.translate(margin,0);c.scale(scale,scale);c.textBaseline='top';c.textAlign='left';
  c.fillStyle='#111d25';c.fillRect(0,0,W,H);
  if(p.notice){
    // Fixed hit zones below the copy. The longest three-way decision and
    // all two-line captions share the same page on both sizes of XR panel.
    if(p.image)panelArt(board,p.image,0,0,W,458,physical);
    const shade=c.createLinearGradient(0,0,0,460);
    shade.addColorStop(0,'#04121dcc');shade.addColorStop(.38,'#09172528');shade.addColorStop(.94,'#09141aee');
    c.fillStyle=shade;c.fillRect(0,0,W,460);
    glyph(c,'emblem',pad,43,48);
    fitted(c,p.kicker,pad+74,39,inner-74,50,ink,730);
    c.fillStyle=amber;c.fillRect(pad,310,122,6);
    fitted(c,p.title,pad,338,inner,69,ink,760);
    // RECAP-1: three lines of story take the room of two; its single fact moves down.
    if(p.recap)textBox(c,p.message,inner,{size:46,color:ink,weight:600,limit:6,leading:60}).paint(pad,482);
    else textBox(c,p.message,inner,{size:52,color:'#ffcb95',weight:670,limit:2,leading:68}).paint(pad,486);
    p.facts.forEach((fact,i)=>{
      const y=(p.recap?862:655)+i*107;
      c.fillStyle='#405866';c.fillRect(pad,y,inner,2);
      fitted(c,fact.label,pad,y+24,355,41,dim,640);
      textBox(c,fact.value,inner-374,{size:42,color:ink,weight:690,limit:2,leading:45}).paint(pad+374,y+12);
    });
    buttonRow(c,p.buttons,pad,995,inner,103,hover,hit);
    legend(c,1130,inner,physical);brackets(c,W,H);c.restore();
    board.texture.needsUpdate=true;return H;
  }
  glyph(c,'emblem',pad,32,42);
  label(c,'RAVEN-00',pad+56,hub?13:24,hub?82:60,dim,730,type);
  c.textAlign='right';fitted(c,p.credits,edge-(p.extra?80:0),26,410,57,ink,730,mono);c.textAlign='left';
  if(p.extra)buttonRow(c,[{...p.extra,label:'⚙'}],edge-66,20,66,63,hover,hit);
  fitted(c,settlement?p.kicker:p.title,pad,99,hub&&p.workshop?250:settlement?inner:inner-370,68,ink,750);
  if(hub&&p.workshop)buttonRow(c,[{action:'hangar-travel',label:'이동 지점'},{action:'console-close',label:'닫기'}],
    pad+270,104,414,63,hover,hit);
  if(!settlement){
    c.textAlign='right';fitted(c,'B '+p.ravenB+'  ·  '+p.ravenProgress+'/100',edge,111,350,50,dim,650,mono);c.textAlign='left';
  }
  c.fillStyle='#625346';c.fillRect(pad,184,inner,2);
  c.fillStyle=amber;c.fillRect(pad,181,141,5);
  let y=203;
  if(settlement){
    y+=copy(c,p.title,pad,y,inner,{size:76,color:ink,weight:750})+12;
    y+=copy(c,p.message,pad,y,inner,{size:45,color:amber})+34;
    // S12-A: a later act's card carries its finale keyframe (the 1막 card has none, so its board is unchanged).
    if(p.finale&&p.image){const w=996,h=560;panelArt(board,p.image,pad+(inner-w)/2,y,w,h,physical);y+=h+28;}
    for(const r of p.facts){
      c.fillStyle='#354750';c.fillRect(pad,y,inner,2);
      y+=14;
      const name=textBox(c,r.label,352,{size:47});
      const value=textBox(c,r.value,inner-370,{size:51,color:ink,weight:710});
      name.paint(pad,y);value.paint(pad+370,y);
      y+=Math.max(name.height,value.height)+20;
    }
  }else{
    for(const r of p.lines){
      const active=hover===r.action||r.selected;
      const inset=hub&&active?17:0,x=pad+inset,w=(hub?784:741)-inset;
      const titleX=x+(hub?130:64),textW=w-(titleX-x)-(r.fresh?116:14);
      const name=textBox(c,r.label,textW,{size:hub?68:45,leading:hub?75:46,color:ink,weight:730,limit:1});
      const value=hub?{height:60,paint:(tx,ty)=>fitted(c,r.value,tx,ty,w-74,56,dim,650)}:
        textBox(c,r.value,w-77,{size:38,leading:37,limit:1});
      const summary=textBox(c,hub?r.summary:'',w-74,{size:38,color:ink,limit:1});
      const h=12+name.height+value.height+summary.height+4;
      slab(c,x,y,w,h,r.selected,20);
      if(hover===r.action)rowCursor(c,x,y,w,h);
      glyph(c,r.icon,x+(hub?70:15),y+14,hub?45:37);
      if(hub)label(c,r.number,x+14,y+17,43,dim,720,mono);
      name.paint(titleX,y+6);
      value.paint(x+63,y+7+name.height);
      summary.paint(x+63,y+7+name.height+value.height);
      if(r.fresh)badge(c,x+w-109,y+14);
      hit(r.action,x,y,w,h);y+=h+6;
    }
    let detail=hub&&p.frameStatus?frameStatus(c,p,851,203,edge-858):previewPanel(board,p.preview,806,203,edge-806,physical);
    if(p.tabs?.length){
      buttonRow(c,p.tabs,806,detail+12,edge-806,58,hover,hit);
      detail+=70;
    }
    y=Math.max(y,detail);
  }
  if(p.buttons.length){
    const w=Math.min(inner,p.buttons.length*(settlement?352:218));
    if(p.more)label(c,'▼ 더 있음',pad,y+22,41,dim);
    buttonRow(c,p.buttons,edge-w,y+9,w,67,hover,hit);
    y+=87;
  }
  if(p.bulletin&&!settlement){
    c.fillStyle='#22343d';c.fillRect(pad,y,inner,54);
    c.fillStyle=amber;c.fillRect(pad,y,5,54);
    fitted(c,p.bulletin,pad+22,y+7,inner-44,38,dim);y+=62;
  }
  if(p.silverhand&&!settlement&&(physical||hub)){
    const voice=textBox(c,p.silverhand,inner-71,{size:34,limit:2});
    glyph(c,'radio',pad+5,y+7,36);
    voice.paint(pad+58,y+3);y+=voice.height+12;
  }
  c.fillStyle='#38505b';c.fillRect(pad,y+2,inner,2);
  legend(c,y+9,inner,physical);
  const height=settlement?Math.min(H,y+165):H;
  brackets(c,W,height);
  c.restore();
  board.texture.needsUpdate=true;
  return height;
}

export function drawUnified(board,card,hover='',role='list'){
  // XR-TRANSITION: the console fading out keeps its last painting (no 2 MP re-upload on the press frame).
  if(surfaceHold.active&&board.card)return;
  if(board.card===card&&board.equipment===card.equipment&&board.hover===hover&&board.role===role&&!board.dirty)return;
  Object.assign(board,{card,equipment:card.equipment,hover,role,dirty:false});
  if((card.equipment||card.rewardItem)&&!board.partArtwork)board.partArtwork=partThumbCount()||loadPartThumbs().then(count=>{
    if(count)board.dirty=true;
  });
  if(card.equipment&&!board.partFont){
    partFont??=Promise.all([document.fonts.load('700 50px RavenPartNumbers'),document.fonts.load('650 46px "Raven KR"','한글')]);
    board.partFont=partFont.then(()=>{board.dirty=true;});
  }
  const c=board.ctx,p=card.console,e=card.equipment,d=e?.detail;
  const width=board.canvas.width,height=board.canvas.height,x=16,w=width-32;
  const text=[],rows=[],cells=[],blocks=[];
  board.regions.length=0;
  const hit=(action,x,y,w,h,snap=false)=>board.regions.push({action,x,y,w,h,snap});
  const write=(value,x,y,w,size,color=ink,weight=650,family=type,inkHeight=0,align='left',fit='')=>{
    const mark=e&&role!=='tabs'&&!card.loadouts?
      equipmentInk(c,value,x,y+size*.50,w,size,color,weight,inkHeight,family,align,fit):
      inkLabel(c,value,x,y+size*.50,w,size,color,weight,inkHeight,family,align,fit);
    if(mark.value||mark.source)text.push(mark);
    return mark;
  };
  const writeCopy=(value,x,y,w,size,limit,color=ink)=>{
    const leading=Math.max(size+5,39),block=textBox(c,value,w,{size,leading,limit,weight:650});
    block.lines.forEach((line,i)=>write(line,x,y+i*leading,w,size,color,650,type,34));
    return block.height;
  };
  const block=(y,h,style='#12232b')=>{
    if(h<=0)return;
    c.fillStyle=style;c.fillRect(x,y,w,h);
    c.strokeStyle='#304951';c.strokeRect(x+.5,y+.5,w-1,h-1);
    blocks.push({y,height:h});
  };
  const track=(left,y,width,level,color='#83e5d8')=>{
    c.fillStyle='#304750';c.fillRect(left,y,width,7);
    c.fillStyle=color;c.fillRect(left,y,width*Math.min(1,Math.max(0,level)),7);
  };
  const pathStrip=(items,y,h=53,{centre=false}={})=>{
    const cell=w/items.length;
    for(const [i,item] of items.entries()){
      const left=x+i*cell;
      slab(c,left,y,cell-4,h,item.active,0);
      // ONB-2b: setting chips match the flat panel (centred labels, light ink, amber when chosen).
      if(centre)write(item.label,left+14,y+8,cell-32,32,item.active?amber:ink,740,type,34,'center');
      else write(item.label,left+12,y+8,cell-25,32,item.active?amber:dim,740,type,34);
      if(item.value)write(item.value,left+12,y+50,cell-25,30,dim,690,type,34);
    }
    blocks.push({y,height:h});
  };
  const frameStrip=(items,y,h,active)=>{
    if(h<70)return;
    block(y,h);
    const diagram=Math.min(h-12,248),left=x+w*.42;
    frameDiagram(c,x+26,y+(h-diagram)/2,diagram,active);
    items=items.slice(0,Math.min(8,Math.floor((h-12)/41)));
    for(const [i,item] of items.entries()){
      const top=y+6+(i+.5)*(h-12)/items.length-17;
      glyph(c,'slot-'+item.id,left,top+1,31);
      write(item.value,left+47,top,w*.58-59,34,item.id===active?'#83e5d8':ink);
    }
  };
  const bar=(buttons,x,y,w,h=46,{chip=false,widths,exactLabels=false}={})=>{
    if(!buttons.length)return;
    const gap=6,base=(w-gap*(buttons.length-1))/buttons.length;
    let left=x;
    for(const [i,row] of buttons.entries()){
      const cell=widths?.[i]??base,icon=row.icon;
      const primary=!row.disabled&&(row.primary??primaryAction(row.action));
      const selected=(chip||role==='tabs')&&row.selected&&!row.disabled;
      if(chip||role==='tabs'){
        c.fillStyle=selected?'#dfe9ee':'#1c303e';c.fillRect(left,y,cell,h);
        if(selected){c.fillStyle='#fafcfe';c.fillRect(left,y+h-4,cell,4);}
      }
      else{
        c.fillStyle=primary?amber:'#142229';c.fillRect(left,y,cell,h);
        c.strokeStyle=row.selected?amber:'#2b3e47';c.strokeRect(left+.5,y+.5,cell-1,h-1);
      }
      if(hover===row.action)rowCursor(c,left,y,cell,h);
      if(icon)glyph(c,icon,left+5,y+(h-22)/2,22);
      const size=role==='tabs'?40:chip?30:34;
      const numeric=e&&role!=='tabs'&&/\d/u.test(row.label);
      write(row.label,left+(icon?31:8),y+(h-size)/2,cell-(icon?36:16),size,
        (primary||selected)?'#111c22':row.disabled?dim:ink,selected?760:650,numeric?partNumbers:type,34,chip||role==='tabs'?'center':'left',
        exactLabels?cardText:numeric?exact:undefined);
      if(!row.disabled||row.label!=='‹'&&row.label!=='›')hit(row.action,left,y,cell,h);
      left+=cell+gap;
    }
  };
  c.save();c.textBaseline='top';c.textAlign='left';
  c.fillStyle='#09131a';c.fillRect(0,0,width,height);
  c.fillStyle='#263941';c.fillRect(0,0,width,4);
  const substrate=c.createLinearGradient(0,0,width*.16,height);
  substrate.addColorStop(0,'#101e2a');substrate.addColorStop(1,'#071018');
  c.fillStyle=substrate;c.fillRect(0,4,width,height-4);
  if(role==='tabs'){
    const notice=card.announcement,noticeWidth=notice?239:0;
    const tabs=p.tabs.map(tab=>({...tab,icon:null,label:tab.label+(tab.count?' '+tab.count:'')}));
    c.font='740 40px '+type;
    const widths=tabs.map(tab=>c.measureText(tab.label).width+22);
    const spare=(w-120-noticeWidth-24-widths.reduce((a,b)=>a+b,0))/tabs.length;
    const total=widths.reduce((a,b)=>a+b+spare,0)+24;
    bar(tabs,x,5,total,53,{widths:widths.map(n=>n+spare)});
    for(const [i,tab] of tabs.entries())if(tab.fresh){
      const region=board.regions[i];c.fillStyle=amber;c.fillRect(region.x+region.w-8,8,5,5);
    }
    for(const i of [2,4]){
      const region=board.regions[i];
      if(region){c.fillStyle='#c7aa8d';c.fillRect(region.x-4,8,3,46);}
    }
    bar([{action:'console-close',label:'닫기'}],x+total+6,5,109,53);
    if(notice)write(notice,x+total+122,17,width-x-total-124,30,amber,740,type,34);
    c.restore();board.texture.needsUpdate=true;board.qaConsole={text,rows,cells,blocks};return;
  }
  const detail=role==='detail';
  if(e&&!detail){
    const rails=[];
    const grid=partGrid(c,card,hover,x,w,height,write,bar,hit,rows,rails);
    // SORTIE-SKY-SHOP: dragging the laser (or a finger) over the cards scrolls the list continuously.
    board.listGrid=grid;
    if(board.surface)board.surface.drag??=listDrag(board);
    brackets(c,width,height,12,16,21);
    c.restore();board.texture.needsUpdate=true;
    board.qaConsole={text,rows,cells,blocks,rails};
    return;
  }
  const title=detail?(card.loadouts?'구성 저장':d?.label??card.title):e?.slotLabel??(card.screen==='arena'?(card.title||'아레나'):card.training?'트레이닝':p.list.title);
  if(!e||card.loadouts)write(title,x,9,detail?w:w*.345,detail&&card.mission?62:48,ink,750);
  if(!detail&&card.training){
    const courses=p.list.lines.filter(r=>r.training);
    write(courses.filter(r=>r.passed).length+' / '+courses.filter(r=>!r.disabled).length+' 이수',x+w*.58,13,w*.416,41,dim,610,type,37,'right');
  }else if(!detail){
    write(card.credits+' · B '+card.ravenB,x+w*.35,13,w*.48,36,dim,760,mono);
    write('강화 '+(card.steps??0),x+w*.845,13,w*.155,36,dim,760,type,41);
  }
  if(!e||card.loadouts){c.fillStyle=amber;c.fillRect(x,70,98,3);}
  if(!detail){
    let top=79;
    const footer=height-54;
    const rail=e?203:0;
    if(p.subtabs.length){
      bar(p.subtabs.map(row=>({...row,label:row.label+(row.count?' '+row.count:'')})),x,top,w,46,{chip:true});
      for(const [i,row] of p.subtabs.entries())if(row.fresh){
        const region=board.regions[i];c.fillStyle=amber;c.fillRect(region.x+region.w-8,top+5,5,5);
      }
      top+=51;
    }
    let entries=p.groups?p.groups.flatMap(group=>[
      {...group,header:true},...(group.selected?p.list.lines:[])
    ]):p.bands?Object.entries(p.bands).flatMap(([band,group])=>{
      const rivals=p.list.lines.filter(row=>row.band===band);
      return rivals.length||p.list.page===p.list.pageCount-1?[{...group,header:true},...rivals]:[];
    }):p.list.lines;
    // ONB-3-VISUAL: mission acts and training share one 3×2 tab grid on the headset too (as on the flat
    // training view), so the list rows keep the full 81-unit height and the return-radio strip keeps its room.
    // Each tab is 70 units tall, so its pointer target stays at 2.2° or more at the console distance.
    if(p.groups&&card.screen==='operations'){
      const cell=w/3,h=70;
      p.groups.forEach((group,i)=>{
        const left=x+(i%3)*cell,y=top+Math.floor(i/3)*(h+2),width=cell-4;
        c.fillStyle=group.selected?'#e0e9ee':'#172937';c.fillRect(left,y,width,h-2);
        const mark=write(group.label,left+12,y+(h-40)/2,width-24,40,group.selected?'#0c1a22':ink,670,type,38,'center');
        if(group.fresh){c.fillStyle=amber;c.fillRect(left+width-11,y+5,6,6);}
        hit(group.action,left,y,width,h,true);
        if(hover===group.action)rowCursor(c,left,y,width,h);
        rows.push({action:group.action,header:true,y,height:h,divider:y+h,marks:[mark],labels:[mark]});
      });
      top+=2*(h+2)+4;
      entries=p.list.lines;
    }
    // DISPLAY-SCALE: mission, arena and mail lists scroll continuously inside a clipped window (left stick,
    // laser or finger drag) with a thin position bar, instead of paging. The chosen row is kept in view.
    const listState=!e&&activeHangar?.unified&&scrollLists.includes(card.screen)?activeHangar.state:null;
    const clipTop=top,clipBottom=Math.min(footer-8,card.radio?footer-66:footer-8);
    let offset=0,zebra=0;
    if(listState){
      let at=top,chosen=null;
      for(const row of entries){
        const h=row.header?(row.action?66:44)+2:82;
        if(!row.header&&(row.selected||row.active))chosen={y:at,h:h-1,action:row.action};
        at+=h;
      }
      const max=Math.max(0,at-clipTop-(clipBottom-clipTop));
      listState.listOffsetMax=max;
      offset=Math.min(max,listState.listOffset??0);
      if(chosen&&listState.listFollow!==chosen.action){
        listState.listFollow=chosen.action;
        if(chosen.y-offset<clipTop)offset=chosen.y-clipTop;
        else if(chosen.y+chosen.h-offset>clipBottom)offset=chosen.y+chosen.h-clipBottom;
      }
      offset=Math.max(0,Math.min(max,offset));listState.listOffset=offset;
      board.listWindow={top:clipTop,bottom:clipBottom,max};
      if(board.surface)board.surface.drag??=listDrag(board);
      c.save();c.beginPath();c.rect(x,clipTop,w,clipBottom-clipTop);c.clip();
    }else board.listWindow=null;
    const shown=(y,h)=>!listState||y>=clipTop-.5&&y+h<=clipBottom+.5;
    const half=(y,h)=>!listState||Math.min(y+h,clipBottom)-Math.max(y,clipTop)>=h*.5;
    for(const row of entries){
      const y=top-offset,rx=x+rail,rw=w-rail,entry=!!row.representative;
      if(!row.header)zebra++;
      if(listState&&(y+82<clipTop||y>clipBottom)){top+=row.header?(row.action?66:44)+2:82;continue;}
      if(row.header){
        const h=row.action?66:44,baseline=y+(h-40)/2;
        slab(c,rx,y,rw,h,row.selected,3);
        const marks=[write(row.label+(row.fresh?' · NEW':''),rx+12,baseline,rw*.38,40,row.fresh?amber:ink,720,type,38),
          write(row.value,rx+rw*.40,baseline,rw*.60-12,40,dim,650,type,38,'right')];
        if(shown(y,h))rows.push({action:row.action,header:true,y,height:h,divider:y+h,marks,labels:marks});
        if(row.action&&half(y,h)){hit(row.action,rx,y,rw,h,true);if(hover===row.action)rowCursor(c,rx,y,rw,h);}
        top+=h+2;continue;
      }
      const h=81,active=row.selected||row.active,pointed=row.action===hover;
      c.fillStyle=pointed?'#294950':active?'#243840':(listState?zebra+1:rows.length)%2?'#15232a':'#111e25';c.fillRect(rx,y,rw,h-1);
      c.fillStyle='#2b3e47';c.fillRect(rx,y+h-1,rw,1);
      if(active){c.fillStyle=amber;c.fillRect(rx,y,3,h-1);}
      if(pointed||row.id&&row.id===e?.previewPart){
        c.strokeStyle='#83e5d8';c.lineWidth=1;c.strokeRect(rx+.5,y+.5,rw-1,h-1);
      }
      const portrait=row.portraits?.[0],icon=e||portrait?null:row.icon;
      if(portrait)board.image(portrait,rx+8,y+3,55,h-6);
      if(icon&&!(card.screen==='operations'&&p.groups))glyph(c,icon,rx+9,y+9,28);
      const inset=portrait?72:icon?43:15,chip=e&&shortPartStatus[row.status];
      const chipWidth=chip?102:0,flags=chipWidth+(row.unread?28:row.fresh||row.recommended?70:0)+(row.grade?50:0);
      const subtitle=[row.refund?.reason||row.price||row.gate||(!row.status?row.value:''),entry?row.representative.label+' '+row.representative.delta:''].filter(Boolean).join(' · ');
      if(row.training&&p.groups){
        const focused=active||pointed;
        const front=focused?'#132738':row.disabled?'#788a9e':'#f0f6fd';
        const hint=focused?'#2d455b':'#aec2d3';
        c.fillStyle=active?'#cdddea':pointed?'#b1c8db':'#304557';c.fillRect(rx,y,rw,h-4);
        const marks=[write(row.code.slice(-2),rx+26,y+17,93,40,hint,620,partNumbers,38),
          write(row.course,rx+133,y+18,199,38,hint,565,type,36),
          write(row.subject,rx+350,y+15,rw-448,43,front,focused?740:595,type,38)];
        const cx=rx+rw-68;
        c.strokeStyle=focused?'#52697c':'#70889d';c.lineWidth=1.5;c.strokeRect(cx+.5,y+11.5,54,54);
        if(row.passed){
          c.fillStyle=focused?'#135965':'#78e4cc';c.fillRect(cx,y+11,55,55);
          c.lineWidth=6;c.strokeStyle=focused?'#eafff9':'#112e39';c.beginPath();c.moveTo(cx+10,y+37);c.lineTo(cx+23,y+50);c.lineTo(cx+44,y+25);c.stroke();c.lineWidth=1;
        }else if(row.disabled)glyph(c,'lock',cx+8,y+19,37,false,front);
        if(row.recommended){c.fillStyle=amber;c.fillRect(rx,y+6,6,h-17);}
        if(half(y,h))hit(row.action,rx,y,rw,h,true);
        if(shown(y,h))rows.push({action:row.action,y,height:h,size:40,divider:y+h-1,marks,labels:marks});
        top+=h+1;
        continue;
      }
      if(card.screen==='operations'&&p.groups){
        const textX=rx+inset+5,room=rw-inset-26;
        const right=rx+rw-16;
        let note=subtitle;
        if(note.includes('장 완료 후'))note=note.replace(/^(\d+)장 완료 후.*$/u,'$1장 후 개방');
        const valueWidth=note?Math.min(room*.405,Math.max(100,measurePartInk(c,note,36,partNumbers,{min:36})+10)):0;
        const titleMark=write(row.label,textX,y+20,room-valueWidth-10,41,active?ink:row.disabled?dim:'#e0e7ea',active?735:610,type,38);
        const marks=[titleMark];
        if(note)marks.push(write(note,right-valueWidth,y+21,valueWidth,40,
          active?ink:dim,650,partNumbers,36,'right'));
        if(icon)glyph(c,icon,rx+8,y+27,28);
        if(row.fresh&&!row.disabled&&!icon){c.fillStyle=amber;c.fillRect(rx+6,y+37,7,7);}
        if(half(y,h))hit(row.action,rx,y,rw,h,true);
        if(shown(y,h))rows.push({action:row.action,y,height:h,size:40,divider:y+h-1,marks,labels:marks});
        top+=h+1;
        continue;
      }
      const titleMark=write(row.label,rx+inset,y+(subtitle?0:21),rw-inset-12-flags,40,row.disabled?dim:ink,720,type,38);
      const labels=[titleMark],marks=[titleMark];
      if(row.grade)marks.push(write(row.grade,rx+rw-flags,y+4,42,30,'#83e5d8',740,mono,32));
      if(row.unread){
        c.fillStyle=amber;c.beginPath();c.arc(rx+rw-16,y+18,5,0,Math.PI*2);c.fill();
      }else if(row.recommended)marks.push(write('추천',rx+rw-chipWidth-70,y+4,65,36,amber,720,type));
      else if(row.fresh)marks.push(write('NEW',rx+rw-chipWidth-70,y+4,65,36,amber,720,mono));
      if(subtitle){
        const sub=write(subtitle,rx+inset,y+40,rw-inset-12-chipWidth,40,entry?changeColor[row.representative.tone]:dim,650,type,38);
        marks.push(sub);labels.push(sub);
      }
      if(chip){
        const color=({구매:'#83e5d8',장착:'#ffc17a',부족:'#ffc17a'})[chip]??dim;
        const left=rx+rw-chipWidth;
        c.strokeStyle='#53666e';c.lineWidth=1;c.strokeRect(left,y+17,chipWidth-12,38);
        marks.push(write(chip,left+7,y+21,chipWidth-22,30,color,740,type,32));
      }
      if(half(y,h))hit(row.action,rx,y,rw,h,true);
      if(shown(y,h))rows.push({action:row.action,y,height:h,size:40,divider:y+h-1,marks,labels});
      top+=h+1;
    }
    if(listState){
      c.restore();
      const max=listState.listOffsetMax;
      if(max>0){
        const trackX=x+w-6,trackH=clipBottom-clipTop,thumbH=Math.max(36,trackH*trackH/(trackH+max));
        c.fillStyle='#24363e';c.fillRect(trackX,clipTop,4,trackH);
        c.fillStyle='#83e5d8';c.fillRect(trackX,clipTop+(trackH-thumbH)*offset/max,4,thumbH);
      }
      top=Math.min(top-offset,clipBottom);
    }
    const pager=listPageControls(e,p.list);
    const actions=[{action:'back',label:'뒤로'}];
    if(e&&card.screen==='assembly'&&!card.direct&&!card.retry)actions.push({action:'shop-part',label:'상점에서 이 부위 ('+e.offerCount+'종)'});
    if(!card.direct&&!card.retry)actions.push({action:'hangar-travel',label:'이동 지점'});
    if(card.retryAction)actions.push(card.retryAction);
    if(p.backTo)actions.push({action:'return-tab',label:'‹ 브리핑으로'});
    const radioY=footer-63,radio=card.radio&&top<=(p.summary?670:radioY-3);
    if(p.summary){
      const s=p.summary,y=top+8,end=radio?radioY-20:footer-15;
      block(y,end-y);
      write(s.title,x+16,y+11,w-32,38,amber,740);
      if(s.kind==='paint'){
        const span=(w-32)/3;
        for(const [i,row] of s.channels.entries()){
          const left=x+16+i*span;
          c.fillStyle=row.before;c.fillRect(left,y+74,span-10,Math.min(180,end-y-178));
          write(row.label,left,end-90,span-10,36);
          write(row.beforeName,left,end-44,span-10,34,dim);
        }
      }else if(s.kind==='upgrade'){
        const step=Math.min(130,(end-y-67)/s.tracks.length);
        s.tracks.forEach((row,i)=>{
          const at=y+61+i*step;
          slab(c,x+10,at,w-20,step-5,row.active,0);
          write(row.name,x+22,at+13,w*.25,36);
          write(row.before+(row.after?' → '+row.after:' · 최대'),x+w*.27,at+13,w*.51,36,'#83e5d8',700,mono);
          write(row.after?fmt(row.cost)+' B':'Lv. '+row.cap,x+w*.79,at+13,w*.18,34,dim,650,mono);
          track(x+22,at+step-25,w-44,row.level/row.cap);
        });
      }else if(s.kind==='archives'){
        write(s.unlocked+' / '+s.records.length,x+w*.68,y+12,w*.30,36,ink,700,mono,36,'right');
        if(end-y>=77)track(x+16,y+63,w-32,s.unlocked/s.records.length);
        if(end-y>=205){
          const span=(w-26)/5,step=Math.min(135,(end-y-92)/2);
          s.records.forEach((row,i)=>{
            const left=x+13+i%5*span,at=y+85+Math.floor(i/5)*step;
            slab(c,left,at,span-6,step-5,row.unlocked,0);
            glyph(c,row.unlocked?'archives':'lock',left+8,at+(step-37)/2,33);
            write('#'+row.id,left+51,at+(step-38)/2,span-65,34,row.unlocked?'#83e5d8':dim,650,mono);
          });
        }
      }else{
        write('수신 '+s.total+' · 미읽음 '+s.unread,x+16,y+74,w-32,39);
        write(s.stages.map(stage=>stage+'장 완료 후 수신').join(' · '),x+16,y+134,w-32,36,dim);
        track(x+16,y+200,w-32,s.total?s.unread/s.total:0);
        if(s.invitation)bar([s.invitation],x+16,y+233,w-32,62);
        else write('접수된 첨부 없음',x+16,y+233,w-32,36,dim);
      }
    }
    if(radio)radioCaption(board,card.radio,x,radioY,w,write);
    const pagerWidth=pager?300:0;
    bar(actions,x,footer,w-pagerWidth-(pager?9:0),48);
    if(pager){
      const left=x+w-pagerWidth;
      c.fillStyle='#09131a';c.fillRect(left,footer,pagerWidth,48);
      bar([pager.prev],left,footer,58,48);bar([pager.next],left+pagerWidth-58,footer,58,48);
      write(pager.page+'/'+pager.count,left+70,footer+1,89,34,ink,670,mono);
      const step=Math.min(13,66/pager.count);
      for(let i=0;i<pager.count;i++){
        c.fillStyle=i+1===pager.page?amber:'#53666e';c.fillRect(left+158+i*step,footer+23,step*.65,4);
      }
    }
  }else if(card.loadouts){
    frameStrip(card.buildSummary,143,274);
    let y=429;
    for(const {index,saved,names,mounted} of card.loadouts){
      block(y,123);
      write(String(index+1).padStart(2,'0'),x+12,y+10,59,42,amber,700,mono);
      write(saved?names.slice(0,2).join(' · ')||'빈 구성':'빈 칸',x+83,y+13,w-100,36);
      if(mounted)mounted.filter(item=>item.fitted).forEach((item,i)=>glyph(c,'slot-'+item.id,x+92+i*39,y+66,28));
      if(!Number.isInteger(p.scroll.overwrite))bar([{action:'loadouts/save/'+index,label:'저장'},...(saved?[{action:'loadouts/load/'+index,label:'불러오기'}]:[])],x+w-282,y+62,270,49);
      y+=130;
    }
    if(Number.isInteger(p.scroll.overwrite)){
      block(y,108);
      write('구성 '+(p.scroll.overwrite+1)+' 덮어쓰기',x+8,y+33,w-16,42,amber);
      bar([{action:'loadouts/overwrite/'+p.scroll.overwrite,label:'덮어쓰기'},{action:'back',label:'취소'}],x,937,w,48);
    }else{
      const used=card.loadouts.filter(row=>row.saved).length;
      write(used+'/'+card.loadouts.length+' 저장',x+12,841,w-26,36,dim,740,mono);
      track(x+12,894,w-24,used/card.loadouts.length);
      bar([{action:'back',label:'닫기'}],x,937,w,48);
    }
  }else if(e){
    partInspector(c,card,hover,x,w,height,write,bar,hit,block,rows,cells);
  }else{
    let y=88;
    // ACTION-3c. Boss trait line: name, then icon + word chips (resist teal, weak amber).
    const traitFact=(row,y,limit=Infinity)=>{
      const step=48;
      if(y+step>limit)return 0;
      block(y,step-4,'#14262e');
      write(row.label,x+11,y+5,206,34,amber);
      const chips=traitChips(row.traits),left=x+226,room=x+w-8-left;
      // Same glyph size as the other fact rows; only a crowded line steps down to 31 px.
      let size=34;
      const widthAt=s=>{c.font='680 '+s+'px '+type;return chips.reduce((sum,[,t])=>sum+s*1.25+c.measureText(t).width+s*.55,0);};
      while(size>31&&widthAt(size)>room)size--;
      let px=left;
      for(const [icon,label,kind] of chips){
        const color=kind==='weak'?amber:kind==='resist'?'#83e5d8':ink;
        glyph(c,icon,px,y+(step-4-size)/2,size,false,color);
        c.font='680 '+size+'px '+type;
        const tw=Math.min(c.measureText(label).width,Math.max(0,x+w-8-px-size*1.15));
        write(label,px+size*1.15,y+(step-4-size)/2-1,tw+2,size,color,680);
        px+=size*1.25+tw+size*.55;
      }
      return step;
    };
    const fact=(row,y,limit=Infinity)=>{
      if(row.traits)return traitFact(row,y,limit);
      const reward=card.mission&&row.label==='보수',step=reward?60:48;
      if(y+step>limit)return 0;
      block(y,step-4,'#14262e');
      write(row.label,x+11,y+(reward?11:5),reward?99:213,34,amber);
      if(reward)write(row.value,x+114,y+5,w-123,48,ink,700,type,47);
      else write(row.value,x+232,y+5,w-243,34);
      return step;
    };
    if(card.paintChannels){
      for(const [i,row] of card.swatches.entries()){
        const cw=w/4-5,left=x+i%4*w/4,top=y+Math.floor(i/4)*132;
        slab(c,left,top,cw,124,row.selected,5);
        if(hover===row.action)rowCursor(c,left,top,cw,124);
        c.fillStyle=row.swatch;c.fillRect(left+8,top+8,cw-16,63);
        write(row.label,left+8,top+79,cw-16,34);
        hit(row.action,left,top,cw,124);
      }
      blocks.push({y,height:388});y+=401;
      for(const row of card.paintChannels){
        block(y,112);
        write(row.label,x+12,y+11,w*.23,36,row.active?amber:dim);
        for(const [i,key] of ['before','after'].entries()){
          const left=x+w*(.25+i*.39);
          c.fillStyle=row[key];c.fillRect(left,y+58,w*.34,34);
          write(row[key+'Name'],left,y+11,w*.34,35);
        }
        write('→',x+w*.60,y+55,41,34,dim);
        y+=121;
      }
    }else if(card.benchDetail?.tuningStatus){
      const b=card.benchDetail,t=b.tuningStatus;
      block(y,270);
      if(t.amount)write(t.amount,x+20,y+19,225,62,'#83e5d8',760,mono);
      else glyph(c,'os',x+25,y+16,68);
      write(b.facts[0].value,x+246,y+27,w-265,40,ink);
      writeCopy(t.effect,x+21,y+96,w-42,37,2);
      if(t.portrait)board.image(t.portrait,x+19,y+182,69,69);
      else glyph(c,'arena',x+29,y+195,44);
      write(b.facts.find(row=>row.label==='해금 출처').value,x+108,y+195,w-120,36,amber);
      y+=280;
      if(t.input){
        block(y,67);write(t.input,x+14,y+14,174,37,amber,740,mono);
        write(b.facts.find(row=>row.label==='전투 조작').value,x+198,y+14,w-210,36);y+=77;
      }
      const step=(916-y)/4;
      for(const [i,row] of t.lamps.entries()){
        const left=x+(i%2)*w/2,top=y+Math.floor(i/2)*step;
        slab(c,left,top,w/2-6,step-6,row.active,4);
        if(row.state==='locked')glyph(c,'lock',left+14,top+(step-40)/2,36);
        else{c.fillStyle=row.state==='on'?'#83e5d8':'#64787e';c.fillRect(left+22,top+(step-15)/2,13,13);}
        write(row.name,left+59,top+(step-40)/2,w/2-72,35);
      }
      blocks.push({y,height:916-y});
    }else if(card.benchDetail?.tracks){
      const b=card.benchDetail;
      for(const row of b.tracks){
        block(y,66,row.active?'#253038':'#14262e');
        write(row.name,x+12,y+8,w*.61,36,row.active?amber:ink);
        write('Lv. '+row.level+'/'+row.cap,x+w*.75,y+8,w*.24,36,dim,700,mono);
        for(let i=0;i<row.cap;i++){
          c.fillStyle=i<row.level?'#83e5d8':i===row.level&&row.next?amber:'#344a51';
          c.fillRect(x+12+i*(w-24)/row.cap,y+51,(w-24)/row.cap-4,10);
        }
        y+=69;
      }
      for(const row of b.facts.slice(0,2)){fact(row,y);y+=51;}
      const {amount,cost,maxed}=b.balance,chosen=b.tracks.find(row=>row.active),scale=Math.max(amount,cost,1);
      block(y,133);
      write(chosen.name,x+15,y+17,w*.28,38,amber);
      write(chosen.before,x+w*.34,y+37,w*.24,52,dim,730,mono);
      write('→',x+w*.57,y+41,w*.09,42,ink,730,mono);
      write(chosen.after??'최대',x+w*.66,y+37,w*.31,52,'#83e5d8',750,mono);
      y+=143;
      block(y,916-y);
      write('보유 '+fmt(amount)+' B',x+15,y+20,w*.50,42,'#83e5d8',750,mono);
      if(!maxed&&amount>=cost)write('→ '+fmt(amount-cost)+' B',x+w*.55,y+20,w*.43,42,dim,750,mono);
      track(x+15,y+98,w-30,amount/scale);
      if(!maxed)track(x+15,y+110,w-30,cost/scale,amber);
      if(card.benchFeedback||b.reason)write(card.benchFeedback||b.reason,x+15,y+135,w-30,36,amber);
    }else if(card.preferenceDetail){
      const settings=card.preferenceDetail;
      if(settings.controls){
        block(y,531);
        write(settings.description,x+20,y+20,w-40,38,dim);
        const span=(w-46)/2;
        settings.bindings.forEach(([hand,bindings],i)=>{
          const left=x+17+i*(span+12);
          slab(c,left,y+89,span,410,false,2);
          drawInteractionIcon(c,{device:'xr',hand:i?'right':'left',control:'stick'},left+10,y+101,1.1,0,true,false);
          write(hand,left+111,y+107,span-123,40,amber,740);
          bindings.forEach(([key,label],index)=>{
            const top=y+174+index*72;
            slab(c,left+12,top,94,55,false,0);
            write(key,left+22,top+8,77,34,amber,720,mono);
            write(label,left+120,top+8,span-130,36);
          });
        });
        y+=542;
        block(y,916-y);
        write('VR 진단',x+15,y+13,w-30,38,amber,740);
        fact({label:'FPS',value:settings.diagnostics.fps},y+75);
        fact({label:'추적',value:settings.diagnostics.tracking},y+140);
      }else{
        const values=[{...settings,label:card.title},...settings.related],step=Math.floor((916-y)/values.length);
        values.forEach((row,i)=>{
          const top=y+i*step;
          block(top,step-8);
          if(i)write(row.label,x+17,top+10,w-34,36,amber,740);
          const chip=top+(i?54:25);
          bar([row.prev],x+16,chip,104,64);bar([row.next],x+w-120,chip,104,64);
          slab(c,x+129,chip,w-258,64,false,0);
          write(row.value,x+145,chip+10,w-290,44,'#83e5d8',740);
          writeCopy(row.description,x+17,chip+81,w-34,36,1,dim);
          if(!i)pathStrip(settings.labels.map((label,k)=>({label,active:k===settings.selected})),chip+132,54,{centre:true});
        });
      }
    }else if(card.archiveRecord){
      const a=card.archiveRecord;
      block(y,251);
      for(const [i,path] of a.portraits.entries())panelArt(board,path,x+12+i*245,y+13,232,225,false);
      const left=x+Math.max(1,a.portraits.length)*245;
      if(!a.portraits.length)glyph(c,'archives',x+58,y+57,123);
      write('#'+a.id,left,y+28,x+w-left-10,48,amber,750,mono);
      if(a.source)writeCopy(a.source,left,y+110,x+w-left-10,36,3);
      y+=266;
      block(y,258);
      writeCopy(card.message,x+16,y+17,w-32,38,6);
      if(a.frame){
        block(y+267,167);
        frameDiagram(c,x+19,y+272,151);
        write(a.frame,x+221,y+282,w-235,39,'#83e5d8');
        write('AP '+fmt(a.ap)+' · ACS '+fmt(a.acs),x+221,y+350,w-235,35,dim,720,mono);
      }
      pathStrip(Array.from({length:a.count},(_,i)=>({label:String(i+1).padStart(2,'0'),active:i+1===a.page})),798,90);
    }else if(card.mailStatus){
      const m=card.mailPreview,{total,unread}=card.mailStatus;
      if(m){
        block(y,200);
        if(m.portrait)panelArt(board,m.portrait,x+10,y+10,185,180,false);
        else glyph(c,m.from==='실버핸드'?'radio':'mail',x+51,y+37,110);
        writeCopy(m.title,x+215,y+26,w-234,42,2);
        write(m.from,x+215,y+140,w-234,36,amber);
        y+=211;
        const body=textBox(c,m.body,w-32,{size:36,leading:41,limit:8,weight:650});
        const available=Math.max(144,body.height+32);
        block(y,available);
        body.lines.forEach((line,i)=>write(line,x+16,y+16+i*41,w-32,36));
        y+=available+11;
      }else writeCopy(card.message,x,y,w,38,2);
      block(y,916-y);
      write('수신 '+total+' · 미읽음 '+unread,x+16,y+16,w*.49,37,amber,740);
      if(m?.stage)write(m.stage+'장 완료 후 수신',x+w*.51,y+16,w*.47,36,dim,650,type,36,'right');
      track(x+16,y+70,w-32,total?unread/total:0);
      if(m?.contract){
        write('관련 의뢰',x+16,y+100,w-32,36,dim);
        bar([m.contract],x+16,y+148,w-32,61);
        if(m.invitation)bar([m.invitation],x+16,y+218,w-32,61);
      }
    }else if(card.lesson&&!card.mission?.locked){
      const item=card.rewardItem,lesson=card.lesson,received=item?.claimed;
      const progress=received?'지급 완료':item?'첫 합격 보상':'보상';
      const tie=received?'최고 기록 '+card.facts.find(r=>r.label==='최고 기록')?.value:
        item?.credits?'+'+format(item.credits)+' CR':lesson.limit;
      block(y,258,'#1b2d3c');
      panelArt(board,lesson.image,x+2,y+2,w*.627-4,254,false);
      write(lesson.code,x+w*.655,y+20,w*.33,42,ink,730,mono);
      write(lesson.course,x+w*.655,y+80,w*.33,41,dim,630,type,36);
      write(lesson.limit,x+w*.655,y+148,w*.33,39,ink,600,type,36);
      write(lesson.id==='tr-08'?'QD-01 대여':'지정 기체 대여',x+w*.655,y+199,w*.33,39,amber,650,type,35);
      y+=276;
      y+=writeCopy(lesson.id==='tr-08'?'공중에서 A를 짧게 눌러 호버링 전환':card.briefing,x+8,y,w-16,41,2,ink)+15;
      for(const check of card.trainingChecks){
        block(y,60,'#192d3e');
        glyph(c,card.trainingPassed?'fitted':'goal',x+12,y+14,30);
        write(check,x+66,y+8,w-77,41,ink,580,type,37);y+=64;
      }
      const bottom=762;
      block(bottom,144,'#142634');
      if(item)partPicture(c,item.id,item.slot,x+3,bottom+1,194,141);
      const left=item?x+214:x+12,room=x+w-left-14;
      write(progress,left,bottom+13,263,39,received?'#9cddd3':amber,660,type,36);
      write(tie,left+268,bottom+13,room-268,39,dim,590,type,34,'right');
      write(item?.name??card.facts.find(r=>r.label==='첫 보상')?.value??'',left,bottom+74,room,43,ink,710,type,38);
    }else if(card.mission){
      const {locked,image}=card.mission,artHeight=card.training?128:locked?300:160;
      block(y,artHeight,'#112a31');
      c.save();c.globalAlpha=locked?.35:.9;
      panelArt(board,image,x,y,w,artHeight,false);c.restore();
      c.fillStyle='#91fce030';
      for(let line=y+2;line<y+artHeight;line+=7)c.fillRect(x,line,w,1);
      if(locked)glyph(c,'lock',x+w*.48,y+71,110);
      c.fillStyle='#09161bdc';c.fillRect(x,y+artHeight-48,w,48);
      write(card.kicker,x+12,y+artHeight-44,w-24,36,amber);
      y+=artHeight+9;
      if(card.missionPeople.length){
        block(y,94);
        const cell=w/card.missionPeople.length;
        for(const [i,row] of card.missionPeople.entries()){
          const left=x+i*cell,faces=row.portraits??[];
          faces.forEach((face,j)=>panelArt(board,face,left+8+j*58,y+15,54,58,false));
          if(row.icon)glyph(c,row.icon,left+11,y+27,43);
          const start=left+11+faces.length*58+(row.icon?55:0);
          write(row.label,start,y+6,left+cell-9-start,32,amber,680);
          write(row.value,start,y+48,left+cell-9-start,35);
        }
        y+=102;
      }
      const briefLines=locked?5:card.expandedCopy?10:3;
      const used=writeCopy(card.briefing,x+12,y+5,w-24,35,briefLines);
      if(used)blocks.push({y,height:used+8});
      y+=used+10;
      for(const check of card.trainingChecks??[]){
        block(y,41);
        glyph(c,card.trainingPassed?'fitted':'goal',x+9,y+7,27);
        write(check,x+45,y+2,w-56,35);
        y+=44;
      }
      if(!card.expandedCopy)for(const row of card.facts.filter(row=>!card.missionPeople.includes(row))){
        const step=fact(row,y,821);
        if(!step)break;
        y+=step;
      }
      if(card.checks){
        const top=Math.min(834,Math.max(y,798));
        block(top,53);
        const checks=[...card.checks,...(card.caution?[{label:card.caution,value:''}]:[])];
        const span=(w-26)/checks.length;
        checks.forEach((row,i)=>{
          const left=x+8+i*span;
          c.fillStyle='#23404a';c.fillRect(left,top+6,span-4,41);
          write([row.label,row.value].filter(Boolean).join(' '),left+7,top+9,span-16,31,row.value==='초과'?'#ff8d93':ink,700,type,34);
        });
      }
      if(card.launchReason)write('출격 불가 · '+card.launchReason,x,892,w,35,'#ff8d93');
      else if(locked&&card.route){
        const start=Math.max(510,y),step=(813-start)/card.route.length;
        for(const [i,row] of card.route.entries()){
          const top=start+i*step;
          if(step<41)break;
          block(top,step-3);
          glyph(c,row.cleared?'fitted':row.status==='출격 가능'?'operations':'lock',x+8,top+6,30);
          write(row.number+' '+row.title,x+53,top+6,w-64,34,row.id===Number(card.mission.kicker.slice(-2))?amber:dim);
        }
        pathStrip(p.groups.map(group=>({label:group.label,value:group.value.split(' · ')[0],active:group.selected})),819,90);
      }
      else if(!card.training)pathStrip(p.groups.filter(group=>group.action!=='act/training').map(group=>({label:group.label,active:group.selected})),880,49);
    }else if(card.rankPath&&card.visual){
      const visual=card.visual;
      block(y,139);
      for(const [i,face] of visual.portraits.entries())panelArt(board,face,x+7+i*135,y+7,128,125,false);
      const left=x+Math.max(1,visual.portraits.length)*135+13;
      write(card.kicker,left,y+15,x+w-left-8,42,amber,760,mono);
      if(visual.frame)write(visual.frame,left,y+76,x+w-left-8,39);
      y+=149;
      const start=x+131,span=(w-143)/2;
      block(y,188);
      write('상대',start,y+6,span-10,34,amber);write('내 기체',start+span,y+6,span-10,34,'#83e5d8');
      card.meters.forEach(([name,rival,own],j)=>{
        const top=y+51+j*64;
        write(name,x+11,top,106,38,ink,720,mono);
        [rival,own].forEach((value,i)=>{
          const px=start+i*span;
          write(value==null?'???':fmt(value),px,top,span-13,37,ink,690,mono);
          track(px,top+41,span-19,(value??0)/Math.max(1,rival,own),i?'#83e5d8':amber);
        });
      });
      y+=199;
      if(card.weapons?.length){
        glyph(c,'weapon',x+5,y+1,38);
        write(card.weapons.join(' · '),x+54,y,w-65,36);y+=47;
      }
      if(!visual.locked)for(const row of card.traits??[])y+=traitFact(row,y);
      block(y,visual.locked?270:134);
      const image=visual.thumbnail,figure=visual.locked?255:125;
      if(image)c.drawImage(image,x+8,y+4,figure*4/3,figure);
      else frameDiagram(c,x+15,y+4,figure);
      if(visual.locked){
        glyph(c,'lock',x+w*.40,y+45,39);
        writeCopy(card.gate,x+w*.40,y+112,w*.57,37,3);
      }else{
        for(const [i,rule] of ['1대1','리페어 0','가상 전장'].entries()){
          const left=x+222+i*(w-222)/3;
          glyph(c,['arena','service','operations'][i],left,y+17,43);
          write(rule,left,y+76,(w-222)/3-5,34);
        }
      }
      y+=visual.locked?283:144;
      if(card.arenaRecord){
        const prize=card.facts.find(row=>row.label==='첫 승리 보상');
        if(prize){write(prize.value,x+8,y,w-16,42,amber,720);y+=56;}
        for(const row of card.facts.filter(row=>row!==prize&&row.label!=='규칙'&&row.label!=='도선')){fact(row,y);y+=49;}
        const {played,attempts}=card.arenaRecord;
        track(x+233,y-10,w-248,played?1/Math.max(1,attempts):0);
      }
      pathStrip(card.rankPath.map(r=>({label:r.rank,active:r.active})),Math.max(y,838),50);
      if(card.launchReason)write('출격 불가 · '+card.launchReason,x,891,w,35,'#ff8d93');
    }else{
      const message=card.message||e?.empty||'';
      const used=writeCopy(message,x,y,w,38,6);
      const start=y+used+18;
      frameStrip(card.buildSummary,start,900-start,e?.slot);
    }
    if(card.confirmation){
      c.fillStyle='#081217bd';c.fillRect(0,0,width,height);
      board.regions.length=0;
      block(810,120,'#24343c');
      write(card.confirmation.title,x+12,820,w-25,43,amber);
      write(card.confirmation.reason||card.title,x+12,875,w-25,36,card.launchReason?'#ff8d93':ink);
    }
    if(card.archivePager){
      const {page,count,buttons}=card.archivePager;
      bar([buttons[0]],x,937,130,48);bar([buttons[1]],x+w-130,937,130,48);
      write(page+'/'+count,x+w*.44,945,w*.20,36,ink,690,mono);
    }else if(card.gate){
      glyph(c,'lock',x+7,942,36);write(card.gate,x+53,945,w-62,35,dim);
    }else{
      const buttons=card.confirmation?.buttons??card.buttons;
      bar(buttons.map(row=>row.action==='launch/restart'&&buttons.some(b=>b.action==='launch/resume')?{...row,primary:false}:row),x,card.training?921:937,w,card.training?66:48);
    }
  }
  brackets(c,width,height,12,16,21);
  c.restore();board.texture.needsUpdate=true;
  board.qaConsole={text,rows,cells,blocks};
}

function drawMail(board,card){
  const c=board.ctx,width=board.canvas.width,height=board.canvas.height,x=20,w=width-2*x;
  const hit=(action,x,y,w,h)=>board.regions.push({action,x,y,w,h});
  const letter=card.screen==='letter';
  c.textBaseline='top';c.textAlign='left';
  c.fillStyle='#101c24';c.fillRect(0,0,width,height);
  c.fillStyle='#24353e';c.fillRect(0,0,width,66);
  fitted(c,card.title,x,13,w,34,ink,750);
  c.fillStyle=amber;c.fillRect(x,62,111,3);
  let y=82;
  const aside=letter?188:267,body=w-aside-14,side=x+body+14;
  if(letter){
    const sender=card.facts?.[0];
    if(sender){
      c.fillStyle='#1c2c35';c.fillRect(side,y,aside,card.portraits?.length?237:87);
      label(c,sender.label,side+13,y+11,21,dim);
      fitted(c,sender.value,side+13,y+39,aside-26,26,amber,730);
      if(card.portraits?.[0])board.image(card.portraits[0],side+13,y+75,aside-26,149);
    }
    const message=textBox(c,card.message,body-18,{size:27,color:ink,leading:40});
    const space=438;
    board.maxOffset=Math.max(0,message.height-space);
    board.offset=Math.min(board.offset,board.maxOffset);
    c.save();c.beginPath();c.rect(x,y,body,space);c.clip();
    message.paint(x+4,y-board.offset);c.restore();
    y+=Math.min(space,Math.max(message.height,sender?242:0));
  }else{
    for(const row of card.lines){
      slab(c,x,y,body,74,row.selected,8);
      if(board.hover===row.action)rowCursor(c,x,y,body,74);
      copy(c,row.label,x+12,y+8,body-(row.fresh?83:23),{size:25,color:ink,weight:720,limit:1});
      copy(c,row.value,x+12,y+43,body-24,{size:21,limit:1});
      if(row.fresh)fitted(c,'NEW',x+body-55,y+12,49,19,amber,750,mono);
      hit(row.action,x,y,body,74);y+=80;
    }
    const preview=card.mailPreview;
    if(preview){
      const title=textBox(c,preview.title,aside-26,{size:25,color:ink,weight:720,limit:2});
      const message=textBox(c,preview.body,aside-26,{size:21,limit:10,leading:28});
      c.fillStyle='#1c2c35';c.fillRect(side,82,aside,Math.max(y-82,80+title.height+message.height));
      if(preview.portrait)board.image(preview.portrait,side+13,94,53,53);
      fitted(c,preview.from,side+(preview.portrait?77:13),107,aside-(preview.portrait?90:26),24,amber,720);
      title.paint(side+13,154);message.paint(side+13,160+title.height);
      y=Math.max(y,174+title.height+message.height);
    }else y+=copy(c,card.message,x,y,w,{size:26});
  }
  const buttons=[...(card.tabs??[]),...card.buttons];
  const footer=Math.min(536,y+15);
  buttonRow(c,buttons,x,footer,w,42,board.hover,hit);
  const spec=interactionIcon({action:'poke',hangar:true},'xr');
  drawInteractionIcon(c,spec,x,footer+49,.61,0,true,false);
  label(c,spec.label,x+37,footer+57,19,dim);
  if(board.canScroll(1)||board.canScroll(-1))label(c,'↑↓ 밀어서 스크롤',x+178,footer+57,19,amber);
  brackets(c,width,height,7,10,8);board.texture.needsUpdate=true;
}

function animateFunds(board,p){
  if(!p.funds||matchMedia('(prefers-reduced-motion: reduce)').matches)return p;
  const now=performance.now(),credits=p.funds[0];
  let state=changed.get(board);
  if(!state||credits!==state.target){
    state={target:credits,from:state?.target??credits,started:state?now:now-460,step:-1};
    changed.set(board,state);
  }
  const step=Math.min(8,Math.floor((now-state.started)/57));
  if(step!==state.step){
    if(state.step!==-1||step<8)board.dirty=true;
    state.step=step;
  }
  if(step>=8)return p;
  const shown=fmt(state.target+(state.from-state.target)*(1-step/8)**3);
  return {...p,credits:shown+' CR'};
}

let activeHangar=null;
// One drag handler per board surface: the part grid scrolls by card rows, the mission/arena/mail list by board units.
function listDrag(board){
  return dy=>{
    if(!activeHangar)return false;
    const units=dy*board.canvas.height/board.surface.height;
    if(board.card?.equipment&&board.listGrid){if(!activeHangar.scrollParts(units/board.listGrid.step))return false;}
    else if(!board.listWindow||!activeHangar.scrollList(units))return false;
    board.card?.refreshConsole?.();return true;
  };
}
export function installHangarBoards(hangar,play){
  activeHangar=hangar;
  const mission=MissionBoard.prototype,{drawHangar,drawEquipment,update}=mission;
  mission.update=function(card,...args){
    if(card.life)animateFunds(this,card);
    return update.call(this,card,...args);
  };
  mission.drawHangar=function(card,left,right){
    const displayed=animateFunds(this,card);
    const shown=card.screen==='letter'?{...displayed,screen:'archive',wideHeading:true}:displayed;
    if(!card.life||!reports.has(card.screen)&&card.screen!=='dock'&&card.screen!=='act1'){
      return drawHangar.call(this,card.tabs?{...shown,buttons:[...card.tabs.map(boardTab),...shown.buttons]}:shown,left,right);
    }
    this.visibleHeight=drawDispatch(this,shown,left,right);
    this.contentScale=this.visibleHeight/H;
    this.texture.repeat.y=this.contentScale;
    this.texture.offset.y=1-this.contentScale;
  };
  mission.drawEquipment=function(card,...args){
    return drawEquipment.call(this,animateFunds(this,card),...args);
  };
  const workshop=WorkshopBoard.prototype,{update:drawWorkshop,text:drawText}=workshop;
  workshop.text=function(value,x,y,size,color,weight){
    if(y===12&&this.card?.life){
      fitted(this.ctx,value,x,y,this.canvas.width-x-(this.card.kicker||this.card.credits&&this.card.equipment?205:22),size,color,weight);
      return;
    }
    const tone=typeof value==='string'?(value.startsWith('▲ ')?'gain':value.startsWith('▼ ')?'loss':null):null;
    return drawText.call(this,value,x,y,size,changeColor[tone]??color,weight);
  };
  workshop.copy=function(value,x,y,w,size=29,color=dim,leading=37){
    return copy(this.ctx,value,x,y,w,{size,color,leading});
  };
  workshop.button=function(row,x,y,w,h,subtitle='',primary=false){
    if(h===86&&(y<76||y+h>552))return;
    const c=this.ctx,down=this.press===row.action;
    const marked=row.icon==='shield'||row.icon==='whale',iconWidth=marked?36:0;
    const inset=(row.swatch?54:row.portraits?.[0]?67:12)+iconWidth;
    slab(c,x,y,w,h,(row.selected||down)&&!row.disabled,8);
    if(this.hover===row.action)rowCursor(c,x,y,w,h);
    if(row.swatch){c.fillStyle=row.swatch;c.fillRect(x+12,y+11,33,h-22);}
    if(marked)glyph(c,row.icon,x+9,y+(h-32)/2,32);
    if(row.portraits?.[0])this.image(row.portraits[0],x+12+iconWidth,y+7,44,h-14);
    const tx=x+inset,tw=w-inset-12;
    c.textBaseline='middle';
    const size=subtitle?31:27;
    label(c,textBox(c,row.label,tw,{size,weight:710,limit:1}).lines[0],tx,y+(subtitle?23:h/2),size,row.disabled?dim:primary?amber:ink,710);
    if(subtitle)label(c,textBox(c,subtitle,tw,{size:27,limit:1}).lines[0],tx,y+64,27,dim,600);
    c.textBaseline='top';
    this.regions.push({action:row.action,x,y,w,h});
  };
  const layouts=new WeakMap(),socketSheets=new WeakMap(),originals=new WeakMap();
  workshop.update=function(card,hover='',press='',role=''){
    card=originals.get(card)??card;
    const changed=hover!==this.hover;
    if(changed&&hover)play('move');
    if(card.console&&['list','detail','tabs'].includes(role)){drawUnified(this,card,hover,role);return;}
    const mail=card.screen==='mail'||card.screen==='letter';
    if(!mail&&(!card.life||!reports.has(card.screen))){
      const repaint=changed||this.dirty||this.card!==card||this.press!==press||this.role!==role;
      let shown=animateFunds(this,card);
      if(card.tabs||card.screen==='brief'&&card.status){
        if(!layouts.has(card)){
          const layout={...card,reason:[card.status,card.reason].filter(Boolean).join(' · '),
            buttons:card.tabs?[...card.tabs.map(boardTab),...card.buttons]:card.buttons};
          layouts.set(card,layout);originals.set(layout,card);
        }
        shown=layouts.get(card);
      }
      if(card.direct&&role==='detail'&&shown.equipment?.detail){
        if(!socketSheets.has(shown)){
          const detail=shown.equipment.detail;
          const totals=detail.totals.map(row=>{
            if(!row.limit)return row;
            const [before,after]=row.limit;
            return {...row,label:row.label.startsWith('EN')?'EN 부하':'중량',limit:undefined,
              before:fmt(row.before)+(before!==after?'/'+fmt(before):''),after:fmt(row.after)+'/'+fmt(after)};
          });
          const sheet={...shown,equipment:{...shown.equipment,detail:{...detail,totals}}};
          socketSheets.set(shown,sheet);originals.set(sheet,card);
        }
        shown=socketSheets.get(shown);
      }
      if(card.life&&this.card!==shown&&this.role===role&&sameWorkshopPage(this.card,shown)){
        this.card=shown;this.dirty=true;
      }
      drawWorkshop.call(this,shown,hover,press,role);
      if(repaint&&hover){
        const {ctx,canvas}=this;
        ctx.strokeStyle=amber;ctx.lineWidth=2;ctx.strokeRect(5,5,canvas.width-10,canvas.height-10);
      }
      if(repaint&&card.direct&&role==='list'){
        const {ctx:c}=this;const m=card.frameStatus.metrics;
        c.textAlign='right';
        label(c,'AP '+fmt(m[0].value)+'  ·  EN '+fmt(m[1].value)+'  ·  '+fmt(m[2].value)+' '+m[2].unit,738,39,16,dim,700,mono);
        c.textAlign='left';
      }
      return;
    }
    if(!this.dirty&&this.card===card&&this.hover===hover&&this.press===press)return;
    const offset=mail&&sameWorkshopPage(this.card,card)?this.offset:0;
    Object.assign(this,{card,hover,press,role,dirty:false,offset,maxOffset:0});
    this.regions.length=0;
    if(mail){
      if(card.screen==='mail'&&hover.startsWith('mail/')&&hangar.point(hover))card=hangar.card();
      drawMail(this,card);return;
    }
    if(card.screen==='operations'&&hover.startsWith('orders/')&&hangar.point(hover))card=hangar.card();
    drawDispatch(this,card,'',hover,true);
  };
}
