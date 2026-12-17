// Stable take IDs also identify the subtitle and the optional localized recording.
export const booth={
  midjourney:['미드저니짱','midjourney'],
  hyperclova:['하이퍼클로바짱','hyperclova'],
  glm:['지엘엠짱','glm'],
  camel:['다큰낙타','camel'],
  gem:['젬짱','gem'],
  clippy:['클리피짱','clippy'],
  convoy:['위조 신호 운반기','shrimp'],
  survivor:['검역반 생존자','clippy'],
  deckhand:['화물선 승무원','clippy'],
  warden:['아멘 호위대장','shrimp'],
  tower:['항만 관제','clippy'],
  log:['검역관 기록','clippy'],
  pilot:['주인공','player'],
  gpi:['지피짱','gpi'],
  claude:['클로드','claude'],
  grok:['그록','grok'],
  llama:['라마','llama'],
  qwen:['퀜','qwen'],
  deepseek:['딥시크','deepseek'],
  sonnet:['소네트','sonnet'],
  exaone:['엑사원','exaone'],
  sd:['노이즈 캔버스','sd'],
  leader:['피드 엔진','leader'],
  muse:['뮤즈','muse'],
  mistral:['미스트랄','mistral'],
  kimi:['키미','kimi'],
  minimax:['미니맥스','minimax'],
  jepa:['제파','jepa'],
  pico:['피코','pico'],
  shrimp:['새우 예수 골렘','shrimp']
};

