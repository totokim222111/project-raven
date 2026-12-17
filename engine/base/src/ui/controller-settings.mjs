import {actions,assignBinding,defaultBindings,keyName,padName,validKey} from '../engine/bindings.mjs';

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
      if(this.device==='pad'){const choice=buttons.find(b=>b<16);if(choice!==undefined)this.accept(choice);}
      else if(buttons.includes(1))this.cancel();
      return true;
    };
  }
  mount(el){
    this.el=el;this.waiting=null;this.render();
    el.onclick=e=>{
      const b=e.target.closest('button');if(!b)return;
      if(b.dataset.device){this.device=b.dataset.device;this.render();this.el.querySelector('[data-device="'+this.device+'"]').focus();this.sound.cue('step');}
      else if(b.hasAttribute('data-cancel-bind'))this.cancel();
      else if(b.hasAttribute('data-reset-bind')){
        this.input.bindings[this.device]=defaultBindings()[this.device];this.save();this.render();
        this.el.querySelector('[data-reset-bind]').focus();this.sound.cue('confirm');
      }else if(b.dataset.binding){
        this.waiting={id:b.dataset.binding,slot:Number(b.dataset.slot)};
        this.input.pad.suppress();this.render();this.el.querySelector('[data-cancel-bind]').focus({preventScroll:true});this.sound.cue('select');
      }
    };
  }
  close(){this.waiting=null;this.el=null;}
  cancel(){if(!this.waiting)return;const selected=this.waiting;this.waiting=null;this.render();this.focus(selected);this.sound.cue('back');}
  focus(s){this.el?.querySelector('[data-binding="'+s.id+'"][data-slot="'+s.slot+'"]')?.focus({preventScroll:true});}
  accept(value){
    const selected=this.waiting;if(!assignBinding(this.input.bindings,this.device,selected.id,selected.slot,value))return;
    this.input.pad.suppress();this.waiting=null;this.save();this.render();this.focus(selected);this.sound.cue('confirm');
  }
  render(){
    if(!this.el)return;
    const key=this.device==='key',table=this.input.bindings[this.device],waiting=this.waiting;
    const btn=(id,v,slot)=>'<button class="bind-key" data-binding="'+id+'" data-slot="'+slot+'" aria-label="'+actions[id][0]+' '+(key?(slot?'보조 키':'기본 키'):'패드 버튼')+' 변경">'+(key?keyName(v):padName(v))+'</button>';
    this.el.innerHTML='<div class="binding-top"><h3>입력 배치</h3><div>'+['key','pad'].map((d,i)=>'<button data-device="'+d+'" class="choice '+(this.device===d?'on':'')+'" aria-pressed="'+(this.device===d)+'">'+['키보드 · 마우스','게임패드'][i]+'</button>').join(' ')+'</div></div>'+
      '<p class="bind-note">'+(key?'동작 옆의 키를 선택해 바꿀 수 있습니다. 이미 쓰는 키를 고르면 두 배치가 서로 바뀝니다.':'왼쪽 스틱은 이동, 오른쪽은 시점 조작입니다. 하드 록에서는 오른쪽 스틱을 튕겨 그 방향의 표적으로 바꿉니다.')+'</p>'+
      '<div class="bind-list">'+Object.entries(table).map(([id,v])=>{
        const row=waiting?.id===id;
        return '<div class="bind-row"><span>'+actions[id][0]+'</span>'+(row?'<div class="bind-listen" role="status">'+(key?'키 또는 마우스 버튼 입력':'패드 버튼 입력')+' <button data-cancel-bind>취소</button></div>':(key?btn(id,v[0],0)+btn(id,v[1],1):btn(id,v,0)))+'</div>';
      }).join('')+'</div><button class="sub-button bind-reset" data-reset-bind>'+ (key?'키보드 · 마우스':'Type A')+' 기본값 복원</button>';
  }
}

export function navigatePad(keys,root,preferred,back,onMove){
  const buttons=[...root.querySelectorAll('button:not(:disabled),a[href]')].filter(b=>b.getClientRects().length&&!b.closest('[hidden],[inert]'));
  if(!buttons.length)return;
  let focus=buttons.includes(document.activeElement)?document.activeElement:preferred||buttons[0];
  for(const key of keys){
    if(key==='back'||key==='menu'){back(key);return;}
    if(key==='confirm'){focus.click();return;}
    const horiz=key==='left'||key==='right',sign=key==='left'||key==='up'?-1:1;
    const from=focus.getBoundingClientRect(),fx=from.x+from.width/2,fy=from.y+from.height/2;
    let best=null,bestCost=Infinity;
    for(const b of buttons){
      if(b===focus)continue;
      const r=b.getBoundingClientRect(),dx=r.x+r.width/2-fx,dy=r.y+r.height/2-fy;
      const forward=(horiz?dx:dy)*sign,cross=Math.abs(horiz?dy:dx);
      if(forward<4)continue;
      const cost=forward+cross*2.8+cross*cross/(forward+4);
      if(cost<bestCost){bestCost=cost;best=b;}
    }
    if(best&&best!==focus)onMove?.();
    focus=best||focus;focus.focus({preventScroll:true});focus.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
  }
}
