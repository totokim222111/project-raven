// ONB-1. One controls guide for the flat settings panel, the XR pause menu and the XR hangar card.
// A model lists every control of one input device (desktop and pad names come from the live
// bindings), a layout places the device outline, leader lines, labels and the two lock-on
// diagrams, and a painter draws it in the glass style: luminous strokes, no opaque boxes,
// cyan and amber only (red stays reserved for danger).
import {defaultBindings,keyName,padName,padFamily} from '../engine/bindings.mjs';
import {drawDeviceOutline,mouseAnchors,padAnchors,questAnchors} from '../ui/interaction-icon.mjs';
import {lockTerms,terms} from '../ui/control-terms.mjs';

// ONB-2b: the words come from the shared term table (the coach, the VR legend and the prompts read it too).
export {lockTerms};
export const guideTabs=[{id:'xr',label:'VR'},{id:'key',label:'키·마우스'},{id:'pad',label:'패드'},{id:'touch',label:'터치'}];
export const guideInk={cyan:'#85D8D3',amber:'#F59E0B',text:'#E4F3EF',dim:'#A9C9C5',faint:'rgba(133,216,211,.46)',fill:'rgba(133,216,211,.07)',glow:'rgba(133,216,211,.55)'};
const family='"Malgun Gothic","Noto Sans KR","Apple SD Gothic Neo",system-ui,sans-serif';
export const guideSize={width:1000,height:436,header:38};
// Logical font sizes. A surface scales them with the whole layout.
export const guideFont={head:17,tab:14.5,label:14,chip:12.6,title:14.2,line:12.8,small:12.6};
const trackingNames={standard:'기본',weak:'약',off:'끄기'};

export const guideDevice=(inputDevice,xr=false)=>xr?'xr':inputDevice==='pad'?'pad':inputDevice==='touch'?'touch':'key';
export function cycleGuideTab(id,step){
  const i=guideTabs.findIndex(tab=>tab.id===id);
  return guideTabs[((i<0?0:i)+step+guideTabs.length)%guideTabs.length].id;
}

const keys=(bindings,id)=>(bindings?.key?.[id]??[]).filter(Boolean);
const keyCaps=(bindings,id)=>keys(bindings,id).map(code=>keyName(code,true));
const padIndex=(bindings,id)=>bindings?.pad?.[id];

const xrRows=()=>[
  {id:'move',hand:'left',part:'stick',chip:'스틱',label:terms.move},
  {id:'ab',hand:'left',part:'stick',click:true,chip:'L3',label:terms.ab},
  {id:'scan',hand:'left',part:'X',chip:'X',label:terms.scan+' · '+terms.interact},
  {id:'repair',hand:'left',part:'Y',chip:'Y',label:terms.repair},
  {id:'pause',hand:'left',part:'menu',chip:'≡',label:terms.menu},
  {id:'w1',hand:'left',part:'trigger',chip:'트리거',label:terms.w1},
  {id:'w3',hand:'left',part:'grip',chip:'그립',label:terms.w3},
  {id:'look',hand:'right',part:'stick',chip:'스틱',label:terms.heading+' · '+terms.aim},
  {id:'lock',hand:'right',part:'stick',click:true,chip:'R3',label:lockTerms.hard+' 켜기 · 끄기'},
  {id:'fly',hand:'right',part:'A',chip:'A',label:terms.fly},
  {id:'qb',hand:'right',part:'B',chip:'B',label:terms.qb},
  {id:'w0',hand:'right',part:'trigger',chip:'트리거',label:terms.w0},
  {id:'w2',hand:'right',part:'grip',chip:'그립',label:terms.w2},
];
const actionLabels={fly:terms.fly,qb:terms.qb,ab:terms.ab,w0:terms.w0,w1:terms.w1,w2:terms.w2,
  w3:terms.w3,lock:lockTerms.hard+' 켜기 · 끄기',cycle:terms.cycle,repair:terms.repair,scan:terms.scan+' · '+terms.interact,boost:terms.boost,pause:terms.pause};
const keyOrder=['fly','qb','ab','w0','w1','w2','w3','lock','cycle','repair','scan','boost','pause'];

function keyRows(bindings){
  const rows=[
    {id:'move',chips:['forward','left','back','right'].flatMap(id=>keyCaps(bindings,id).slice(0,1)),label:terms.move},
    {id:'look-keys',chips:['lookLeft','lookUp','lookDown','lookRight'].flatMap(id=>keyCaps(bindings,id).slice(0,1)),label:'시점 · 조준(키)'},
  ];
  for(const id of keyOrder){
    if(!Object.hasOwn(bindings.key,id))continue;
    rows.push({id,chips:keyCaps(bindings,id),label:actionLabels[id],...(id==='lock'&&{brief:lockTerms.hard})});
  }
  // The mouse picture: every bound mouse button plus the camera movement itself.
  const mouse=[{id:'look',button:'move',chip:'이동',label:'시점 · 조준'}];
  for(const [id,codes] of Object.entries(bindings.key))for(const code of codes??[]){
    const button=code?.match(/^Mouse([0-4])$/)?.[1];
    if(button!=null&&actionLabels[id])mouse.push({id,button:Number(button),chip:keyName(code,true),label:actionLabels[id]});
  }
  return {rows,mouse};
}

function padCap(bindings,i){
  if(!padFamily(bindings)&&(i===10||i===11))return i===10?'L3':'R3';
  return padName(i,true,bindings);
}
function padRows(bindings){
  const rows=[
    {id:'move',index:10,stick:true,chip:'L 스틱',label:terms.move},
    {id:'look',index:11,stick:true,chip:'R 스틱',label:'시점 · 조준'},
  ];
  for(const id of keyOrder){
    const index=padIndex(bindings,id);
    if(!Number.isInteger(index))continue;
    const label=id==='scan'&&bindings.pad.access!=null?terms.scan:actionLabels[id];
    rows.push({id,index,click:index===10||index===11,chip:padCap(bindings,index),label});
  }
  const access=padIndex(bindings,'access');
  if(Number.isInteger(access))rows.push({id:'access',index:access,chip:padCap(bindings,access),label:'조작 · 귀환 길게'});
  return rows;
}

// Positions in a 896 x 414 landscape screen (fractions), matching the shipped touch layout.
const touchLayout=[
  {id:'move',side:'left',chip:'왼쪽 밀기',label:'방향 조절 · 자동 활주',at:[.26,.40],glass:true,size:[.06,.06]},
  {id:'ab',side:'left',chip:'AB',label:terms.ab,at:[.175,.865],size:[.064,.139]},
  {id:'boost',side:'left',chip:'활주',label:'누르는 동안 전진',at:[.073,.865],size:[.064,.139]},
  {id:'w3',side:'left',chip:'좌견',label:terms.w3,at:[.073,.702],size:[.074,.16]},
  {id:'w1',side:'left',chip:'좌수',label:terms.w1,at:[.175,.702],size:[.074,.16]},
  {id:'auto',side:'left',chip:'자동',label:'자동 발사 켜기 · 끄기',at:[.296,.702],size:[.062,.122]},
  {id:'repair',side:'left',chip:'리페어',label:terms.repair,at:[.296,.865],size:[.062,.122]},
  {id:'look',side:'right',chip:'오른쪽 밀기',label:'시야 회전',at:[.74,.40],size:[.06,.06],glass:true},
  {id:'pause',side:'right',chip:'II',label:terms.pause,at:[.964,.074],size:[.049,.106]},
  {id:'cycle',side:'right',chip:'표적 ›',label:terms.cycle,at:[.704,.702],size:[.062,.122]},
  {id:'lock',side:'right',chip:'LOCK',label:lockTerms.hard+' 켜기 · 끄기',at:[.811,.865],size:[.058,.122]},
  {id:'scan',side:'right',chip:'SCAN',label:terms.scan+' · '+terms.interact,at:[.704,.865],size:[.062,.136]},
  {id:'qb',side:'right',chip:'QB',label:terms.qb,at:[.878,.865],size:[.058,.122]},
  {id:'fly',side:'right',chip:'상승',label:terms.fly,at:[.944,.865],size:[.058,.122]},
  {id:'w2',side:'right',chip:'우견',label:terms.w2,at:[.927,.702],size:[.074,.16]},
  {id:'w0',side:'right',chip:'우수',label:terms.w0,at:[.825,.702],size:[.074,.16]},
];

