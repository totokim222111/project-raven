// COMMON-0: one probe of everything chapters 1-8 settle, unlock, save, show and sell. The fixture
// (tests/chapter-golden.json) was written by this probe against the 1397ff6d release (before the chapter
// registry); chapter-registry.test.mjs runs it against the current dist and asks for the same bytes.
// Rows that name a chapter past 8 are left out on purpose: they change when chapter 9 ships.
export async function chapterProbe(root){
  const load=rel=>import(new URL(rel,root).href);
  const profile=await load('src/raven/profile.mjs');
  const parts=await load('src/raven/parts.mjs');
  const script=await load('src/raven/script.mjs');
  const {default:edition}=await load('src/raven/edition.mjs');
  const reports=[profile.report,profile.dockReport,profile.relayReport,profile.observatoryReport,profile.highwayReport,
    profile.borderReport,profile.archiveReport,profile.abyssReport];
  const flagSets={
    1:[{},{box:true},{relic:true},{ace:true},{box:true,relic:true,ace:true}],
    2:[{},{servers:true},{workshop:true},{servers:true,workshop:true}],
    3:[0,1,2,3].flatMap(antennas=>[{antennas,nonlethal:false},{antennas,nonlethal:true}]),
    4:[0,1,2,3,4].flatMap(projectors=>[{projectors,library:false},{projectors,library:true}]),
    5:[0,1,2,3].flatMap(cargo=>[{cargo,chip:false,grok:false,toll:false},{cargo,chip:true,grok:true,toll:true},{cargo,chip:true,grok:false,toll:false}]),
    6:[{},{terminals:true},{observation:true},{terminals:true,observation:true}],
    7:[{},{terminals:true},{stealth:true},{terminals:true,stealth:true}],
    8:[{},{valves:true},{supply:true},{valves:true,supply:true}],
  };
  const economies=[
    {stats:{ap:10000,repairKits:3},p:{ap:10000,kits:3},bounty:0,ammoCost:0,time:100,kills:3},
    {stats:{ap:10000,repairKits:4},p:{ap:4200,kits:1},bounty:1e6,emplacementBounty:12000,ammoCost:12345.6,time:2000,kills:41},
    {stats:{ap:12000},p:{ap:11000,kits:2},bounty:30000,emplacementBounty:4000,ammoCost:5000.4,time:640,kills:17},
  ];
  let serial=0;
  const run=(n,flags,e)=>({id:'golden-'+n+'-'+(++serial),flags,...structuredClone(e)});
  const out={reports:{},settle:[],loads:[],shop:[],arena:[],briefs:{},results:{},contracts:script.contracts};
  for(let n=1;n<=8;n++)out.reports[n]=flagSets[n].flatMap(flags=>economies.map(e=>JSON.stringify(reports[n-1](run(n,flags,e)))));
  // Settlement sequences: every chapter in order (with and without the arena ladder), repeats and refusals.
  const best=n=>reports[n-1](run(n,flagSets[n].at(n===5?1+3*3:-1),economies[0]));
  const worst=n=>reports[n-1](run(n,flagSets[n][0],economies[1]));
  const arenaAfter={2:[18,17,16],3:[13,12],4:[15],5:['05-EX'],6:[11,10],7:['07-EX'],8:[5]};
  const saves=[];
  for(const [label,pick,ladder] of [['best+arena',best,true],['worst',worst,false],['best',best,false]]){
    const p=profile.freshProfile();
    const step=(what,r)=>{const ok=profile.settle(p,r);const json=JSON.stringify(p);out.settle.push([label,what,ok,json]);saves.push(json);};
    step('arena-before-unlock',{id:'golden-early-arena',arenaRank:18});
    step('chapter-2-first',pick(2));
    for(let n=1;n<=8;n++){
      step('chapter-'+n,pick(n));
      if(n===3){step('chapter-3-repeat-worse',worst(3));step('chapter-3-repeat-better',best(3));const r=best(3);step('chapter-3-dup-1',r);step('chapter-3-dup-2',r);}
      if(ladder)for(const rank of arenaAfter[n]??[])step('arena-'+rank,{id:'golden-arena-'+rank+'-'+(++serial),arenaRank:rank});
      out.shop.push([label,n,Object.values(parts.catalog).filter(item=>profile.partForSale(p,item)).map(item=>item.id)]);
      out.arena.push([label,n,script.arenaRoster.map(e=>[e.rank,profile.arenaAvailable(p,e.rank),profile.arenaPurse(p,e)])]);
    }
    step('chapter-9-refused',{...best(8),id:'golden-nine',contractId:9});
  }
  // Loading: every saved state above plus old and inconsistent saves.
  const legacy=[
    {version:1,clears:2,best:{score:50,grade:'C',time:300},credits:1000,b:10,clearedStages:[1]},
    {version:2,clearedStages:[1,2],contracts:{2:{clears:1,servers:true}},b:100},
    {version:2,clearedStages:[1,2],contracts:{2:{clears:1}},arenaCleared:[18],b:100},
    {version:5,clearedStages:[1,2,3,4,5,6,7,8],unlocks:{arenaC:false,terminalArmor:true,stage07Shop:false,stage08Shop:false},b:10},
    {version:5,clearedStages:[1,2],unlocks:{arenaC:true,arenaD:false,stage07Shop:true},contracts:{5:{clears:1}},b:700},
    {version:6,clearedStages:[1,2,3,4,5],unlocks:{grokAct4Dialogue:true},altBranchesCleared:[]},
    {version:6,clearedStages:[6],b:600,contracts:{6:{clears:3,best:{score:70,grade:'B',time:500}}}},
    {version:6,clearedStages:[1,2,3,4,5,6,7,8],b:0,up:{atk:5,def:0,hp:0},arenaCleared:[18,17,16,13,12,15,11,10,5],arenaExCleared:['05-EX','07-EX']},
    {version:6,clearedStages:[1,2,3,4,5,6,7,8,9],contracts:{9:{clears:1}}},
  ].map(s=>JSON.stringify(s));
  for(const raw of [...saves,...legacy]){
    const db={getItem:k=>k===profile.saveKey?raw:null};
    out.loads.push(JSON.stringify(profile.loadProfile(db)));
  }
  // The hangar: brief cards, the order list and the arena list at each point of the campaign.
  const flightKey='project-raven.flight.super-ai-wars.gulf-sortie.v1';
  const env={xr:false,now:()=>0,reduced:()=>true,busy:()=>false,cue(){},draw(){},pulse(){},parked:()=>false,launch(){},settings(){}};
  const strip=value=>JSON.parse(JSON.stringify(value,(key,v)=>typeof v==='function'?undefined:v));
  const below9=row=>!/(^|[^\d])(9|[12]\d|30)장/.test(JSON.stringify(row));
  for(let cleared=0;cleared<=8;cleared++){
    const p={...profile.freshProfile(),credits:500000,b:120,clearedStages:Array.from({length:cleared},(_,i)=>i+1),
      arenaCleared:cleared>=3?[18,17,16,13,12]:cleared>=2?[18]:[]};
    const memory=new Map([[profile.saveKey,JSON.stringify(p)],[flightKey,JSON.stringify({frame:'luna',quality:'low'})]]);
    const db={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
    const app=edition.open(db,false,()=>{}),hangar=app.hangar;
    const act=action=>hangar.submit({action,source:'pad'},env);
    const view={};
    act('operations');view.operations=strip(hangar.card().lines??[]).filter(below9);
    for(let n=1;n<=8;n++){act('orders/'+n);view['brief'+n]=strip(hangar.card());}
    // The mission card (unified and headset boards) for the same chapters.
    for(const c of script.contracts.filter(c=>c.number<=8)){
      const live=edition.stages.find(s=>s.episode===c.number),hp=hangar.profile();
      view['card'+c.number]=strip(hangar.missionCard(c,hp,{stage:live},hangar.state,hangar.missionPreview(c,hp)));
    }
    act('arena');view.arena=strip(hangar.card().lines??[]);
    out.briefs[cleared]=view;
    // The debrief rows of the next chapter's first win (and of a repeat of the last cleared one).
    for(const n of [cleared+1,cleared].filter(n=>n>=1&&n<=8)){
      const stage=edition.stages.find(s=>s.episode===n);
      const ledger=best(n);
      const report={won:true,summary:[{label:'시간',value:'1'},{label:'격파',value:'2'},{label:'피해',value:'3'},{label:'획득',value:'4'}],
        details:[{label:'a',value:'1'},{label:'b',value:'2'},{label:'c',value:'3'},{label:'d',value:'4'},{label:'e',value:'5'},{label:'기록',value:'6'}]};
      app.report(report,{stage,ledger,frame:{repairKits:3},actor:{repair:1},receivedAttacks:[]});
      out.results[cleared+'/'+n]=JSON.stringify(strip(report),(key,v)=>key==='details'||key==='payout'||key==='review'?v.filter(below9):v);
    }
  }
  return out;
}
