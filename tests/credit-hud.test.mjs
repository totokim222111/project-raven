import test from 'node:test';
import assert from 'node:assert/strict';
import edition from '../dist/src/raven/edition.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {freshProfile,bountyLimits,creditedBounty,report,dockReport,relayReport,observatoryReport,highwayReport,borderReport,
  archiveReport,abyssReport} from '../dist/src/raven/profile.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {checkpointRecord} from '../dist/src/engine/checkpoints.mjs';
import {center} from '../dist/src/engine/space.mjs';

// FLOW-FIX B. The glass shows the credit a kill or an optional goal earns as the debrief will pay it:
// the bounty after the chapter ceiling (creditedBounty) and the bonus from the chapter's own report.
const two=edition.stages[1];
const tick=(r,n=1)=>{for(let i=0;i<n;i++)r.step(idleInput(),1/60);};
const get=(r,id)=>r.units.find(u=>u.id===id);
const kill=(r,id)=>r.hit(get(r,id),1e7,0,'player',center(get(r,id)),1,'beam');
const arrive=(r,site)=>{Object.assign(r.actor,{x:site.x,y:site.height,z:site.z});tick(r,2);};
const launch=(record=null)=>new ContractSortie(two,outfit(freshProfile()),record);

test('a kill pops the bounty the debrief adds, cut at the chapter ceiling, and nothing after it',()=>{
  const r=launch(),[a]=two.waves,feed=r.credit;
  assert.equal(feed.limit,35000);
  arrive(r,a.site);
  const paid=a.targets.filter(id=>get(r,id)?.bounty>0);
  assert.ok(paid.length>=3);
  for(const id of paid.slice(0,2)){
    const before=r.ledger.bounty;kill(r,id);
    assert.equal(feed.pop.amount,r.ledger.bounty-before,id);assert.equal(feed.pop.capped,false);
    tick(r,30);
  }
  // Across the ceiling: only the remaining share, once marked as the ceiling.
  r.bountyEarned=feed.limit-600;
  const crossing=paid[2],before=r.ledger.bounty;kill(r,crossing);
  assert.equal(r.ledger.bounty,feed.limit);
  assert.deepEqual([feed.pop.amount,feed.pop.capped,feed.bounty],[r.ledger.bounty-before,true,feed.limit]);
  assert.equal(feed.pop.amount,600);
  tick(r,30);
  const last=feed.pop;
  for(const id of a.targets.filter(id=>get(r,id)?.hp>0&&get(r,id).bounty>0).slice(0,1))kill(r,id);
  assert.equal(feed.pop,last,'no pop after the ceiling');assert.equal(r.ledger.bounty,feed.limit);
});

test('a bounty-free kill pops nothing; an optional goal pops its name and amount; the totals follow the ledger',()=>{
  const r=launch(),[a,b,c,d]=two.waves,feed=r.credit;
  arrive(r,a.site);for(const id of a.targets)kill(r,id);
  arrive(r,b.site);for(const id of b.targets)kill(r,id);tick(r,40);
  const pop=feed.pop;
  for(const u of r.units.filter(u=>u.type==='server'))kill(r,u.id);
  tick(r,20);
  assert.deepEqual([feed.bonusPop.amount,feed.bonusPop.name],[20000,'가중치 서버']);
  assert.deepEqual([feed.bonus,feed.bounty],[r.ledger.bonus,r.ledger.bounty]);
  arrive(r,c.site);arrive(r,d.site);tick(r,200);
  const before=feed.pop;
  assert.equal(get(r,'alpaca').bounty,0);kill(r,'alpaca');tick(r);
  assert.equal(feed.pop,before,'a bounty-free boss pops nothing');
  assert.ok(pop);
});

test('a checkpoint restart keeps the totals and pays no bounty or bonus twice',()=>{
  const r=launch(),[a,b,c,d]=two.waves;
  arrive(r,a.site);for(const id of a.targets)kill(r,id);
  arrive(r,b.site);for(const id of b.targets)kill(r,id);
  for(const u of r.units.filter(u=>u.type==='server'))kill(r,u.id);
  arrive(r,c.site);arrive(r,d.site);tick(r,30);
  const bounty=r.ledger.bounty,bonus=r.ledger.bonus;
  r.hit(r.actor,1e7,0,'enemy',center(r.actor));tick(r);
  const next=launch(checkpointRecord(r));
  assert.deepEqual([next.credit.bounty,next.credit.bonus,next.ledger.bounty,next.ledger.bonus],[bounty,bonus,bounty,bonus]);
  tick(next,60);
  assert.deepEqual([next.credit.pop,next.credit.bonusPop],[null,null]);
  // Every enemy already paid stays down; the restored ledger keeps the same bounty.
  assert.ok(a.targets.every(id=>!get(next,id)||get(next,id).hp===0));
  assert.equal(next.ledger.bounty,bounty);
});

test('the settlement reads the same ceilings as before (one table now)',()=>{
  assert.deepEqual({...bountyLimits},{1:25000,2:35000,3:40000,4:45000,5:45000,6:50000,7:45000,8:55000,9:60000,10:50000,11:49000,12:64000,13:70000,14:75000,15:50000,16:60000,17:60000,18:70000,19:80000,20:60000});
  const run=flags=>({id:'t',stats:{ap:10000,repairKits:3},p:{ap:10000,kits:3},flags,bounty:1e6,ammoCost:0,time:600,kills:1});
  const reports=[[report,{box:true,ace:true}],[dockReport,{servers:true,workshop:true}],[relayReport,{antennas:3,nonlethal:true}],
    [observatoryReport,{projectors:4,library:true}],[highwayReport,{cargo:3,chip:true,grok:true,toll:true}],
    [borderReport,{terminals:true,observation:true}],[archiveReport,{terminals:true,stealth:true}],[abyssReport,{valves:true,supply:true}]];
  // The totals the release paid before (27092048) for the same inputs.
  const gross=[210000,235000,299000,364000,445000,444000,495000,530000];
  reports.forEach(([fn,flags],i)=>{
    const r=fn(run(flags));
    assert.equal(r.bounty,bountyLimits[i+1]);assert.equal(r.bounty,creditedBounty(i+1,1e6));
    assert.equal(r.gross,gross[i],fn.name);
  });
});
