// Device notes that are not campaign progress: when the pilot last came by, how often the chapter ahead was lost
// in a row, and how the last headset entry went. They keep their own key, so a save written by another tab is
// never refused because of them and a reset campaign does not carry them over.
export const logbookKey='project-raven.logbook.v1';
export const dayAway=24*60*60*1000;
export const skipStreak=5;

const count=n=>Number.isSafeInteger(n)&&n>0?n:0;
export function openLogbook(source){
  const read=()=>{
    try{
      const v=JSON.parse(source?.getItem(logbookKey));
      return v&&typeof v==='object'&&!Array.isArray(v)?v:{};
    }catch{return {};}
  };
  const write=patch=>{
    try{source?.setItem(logbookKey,JSON.stringify({...read(),...patch}));return true;}catch{return false;}
  };
  return {
    // Milliseconds since the last note. 0 on the first visit and after the clock was set back.
    visit(now){
      const last=read().seen;write({seen:now});
      return Number.isFinite(last)&&now>last?now-last:0;
    },
    losses(chapter){const v=read().streak;return v?.chapter===chapter?count(v.count):0;},
    lost(chapter){const n=this.losses(chapter)+1;write({streak:{chapter,count:n}});return n;},
    clearStreak(){if(read().streak)write({streak:null});},
    // One entry at a time. It is written as each stage starts, so a browser that dies on the way still leaves
    // the stage it stopped at.
    vrStep(step,now){
      const v=step===1?{at:now,step:1}:{...read().vr,step};
      if(Number.isFinite(v.at))write({vr:v});
    },
    vrEnd(result,now){
      const {at,step}=read().vr??{};
      write({vr:{at:Number.isFinite(at)?at:now,step:step??0,...result,seconds:Number.isFinite(at)?Math.max(0,now-at)/1000:0}});
    },
    get vr(){return read().vr??null;}
  };
}

const stages=['','세션 요청','그래픽 준비','화면 연결','첫 화면'];
const reasons={
  insecure:'HTTPS 주소가 아님',embedded:'창 안에서는 열 수 없음',missing:'이 브라우저는 VR을 지원하지 않음',
  device:'헤드셋을 찾지 못함',permission:'VR 권한이 거부됨',occupied:'다른 VR 화면이 열려 있음',
  graphics:'그래픽 연결 실패',unavailable:'헤드셋 연결 실패',cancel:'직접 취소함',ended:'헤드셋에서 종료됨'
};
const two=n=>String(n).padStart(2,'0');
// One line for the settings screen; empty until the first attempt on this device.
export function entryLine(v){
  if(!v||!Number.isFinite(v.at))return '';
  const d=new Date(v.at),when=(d.getMonth()+1)+'월 '+d.getDate()+'일 '+two(d.getHours())+':'+two(d.getMinutes());
  const place=stages[v.step]?stages[v.step]+' 단계':'';
  const what=v.ok===true?'성공 · '+(v.seconds??0).toFixed(1)+'초':
    v.ok===false?['실패',reasons[v.reason]??reasons.unavailable,place].filter(Boolean).join(' · '):
      (place||'시작')+'에서 멈춤';
  return '지난 VR 진입: '+what+' · '+when;
}