function lockModel(device,bindings,options){
  const lockButton=padIndex(bindings,'lock');
  const hardKey=device==='xr'?'R3':device==='pad'?padCap(bindings,lockButton):
    device==='touch'?'LOCK':keyCaps(bindings,'lock').join(' · ')||'—';
  const cycle=keyCaps(bindings,'cycle').join(' · ');
  const switching={
    key:'마우스 좌우로 튕기기'+(cycle?' · '+cycle:'')+' — 표적 전환',
    pad:'오른쪽 스틱 튕기기(상하좌우) — 표적 전환',
    touch:'오른쪽 좌우 밀기 · 표적 › — 표적 전환',
    xr:'오른쪽 스틱 튕기기(상하좌우) — 표적 전환',
  }[device];
  const lines=[
    {chip:hardKey,text:lockTerms.hard+' 켜기 · 끄기 — 다시 누르면 해제'},
    {text:switching},
    {text:lockTerms.hard+' 중 시점 입력 = 표적 전환 · 자유 시점은 끄고 돌립니다'},
    {text:'표적을 잃으면 LOCK LOST · 자동 전환 없음 · 시점을 움직이면 다시 포착'},
  ];
  if(device==='touch'){
    lines[1].text='오른쪽 빈 곳을 좌우로 밀거나 표적 › 로 전환';
    lines[2].text='자동 발사 · 근접 무장과 발사 시 멈추는 무장은 수동';
    lines[3].text='LOCK LOST · 적이 조준 원에 들어오면 다시 포착';
  }
  let tracking=null;
  if(device==='xr'){
    const selected=Object.hasOwn(trackingNames,options.xrHardTracking)?options.xrHardTracking:'standard';
    lines.push({text:'VR '+lockTerms.hard+': 콕핏이 표적 쪽으로 돌고 머리는 자유'});
    tracking={title:'설정 › VR '+lockTerms.hard+' 자동 추적 세기',selected,
      values:[['standard','기본 · 표적을 따라 돎'],['weak','약 · 초당 15°'],['off','끄기 · 돌지 않음']],
      short:{title:'VR 자동 추적 세기',values:[['standard','기본'],['weak','약 15°/초'],['off','끄기']]}};
  }
  // Headset surfaces keep the diagrams and these short lines; long sentences stay on the flat panel.
  const short=[{chip:hardKey,text:lockTerms.hard+' 켜기 · 끄기'},
    {text:{key:'마우스 좌우 튕기기'+(cycle?' · '+cycle:'')+' = 표적 전환',touch:'오른쪽 좌우 밀기 · 표적 › = 표적 전환'}[device]??'오른 스틱 튕기기(상하좌우) = 표적 전환'},
    {text:device==='touch'?'LOCK LOST · 조준 원 안에서 재포착':'잃으면 LOCK LOST · 자동 전환 없음'}];
  if(tracking)short.push({text:'콕핏이 표적 쪽으로 돌고 머리는 자유'});
  return {hardKey,short,
    soft:{title:lockTerms.soft,lines:['조준 원 안 가까운 적 자동 조준','시점 · 기체 방향은 그대로'],brief:['원 안 가까운 적 자동 조준','시점 · 기체 방향 그대로'],mark:'조준 원'},
    hard:{title:lockTerms.hard,lines:['표적을 화면 가운데 고정','튕기면 그쪽 적으로 전환'],brief:['표적을 가운데 고정','튕기면 그쪽 적으로'],mark:'시점 입력 = 표적 전환'},
    lines,tracking};
}

const notes={
  xr:['머리 = 콕핏 안 자유 시선 · 예비 메뉴 L3+R3 · 활주는 일시정지 › 설정','퀵 부스트 = 이동 방향 · AB는 퀵 부스트 · 사격 · 뒤로 당김 · EN 고갈로 끊김'],
  key:['퀵 부스트 = 이동 방향 · AB는 퀵 부스트 · 사격 · 뒤로 당김 · EN 고갈로 끊김','근접 무장은 누르고 있거나 다시 눌러 연격을 잇습니다.'],
  pad:['퀵 부스트 = 이동 방향 · AB는 퀵 부스트 · 사격 · 뒤로 당김 · EN 고갈로 끊김','근접 무장은 누르고 있거나 다시 눌러 연격을 잇습니다.'],
  touch:['빈 곳과 버튼 모두 처음 닿은 곳이 중심 · 왼쪽은 활주, 오른쪽은 시점','누른 채 밀면 버튼 동작 유지 · 중심으로 돌아오면 이동이나 회전 정지'],
};

export function controlsGuideModel(device='key',bindings=defaultBindings(true),options={}){
  if(!guideTabs.some(tab=>tab.id===device))device='key';
  const model={device,current:options.current??null,tabs:guideTabs,lock:lockModel(device,bindings,options),notes:[...notes[device],'4각 · 공중에서 점프 짧게 누르기 = 호버링 켜기 / 끄기']};
  if(device==='xr')model.rows=xrRows();
  else if(device==='pad'){model.rows=padRows(bindings);model.family=padFamily(bindings);}
  else if(device==='touch')model.rows=touchLayout.map(row=>({...row}));
  else Object.assign(model,keyRows(bindings));
  // Every row the screen names, including the mouse picture on the desktop tab.
  model.count=model.rows.length;
  return model;
}

// Text every row says, used by tests and the accessible description.
export const guideText=model=>[
  ...(model.mouse??[]).map(r=>r.chip+' '+r.label),
  ...model.rows.map(r=>(r.chips?r.chips.join(' '):r.chip)+' '+r.label),
  model.lock.soft.title,...model.lock.soft.lines,model.lock.hard.title,...model.lock.hard.lines,
  ...model.lock.lines.map(l=>(l.chip?l.chip+' ':'')+l.text),
  ...(model.lock.tracking?[model.lock.tracking.title,...model.lock.tracking.values.map(v=>v[1])]:[]),...model.notes];

// ---------- layout ----------

const rect=(x,y,w,h)=>({x,y,w,h});
const overlaps=(a,b,gap=0)=>a.x<b.x+b.w+gap&&a.x+a.w+gap>b.x&&a.y<b.y+b.h+gap&&a.y+a.h+gap>b.y;
function crosses([a,b],[c,d]){
  const o=(p,q,r)=>Math.sign((q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]));
  if([a,b].some(p=>[c,d].some(q=>Math.hypot(p[0]-q[0],p[1]-q[1])<.5)))return false;
  return o(a,b,c)*o(a,b,d)<0&&o(c,d,a)*o(c,d,b)<0;
}
function segmentHitsRect([a,b],r){
  const inside=([x,y])=>x>r.x&&x<r.x+r.w&&y>r.y&&y<r.y+r.h;
  if(inside(a)||inside(b))return true;
  const corners=[[r.x,r.y],[r.x+r.w,r.y],[r.x+r.w,r.y+r.h],[r.x,r.y+r.h]];
  return corners.some((p,i)=>crosses([a,b],[p,corners[(i+1)%4]]));
}

// Label = optional amber chip(s) plus the action text. Returns its width at font f.
// Headset pages enlarge only the chips without Hangul (a lone capital has less ink than a syllable).
const chipFont=(f,text)=>f.chipHangul&&/[가-힣]/u.test(text)?f.chipHangul:f.chip;
function labelWidth(measure,row,f){
  const chips=row.chips??(row.chip?[row.chip]:[]);
  const chipW=chips.reduce((w,c)=>w+measure(c,chipFont(f,c),700)+chipFont(f,c)*.9+4,0);
  return chipW+(chips.length?f.gap??6:0)+measure(row.label,f.label,560);
}

