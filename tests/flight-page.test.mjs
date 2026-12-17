import test from 'node:test';
import assert from 'node:assert/strict';
import {startupPage,flightPage} from '../dist/src/ui/pressure-panel.mjs';
import {outfit,ContractSortie} from '../dist/src/raven/sortie.mjs';
import {freshProfile} from '../dist/src/raven/profile.mjs';
import {stages} from '../dist/src/raven/missions.mjs';
import {bossShortName} from '../dist/src/raven/boss-combat.mjs';
import {sailings,intercom} from '../dist/src/raven/season.mjs';
import {readFileSync} from 'node:fs';

test('startup tests the installed parts before a sortie exists',()=>{
  const f=outfit(freshProfile());
  const page=startupPage(f);
  assert.ok(page.parked);
  assert.deepEqual(page.sockets.map(p=>p.short),['TK-01','JB-01','API-4',undefined]);
  assert.equal(page.sockets[0].ammo,692);
});
test('display follows input remapping, real ammunition, frame yaw and vertical speed',()=>{
  const run=new ContractSortie(stages[0],outfit(freshProfile()));
  run.actor.yaw=-Math.PI/2;run.actor.vy=-4;
  const a=flightPage(run,[1,0,3,2]);
  assert.deepEqual(a.sockets.map(s=>s.slot),[1,0,3,2]);
  assert.equal(a.sockets[1].ammo,'28/664');assert.ok(a.sockets[2].open);
  assert.equal(a.heading,270);assert.equal(a.rate,-12);
  run.mounts[0].mode='reload';run.mounts[0].cool=.5;run.mounts[0].duration=1;
  run.actor.hovering=true;
  const b=flightPage(run);
  assert.equal(b.drive,'HOVER');
  assert.equal(b.sockets[0].segments,6);
  assert.equal(b.sockets[0].status,'재장전');
});
test('character names and class labels stay distinct on combat glass',()=>{
  assert.equal(bossShortName({name:'뮤즈 · 인피니티 스파크'}),'뮤즈');
  assert.equal(bossShortName({name:'준설대 · 선봉'}),'선봉');
  for(const d of sailings)for(const [name] of Object.values(intercom(d)))assert.doesNotMatch(name,/짱$/);
  const script=readFileSync(new URL('../dist/src/raven/script.mjs',import.meta.url),'utf8');
  assert.doesNotMatch(script,/(?<!배)짱/);
});
