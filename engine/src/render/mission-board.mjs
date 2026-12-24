import * as T from 'three';
import {ColorManagement,NoColorSpace} from 'three';
import {drawInteractionIcon,interactionIcon} from '../ui/interaction-icon.mjs';
import {surfaceHold} from './frame-budget.mjs';

import {drawEquipmentDetail,drawEquipmentList,partBoard} from '../ui/part-board.mjs';

const W=1408,H=816, margin=62;
const ravenHeight=1296,ravenRow=84,ravenCopy=66;
const ravenMore=62,ravenFooter=92,ravenLegend=218;
const type='"Malgun Gothic","Noto Sans KR",system-ui,sans-serif';
const mono='"Consolas","Malgun Gothic",monospace';
const text=value=>String(value??'');
// XR-TRANSITION: the fields the board canvas is painted from, apart from the rolling settlement (values, banners,
// grade stamp). Icon animation (`interactionTime`) paints its own small texture and is not part of it.
const boardFields=['screen','kicker','title','message','image','radio','lines','buttons','footer','inputReadout','accent','outcome',
  'ravenProgress','progress','prose','compactRows','contractList','labelFraction','reportDetail','interactionDevice','equipment','console','direct','hangar'];
const boardKey=p=>{try{return JSON.stringify(boardFields.map(k=>p[k]));}catch{return null;}};
// What a count-up tick changed: payout rows whose value moved, banners that appeared, the grade stamp. Null when
// anything else in the settlement changed (then the whole board uploads).
function settlementTick(a,b){
  if(!a?.reveal||!b?.reveal||a.payout.length!==b.payout.length||a.review!==b.review||a.combat!==b.combat||a.ratings!==b.ratings)return null;
  if(b.banners.length<a.banners.length||a.banners.some((value,i)=>value!==b.banners[i]))return null;
  const values=[];
  for(let i=0;i<b.payout.length;i++){
    if(b.payout[i].label!==a.payout[i].label)return null;
    if(b.payout[i].value!==a.payout[i].value)values.push(i);
  }
  const banners=[];for(let i=a.banners.length;i<b.banners.length;i++)banners.push(i);
  return {values,banners,grade:a.grade!==b.grade||a.stamp!==b.stamp};
}

function fit(ctx,value,size,min,width,weight=600,family=type){
  const font=()=>{ctx.font=weight+' '+size+'px '+family;};
  font();
  while(size>min&&ctx.measureText(value).width>width){size-=2;font();}
  return size;
}

// Keep Korean words intact when possible, splitting only tokens too long for a physical line.
function wrap(ctx,value,width){
  const lines=[];
  for(const paragraph of text(value).split('\n')){
    let line='';
    for(const word of paragraph.trim().split(/\s+/)){
      if(ctx.measureText(word).width>width){
        if(line){lines.push(line);line='';}
        for(const letter of word){
          if(line&&ctx.measureText(line+letter).width>width){lines.push(line);line='';}
          line+=letter;
        }
      }else if(!line)line=word;
      else if(ctx.measureText(line+' '+word).width<=width)line+=' '+word;
      else{lines.push(line);line=word;}
    }
    lines.push(line);
  }
  return lines;
}

// A label in two lines: at its middle dot where both parts fit into `room`, else into about the same length.
function halves(ctx,label,room=0){
  const dot=label.split(' · ');
  if(dot.length===2&&dot.every(t=>ctx.measureText(t).width<=room))return dot;
  const words=label.split(' ');let best=[label],least=Infinity;
  for(let i=1;i<words.length;i++){
    const pair=[words.slice(0,i).join(' '),words.slice(i).join(' ')],w=Math.max(...pair.map(t=>ctx.measureText(t).width));
    if(w<least){least=w;best=pair;}
  }
  return best;
}
function ellipsis(ctx,value,width){
  if(ctx.measureText(value).width<=width)return value;
  while(value&&ctx.measureText(value+'…').width>width)value=value.slice(0,-1);
  return value+'…';
}
function progress(ctx,value,y){
  if(!Number.isFinite(value))return;
  const width=120,x=W-margin-width;
  ctx.font='600 30px '+mono;ctx.textAlign='right';ctx.fillStyle='#f4e7d9';
  ctx.fillText('B '+value+'/100',x-14,y-13);ctx.textAlign='left';
  ctx.fillStyle='#2a3a44';ctx.fillRect(x,y,width,8);
  ctx.fillStyle='#f5a35b';ctx.fillRect(x,y,width*value/100,8);
}
function paragraph(ctx, value,x,y,width,size,maxLines,ink,weight=550){
  let lines,lineHeight;
  do{
    ctx.font=weight+' '+size+'px '+type;
    lines=wrap(ctx,value,width);lineHeight=Math.round(size*1.32);
    if(lines.length<=maxLines||size<=23)break;
    size-=2;
  }while(true);
  ctx.fillStyle=ink;
  lines.slice(0,maxLines).forEach((line,i)=>{
    if(i===maxLines-1&&lines.length>maxLines){
      while(line&&ctx.measureText(line+'…').width>width)line=line.slice(0,-1);
      line+='…';
    }
    ctx.fillText(line,x,y+lineHeight*i);
  });
  return Math.min(lines.length,maxLines)*lineHeight;
}

function crop(ctx,img,x,y,w,h,source){
  const [sx,sy,iw,ih]=source??[0,0,img.naturalWidth,img.naturalHeight];
  if(!iw||!ih)return;
  const scale=Math.max(w/iw,h/ih),sw=w/scale,sh=h/scale;
  ctx.drawImage(img,sx+(iw-sw)*.5,sy+(ih-sh)*.36,sw,sh,x,y,w,h);
}

