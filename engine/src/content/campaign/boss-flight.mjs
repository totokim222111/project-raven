// Metres of separation, metres above the target and commitment time. These
// are steering destinations, so collision, ceilings and inertia still apply.
const leg=(action,range,height,seconds,pace)=>({action,range,height,seconds,pace});
const pass=(range,height,time,pace=1)=>leg('pass',range,height,time,pace);
const dive=(range,height,time,pace=1.35)=>leg('dive',range,height,time,pace);
const away=(range,height,time,pace=1.14)=>leg('break',range,height,time,pace);
const paths={
  midjourney:[pass(64,27,3.8,.85),pass(51,34,2.9),away(75,13,3.2)],
  sd:[pass(44,9,2.8),away(72,23,2.45),pass(47,5,2.8)],
  leader:[pass(56,10,3.4,.8),pass(44,16,3.2,.9),away(63,8,2.7,.85)],
  grok:[away(58,23,1.8,1.42),dive(8,0,2.15,1.60),pass(28,5,1.4,1.32)],
  llama:[pass(45,7,3.4,.87),dive(15,1,2.9,1.10),away(51,10,3.0,.90)],
  deepseek:[pass(72,4,4.2,.80),pass(48,21,3.1,.85),away(76,8,3.4,.82)],
  qwen:[away(62,30,2.4),dive(14,5,2.4),pass(40,21,2.2)],
  muse:[pass(56,30,2.8),away(75,11,2.5),pass(42,23,2.2)],
  mistral:[away(52,31,2.05,1.31),dive(6,0,2.45,1.62),pass(20,8,1.55,1.38)],
  hyperclova:[pass(32,0,4.1,.62),away(49,4,2.9,.79),pass(31,1,3.4,.71)],
  glm:[away(56,22,2.5),dive(15,2,2.6,1.35),pass(34,15,2)],
  kimi:[away(87,33,2.8,1.35),pass(73,17,2.6,1.12),dive(34,11,2.1,1.15)],
  minimax:[pass(51,21,2.2),dive(12,4,2.25,1.49),away(67,24,2.3,1.43)],
  camel:[pass(53,1,3.3,.72),pass(39,5,3.2,.85),away(62,2,3.9,.68)],
  jepa:[pass(63,32,3.1),pass(57,17,2.3),away(74,26,2.8)],
  mask:[pass(54,23,2.25),dive(35,8,1.7,1.25),away(77,20,2.5)],
  shoggoth:[pass(43,7,4.2,.76),pass(31,16,3.4,.84),away(57,5,3.65,.79)]
};

export function bossFlight(id){return paths[id];}

// Every auxiliary emitter is an original named weapon on this hull.
const racks={
  shrimp:['barrage',8,8.8],leader:['arm0',6,10.2],llama:['arm2',8,10.5],
  camel:['arm1',6,12.3],mask:['arm1',6,11.1],midjourney:['arm0',3,12.6],
  deepseek:['arm3',3,12.8],shoggoth:['arm2',4,11.8]
};
export function supportRack(id,patterns){
  const rack=racks[id];if(!rack)return null;
  const [key,count,cycle]=rack,original=patterns[key];
  const guided=['barrage','missile'].includes(original.kind);
  const weapon=guided?{...original,speed:43,reach:157,damage:Math.round(original.damage*.48),impact:Math.round((original.impact??130)*.54),
    turnRate:1.22,ignition:.27,terminalDistance:18,guidanceSeconds:1.86,trackingRange:120,maxTurnAngle:66,seekerFov:86,blastRadius:Math.min(3.7,original.blastRadius??0)}:
    {...original,radius:Math.min(4.6,original.radius),damage:Math.round(original.damage*.53),impact:110};
  return {weapon,count,cycle,guided};
}
