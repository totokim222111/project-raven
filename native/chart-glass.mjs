// Navigation overlay for the existing 800 x 500 virtual glass. On a headset
// only the lower instrument band changes. No full-field fades or camera moves.
import {clamp} from '../engine/space.mjs';
import {sinceBeat} from './boss-hush.mjs';
import {bossLamp,emblemCell} from '../render/rival-catalog.mjs';
const small='Consolas,monospace',font='"Pretendard","Malgun Gothic",sans-serif';
const ice='#93e9ec',white='#f2f8f7',gold='#ffd494';
const serial=n=>String(n).padStart(2,'0');
function copy(r,f){
  const d=r.stage.sounding,n=d.number;
  switch(f.kind){
    case 'chart':
      if(n===1){
        if(f.age<4.65)return ['01    /    K-17','폐쇄 부두','제1 로그인항'];
        if(f.age<9.7)return ['K-17    /    03:16','회송선','승선권 회수'];
        return ['01    /    RAVEN','외항 돌파','발권  →  계량  →  외항 수문'];
      }
      return [serial(n)+'    /    '+d.origin,r.stage.title,r.stage.winLabel];
    case 'rescue':return ['F-01    /    6.2','아스트라','기동 불가　·　엄호 요청'];
    case 'evidence':return ['SSI    /    0099','전임자의 열쇠','치흔 대조 중'];
    case 'interception':return f.age<6.48?[f.age<1.85?'K-00    /    미등록 신호':'K-00    /    신호 소실','공석','']:['F-01    /    6.3','아스트라',''];
    case 'crossing':return ['RAVEN-00    /    03:16',r.stage.title,''];
    case 'manifest':return ['K-17    /    하선 명부','승선  0      하선  '+(f.age>2.27?'1':'—'),'격납고 연결'];
  }
}
function map(c,r,x,y,width,height,time){
  const plan=r.route.plan;
  const b=plan.limits;
  const w=2*b.x,h=b.z+(b.rear??b.z);
  const X=a=>x+width*(a/b.x+1)/2,Y=a=>y+height*(a+b.z)/h;
  c.save();c.beginPath();c.rect(x,y,width,height);c.clip();
  c.fillStyle='rgba(1,12,19,.62)';c.fillRect(x,y,width,height);
  c.lineWidth=.6;
  c.strokeStyle='rgba(187,229,235,.16)';
  for(let i=0;i<11;i++){
    c.beginPath();c.moveTo(x+i*width/10,y);c.lineTo(x+i*width/10,y+height);
    c.moveTo(x,y+i*height/10);c.lineTo(x+width,y+i*height/10);c.stroke();
  }
  for(const [items,color] of [[plan.decks,'#28434b'],[plan.blocks,'#587680']]){
    c.fillStyle=color;
    for(const o of items??[]){
      if(!o.w||!o.d)continue;
      c.fillRect(X(o.x-o.w/2),Y(o.z-o.d/2),o.w/w*width,o.d/h*height);
    }
  }
  const route=[plan.start,...r.route.steps.filter(s=>s.site&&!s.site.passive&&s.kind!=='release').map(s=>s.site)].slice(0,5);
  if(plan.outer)route.push({x:-8,z:-226});
  c.strokeStyle=ice;c.lineWidth=1.5;c.beginPath();
  const sweep=time>0?Math.min(1,time/2.1):1;
  c.moveTo(X(route[0].x),Y(route[0].z));
  for(let i=1;i<route.length;i++){
    const a=route[i-1],b=route[i],k=clamp(sweep*(route.length-1)-i+1,0,1);
    c.lineTo(X(a.x+(b.x-a.x)*k),Y(a.z+(b.z-a.z)*k));
  }
  c.stroke();
  for(const [i,o] of route.entries()){
    c.fillStyle=i===0?white:i===route.length-1?gold:ice;
    c.fillRect(X(o.x)-2.4,Y(o.z)-2.4,4.8,4.8);
  }
  const o=route.at(-1);c.strokeStyle=gold;c.lineWidth=1;
  c.beginPath();c.arc(X(o.x),Y(o.z),6+time%1*3,0,2*Math.PI);c.stroke();
  c.restore();
}
const heavy='"Raven KR","Malgun Gothic",sans-serif',figures='RavenPartNumbers,"Barlow C",Consolas,monospace';
let stencils=null;
// The sheet comes with the chart at the top of a chapter, well before anyone arrives.
function emblemSheet(){
  if(stencils||typeof Image==='undefined')return stencils;
  stencils=new Image();stencils.src=new URL('../../assets/flight/rivals/emblems.webp',import.meta.url).href;
  document.fonts?.load?.('900 40px "Raven KR"','가').catch(()=>{});
  return stencils;
}
const tinted=new Map();
function stencil(model,color){
  const cell=emblemCell(model),sheet=emblemSheet(),key=model+color;
  if(!cell||!sheet?.complete||!sheet.naturalWidth)return null;
  if(!tinted.has(key)){
    const s=document.createElement('canvas'),k=s.getContext('2d');s.width=s.height=128;
    k.drawImage(sheet,cell[0]*128,cell[1]*128,128,128,0,0,128,128);
    k.globalCompositeOperation='source-in';k.fillStyle=color;k.fillRect(0,0,128,128);tinted.set(key,s);
  }
  return tinted.get(key);
}
// Who has just landed. The mark on the hull lights first, the way its lamps do, then the name.
function nameCard(r,f,c,box,layer,reduced){
  const xr=box.projected,[x,y,w,h]=xr?[180,300,440,126]:[box.x,box.y,box.width,box.height];
  const beat=sinceBeat(r)??f.age-.2,bar=xr?0:Math.round(h*.082);
  if(xr&&beat<0)return;
  const spec=f.unit.spec,[lead,...rest]=spec.name.split(' · '),title=rest.join(' · '),color='#'+bossLamp(spec.model).toString(16).padStart(6,'0');
  const out=clamp((f.duration-f.age)*4,0,1),still=reduced?1:0;
  const lit=beat<0?0:still||beat>.24||beat<.05?1:beat<.11?.2:beat<.17?.85:.45;
  const wipe=beat<.05?0:still||clamp((beat-.05)/.17,0,1),low=beat<.05?0:still||clamp((beat-.24)/.14,0,1);
  layer('passage-film',[x,y,w,h],[spec.name,lit,Math.round(wipe*20),Math.round(low*8),Math.round(out*10),!!stencils?.complete],()=>{
    c.save();
    if(xr){c.fillStyle='rgba(3,9,13,.72)';c.fillRect(x,y,w,h);}
    else{
      c.fillStyle='#020405';c.fillRect(x,y,w,bar);c.fillRect(x,y+h-bar,w,bar);
      if(wipe>0){
        // A quarter of an ellipse out of the corner: no edge of it ever shows on a bright sky.
        c.save();c.translate(x,y+h-bar);c.scale(w*.66,h*.62);
        const shade=c.createRadialGradient(0,0,0,0,0,1);
        for(const [at,dark] of [[0,.84],[.35,.66],[.65,.30],[.86,.07],[1,0]])shade.addColorStop(at,'rgba(2,5,8,'+dark*wipe*out+')');
        c.fillStyle=shade;c.fillRect(0,-1,1,1);c.restore();
      }
    }
    const size=xr?44:h*.118,mark=stencil(spec.model,color),E=size*2.02,left=x+(xr?16:w*.062),base=y+h-(xr?46:bar+h*.112),tx=left+(mark?E+size*.38:0),room=x+w*(xr?.97:.62)-tx;
    if(mark&&lit>0){
      const top=base+size*.62-E;
      c.globalAlpha=lit*out*.5;c.shadowColor=color;c.shadowBlur=xr?0:size*.5;c.drawImage(mark,left,top,E,E);
      c.shadowBlur=0;c.globalAlpha=lit*out;c.drawImage(mark,left,top,E,E);
    }
    c.textAlign='left';c.textBaseline='alphabetic';
    // A long name steps down in size before it runs across the machine's legs.
    c.font='900 '+size+'px '+heavy;
    const lettering=size*(xr?1:clamp((x+w*.47-tx)/c.measureText(lead).width,.72,1));
    if(wipe>0){
      c.save();c.beginPath();c.rect(tx-size*.1,y,(room+size*.2)*wipe,h);c.clip();
      c.globalAlpha=out;c.fillStyle=white;c.font='900 '+lettering+'px '+heavy;c.fillText(lead,tx-lettering*.05,base,room);
      c.restore();
      c.globalAlpha=out*.86*wipe;c.fillStyle='#c9d3d6';c.font='600 '+size*.27+'px '+heavy;
      const tag='대상 식별';c.fillText(tag,tx,base-lettering*1.06);
      const gap=c.measureText(tag).width+size*.18;c.fillStyle=color;c.font='700 '+size*.36+'px '+figures;c.fillText(serial(r.stage.sounding.number),tx+gap,base-lettering*1.045);
    }
    if(title&&low>0){c.globalAlpha=out*low;c.fillStyle='#e4e9ea';c.font='700 '+size*.46+'px '+heavy;c.fillText(title,tx,base+size*.62,room);}
    c.restore();
  });
}
export function filmGlass(r,c,box,layer,reduced){
  const f=r.route?.director?.film;
  if(!f)return;
  emblemSheet();
  if(f.kind==='arrival')return nameCard(r,f,c,box,layer,reduced);
  const [code,name,hint]=copy(r,f),xr=box.projected;
  const [x,y,w,h]=xr?[180,314,440,112]:[box.x,box.y,box.width,box.height];
  const t=f.age,chart=f.kind==='chart',route=chart&&!xr&&w>560;
  const edge=f.kind==='manifest'||f.kind==='interception'||f.kind==='crossing'?t:Math.min(t,f.duration-t);
  const opacity=clamp(edge*3.7,0,1);
  const pulse=route&&!reduced?Math.floor(t*8)/8:0;
  layer('passage-film',[x,y,w,h],[code,name,hint,pulse,Math.floor(opacity*10)],()=>{
    c.save();
    if(!xr){
      const grad=c.createLinearGradient(0,y+h*.58,0,y+h);
      grad.addColorStop(0,'rgba(2,9,14,0)');grad.addColorStop(1,'rgba(2,9,14,.93)');
      c.fillStyle=grad;c.fillRect(x,y,w,h);
      c.fillStyle='#030608';c.fillRect(x,y,w,Math.floor(h*.055));c.fillRect(x,y+h*.945,w,h*.055);
    }else{
      c.fillStyle='rgba(3,12,17,.76)';c.fillRect(x,y,w,h);
    }
    c.globalAlpha*=opacity;
    const left=x+(xr?16:w*.076),base=y+h-(xr?42:h*.164);
    function text(txt,b,size,color,family=font,weight=700){
      c.fillStyle=color;c.font=weight+' '+size+'px '+family;c.textAlign='left';c.textBaseline='alphabetic';
      c.shadowColor='#000';c.shadowBlur=4;c.fillText(txt,left,b,w*(xr?.94:.68));c.shadowBlur=0;
    }
    c.fillStyle=ice;c.fillRect(left-10,base-18,2.2,19);
    text(code,base-32,xr?17:12.5,ice,small,600);
    text(name,base,xr?24:23,white);
    if(hint)text(hint,base+24,xr?18:13.5,white,font,600);
    if(route)map(c,r,x+w*.762,y+h*.585,w*.162,h*.296,pulse);
    c.restore();
  });
}

