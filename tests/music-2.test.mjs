// MUSIC-2: ACID-309 score keys, chapter tracks and boss temperament (user picks 12-09).
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,statSync} from 'node:fs';
import {scoreTracks} from '../dist/src/engine/score-player.mjs';
import {ContractSortie} from '../dist/src/raven/sortie.mjs';

const resolve=(key,self)=>ContractSortie.prototype.scoreTrack.call(self,key);
const run=(stage,units=[])=>({stage,units});
const boss=(id,type,name,extra={})=>({id,hp:1,intro:{started:true,ended:false,type},...extra,cue:{type,card:{name}}});
const staged=(episode,list)=>run({episode,intro:Object.fromEntries(list.map(u=>[u.id,u.cue]))},list);

test('every ACID-309 key ships as a real MP3 in the build',()=>{
  const keys=Object.keys(scoreTracks).filter(k=>scoreTracks[k].file.startsWith('music/'));
  for(const k of ['title','hangar','patrol','event','result','boss-ace-a','boss-ace-b','boss-giant','arena',
    ...Array.from({length:24},(_,i)=>'stage'+String(i+1).padStart(2,'0'))])assert.ok(keys.includes(k),k);
  for(const k of keys){
    const file=new URL('../dist/assets/audio/'+scoreTracks[k].file+'.mp3',import.meta.url);
    assert.ok(existsSync(file)&&statSync(file).size>200000,k);
    assert.ok(scoreTracks[k].loopStart>0&&scoreTracks[k].level>0,k);
  }
});

test('each chapter fights to its own track; arenas use the arena track',()=>{
  for(let n=1;n<=24;n++)assert.equal(resolve('combat',run({episode:n})),'stage'+String(n).padStart(2,'0'));
  assert.equal(resolve('combat',run({episode:99})),'combat');
  assert.equal(resolve('combat',run({arenaRank:'A'})),'arena');
  assert.equal(resolve('boss',run({arenaRank:'C'})),'arena');
  assert.equal(resolve('patrol',run({episode:3})),'patrol');
  assert.equal(resolve('event',run({episode:3})),'event');
});

test('boss temperament: giants B3, calm or modern pilots A, fiery or berserk pilots B',()=>{
  assert.equal(resolve('boss',staged(10,[boss('c01','B3','C-01 자동 폐기망')])),'boss-giant');
  for(const name of ['클로드','젬','지피','엑사원','소네트','미스트랄','퀜'])
    assert.equal(resolve('boss',staged(7,[boss('b','B2',name)])),'boss-ace-a',name);
  for(const name of ['라마','그록','알파카','미드저니','뮤즈'])
    assert.equal(resolve('boss',staged(9,[boss('b','B2',name)])),'boss-ace-b',name);
  const named=staged(13,[boss('b','B2','새 보스')]);named.stage.intro.b.musicTrack='boss-ace-b';
  assert.equal(resolve('boss',named),'boss-ace-b');
});
