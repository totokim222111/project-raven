// HUD-TOP: one top column under the heading tape (S1 boss rows, S2 status line, S3 scan chips),
// the mission reading above the bore, and the coach band above the vitals, in all three layouts.
import test from 'node:test';
import assert from 'node:assert/strict';
import {cockpitLayout,visorLayout,radioFootprint,topColumnLayout,readingSpot,coachPlacement,coachSize,coachMaxWidth,promptLayout} from '../dist/src/ui/visor-layout.mjs';
import {flightTapeLayout,headingDigitsRect} from '../dist/src/ui/flight-tapes.mjs';
import {drawTopColumn,columnStatus} from '../dist/src/ui/forward-aux.mjs';
import {cockpitInk} from '../dist/src/ui/cockpit-glass.mjs';

const layouts={desktop:visorLayout({width:1270,height:720}),touch:visorLayout({width:896,height:414},{touch:true,radioRadar:true}),xr:cockpitLayout};
const cross=([x,y,w,h],[a,b,c,d])=>Math.min(x+w,a+c)-Math.max(x,a)>.5&&Math.min(y+h,b+d)-Math.max(y,b)>.5;
const local=(box,[x,y,w,h])=>{const s=box.sightScale;return [400+(x-400)*s,250+(y-250)*s,w*s,h*s];};
const digits=box=>headingDigitsRect(box);
const footprint=(box,kind)=>box.footprints.filter(f=>f.kind===kind).map(f=>f.rect);
// Ammo label ink: upper labels have their baseline at sight-local 185, lower at 322, size 20.
const ammoInk=box=>box.projected?
  [[400-78-92,206],[400+78,206],[400-78-92,330],[400+78,330]].map(([x,base])=>[x,base-19,92,21]):
  [[288,'right',185],[512,'left',185],[288,'right',322],[512,'left',322]].map(([x,align,base])=>
  local(box,[align==='right'?x-62:x,base-15,62,17]));

test('the top column sits between the radio lanes, under the heading tape, clear of the bore and the ammo',()=>{
  for(const [name,box] of Object.entries(layouts))for(const rows of [1,2]){
    const col=topColumnLayout(box,{rows}),[x,,w]=col.rect;
    const [ex,,ew]=radioFootprint(box,'enemy'),[ax]=radioFootprint(box,'ally');
    assert.ok(ex+ew<x&&x+w<ax,name+' between radios');
    for(const kind of ['radar','vitals'])for(const rect of footprint(box,kind))
      assert.ok(!cross(col.rect,rect),name+' '+rows+' '+kind);
    // Mission block ink: the active row label on the left, the count right-aligned at its edge.
    const [mx,my,mw,mh]=box.mission,base=my+mh*.62,ms=Math.max(14,10.5/box.scale);
    for(const ink of [[mx+15,base-ms*.82,mw-70,ms*.95],[mx+mw-3-ms*2.2,base-ms*.82,ms*2.2,ms*.95]])
      for(const y of col.rows)assert.ok(!cross([col.x,y-col.size*.45,Math.min(col.width,col.size*7),col.size*.9],ink),name+' S1 name vs mission');
    // Rows and status line clear the ammo labels; the lowest slot keeps to the gap between them.
    const slot=col.s3??col.s2,slotRect=[400-col.slotWidth/2,slot-col.chipSize*.55,col.slotWidth,col.chipSize*1.0];
    for(const rect of ammoInk(box)){
      assert.ok(!cross(slotRect,rect),name+' '+rows+' lowest slot vs ammo');
      for(const y of col.rows)assert.ok(!cross([col.x,y-col.size*.55,col.width,col.size*1.3],rect),name+' row vs ammo');
    }
    const R=box.boreRadius*box.sightScale;
    assert.ok(col.bottom<250-R,name+' above the bore circle');
    // VR-HUD-SIZE: the headset heading row moved above the column, so no layout folds its digits now.
    assert.equal(col.foldHeading,false,name);
    assert.ok(!cross(col.rect,digits(box)),name+' digits');
    assert.equal(col.rows.length,rows);assert.equal(col.merged,rows===2);
  }
  const xr=topColumnLayout(cockpitLayout),xr2=topColumnLayout(cockpitLayout,{rows:2});
  assert.deepEqual([xr.rect[0],xr.rect[2]],[260,280]);
  assert.ok(xr.top>=71.4,'E-03 vertical field');assert.ok(xr.bottom<=185&&xr2.bottom<=185,'ends before the bore (185)');
  assert.equal(xr.size,24);assert.deepEqual([xr.rows[0],xr.s2,xr.s3],[108,143,168]);
  assert.deepEqual([xr2.rows[1],xr2.s2,xr2.s3],[139,174,null]);
  const desk=topColumnLayout(layouts.desktop);
  assert.deepEqual([desk.rows[0],desk.s2,desk.s3,desk.bottom],[layouts.desktop.threats[1],layouts.desktop.threats[1]+25,layouts.desktop.threats[1]+42.5,layouts.desktop.threats[1]+53.5]);
});

