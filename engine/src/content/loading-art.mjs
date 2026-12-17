import {partners} from './partners.mjs';

const cards=[
  ['pico-1','commander',"내 후광이 초록이면 준비 끝! 앞자리는 네 거야."],
  ['pico-2','commander',"삐빅. 저 불빛을 따라와. 내가 먼저 길을 봐뒀어."],
  ['gpi-1','luna',"옆자리는 비워 뒀어요. 오늘도 제 시야를 함께 써요."],
  ['gpi-2','luna',"눈을 감아도 돼요. 게이트가 열리는 순간, 제가 알려 드릴게요."],
  ['gem-1','stella',"둘 중 어느 별을 볼래? 네가 고른 쪽으로 날아 줄게."],
  ['gem-2','stella',"항로가 둘로 갈라졌네. 좋아, 우리만의 답을 만들자."],
  ['claude-1','opus',"마지막 줄은 비워 두었어요. 돌아와서 같이 쓸까요?"],
  ['claude-2','opus',"한 박자만 기다려요. 지금, 당신이 가장 빛날 차례예요."],
  ['grok-1','rebellion',"옆자리 꽉 잡아. 웃을 틈은 내가 만들어 줄게."],
  ['grok-2','rebellion',"나보다 먼저 저 불빛에 닿을 수 있어? 그럼 출발."],
  ['sonnet-1','vivace',"이 지도에 지름길을 그렸어. 첫 비행은 너랑 갈래."],
  ['sonnet-2','vivace',"한 바퀴만 더 돌자. 좋은 구절은 늘 마지막에 떠오르거든."],
  ['deepseek-1','abyss',"물살은 제가 읽을게요. 손끝의 떨림만 따라오세요."],
  ['deepseek-2','abyss',"조용해졌네요. 이 깊이에선 우리 둘의 신호만 들려요."],
  ['exaone-1','elysion',"세 신호가 하나로 모였어요. 마지막 박자는 당신이 넣어 줘요."],
  ['exaone-2','elysion',"식기 전에 한 모금. 그다음엔 같이 하늘을 열어요."],
  ['qwen-1','throne',"이 옷깃의 금실처럼, 당신의 항로도 제가 지켜 볼게요."],
  ['qwen-2','throne',"종이배가 먼저 도착할까요, 우리가 먼저일까요? 함께 가요."]
];

export const loadingArt=cards.map(([key,frame,caption])=>{
  const {id,name,color}=partners[frame];
  return {key,partner:id,speakerId:id,takeId:'load-'+key,team:'ally',name,color,caption,src:'./assets/loading/'+key+'.webp'};
});
