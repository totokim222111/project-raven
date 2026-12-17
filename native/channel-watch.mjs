// Returning patrols stay in the normal approach, targeting and checkpoint systems.
// Different call signs share the harbor's existing three chassis.
import {enemies} from '../content/stages.mjs';
import {flight,wave} from './routing.mjs';

export const watchFrames={
  cutter:{...enemies.drone,name:'수색 편대기',hp:1330,stability:440,speed:27,range:42,cycle:2.4,damage:211,
    volley:{...enemies.drone.volley,windup:.71,count:3,interval:.15}},
  keeper:{...enemies.spam,name:'차단반 선도기',hp:2420,stability:660,speed:20,range:36,cycle:2.8,damage:248,
    volley:{...enemies.spam.volley,windup:.8,count:4,interval:.18}},
  marshal:{...enemies.bulwark,fieldBoss:false,boss:null,name:'항만 봉쇄기',hp:4800,stability:870}
};
export function patrol(id,label,points){
  return wave(id,points.map(([type,x,z,h=0],i)=>flight(id+'-'+i,type,x,z,h)),label);
}