function nearSegment([ax,ay],[bx,by],[px,py]){
  const dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy||1)));
  return Math.hypot(ax+t*dx-px,ay+t*dy-py);
}
function matchSlots(points,targets,markers=[],clearance=0){
  const n=points.length,size=1<<n;
  if(n>12)return Object.assign(points.map((_,i)=>i),{cost:0});
  const cost=new Float64Array(size).fill(Infinity),pick=new Int8Array(size).fill(-1),count=m=>{let c=0;for(;m;m&=m-1)c++;return c;};
  cost[0]=0;
  for(let mask=0;mask<size;mask++){
    if(cost[mask]===Infinity)continue;
    const i=count(mask);if(i>=n)continue;
    for(let j=0;j<n;j++)if(!(mask&1<<j)){
      // Touching another control's marker costs as much as a very long leader; passing near it costs a little.
      let graze=0;
      for(const m of markers){
        if(Math.hypot(m[0]-points[i][0],m[1]-points[i][1])<=1)continue;
        const d=nearSegment(points[i],targets[j],m);
        if(d<clearance*.62)graze+=1e4;else if(d<clearance)graze+=60*(clearance-d);
      }
      const next=mask|1<<j,value=cost[mask]+Math.hypot(points[i][0]-targets[j][0],points[i][1]-targets[j][1])+graze;
      if(value<cost[next]-1e-9){cost[next]=value;pick[next]=j;}
    }
  }
  const order=new Array(n);
  for(let mask=size-1,i=n-1;i>=0;i--){const j=pick[mask];order[i]=j;mask&=~(1<<j);}
  order.cost=cost[size-1];
  // Whether any chosen leader touches another control's marker.
  order.touching=order.some((j,i)=>markers.some(m=>Math.hypot(m[0]-points[i][0],m[1]-points[i][1])>1&&
    nearSegment(points[i],targets[j],m)<clearance*.62));
  return order;
}

// Two columns of labels around a figure. Rows keep the vertical order of their anchors so
// leader lines run as a fan without crossing; the pitch never drops below the label height.
function fan(rows,side,box,edgeX,f,measure,area,markers=[]){
  rows.sort((a,b)=>a.anchor[1]-b.anchor[1]||(side==='left'?b.anchor[0]-a.anchor[0]:a.anchor[0]-b.anchor[0]));
  // Each label starts level with its control and is pushed apart only as far as legibility needs.
  const pitch=Math.max(f.label*1.55,Math.min(f.label*1.8,(area.h-4)/Math.max(1,rows.length)));
  const top=area.y+pitch/2,bottom=area.y+area.h-pitch/2;
  const settle=shift=>{
    const slots=rows.map(r=>Math.min(bottom,Math.max(top,r.anchor[1]+shift)));
    for(let i=1;i<slots.length;i++)slots[i]=Math.max(slots[i],slots[i-1]+pitch);
    if(slots.length&&slots.at(-1)>bottom){
      slots[slots.length-1]=bottom;
      for(let i=slots.length-2;i>=0;i--)slots[i]=Math.min(slots[i],slots[i+1]-pitch);
    }
    return slots;
  };
  // The elbow sits midway between figure and labels, clear of markers near the figure edge.
  const height=Math.max(f.label*1.4,f.chip*(f.chipBox??0)+2),elbow=side==='left'?box.x-Math.max(8,(box.x-edgeX)*.6):box.x+box.w+Math.max(8,(edgeX-box.x-box.w)*.6);
  // Slots go to rows by the shortest total leader length. A minimum Euclidean matching never
  // crosses, so the fan stays clean even when several controls share a row. The column may
  // slide by up to one pitch when that keeps every leader off the other controls' markers.
  let slots,order,best=Infinity;
  for(const step of [0,-.25,.25,-.5,.5,-.75,.75,-1,1]){
    const candidate=settle(step*pitch),points=candidate.map(y=>[elbow,y]);
    const match=matchSlots(rows.map(r=>r.anchor),points,markers,4.5*f.scaleUnit);
    const cost=match.cost+Math.abs(step)*pitch*.5;
    if(cost<best-1e-6){best=cost;slots=candidate;order=match;}
    if(step===0&&!match.touching)break;
  }
  const leader=(row,y)=>[[row.anchor[0],row.anchor[1]],[elbow,y],[side==='left'?edgeX+4:edgeX-4,y]];
  const tangled=(i,j)=>{
    const a=leader(rows[i],slots[order[i]]),b=leader(rows[j],slots[order[j]]);
    return a.slice(1).some((p,m)=>b.slice(1).some((q,n)=>crosses([a[m],p],[b[n],q])));
  };
  // Swap the slots of any two rows whose leaders cross, until the fan is clean.
  for(let pass=0;pass<rows.length*rows.length;pass++){
    let swapped=false;
    for(let i=0;i<rows.length&&!swapped;i++)for(let j=i+1;j<rows.length&&!swapped;j++)
      if(tangled(i,j)){[order[i],order[j]]=[order[j],order[i]];swapped=true;}
    if(!swapped)break;
  }
  return rows.map((row,i)=>{
    const y=slots[order[i]],w=labelWidth(measure,row,f);
    const x=side==='left'?edgeX-w:edgeX;
    return {...row,side,rect:rect(x,y-height/2,w,height),baseline:y,leader:leader(row,y)};
  });
}

function placeFigure(model,area,f,measure){
  const cy=area.y+area.h/2,s=f.scaleUnit;
  const markersOf=rows=>rows.map(r=>r.anchor);
  const widest=rows=>Math.max(0,...rows.map(r=>labelWidth(measure,r,f)));
  const figures=[],labels=[];
  // Figures shrink to leave room for their label columns; the whole group is centred.
  if(model.device==='xr'){
    const left=model.rows.filter(r=>r.hand==='left'),right=model.rows.filter(r=>r.hand==='right');
    const wl=widest(left),wr=widest(right),edge=30*s,gap=60*s;
    const k=Math.max(1.4*s,Math.min(2.25*s,area.h/62,(area.w-wl-wr-2*edge-gap-8*s)/160)),w=80*k,h=55*k;
    const x0=area.x+(area.w-(wl+edge+w+gap+w+edge+wr))/2+wl+edge;
    for(const [hand,rows0] of [['left',left],['right',right]]){
      const x=hand==='left'?x0:x0+w+gap,y=cy-h/2-3*k;
      figures.push({kind:'xr',hand,x,y,k,w,h});
      const anchors=questAnchors(hand);
      const rows=rows0.map(r=>({...r,anchor:[x+anchors[r.part][0]*k,y+anchors[r.part][1]*k]}));
      labels.push(...fan(rows,hand,rect(x,y,w,h),hand==='left'?x-edge:x+w+edge,f,measure,area,markersOf(rows)));
    }
  }else if(model.device==='pad'){
    const points=padAnchors(model.family),sided=model.rows.map(r=>({...r,side:points[r.index][0]<40?'left':'right'}));
    const wl=widest(sided.filter(r=>r.side==='left')),wr=widest(sided.filter(r=>r.side==='right')),edge=26*s;
    const k=Math.max(2*s,Math.min(3.35*s,area.h/54,(area.w-wl-wr-2*edge-8*s)/80)),w=80*k,h=50*k;
    const x=area.x+(area.w-(wl+edge+w+edge+wr))/2+wl+edge,y=cy-h/2;
    figures.push({kind:'pad',family:model.family,x,y,k,w,h});
    const box=rect(x,y,w,h),rows=sided.map(r=>({...r,anchor:[x+points[r.index][0]*k,y+points[r.index][1]*k]}));
    for(const side of ['left','right'])labels.push(...fan(rows.filter(r=>r.side===side),side,box,
      side==='left'?x-edge:x+w+edge,f,measure,area,markersOf(rows)));
  }else if(model.device==='touch'){
    const wl=widest(model.rows.filter(r=>r.side==='left')),wr=widest(model.rows.filter(r=>r.side==='right')),edge=24*s;
    const w=Math.min((Math.min(area.h-10*s,190*s))*896/414,area.w-wl-wr-2*edge-8*s),h=w*414/896;
    const x=area.x+(area.w-(wl+edge+w+edge+wr))/2+wl+edge,y=cy-h/2;
    figures.push({kind:'touch',x,y,w,h});
    const box=rect(x,y,w,h),rows=model.rows.map(r=>({...r,anchor:[x+r.at[0]*w,y+r.at[1]*h]}));
    for(const side of ['left','right'])labels.push(...fan(rows.filter(r=>r.side===side),side,box,
      side==='left'?x-edge:x+w+edge,f,measure,area,markersOf(rows)));
  }else{
    // Mouse on the left with its own labels, the key table on the right.
    const k=Math.min(2.3*s,area.h/60),w=80*k,h=55*k,x=area.x+6*s,y=cy-h/2;
    figures.push({kind:'mouse',x,y,k,w,h,side:model.mouse.filter(m=>m.button===3||m.button===4).map(m=>m.button)});
    const anchor=b=>b==='move'?mouseAnchors.move:b===3?[19,25]:b===4?[19,34]:mouseAnchors[b];
    const rows=model.mouse.map(m=>({...m,anchor:[x+anchor(m.button)[0]*k,y+anchor(m.button)[1]*k]}));
    const mouseLabels=fan(rows,'right',rect(x,y,w,h),x+w+22*s,f,measure,area,markersOf(rows));
    labels.push(...mouseLabels);
    const tableX=Math.max(...mouseLabels.map(l=>l.rect.x+l.rect.w))+30*s;
    const columns=2,perColumn=Math.ceil(model.rows.length/columns),colW=(area.x+area.w-tableX)/columns;
    const pitch=Math.min(f.label*2,(area.h-4)/perColumn);
    model.rows.forEach((row0,i)=>{
      // The headset table uses the short name; the lock-on panel beside it says 켜기 · 끄기.
      const row=f.compact&&row0.brief?{...row0,label:row0.brief}:row0;
      const col=Math.floor(i/perColumn),line=i%perColumn,baseline=area.y+pitch*(line+.5)+(area.h-pitch*perColumn)/2;
      // A rebound action with long key names shrinks its own row a little rather than overflow.
      const room=colW-10*s,natural=labelWidth(measure,row,f),shrink=Math.max(f.compact?.7:.8,Math.min(1,room/natural));
      const w=natural*shrink,x0=tableX+col*colW;
      labels.push({...row,side:'table',rect:rect(x0,baseline-f.label*.7,w,f.label*1.4),baseline,leader:null,maxWidth:room,shrink});
    });
  }
  return {figures,labels};
}

