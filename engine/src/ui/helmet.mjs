// Head-up flight instruments. All measurements live in the binocular 800 x 500 plane.
// Keep the clear sector under the boresight for prompts and incoming fire.
import {vrQuiet,quietTrialScale} from './visor-layout.mjs';
const white='#f5f7f2',ice='#99e5fa',amber='#ffbf61',hot='#ff7856',steel='#c0d0d6';
const edge='rgba(6,15,21,.85)',rail='rgba(2,12,19,.35)';
const limit=x=>Math.max(0,Math.min(1,x||0));
const family='"Chakra Petch","Raven KR",system-ui,sans-serif';
function type(c,s,x,y,size,color=white,align='left',width=148,weight=600){
  c.save();
  c.font=weight+' '+size+'px '+family;c.textBaseline='alphabetic';c.textAlign=align;
  c.lineJoin='round';c.lineWidth=4.1;c.strokeStyle='rgba(4,10,15,.91)';
  c.strokeText(s,x,y,width);c.fillStyle=color;c.fillText(s,x,y,width);c.restore();
}
function stripe(c,x,y,w,h,paint){
  c.fillStyle=paint;c.fillRect(x,y,w,h);
}
function path(c,verts,color,width=0){
  c.beginPath();c.moveTo(verts[0],verts[1]);
  for(let i=2;i<verts.length;i+=2)c.lineTo(verts[i],verts[i+1]);
  if(width){c.strokeStyle=color;c.lineWidth=width;c.stroke();}
  else{c.fillStyle=color;c.fill();}
}
function notch(c,x,y,w,amount,color,mark=0){
  stripe(c,x-2,y-2,w+4,13,edge);stripe(c,x,y,w,9,'#516470');
  stripe(c,x,y,w*limit(amount),9,color);
  if(mark>0&&mark<1)for(let p=mark;p<.995;p+=mark){
    stripe(c,x+w*p-1,y,2,9,edge);
  }
}
function repairs(c,x,y,n){
  c.save();c.translate(x,y);c.lineJoin='round';
  const s=n?white:'#758791',mark=[-12,6,-5,-1,-5,-7,-1,-11,2,-11,0,-6,4,-3,10,-6,10,-2,6,4,0,4,-8,12,-12,10];
  path(c,mark,edge,5.3);path(c,mark,s,2.6);c.restore();
  type(c,''+n,x+42,y+11,32,n?white:amber,'right',30);
}
// The shoulder of the AP scale points inboard. EN cuts mark exactly one QB
// cost, so the pilot can count remaining boosts without doing division.
export function helmetVitals(c,r){
  const a=r.actor,hp=limit(a.hp/a.maxHp),en=limit(a.en/a.maxEn);
  const armor=hp<=.25?hot:hp<=.4?amber:white,power=a.enDepleted?hot:en<.19?amber:ice;
  const cost=r.frame.qb?.cost??0,ratio=cost/a.maxEn;
  const strain=a.stagger?1:limit(a.impact/a.stability);
  const tone=a.stagger?hot:strain>=.58?amber:steel;
  c.save();c.lineCap='butt';
  path(c,[44,411,300,411,332,443,332,469,44,469],rail);
  path(c,[468,443,500,411,756,411,756,469,468,469],rail);
  // Outside hairlines carry the warnings, never a pulse across the whole view.
  stripe(c,44,411,4,37,armor);stripe(c,752,411,4,37,power);
  type(c,'AP',60,442,31,armor,'left',40);
  type(c,String(Math.max(0,Math.ceil(a.hp))).padStart(5,'0'),221,442,40,armor,'right',110);
  repairs(c,253,431,a.repair??0);
  notch(c,54,452,268,hp,armor,.25);
  notch(c,478,452,268,en,power,ratio>.04?ratio:0);
  type(c,'EN',740,442,31,power,'right',39);
  type(c,''+Math.max(0,Math.round(a.en)),588,442,40,power,'left',97);
  if(a.hovering||a.ab||a.enDepleted){
    type(c,a.enDepleted?'--':a.ab?'AB':'HOV',566,442,31,power,'right',68);
  }else if(cost){
    const ok=en>=ratio;
    for(const x of [507,518])path(c,[x,424,x+7,432,x,440],ok?power:amber,3.6);
    type(c,''+Math.floor(a.en/cost),568,442,31,ok?power:amber,'right',32);
  }
  path(c,[331,409,469,409,455,433,455,468,345,468,345,433],rail);
  type(c,'ACS',400,435,31,tone,'center',94);
  notch(c,356,445,88,strain,tone,.2);
  if(a.stagger)stripe(c,358,461,84,3,hot);
  c.restore();
}
export function helmetHeading(c,angle,fold){
  c.save();c.lineCap='butt';
  const y=48;
  stripe(c,293,y-2,214,3,edge);
  stripe(c,293,y-1,214,1.7,steel);
  for(let i=Math.ceil((angle-42)/5)*5;i<=angle+42;i+=5){
    const x=400+(i-angle)*2.5,tall=i%15===0;
    stripe(c,x-1.8,y-(tall?13:7),3.6,tall?13:7,edge);
    stripe(c,x-.8,y-(tall?12:6),1.7,tall?12:6,white);
    if(i%90===0&&(fold||Math.abs(x-400)>58)){
      type(c,'NESW'[((i/90)%4+4)%4],x,74,vrQuiet.figure*quietTrialScale(),steel,'center',31);
    }
  }
  path(c,[394,31,406,31,400,44],amber);
  if(!fold){
    path(c,[350,49,450,49,440,79,360,79],rail);
    type(c,String(angle).padStart(3,'0')+'°',400,74,vrQuiet.figure*quietTrialScale(),white,'center',82);
  }
  c.restore();
}
export function helmetTape(c,value,port){
  const q=quietTrialScale(),x=port?123:692,s=port?1:-1;
  const mid=276,dx=x+s*45,step=port?25:10;
  c.save();
  stripe(c,x-1.4,226,3.5,108,edge);
  stripe(c,x-.54,226,1.95,108,steel);
  for(let i=Math.floor(value/step)-5;i<=Math.ceil(value/step)+5;i++){
    if(port&&i<0)continue;
    const y=mid+(value/step-i)*10;
    if(y<226||y>332||Math.abs(y-mid)<5)continue;
    const w=i%5===0?15:7;
    stripe(c,x-s*w,y-1.5,s*w,3,edge);
    stripe(c,x-s*w,y-.55,s*w,1.45,i%5===0?white:steel);
  }
  path(c,[x,mid,x+s*13,mid-18,x+s*88,mid-18,x+s*88,mid+18,x+s*13,mid+18],rail);
  path(c,[x+s*13,mid-17,x+s*2,mid,x+s*13,mid+17],port?white:ice,2.5);
  type(c,port?'SPD':'ALT',dx,250,vrQuiet.figure*q,steel,'center',82);
  type(c,port?''+value:value+' m',dx+s*5,mid+11,34*q,white,'center',75);
  if(port)type(c,'km/h',dx,322,vrQuiet.unit*q,steel,'center',82,500);
  c.restore();
}
export function helmetTask(c,rows,box){
  const o=rows.find(i=>i.state==='active');
  if(!rows.length)return;
  const q=quietTrialScale(),[x,y,w]=box.mission;
  const progress=o?.total>1?o.current+'/'+o.total:'',line=o?.label||'작전 완료';
  const n=Math.max(1,rows.length),k=Math.max(0,rows.indexOf(o));
  c.save();
  // One unbroken text measure, including long Korean instructions.
  const full=line.length>9;
  const textY=y+(full?52:38),measure=progress&&!full?61:0;
  path(c,[x,y+4,x+w,y+4,x+w,y+48,x+w-12,y+60,x,y+60],rail);
  stripe(c,x,y+4,4,56,o?amber:ice);
  type(c,line,x+12,textY,vrQuiet.label*q,white,'left',w-22-measure);
  if(progress)type(c,progress,x+w-9,full?y+24:y+38,vrQuiet.count*q,amber,'right',57);
  const width=(w-10)/n;
  for(let j=0;j<n;j++)stripe(c,x+7+width*j,y+60,width-2.25,3,!o||j<k?ice:j===k?amber:'#526169');
  c.restore();
}
export function helmetMount(c,{x,y,side,top},w,m,read,ready,busy,salvo){
  const more=m.loaded!=null&&m.remaining>m.loaded&&!w.chainMax;
  const shots=more?String(m.loaded):read.ammo;
  const text=busy?(Math.ceil(m.cool*10)/10).toFixed(1)+'s':shots;
  const ratio=read.bare||busy?ready:w.chainMax?read.chain?.left/w.chainMax:
    m.loaded!=null?m.loaded/w.magazine:m.remaining!=null?m.remaining/Math.max(1,w.capacity??m.remaining):1;
  const warning=!read.bare&&(m.mode==='empty'||ratio<.22);
  const col=warning?hot:busy?amber:salvo>0?'#ffe98e':white;
  const edgeX=x+side*86;
  path(c,[x,y-25,x+side*11,y-29,edgeX,y-29,edgeX,y+5,x+side*11,y+5,x,y+1],rail);
  const label=String(text);
  type(c,label,x+side*44,y-1,label.length>5?35:36,col,'center',77);
  stripe(c,x,y+5,side*86,4,edge);
  stripe(c,x,y+5,side*86*limit(ratio),4,busy||warning?col:ice);
  // Paired teeth identify shoulder mounts. An empty socket draws nothing.
  for(let i=0;i<(top?2:1);i++)stripe(c,edgeX-side*3,y-(top?24:19)+i*13,side*3,8,col);
}
export function helmetCross(c,radius,locked){
  const ink=locked?amber:white;
  c.save();
  for(let k=0;k<4;k++){
    const near=k===0||k===2?radius+10:radius-4;
    c.save();c.translate(400,250);c.rotate(k*Math.PI/2);
    path(c,[near-5,0,near+6,-4,near+6,4],edge);
    path(c,[near-4,0,near+5,-3,near+5,3],ink);
    stripe(c,13,-1.65,12,3.3,edge);stripe(c,13,-.9,12,1.8,ink);
    c.restore();
  }
  c.beginPath();c.arc(400,250,2.44,0,Math.PI*2);c.fillStyle=ink;c.fill();
  c.restore();
}
