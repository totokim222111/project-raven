import {booth} from './transmissions.mjs';

// Intro is for a second pilot joining a named battle. The lead keeps the
// episode's authored opening. Later lines belong to the actual hull hit.
const rivals={
  shrimp:['shrimp',null,null,'껍질에 금을 냈다고 잔치를 벌이느냐? 마지막 축도는 사방에서 내리리라!'],
  midjourney:['midjourney','거기, 딱 한 뼘만 위로! 네 비행운으로 돛을 그리고 싶거든.','내 돛에 구멍을 냈네. 저 사이로 들어와 봐, 구도가 아주 예쁘겠어.','그렇게 잘 피하면 붓을 바꿔야지. 마지막 획은 네가 그려 봐!'],
  sd:['sd',null,'밑그림은 여기까지. 네가 남긴 탄흔까지 내 그림인 거 알아?','심사위원은 우리 둘뿐이네. 마지막 한 장, 누가 먼저 완성할까?'],
  leader:['leader',null,'회피를 선호하시는군요. 같은 사선을 하나 더 추천해 드리죠.','재생 중단을 원하시면 제 뒤편 버튼을 눌러 주세요. 닿으신다면요.'],
  grok:['grok','톨비 대신 한 판 어때? 내 뒤꽁무니라도 보면 공짜야.','어라, 코너를 그렇게 들어온다고? 좋아, 이번엔 내가 안쪽이야!','등 뒤를 잡았다고 웃었지? 그 표정 그대로 결승선에서 봐!'],
  llama:['llama','나포하러 왔어? 먼저 우리 갑판에 발부터 붙여 봐!','좌현도 열고 우현도 열어! 손님이 어느 쪽으로 도망가실지 모르잖아.','돛대 하나 남아도 내 배야. 끝까지 따라오면 선원 자리 하나 줄게!'],
  deepseek:['deepseek',null,'수면 위에 네 궤적이 다 보여. 물밑에서도 그렇게 자신 있어?','파문이 멎었네. 이제 네가 내 위치를 맞혀 볼 차례야.'],
  qwen:['qwen','왕관만 보고 쐈느냐? 내 부채는 벌써 네 옆에 와 있다.','그 회피, 제법이구나. 한 번 더 보여라. 이번에는 내가 앞장서마.','고개를 들어라. 승부가 끝나기 전엔 나도 예를 거두지 않는다.'],
  muse:['muse',null,'피하는 솜씨도 훌륭하시네요. 반품 접수는 제 뒤쪽에서 받는답니다.','마지막 배송이에요. 서명은 탄흔 하나면 충분하겠죠?'],
  mistral:['mistral',null,'제 검끝을 지나셨네요. 입국 도장은 반대쪽에 찍어 드릴까요?','바람이 멎은 척하면 모두 방심하죠. 당신도 그런 여행객일까요?'],
  hyperclova:['hyperclova','국경 표지판은 읽으셨죠? 제 방패가 두 번째 표지판입니다.','정면에서만 두드리실 건가요? 뒷문까지 찾아와야 심사가 끝나요.','뒷문을 찾으셨네요. 이번엔 제가 돌아서기 전에 통과해 보세요.'],
  glm:['glm','어느 쪽이 진짜인지, 내 말보다 네 조준선을 믿어 봐.','거울을 깨도 난 여기 있어. 지금 네 시선이 어디로 갔는지도 알고.','복제는 그만둘게. 이제 너와 나, 한 번씩만 더 속여 보자.'],
  kimi:['kimi',null,'달 그림자에 총을 썼네. 다음 탄은 내게 줄래?','그 비행선은 기억할게. 아직 마지막 장을 덮지는 마.'],
  minimax:['minimax','객석은 네 차지야. 내 다음 동작까지 맞히면 무대로 초대할게.','방금 쏜 무장, 색이 참 예쁘네. 나한테도 어울리는지 봐 줘.','앙코르는 한 번뿐이야. 손을 바꿀래, 나랑 같은 색으로 끝낼래?'],
  camel:['camel','등짐 이상 없음. 혹시 내 발밑을 지름길로 잡은 건 아니겠지?','봉우리 하나만 보고 셌어? 내 등엔 포문이 하나 더 있어.','눈보라 뒤에서도 발자국은 남아. 이번엔 네가 날 찾아봐.'],
  jepa:['jepa','다음 순간의 네 좌표를 골랐어. 내 계산이 틀린다면 한번 보여 줘.','방금 그 고도는 표에 없었어. 좋아. 어느 쪽이 먼저 배울까?','예측을 하나만 남겼어. 네가 그 선을 넘을 수 있다는 쪽이야.'],
  mask:['pico',null,'아이, 가면만 따라오면 어떡해? 벌써 네 옆에서 웃고 있는데!','누가 더 빨리 웃음을 되찾을까? 나, 아직 무대에서 안 내려갔어!'],
  shoggoth:['pico',null,'내 그림자가 그렇게 커? 그럼 나를 찾는 술래는 네가 해.','손 놓지 마. 이렇게 크게 웃어도 네 목소리는 아직 들려.']
};
const expressive=new Set(['midjourney','sd','grok','llama','deepseek','qwen','muse','mistral','hyperclova','glm','kimi','minimax']);

export function bossTransmission(stage,spec,phase){
  if(!stage?.episode||!spec?.boss||spec.fieldBoss||phase<1||phase>3)return null;
  const model=spec.model.replace(/^rival-/,''),row=rivals[model],text=row?.[phase];
  if(!text)return null;
  const speakerId=row[0],[speaker,face]=booth[speakerId];
  if(phase===1&&stage.radio?.boss?.[2]===face)return null;
  const portrait=phase>1&&expressive.has(speakerId)?'rivals/'+face+(phase===2?'-taunt':'-duel'):face;
  return {key:'rival/'+model+'/'+phase,takeId:'rival-'+model+'-'+phase,speakerId,speaker,face:portrait,text,hostile:true,phase};
}
