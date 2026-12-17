import {cardStatus,creditsInThousands,displayChange,format,frameStripRows,partArtId} from './parts-bench.mjs';
import {mechOutline} from '../ui/part-board.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const selected=row=>row.selected?' data-selected="true"':'';
const disabled=row=>row.disabled?' aria-disabled="true"':'';
const action=row=>' data-hangar-action="'+esc(row.action)+'"'+selected(row)+disabled(row);
const button=row=>'<button type="button"'+action(row)+'>'+esc(row.label)+'</button>';
const pager=rows=>'<div class="part-pager">'+rows.map(button).join('')+'</div>';
const equipmentIcon='<svg class="raven-icon" aria-hidden="true" viewBox="0 0 20 20"><path d="M2 7l8-4 8 4v8l-8 4-8-4zM2 7l8 4 8-4m-8 4v8"/></svg>';

export function equipmentList(title,rows,controls,role){
  return '<section class="part-column" data-part-role="'+role+'"><h3>'+esc(title)+'</h3>'+
    '<div class="part-rows">'+rows.map(row=>'<button type="button" class="part-row"'+action(row)+
      (row.active?' data-current-row="true"':'')+'><strong>'+equipmentIcon+esc(row.label)+(row.fresh?'<b class="raven-new">NEW</b>':'')+'</strong>'+
      '<small>'+(row.price?'<b>'+esc(row.price)+'</b> · ':'')+esc(row.value)+(row.count?' · '+row.count+'종':'')+'</small></button>').join('')+
    '</div>'+pager(controls)+'</section>';
}
export function change(row){
  const text=displayChange(row);
  const direction=/^[▲▼]/u.test(text??'');
  return '<span class="part-delta" data-tone="'+row.tone+'"'+(direction?' aria-label="'+esc(text)+'"':'')+'>'+
    (direction?'<i class="h3-direction" aria-hidden="true"></i><span class="h3-change-value">'+esc(text.slice(1))+'</span>':esc(text))+
    '</span>';
}
const total=row=>{
  const [from,to]=row.limit??[];
  const before=format(row.before)+(from!==undefined&&from!==to?' / '+format(from):'');
  const after=format(row.after)+(to!==undefined?' / '+format(to):'');
  return row.before===row.after&&from===to?after:before+' → '+after;
};
const notes=d=>[d.saleReason,d.reason,d.removeReason,d.movedNote].filter(Boolean);

export function equipmentDetail(d,externalPreview=false){
  if(!d)return '<section class="part-column part-detail" data-part-role="detail"></section>';
  const diagram='<svg viewBox="0 0 160 140" role="img" aria-label="'+esc(d.slotLabel)+' 위치">'+
    mechOutline.map(([slots,path])=>'<path class="'+(slots.includes(d.slot)?'active':'')+'" d="'+path+'"/>').join('')+'</svg>';
  return '<section class="part-column part-detail" data-part-role="detail" data-part-id="'+esc(d.id??'-')+'">'+
    '<div class="part-summary">'+(externalPreview?'':'<figure class="part-preview">'+(d.model?
      '<canvas data-part-model="'+esc(d.model)+'" aria-label="'+esc(d.label)+' 3D 미리보기"></canvas>':diagram)+
    (d.placeholder&&!d.fieldCasing?'<figcaption>임시 외형</figcaption>':'')+'</figure>')+
    '<div><h3>'+esc(d.label)+'</h3><p>'+esc(d.empty?'현재 미장착':'현재 '+d.current)+'</p>'+
    '<p>'+esc(d.status)+'</p>'+(externalPreview&&d.placeholder&&!d.fieldCasing?'<small class="part-placeholder">임시 외형</small>':'')+'</div></div>'+
    '<div class="part-specs" tabindex="0" aria-label="파츠 스펙 비교"><table>'+
    '<thead><tr><th scope="col">스펙</th><th scope="col">'+(d.empty?'새 장비':'현재 → 새 장비')+'</th><th scope="col">증감</th></tr></thead><tbody>'+
    d.statRows.map(row=>'<tr><th scope="row">'+esc(row.label)+'</th><td>'+esc(d.empty?row.candidate:row.current+' → '+row.candidate)+'</td>'+
      '<td>'+change(row)+'</td></tr>').join('')+'</tbody></table></div>'+pager(d.statPager)+
    '<div class="part-totals" aria-label="기체 전체 영향">'+d.totals.map(row=>
      '<div><b>'+esc(row.label)+'</b> '+change(row)+'<span>'+total(row)+'</span></div>').join('')+'</div>'+
    '<div class="part-reasons">'+notes(d).map(reason=>'<span class="'+(reason===d.reason||reason===d.removeReason?'part-excess':'')+'">'+esc(reason)+'</span>').join('')+'</div>'+
    '<div class="part-actions">'+d.actions.map(button).join('')+(d.balance?'<small>구매 후 '+esc(d.balance)+'</small>':'')+pager(d.browse)+'</div></section>';
}

