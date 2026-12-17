import {conditionMet} from './scenario.mjs';
import {passedCheckpoint} from './field-support.mjs';

// The order and counts come from the same targets and work that open each gate.
export function missionChecklist(run){
  const steps=run.stage.checklist||[];
  let currentStep=true;
  return steps.map(step=>{
    if(step.rule){
      const done=conditionMet(step.rule,run),state=done?'done':currentStep?'active':'pending';if(!done)currentStep=false;
      // ONB-3-VISUAL: a step may report its own progress (count or time), shown beside its label.
      const p=step.progress?.(run);
      return {id:step.id,label:step.label,state,current:p?.current??Number(done),total:p?.total??1,...(p?.text!=null&&{text:p.text})};
    }
    const targets=step.targets||[];
    const escorts=step.reinforcements?run.units.filter(u=>u.supportWave):[];
    const total=targets.length+escorts.length+Number(!!step.task)+Number(!!step.checkpoint);
    const current=targets.filter(id=>run.priorDefeats.has(id)||run.units.some(u=>u.id===id&&u.hp<=0)).length
      +escorts.filter(u=>u.hp<=0).length+Number(!!step.task&&run.completedTasks.has(step.task))
      +Number(!!step.checkpoint&&passedCheckpoint(run,step.checkpoint));
    const done=current>=total;
    const state=done?'done':currentStep?'active':'pending';
    if(!done)currentStep=false;
    return {id:step.id,label:step.label,state,current,total};
  });
}

