import {coastLight,buildCoast} from '../deep-coast.mjs';
export const weather=()=>({...coastLight(28),clearing:0});
// On the way that puts out the fourteenth light the ceiling thins during the last fight and opens once it is over:
// the closing line looks up at the stars.
export function nightfall(env){
  let open=0,last=null,drops=null;
  return run=>{
    const now=run.flightTime??run.time,dt=last==null?0:Math.min(.1,Math.max(0,now-last));last=now;
    if(!run.route?.branch?.endsWith('sovereign'))return;
    const over=run.route.step?.observe,goal=over?1:run.units.some(u=>u.type==='neon')?.34:0;
    if(goal>open)open=Math.min(goal,open+dt*(over?.42:.02));
    env.uniforms.clearing.value=open*open*(3-2*open);
    if(open<=.34||!env.rain.visible)return;
    const range=env.rain.geometry.drawRange;drops??=Math.min(range.count,env.rain.geometry.index.count);
    const left=Math.floor(drops/6*(1-(open-.34)/.5))*6;
    if(left>0)env.rain.geometry.setDrawRange(0,left);else env.rain.visible=env.rain.userData.enabled=false;
  };
}
export function build(root,env,plan,b,l,low,rng,kit){
  const tide=buildCoast(root,env,plan,b,l,low,rng,kit);
  const prepare=root.userData.prepareEquipment;
  const clear=nightfall(env);
  let titan;
  root.userData.prepareEquipment=async(compact,r)=>{
    await prepare?.(compact,r);
    if(!titan&&typeof window!=='undefined'){
      const {berthZero}=await import('../berth-zero.mjs');
      titan=await berthZero(root,low);
    }
  };
  return (run,t,v)=>{tide(run,t,v);titan?.(run);clear(run);};
}