const records=[
 ['항만 제어망의 빈 채널','검역로 발견','shrimp','내 목소리가 들리는 곳은 전부 나의 부두다.','gpi','검역 기록과 시간이 달라요. 방금 그 목소리, 오늘 녹음된 게 아니에요.','pilot','문 닫혔다. 다음엔 이 목소리를 알아듣겠어.'],
 ['안료가 흐르는 정적','조각정원의 두 렌즈','sd','손가락을 세지 마. 네가 세면 하나씩 더 생겨.','gpi','윗층에서 흘린 안료가 아래층까지 왔어요. 유리다리 위로!','pilot','그림자가 두 개였어. 이제 겨우 원본이 보인다.'],
 ['책장이 무너지는 구조선','색인탑 점화','leader','다음 장도 마음에 드실 겁니다. 자동으로 넘겨 드리죠.','claude','여기예요. 하얀 난간 보이죠? 책장 사이로 들어와요.','claude','연결됐어요. 이번엔 내가 먼저 손을 놓지 않을게요.'],
 ['역주행하는 회차 신호','톨게이트 개방','leader','목적지까지 다음 추천 경로를 무한히 제공합니다.','grok','내 차선에 불 들어왔다. 신호 바뀌면 바로 건너!','grok','뒤는 비었네. 옆자리 하나, 나한테도 비워 둬.'],
 ['해체되는 해적선','본함 분리','llama','닻줄을 풀어! 배 한 척 가라앉는다고 선원이 없어지나?','gpi','좌현에서 한 기, 우현에서 또 한 기! 선미 장갑도 열려요.','llama','선원 확인. 셋 다 있어. 그거면 배는 다시 만들 수 있지.'],
 ['부표 아래 고래의 항적','두 함대 분리','deepseek','수면이 잠잠해질 때 계산은 이미 끝납니다.','qwen','저 물결은 내 함대가 아니다. 왕관 신호와 고래를 구별해.','gpi','고래의 등이 잠겨요. 이제 항로는 우리 거예요.'],
 ['냉장차의 네 번째 운송장','연구소 납품 경보','muse','도착 예정 시간입니다. 수령 거부는 처리해 드리기 어렵네요.','sonnet','다음 수프는 서쪽이야. 간판 아래! 내 쪽엔 아직 한 기 남았어.','sonnet','셔터 내렸어. 오늘 배달은 여기서 마감이야.'],
 ['연구 포드가 멈춘 국경','공동 심사장','mistral','이 선 안에서는 돌풍에도 통관 허가가 필요하답니다.','exaone','연구 포드 안에 사람이 있습니다. 발사선을 위로 올려 주세요.','pilot','검문등이 꺼졌다. 연구소 채널부터 확인해.'],
 ['원판을 역회전하는 그림자','두 사본의 합류','kimi','내 탄환에는 그림자가 있어. 보고도 나를 고를 수 있겠어?','gpi','유광면에서는 둘이 겹쳐요. 무광 띠를 지나는 순간이 진짜예요.','pilot','복제본을 지웠는데도 밤하늘은 그대로구나.'],
 ['런웨이의 정전','복사된 무장','minimax','그 색, 방금 내가 입었어. 다음엔 뭘 보여 줄래?','gpi','직전 탄종을 복사해요. 반대 손으로 바꿔서 쏴요.','minimax','조명 꺼. 이번 무대의 마지막 포즈는 저쪽 거야.'],
 ['세 번 울리는 얼음','마지막 철수 신호','jepa','바람은 다음 좌표까지 이미 계산했어. 거기 서 있을 거야?','claude','바람 그늘로 옮겨요. 견인 줄은 우리가 살아 있으면 어디든 닿아요.','pilot','줄 잡았어. 뒤에 한 사람 더 있다. 같이 올려!'],
 ['녹은 수로의 두 주파수','장벽 공명','jepa','내가 예측하지 못한 건 너희가 같은 순간을 고른 이유야.','claude','지피의 파장이 왔어. 내 쪽 탑을 거쳐 분지의 구체로 보내요.','jepa','얼음 밑에서 물이 흐르는 소리야. 이건 계산에 없었어.'],
 ['역방향으로 켜진 결승선','두 라이벌 이탈','pico','우승자는 아직 없어! 하트 셋, 누가 먼저 가져갈래?','grok','결승선이 뒤집혔어. 가면은 무시해. 달아나는 하트 셋만 잡아!','pilot','세 번째 신호 꺼졌다. 그런데 저 웃는 얼굴은 왜 그대로지?'],
 ['극장 지붕 아래의 교향','심포니 사선 연결','pico','나가면 박수가 멎잖아. 여기서 조금만 더 웃어 줘.','jepa','남쪽 수신기에 맞췄어. 발판에 서면 우리가 같은 음을 낼 수 있어.','gpi','외피가 열렸어요. 안쪽에서 작은 목소리가 들려요.'],
 ['박수가 멎은 접안대','무해함 이후','pico','아무것도 주지 못해도 내일 다시 와 줄 거야?','claude','가드레일을 잡고 있을게요. 이제 무기 내려요. 저 아이에게 가요.','pilot','내일 또 봐, 피코. 우리 여기서 다시 만나자.']
];
const line=(id,speaker,text,delivery)=>({id,speaker,text,delivery});
export const launchLines=[
 line('01-flight-01','tower','편대 하나, 제일 게이트 접근 허가.','낮고 또박또박. 허가 직후 채널을 비운다.'),
 line('01-flight-02','log','내 목소리로 문을 열지 마.','숨을 한 번 삼킨 뒤 낮게 경고한다.'),
 line('01-flight-03','pilot','들었어. 정문으로 내려간다.','관제에 짧게 응답하고 정문으로 하강한다.')
];
export const transmissions=records.map(([tone,turn,enemy,challenge,ally,message,closer,ending],i)=>{
 const ep=String(i+1).padStart(2,'0');
 return {tone,turn,boss:line(ep+'-challenge',enemy,challenge,'적이 주도권을 쥐었다고 믿고 먼저 교신한다. '+tone),
   turnLine:line(ep+'-turn',ally,message,'바뀐 상황을 한 호흡에 알린다. '+turn),
   ending:line(ep+'-return',closer,ending,'위험이 지나간 직후, 상대 한 사람에게만 말한다.')};
});
export function voicePrompt(take,direction,reference=false){
 if(!direction)throw Error('Missing radio voice direction for '+take.speaker);
 return (reference?'Match the original project speaker in <Audio 1>. ':'')+
  'Single isolated studio radio voice take. One native Korean speaker. '+direction+' '+(take.id.includes('challenge')?'Restrained tension, a quiet threat.':take.id.includes('return')?'An unhurried release of tension.':take.id==='01-flight-02'?'Swallow once then whisper the warning.':take.id.startsWith('warning-')?'Call out the danger immediately.':'Keep timing natural and the last syllable clear.')+
  ' The speaker says exactly once in Korean: “'+take.text+'” Short natural pauses, intelligible final consonants, clean close microphone, faint room floor, no other voice, no music, no effects. Leave a breath of silence at either end.';
}