// Wrap one line of copy into lines no wider than width.
function wrapCopy(measure,text,size,weight,width){
  const out=[];let line='';
  for(const word of text.split(' ')){
    const next=line?line+' '+word:word;
    if(line&&measure(next,size,weight)>width){out.push(line);line=word;}else line=next;
  }
  if(line)out.push(line);
  return out;
}

export function layoutControlsGuide(model,measure,{width=guideSize.width,scale=width/guideSize.width,tabs=true,hint='',fontScale=1,compact=false}={}){
  // fontScale enlarges type alone (the headset surfaces); geometry follows the width.
  const s=scale,f=Object.fromEntries(Object.entries(guideFont).map(([k,v])=>[k,v*s*fontScale]));f.scaleUnit=s;f.compact=compact;
  const W=guideSize.width*s,header=tabs?Math.max(guideSize.header*s,f.tab*2.4):0;
  const out={width:W,scale:s,font:f,tabs:[],figures:[],labels:[],texts:[],boxes:[],problems:[]};
  if(tabs){
    out.texts.push({text:'조작 안내',x:0,y:header*.58,size:f.head,weight:760,color:guideInk.text});
    let x=measure('조작 안내',f.head,760)+26*s;
    for(const tab of model.tabs){
      const w=measure(tab.label,f.tab,700)+34*s;
      out.tabs.push({...tab,rect:rect(x,4*s,w,header-10*s),active:tab.id===model.device,current:tab.id===model.current});
      x+=w+8*s;
    }
    if(hint){
      const w=measure(hint,f.small,600);
      out.texts.push({text:hint,x:W,y:header*.58,size:f.small,weight:600,color:guideInk.dim,align:'right',width:w});
      if(W-w<x+8*s)out.problems.push('hint overlaps tabs');
    }
  }
  const column=model.device==='key'?Math.ceil(model.rows.length/2):Math.max(...['left','right'].map(side=>
    model.rows.filter(r=>(r.side??r.hand??'')===side||model.device==='pad'&&(side==='left')===(padAnchors(model.family)[r.index][0]<40)).length));
  // The device band is as tall as its longest label column or its figure needs, no taller.
  const figureNeed={xr:140,pad:178,touch:196,key:140}[model.device]*s;
  const deviceArea=rect(0,header+4*s,W,Math.max(figureNeed,column*f.label*1.55+6*s));
  const placed=placeFigure(model,deviceArea,f,measure);
  out.figures=placed.figures;out.labels=placed.labels;
  // Lock-on: two diagrams and the text column, then the notes.
  // Diagram boxes grow with the type so their captions keep one box width.
  const unit=Math.max(1,f.line/(guideFont.line*s)*.82),top=deviceArea.y+deviceArea.h+8*s,boxW=212*s*unit,boxH=112*s*unit;
  for(const [i,kind] of ['soft','hard'].entries()){
    const x=i*(boxW+16*s),lock=model.lock[kind];
    out.boxes.push({kind,rect:rect(x,top,boxW,boxH),title:lock.title,mark:lock.mark,unit});
    (compact?lock.brief:lock.lines).forEach((line,j)=>out.texts.push({text:line,x,y:top+boxH+(j+1)*f.line*1.36,size:f.line,weight:560,color:guideInk.dim,maxWidth:boxW,box:kind,
      width:measure(line,f.line,560)}));
  }
  const textX=2*(boxW+16*s)+8*s,textW=W-textX;
  let y=top+f.line*.95;
  const add=(text,size,weight,color,chip)=>{
    const chipW=chip?measure(chip,f.chip,700)+f.chip*.9+10*s:0;
    for(const [n,line] of wrapCopy(measure,text,size,weight,textW-chipW).entries()){
      out.texts.push({text:line,x:textX+chipW,y,size,weight,color,chip:n?null:chip,maxWidth:textW-chipW,width:measure(line,size,weight)});
      y+=size*1.42;
    }
  };
  for(const line of compact?model.lock.short:model.lock.lines)add(line.text,f.line,line.chip?650:560,line.chip?guideInk.text:guideInk.dim,line.chip);
  if(model.lock.tracking){
    const t=compact?{...model.lock.tracking,...model.lock.tracking.short}:model.lock.tracking;
    add(t.title,f.small,600,guideInk.cyan);
    out.tracking={y,values:t.values.map(([id,label])=>({id,label,selected:id===t.selected}))};
    let x=textX;
    for(const value of out.tracking.values){
      const w=measure(value.label,f.small,650)+18*s;
      value.rect=rect(x,y-f.small*.6,w,f.small*1.45);x+=w+8*s;
      if(x-8*s>W)out.problems.push('tracking choices clipped');
    }
    y+=f.small*1.75;
  }
  if(!compact)for(const note of model.notes)add(note,f.small,520,guideInk.dim);
  out.height=Math.max(y,top+boxH+3*f.line*1.36)+4*s;
  out.deviceArea=deviceArea;
  out.problems.push(...checkLayout(out));
  return out;
}

// Overlap and clipping audit, used by the painter (debug), the Node tests and the captures.
export function checkLayout(out){
  const problems=[],W=out.width;
  const textRect=t=>{
    const w=Math.min(t.width??t.maxWidth??0,t.maxWidth??Infinity);
    return rect(t.align==='right'?t.x-w:t.x,t.y-t.size*.75,w,t.size*1.5);
  };
  for(const l of out.labels){
    const r=l.rect;
    if(r.x<-.5||r.x+r.w>W+.5)problems.push('clipped label '+l.id+' '+Math.round(r.x)+'..'+Math.round(r.x+r.w)+' of '+Math.round(W));
    if(l.maxWidth&&r.w>l.maxWidth+.5)problems.push('label wider than its column '+l.id);
    if(out.deviceArea&&(r.y<out.deviceArea.y-.5||r.y+r.h>out.deviceArea.y+out.deviceArea.h+.5))problems.push('label outside the device area '+l.id);
    for(const b of out.boxes)if(overlaps(r,b.rect))problems.push('label over lock box '+l.id);
  }
  for(let i=0;i<out.labels.length;i++)for(let j=i+1;j<out.labels.length;j++)
    if(overlaps(out.labels[i].rect,out.labels[j].rect,1))problems.push('labels overlap '+out.labels[i].id+'/'+out.labels[j].id);
  const leaders=out.labels.filter(l=>l.leader).flatMap(l=>l.leader.slice(1).map((p,i)=>({id:l.id,seg:[l.leader[i],p]})));
  for(let i=0;i<leaders.length;i++)for(let j=i+1;j<leaders.length;j++)
    if(leaders[i].id!==leaders[j].id&&crosses(leaders[i].seg,leaders[j].seg))problems.push('leaders cross '+leaders[i].id+'/'+leaders[j].id);
  for(const {id,seg} of leaders)for(const l of out.labels)
    if(l.id!==id&&segmentHitsRect(seg,l.rect))problems.push('leader '+id+' runs through label '+l.id);
  // A leader must not pass over another control's marker (shared anchors, like stick and L3, are one control).
  const near=([[ax,ay],[bx,by]],[px,py])=>{
    const dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy||1)));
    return Math.hypot(ax+t*dx-px,ay+t*dy-py);
  };
  const markers=out.labels.filter(l=>l.leader).map(l=>({id:l.id,at:l.leader[0]}));
  for(const {id,seg} of leaders){
    const own=markers.find(m=>m.id===id).at;
    for(const m of markers)if(m.id!==id&&Math.hypot(m.at[0]-own[0],m.at[1]-own[1])>1&&near(seg,m.at)<2.6*out.scale)
      problems.push('leader '+id+' passes over '+m.id);
  }
  const blocks=[...out.labels.map(l=>l.rect),...out.boxes.map(b=>b.rect),...out.tabs.map(t=>t.rect),
    ...(out.tracking?.values.map(v=>v.rect)??[])];
  for(const t of out.texts){
    const r=textRect(t);
    if(r.x<-.5||r.x+r.w>W+.5||t.y+t.size*.75>out.height+.5)problems.push('clipped text '+t.text.slice(0,12));
    if(t.maxWidth&&t.width>t.maxWidth+.5)problems.push('squeezed text '+t.text.slice(0,12));
    for(const b of blocks)if(overlaps(r,b,-1))problems.push('text over block '+t.text.slice(0,12));
  }
  for(const f of out.figures)if(f.x<-.5||f.x+f.w>W+.5)problems.push('clipped figure '+f.kind);
  return problems;
}

