import * as T from 'three';

const W=1408,H=816, margin=62;
const type='"Malgun Gothic","Noto Sans KR",system-ui,sans-serif';
const mono='"Consolas","Malgun Gothic",monospace';
const text=value=>String(value??'');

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

function crop(ctx,img,x,y,w,h){
  const iw=img.naturalWidth,ih=img.naturalHeight;
  if(!iw||!ih)return;
  const scale=Math.max(w/iw,h/ih),sw=w/scale,sh=h/scale;
  ctx.drawImage(img,(iw-sw)*.5,(ih-sh)*.36,sw,sh,x,y,w,h);
}

export class MissionBoard{
  constructor(compact=false){
    this.compact=compact;this.regions=[];this.left=this.right='';
    this.canvas=document.createElement('canvas');this.canvas.width=W;this.canvas.height=compact?238:H;
    this.ctx=this.canvas.getContext('2d',{alpha:false});
    this.texture=new T.CanvasTexture(this.canvas);
    this.texture.colorSpace=T.SRGBColorSpace;this.texture.anisotropy=2;
    const width=compact?1.22:2.42;
    this.mesh=new T.Mesh(new T.PlaneGeometry(width,width*this.canvas.height/W),new T.MeshBasicMaterial({map:this.texture,toneMapped:false}));
    this.mesh.name=compact?'hangar-wayfinding':'mission-bay-dispatch';
    this.snapshot=null;this.imageUrl='';this.image=null;this.dirty=true;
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
    const x=u*W,y=(1-v)*this.canvas.height;
    for(const r of this.regions)if(x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h)return r.action;
    return '';
  }
  focusColor(action){
    if(action===this.left&&action===this.right)return '#f3f6db';
    return action===this.left?'#a7e7e1':'#f4dcae';
  }
  drawButtons(items,y,h,accent,pad=margin){
    const ctx=this.ctx,gap=12,w=(W-2*pad-(items.length-1)*gap)/items.length;
    items.forEach(({action,label},i)=>{
      const x=pad+i*(w+gap),over=action===this.left||action===this.right,primary=action==='confirm';
      this.regions.push({action,x,y,w,h});
      ctx.fillStyle=over?this.focusColor(action):primary?'#285956':'#203a42';ctx.fillRect(x,y,w,h);
      ctx.fillStyle=over?'#ecf3e9':primary?accent:'#67858a';ctx.fillRect(x,y+h-4,w,4);
      const size=fit(ctx,label,this.compact?53:38,25,w-18,680);
      ctx.textAlign='center';ctx.fillStyle=over?'#0a2830':'#edf6f3';ctx.fillText(label,x+w*.5,y+(h-size)*.44);ctx.textAlign='left';
    });
  }
  update(p,left='',right=''){
    const rows=p.lines??[];
    this.setImage(text(p.image));
    if(!this.dirty&&this.snapshot===p&&this.left===left&&this.right===right)return;
    this.snapshot=p;this.left=left;this.right=right;this.regions.length=0;this.dirty=false;
    const ctx=this.ctx;
    const frameColor=typeof p.accent==='number'?'#'+p.accent.toString(16).padStart(6,'0'):(p.accent||'#9ee9de');
    const accent=p.outcome==='lost'?'#ffc095':frameColor;
    ctx.textBaseline='top';ctx.textAlign='left';ctx.fillStyle='#0b1820';ctx.fillRect(0,0,W,H);
    if(this.compact){
      ctx.fillStyle='#acd8d0';fit(ctx,p.message,38,30,W-75,600);ctx.fillText(p.message,35,19);
      this.drawButtons(p.buttons,78,140,accent,23);this.texture.needsUpdate=true;return;
    }
    const header=ctx.createLinearGradient(0,0,W,245);
    header.addColorStop(0,'#142d36');header.addColorStop(.62,'#203b42');header.addColorStop(1,'#50636a');
    ctx.fillStyle=header;ctx.fillRect(0,0,W,239);
    if(this.image?.complete&&this.image.naturalWidth){
      crop(ctx,this.image,W*.50,0,W*.50,239);
      const fade=ctx.createLinearGradient(W*.49,0,W,0);
      fade.addColorStop(0,'#213b43');fade.addColorStop(.31,'rgba(32,54,61,.82)');fade.addColorStop(1,'rgba(13,28,35,.10)');
      ctx.fillStyle=fade;ctx.fillRect(W*.49,0,W*.51,239);
    }
    ctx.fillStyle=accent;ctx.fillRect(0,0,10,239);
    ctx.fillStyle='#b7d3d6';fit(ctx,text(p.kicker),31,25,W-2*margin,650,mono);ctx.fillText(text(p.kicker),margin,35);
    const title=text(p.title)||'정비 격납고';
    fit(ctx,title,76,36,W*.85,750);ctx.fillStyle='#f1f6f4';ctx.fillText(title,margin,96);
    ctx.fillStyle='#91b4b8';ctx.fillRect(margin,205,70,3);
    const message=text(p.message);
    const height=message?paragraph(ctx,message,margin,263,W-2*margin,33,p.screen==='brief'&&rows.length<=2?5:3,'#d6e4e3'):0;
    const top=height?Math.max(337,263+height+29):279,bottom=708;
    const list=['menu','settings','specs','service','operations','fleet'].includes(p.screen);
    const count=rows.length,columns=!list&&count>2?2:1,rowCount=Math.max(1,Math.ceil(count/columns));
    const width=(W-2*margin-(columns-1)*50)/columns,pitch=(bottom-top)/rowCount;
    rows.forEach((r,i)=>{
      const row=Math.floor(i/columns),col=i%columns,x=margin+col*(width+50),y=top+pitch*row;
      const reward=p.screen==='result'&&text(r.label).includes('획득 크레딧');
      ctx.fillStyle=reward?'#987849':'#385158';ctx.fillRect(x,y,width,2);
      const label=text(r.label),value=text(r.value);
      if(list){
        const over=r.action&&(r.action===left||r.action===right),selected=!r.disabled&&(over||(!left&&!right&&label.startsWith('❯'))),name=label.replace(/^❯\s*/,'');
        const cx=x+25,cy=y+pitch*.28;
        if(r.action&&!r.disabled)this.regions.push({action:r.action,x,y:y+2,w:width,h:pitch-5});
        if(selected){
          ctx.fillStyle=over?'#335951':'#213b43';ctx.fillRect(x,y+2,width,pitch-5);
          ctx.fillStyle=over?this.focusColor(r.action):accent;ctx.fillRect(x,y+2,6,pitch-5);
        }
        if(name){
          fit(ctx,name,36,25,width*.30,600);ctx.fillStyle=selected?'#f2f7f2':'#9ebac0';ctx.fillText(name,cx,cy);
        }
        const vx=name?x+width*(p.screen==='operations'?.16:.40):cx,available=x+width-vx-14;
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
    if(p.buttons?.length)this.drawButtons(p.buttons,724,77,accent);
    else paragraph(ctx,p.footer,margin,749,W-2*margin,30,2,'#d2e5e4',600);
    this.texture.needsUpdate=true;
  }
  dispose(){
    if(this.image)this.image.onload=this.image.onerror=null;
    this.image=null;this.texture.dispose();this.mesh.geometry.dispose();this.mesh.material.dispose();
  }
}
