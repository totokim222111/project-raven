import {actions,assignBinding,defaultBindings,keyName,padName,validKey,padFamily} from '../engine/bindings.mjs';

export class BindingEditor{
  constructor(input,save,sound){
    this.input=input;this.save=save;this.sound=sound;this.device='key';this.waiting=null;this.swallow=0;
    window.addEventListener('keydown',e=>{
      if(!this.waiting)return;
      e.preventDefault();e.stopImmediatePropagation();
      if(e.repeat)return;
      if(e.code==='Escape'){this.cancel();return;}
      if(this.device==='key'&&validKey(e.code))this.accept(e.code);
    },true);
    window.addEventListener('pointerdown',e=>{
      if(!this.waiting||this.device!=='key'||e.pointerType==='touch'||e.target.closest('[data-cancel-bind]'))return;
      if(e.button<0||e.button>4)return;
      e.preventDefault();e.stopImmediatePropagation();this.swallow=performance.now()+450;this.accept('Mouse'+e.button);
    },true);
    window.addEventListener('click',e=>{if(e.detail&&performance.now()<this.swallow){e.preventDefault();e.stopImmediatePropagation();}},true);
    window.addEventListener('contextmenu',e=>{if(this.waiting||performance.now()<this.swallow)e.preventDefault();});
    input.onPadCapture=buttons=>{
      if(!this.waiting)return false;
      // Tap Back to cancel capture. Hold to deliberately assign the same button.
      if(this.device==='pad'&&buttons.includes(1))this.backAt=performance.now();
      if(this.backAt!=null){
        if(!input.pad.isDown(1))this.cancel();
        else if(performance.now()-this.backAt>=650)this.accept(1);
        return true;
      }
      if(this.device==='pad'){const choice=buttons.find(b=>b<16&&b!==input.bindings.pad.scan);if(choice!==undefined)this.accept(choice);}
      else if(buttons.includes(1))this.cancel();
      return true;
    };
  }
  mount(el){
    this.device=this.input.device==='pad'?'pad':'key';this.el=el;this.waiting=null;this.render();
    el.onclick=e=>{
      const b=e.target.closest('button');if(!b)return;
      if(b.dataset.symbols){
        const value=b.dataset.symbols;
        if(value==='auto')delete this.input.bindings.symbols;else this.input.bindings.symbols=value;
        this.save();this.render();this.el.querySelector('[data-symbols="'+value+'"]').focus({preventScroll:true});this.sound.cue('step');
      }else if(b.dataset.device){this.device=b.dataset.device;this.render();this.el.querySelector('[data-device="'+this.device+'"]').focus();this.sound.cue('step');}
      else if(b.hasAttribute('data-cancel-bind'))this.cancel();
      else if(b.hasAttribute('data-reset-bind')){
        this.input.bindings[this.device]=defaultBindings(Object.hasOwn(this.input.bindings.key,'scan'))[this.device];this.save();this.render();
        this.el.querySelector('[data-reset-bind]').focus();this.sound.cue('confirm');
      }else if(b.dataset.binding){
        this.waiting={id:b.dataset.binding,slot:Number(b.dataset.slot)};
        this.backAt=null;this.input.pad.suppress();this.render();this.el.querySelector('[data-cancel-bind]').focus({preventScroll:true});this.sound.cue('select');
      }
    };
  }
  close(){this.backAt=null;this.waiting=null;this.el=null;}
  cancel(){this.backAt=null;if(!this.waiting)return;const selected=this.waiting;this.waiting=null;this.render();this.focus(selected);this.sound.cue('back');}
  focus(s){this.el?.querySelector('[data-binding="'+s.id+'"][data-slot="'+s.slot+'"]')?.focus({preventScroll:true});}
  accept(value){
    const selected=this.waiting;if(!assignBinding(this.input.bindings,this.device,selected.id,selected.slot,value))return;
    this.backAt=null;this.input.pad.suppress();this.waiting=null;this.save();this.render();this.focus(selected);this.sound.cue('confirm');
  }
  render(){
    if(!this.el)return;
    const key=this.device==='key',table=this.input.bindings[this.device],waiting=this.waiting;
    const binding=this.input.bindings,face=padFamily(binding);
    const cap=i=>padName(i,true,binding);
    const padHelp=key?'':'<p class="bind-note">메뉴 · '+cap(0)+' 확정 · '+cap(1)+' 뒤로 · '+cap(10)+' / '+cap(11)+' 순서 이동 · 오른쪽 스틱 위아래 스크롤<br>기체 · 오른쪽 스틱 좌우 회전 · '+cap(2)+' 길게 실장 비교 · 누른 채 위아래 확대 / 축소</p>';
    const layout=key?'':'<div class="binding-top"><h3>버튼 표시</h3><div>'+Object.entries({auto:'자동',xbox:'Xbox',ps:'PS',switch:'Switch'}).map(([id,name])=>{
      const selected=id===(binding.symbols??'auto');
      return '<button data-symbols="'+id+'" class="choice '+(selected?'on':'')+'" aria-pressed="'+selected+'">'+name+'</button>';
    }).join('')+'</div></div>';
    this.family=face;
    const btn=(id,v,slot)=>'<button class="bind-key" data-binding="'+id+'" data-slot="'+slot+'" aria-label="'+actions[id][0]+' '+(key?(slot?'보조 키':'기본 키'):'패드 버튼')+' 변경">'+(key?keyName(v):padName(v,false,binding))+'</button>';
    this.el.innerHTML='<div class="binding-top"><h3>입력 배치</h3><div>'+['key','pad'].map((d,i)=>'<button data-device="'+d+'" class="choice '+(this.device===d?'on':'')+'" aria-pressed="'+(this.device===d)+'">'+['키보드 · 마우스','게임패드'][i]+'</button>').join(' ')+'</div></div>'+
      '<p class="bind-note">'+(key?'동작 옆의 키를 선택해 바꿀 수 있습니다. 이미 쓰는 키를 고르면 두 배치가 서로 바뀝니다.':'왼쪽 스틱은 이동, 오른쪽은 시점 조작입니다. 하드 록에서는 오른쪽 스틱을 튕겨 그 방향의 표적으로 바꿉니다.')+'</p>'+
      padHelp+layout+'<div class="bind-list">'+Object.entries(table).map(([id,v])=>{
        if(!key&&id==='scan')return '<div class="bind-row"><span>스캔</span><span>'+padName(v,false,binding)+'</span></div>';
        const row=waiting?.id===id;
        return '<div class="bind-row"><span>'+actions[id][0]+'</span>'+(row?'<div class="bind-listen" role="status">'+(key?'키 또는 마우스 버튼 입력':'버튼 입력 · '+padName(1,true,binding)+' 취소 / 길게 눌러 배정')+' <button data-cancel-bind>취소</button></div>':(key?btn(id,v[0],0)+btn(id,v[1],1):btn(id,v,0)))+'</div>';
      }).join('')+'</div><button class="sub-button bind-reset" data-reset-bind>'+ (key?'키보드 · 마우스':'Type A')+' 기본값 복원</button>';
  }
}