export function equipmentMarkup(section,card,focus){
  const e=card.equipment,previous=section.querySelector('.part-detail'),priorSpecs=previous?.querySelector('.part-specs');
  const scroll=previous?.dataset.partId===(e.detail?.id??'-')?priorSpecs?.scrollTop:0;
  const preview=previous?.querySelector('[data-part-model]');
  section.dataset.partColumn=e.column;
  section.innerHTML='<header><h2>'+esc(card.title)+'</h2><small role="status">'+esc(e.note||(e.column?e.slotLabel:''))+'</small></header>'+
    (card.direct?'<div class="roam-part-status"><b>LEGACY-DUMP</b>'+card.frameStatus.metrics.map(metric=>
      '<span>'+esc(metric.label)+' <strong>'+format(metric.value)+(metric.unit?' '+esc(metric.unit):'')+'</strong></span>').join('')+'</div>':'')+
    '<div class="part-columns">'+equipmentList('부위',e.slotRows,e.slotPager,'slots')+
    equipmentList(e.slotLabel+(e.listNote?' · '+e.listNote:''),e.listRows,e.listPager,'list')+equipmentDetail(e.detail)+'</div>'+
    '<footer class="part-footer">'+button({...e.back,label:card.direct&&e.column===1?'격납고로':e.back.label})+'</footer>';
  const view=section.querySelector('[data-part-model]');
  if(view&&preview?.dataset.partModel===view.dataset.partModel)view.replaceWith(preview);
  const specs=section.querySelector('.part-specs');
  if(scroll&&specs)specs.scrollTop=scroll;
  if(focus){
    const target=section.querySelector('[data-selected="true"]')??section.querySelector('.part-footer button');
    target?.focus({preventScroll:true});
  }
}
export const partStatusIcon={'장착 중':'fitted','보유':'owned','구매 가능':'available','CR 부족':'short','잠김':'lock'};
export const statusIcon=status=>partStatusIcon[status]??(/장착 중|^보유 중/u.test(status??'')?'owned':undefined);
export const shortPartStatus={'장착 중':'장착','보유':'보유','구매 가능':'구매','CR 부족':'부족','잠김':'잠김'};
export const typeGlyphs={
  rifle:'M1 7h4l2 2h11v2H9l-2 4H5l1-4H3l-2 2zM10 9V6h3',
  machine:'M2 6h9l2 2h6v3h-7l-2 1H2zM9 12a4 4 0 1 1-8 0M5 7v3m3-3v3',
  smg:'M2 7h10v2h5v3h-6v5H7v-5H2zM5 7V5h4v2',
  gatling:'M2 7h7l2 2h7v5h-7l-2 2H2zM11 11h7m-7 2h7M4 7V4h4',
  shotgun:'M1 8h5l3-2h10v6H8l-2 3H1zM10 9h9M12 12v2H8',
  bazooka:'M2 5h12l2-2h3v10h-3l-2-2H2zM6 11v5h4l1-5',
  'scatter-bazooka':'M2 6h8l6-4h3v13h-3l-6-4H2zM5 11v5h4l1-5m7-9v7',
  grenade:'M2 7h8l3-2h5v9h-5l-3-2H2zM6 12v4h4v-4m5-4h2',
  needle:'M1 10h8V7h5l5 3-5 3H9v-2H1m10 2-2 4',
  plasma:'M2 10l3-4h5l3 4-3 4H5zM13 10h6M6 10h3m6-3 3-2m-3 8 3 2',
  laser:'M2 5h8v10H2zM10 8h3v4h-3m4-2h5m-4-3 4-2m-4 8 4 2',
  pulse:'M1 7h6v6H1zM7 10h3l2-5 2 10 2-5h3',
  'pulse-gun':'M1 6h8l2 2h6v4h-6l-2 2H1zM7 14l-1 3H3v-3m10-4h6',
  'pulse-rifle':'M1 8h7l1-2h4v8H9l-1-2H1zM13 7h6m-6 2h6m-6 2h6m-6 2h6M5 12l-1 4h3l1-4',
  linear:'M1 6h7l2 1h9m-9 6h9M1 14h7l2-1M1 6v8m4 0v4h3v-4m3-4h5m1-3v6',
  railgun:'M1 5h18M1 9h18M4 5v4m4-4v4M2 9v5h4l1-5m11-6v8',
  missile:'M2 7h10l6 3-6 3H2l2-3zM5 5v2m0 6v2m4-6h3',
  vertical:'M10 2l3 5v7H7V7zM7 11l-3 4h3m6-4 3 4h-3m-4 1v3m2-3v3',
  blade:'M2 16l3-3m-1-3 6 6M6 12 15 3l4-1-1 4-9 9z',
  saw:'M2 8h6v6H2zM8 9h9a2.5 2.5 0 0 1 0 5H8zM10 9v5m3-5v5m3-5v5M4 8V5h3v3',
  pile:'M2 8h10v5H2zM12 9h3l4 1.5-4 1.5h-3M4 8V5h3v3m-3 5 1 3h3l1-3',
  lance:'M2 17l10-10m-4 1 4 4m0-5 2-4 5-2-2 5-5 2',
  lash:'M2 17l4-4m0 0c-5-5 2-8 5-4s9 1 6-6M4 15l2 2',
  wave:'M2 15l3-3m-1-2 4 4M6 12c7 1 10-3 12-10-5 6-7 6-12 7m4 5c4 0 7-2 9-6',
  shield:'M3 4l7-2 7 2v7l-2 4-5 3-5-3-2-4zM10 5v8m-3-4h6',
  'beam-bit':'M5 6l5-3 5 3v7l-5 4-5-4zM8 10h4m-2-2v4M2 4l2 2m12 0 2-2M2 16l2-2m12 0 2 2',
  bit:'M4 7l6-4 6 4v6l-6 4-6-4zM10 7l3 3-3 3-3-3zM1 7v6m18-6v6',
  biped:'M5 2h10v5l-2 3 2 7h3v2h-6l-2-7-2 7H2v-2h3l2-7-2-3z',
  'biped-light':'M6 3h8v4l-2 3 3 7h3v2h-5l-3-7-3 7H2v-2h3l3-7-2-3zM7 6h6',
  reverse:'M5 2h10v5l-2 2 4 5-4 5h-3l3-5-3-4-3 4 3 5H7l-4-5 4-5-2-2z',
  'reverse-heavy':'M3 2h14v6l-3 2 4 4-4 5h-4l3-5-3-3-3 3 3 5H6l-4-5 4-4-3-2zM6 5h8',
  quad:'M6 4h8l3 5-3 5H6L3 9zM6 4 3 2 1 6m13-2 3-2 2 4m-13 8-3 4-2-2m13-2 3 4 2-2',
  'quad-hover':'M6 5h8l2 4-2 4H6L4 9zM6 5 3 3 1 6m13-1 3-2 2 3m-13 7-4 3m12-3 4 3M7 17h6',
  treads:'M3 9h14l2 3v4l-2 2H3l-2-2v-4zM6 9V5h8v4m-9 4h10m-10 2h10',
  'type-ecm-01':'M4 6h12l2 4-3 6H5l-3-6zM10 2v4m-4 4h8m-6 3h4',
  'type-hd-03':'M5 3h10l3 4v7l-4 3H6l-4-3V7zM5 8h10v4H5zM8 17v2h4v-2',
  'type-hd-04':'M6 5h8l4 3v6l-4 3H6l-4-3V8zM10 7l3 4-3 4-3-4zM3 5l2-2m12 2-2-2',
  'type-cr-02':'M2 5l8 2 8-2-2 8-6 4-6-4zM7 9l3 4 3-4',
  'type-cr-04':'M2 4h16v9l-4 5H6l-4-5zM5 7h10v7H5z',
  'type-cr-09':'M2 4h16l-2 9-6 5-6-5zM10 6l1.2 3 3 .2-2.4 2 .8 3-2.6-1.7L7.4 14.2l.8-3-2.4-2 3-.2z',
  'type-ar-07':'M2 9h10l2-2h4v6h-4l-2-2H2zM14 4a6 6 0 0 1 0 12',
  'type-cr-05':'M2 5h16l-2 10-6 3-6-3zM10 7 7 12h3l-1 4 4-5h-3z',
  'type-cr-06':'M3 4h14l2 4-2 8-7 2-7-2-2-8zM7 8h6m-5 4h4m-2-5v7',
  'type-cr-07':'M3 5h14l1 7-4 5H6l-4-5zM4 8l6 4 6-4m-6 4v4',
  'type-cr-08':'M2 4h16v9l-4 5H6l-4-5zM10 6c3 3-1 4 1 8-3-1-4-5-1-8z',
  'type-ar-02':'M3 4h7l3 4-3 3-3-3-2 2 5 5-3 3-5-5V6z',
  'type-ar-04':'M3 6h7l4 4-3 4-4-3-3 3-3-3zM12 14l4-3 3 3-4 4z',
  'type-ar-05':'M2 4h7l3 4-3 5H3l-2-4zM9 13l4-4 5 5-4 4z',
  'type-ar-06':'M2 4h9v6H2zM7 10h5l5 4v4h-5zM11 5h5l3 3h-8',
  'type-tps-02':'M5 2h10l3 7-3 4H5L2 9zM7 13v3m3-3v5m3-5v3',
  'type-tps-04':'M3 4h14l2 5-4 5H5L1 9zM7 9l3 3 3-3m-6 7 3 3 3-3',
  'type-tps-06':'M5 3h10l2 8-5 7H8l-5-7zM7 6l3 6 3-6m-3 6v6',
  'type-tps-08':'M6 4h8l1 11H5zM5 7H1l2-2m-2 2 2 2m12 3h4l-2-2m2 2-2 2',
  'type-tps-10':'M4 3h12l2 7-4 4H6l-4-4zM2 17q2-2 4 0t4 0 4 0 4 0',
  'type-tps-12':'M5 7h10l2 6-4 5H7l-4-5zM10 1v8M7 4l3-3 3 3',
  'type-tps-14':'M10 4l4 6-4 6-4-6zM6 8 2 4m12 4 4-4M6 12l-4 4m12-4 4 4',
  'type-att-c1':'M2 2h5m6 0h5v5m0 6v5h-5m-6 0H2v-5m0-6V2M7 7h6v6H7z',
  'type-att-m2':'M3 10h4m6 0h4M10 3v4m0 6v4M6 6h8v8H6z',
  'type-att-l1':'M10 1v6m0 6v6M1 10h6m6 0h6M10 7l3 3-3 3-3-3z',
  'type-att-h3':'M10 2l8 8-8 8-8-8zM10 6v8m-4-4h8',
  'type-att-s1':'M2 7l3-3h10l3 3v6l-3 3H5l-3-3zM7 9a1.5 1.5 0 1 0 0 .1M13 9a1.5 1.5 0 1 0 0 .1M10 13a1.5 1.5 0 1 0 0 .1',
  'type-ctx-32k':'M4 4h12v13H4zM8 4V2h4v2M7 11h6',
  'type-ctx-64k':'M4 4h12v13H4zM8 4V2h4v2m1 7-3-3-3 3m0 3 3-3 3 3',
  'type-ctx-128k':'M4 4h12v13H4zM8 4V2h4v2m-2 2-3 5h3l-1 4 4-6h-3z',
  'type-ctx-256k':'M2 5h16v12H2zM6 5V3h8v2m-9 9v-4m3 4V9m4 5V8m3 6V7',
  'type-ctx-512k':'M3 4h14v13H3zM8 4V2h4v2m-7 8h3l2-5 2 6 2-3h2',
  'type-ctx-1024k':'M3 4h14v13H3zM8 4V2h4v2M6 8h8v6H6zM8 10h4v2H8z',
  'type-os-aa':'M10 1l2 5 5-3-2 6 4 1-4 2 2 5-5-2-2 4-2-4-5 2 2-5-4-2 4-1-2-6 5 3z',
  'os-guard':'M10 2l7 3v7l-7 6-7-6V5zM6 10l3 3 5-6',
  'type-os-exp':'M3 3h14v14H3zM10 6v8m-4-4h8',
  'type-os-res':'M3 3h14v14H3zM8 6h4v3h3v4h-3v3H8v-3H5V9h3z',
  // S11/12-D: the eleventh and twelfth tiers.
  sniper:'M1 9h19M1 11h19M6 7h5v2H6zM3 11l-1 4h3l1-4m9-2v-2h2v2',
  'pulse-mg':'M2 6h9l2 2h5v4h-5l-2 2H2zM13 9h5m-5 2h5M5 6a3 3 0 0 1 3-3M5 14v3h3v-3',
  jammer:'M3 9h10v8H3zM5 11h2v2H5zm4 0h2v2H9zM8 9V5M8 5 4 2m4 3 4-3m-4 3v-3m6 9h4',
  cluster:'M2 7h9l3 3-3 3H2zM14 10h1m1-4 2-2m-2 6h3m-3 4 2 2M5 7v6',
  'phase-rifle':'M1 7h8v6H1zM9 8h3v4H9zM12 9h7v2h-7M4 7V4h3v3M3 13l-1 4h3l1-4',
  'type-hd-05':'M5 6h10l3 4-3 5H5l-3-5zM6 9h8v2H6zM4 6l-1-4m14 4 1-4M8 4V2m4 2V2',
  'type-cr-10':'M5 5h10l1 8-6 4-6-4zM10 7l2.5 1.5v3L10 13l-2.5-1.5v-3zM3 3a10 10 0 0 1 14 0',
  'type-ctx-2048k':'M6 2h8l4 4v8l-4 4H6l-4-4V6zM10 6a4 4 0 1 0 .1 0M10 9v2',
  'type-tps-16':'M3 3h14v8l-3 3H6l-3-3zM6 14v4m8-4v4M5 6h10m-10 3h10',
  'type-os-qt':'M3 3h14v14H3zM6 12a4 4 0 1 1 8 0m0 0-2-1m2 1 1-2',
  'type-os-eva':'M3 3h14v14H3zM6 7l4 3-4 3m4-6 4 3-4 3',
  // S13-D: the thirteenth tier.
  shuriken:'M2 8h7v5H2zM4 13l-1 4h3l1-4M14 4l1.5 3.5L19 9l-3.5 1.5L14 14l-1.5-3.5L9 9l3.5-1.5z',
  autocannon:'M2 7h9v6H2zM11 8h8m-8 4h8M4 13l-1 4h3l1-4M5 7V4h3v3',
  mortar:'M4 17l3-9h6l3 9zM7 8 5 3h3l1 5m2 0 1-5h3l-2 5M3 17h14',
  decoy:'M4 4h6v12H4zM10 6l7 2v4l-7 2M13 3v2m3 10v2M6 7h2m-2 3h2',
  'type-cr-11':'M3 5h14l-2 8-5 4-5-4zM10 7a3 3 0 1 0 .1 0M6 3c2-1.5 6-1.5 8 0',
  'type-ar-08':'M2 9h7l2-3h3l2 3h2v3h-2l-2 3h-3l-2-3H2zM12 3l2 2-2 2m-4 6 2 2-2 2',
  'type-ctx-4096k':'M3 4h14v13H3zM8 4V2h4v2M7 9a3 3 0 1 0 6 0M10 12v3m-3 0h6',
  'type-os-sw':'M3 3h14v14H3zM6 8h7l-2-2m2 2-2 2m3 3H7l2-2m-2 2 2 2',
  // S14-D: the fourteenth tier.
  'adaptive-shield':'M10 2l7 3v5c0 4-3 7-7 8-4-1-7-4-7-8V5zM7 7h2v2H7zm4 0h2v2h-2zM7 11h2v2H7zm4 0h2v2h-2z',
  'pulse-cannon':'M2 8h9v5H2zM11 9h4l3-2v7l-3-2h-4M4 13l-1 4h3l1-4M13 6l1-3m2 4 2-2',
  smoke:'M4 15a3 3 0 0 1 1-6 4 4 0 0 1 8 0 3 3 0 0 1 2 6zM6 4h3M12 3h3',
  'type-tps-18':'M5 3h10l-2 8H7zM7 11l-2 6m8-6 2 6M2 14h4m8 0h4',
  'type-cr-12':'M3 5h14l-2 8-5 4-5-4zM7 8h2v2H7zm4 0h2v2h-2zM9 11h2v2H9z',
  'type-hd-06':'M4 9a6 6 0 0 1 12 0v4H4zM7 10h2m2 0h2M2 7l2 1m14-1-2 1M10 1v2',
  // S15-D: the fifteenth tier.
  'silent-carbine':'M1 8h7l1-1h4v6H9l-1-1H1zM13 9h6v2h-6M5 12l-1 4h3l1-4M15 6c1 1 1 7 0 8m3-10c2 2 2 10 0 12',
  interceptor:'M2 9h8l4 2-4 2H2zM12 4l2 3m2-5 1 4M14 15l2 3m-6-1v2M5 7V5m0 8v2',
  'type-hd-07':'M5 4h10l3 5-3 6H5L2 9zM5 9h10M7 2l-2 2m8-2 2 2M3 17h2m3 0h4m3 0h2',
  'type-cr-13':'M2 4h16v9l-4 5H6l-4-5zM10 6v8m-3-6 6 4m0-4-6 4',
  'type-os-int':'M3 3h14v14H3zM5 12c2-4 4-6 10-6m-3-2 3 2-3 2M6 15l2-2',
  // S16-D: the sixteenth tier.
  'jammer-cannon':'M9 7h9v6H9zM9 8 4 5 2 7m7 1L3 10m6 2-5 3-2-2M5 10a1.5 1.5 0 1 0 .1 0M12 13l-1 4h3l1-4',
  barrier:'M10 18V9M10 9 4 3m6 6 6-6M10 9V2M3 13a9 9 0 0 1 14 0M8 18h4',
  flak:'M3 17h10v-3H3zM6 14l6-11m-4 11 6-11m-4 11 6-11M12 3h6M14 8h3',
  'heavy-bazooka':'M2 7h14v6H2zM5 4h2v12H5zM9 5h3v2H9zm4 0h3v2h-3zM10 13l-1 4h3l1-4',
  'type-cr-14':'M5 6h10l3 11H2zM1 4h18v3H1zM8 10h4M10 2v2',
  'type-ar-09':'M4 2h4v9H4zM4 11h12v4H4zM11 9a4 4 0 0 1 0 8m-2-8a4 4 0 0 0 0 8',
  'type-ctx-8192k':'M6 15h8v3H6zM6 11h8v3H6zM6 7h8v3H6zM7 3h6v3H7zM3 18h14',
  'type-os-def':'M3 3h14v14H3zM5 13c0-3 2-4 4-4v5zm10 0c0-3-2-4-4-4v5zM7 9c0-4 6-4 6 0',
  // S17-D: the seventeenth tier.
  'thermal-plasma':'M2 3a8 7 0 0 1 0 14zM2 10h4M8 7h8v6H8zM10 7V4m3 3V4m3 3V4M10 13l-1 4h3l1-4',
  'pile-launcher':'M5 5h12v4H5zM5 9h12v4H5zM1 6h4v2H1zm1 4h3v2H2zM14 3h2v2h-2zM10 13l-1 4h3l1-4',
  carpet:'M1 9h18v4H1zM3 9V7h2v2m2 0V7h2v2m2 0V7h2v2m2 0V7h2v2M17 13l2 2M9 13v3',
  katana:'M2 17 4 15M4 15l2-2M6 13l1 1M5 12l1 1M6 13C11 9 15 6 19 2M7 14c5-3 9-7 11-10',
  'type-cr-15':'M4 8a6 6 0 1 0 12 0zM5 8V2h2v6m6 0V2h2v6M10 10a2 2 0 1 0 .1 0',
  'type-tps-20':'M1 10l9-4h6v8h-6zM16 7a2 2 0 1 1 0 3m0 0a2 2 0 1 1 0 3M8 6l3-3m-3 11 3 3',
  'type-os-thm':'M3 3h14v14H3zM7 15h6M8 15V9a2 3 0 0 1 4 0v6M6 11l2 1m6-1-2 1M10 5v1',
  // S18/19-D: the eighteenth and nineteenth tiers.
  'moe-beam':'M2 9h14v3H2zM6 6h2v3H6zm3 0h2v3H9zm3 0h2v3h-2zM16 8l3-2v7l-3-2M5 12l-1 4h3l1-4',
  'rail-cannon':'M2 6h15v2H2zM2 11h15v2H2zM5 8v3m5-3v3m5-3v3M16 4a4 4 0 0 1 0 11',
  'quad-shotgun':'M5 5h9v9H5zM14 6h4v3h-4zm0 4h4v3h-4zM2 7h3v5H2zM8 14l-1 4h3l1-4',
  rapier:'M2 18l2-2m0 0 2 2m-2-2-2-2M6 14a2.5 2.5 0 1 1 3.5-3.5L6 14zM9 11 19 1',
  buster:'M1 8h13v4H1zM14 6h5v8h-5zM3 12l-1 5h3l1-5M6 5h4v3H6z',
  'twin-needle':'M2 6h6v8H2zM8 8l11-1M8 12l11 1M11 6v4m4-3v4',
  'quad-light':'M8 8h4v3H8zM8 9 3 3 1 7m11 2 5-6 2 4M8 11l-5 5-2-2m11-3 5 5 2-2',
  'type-cr-16':'M2 12a8 6 0 0 1 16 0v3H2zM9 4l2-2 1 4M4 14h12',
  'type-ctx-16k':'M3 8h11a3 3 0 0 1 0 6H3zM6 6v10m4-10v10M17 9l2-3v10l-2-3',
  'type-os-ovl':'M6 2h8v16H6zM8 2v2m4-2v2M8 7h4m-4 3h4m-4 3h4M7 18v-2m2 2v-2m2 2v-2m2 2v-2',
  'type-cr-17':'M3 3h14l-1 6-6 9-6-9zM7 6h1m2 0h1m2 0h1M10 9v5',
  'type-ar-10':'M5 2h3v15H5zM12 2h3v15h-3zM3 9a3.5 2 0 0 0 7 0M10 9a3.5 2 0 0 0 7 0',
  'type-tps-22':'M1 6h18v7H1zM4 13v3m4-3v3m4-3v3m4-3v3M1 6 3 3m16 3-2-3',
  'type-os-crit':'M10 2a8 8 0 1 0 .1 0zM10 3v4m0 6v4M3 10h4m6 0h4M10 9a1 1 0 1 0 .1 0',
  // S20-D: the twentieth tier.
  'ram-drone':'M2 15l16-7M3 14a3 1.2 0 1 0 .1 0M9 11a3 1.2 0 1 0 .1 0M15 8a3 1.2 0 1 0 .1 0M4 16v1m6-4v1m6-4v1',
  'resonance-rifle':'M12 8h6v4h-6zM14 12l-1 4h3M12 10c-2-3-3 3-5 0s-3 3-5 0M12 10c-2 3-3-3-5 0s-3-3-5 0',
  'flame-sword':'M1 16l3-3M3 12l3 3M5 14 18 4v4L7 16zM8 11l2-4 1 3 2-5 1 3 3-4',
  'composite-barrier':'M6 4l5 0 3 5-3 5H6L3 9zM13 5c3-1 5-3 6-4-1 6-3 10-7 13M7 14v3h3v-3',
  'type-cr-18':'M1 13l6-7h9v8H6zM14 6a2.5 2.5 0 1 1 0 5m2 0a2.5 2.5 0 1 1 0 5M9 10h3',
  'type-tps-24':'M10 6a4 4 0 1 0 .1 0M10 6V1m0 13v5M6 10H1m13 0h5M8 1h4M8 19h4M1 8v4M19 8v4',
  'type-os-syn':'M3 3h14v14H3zM7 15V6m6 9V6M7 15h6M10 7a1 1 0 1 0 .1 0M10 11a1 1 0 1 0 .1 0'
};
const atlasBase=new URL('../../assets/ui/',import.meta.url);
const thumbs=new Map();
let artworkReady;
export function loadPartThumbs(){
  if(typeof Image==='undefined')return Promise.resolve();
  return artworkReady??=(async()=>{
    try{
      const response=await fetch(new URL('part-thumbs.json',atlasBase));
      if(!response.ok)return;
      const {atlases,parts}=await response.json();
      const images=await Promise.all(atlases.map(async atlas=>{
        const image=new Image();
        image.src=new URL(atlas.file,atlasBase).href;
        try{await image.decode();return {...atlas,image};}catch{return null;}
      }));
      for(const [id,tile] of Object.entries(parts)){
        const atlas=images[tile.atlas];
        if(atlas)thumbs.set(id,{...tile,atlas});
      }
      return thumbs.size;
    }catch{return 0;}
  })();
}
export const partThumb=id=>thumbs.get(id);
export const partThumbCount=()=>thumbs.size;
if(typeof window!=='undefined')loadPartThumbs();