// ---------- painter ----------

function glow(c,on,color=guideInk.glow,blur=4){c.shadowColor=on?color:'transparent';c.shadowBlur=on?blur:0;}
function write(c,text,x,y,size,weight,color,align='left',maxWidth){
  c.font=weight+' '+size+'px '+family;c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';
  if(maxWidth)c.fillText(text,x,y,maxWidth);else c.fillText(text,x,y);
}
function chipAt(c,text,x,y,f,s){
  const size=chipFont(f,text);
  c.font='700 '+size+'px '+family;
  const w=c.measureText(text).width+size*.9,h=size*(f.chipBox??1.42);
  c.lineWidth=1.1*s;c.strokeStyle=guideInk.amber;c.globalAlpha=.85;
  c.beginPath();c.roundRect(x,y-h/2,w,h,2.5*s);c.stroke();c.globalAlpha=1;
  write(c,text,x+w/2,y+.5*s,size,700,guideInk.amber,'center');
  return w+4;
}
function drawLabel(c,l,f,s){
  if(l.shrink&&l.shrink<1)f={...f,chip:f.chip*l.shrink,label:f.label*l.shrink};
  const chips=l.chips??(l.chip?[l.chip]:[]),y=l.baseline;
  const gap=chips.length?f.gap??6:0;
  const chipW=chips.reduce((w,t)=>{const size=chipFont(f,t);c.font='700 '+size+'px '+family;return w+c.measureText(t).width+size*.9+4;},0)+gap;
  const right=l.side==='left';
  // Chips sit on the leader side so a column of controls lines up along the figure.
  // The gap between text and chips sits on the text side.
  let x=right?l.rect.x+l.rect.w-chipW+gap:l.rect.x;
  for(const t of chips)x+=chipAt(c,t,x,y,f,s);
  write(c,l.label,right?l.rect.x+l.rect.w-chipW:l.rect.x+chipW,y,f.label,560,guideInk.text,right?'right':'left');
}
function drawLeader(c,l,s){
  const [[ax,ay],...rest]=l.leader;
  c.strokeStyle=guideInk.faint;c.lineWidth=1*s;
  c.beginPath();c.moveTo(ax,ay);for(const [x,y] of rest)c.lineTo(x,y);c.stroke();
  c.fillStyle=guideInk.amber;c.beginPath();c.arc(ax,ay,2.2*s,0,2*Math.PI);c.fill();
}
function drawTouch(c,fig,model,s){
  const {x,y,w,h}=fig;
  c.strokeStyle=guideInk.cyan;c.lineWidth=1.2*s;c.globalAlpha=.8;
  c.beginPath();c.roundRect(x,y,w,h,8*s);c.stroke();c.globalAlpha=.35;
  c.beginPath();c.moveTo(x+w*.5-14*s,y+h*.5);c.lineTo(x+w*.5+14*s,y+h*.5);c.moveTo(x+w*.5,y+h*.5-14*s);c.lineTo(x+w*.5,y+h*.5+14*s);c.stroke();
  c.globalAlpha=1;
  for(const r of model.rows){
    const cx=x+r.at[0]*w,cy=y+r.at[1]*h,bw=r.size[0]*w,bh=r.size[1]*h;
    c.strokeStyle=guideInk.cyan;c.lineWidth=1.1*s;
    c.beginPath();
    if(r.glass)continue;
    c.arc(cx,cy,Math.min(bw,bh)/2,0,Math.PI*2);
    c.stroke();
  }
}
function drawMouse(c,fig,s){
  c.save();c.translate(fig.x,fig.y);c.scale(fig.k,fig.k);
  c.lineWidth=1.25*s/fig.k*1.6;c.lineJoin='round';c.lineCap='round';c.strokeStyle=guideInk.cyan;
  drawDeviceOutline(c,{device:'mouse'});
  for(const b of fig.side){const yy=b===3?25:34;c.beginPath();c.roundRect(16,yy-3,6,6,2);c.stroke();}
  c.restore();
}
function drawOutline(c,fig,s){
  if(fig.kind==='mouse'){drawMouse(c,fig,s);return;}
  c.save();c.translate(fig.x,fig.y);c.scale(fig.k,fig.k);
  c.lineWidth=1.25*s/fig.k*1.6;c.lineJoin='round';c.lineCap='round';c.strokeStyle=guideInk.cyan;
  drawDeviceOutline(c,fig.kind==='xr'?{device:'xr',hand:fig.hand,showMenu:true}:{device:'pad',family:fig.family});
  c.restore();
}
function drawCorners(c,r,s,len=10){
  c.beginPath();
  for(const [x,y,dx,dy] of [[r.x,r.y,1,1],[r.x+r.w,r.y,-1,1],[r.x,r.y+r.h,1,-1],[r.x+r.w,r.y+r.h,-1,-1]]){
    c.moveTo(x+dx*len*s,y);c.lineTo(x,y);c.lineTo(x,y+dy*len*s);
  }
  c.stroke();
}
function enemy(c,x,y,s,color=guideInk.cyan,stroke=s){
  c.strokeStyle=color;c.lineWidth=1.3*stroke;c.beginPath();
  c.moveTo(x,y-6*s);c.lineTo(x+6*s,y);c.lineTo(x,y+6*s);c.lineTo(x-6*s,y);c.closePath();c.stroke();
}
function drawLockBox(c,b,f,s0){
  const s=s0*(b.unit??1),{x,y,w,h}=b.rect,cx=x+w/2,cy=b.cy??y+h*.47+2*s;
  c.strokeStyle=guideInk.faint;c.lineWidth=1*s0;drawCorners(c,b.rect,s);
  write(c,b.title,x+8*s,y+f.title*.95,f.title,740,guideInk.amber);
  c.strokeStyle=guideInk.cyan;c.lineWidth=1.2*s0;
  if(b.kind==='soft'){
    // Bore cross, the capture circle, the nearest contact inside it caught by a round mark.
    c.beginPath();c.moveTo(cx-7*s,cy);c.lineTo(cx+7*s,cy);c.moveTo(cx,cy-7*s);c.lineTo(cx,cy+7*s);c.stroke();
    c.setLineDash([4*s,4*s]);c.globalAlpha=.75;c.beginPath();c.arc(cx,cy,32*s,0,2*Math.PI);c.stroke();c.setLineDash([]);c.globalAlpha=1;
    enemy(c,cx+15*s,cy-10*s,s,undefined,s0);enemy(c,cx+70*s,cy+14*s,s,undefined,s0);enemy(c,cx-72*s,cy-8*s,s,undefined,s0);
    c.strokeStyle=guideInk.amber;c.lineWidth=1.4*s0;c.beginPath();c.arc(cx+15*s,cy-10*s,11*s,0,2*Math.PI);c.stroke();
  }else{
    // The target is pulled to the bore; side contacts are reached by a flick.
    c.strokeStyle=guideInk.amber;c.lineWidth=1.4*s0;
    c.beginPath();c.arc(cx,cy,12*s,0,2*Math.PI);c.stroke();
    c.beginPath();c.arc(cx,cy,17*s,-.35,.35);c.stroke();c.beginPath();c.arc(cx,cy,17*s,Math.PI-.35,Math.PI+.35);c.stroke();
    enemy(c,cx,cy,s,guideInk.amber,s0);
    enemy(c,cx-70*s,cy+4*s,s,undefined,s0);enemy(c,cx+70*s,cy-6*s,s,undefined,s0);
    c.strokeStyle=guideInk.cyan;c.lineWidth=1.1*s0;c.globalAlpha=.8;
    for(const d of [-1,1]){
      const ax=cx+d*28*s;c.beginPath();c.moveTo(ax,cy);c.lineTo(ax+d*26*s,cy);
      c.moveTo(ax+d*20*s,cy-5*s);c.lineTo(ax+d*26*s,cy);c.lineTo(ax+d*20*s,cy+5*s);c.stroke();
    }
    c.globalAlpha=1;
  }
  if(b.mark)write(c,b.mark,cx,y+h-f.small*.8,f.small,600,guideInk.cyan,'center',w-12*s);
}

