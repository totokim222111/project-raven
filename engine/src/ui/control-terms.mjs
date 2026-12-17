// ONB-2b. One term table for every place that names a control: the controls guide, the VR cockpit
// legend, the tutorial coach lines and the interaction prompts. The controls guide is the standard;
// a word it does not use follows the printed button name.
export const terms=Object.freeze({
  move:'이동',heading:'기체 방향',aim:'조준',look:'시점',
  jump:'점프',rise:'상승',fly:'짧게 점프 · 길게 상승',
  qb:'퀵 부스트',ab:'어설트 부스트',boost:'활주 전환',
  scan:'스캔',interact:'길게 상호작용',repair:'리페어',supply:'보급',return:'복귀',
  hard:'하드 록온',soft:'소프트 록온',cycle:'표적 전환',menu:'일시정지 메뉴',pause:'일시정지',
  w0:'오른손 무장',w1:'왼손 무장',w2:'오른쪽 어깨 무장',w3:'왼쪽 어깨 무장',melee:'왼손 근접',
  hold:'길게',release:'해제',back:'뒤로',reserve:'예비',
});
export const lockTerms=Object.freeze({hard:terms.hard,soft:terms.soft});
// DISPLAY-SCALE: glass words for a contact beyond the capture range (display 350 m) and the spec abbreviations.
export const hudTerms=Object.freeze({outOfRange:'락 범위 밖',outOfRangeShort:'범위 밖',ricochet:'도탄',ricochetRange:'도탄 거리'});
// Printed names of the touch buttons (what the player sees on the glass buttons).
export const touchButtons=Object.freeze({fly:'상승',qb:'QB',ab:'AB',lock:'LOCK',scan:'SCAN',cycle:'표적 버튼',
  repair:'리페어',boost:'활주',w0:'우수',w1:'좌수',w2:'우견',w3:'좌견'});
// Words shown when a tutorial step is done: "✓ 하드 록온".
export const stepNames=Object.freeze({'look-move':terms.move+' · '+terms.look,'jump-qb':terms.rise+' · '+terms.qb,
  'fire-static':'사격','soft-lock':terms.soft,'hard-lock':terms.hard,'card-scan':terms.scan,'assault':terms.ab,
  repair:terms.repair,supply:terms.supply,'boss-scan':'보스 '+terms.scan,telegraph:'예고 회피'});
