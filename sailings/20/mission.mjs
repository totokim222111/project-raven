import {haulSeconds} from '../sounder.mjs';
import {passage} from '../deep-water.mjs';

export const operation=d=>passage(d,(p,{tap,battle,breathe,dock,end})=>[
  battle('인양구 방위선 돌파',['bulwark','spam','drone','drone']),
  tap(1,'인양기 잠금 해제'),dock(),
  {...breathe(null,haulSeconds),hauling:true,label:'해저 견인선 가동 · 전방으로 이동'},
  battle('C-03 · 걸쇠 3개와 호위기 2기 제거',['shell','shell','shell','drone','drone'],'b',['deep','grok']),
  breathe('c',5),battle('개방된 심장 파괴',['heart'],'d',['astra'],{resonance:'e'}),end('f')
]);
