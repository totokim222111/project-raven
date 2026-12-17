let context={stage:'hangar',platform:'desktop',lock:'L0',skip:'S0',bgm:null};
const states=new Map();

export function flow(event,detail={}){
  if(typeof window==='undefined')return;
  window.dispatchEvent(new CustomEvent('flow',{detail:{...context,event,bit:event,
    t:performance.now(),skipped:false,...detail}}));
}

export function flowBit(event,value,{skipped=false,...detail}={}){
  const previous=states.get(event);
  if(previous?.value===value)return;
  if(previous?.value!=null)flow(event,{...previous,boundary:'end',next:value,skipped});
  states.set(event,{...context,...detail,value,bit:value??event});
  if(value!=null)flow(event,{...detail,value,bit:value,boundary:'start'});
}

export function flowFrame(mode,run,platform,bgm){
  const cut=mode==='battle'?run?.cinematic:null;
  const cinematic=cut&&(run.borderFilm?'c01-descent':run.duoCut?'duo-defeat':cut.kind??'cinematic');
  const gate=mode==='battle'?(run.arrival?'arrival':(cut?.viewOnly?null:cinematic)??(run.arenaCountdown?'arena-start':
    run.status!=='active'?'aftermath':run.combatComplete?'weapons-only':null)):
    ['intro','pause','loading','returning'].includes(mode)?mode:null;
  const stage=({battle:cinematic?'event':run?.combatComplete?'ending':run?.status==='lost'?'failure':'mission',
    result:run?.status==='lost'?'failure':'result',returning:'return',dock:'hangar'})[mode]??mode;
  const lock=gate==='pause'||gate==='arena-start'?'L1':gate&&gate!=='weapons-only'?'L2':'L0';
  const skip=mode==='intro'?'S2':cut?'S1':'S0';
  context={stage,platform,lock,skip,bgm,chapter:run?.stage.episode,runId:run?.runId};
  flowBit('flow_stage',stage);
  flowBit('cinematic',cinematic??null,{skipped:!!run?.cinematicSkipped});
  flowBit('input_gate',gate??null);
  flowBit('return_prompt',mode==='battle'&&run?.interaction?.action==='return'?'return':null);
}