test('the reading line and the target tag sit above the bore, off the ammo row; the headset folds a fixed reading into S2',()=>{
  for(const [name,box] of Object.entries(layouts)){
    const scan=Math.max(13,10/(box.sightScale*box.scale)),label=Math.max(13,11/(box.sightScale*box.scale));
    for(const tagged of [false,true]){
      const y=readingSpot(scan,tagged),reading=local(box,[400-120,y-scan*1.25,240,scan*1.7]);
      for(const rect of footprint(box,'weapon'))assert.ok(!cross(reading,rect),name+' reading vs ammo');
      if(tagged){
        const tag=local(box,[400-80,150-label*.82,160,label*1.05]);
        assert.ok(!cross(tag,reading),name+' tag vs reading');
        for(const rect of footprint(box,'weapon'))assert.ok(!cross(tag,rect),name+' tag vs ammo');
      }
    }
    const col=topColumnLayout(box),spot=250+(readingSpot(scan,false)-scan*1.15-250)*box.sightScale;
    assert.equal(col.bottom+3>spot,name==='xr',name+' reading joins S2 only on the headset');
    // ASSIST moved ten units down: between the reading line and the circle.
    const assist=local(box,[400-30,250-box.boreRadius-3-10,60,9]);
    assert.ok(!cross(assist,local(box,[400-120,150-scan*1.25,240,scan*1.7])),name+' assist vs reading');
  }
});

test('the coach band clears the bore, ammo, minimap and vitals with and without a prompt, one or two lines',()=>{
  for(const [name,box] of Object.entries(layouts)){
    const size=coachSize(box),width=coachMaxWidth(box),R=box.boreRadius*box.sightScale;
    const prompts=box.projected?[null,'row']:box.touch?[null]:[null,'box'];
    for(const prompt of prompts)for(const lines of prompt?[1]:[1,2]){
      const place=coachPlacement(box,{lines,size,prompt});
      const rect=[400-width/2,place.top,width,place.bottom-place.top];
      const circle=[400-R-2,250-R-2,2*R+4,2*R+4];
      assert.ok(!cross(rect,circle),[name,prompt,lines,'bore'].join(' '));
      for(const ammo of ammoInk(box))assert.ok(!cross(rect,ammo),[name,prompt,lines,'ammo'].join(' '));
      assert.ok(!cross(rect,box.radar),[name,prompt,lines,'minimap'].join(' '));
      const [vx,vy,vw]=box.vitals;assert.ok(!cross(rect,[vx,vy+4,vw,16]),[name,prompt,lines,'vitals'].join(' '));
      if(prompt){
        const p=promptLayout(box),pr=p.kind==='row'?[300,p.top,200,p.bottom-p.top]:[400-60,p.top,120,p.bottom-p.top];
        assert.ok(!cross(rect,pr),[name,prompt,lines,'prompt'].join(' '));
      }
    }
  }
  // Touch lines are at least as tall as the AP · EN numbers (18 vitals units).
  assert.ok(coachSize(layouts.touch)>=18*layouts.touch.vitalScale-1e-9);
});

function recorder(){
  const calls=[],state={font:'10px sans-serif'};
  const ctx=new Proxy(state,{
    get(target,prop){
      if(prop==='measureText')return text=>{const size=parseFloat(/(\d+(?:\.\d+)?)px/.exec(target.font)?.[1]??10);
        return {width:String(text).length*size*.6,actualBoundingBoxAscent:size*.8,actualBoundingBoxDescent:size*.1};};
      if(prop==='createRadialGradient'||prop==='createLinearGradient')return ()=>({addColorStop(){}});
      if(prop in target)return target[prop];
      return (...args)=>{calls.push([prop,...args]);};
    },
    set(target,prop,value){target[prop]=value;return true;},
  });
  return {ctx,texts:()=>calls.filter(([m])=>m==='fillText').map(([,t])=>String(t))};
}
const golem={id:'shrimp',hp:5000,maxHp:10000,impact:0,stability:100,bossPhase:2,spec:{name:'새우 예수 골렘',boss:{phases:[{at:0},{at:.5}]}},
  intro:{started:true,ended:true,start:0,fillAt:0,fillSeconds:1,card:{name:'새우 예수 골렘'}}};

test('the boss name appears once (S1); a lock moves the range into the S1 label; status keeps its priority',()=>{
  const ink=cockpitInk(0x85d8d3),run={time:10,actor:{x:0,z:0,yaw:0,stagger:0},bosses:[golem],combatComplete:false,stage:{},units:[golem]};
  for(const box of Object.values(layouts)){
    const col=topColumnLayout(box);
    const rec=recorder();
    drawTopColumn(rec.ctx,run,ink,col,{bosses:[golem],status:{kind:'warning',text:'부채꼴 탄막 · 옆으로 이탈',color:'#ffd1aa'},
      scan:{id:'shrimp',name:'새우 예수 골렘',resist:['에너지'],weak:['충격']},lock:{id:'shrimp',distance:37}});
    const texts=rec.texts();
    assert.equal(texts.filter(t=>t.includes('새우 예수 골렘')).length,1,'one name');
    assert.ok(texts.includes('37 m · 50%'),texts.join(' / '));
    assert.ok(texts.includes('부채꼴 탄막 · 옆으로 이탈'));assert.ok(texts.some(t=>t.startsWith('내성')));
    // Unlocked: the phase label.
    const plain=recorder();drawTopColumn(plain.ctx,run,ink,col,{bosses:[golem],status:null,scan:null,lock:null});
    assert.ok(plain.texts().includes('2단계  50%'));
  }
  // Intrusion (danger) > telegraph > fixed reading.
  const reading={text:'판독 중단 · 식별 정보 잠김',color:'#ffcc88'};
  const calm={...run,bosses:[],stage:{mission:null},actor:{...run.actor}};
  assert.equal(columnStatus(calm,0,reading).kind,'reading');
  assert.equal(columnStatus({...calm,bossIntrusion:{pos:{x:0,z:-10}}},0,reading).kind,'intrusion');
});
