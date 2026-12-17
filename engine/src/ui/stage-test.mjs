export function isolatedFlightStorage(source,profileKey){
  const values=new Map();
  try{const profile=source?.getItem(profileKey);if(profile)values.set(profileKey,profile);}catch{}
  return {
    getItem:key=>values.get(key)??null,
    setItem:(key,value)=>values.set(key,String(value)),
    removeItem:key=>values.delete(key)
  };
}

export function mountStageTest(host,stages,launch,samples){
  const receipt=host.querySelector('.test-receipt');
  receipt.querySelector('button').onclick=()=>{
    const url=URL.createObjectURL(new Blob([JSON.stringify(samples.report(),null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='gulf-sortie-frame-times.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  const list=host.querySelector('.test-grid'),xr=host.querySelector('[name="test-xr"]');
  xr.addEventListener('change',()=>{xr.dataset.chosen='true';});
  const parts=document.createDocumentFragment();
  for(const stage of stages){
    const n=String(stage.episode).padStart(2,'0');
    const button=document.createElement('button');
    button.type='button';button.id='test-stage-'+n;button.className='test-operation';button.dataset.testEpisode=stage.episode;
    button.setAttribute('aria-label',stage.episode+'장 '+stage.title+' 출격');
    const image=document.createElement('img');image.alt='';image.src=stage.sounding?stage.openingArt:'./assets/stage-test/'+n+'.webp';
    image.loading=stage.episode>6?'lazy':'eager';image.decoding='async';image.width=460;image.height=230;
    const info=document.createElement('span');info.className='test-info';
    const number=document.createElement('span');number.className='test-number';number.textContent=n;
    const names=document.createElement('span');names.className='test-names';
    const title=document.createElement('strong');title.textContent=stage.title;
    const location=document.createElement('small');location.textContent=stage.place.split(' · ').at(-1);
    names.append(location,title);info.append(number,names);
    const arrow=document.createElement('span');arrow.className='test-arrow';arrow.ariaHidden='true';arrow.textContent='↗';
    info.append(arrow);button.append(image,info);
    button.onclick=()=>launch(stage.episode-1,xr.checked);parts.append(button);
  }
  list.append(parts);
  const requested=document.getElementById(location.hash.slice(1));
  if(requested&&list.contains(requested)&&requested.matches('[data-test-episode]'))requestAnimationFrame(()=>{
    requested.focus({preventScroll:true});requested.scrollIntoView({block:'center'});
  });
  return episode=>{
    const groups=samples.report().filter(row=>row.episode===episode);
    receipt.hidden=!groups.length;if(!groups.length)return;
    const row=groups.reduce((best,g)=>g.frames>best.frames?g:best);
    receipt.querySelector('output').textContent=episode+'장 · '+({xr:'VR',touch:'터치',desktop:'데스크톱'}[row.device])+' · '+(row.boost?'어설트 부스트':'일반 비행')+' · '+row.meanFps+' FPS · P95 '+row.p95Ms+' ms'+(row.stereoDraws?' · 양안 P95 '+row.stereoDraws.p95+'콜':'');
  };
}