function typeIcon(key,icon){
  return typeGlyphs[key]?'<svg class="raven-icon h3-type-icon" aria-hidden="true" viewBox="0 0 20 20"><path d="'+typeGlyphs[key]+'"/></svg>':icon(key);
}
function thumb(id,key,icon,card=false){
  const tile=partThumb(id);
  if(!tile)return '<span class="h3-thumb" data-thumb="'+(id?'fallback':'empty')+'">'+(id?typeIcon(key,icon):'')+'</span>';
  const {atlas,x,y,width,height}=tile;
  const offset=(n,available)=>available?100*n/available:0;
  let style='background-image:url(&quot;'+esc(atlas.image.src)+'&quot;);background-size:'+(100*atlas.width/width)+'% '+
    (100*atlas.height/height)+'%;background-position:'+offset(x,atlas.width-width)+'% '+offset(y,atlas.height-height)+'%';
  const bounds=card&&tile.card?.touch;
  if(bounds){
    const [w,h,dx,dy,angle]=bounds;
    style+=';--h3-fit-x:'+width/w+';--h3-fit-y:'+width/h+';--h3-nudge-x:'+(-100*dx/width)+'%;--h3-nudge-y:'+
      (-100*dy/height)+'%;--h3-art-tilt:'+angle+'deg';
  }
  return '<span class="h3-thumb" data-thumb="art" data-atlas-cell="'+esc(atlas.file+':'+x+':'+y)+'"'+
    (bounds?' data-touch-ink="'+bounds[0]/width+','+bounds[1]/height+'"':'')+' style="'+style+'"></span>';
}
function cardPrice(row){
  if(!row.price)return '';
  const price=creditsInThousands(row.price);
  return '<span class="h3-price-full">'+esc(row.price)+'</span><span class="h3-price-short">'+price+
    '<span class="h3-price-unit"> CR</span></span>';
}
export const frameOutline=(active='')=>'<svg viewBox="0 0 160 142" aria-hidden="true">'+
  mechOutline.map(([slots,path])=>'<path'+(slots.includes(active)?' class="active"':'')+' d="'+path+'"/>').join('')+'</svg>';
