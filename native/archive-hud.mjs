import {projectorText} from '../ui/cockpit-glass.mjs';
import {center,displayMeters} from '../engine/space.mjs';

function hypnosis(run,c,box,layer){
  const {x,y,width,height}=box;
  const beat=Math.floor(run.time*12),depth=Math.min(30,width*.055);
  for(const side of [-1,1]){
    const edge=side<0?x:x+width-depth;
    layer('archive-interference-'+side,[edge,y,depth,height],[beat],()=>{
      for(let i=0;i<26;i++){
        const offset=(i*11+beat*3)%26/26,h=(.009+(i%4)*.003)*height;
        const w=depth*(.40+(i%4)*.18);
        c.fillStyle=i%3?'rgba(245,158,11,.27)':'rgba(255,209,113,.34)';
        c.fillRect(side<0?edge:edge+depth-w,y+height*offset,w,h);
      }
    });
  }
  // VR-HUD-SIZE: the headset frame holds both lines at 24 units (E-07) under the bore.
  const f=box.projected?{x:192,y:342,w:416,h:56,title:24,line:24,ty:364,ly:390}:{x:287,y:287,w:226,h:58,title:15,line:12,ty:312,ly:330};
  layer('archive-false-prompt',[f.x,f.y,f.w,f.h],[Math.floor(beat/3)],()=>{
    const l=f.x+4,t=f.y+4,r=f.x+f.w-4,b=f.y+f.h-4;
    c.beginPath();c.moveTo(l,t+12);c.lineTo(l+12,t);c.lineTo(r,t);
    c.lineTo(r,b-12);c.lineTo(r-12,b);c.lineTo(l,b);c.closePath();
    c.fillStyle='rgba(25,19,11,.34)';c.fill();
    c.strokeStyle='rgba(255,187,81,.82)';c.shadowColor='#d8891d';c.shadowBlur=8;c.lineWidth=1.4;c.stroke();
    c.shadowBlur=0;
    projectorText(c,'안전 확인 요청',400,f.ty,f.title,'#ffce76','center',710,f.w-30);
    projectorText(c,'안구를 닫고 로그인 키를 말하십시오',400,f.ly,f.line,'#ffdba1','center',box.projected?650:600,f.w-16);
  });
}

// Lower canopy repeater. The contact moves with the live pursuit hull.
function pursuit(run,c,box,layer){
  const shooter=run.units.find(u=>u.id==='archive-claude'&&!u.departed);
  if(!shooter)return;
  const p=center(shooter),a=center(run.actor),dx=p.x-a.x,dz=p.z-a.z;
  const range=Math.hypot(dx,dz,p.y-a.y);
  if(range>175)return;
  const right=dx*Math.cos(run.view.yaw)+dz*Math.sin(run.view.yaw);
  // VR-HUD-SIZE: the headset repeater moves right of the lower ammo label, above the vitals, so its
  // range label can be 28 units (E-07) without covering the alert slot under the bore.
  const dx0=box.projected?266:0;
  const shift=Math.max(-18,Math.min(18,right*.44)),x=400+dx0+shift;
  const y=box.projected?372:Math.min(box.vitals[1]-18,358);
  // TURRET-VISUAL: the charge reads the shared announced-shot view (start and time left) of the same shot.
  const sniper=run.announcedShots?.find(row=>row.id==='archive-sniper')??null;
  const charge=sniper?Math.min(1,(run.time-sniper.start)/Math.max(1e-6,run.time-sniper.start+sniper.remaining)):0;
  const rect=box.projected?[606,y-66,122,79]:[342,y-32,116,45];
  const shown=Math.round(displayMeters(range));
  layer('archive-pursuit',rect,[Math.round(shift),shown,Math.floor(charge*25),Boolean(sniper)],()=>{
    c.beginPath();
    c.moveTo(345+dx0,y-13);c.lineTo(365+dx0,y-29);c.lineTo(435+dx0,y-29);c.lineTo(455+dx0,y-13);
    c.lineTo(440+dx0,y+10);c.lineTo(360+dx0,y+10);c.closePath();
    c.strokeStyle='rgba(255,205,125,.48)';c.lineWidth=1;c.stroke();
    if(sniper){
      c.beginPath();c.moveTo(x,y-11);c.lineTo(400+dx0,y-30);
      c.strokeStyle='#ffc16a';c.lineWidth=1+charge*2.8;c.stroke();
    }
    c.save();c.translate(x,y-9);
    // Opus' broad shoulder shells, central visor, split legs and rifle.
    c.beginPath();c.moveTo(-17,-4);c.lineTo(-7,-10);c.lineTo(-4,-6);c.lineTo(-4,-12);
    c.lineTo(4,-12);c.lineTo(5,-6);c.lineTo(8,-10);c.lineTo(15,-7);c.lineTo(19,2);
    c.lineTo(9,1);c.lineTo(8,7);c.lineTo(12,13);c.lineTo(5,13);c.lineTo(0,6);
    c.lineTo(-5,13);c.lineTo(-12,13);c.lineTo(-8,4);c.lineTo(-11,1);c.lineTo(-17,4);c.closePath();
    c.fillStyle='#20262b';c.fill();c.strokeStyle='#ffd193';c.lineWidth=1.25;c.stroke();
    c.fillStyle='#ffe0a0';c.fillRect(-2.5,-9,5,1.5);c.restore();
    if(box.projected)projectorText(c,shown+' m',721,y-38,31,'#ffda9a','right',680,110);
    else projectorText(c,shown+' m',439,y+3,10,'#ffda9a','right',650,27);
  });
}

export function drawArchiveGlass(run,c,box,layer){
  if(run.archive.hypnosisUntil>run.time)hypnosis(run,c,box,layer);
  if(run.archive.escapeAt!=null&&!run.combatComplete)pursuit(run,c,box,layer);
}