export function drawControlsGuide(c,model,{x=0,y=0,width=guideSize.width,tabs=true,hint='',fontScale=1,compact=false,layout}={}){
  const measure=(text,size,weight)=>{c.font=weight+' '+size+'px '+family;return c.measureText(text).width;};
  const out=layout??layoutControlsGuide(model,measure,{width,tabs,hint,fontScale,compact});
  const s=out.scale,f=out.font;
  c.save();c.translate(x,y);c.lineJoin='round';c.lineCap='round';
  glow(c,true);
  for(const t of out.tabs){
    const {x:tx,y:ty,w,h}=t.rect;
    if(t.active){c.fillStyle='rgba(245,158,11,.10)';c.fillRect(tx,ty,w,h);}
    c.strokeStyle=t.active?guideInk.amber:guideInk.faint;c.lineWidth=(t.active?1.4:1)*s;
    c.beginPath();c.moveTo(tx,ty+h);c.lineTo(tx,ty+5*s);c.lineTo(tx+5*s,ty);c.lineTo(tx+w,ty);c.lineTo(tx+w,ty+h);c.stroke();
    if(t.active){c.lineWidth=2.4*s;c.beginPath();c.moveTo(tx,ty+h);c.lineTo(tx+w,ty+h);c.stroke();}
    write(c,t.label,tx+w/2,ty+h/2+.5*s,f.tab,700,t.active?guideInk.amber:guideInk.cyan,'center');
    if(t.current){c.fillStyle=guideInk.amber;c.beginPath();c.arc(tx+w-7*s,ty+7*s,2.4*s,0,2*Math.PI);c.fill();}
  }
  if(out.tabs.length){
    c.strokeStyle=guideInk.faint;c.lineWidth=1*s;c.beginPath();
    const base=out.tabs[0].rect.y+out.tabs[0].rect.h;c.moveTo(0,base);c.lineTo(out.width,base);c.stroke();
  }
  for(const l of out.labels)if(l.leader)drawLeader(c,l,s);
  for(const fig of out.figures){
    if(fig.kind==='touch')drawTouch(c,fig,model,s);
    else drawOutline(c,fig,s);
  }
  // Re-mark the anchors on top of the outline so each control is visibly the leader's origin.
  c.fillStyle=guideInk.amber;
  for(const l of out.labels)if(l.leader){const [ax,ay]=l.leader[0];c.beginPath();c.arc(ax,ay,2.2*s,0,2*Math.PI);c.fill();}
  glow(c,false);
  for(const l of out.labels)drawLabel(c,l,f,s);
  glow(c,true);
  for(const b of out.boxes)drawLockBox(c,b,f,s);
  glow(c,false);
  for(const t of out.texts){
    let tx=t.x;
    if(t.chip)chipAt(c,t.chip,tx-(c.font='700 '+f.chip+'px '+family,c.measureText(t.chip).width+f.chip*.9+10*s),t.y,f,s);
    write(c,t.text,tx,t.y,t.size,t.weight,t.color,t.align??'left',t.maxWidth);
  }
  if(out.tracking)for(const v of out.tracking.values){
    const r=v.rect;
    c.strokeStyle=v.selected?guideInk.amber:guideInk.faint;c.lineWidth=(v.selected?1.3:1)*s;
    if(v.selected){c.fillStyle='rgba(245,158,11,.10)';c.fillRect(r.x,r.y,r.w,r.h);}
    c.strokeRect(r.x,r.y,r.w,r.h);
    write(c,v.label,r.x+r.w/2,r.y+r.h/2+.5*s,f.small,650,v.selected?guideInk.amber:guideInk.dim,'center');
  }
  c.restore();
  return out;
}

// ---------- flat settings panel ----------

const css=`
.raven-guide{margin:0 0 10px;border-bottom:1px solid #85d8d34d;padding-bottom:8px}
.raven-guide [role=tablist]{display:flex;align-items:flex-end;gap:6px;margin:0 0 4px;border-bottom:1px solid #85d8d375}
.raven-guide h3{margin:0 12px 0 0;align-self:center;font-size:15px;color:#e4f3ef;letter-spacing:.02em}
.raven-guide [role=tab]{min-height:32px;min-width:64px;padding:4px 14px;border:1px solid #85d8d35c;border-bottom:0;background:transparent;color:#85d8d3;
  font:700 13px "Malgun Gothic","Noto Sans KR",system-ui,sans-serif;border-radius:0;clip-path:polygon(6px 0,100% 0,100% 100%,0 100%,0 6px);position:relative}
.raven-guide [role=tab][aria-selected=true]{color:#f59e0b;border-color:#f59e0bcc;background:#f59e0b1a;box-shadow:inset 0 -2px #f59e0b}
.raven-guide [role=tab][data-current]::after{content:"";position:absolute;top:4px;right:4px;width:5px;height:5px;border-radius:50%;background:#f59e0b}
.raven-guide [role=tab]:focus-visible{outline:2px solid #f59e0b;outline-offset:1px}
.raven-guide canvas{display:block;width:100%}
.raven-guide .guide-text{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
[data-campaign="raven"] #panel[data-view="controls"]:has(.raven-guide){width:min(1060px,96vw)}
@media (max-height:540px){
  [data-campaign="raven"] #panel[data-view="controls"]:has(.raven-guide){max-height:calc(100svh - 8px);padding:6px 10px 4px}
  [data-campaign="raven"] #panel[data-view="controls"]:has(.raven-guide) #panel-title{display:none}
  .raven-guide{margin-bottom:6px}.raven-guide [role=tablist]{margin-bottom:2px}
  .raven-guide [role=tab]{min-height:30px;padding:3px 10px;font-size:12px}.raven-guide h3{font-size:13px}}
`;