export function slotRail(e,icon){
  let family;
  return '<nav class="h1-slots" aria-label="장착 슬롯">'+e.slotRows.map(row=>{
    const heading=family===row.family?'':'<small class="h1-family">'+esc(row.family)+'</small>';
    family=row.family;
    return heading+'<button class="h1-slot"'+action(row)+' aria-pressed="'+row.active+'" aria-label="'+esc(row.label)+'" title="'+esc(row.label)+'">'+icon(row.icon)+
      '<span>'+esc(row.label)+'</span>'+thumb(partArtId(row.equippedId,row.id),row.icon,icon)+
      (row.rewardNew?'<b class="raven-new h3-slot-new">NEW</b>':row.fresh?'<i aria-label="신규 입고"></i>':'')+'</button>';
  }).join('')+'</nav>';
}
// WEAPON-CLASS: a small outlined class badge beside the weapon type (직사 / 유도 / 곡사 / 근접 / 자율).
const trajectoryBadge=type=>type?.badge?'<span class="h3-traj" data-trajectory="'+esc(type.trajectory)+'" title="탄도 '+esc(type.badge)+'">'+esc(type.badge)+'</span>':'';
const touchTypes={'이각 경량':'경량','이각 중량':'중량','고속 회복':'고속회복'};
export function candidateList(e,icon,flipped){
  return (e.listNote?'<p class="h1-caution h3-list-note" role="note">'+esc(e.listNote)+'</p>':'')+
    '<div class="h1-candidates" data-part-role="list" data-h3-body="cards">'+e.listRows.map(row=>{
    const key=row.type?.icon??'slot-'+e.slot;
    const artwork=partArtId(row.id,e.slot),status=cardStatus(row);
    const type=row.type?.short??(artwork?'기본':'미장착');
    const touchType=touchTypes[type];
    const tightPrice=row.representative?.delta.replace(' ','').length>=7;
    const shortStatus=shortPartStatus[status]??status?.replace(/ 장착 중$/u,'');
    const chip=status?'<span class="h1-chip" title="'+esc(status)+'" data-status="'+esc(status)+'"'+
      (row.id===flipped?' data-flip':'')+'>'+esc(shortStatus)+'</span>':'';
    return '<button type="button" class="part-row"'+action(row)+(row.active?' data-current-row="true"':'')+
      (row.id===e.previewPart?' data-preview':'')+' aria-label="'+esc([row.label,row.status,row.price].filter(Boolean).join(' · '))+
      '" title="'+esc(row.label)+'"><span class="h3-card-type">'+typeIcon(key,icon)+
      '<span'+(touchType?' class="h3-type-wide"':'')+'>'+esc(type)+'</span>'+
      (touchType?'<span class="h3-type-touch">'+esc(touchType)+'</span>':'')+trajectoryBadge(row.type)+'</span>'+
      '<span class="h3-card-art">'+thumb(artwork,'slot-'+e.slot,icon,true)+
      (row.stock?'<span class="h3-card-stock" data-stock>'+esc(row.stock)+'</span>':'')+'</span>'+
      '<strong class="h3-card-caption"><span class="h3-model"'+(row.id.length>=8?' data-long-model':'')+'>'+
      esc(row.id==='-'?row.label:row.id.toUpperCase())+'</span>'+chip+'</strong><small class="h3-card-numbers"'+(tightPrice?' data-compact-price':'')+'><span class="h3-card-price">'+
      cardPrice(row)+'</span>'+
      (row.representative?.delta&&row.representative.delta!=='—'?change({...row.representative,delta:row.representative.delta.replace(' ','')}):'')+'</small></button>';
  }).join('')+'</div>';
}
export function totalsStrip(e){
  const gauges=e.totals.filter(row=>row.limit).map(row=>{
    const limit=row.limit[1],bound=row.limit[0],scale=Math.max(bound,limit*1.2,row.before,row.after);
    const pct=n=>100*n/scale+'%';
    const changeWidth=Math.abs(Math.min(row.after,limit)-Math.min(row.before,limit));
    const bar='<div class="h1-track" role="img" aria-label="'+esc(row.label+' '+total(row))+'">'+
      '<i class="h1-fill" style="width:'+pct(Math.min(row.before,bound))+'"></i>'+
      (changeWidth?'<i class="h1-ghost" data-tone="'+row.tone+'" style="left:'+pct(Math.min(row.before,row.after,limit))+
        ';width:'+pct(changeWidth)+'"></i>':'')+
      '<i class="h1-mark" style="left:'+pct(limit)+'"></i>'+
      (row.after>limit?'<i data-excess class="h1-excess" style="left:'+pct(limit)+';width:'+pct(row.after-limit)+'"></i>':'')+'</div>';
    const changed=row.tone!=='neutral',limitChanged=bound!==limit;
    const from=changed?format(row.before)+' → ':'';
    return '<div class="h1-total" data-gauge="'+esc(row.label)+'" data-tone="'+(changed?row.tone:limitChanged?'limit':'neutral')+
      '" data-roll-key="'+esc(row.label)+'"><span>'+esc(row.label)+'</span><b data-spare="'+(limit-row.after)+'"><span class="h3-gauge-value">'+
      from+'<output data-roll="'+row.after+'">'+format(row.after)+'</output></span><span class="h3-gauge-limit"> / '+
      (limitChanged?'<span class="h3-previous-limit">'+format(bound)+'→</span>':'')+format(limit)+'</span>'+
      (changed?change(row):'')+'</b>'+bar+'<small>'+
      (limitChanged?'<span class="h3-limit-change">한도 '+format(bound)+' → '+format(limit)+' · </span>':'')+
      '<span>여유 '+format(limit-row.after)+'</span></small></div>';
  }).join('');
  const metrics=frameStripRows(e.frameStats),touch=frameStripRows(e.frameStats,true).slice(0,4);
  return '<aside class="h1-totals h3-totals" aria-label="기체 총량"><div class="h3-gauges">'+gauges+'</div><div class="h3-frame-metrics">'+
    metrics.map(row=>'<div class="h3-frame-metric" data-tone="'+row.tone+'" data-frame-key="'+row.key+'" data-roll-key="'+row.key+
      '" style="--touch-order:'+touch.indexOf(row)+'"'+(touch.includes(row)?' data-touch-metric':'')+'><span>'+esc(row.label)+'</span>'+
      '<b>'+(row.tone!=='neutral'?format(row.before)+' → ':'')+'<output data-roll="'+row.after+'">'+format(row.after)+'</output>'+
      (row.unit?'<small> '+esc(row.unit)+'</small>':'')+'</b>'+
      (row.tone==='neutral'?'':change(row))+'</div>').join('')+'</div>'+
    (e.overload?'<small class="part-excess" role="status">출격 불가 · '+esc(e.overload)+'</small>':'')+
    (e.caution?'<small class="h1-caution">'+esc(e.caution)+'</small>':'')+
  '</aside>';
}
export function comparisonMarkup(e,icon){
  const d=e.detail;
  const showFrame=e.specView==='frame';
  const switcher='<nav class="h3-spec-switch" aria-label="비교 대상">'+['part','frame'].map((mode,i)=>
    '<button type="button" data-hangar-action="spec-view/'+mode+'" aria-pressed="'+(e.specView===mode)+'" aria-keyshortcuts="V" title="V">'+
    ['부품 스펙','기체 스펙'][i]+'</button>').join('')+'</nav>';
  if(!d&&!showFrame)return switcher+'<p class="raven-message">'+
    esc(e.empty??'입고된 부품이 없습니다.')+'</p>';
  const summary=d?partSummary(e,d,icon,switcher):switcher;
  const tiles=d?.tiles.length?'<div class="h3-tiles" data-tile-count="'+d.tiles.length+'" aria-label="핵심 스펙">'+d.tiles.map(row=>{
    const number=item=>'<div data-key-spec="'+item.key+'" data-value="'+item.after+'"><span>'+esc(item.label)+'</span><strong>'+
      esc(item.candidate)+'</strong><small><span>'+esc(item.current)+'</span> '+change(item)+'</small></div>';
    return '<div class="h3-tile">'+number(row)+(row.extra?number(row.extra):'')+'</div>';
  }).join('')+'</div>':'';
  return '<section class="part-column part-detail h1-comparison" data-part-role="detail" data-part-id="'+esc(d?.id??'-')+'">'+
    summary+tiles+statTable(showFrame?e.frameStats:d.displayStats,showFrame)+
    (!showFrame?'<aside class="h1-part-info">'+(d.note?'<p>'+esc(d.note)+'</p>':'')+'<dl>'+
      d.info.filter(([label])=>label!=='장착 위치').map(([label,value])=>'<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>').join('')+
      '</dl></aside>':'')+'</section>';
}
function partSummary(e,d,icon,switcher){
  const key='slot-'+e.slot;
  // HANGAR-SHOP: the detail column is information only. The hardpoint is chosen in the slot rail.
  const mounts='<span class="h22-mounted-slot" data-compare-target>비교 대상: '+esc(d.target??e.slotLabel)+'</span>';
  return '<header class="h3-part-head"><div class="h3-part-art">'+thumb(partArtId(d.id,e.slot),key,icon)+
    (d.placeholder&&!d.fieldCasing?'<small class="h3-placeholder">임시 외형</small>':'')+'</div><div class="h3-part-heading">'+switcher+'<h3>'+esc(d.label)+'</h3>'+
    (d.type?'<p class="h3-type-line">'+typeIcon(d.type.icon,icon)+esc([d.type.label,d.type.attribute].filter(Boolean).join(' · '))+trajectoryBadge(d.type)+'</p>':'')+
    '<div class="h1-meta">'+(d.price&&!e.selling?'<b>'+format(d.price)+' CR</b>':'')+
    (d.status?'<span class="h1-chip" data-status="'+esc(d.status)+'">'+icon(statusIcon(d.status))+
      esc(d.status==='CR 부족'?d.saleReason||d.status:d.status)+'</span>':'')+
    '</div>'+(d.saleReason&&d.status!=='CR 부족'?'<p class="h1-caution h3-sale-reason" title="'+esc(d.saleReason)+'">'+esc(d.saleReason)+'</p>':'')+
    (d.movedNote&&d.actions.some(row=>row.action==='install'&&!row.disabled)?'<p class="h1-caution h3-moved-note" role="note">'+esc(d.movedNote)+'</p>':'')+
    '</div><div class="h3-fitted-line"><p class="h3-current-part"><span>현재</span>'+thumb(partArtId(d.currentId,e.slot),key,icon)+'<b title="'+esc(d.current)+'">'+
    esc(d.current)+'</b></p>'+
    mounts+'</div></header>';
}
function statTable(stats,frame){
  return '<div class="part-specs" aria-label="'+(frame?'기체 성능 비교':'부품 성능 비교')+'"><table><thead><tr><th>스펙</th><th>현재</th><th>'+
    (frame?'장착 후':'후보')+'</th><th>차이</th><th aria-label="상대 크기"></th></tr></thead><tbody>'+
    stats.map(row=>'<tr data-stat="'+esc(row.key)+'"'+(frame?' data-frame-tone="'+row.tone+'"':'')+'><th scope="row"><span tabindex="0" title="'+esc(row.help)+'">'+esc(row.label)+'</span></th>'+
      row.values.map(value=>'<td>'+esc(value.number)+(value.unit?'<small> '+esc(value.unit)+'</small>':'')+
        (value.total?'<small class="h21-volley"> ('+esc(value.total)+')</small>':'')+'</td>').join('')+'<td>'+change(row)+'</td>'+
      '<td><span class="h1-mini" data-tone="'+row.tone+'"><i style="width:'+Math.min(100,100*row.bars[0])+'%"></i>'+
        '<i style="width:'+Math.min(100,100*row.bars[1])+'%"></i></span></td></tr>').join('')+
    '</tbody></table></div>';
}
// HANGAR-SHOP: the action strip fixed under the parts list. One line names the chosen part and the
// price and balance change; the primary and secondary buttons sit at its right. A purchase or sale turns
// the same strip into its confirmation.
export function actionStripMarkup(strip,actionButton){
  if(!strip)return '';
  const state=strip.confirm?'confirm':strip.controls.length?'ready':'idle';
  const label=strip.confirm?strip.confirm.text:strip.line;
  const second=[strip.detail,!strip.confirm&&strip.reason?strip.reason:''].filter(Boolean).join(' · ');
  return '<div class="h3-action-strip" data-strip="'+state+'" role="group" aria-label="부품 동작">'+
    '<p class="h3-strip-line" title="'+esc(label)+'"><span>'+esc(strip.title)+'</span>'+
    (second?'<small'+(strip.reason&&!strip.confirm?' class="h1-caution"':'')+'>'+esc(second)+'</small>':'')+'</p>'+
    '<span class="h3-strip-buttons">'+strip.controls.map(row=>actionButton(row)).join('')+'</span></div>';
}
export function transactionMarkup(d){
  const quote=d.confirmation;
  const detail=[['결제 후 잔액',format(quote.balance)+' CR']];
  if(quote.installing)detail.push(['장착 위치',d.slotLabel],['보관함으로',quote.replaced],['이동할 슬롯',quote.moved],
    ...d.totals.filter(row=>row.limit).map(row=>[row.label,total(row)]));
  return '<div class="h1-confirm" role="group" aria-label="'+(quote.selling?'판매 확인':'구매 확인')+'"><h3>'+
    (quote.selling?'판매 확인':quote.installing?'구매 후 장착':'구매 확인')+'</h3><p>'+esc(d.label)+'</p>'+
    '<strong>'+format(quote.amount)+' CR</strong>'+detail.filter(([,value])=>value).map(([label,value])=>
      '<div class="raven-fact"><span>'+esc(label)+'</span><b>'+esc(value)+'</b></div>').join('')+
    (quote.installing&&d.reason?'<p class="part-excess">'+esc(d.reason)+'</p>':'')+
    '<footer><button type="button" class="primary"'+action({action:quote.action,selected:true})+'>확정</button>'+
    button({action:'unquote',label:'취소'})+'</footer></div>';
}
