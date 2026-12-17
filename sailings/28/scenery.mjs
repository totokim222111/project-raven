import {coastLight,buildCoast} from '../deep-coast.mjs';
export const weather=()=>coastLight(28);
export function build(root,env,plan,b,l,low,rng,kit){
  const tide=buildCoast(root,env,plan,b,l,low,rng,kit);
  const prepare=root.userData.prepareEquipment;
  let titan;
  root.userData.prepareEquipment=async(compact,r)=>{
    await prepare?.(compact,r);
    if(!titan&&typeof window!=='undefined'){
      const {berthZero}=await import('../berth-zero.mjs');
      titan=await berthZero(root,low);
    }
  };
  return (run,t,v)=>{tide(run,t,v);titan?.(run);};
}

