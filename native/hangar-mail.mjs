import {returning as returnLine,sailings} from './season.mjs';
import * as profile from './profile.mjs';
import {originalPortrait} from './portraits.mjs';

export const mailbox=(p,reader=profile)=>reader.mailbox?.(p)??[];
export const markMailRead=(p,id,reader=profile)=>reader.markMailRead?.(p,id);
export const act1Summary=(p,reader=profile)=>reader.act1Summary?.(p)??{
  complete:false,shown:false,totalB:0,totalCredits:0,clearedStages:[]
};
export const markAct1Shown=(p,reader=profile)=>reader.markAct1Shown?.(p);

const fmt=n=>Number(n??0).toLocaleString('ko-KR');
export const mailTabs=(rows,active)=>[
  {action:'tab/orders',label:'의뢰',selected:active==='orders'},
  {action:'tab/mail',label:'메일'+(rows.some(m=>m.unlocked&&!m.read)?' · 미읽음 '+rows.filter(m=>m.unlocked&&!m.read).length:''),selected:active==='mail'}
];
export function mailCard(model,rows,id){
  const mail=rows.find(m=>m.id===id&&m.unlocked);
  if(model.screen==='mail'){
    model.title='메일';
    if(mail)model.mailPreview={id:mail.id,title:mail.subject,from:mail.from,body:mail.body,
      stage:Number(mail.after?.slice(5))||null,portrait:mail.face&&originalPortrait(mail.face)};
    if(!rows.some(m=>m.unlocked))model.message='수신한 메일이 없습니다.';
    return;
  }
  model.title=mail?.subject??'메일';
  model.message=mail?.body??(!rows.some(m=>m.unlocked)?'수신한 메일이 없습니다.':'');
  if(mail){
    const face=mail.face&&originalPortrait(mail.face);
    model.kicker=mail.from;
    model.facts=[{label:'보낸 사람',value:mail.from}];
    if(face)model.portraits=[face];
  }
}
export function act1Card(model,summary){
  const stages=Array.isArray(summary.clearedStages)?summary.clearedStages.map(stage=>
    String(stage).replace(/^stage/i,'').padStart(2,'0')).join(' · '):fmt(summary.clearedStages)+'장';
  // S12-A: a later act's card (registry actCard) with its finale (film, else keyframe slides; the headset board
  // shows the first keyframe).
  if(summary.act){
    Object.assign(model,{title:summary.title,kicker:summary.kicker,message:summary.message,image:summary.slides?.[0],
      finale:summary.slides?.length||summary.video?{slides:summary.slides,seconds:summary.slideSeconds,video:summary.video}:null,
      facts:[{label:'누적 B',value:fmt(summary.totalB)+' B'},{label:'보수 합계',value:fmt(summary.totalCredits)+' CR'},
        {label:'클리어한 장',value:stages}],buttons:[{action:'act1/close',label:'격납고로',selected:true}]});
    return;
  }
  if(returnLine){
    Object.assign(model,{title:'제1막 완료',kicker:'로그인항 · 회송선',
      image:sailings[5]?.illustration,message:'제14 통역소의 마지막 기록을 수신했습니다.',
      facts:[{label:'누적 B',value:fmt(summary.totalB)+' B'},{label:'보수 합계',value:fmt(summary.totalCredits)+' CR'},
        {label:'클리어한 장',value:stages}],buttons:[{action:'act1/close',label:'격납고로',selected:true}]});
    return;
  }
  Object.assign(model,{title:'제1막 완료',kicker:'1막 결산',
    message:'모델의 무덤과 용병 데뷔 · 첫 거대 병기의 그림자',
    facts:[{label:'누적 B',value:fmt(summary.totalB)+' B'},{label:'보수 합계',value:fmt(summary.totalCredits)+' CR'},
      {label:'클리어한 장',value:stages}],buttons:[{action:'act1/close',label:'격납고로',selected:true}]});
}
