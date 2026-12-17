import * as T from 'three';
import {HangarSurface} from './hangar-pointer.mjs';
import {drawInteractionIcon,interactionIcon} from '../ui/interaction-icon.mjs';

const width=760,height=636,pad=22,inner=width-2*pad;
const amber='#ffb164',ink='#eef0e8',dim='#aab9bc',rule='#374951';
const type='"Malgun Gothic","Noto Sans KR",sans-serif';
const paper='#101b22';
const go=(action,label)=>({action,label});
const number=new Intl.NumberFormat('ko-KR',{maximumFractionDigits:2});

export class WorkshopBoard{
  constructor(id,wide=.76){
    this.canvas=document.createElement('canvas');this.canvas.width=width;this.canvas.height=height;
    this.ctx=this.canvas.getContext('2d',{alpha:false});
    this.texture=new T.CanvasTexture(this.canvas);this.texture.colorSpace=T.SRGBColorSpace;
    this.mesh=new T.Mesh(new T.PlaneGeometry(wide,wide*height/width),new T.MeshBasicMaterial({map:this.texture,toneMapped:false}));
    this.mesh.name='console-'+id;
    this.regions=[];this.images=new Map();
    this.surface=new HangarSurface(this.mesh,wide,wide*height/width,(u,v)=>this.actionAt(u,v));
    this.surface.scroll=(direction,action)=>this.scroll(direction,action);
  }
  actionAt(u,v){
    const x=u*width,y=(1-v)*height;
    return this.regions.find(r=>x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h)?.action??'';
  }
  scroll(direction,action){
    const actions=this.regions.map(r=>r.action);
    const suffix=direction>0?'/next':'/prev';
    const prefix=this.role==='list'||!this.card?.equipment?.detail?(this.card?.equipment?.column?'parts':'slots'):'stats';
    const candidate=this.card?.equipment?prefix+suffix:suffix.slice(1);
    if(action==='back')return '';
    if(this.canScroll(direction))return direction>0?'scroll/next':'scroll/prev';
    return actions.includes(candidate)?candidate:'';
  }
  canScroll(dir){return dir>0?this.offset<this.maxOffset:this.offset>0;}
  shift(dir){
    this.offset=T.MathUtils.clamp(this.offset+dir*102,0,this.maxOffset);
    this.dirty=true;
  }
  text(value,x,y,size=21,color=ink,weight=600){
    const c=this.ctx;c.font=weight+' '+size+'px '+type;c.fillStyle=color;c.fillText(String(value??''),x,y);
  }
  copy(value,x,y,w,size=29,color=dim,leading=37){
    if(!value)return 0;
    const c=this.ctx;c.font='600 '+size+'px '+type;
    const lines=[];
    for(const paragraph of String(value).split('\n')){
      let line='';
      for(const word of paragraph.split(/\s+/)){
        if(line&&c.measureText(line+' '+word).width>w){lines.push(line);line='';}
        line=line?line+' '+word:word;
      }
      lines.push(line);
    }
    for(const [i,line] of lines.entries())this.text(line,x,y+i*leading,size,color);
    return lines.length*leading;
  }
  image(path,x,y,w,h){
    if(!path)return;
    if(!this.images.has(path)){
      const img=new Image();img.onload=()=>{this.dirty=true;};this.images.set(path,img);img.src=path;
    }
    const img=this.images.get(path),iw=img.naturalWidth,ih=img.naturalHeight;
    if(!iw||!ih)return;
    const scale=Math.max(w/iw,h/ih),sw=w/scale,sh=h/scale;
    this.ctx.drawImage(img,(iw-sw)/2,(ih-sh)*.36,sw,sh,x,y,w,h);
  }
  trim(y){
    const c=this.ctx;c.fillStyle=rule;c.fillRect(pad,y,inner,1);
  }
  button(row,x,y,w,h,subtitle='',primary=false){
    const c=this.ctx,focus=this.hover===row.action,down=this.press===row.action;
    c.fillStyle=down?'#65401f':focus?'#3b3027':primary&&!row.disabled?'#5f4127':'#20313a';
    c.fillRect(x,y,w,h);
    c.fillStyle=focus||primary&&!row.disabled?amber:row.disabled?rule:'#758e93';c.fillRect(x,y,3,h);
    if(focus){c.strokeStyle=amber;c.lineWidth=2;c.strokeRect(x+1,y+1,w-2,h-2);}
    const dx=down?2:0,dy=down?4:0;
    let labelX=x+12+dx;
    if(row.swatch){c.fillStyle=row.swatch;c.fillRect(x+13,y+12,36,h-24);labelX+=48;}
    if(row.portraits?.[0]){this.image(row.portraits[0],x+11,y+7,49,h-14);labelX+=60;}
    const lines=this.copy(row.label,labelX,y+(subtitle?6:5)+dy,x+w-labelX-10,subtitle?34:28,row.disabled?dim:amber,37);
    this.copy(subtitle,labelX,y+5+lines+dy,x+w-labelX-10,27,dim,32);
    this.regions.push({action:row.action,x,y,w,h});
  }
  buttons(rows,y){
    if(!rows.length)return;
    const w=(inner-(rows.length-1)*8)/rows.length;
    rows.forEach((row,i)=>this.button(row,pad+i*(w+8),y,w,49,'',row.action==='confirm'||row.action==='purchase'||row.action==='install'));
  }
  equipment(e,role,y){
    const d=e.detail;
    if(!d||role==='list'){
      const slots=e.column===0,rows=slots?e.slotRows:e.listRows;
      for(const r of rows){
        this.button(r,pad,y,inner,86,[r.price,r.value].filter(Boolean).join('  ·  '));
        y+=92;
      }
      return y;
    }
    y+=this.copy(d.label,pad,y,inner,35,ink,42);
    y+=this.copy('현재  '+d.current+'   /   '+d.status,pad,y,inner);
    const reason=e.note||d.saleReason||d.reason||d.removeReason;
    if(reason)y+=this.copy(reason,pad,y,inner,28,amber,35);
    const c=this.ctx;
    for(const r of [...d.statRows,...d.totals]){
      this.trim(y+2);
      this.text(r.label,pad,y+5,34);
      const value=n=>n===true?'있음':n===false?'없음':typeof n==='number'?number.format(n):n??'—';
      const limit=r.limit;
      const from=value(r.before)+(limit?'/'+value(limit[0]):''),to=value(r.after)+(limit?'/'+value(limit[1]):'');
      c.textAlign='right';this.text(from+'  →  '+to+(r.unit&&r.unit!=='bool'?' '+r.unit:''),width-pad-134,y+5,32,dim);
      this.text(r.delta,width-pad-4,y+5,32,ink);c.textAlign='left';
      y+=46;
    }
    return y;
  }
  update(card,hover='',press='',role=''){
    if(this.card!==card||this.role!==role){this.offset=0;this.dirty=true;}
    if(!this.dirty&&this.hover===hover&&this.press===press)return;
    Object.assign(this,{card,hover,press,role,dirty:false});
    const c=this.ctx;this.regions.length=0;
    c.fillStyle=paper;c.fillRect(0,0,width,height);c.textBaseline='top';
    c.fillStyle='#23333a';c.fillRect(0,0,width,60);
    c.fillStyle=amber;c.beginPath();c.moveTo(0,58);c.lineTo(138,58);c.lineTo(148,63);c.lineTo(0,63);c.fill();
    this.text(role==='list'?card.equipment.slotLabel:card.title,pad,12,30,ink,750);
    if(card.kicker||card.credits&&card.equipment){
      c.textAlign='right';this.text(card.kicker||card.credits,width-pad,19,20,dim);c.textAlign='left';
    }
    const e=card.equipment,d=e?.detail,showList=role==='list'||!d;
    let footer=e?(showList?[e.back,...(e.column?e.listPager:e.slotPager)]:[e.back,...d.statPager]):card.buttons??[];
    if(d&&!showList){
      this.buttons(d.actions,499);
      if(role==='detail')footer=d.statPager;
    }
    const top=76,bottom=d&&!showList?487:552;
    c.save();c.beginPath();c.rect(0,top,width,bottom-top);c.clip();
    const start=this.regions.length;
    let y=top-this.offset;
    if(e)y=this.equipment(e,role,y);
    else{
      const image=card.image&&!card.portraits?.length;
      if(image)this.image(card.image,pad,y,inner,158);
      if(image)y+=169;
      const portraits=card.portraits??[],sideArt=card.opponent&&portraits.length>0;
      const artSize=sideArt?portraits.length>1?116:157:88;
      const artWidth=portraits.length*(artSize+8),artTop=y;
      const bodyWidth=sideArt?inner-artWidth-16:inner;
      for(const [i,path] of portraits.entries())
        this.image(path,pad+(sideArt?inner-artWidth:0)+i*(artSize+8),y,artSize,artSize);
      if(portraits.length&&!sideArt)y+=artSize+10;
      for(const row of card.facts??[]){
        this.text(row.label,pad,y,27,dim);y+=this.copy(row.value,pad+188,y,bodyWidth-188,29,ink)+2;
      }
      y+=this.copy(card.reason,pad,y,inner,29,amber);
      y+=this.copy(card.message,pad,y,bodyWidth,29,ink);
      if(sideArt)y=Math.max(y,artTop+artSize);
      for(const r of card.lines??[]){
        this.button(r,pad,y,inner,86,[r.value,r.detail,r.control].filter(Boolean).join('  ·  '));y+=92;
      }
    }
    c.restore();this.maxOffset=Math.max(0,y+this.offset-bottom);
    for(let i=this.regions.length-1;i>=start;i--){
      const r=this.regions[i],a=Math.max(top,r.y),b=Math.min(bottom,r.y+r.h);
      if(b-a<.04*width/this.surface.width)this.regions.splice(i,1);
      else Object.assign(r,{y:a,h:b-a});
    }
    this.trim(549);this.buttons(footer,553);
    if(this.maxOffset){
      c.fillStyle=rule;c.fillRect(width-13,top,5,bottom-top);
      c.fillStyle=amber;c.fillRect(width-13,top+(bottom-top-38)*this.offset/this.maxOffset,5,38);
    }
    const icon=interactionIcon({action:'poke',hangar:true},'xr');
    drawInteractionIcon(c,icon,pad-10,596,.67,0,true,false);
    this.text(icon.label,pad+35,608,19,dim);
    if(this.maxOffset||card.more||e?.listPager.length||d?.statPager.length)this.text('↑↓ 밀어서 스크롤',pad+171,608,19,dim);
    c.strokeStyle='#779398';c.lineWidth=2;c.beginPath();
    for(const x of [8,width-8])for(const yy of [8,height-8]){
      c.moveTo(x+(x<width/2?20:-20),yy);c.lineTo(x,yy);c.lineTo(x,yy+(yy<height/2?13:-13));
    }
    c.stroke();
    this.texture.needsUpdate=true;
  }
  dispose(){this.mesh.removeFromParent();this.mesh.geometry.dispose();this.mesh.material.dispose();this.texture.dispose();}
}
export const standbyCard=station=>({title:station.name,message:'대기 중',buttons:[go('station/'+station.id,'깨우기')]});