function boardPaper(width,height,alpha=false){
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d',{alpha}),texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  texture.generateMipmaps=false;texture.minFilter=T.LinearFilter;
  return {canvas,ctx,texture};
}

export class MissionBoard{
  constructor(compact=false,raven=false){
    this.compact=compact;this.regions=[];this.left=this.right='';
    this.standardPaper=boardPaper(W,compact?238:raven?ravenHeight:H);
    this.equipmentPaper=raven?boardPaper(partBoard.width,partBoard.height):null;
    Object.assign(this,this.standardPaper);
    this.visibleHeight=this.canvas.height;
    this.contentScale=1;
    const width=compact?1.22:2.42;
    this.mesh=new T.Mesh(new T.PlaneGeometry(width,width*this.canvas.height/W),new T.MeshBasicMaterial({map:this.texture,toneMapped:false}));
    this.mesh.name=compact?'hangar-wayfinding':'mission-bay-dispatch';
    this.snapshot=null;this.imageUrl='';this.image=null;this.dirty=true;
    this.uploads={full:0,partial:0,partialPixels:0};
    this.portraitImages=new Map();this.buttonIcons=[];
  }
  portraitTiles(paths,x,y,size){
    const gap=8;
    for(const [i,path] of paths.entries()){
      if(!this.portraitImages.has(path)){
        const img=new Image();
        img.onload=()=>{this.dirty=true;};
        this.portraitImages.set(path,img);img.src=path;
      }
      const img=this.portraitImages.get(path);
      if(img.complete&&img.naturalWidth)crop(this.ctx,img,x+i*(size+gap),y,size,size);
    }
    return paths.length*(size+gap);
  }
  setImage(url){
    if(this.imageUrl===url)return;
    if(this.image)this.image.onload=this.image.onerror=null;
    this.imageUrl=url;this.image=null;
    if(!url)return;
    const img=this.image=new Image();img.decoding='async';
    img.onload=()=>{if(this.image===img)this.dirty=true;};
    img.onerror=()=>{if(this.image===img){this.image=null;this.dirty=true;}};
    img.src=url;
  }
  actionAt(u,v){
    const x=u*this.canvas.width,y=(1-v)*this.visibleHeight;
    for(const r of this.regions)if(x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h)return r.action;
    return '';
  }
  focusColor(action){
    if(action===this.left&&action===this.right)return '#f3f6db';
    return action===this.left?'#a7e7e1':'#f4dcae';
  }
  paintButtonIcons(p){
    if(!this.buttonIcons.length){
      if(this.iconMesh)this.iconMesh.visible=false;
      return;
    }
    const key=p.interactionDevice+'/'+Math.floor(p.interactionTime*(p.interactionReduced?0:18))+'/'+
      this.buttonIcons.map(icon=>icon.hint.action).join('/');
    if(!this.iconMesh){
      this.iconPaper=boardPaper(200,54,true);
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(24),3).setUsage(T.DynamicDrawUsage));
      geometry.setAttribute('uv',new T.Float32BufferAttribute([0,1,0,0,.5,1,.5,0,.5,1,.5,0,1,1,1,0],2));
      geometry.setIndex([0,1,2,1,3,2,4,5,6,5,7,6]);
      this.iconMesh=new T.Mesh(geometry,new T.MeshBasicMaterial({map:this.iconPaper.texture,toneMapped:false,
        transparent:true,depthWrite:false,depthTest:this.mesh.material.depthTest}));
      this.iconMesh.name='mission-board-buttons';this.iconMesh.frustumCulled=false;
      this.iconMesh.renderOrder=this.mesh.renderOrder+1;this.mesh.add(this.iconMesh);
    }
    this.iconMesh.visible=true;
    const {geometry}=this.iconMesh,{position}=geometry.attributes;
    const {width,height}=this.mesh.geometry.parameters;
    if(this.iconLayout!==this.buttonIcons){
      this.iconLayout=this.buttonIcons;
      this.buttonIcons.forEach(({x,y},i)=>{
        for(let n=0;n<4;n++){
          const px=x+(n>=2?100:0),py=y+(n%2?54:0);
          position.setXYZ(i*4+n,(px/W-.5)*width,(.5-py/(H*this.contentScale))*height,.003);
        }
      });
      position.needsUpdate=true;geometry.setDrawRange(0,this.buttonIcons.length*6);
    }
    if(key===this.iconKey)return;
    this.iconKey=key;
    const c=this.iconPaper.ctx;c.clearRect(0,0,200,54);
    this.buttonIcons.forEach(({hint},i)=>drawInteractionIcon(c,hint,i*100,0,1,p.interactionTime,p.interactionReduced,false));
    this.iconPaper.texture.needsUpdate=true;
  }
  drawButtons(items,y,h,accent,pad=margin,prompt){
    const ctx=this.ctx,gap=12,room=W-2*pad-(items.length-1)*gap,even=room/items.length,most=this.compact?53:38;
    const cells=items.map(({action,label})=>{
      const hint=prompt&&['confirm','back'].includes(action)&&interactionIcon({action},prompt.interactionDevice);
      const iconWidth=hint&&hint.device!=='touch'?100:0;
      return {action,label,hint,iconWidth,w:even,lines:[label],size:fit(ctx,label,most,25,even-18-iconWidth,680)};
    });
    // A row that would crush its longest label gives each button the room its own words need, all in one size, and
    // breaks the long ones in two before the letters get small.
    if(cells.some(c=>c.size<31)){
      const spare=(size,two)=>{
        ctx.font='680 '+size+'px '+type;let sum=0;
        for(const c of cells){
          c.size=size;c.lines=two&&ctx.measureText(c.label).width>size*5?halves(ctx,c.label):[c.label];
          c.w=18+c.iconWidth+Math.max(...c.lines.map(t=>ctx.measureText(t).width));sum+=c.w;
        }
        return (room-sum)/cells.length;
      };
      let size=most,left=-1;
      while(size>=31&&(left=spare(size,false))<0)size--;
      if(left<0){size=Math.min(most,Math.floor(h/2.65));while((left=spare(size,true))<0&&size>22)size--;}
      for(const c of cells)c.w+=left;
    }
    let x=pad;
    for(const {action,hint,iconWidth,w,lines,size} of cells){
      const over=action===this.left||action===this.right,primary=action==='confirm';
      this.regions.push({action,x,y:y/this.contentScale,w,h:h/this.contentScale});
      ctx.fillStyle=over?this.focusColor(action):primary?'#285956':'#203a42';ctx.fillRect(x,y,w,h);
      ctx.fillStyle=over?'#ecf3e9':primary?accent:'#67858a';ctx.fillRect(x,y+h-4,w,4);
      if(iconWidth)this.buttonIcons.push({x:x+9,y:y+(h-54)/2,hint});
      if(hint?.device==='touch'){ctx.strokeStyle='#F59E0B';ctx.lineWidth=3;ctx.strokeRect(x+3,y+3,w-6,h-6);}
      ctx.font='680 '+size+'px '+type;ctx.textAlign='center';ctx.fillStyle=over?'#0a2830':'#edf6f3';
      const lead=size*1.14;
      lines.forEach((line,i)=>ctx.fillText(line,x+(w+iconWidth)*.5,y+(h-size-lead*(lines.length-1))*.44+lead*i,w-14-iconWidth));
      ctx.textAlign='left';x+=w+gap;
    }
  }
  drawHangar(p,left,right){
    const c=this.ctx,pad=43,inner=W-pad*2,edge=W-pad,accent='#f5a35b',ink='#edf5f1',muted='#b6ced0';
    const line=(value,x,y,size=ravenCopy,color=ink,weight=600,width=inner)=>{
      c.font=weight+' '+size+'px '+type;c.fillStyle=color;
      c.fillText(ellipsis(c,text(value),width),x,y);
    };
    const align=(side,draw)=>{c.textAlign=side;draw();c.textAlign='left';};
    const copy=(value,x,y,width,limit,color=muted)=>{
      c.font='550 '+ravenCopy+'px '+type;
      const lines=wrap(c,value,width);
      for(const [i,part] of lines.slice(0,limit).entries()){
        const last=i===limit-1&&lines.length>limit;
        line(last?part+'…':part,x,y+i*70,ravenCopy,color,550,width);
      }
      return Math.min(limit,lines.length)*70;
    };
    const hit=(action,x,y,w,h)=>this.regions.push({action,x,y,w,h});
    const hovered=p.point?'':right||left;
    const selected=r=>r.selected||r.action&&r.action===hovered||!p.point&&!hovered&&text(r.label).startsWith('❯');
    const slab=(x,y,w,h,active,primary=false)=>{
      c.fillStyle=primary?(active?'#de9457':'#b67949'):active?'#29434a':'#162a33';c.fillRect(x,y,w,h);
      if(active){
        c.lineWidth=3.5;c.strokeStyle=accent;c.strokeRect(x+1.75,y+1.75,w-3.5,h-3.5);
        c.fillStyle=accent;c.fillRect(x,y,10,h);
      }
    };
    c.fillStyle='#0b181f';c.fillRect(0,0,W,this.canvas.height);
    // A controls guide card gives the whole heading area to the guide (its type meets the
    // headset size guard); the buttons and the input legend below keep their places.
    const guided=!!p.guide;
    if(!guided)line('RAVEN-00 / LEGACY-DUMP',pad,16,65,muted,700,inner*.69);
    if(!guided)align('right',()=>line(p.credits,edge-(p.extra?93:0),18,58,ink,700,inner*.30));
    if(p.extra){
      const x=edge-78;slab(x,17,78,70,selected(p.extra)||p.cursor===p.lines.length);
      align('center',()=>line('⚙',x+39,20,56));hit(p.extra.action,x,17,78,70);
    }
    if(!guided&&Number.isFinite(p.ravenProgress)&&!p.wideHeading){
      const x=W*.44,y=125,total='B '+p.ravenB,next='다음 강화 '+p.ravenProgress+'/100';
      c.font='600 59px '+type;
      const labelWidth=c.measureText(next).width,bar=edge-labelWidth-84;
      line(total,x,98,58,ink,700,bar-x-12);
      c.fillStyle='#2a3a44';c.fillRect(bar,y,72,9);
      c.fillStyle=accent;c.fillRect(bar,y,72*p.ravenProgress/100,9);
      align('right',()=>line(next,edge,98,59,muted,600,labelWidth+1));
    }
    const hasKicker=!!p.kicker,header=guided?16:hasKicker?217:166;
    if(!guided){
      line(p.title,pad,86,71,ink,750,p.wideHeading?inner:inner*.45);
      if(hasKicker)line(p.kicker,pad,153,60,muted,600);
      c.fillStyle=accent;c.beginPath();c.moveTo(pad,header-7);c.lineTo(pad+110,header-7);c.lineTo(pad+122,header);c.lineTo(pad,header);c.fill();
      c.fillStyle='#54737a';c.fillRect(pad+122,header-1,inner-122,1);
    }
    const hub=p.screen==='dock',rows=p.lines??[];
    let y=header+12;
    if(hub&&p.workshop){
      const control={action:'hangar-travel',label:'이동 지점'};
      const x=edge-250;
      line('왼손 메뉴 · 닫기',pad,y+12,54,muted);
      slab(x,y,250,76,right===control.action||left===control.action);
      line(control.label,x+16,y+7,51,accent);
      hit(control.action,x,y,250,76);y+=84;
    }
    if(p.status||p.reason){
      line([p.status,p.reason].filter(Boolean).join(' · '),pad,y,ravenCopy,accent);y+=74;
    }
    if(guided){
      // The hangar walking note is the guide's own 격납고 page here.
      const room=ravenHeight-y-ravenFooter-ravenLegend-10;
      y+=Math.ceil(p.guide.paint(c,pad,y,inner,room,hit).used)+10;
    }else if(p.message&&!rows.length){
      const portraits=p.portraits??[],picture=p.screen==='brief'&&this.image?.complete&&this.image.naturalWidth;
      const artWidth=portraits.length?inner*.36:picture?inner*.36:0;
      if(portraits.length)this.portraitTiles(portraits,edge-artWidth,y,Math.min(245,artWidth/portraits.length-8));
      else if(picture)crop(c,this.image,edge-artWidth,y,artWidth,245);
      const h=copy(p.message,pad,y,artWidth?inner*.60:inner,p.screen==='archive'?9:5,ink);
      y+=Math.max(h,artWidth?245:0)+9;
    }
    for(const r of p.facts??[]){
      line(r.label,pad,y,ravenCopy,muted,600,inner*.44);
      align('right',()=>line(r.value,edge,y,ravenCopy,ink,600,inner*.53));y+=68;
    }
    if(p.unlocks?.length){
      line('해금',pad,y,ravenCopy,muted);y+=copy(p.unlocks.join(' · '),pad+188,y,inner-188,2,ink);
    }
    for(const r of rows){
      const name=text(r.label).replace(/^❯\s*/,''),value=text(r.value);
      const pitch=hub||r.detail?146:ravenRow;
      const x=pad+20,base=y+5;
      slab(pad,y,inner,pitch-4,selected(r));
      if(r.action)hit(r.action,pad,y,inner,pitch-4);
      if(r.swatch){c.fillStyle=r.swatch;c.fillRect(x,base+13,45,45);}
      c.font='600 '+ravenCopy+'px '+type;
      const reserved=Math.min(inner*.52,c.measureText(value).width+(r.control?213:0));
      const portraitWidth=r.portraits?.length?this.portraitTiles(r.portraits,x,y+11,58):0;
      const nameX=x+(r.swatch?60:0)+portraitWidth,nameWidth=(hub?inner-48:inner-reserved-70)-(nameX-x);
      line(name,nameX,base,70,r.disabled?muted:ink,700,nameWidth);
      if(hub||r.detail)line(hub?value:r.detail,x,base+70,ravenCopy,muted);
      if(!hub)align('right',()=>{
          const right=edge-19;
          if(r.control){
            line(r.control,right,base+6,ravenCopy,ink,700,inner*.15);
            line(value,right-213,base+6,ravenCopy,muted,600,inner*.36);
          }else line(value,right,base+6,ravenCopy,muted,600,inner*.50);
        });
      y+=pitch;
    }
    if(p.more){align('right',()=>line('▼ 더 있음',edge,y,56,muted));y+=ravenMore;}
    const buttons=p.buttons??[],gap=13,width=Math.min(294,(inner-gap*(buttons.length-1))/Math.max(1,buttons.length));
    if(buttons.length){
      y+=8;
      for(const [i,b] of buttons.entries()){
        const x=edge-(buttons.length-i)*(width+gap)+gap,active=selected(b),primary=b.action==='confirm'&&!b.disabled;
        slab(x,y,width,76,active,primary);
        // Shrink a long label to fit its button before falling back to an ellipsis.
        const size=fit(c,text(b.label),ravenCopy,48,width-20,700);
        align('center',()=>line(b.label,x+width/2,y+8+(ravenCopy-size)/2,size,b.disabled?muted:primary?'#132329':ink,700,width-20));
        hit(b.action,x,y,width,76);
      }
      y+=ravenFooter-8;
    }
    c.fillStyle='#3c565e';c.fillRect(pad,y,inner,2);
    const legend=['confirm','back','move'];
    legend.forEach((action,i)=>{
      const x=pad+i*inner/3,spec=interactionIcon({action,hangar:true},'xr');
      drawInteractionIcon(c,spec,x,y+2,3.82,0,true,false);
      line(spec.label,x+261,y+68,67,muted,650,inner/3-261);
    });
    this.visibleHeight=y+ravenLegend;
    this.contentScale=this.visibleHeight/this.canvas.height;
    this.texture.repeat.y=this.contentScale;
    this.texture.offset.y=1-this.contentScale;
    c.lineWidth=3;c.strokeStyle='#7fabb0';c.beginPath();
    for(const x of [15,W-15])for(const yy of [15,this.visibleHeight-15]){
      c.moveTo(x+(x<W/2?27:-27),yy);c.lineTo(x,yy);c.lineTo(x,yy+(yy<this.visibleHeight/2?18:-18));
    }
    c.stroke();this.texture.needsUpdate=true;
  }
  drawEquipment(p,left,right){
    const c=this.ctx,e=p.equipment,{width,height}=partBoard;
    const pad=35,header=76,body=113,footer=1154,rule='#3c565e';
    const hit=(action,x,y,w,h)=>this.regions.push({action,x,y,w,h});
    const title=(value,x,y,size=40,color='#edf5f1')=>{
      c.font='700 '+size+'px '+type;c.fillStyle=color;c.fillText(value,x,y);
    };
    c.fillStyle='#0b181f';c.fillRect(0,0,width,height);
    title(p.title,pad,17,50);
    if(e.note)title(e.note,415,22,36,'#b6ced0');
    c.textAlign='right';
    title(p.credits,width-pad,21,48);
    c.textAlign='left';
    c.fillStyle='#f5a35b';
    c.beginPath();c.moveTo(pad,header-6);c.lineTo(pad+125,header-6);c.lineTo(pad+137,header);c.lineTo(pad,header);c.fill();
    c.fillStyle=rule;c.fillRect(pad+137,header-1,width-2*pad-137,1);
    for(const x of [503,967])c.fillRect(x,body-9,1,footer-body);
    const columns=[
      {x:pad,y:body,w:451,h:1030},{x:521,y:body,w:429,h:1030},{x:989,y:body,w:975,h:1030}
    ];
    const hover=[left,right];
    drawEquipmentList(c,'부위',e.slotRows,e.slotPager,columns[0],hover,hit);
    if(e.column)drawEquipmentList(c,e.slotLabel,e.listRows,e.listPager,columns[1],hover,hit);
    drawEquipmentDetail(c,e.detail,columns[2],hover,hit);
    c.fillStyle=rule;c.fillRect(pad,footer,width-2*pad,1);
    c.fillStyle=hover.includes('back')?'#29434a':'#162a33';c.fillRect(pad,footer+13,129,58);
    if(hover.includes('back')){
      c.strokeStyle='#f5a35b';c.lineWidth=2;c.strokeRect(pad+1,footer+14,127,56);c.fillStyle='#f5a35b';c.fillRect(pad,footer+13,7,58);
    }
    title('뒤로',pad+15,footer+20,34);hit('back',pad,footer+13,129,58);
    for(const [i,action] of ['move','confirm','back'].entries()){
      const x=246+i*365,spec=interactionIcon({action,hangar:true,axes:true},'xr');
      drawInteractionIcon(c,spec,x,footer+1,1.52,0,true,false);
      title(spec.label,x+127,footer+17,43,'#b6ced0');
    }
    c.lineWidth=2;c.strokeStyle='#8eaaad';c.beginPath();
    for(const x of [13,width-13])for(const y of [13,height-13]){
      c.moveTo(x+(x<width/2?30:-30),y);c.lineTo(x,y);c.lineTo(x,y+(y<height/2?20:-20));
    }
    c.stroke();
    this.visibleHeight=height;this.contentScale=height/ravenHeight;
    this.texture.repeat.y=1;this.texture.offset.y=0;this.texture.needsUpdate=true;
  }
  update(p,left='',right=''){
    const rows=p.lines??[];
    // XR-TRANSITION: a board fading out keeps its last painting (no repaint or upload on a frame still seen).
    if(surfaceHold.active&&this.snapshot)return;
    this.setImage(text(p.radio?.image??p.image));
    if(!this.dirty&&this.snapshot===p&&this.left===left&&this.right===right&&this.device===p.interactionDevice){
      this.paintButtonIcons(p);return;
    }
    // A settlement count-up tick changes only the rolling values, new banners and the grade stamp. The canvas is
    // repainted exactly as before, but only those rectangles go to the GPU (flush); anything else uploads the board.
    const key=p.settlement?.reveal?boardKey(p):null;
    const tick=key&&key===this.lastKey&&!this.dirty&&this.left===left&&this.right===right&&
      this.device===p.interactionDevice?settlementTick(this.snapshot?.settlement,p.settlement):null;
    this.lastKey=key;
    this.device=p.interactionDevice;this.buttonIcons=[];this.paintButtonIcons(p);
    this.snapshot=p;this.left=left;this.right=right;this.regions.length=0;this.dirty=false;
    const paper=p.equipment&&(!p.console||p.direct)?this.equipmentPaper:this.standardPaper;
    if(paper&&this.canvas!==paper.canvas){
      Object.assign(this,paper);
      this.mesh.material.map=this.texture;
    }
    const ctx=this.ctx;
    ctx.textBaseline='top';ctx.textAlign='left';
    if(p.equipment){this.drawEquipment(p,left,right);return;}
    if(p.hangar){this.drawHangar(p,left,right);return;}
    const frameColor=typeof p.accent==='number'?'#'+p.accent.toString(16).padStart(6,'0'):(p.accent||'#9ee9de');
    const accent=Number.isFinite(p.ravenProgress)?'#f5a35b':p.outcome==='lost'?'#ffc095':frameColor;
    ctx.textBaseline='top';ctx.textAlign='left';ctx.fillStyle='#0b1820';ctx.fillRect(0,0,W,H);
    if(this.compact){
      ctx.fillStyle='#acd8d0';fit(ctx,p.message,38,30,W-75,600);ctx.fillText(p.message,35,19);
      progress(ctx,p.ravenProgress,25);
      this.drawButtons(p.buttons,78,140,accent,23);this.texture.needsUpdate=true;return;
    }
    if(p.screen==='radio-home'){
      const x=325,width=W-x-margin,voice=37;
      ctx.font='550 '+voice+'px '+type;
      const lines=wrap(ctx,p.message,width);
      const height=Math.max(255,162+lines.length*49);
      this.contentScale=height/H;
      ctx.save();ctx.scale(1,1/this.contentScale);
      ctx.fillStyle=accent;ctx.fillRect(0,0,8,height);
      if(this.image?.complete&&this.image.naturalWidth)crop(ctx,this.image,24,23,270,height-46);
      ctx.fillStyle='#bed0d4';ctx.font='600 26px '+type;ctx.fillText(p.kicker,x,21);
      ctx.fillStyle='#f4d2b1';ctx.font='700 46px '+type;ctx.fillText(p.title,x,59);
      ctx.fillStyle='#e7efed';ctx.font='550 '+voice+'px '+type;
      lines.forEach((line,i)=>ctx.fillText(line,x,127+i*49));
      progress(ctx,p.ravenProgress,40);
      ctx.restore();this.texture.needsUpdate=true;return;
    }
    const message=text(p.message),short=p.prose||p.compactRows;
    const headerHeight=p.settlement?180:p.contractList?119:short?174:239,messageY=headerHeight+24;
    ctx.font=(p.prose?'550 39px ':'550 33px ')+type;
    const messageLines=message?wrap(ctx,message,W-2*margin).length:0;
    const height=short?Math.min(H,messageY+Math.max(1,messageLines)*(p.prose?51:44)+rows.length*76+117):H;
    this.contentScale=height/H;
    ctx.save();ctx.scale(1,1/this.contentScale);
    const glass=Number.isFinite(p.ravenProgress)&&['operations','service','result'].includes(p.screen);
    if(!glass){
      const header=ctx.createLinearGradient(0,0,W,headerHeight);
      header.addColorStop(0,'#142d36');header.addColorStop(.62,'#203b42');header.addColorStop(1,'#50636a');
      ctx.fillStyle=header;ctx.fillRect(0,0,W,headerHeight);
    }
    const separateArt=p.screen==='brief'&&!!p.interactionDevice&&!!p.image;
    if(separateArt&&this.image?.complete&&this.image.naturalWidth){
      const image=this.image,aw=W*.40,ah=headerHeight-36,scale=Math.min(aw/image.naturalWidth,ah/image.naturalHeight);
      const w=image.naturalWidth*scale,h=image.naturalHeight*scale;
      ctx.drawImage(image,W-margin-aw+(aw-w)/2,18+(ah-h)/2,w,h);
    }else if(this.image?.complete&&this.image.naturalWidth){
      const artHeight=p.settlement?headerHeight:239;
      crop(ctx,this.image,W*.50,0,W*.50,artHeight);
      const fade=ctx.createLinearGradient(W*.49,0,W,0);
      fade.addColorStop(0,'#213b43');fade.addColorStop(.31,'rgba(32,54,61,.82)');fade.addColorStop(1,'rgba(13,28,35,.10)');
      ctx.fillStyle=fade;ctx.fillRect(W*.49,0,W*.51,artHeight);
    }
    if(glass){
      const y=headerHeight-8;
      ctx.fillStyle=accent;ctx.beginPath();ctx.moveTo(margin,y);ctx.lineTo(160,y);ctx.lineTo(170,y+7);ctx.lineTo(margin,y+7);ctx.fill();
      ctx.fillStyle='#66858b';ctx.fillRect(170,y+6,W-margin-170,1);
      ctx.lineWidth=2;ctx.strokeStyle='#91b7bc';ctx.beginPath();
      for(const x of [14,W-14])for(const y of [14,height-14]){
        ctx.moveTo(x+(x<W/2?24:-24),y);ctx.lineTo(x,y);ctx.lineTo(x,y+(y<height/2?18:-18));
      }
      ctx.stroke();
    }else{
      ctx.fillStyle=accent;ctx.fillRect(0,0,8,headerHeight);
    }
    ctx.fillStyle='#b7d3d6';fit(ctx,text(p.kicker),31,25,W-2*margin,650,mono);ctx.fillText(text(p.kicker),margin,p.contractList?13:35);
    const title=text(p.title)||'정비 격납고';
    if(separateArt)paragraph(ctx,title,margin,92,W*.50,54,2,'#f1f6f4',750);
    else{
      fit(ctx,title,p.contractList?52:76,36,W*.85,750);
      ctx.fillStyle='#f1f6f4';ctx.fillText(title,margin,p.contractList?52:96);
    }
    if(p.screen!=='diagnostics')progress(ctx,p.ravenProgress,p.contractList?34:52);
    if(Number.isFinite(p.progress)&&!Number.isFinite(p.ravenProgress)){
      const w=210,x=W-margin-w;
      ctx.fillStyle='#354c54';ctx.fillRect(x,205,w,8);
      ctx.fillStyle=accent;ctx.fillRect(x,205,w*Math.max(0,Math.min(1,p.progress)),8);
    }
    const messageHeight=message?paragraph(ctx,message,margin,messageY,W-2*margin,p.prose?39:33,p.prose?8:p.screen==='brief'&&rows.length<=2?5:3,'#d6e4e3'):0;
    const top=p.contractList?143:short?messageY+messageHeight+10:messageHeight?Math.max(337,messageY+messageHeight+29):279;
    const bottom=height-108;
    const list=['menu','settings','diagnostics','specs','service','operations','fleet'].includes(p.screen);
    const count=rows.length,columns=!list&&count>2?2:1,rowCount=Math.max(1,Math.ceil(count/columns));
    const width=(W-2*margin-(columns-1)*50)/columns,pitch=(bottom-top)/(p.contractList?7:rowCount);
    if(p.settlement){
      const {payout,review,combat,reveal,grade,stamp,banners,ratings}=p.settlement;
      const notes=review.filter(row=>!['평가','해금','획득 크레딧'].includes(row.label));
      const meters=(ratings??[]).map(({label,value})=>({label,value:Math.round(value*100)+'%',meter:value}));
      const bannerRows=(banners??[]).map(value=>({label:'',value,banner:true}));
      const entries=reveal?[p.reportDetail?[...notes,...combat]:[...notes,...meters],[...payout,...bannerRows]]:
        [p.reportDetail?[...payout,...combat]:payout,review];
      const gap=46,wide=(W-2*margin-gap)/2;
      const y=messageY+messageHeight+(reveal?12:17),heading=36;
      const geometry=this.settlementGeometry={values:[],banners:[],grade:null};
      const box=(x0,y0,w,h)=>{const top=Math.floor(y0/this.contentScale)-2,bottom=Math.ceil((y0+h)/this.contentScale)+2;
        return [Math.max(0,Math.floor(x0)-2),Math.max(0,top),Math.ceil(w)+4,bottom-Math.max(0,top)];};
      const rowHeight=Math.min(56,(bottom-y-heading)/Math.max(payout.length,review.length,entries[0].length));
      ctx.fillStyle='#46646d';ctx.fillRect(W/2,y,1,bottom-y);
      entries.forEach((group,col)=>{
        const x=margin+col*(wide+gap);
        ctx.font='700 30px '+type;ctx.fillStyle='#b7d3d6';ctx.fillText(col===0&&p.settlement.trace?'피격 기록':col===Number(reveal)?'보수 내역':'작전 기록',x,y);
        if(reveal&&!col)geometry.grade=box(x+wide-48,y-18,48+gap,72);
        if(reveal&&!col&&grade){
          ctx.save();ctx.globalAlpha=stamp??1;ctx.fillStyle='#ffc17a';ctx.font='750 47px '+mono;
          ctx.fillText(grade,x+wide-42,y-13);ctx.restore();
        }
        const pitch=reveal?Math.min(rowHeight,(bottom-y-heading)/Math.max(entries[0].length,payout.length+4)):rowHeight;
        const lineScale=reveal?Math.min(1,pitch/36):1;
        if(reveal&&col===1)for(let i=payout.length;i<payout.length+4;i++)geometry.banners[i-payout.length]=box(x,y+heading+i*pitch,wide,pitch);
        group.forEach(({label,value,banner,meter},i)=>{
          const rowY=y+heading+i*pitch,featured=label==='평가'||label==='획득 크레딧';
          if(reveal&&col===1&&!banner)geometry.values[i]=box(x,rowY,wide,pitch);
          if(banner){
            ctx.fillStyle='#223e42';ctx.fillRect(x,rowY,wide,pitch-2);ctx.fillStyle='#83e5d8';ctx.fillRect(x,rowY,4,pitch-2);
            fit(ctx,value,27*lineScale,19*lineScale,wide-20,700);ctx.fillStyle='#b8e6db';ctx.fillText(value,x+11,rowY+4);
            return;
          }
          ctx.fillStyle=featured?'#5b452f':'#2f4953';ctx.fillRect(x,rowY,wide,featured?2:1);
          if(featured){ctx.fillStyle='#211f1d';ctx.fillRect(x,rowY+2,wide,pitch-3);}
          const labelSize=label==='해금'?wide*.16:p.settlement.trace&&col===1?wide*.27:wide*.46;
          // A long name may use whatever the figure beside it leaves free.
          ctx.font='700 '+(featured?32:29)+'px '+type;
          const nameRoom=reveal?labelSize:Math.max(labelSize,wide-ctx.measureText(value).width-34);
          fit(ctx,label,27*lineScale,20*lineScale,nameRoom,620);ctx.fillStyle=featured?'#ffc490':'#aec6c9';ctx.fillText(label,x+7,rowY+8*lineScale);
          if(meter!=null){
            ctx.fillStyle='#38525a';ctx.fillRect(x+wide*.48,rowY+15,wide*.32,4);
            ctx.fillStyle='#83e5d8';ctx.fillRect(x+wide*.48,rowY+15,wide*.32*meter,4);
          }
          const size=fit(ctx,value,(featured?32:29)*lineScale,18*lineScale,wide-labelSize-18,700);
          ctx.fillStyle=featured||value.startsWith('−')?'#ffe3ac':'#f1f4f0';ctx.textAlign='right';
          // Advice is a sentence: in two lines it stays as large as its label.
          let pair=null;if(size<23&&!reveal&&pitch>=50){ctx.font='700 23px '+type;pair=halves(ctx,value,wide-labelSize-18);}
          (pair??[value]).forEach((line,i)=>ctx.fillText(line,x+wide-7,rowY+(pair?3+26*i:6*lineScale),wide-labelSize-18));ctx.textAlign='left';
        });
      });
    }else rows.forEach((r,i)=>{
      const row=Math.floor(i/columns),col=i%columns,x=margin+col*(width+50),y=top+pitch*row;
      const reward=p.screen==='result'&&text(r.label).includes('획득 크레딧');
      ctx.fillStyle=reward?'#987849':'#385158';ctx.fillRect(x,y,width,2);
      const label=text(r.label),value=text(r.value);
      if(list){
        const over=r.action&&(r.action===left||r.action===right),selected=!r.disabled&&(over||(!left&&!right&&label.startsWith('❯'))),name=label.replace(/^❯\s*/,'');
        const cx=x+25,cy=y+pitch*.28;
        if(r.action&&!r.disabled)this.regions.push({action:r.action,x,y:(y+2)/this.contentScale,w:width,h:(pitch-5)/this.contentScale});
        if(selected){
          ctx.fillStyle=over?'#335951':'#213b43';ctx.fillRect(x,y+2,width,pitch-5);
          ctx.fillStyle=over?this.focusColor(r.action):accent;ctx.fillRect(x,y+2,6,pitch-5);
        }
        if(p.contractList){
          const stateWidth=width*.38;
          ctx.font='650 36px '+type;ctx.fillStyle=r.disabled?'#a2b5b9':'#f2f7f2';
          ctx.fillText(ellipsis(ctx,name,width-stateWidth-45),cx,cy);
          ctx.font='600 33px '+type;ctx.fillStyle=r.disabled?'#91a5aa':'#d1dfe0';
          ctx.textAlign='right';ctx.fillText(ellipsis(ctx,value,stateWidth-24),x+width-14,cy);
          ctx.textAlign='left';
          return;
        }
        const labelFraction=p.labelFraction??(p.screen==='operations'?.16:.40);
        if(name){
          fit(ctx,name,36,25,p.labelFraction?width*labelFraction-40:width*.30,600);ctx.fillStyle=selected?'#f2f7f2':'#9ebac0';ctx.fillText(name,cx,cy);
        }
        const vx=name?x+width*labelFraction:cx,available=x+width-vx-14;
        fit(ctx,value,39,25,available,650);ctx.fillStyle=r.disabled?'#9aafb1':selected?'#ffffff':'#e3eeee';
        if(ctx.measureText(value).width<=available)ctx.fillText(value,vx,cy);
        else paragraph(ctx,value,vx,cy,available,27,2,ctx.fillStyle,650);
        return;
      }
      fit(ctx,label,Math.min(28,Math.floor(pitch*.27)),21,width-8,550);ctx.fillStyle=reward?'#ffcc87':'#94b5ba';ctx.fillText(label,x,y+10);
      const max=Math.min(46,Math.floor(pitch*.43)),min=Math.min(25,max);
      fit(ctx,value,max,min,width-8,700);ctx.fillStyle=reward?'#ffe3ac':'#f1f4f0';
      if(ctx.measureText(value).width<=width-8)ctx.fillText(value,x,y+pitch*.41);
      else paragraph(ctx,value,x,y+pitch*.36,width-8,min,2,ctx.fillStyle,650);
    });
    if(p.buttons?.length){
      this.drawButtons(p.buttons,height-(p.inputReadout?114:92),77,accent,margin,p.interactionDevice?p:null);
      this.paintButtonIcons(p);
    }
    else if(!p.inputReadout)paragraph(ctx,p.footer,margin,height-67,W-2*margin,30,2,'#d2e5e4',600);
    if(p.inputReadout)paragraph(ctx,p.inputReadout,margin,height-15,W-2*margin,20,1,'#d2e5e4',600);
    ctx.restore();
    const geometry=this.settlementGeometry;
    if(tick&&geometry){
      const rects=[...tick.values.map(i=>geometry.values[i]),...tick.banners.map(i=>geometry.banners[i]),...(tick.grade?[geometry.grade]:[])];
      if(rects.every(Boolean)){(this.pendingRects??=[]).push(...rects);return;}
    }
    this.pendingRects=null;this.uploads.full++;
    this.texture.needsUpdate=true;
  }
  // Upload the rectangles a settlement tick changed into the board texture (same pixel store as a full upload).
  flush(renderer){
    const rects=this.pendingRects;this.pendingRects=null;
    if(!rects?.length)return;
    const texture=this.texture,props=renderer.properties.get(texture),gl=renderer.getContext();
    if(!props.__webglTexture||props.__version!==texture.version){texture.needsUpdate=true;this.uploads.full++;return;}
    const canvas=this.canvas,height=canvas.height;
    // One box for the value column (values and new banners), one for the grade stamp.
    const boxes=[];
    for(const [x,y,w,h] of rects){
      const x0=Math.max(0,x),y0=Math.max(0,y),x1=Math.min(canvas.width,x+w),y1=Math.min(height,y+h);
      if(x1<=x0||y1<=y0)continue;
      const near=boxes.find(b=>x0<=b[2]+8&&b[0]<=x1+8&&y0<=b[3]+8&&b[1]<=y1+8);
      if(near){near[0]=Math.min(near[0],x0);near[1]=Math.min(near[1],y0);near[2]=Math.max(near[2],x1);near[3]=Math.max(near[3],y1);}
      else boxes.push([x0,y0,x1,y1]);
    }
    const scratch=this.scratch??=document.createElement('canvas'),sctx=this.scratchContext??=scratch.getContext('2d',{alpha:false});
    const state=renderer.state;
    state.bindTexture(gl.TEXTURE_2D,props.__webglTexture);
    const working=ColorManagement.getPrimaries(ColorManagement.workingColorSpace);
    const primaries=texture.colorSpace===NoColorSpace?null:ColorManagement.getPrimaries(texture.colorSpace);
    state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,texture.flipY);
    state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,texture.premultiplyAlpha);
    state.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,texture.colorSpace===NoColorSpace||working===primaries?gl.NONE:gl.BROWSER_DEFAULT_WEBGL);
    state.pixelStorei(gl.UNPACK_ALIGNMENT,texture.unpackAlignment);
    for(const [x0,y0,x1,y1] of boxes){
      const w=x1-x0,h=y1-y0;
      if(scratch.width!==w||scratch.height!==h){scratch.width=w;scratch.height=h;}
      sctx.drawImage(canvas,x0,y0,w,h,0,0,w,h);
      // With flipY the canvas top row is the texture's last row.
      gl.texSubImage2D(gl.TEXTURE_2D,0,x0,texture.flipY?height-y1:y0,gl.RGBA,gl.UNSIGNED_BYTE,scratch);
      this.uploads.partial++;this.uploads.partialPixels+=w*h;
    }
  }
  dispose(){
    if(this.image)this.image.onload=this.image.onerror=null;
    if(this.iconMesh){
      this.iconMesh.removeFromParent();this.iconMesh.geometry.dispose();this.iconMesh.material.dispose();this.iconPaper.texture.dispose();
    }
    this.image=null;this.standardPaper.texture.dispose();this.equipmentPaper?.texture.dispose();this.mesh.geometry.dispose();this.mesh.material.dispose();
  }
}
