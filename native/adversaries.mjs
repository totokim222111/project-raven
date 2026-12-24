// Physical inventories for pilots. Simulation stats and patterns stay on the
// mission spec. Carrying a visual kit never grants its parts to the player.
import {catalog,isFieldCasing} from './parts.mjs';
import {mountFieldCasing} from './field-casings.mjs';
import {registerPilots} from '../render/rival-rig.mjs';
import {hullDesigns} from '../content/campaign/hulls.mjs';

// Machines of their own for the dredge foreman, who used to borrow the chess player's, and the harbour guardian, who used a line unit's.
if(hullDesigns['rival-koala']){
  hullDesigns['rival-dredge']??={...hullDesigns['rival-koala'],id:'dredge',paint:0xb98a2c,trim:0x3f4144,light:0xffa51f};
  hullDesigns['rival-breakwater']??={...hullDesigns['rival-koala'],id:'breakwater',paint:0x8a8474,trim:0x34363a,light:0xffa21e};
}

const body=['head','core','arms','legs','booster'],hands=['ra','la','rs','ls'];
// Unit, silhouette, panel set, four sockets, and base / inset / aperture colors.
const roster=[
  ['rival-muse','prism','sp-eye sp-lens sp-yoke sp-strider tps-14','pl-01 cp-01 fm-01 agt-01',0x425887,0xd3ac68,0x6bebff],
  ['vivace','duel','hd-07 cr-05 ar-07 lg-03 tps-04','rf-05 jb-07 lr-03 sh-02',0xe2e1d9,0x703842,0x71f6ed],
  ['opus','ledger','hd-03 cr-08 ar-06 kv-01 tps-06','sn-04 jb-05 nd-01 sh-05',0x843846,0x373333,0xffba6c],
  ['rebellion','breaker','hd-04 cr-13 ar-09 qd-01 tps-12','gt-01 bz-05 grn-04 api-8',0x76818b,0x384e62,0xff7955],
  ['stella','scope','hd-05 cr-11 ar-05 rj-01 tps-08','pl-03 jb-02 lr-01 ecm-j1',0xcc939b,0x584059,0xffdf84],
  ['elysion','sail','hd-06 cr-07 ar-10 lg-08 tps-10','lz-02 jb-08 api-12 agt-01',0x91c1ed,0x343a55,0x4ff7d7],
  ['luna','sail','ecm-01 cr-12 ar-08 lg-11 tps-24','pl-05 jb-11 lr-05 fm-03',0xb9d4d7,0x48648a,0x81ffff],
  ['throne','bastion','hd-04 cr-18 ar-06 qd-02 tps-22','rl-07 bz-12 msl-20 sh-08',0xa38b65,0x24292e,0xff7f41],
  ['abyss','fins','hd-06 cr-15 ar-09 lg-09 tps-18','hyb-01 pl-07 msl-14 sh-04',0x3d778c,0x313e54,0x76eaea],
  ['rival-hyperclova','bastion','hd-03 cr-14 ar-06 kv-01 tps-06','ln-01 gs-01 lr-01 sh-02',0x55725e,0x434a45,0xc0fda2],
  ['rival-grok','racer','hd-04 cr-02 ar-02 rj-01 tps-04','tk-04 jb-03 api-6 api-4',0x4a5067,0x282e3b,0xff773e],
  ['rival-vicuna','watch','hd-05 cr-04 ar-02 lg-03 tps-02','pl-01 jb-02 lr-01 -',0x77829a,0x344261,0x44faff],
  ['rival-alpaca','watch','hd-06 cr-10 ar-05 lg-05 tps-06','sg-03 jb-05 msl-10 gr-01',0xc1a890,0x384d58,0xffb456],
  ['rival-koala','breaker','hd-04 cr-14 ar-08 qd-02 tps-14','bz-05 tr-03 grn-04 sh-05',0x858987,0x494651,0xfcad83],
  ['rival-dredge','breaker','hd-04 cr-14 ar-08 qd-02 tps-14','bz-05 tr-03 grn-04 sh-08',0xb98a2c,0x3f4144,0xffa51f],
  ['rival-breakwater','bastion','hd-04 cr-18 ar-06 qd-02 tps-22','gt-01 gs-01 grn-04 sh-08',0x8a8474,0x34363a,0xffa21e],
  ['rival-exaone-elysion','sail','hd-06 cr-07 ar-10 lg-08 tps-10','lz-02 jb-08 api-12 sh-02',0xb8ad96,0x5a3440,0xff4fd8],
  ['rival-minimax-queen','scope','hd-05 cr-16 ar-08 lg-12 tps-16','hyb-01 jb-12 grn-04 sh-07',0x8f7d5c,0x4a5a58,0xff8ad8],
  ['rival-midjourney','sail','ecm-01 cr-16 ar-09 qd-01 tps-16','pl-01 cot-01 api-8 lr-01',0x86417a,0x533d50,0xffe6b3],
  ['rival-sd','scope','hd-07 cr-09 ar-04 lg-05 tps-12','ln-01 jb-04 lr-01 agt-01',0x8d7794,0x443837,0xeb84ef],
  ['rival-mistral','duel','hd-05 cr-09 ar-07 lg-07 tps-14','mg-04 jb-06 plm-03 sh-04',0xaa5437,0x573031,0xffde95],
  ['rival-qwen','crown','hd-06 cr-12 ar-08 lg-10 tps-18','pl-03 jb-08 lr-03 fm-01',0x9377a0,0x423949,0x99deff],
  ['rival-leader','breaker','hd-03 cr-18 ar-10 kv-01 tps-20','mg-08 bz-12 msl-18 lr-05',0xbd6748,0x392d2c,0xffce58],
  ['rival-llama','sail','hd-07 cr-13 ar-05 lg-05 tps-06','rf-08 jb-03 api-6 msl-10',0xb58c68,0x43392c,0x62fcdc],
  ['rival-glm','ledger','hd-06 cr-17 ar-09 lg-13 tps-24','sn-02 emp-01 lr-05 sh-05',0x668595,0x413e51,0xaaeff8],
  ['rival-kimi','crown','hd-07 cr-10 ar-04 lg-09 tps-18','pl-09 jb-10 msl-14 agt-01',0x696277,0x434654,0x90ebfb],
  ['rival-minimax','scope','hd-05 cr-16 ar-08 lg-12 tps-16','hyb-01 jb-12 msl-12 sh-07',0xba7886,0x363746,0xffacdb],
  ['rival-gem-neon','scope','hd-07 cr-16 ar-05 rj-01 tps-08','pl-03 jb-02 lr-01 ecm-j1',0x6beeff,0x22496b,0xfff07a],
  ['rival-gem-carbon','scope','hd-04 cr-14 ar-09 rj-01 tps-08','pl-03 jb-02 lr-01 ecm-j1',0x262932,0x14161d,0xff9d3b],
  ['rival-claude-fable','ledger','hd-06 cr-07 ar-06 kv-01 tps-06','sn-04 jb-05 nd-01 sh-05',0xe8dfd1,0x6b4b53,0xffd699],
  ['rival-claude-mythos','ledger','hd-04 cr-18 ar-10 kv-01 tps-06','sn-04 jb-05 nd-01 sh-05',0x7c2334,0x281e24,0xffc45e],
  ['rival-gpt-astra62','sail','hd-05 cr-12 ar-09 lg-11 tps-24','pl-05 jb-11 lr-05 fm-03',0xcbd5d6,0x304258,0x58ddff],
  ['rival-doseon-prime','crown','hd-07 cr-16 ar-10 qd-02 tps-24','pl-05 jb-11 lr-05 fm-03',0xf2e8cb,0x34272b,0xff5531],
  ['rival-deepseek','fins','hd-06 cr-15 ar-09 lg-09 tps-18','lz-02 pl-07 msl-14 sh-04',0x2f4552,0x23303a,0x3fd8ff],
  ['rival-jepa','crown','ecm-01 cr-16 ar-09 lg-11 tps-24','pl-05 jb-11 lr-05 fm-03',0xdbe7f5,0x343852,0x62ffda],
  ['rival-gpt-astra63','sail','ecm-01 cr-16 ar-10 lg-11 tps-24','pl-05 jb-11 lr-05 fm-03',0xf4f9ff,0x466384,0x90fff8],
  // Line machines: only their stance and weight are read. A chapter whose hull will not load draws the common walker.
  ['line-customs','bastion','hd-04 cr-18 ar-06 qd-02 tps-22','bz-05 gs-01 grn-04 sh-08',0x565c44,0x34363a,0xa8ff2e],
  ['line-hauler','breaker','hd-04 cr-14 ar-08 qd-02 tps-14','bz-05 tr-03 msl-10 sh-05',0xa35a2c,0x54565a,0x5bff3a],
  ['line-battery','bastion','hd-04 cr-18 ar-10 qd-02 tps-22','gt-01 gs-01 grn-04 sh-08',0x4a4e56,0x303236,0x3f9bff]
];
export const pilotFrames=new Map();
for(const [model,motif,armor,loadout,armorColor,trim,sensor] of roster){
  const family=motif==='prism'?'spark':'legacy',assembly={};
  const values=(armor+' '+loadout).split(' ');
  const all=body.concat(hands);
  for(const [i,id] of values.entries()){
    const slot=all[i];
    if(id==='-'){assembly[slot]=null;continue;}
    if(!id.startsWith('sp-')&&(!catalog[id]?.allowed.includes(slot)||catalog[id].pending))
      throw Error('Invalid rival assembly '+model+' / '+slot+' / '+id);
    if(i>=5&&!isFieldCasing(catalog[id]))throw Error('Unavailable mount '+model+' / '+id);
    assembly[slot]=id;
  }
  const weapons=hands.map(slot=>{
    const id=assembly[slot],part=catalog[id];
    return id?{id,part,family:['blade','lash','wave','lance','pile'].includes(part.kind)?'melee':part.kind,
      action:part.kind==='laser'?'beam':part.kind}:null;
  });
  pilotFrames.set(model,{id:model,model,family,motif,build:{assembly},armorColor,trim,sensor,weapons,ravenFlight:true,
    attachWeapon(socket,slot){
      const w=weapons[slot];
      if(w)mountFieldCasing(socket,w.part,slot);
    }
  });
}
registerPilots(pilotFrames);
