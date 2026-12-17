import {slots} from '../content/frames.mjs';
import {armamentSpec,meleeRecovery} from '../content/weapons.mjs';
import {displaySpeedKmh} from '../engine/space.mjs';

const formatter = new Intl.NumberFormat('ko-KR', {maximumFractionDigits:3});
const number = n => formatter.format(n);
// DISPLAY-SCALE: speeds read km/h on the cockpit scale; the frame's own height is not shown.
const kmh = mps => formatter.format(Math.round(displaySpeedKmh(mps)));
const volley = (amount, weapon) => number(amount) + (weapon.projectiles > 1 ? '×' + weapon.projectiles : '');
const recovery = w => w.chainMax ? number(meleeRecovery(w,1))+'–'+number(meleeRecovery(w,w.chainMax))+'초' : number(w.cycle)+'초';

function specGroup(title, entries) {
  const rows = entries.map(([label, value]) => '<div><dt>' + label + '</dt><dd>' + value + '</dd></div>').join('');
  return '<section class="spec-group"><h3>' + title + '</h3><dl>' + rows + '</dl></section>';
}

export function frameSheet(frame, partner, binding=i=>['LMB','RMB','E','Q'][i]) {
  const f = frame;
  const chassis = specGroup('차체와 자세 제어', [
    ['장갑 AP', number(f.ap)], ['받는 피해 감소', f.armorReduction + '%'],
    ['스태거 한계', number(f.stability)], ['충격 회복', f.impactRecovery + ' /초'],
    ['스태거 경직', number(f.staggerDuration) + '초'], ['EN 용량 · 지상 회복', f.en + ' · ' + number(f.recharge) + ' /초'],
  ]);
  const movement = specGroup('기동과 추진', [
    ['지상 활주', kmh(f.speed) + ' km/h'], ['도약 초속 · 지속 상승', kmh(f.jumpSpeed) + ' · ' + kmh(f.climbSpeed) + ' km/h'],
    ['상승 소모', f.flightDrain + ' EN/초'], ['어설트 부스트', kmh(f.assaultSpeed) + ' km/h · 시동 ' + f.assaultStartCost + ' EN · ' + f.assaultDrain + ' EN/초'],
    ['회복 지연 · 고갈 시 재시동', number(f.rechargeDelay) + '초 · ' + number(f.depletedDelay) + '초'],
    ['퀵부스트 속도', kmh(f.qb.speed) + ' km/h'], ['퀵부스트 1회 · 재사용', f.qb.cost + ' EN · ' + number(f.qb.cooldown) + '초'],
  ]);
  const mounts = f.weapons.map((w, i) => '<tr><th scope="row"><small>' + binding(i)+' · '+slots[i]+' · '+w.type+'</small>' + w.name +
    '</th><td>' + volley(w.damage,w) + '</td><td>' + volley(w.impact,w) + '</td><td>×' + number(w.directHit) +
    '</td><td>' + recovery(w) + '</td><td>' + armamentSpec(w) + '</td></tr>').join('');
  return '<div class="spec-sheet" data-frame-id="' + f.id + '"><div class="spec-summary"><img alt="" src="./assets/frames/' + f.id +
    '.webp"><div><b>' + partner.name + ' · ' + f.role + '</b><p>' + f.tactic + '</p></div></div>' +
    '<div class="spec-nav"><button class="sub-button" data-spec-prev>‹ 이전 기체</button><button class="sub-button" data-spec-next>다음 기체 ›</button></div>' +
    '<div class="spec-groups">' + chassis + movement + '</div>' +
    '<table class="mount-specs"><caption>탑재 무장</caption><thead><tr><th scope="col">무장</th><th scope="col">피해</th><th scope="col">충격</th>' +
    '<th scope="col">직격 배율</th><th scope="col">재사용</th><th scope="col">탄창 / 총탄</th></tr></thead><tbody>' + mounts +
    '</tbody></table><p class="spec-note">피해·충격 옆의 ×는 동시 발사 수입니다. 실탄은 예비탄에서 재장전합니다. 연사 레이저는 과열 시 냉각이 필요합니다.</p></div>';
}

export const xrSpecPages = 4;
export function xrFrameSheet(f, page) {
  const nav = (page + 1) + '/' + xrSpecPages + '   X / Y 넘기기 · B 복귀';
  if (page === 0) return [
    f.name, 'AP ' + number(f.ap) + ' · 받는 피해 감소 ' + f.armorReduction + '%',
    '스태거 한계 ' + number(f.stability) + ' · 회복 ' + f.impactRecovery + '/초',
    '경직 ' + number(f.staggerDuration) + '초 · EN ' + f.en + ' · 지상 회복 ' + number(f.recharge) + '/초', nav,
  ];
  if (page === 1) return [
    '추진 · ' + f.role, '활주 ' + kmh(f.speed) + ' · 도약 ' + kmh(f.jumpSpeed) + ' · 상승 ' + kmh(f.climbSpeed) + ' km/h',
    '상승 ' + f.flightDrain + ' EN/초 · 돌입 ' + kmh(f.assaultSpeed) + ' km/h · ' + f.assaultDrain + ' EN/초',
    'QB ' + kmh(f.qb.speed) + ' km/h · ' + f.qb.cost + ' EN · 재사용 ' + number(f.qb.cooldown) + '초', nav,
  ];
  if(page===3)return ['탄창 / 총탄 · 재사용    '+nav,...f.weapons.map((w,i)=>slots[i]+' '+w.type+'   '+armamentSpec(w)+' · '+recovery(w))];
  return ['피해 / 충격 / 직격    ' + nav, ...f.weapons.map((w,i) =>
    slots[i] + ' ' + w.name + '   ' + volley(w.damage,w) + ' / ' + volley(w.impact,w) + ' / ×' + number(w.directHit))];
}
