import * as T from 'three';
import {handset,mountInstrument} from './cockpit-interior.mjs';

function wrapSpeech(ctx, text, width){
  const lines=[];let line='';
  for(const word of text.split(/\s+/)){
    const next=line?line+' '+word:word;
    if(line&&ctx.measureText(next).width>width){lines.push(line);line=word;}
    else line=next;
  }
  if(line)lines.push(line);
  return lines;
}

export function cockpitRadio(cabin){
  const canvas=document.createElement('canvas');canvas.width=960;canvas.height=368;
  const ctx=canvas.getContext('2d'),map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  const mesh=new T.Mesh(new T.PlaneGeometry(handset.w,handset.h),new T.MeshBasicMaterial({map,toneMapped:false,transparent:true,depthTest:false,depthWrite:false,fog:false}));
  mesh.name='cockpit-radio';mesh.renderOrder=905;mountInstrument(mesh,handset);mesh.visible=false;cabin.add(mesh);
  const tag=document.createElement('canvas');tag.width=672;tag.height=66;
  const ink=tag.getContext('2d'),signalMap=new T.CanvasTexture(tag);signalMap.colorSpace=T.SRGBColorSpace;
  const signal=new T.Mesh(new T.PlaneGeometry(.62,.050),new T.MeshBasicMaterial({map:signalMap,transparent:true,depthTest:false,depthWrite:false,toneMapped:false}));
  signal.name='canopy-radio-signal';mountInstrument(signal,{x:.52,y:1.059,z:-.972,rx:0,ry:0});signal.visible=false;signal.renderOrder=905;cabin.add(signal);
  let current=null,portrait=null;
  function draw(){
    if(!current)return;
    ctx.fillStyle='#13272e';ctx.fillRect(0,0,960,368);
    const fill=ctx.createLinearGradient(0,0,280,290);fill.addColorStop(0,'#607c81');fill.addColorStop(1,'#29464f');
    ctx.fillStyle=fill;ctx.fillRect(9,9,277,350);
    if(portrait){ctx.drawImage(portrait,6,66,280,280);}
    ctx.fillStyle=current.color;ctx.fillRect(0,0,960,7);ctx.fillRect(0,0,8,368);
    ctx.font='bold 50px sans-serif';ctx.fillText(current.speaker,311,88);
    for(let j=0;j<4;j++)ctx.fillRect(861+j*16,72-j*7,8,13+j*7);
    ctx.fillStyle='#eaf2e9';ctx.font='40px sans-serif';
    wrapSpeech(ctx,current.text,620).slice(0,4).forEach((line,i)=>ctx.fillText(line,311,152+i*48,622));
    map.needsUpdate=true;
  }
  return {mesh,signal,update(message){
    signal.visible=mesh.visible=Boolean(message);
    if(current===message)return;
    current=message;portrait=null;
    if(!message)return;
    ink.clearRect(0,0,tag.width,tag.height);ink.textAlign='right';ink.font='650 43px system-ui,sans-serif';
    const label='무전  '+message.speaker+'  ↗';
    ink.lineWidth=6;ink.strokeStyle='#13252b';ink.strokeText(label,664,49,650);
    ink.fillStyle=message.color||'#b9f1e3';ink.fillText(label,664,49,650);signalMap.needsUpdate=true;
    draw();
    if(message.image){
      const image=new Image();
      image.onload=()=>{if(current===message){portrait=image;draw();}};
      image.src=message.image;
    }
  }};
}