// Resolve from the live DOM on every edge. Several menus rebuild their controls on selection.
export function padTargets(root,selector='button,a[href],input,select,summary,[role="button"]'){
  return [...root.querySelectorAll(selector)].filter(b=>!b.matches(':disabled,[type="hidden"]')&&
    !b.closest('[hidden],[inert]')&&b.getClientRects().length&&getComputedStyle(b).visibility==='visible');
}

export function focusPad(b){
  if(!b?.isConnected)return;
  b.focus({preventScroll:true});
  b.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
}

export function padNeighbor(buttons,focus,key){
  if(!buttons.length)return;
  const i=buttons.indexOf(focus),n=buttons.length;
  if(i<0)return buttons[0];
  if(key==='previousControl'||key==='section-')return buttons[(i+n-1)%n];
  if(key==='nextControl'||key==='section+')return buttons[(i+1)%n];
  if(!['left','right','up','down'].includes(key))return;
  const x=key==='left'||key==='right',sign=key==='left'||key==='up'?-1:1;
  const from=focus.getBoundingClientRect(),fx=from.x+from.width/2,fy=from.y+from.height/2;
  let best,cost=Infinity;
  for(const b of buttons){
    if(b===focus)continue;
    const r=b.getBoundingClientRect(),dx=r.x+r.width/2-fx,dy=r.y+r.height/2-fy;
    const forward=(x?dx:dy)*sign,cross=Math.abs(x?dy:dx);
    if(forward<4)continue;
    const gap=Math.max(0,cross-(x?from.height+r.height:from.width+r.width)/2);
    const score=forward+cross*.38+gap*3+gap*gap/(forward+4);
    if(score<cost){best=b;cost=score;}
  }
  return best;
}

// Native select popups cannot be driven by the Gamepad API.
function editPadControl(b,key){
  const step=key==='left'?-1:key==='right'?1:0;
  if(b.tagName==='SELECT'&&(step||key==='confirm')){
    const enabled=[...b.options].filter(o=>!o.matches(':disabled'));
    if(!enabled.length)return true;
    b.selectedIndex=enabled[(enabled.indexOf(b.selectedOptions[0])+enabled.length+(step||1))%enabled.length].index;
  }else if(b.type==='range'&&step){
    if(step<0)b.stepDown();else b.stepUp();
  }else return false;
  b.dispatchEvent(new Event('input',{bubbles:true}));
  b.dispatchEvent(new Event('change',{bubbles:true}));
  return true;
}

export function navigatePad(keys,root,preferred,back,onMove){
  if(keys.includes('back')||keys.includes('menu')){back(keys.includes('back')?'back':'menu');return;}
  const buttons=padTargets(root);
  if(!buttons.length)return;
  let focus=buttons.includes(document.activeElement)?document.activeElement:buttons.includes(preferred)?preferred:buttons[0];
  for(const key of keys){
    if(editPadControl(focus,key)){onMove?.();return;}
    if(key==='confirm'){focus.click();return;}
    const best=padNeighbor(buttons,focus,key);
    if(best&&best!==focus)onMove?.();
    focus=best||focus;focusPad(focus);
  }
}

export function scrollPad(root,amount){
  if(!root||!amount)return;
  // Expand nested lists before scrolling their enclosing sheet.
  for(let node=root.contains(document.activeElement)?document.activeElement:root;node;node=node.parentElement){
    if(node.scrollHeight>node.clientHeight+1&&/auto|scroll/.test(getComputedStyle(node).overflowY)){
      const y=node.scrollTop;
      node.scrollTop+=amount;
      if(node.scrollTop!==y)return;
    }
    if(node===root)break;
  }
}
