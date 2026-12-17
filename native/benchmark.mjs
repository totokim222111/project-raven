import {guidance,takeLengths,notices,sailings} from './return-log.mjs';

export const benchGrade=r=>typeof r==='string'?r.startsWith('H-')?'비공개':'번외':r<=2?'S':r<=6?'A':r<=10?'B':r<=14?'C':'D';
export const benchLabel=r=>typeof r==='string'?benchGrade(r)+' · '+r:benchGrade(r)+'등급 · '+r+'위';
export function standing(p){
  const best=Math.min(...p.arenaCleared.filter(n=>Number.isInteger(n)&&n>0&&n<=18));
  return best===Infinity?'미측정':benchLabel(best);
}
export function guideCard(key,p,lessons,row){
  const [message,voice]=guidance[key],training=key.startsWith('class-'),bench=key==='bench-intro';
  const button=(action,label,n)=>({action:'act1/'+action,label,selected:row===n});
  const items=training?lessons.filter(s=>s.unlock===+key.slice(6)):[];
  return {notice:true,voice,message,kicker:'도선　/　'+(training?'훈련 프로그램 갱신':'초기 안내'),
    title:training?items.map(s=>s.name).join(' · '):bench?'지능 벤치':'B 강화',
    image:training?items[0]?.image:'./assets/art/raven-arena-simulation-c.webp',
    facts:training?[...items.map(s=>({label:s.code,value:s.goal})),{label:'첫 합격',value:'대여 기체로 실습 후 부품 지급'}]:
      bench?[{label:'측정 방식',value:'기록 속 기체와 가상 대결 · 수리 불가'},{label:'벤치 랭킹',value:'D등급 18위부터 A등급 3위까지'},{label:'첫 승리',value:'강화용 B와 크레딧 지급'}]:
      [{label:'보유',value:p.b+' B　/　한 단계당 100 B'},{label:'기체',value:'공격 · 방어 · AP 각각 최대 8단계'},{label:'리페어',value:'회복량 5단계 · 수량 2단계'}],
    buttons:training?[button('training','새 훈련 보기',0),button('close','계속',1)]:[button('close','확인',0)]};
}
const traits={18:'range',17:'close',16:'speed',15:'volley',14:'range',13:'range',12:'volley',11:'close',10:'guard',9:'volley',8:'speed',7:'range',6:'close',5:'volley',4:'guard',3:'close',2:'volley',1:'echo','05-EX':'speed','07-EX':'guard'};
export function sampleData(entry){
  const key='bench-'+(traits[entry.rank]??'hidden');
  const [hint,take]=guidance[key];
  return {key,rank:benchLabel(entry.rank),name:entry.name,frame:entry.frameName,hint,take,
    text:hint,seconds:takeLengths[take]??Math.max(3.2,hint.length*.098)};
}
export function departure(episode){
  const first=sailings[episode-1]?.radio?.[0];
  if(first?.[1]==='silverhand'&&[2,3,5,11,13,14,15,18].includes(episode)){
    const takeId='sounding-'+first[0];
    if(takeLengths[takeId])return {speaker:'실버핸드',text:first[2],takeId,seconds:takeLengths[takeId],inField:true};
  }
  const [text,takeId]=notices[episode]?.[1]?notices[episode]:guidance['dock-ready'];
  return {speaker:'도선',text,takeId,seconds:takeLengths[takeId]??4.2};
}