// Mount the guide at the top of the flat settings panel. `env` supplies the live device, the
// bindings and the VR tracking choice; the canvas repaints whenever any of them changes.
export function mountControlsGuide(root,env){
  root.querySelector(':scope > .raven-guide')?.remove();
  if(!document.getElementById('raven-guide-style')){
    const style=document.createElement('style');style.id='raven-guide-style';style.textContent=css;document.head.append(style);
  }
  const section=document.createElement('section');section.className='raven-guide';section.setAttribute('aria-label','조작 안내');
  const current=env.device();
  let tab=current;
  section.innerHTML='<div role="tablist" aria-label="입력 장치"><h3>조작 안내</h3>'+guideTabs.map(t=>
    '<button type="button" role="tab" data-guide-tab="'+t.id+'"'+(t.id===current?' data-current':'')+'>'+t.label+'</button>').join('')+
    '</div><canvas aria-hidden="true"></canvas><p class="guide-text" aria-live="polite"></p>';
  root.prepend(section);
  const canvas=section.querySelector('canvas'),text=section.querySelector('.guide-text');
  const buttons=[...section.querySelectorAll('[role=tab]')];
  let signature='';
  const paint=()=>{
    if(!section.isConnected)return false;
    // Rows that the title or save flows prepend later still sit below the guide.
    if(root.firstElementChild!==section)root.prepend(section);
    const width=Math.round(canvas.clientWidth||section.clientWidth);
    const bindings=env.bindings(),tracking=env.tracking?.();
    const next=JSON.stringify([tab,width,bindings,padFamily(bindings),tracking,devicePixelRatio]);
    if(next!==signature&&width>0){
      signature=next;
      const model=controlsGuideModel(tab,bindings,{xrHardTracking:tracking,current});
      const measureCtx=canvas.getContext('2d');
      const measure=(t,size,weight)=>{measureCtx.font=weight+' '+size+'px '+family;return measureCtx.measureText(t).width;};
      const layout=layoutControlsGuide(model,measure,{width,tabs:false});
      const ratio=Math.min(2,devicePixelRatio||1),height=Math.ceil(layout.height);
      canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);canvas.style.height=height+'px';
      const c=canvas.getContext('2d');c.setTransform(ratio,0,0,ratio,0,0);c.clearRect(0,0,width,height);
      drawControlsGuide(c,model,{width,tabs:false,layout});
      canvas.dataset.problems=String(layout.problems.length);
      section.dataset.tab=tab;section.guideLayout=layout;
      text.textContent=guideText(model).join(' · ');
      for(const b of buttons){
        const on=b.dataset.guideTab===tab;b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;
      }
    }
    return true;
  };
  const loop=()=>{if(paint())requestAnimationFrame(loop);};
  section.addEventListener('click',e=>{
    const b=e.target.closest('[data-guide-tab]');if(!b)return;
    tab=b.dataset.guideTab;env.cue?.('step');paint();
  });
  section.addEventListener('keydown',e=>{
    if(!e.target.closest('[role=tab]')||!['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();tab=cycleGuideTab(tab,e.key==='ArrowLeft'?-1:1);paint();
    section.querySelector('[data-guide-tab="'+tab+'"]').focus();
  });
  paint();requestAnimationFrame(loop);
  return {section,select(id){tab=id;paint();},get tab(){return tab;}};
}

// ---------- headset pages ----------
// The two XR surfaces show VR controls alone, one page at a time, with type sized for the
// E-07 guard: a string's ink height projected into a 1024 x 930 eye frame (465 px per radian)
// must reach 14 px. Fonts follow from the surface geometry (canvas pixels per radian).

export const headsetPages=[{id:'left',label:'왼손'},{id:'right',label:'오른손'},{id:'lock',label:'록온'}];
export const hangarPage={id:'hangar',label:'격납고'};
export const e07Focal=465,e07Minimum=14;
// Ink height over font size: Hangul fills about .9 em, capitals and digits .72 em.
export const inkRatio=text=>/[가-힣]/u.test(text)?.9:/[gjpqy(]/.test(text)?.95:.72;
// Base font whose Hangul ink lands at `eyePx`; chips are drawn 1.24x so a lone capital matches it.
export const headsetFont=(pxPerRad,eyePx=14.8)=>eyePx*pxPerRad/e07Focal/.9;
export const headsetSurfaces={
  // Cockpit pause page: 1024 x 592 canvas on a 1.3915 m plate (the menu plate x1.15), 1.29 m ahead.
  cockpit:{canvas:[1024,592],inset:[22,11],plate:1.21*1.15,distance:Math.hypot(1.29,.045),hint:'←→ 쪽 · B 뒤로'},
  // Hangar dispatch card: 1322 px of the 1408 px board, 1.597 m wide at 1.962 m.
  board:{width:1322,height:948,boardWidth:1.597,distance:1.962,hint:''},
};
export const surfacePxPerRad=surface=>surface.canvas?surface.canvas[0]/surface.plate*surface.distance:
  1408/surface.boardWidth*surface.distance;
const hangarRows=[['왼 스틱','이동'],['오른 스틱 좌우','30° 회전'],['오른 스틱 밀고 놓기','지점 이동'],
  ['손끝','가까이서 누르기'],['트리거','멀리서 선택'],['≡ 메뉴 · L3+R3','빠른 메뉴']];

export function headsetGuideModel(page='left',{hangar=false,xrHardTracking='standard'}={}){
  const pages=hangar?[...headsetPages,hangarPage]:headsetPages;
  if(!pages.some(p=>p.id===page))page='left';
  const selected=Object.hasOwn(trackingNames,xrHardTracking)?xrHardTracking:'standard';
  const rows=xrRows().filter(r=>r.hand===page).map(r=>r.id==='pause'?{...r,chip:'≡ 메뉴',label:'일시정지'}:r);
  return {device:'xr',page,pages,rows,
    hangar:page==='hangar'?hangarRows.map(([chip,label],i)=>({id:'hangar-'+i,chip,label})):[],
    lock:{
      soft:{title:lockTerms.soft,caption:'가까운 적 자동 조준'},
      hard:{title:lockTerms.hard,caption:'R3 · 표적 가운데 고정'},
      lines:['오른 스틱 튕기기(상하좌우) = 표적 전환','잃으면 LOCK LOST · 자동 전환 없음','콕핏이 표적 쪽으로 돌고 머리는 자유'],
      tracking:{title:'자동 추적 세기',selected,values:[['standard','기본'],['weak','약 15°/초'],['off','끄기']]},
    }};
}
export const cycleHeadsetPage=(model,step)=>{
  const i=model.pages.findIndex(p=>p.id===model.page);
  return model.pages[(i+step+model.pages.length)%model.pages.length].id;
};

export function layoutHeadsetGuide(model,measure,{width,height,pxPerRad,hint='',title='조작 안내'}){
  const F=headsetFont(pxPerRad),s=F/14;
  const f={head:F,tab:F,label:F,chip:F*1.24,chipHangul:F,title:F,line:F,small:F,scaleUnit:s,chipBox:1.16,gap:F*.32};
  const ink=measure.ink??((text,size)=>inkRatio(text)*size);
  const out={width,height,scale:s,font:f,tabs:[],figures:[],labels:[],texts:[],boxes:[],problems:[],headset:true};
  const text=(t,x,y,size,weight,color,extra={})=>{
    const item={text:t,x,y,size,weight,color,width:measure(t,size,weight),...extra};out.texts.push(item);return item;
  };
  // Header: title, page names in the tab places, the input hint at the right.
  const tabH=F*1.62;
  let x=0;
  if(title){x=text(title,0,tabH/2+1,F,760,guideInk.text).width+F*.8;}
  for(const p of model.pages){
    const w=measure(p.label,F,700)+F*1.2;
    out.tabs.push({...p,rect:rect(x,0,w,tabH),active:p.id===model.page});x+=w+F*.3;
  }
  if(hint){
    const t=text(hint,width,tabH/2+1,F,600,guideInk.dim,{align:'right'});
    if(width-t.width<x+F*.3)out.problems.push('hint overlaps the page names');
  }
  const top=tabH+F*.55,area=rect(0,top,width,height-top-F*.15);
  let bottom=top;
  if(model.page==='left'||model.page==='right'){
    // One controller, as large as the page allows. Labels go on one side or both; the largest
    // clean arrangement wins, then the shortest leaders.
    const tries=[];
    const anchors=questAnchors(model.page),edge=F*.9;
    for(const arrangement of model.page==='left'?['left','right','both']:['right','left','both']){
      const sideOf=r=>arrangement==='both'?(anchors[r.part][0]<40?'left':'right'):arrangement;
      const widest=side=>Math.max(0,...model.rows.filter(r=>sideOf(r)===side).map(r=>labelWidth(measure,r,f)));
      const wl=widest('left'),wr=widest('right');
      const room=area.w-wl-wr-(wl?edge:0)-(wr?edge:0)-F*.2;
      const k=Math.max(2,Math.min(area.h/57,room/80)),w=80*k,h=55*k;
      const x0=area.x+(area.w-(wl+(wl?edge:0)+w+(wr?edge:0)+wr))/2+wl+(wl?edge:0),y0=area.y+(area.h-h)/2-2*k;
      const rows=model.rows.map(r=>({...r,anchor:[x0+anchors[r.part][0]*k,y0+anchors[r.part][1]*k]}));
      const labels=[];
      for(const side of ['left','right']){
        const group=rows.filter(r=>sideOf(r)===side);
        if(group.length)labels.push(...fan(group,side,rect(x0,y0,w,h),side==='left'?x0-edge:x0+w+edge,f,measure,area,rows.map(r=>r.anchor)));
      }
      const figures=[{kind:'xr',hand:model.page,x:x0,y:y0,k,w,h}];
      const problems=checkLayout({...out,figures,labels,deviceArea:area,boxes:[]});
      const length=labels.reduce((sum,l)=>sum+l.leader.slice(1).reduce((t,p,i)=>t+Math.hypot(p[0]-l.leader[i][0],p[1]-l.leader[i][1]),0),0);
      tries.push({arrangement,problems,length,figures,labels,k});
    }
    const best=tries.filter(t=>!t.problems.length).sort((a,b)=>b.k-a.k||a.length-b.length)[0]??tries[0];
    Object.assign(out,{figures:best.figures,labels:best.labels,deviceArea:area,arrangement:best.arrangement});
    bottom=Math.max(...out.labels.map(l=>l.rect.y+l.rect.h),best.figures[0].y+best.figures[0].h);
  }else if(model.page==='lock'){
    // The two figures take whatever height the copy below leaves, so the page fills its surface.
    const L=model.lock,gap=F*.6,boxW=(width-gap)/2,copy=F*(.85+1.55*(1+L.lines.length)+.74+.2);
    const boxH=Math.max(F*4.2,Math.min(F*7.4,height-top-copy));
    for(const [i,kind] of ['soft','hard'].entries()){
      const bx=i*(boxW+gap),band=boxH-F*1.9,unit=Math.min(band/2/(36*s),(boxW/2-F*.4)/(80*s));
      out.boxes.push({kind,rect:rect(bx,top,boxW,boxH),title:L[kind].title,mark:'',unit,cy:top+F*1.7+band/2});
      text(L[kind].caption,bx,top+boxH+F*.85,F,600,guideInk.dim,{maxWidth:boxW});
    }
    let y=top+boxH+F*.85+F*1.55;
    for(const line of L.lines){text(line,0,y,F,560,guideInk.text,{maxWidth:width});y+=F*1.55;}
    const t=text(L.tracking.title,0,y+F*.08,F,600,guideInk.cyan);
    let vx=t.width+F*.6;
    out.tracking={y,values:L.tracking.values.map(([id,label])=>{
      const w=measure(label,F,650)+F*.9,v={id,label,selected:id===L.tracking.selected,rect:rect(vx,y-F*.68,w,F*1.42)};
      vx+=w+F*.35;return v;
    })};
    if(vx-F*.35>width)out.problems.push('tracking choices clipped');
    bottom=y+F*.74;
  }else{
    // Hangar walking: one row per control, chip then action, at the same size as the hand pages.
    const pitch=Math.max(F*1.6,Math.min(F*1.9,area.h/model.hangar.length));
    const tall=Math.max(f.label*1.4,f.chip*f.chipBox+2);
    model.hangar.forEach((row,i)=>{
      const baseline=area.y+pitch*(i+.5),w=labelWidth(measure,row,f);
      out.labels.push({...row,side:'table',rect:rect(F*.3,baseline-tall/2,w,tall),baseline,leader:null});
    });
    out.deviceArea=area;
    bottom=area.y+pitch*model.hangar.length;
  }
  if(bottom>height+.5)out.problems.push('page taller than its surface '+Math.round(bottom)+' > '+Math.round(height));
  out.used=bottom;
  out.problems.push(...checkLayout(out));
  // Every string the page draws, with its projected ink height in the E-07 frame.
  const strings=[...out.tabs.map(t=>[t.label,F]),...out.texts.map(t=>[t.text,t.size]),...out.boxes.map(b=>[b.title,F]),
    ...(out.tracking?.values.map(v=>[v.label,F])??[]),
    ...out.labels.flatMap(l=>[[l.label,F],...(l.chips??(l.chip?[l.chip]:[])).map(c=>[c,chipFont(f,c)])])];
  out.glyphs=strings.map(([t,size])=>{const h=ink(t,size);return {text:t,font:+size.toFixed(1),ink:+h.toFixed(2),eyePx:+(h/pxPerRad*e07Focal).toFixed(2)};});
  for(const g of out.glyphs)if(g.eyePx<e07Minimum)out.problems.push('small type '+g.text+' '+g.eyePx);
  return out;
}

export function drawHeadsetGuide(c,model,{x=0,y=0,width,height,pxPerRad,hint='',title='조작 안내',layout}={}){
  const measure=(text,size,weight)=>{c.font=weight+' '+size+'px '+family;return c.measureText(text).width;};
  measure.ink=(text,size)=>{c.font='600 '+size+'px '+family;const m=c.measureText(text);return m.actualBoundingBoxAscent+m.actualBoundingBoxDescent;};
  const out=layout??layoutHeadsetGuide(model,measure,{width,height,pxPerRad,hint,title});
  const s=out.scale,f=out.font;
  c.save();c.translate(x,y);c.lineJoin='round';c.lineCap='round';
  glow(c,true,guideInk.glow,4*s);
  for(const t of out.tabs){
    const {x:tx,y:ty,w,h}=t.rect;
    if(t.active){c.fillStyle='rgba(245,158,11,.10)';c.fillRect(tx,ty,w,h);}
    c.strokeStyle=t.active?guideInk.amber:guideInk.faint;c.lineWidth=(t.active?1.4:1)*s;
    c.beginPath();c.moveTo(tx,ty+h);c.lineTo(tx,ty+5*s);c.lineTo(tx+5*s,ty);c.lineTo(tx+w,ty);c.lineTo(tx+w,ty+h);c.stroke();
    if(t.active){c.lineWidth=2.4*s;c.beginPath();c.moveTo(tx,ty+h);c.lineTo(tx+w,ty+h);c.stroke();}
    write(c,t.label,tx+w/2,ty+h/2+.5*s,f.tab,700,t.active?guideInk.amber:guideInk.cyan,'center');
  }
  if(out.tabs.length){
    c.strokeStyle=guideInk.faint;c.lineWidth=1*s;c.beginPath();
    const base=out.tabs[0].rect.y+out.tabs[0].rect.h;c.moveTo(0,base);c.lineTo(out.width,base);c.stroke();
  }
  for(const l of out.labels)if(l.leader)drawLeader(c,l,s);
  for(const fig of out.figures)drawOutline(c,fig,s);
  c.fillStyle=guideInk.amber;
  for(const l of out.labels)if(l.leader){const [ax,ay]=l.leader[0];c.beginPath();c.arc(ax,ay,2.2*s,0,2*Math.PI);c.fill();}
  glow(c,false);
  for(const l of out.labels)drawLabel(c,l,f,s);
  glow(c,true,guideInk.glow,4*s);
  for(const b of out.boxes)drawLockBox(c,b,f,s);
  glow(c,false);
  for(const t of out.texts)write(c,t.text,t.x,t.y,t.size,t.weight,t.color,t.align??'left',t.maxWidth);
  if(out.tracking)for(const v of out.tracking.values){
    const r=v.rect;
    c.strokeStyle=v.selected?guideInk.amber:guideInk.faint;c.lineWidth=(v.selected?1.3:1)*s;
    if(v.selected){c.fillStyle='rgba(245,158,11,.10)';c.fillRect(r.x,r.y,r.w,r.h);}
    c.strokeRect(r.x,r.y,r.w,r.h);
    write(c,v.label,r.x+r.w/2,r.y+r.h/2+.5*s,f.small,650,v.selected?guideInk.amber:guideInk.dim,'center');
  }
  c.restore();
  return out;
}

// A headset page painted on a canvas surface. `hit` receives the page-name regions for laser pointing.
export function paintHeadsetSurface(c,model,{x,y,width,height,pxPerRad,hint='',hit}){
  const out=drawHeadsetGuide(c,model,{x,y,width,height,pxPerRad,hint});
  for(const t of out.tabs)hit?.('guide/'+t.id,x+t.rect.x,y+t.rect.y,t.rect.w,t.rect.h);
  return out;
}

export const controlsGuide={mount:mountControlsGuide,model:controlsGuideModel,headset:headsetGuideModel,
  paint:paintHeadsetSurface,cycle:cycleHeadsetPage,surfaces:headsetSurfaces,pxPerRad:surfacePxPerRad,device:guideDevice};
