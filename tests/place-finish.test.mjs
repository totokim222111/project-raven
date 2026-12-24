// The harbour's fixed lamps, the dust in the air and the sky pictures: numbers the pictures depend on.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {poolsOfLight,standing,chartWidth} from '../dist/src/render/lamp-chart.mjs';
import {puffCode} from '../dist/src/render/air-dust.mjs';
import {skyMood} from '../dist/src/raven/cloudscape.mjs';

const lamp=(x,y,z,size=2.3,[r,g,b]=[1,.8,.6],blink=0)=>[x,y,z,r,g,b,size,blink];
const field=list=>({data:new Float32Array(list.flat()),count:list.length});
const light=(chart,x,z,length=320,offset=0)=>{
  const i=Math.floor((x/chartWidth+.5)*chart.width),j=Math.floor(((z+offset)/length+.5)*chart.height),k=4*(j*chart.width+i);
  return [...chart.pixels.slice(k,k+4)].map((v,c)=>c<3?4*(v/255)**2:v/255*56-8);
};

test('Lamps | a post lights the floor under it and fades with distance',async()=>{
  const chart=await poolsOfLight({lamps:field([lamp(10,14,-20)]),solids:[]});
  const at=[0,6,12,20,45].map(d=>light(chart,10+d,-20)[1]);
  for(let i=1;i<at.length;i++)assert.ok(at[i]<at[i-1],at.join(' '));
  assert.ok(at[0]>.25&&at[0]<2.5,'under the lamp '+at[0]);
  assert.equal(at.at(-1),0);
  assert.ok(Math.abs(light(chart,10,-20)[3]-14)<.5,'the chart remembers how high the lamp hangs');
});
test('Lamps | a container between lamp and floor throws a shadow, a roof overhead does not',async()=>{
  const wall={shape:'box',x:16,z:-20,w:2,d:12,h:9,bottom:0},roof={shape:'box',x:16,z:-20,w:40,d:40,h:12,bottom:11};
  const open=await poolsOfLight({lamps:field([lamp(10,10,-20)]),solids:[roof]});
  const shut=await poolsOfLight({lamps:field([lamp(10,10,-20)]),solids:[wall,roof]});
  assert.ok(light(open,21,-20)[1]>.03);
  assert.ok(light(shut,21,-20)[1]<light(open,21,-20)[1]*.2);
  assert.ok(Math.abs(light(shut,4,-20)[1]-light(open,4,-20)[1])<.02,'the near side keeps its light');
});
test('Lamps | red obstruction lights and blinkers do not paint the harbour',async()=>{
  const red=await poolsOfLight({lamps:field([lamp(0,9,0,2.9,[1,.05,.01]),lamp(40,9,0,2.9,[1,.8,.6],1)]),solids:[]});
  assert.ok(light(red,0,0)[0]<.12);
  assert.equal(light(red,40,0)[1],0);
});
test('Lamps | stacked and turned solids are read as they stand',async()=>{
  const turned={x:0,z:0,w:20,d:2,h:3,bottom:0,yaw:Math.PI/2},upper={x:0,z:0,w:4,d:4,h:6,bottom:3},free={x:30,z:0,w:6,d:6,h:9,bottom:7};
  const ground=await standing([upper,free,turned],512,512,320,0),cell=320/512;
  const h=(x,z)=>ground[Math.floor((z+160)/cell)*512+Math.floor((x+160)/cell)];
  assert.equal(h(0,8),3);assert.equal(h(8,0),0);assert.equal(h(0,0),6);assert.equal(h(30,0),0);
});
test('Lamps | the outer harbour chart follows its own length and offset',async()=>{
  const chart=await poolsOfLight({lamps:field([lamp(0,12,-250)]),solids:[],length:464,offset:96});
  assert.equal(chart.width,512);assert.equal(chart.height,Math.round(512*464/320));
  assert.ok(light(chart,0,-250,464,96)[1]>.25);
  const small=await poolsOfLight({lamps:field([lamp(0,12,-250)]),solids:[],length:464,offset:96,low:true});
  assert.equal(small.width,256);
});
test('Dust | a puff keeps its age and its culling size honest',()=>{
  for(const seed of [0,.3,.999,7.41,-3.2])for(const age of [0,.25,.5,.99,1.4]){
    const code=(puffCode(seed,age)-1)*64;
    assert.ok(puffCode(seed,age)>=1&&puffCode(seed,age)<1.7);
    assert.ok(Math.abs((code-Math.floor(code+1e-9))*1.0204-Math.min(1,Math.max(0,age)))<.02);
  }
});
test('Sky | all thirty chapters have a mood and their picture, and the headset copy is made on the device',()=>{
  for(let n=1;n<=30;n++){
    const mood=skyMood(n),id=String(n).padStart(2,'0');
    assert.equal(mood.length,5);assert.ok(mood.every(Number.isFinite));
    const ships=name=>existsSync(new URL('../dist/assets/flight/tide/'+name+'.webp',import.meta.url));
    assert.ok(ships('clouds'+id),'clouds'+id);
    assert.ok(!ships('clouds'+id+'-m')&&!ships('radiance'+id),'a second copy counts against the file limit');
  }
});
test('Shaders | the headset never asks for a texture gradient, a mirror or a grain lookup it does not have',()=>{
  const place=readFileSync(new URL('../dist/src/render/place-light.mjs',import.meta.url),'utf8');
  const lite=place.slice(place.indexOf('export const placeShader'));
  const heavy=[...lite.matchAll(/#ifndef PLACE_LITE([\s\S]*?)#(?:endif|else)/g)].map(m=>m[1]).join('');
  const light=lite.match(/#ifdef PLACE_LITE\r?\n\/\/ The full question([\s\S]*?)#else([\s\S]*?)#endif/);
  for(const name of ['placeGrain','placeView','hullZ','fleetZ'])
    assert.equal(lite.split(new RegExp('uniform[^;]*\\b'+name+'\\b')).length,(heavy+light[2]).split(new RegExp('uniform[^;]*\\b'+name+'\\b')).length,name);
  // The one thing a light hull does ask is whether it stands under a roof: two reads, no filter taps.
  assert.equal(light[1].match(/texture2D\(/g).length,2);
  assert.doesNotMatch(light[1],/textureGrad|textureLod|placeGate/);
});
