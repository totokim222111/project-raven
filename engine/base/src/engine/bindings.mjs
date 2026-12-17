// A primary and alternate keyboard/mouse input share each gameplay action.
export const actions={
  forward:['전진','KeyW'],back:['후진','KeyS'],left:['왼쪽 이동','KeyA'],right:['오른쪽 이동','KeyD'],
  lookLeft:['시점 왼쪽','ArrowLeft'],lookRight:['시점 오른쪽','ArrowRight'],lookUp:['시점 위','ArrowUp'],lookDown:['시점 아래','ArrowDown'],
  w1:['왼손 무장','Mouse2','Digit2'],w3:['왼쪽 어깨 무장','KeyQ','Digit4'],
  w0:['오른손 무장','Mouse0','Digit1'],w2:['오른쪽 어깨 무장','KeyE','Digit3'],
  fly:['점프 / 상승','Space'],qb:['퀵부스트','ShiftLeft','ShiftRight'],ab:['어설트 부스트','KeyF'],boost:['활주 전환','ControlLeft'],
  lock:['타깃 어시스트','KeyC','Mouse1'],cycle:['다음 표적','Tab'],repair:['수리','KeyR'],pause:['일시정지','Escape'],vr:['VR 전환','KeyV'],
};
export const typeA={w1:6,w3:4,w0:7,w2:5,fly:0,qb:2,ab:10,boost:1,lock:11,cycle:null,repair:12,pause:9};
const padNames=['A / ×','B / ○','X / □','Y / △','LB / L1','RB / R1','LT / L2','RT / R2','View / Create','Menu / Options','LS / L3','RS / R3','십자 ↑','십자 ↓','십자 ←','십자 →'];
const labels={Mouse0:'마우스 왼쪽',Mouse1:'휠 클릭',Mouse2:'마우스 오른쪽',Mouse3:'마우스 4',Mouse4:'마우스 5',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→',ShiftLeft:'왼쪽 Shift',ShiftRight:'오른쪽 Shift',ControlLeft:'왼쪽 Ctrl',ControlRight:'오른쪽 Ctrl',AltLeft:'왼쪽 Alt',AltRight:'오른쪽 Alt',Escape:'Esc'};
const short={Mouse0:'LMB',Mouse1:'MMB',Mouse2:'RMB',ShiftLeft:'L Shift',ShiftRight:'R Shift',ControlLeft:'L Ctrl',ControlRight:'R Ctrl'};
export const keyName=(code,compact=false)=>!code?'—':(compact&&short[code])||labels[code]||code.replace(/^(Key|Digit)/,'');
export const padName=(index,compact=false)=>index==null?'—':compact?padNames[index].split(' / ')[0]:padNames[index];
export const validKey=k=>typeof k==='string'&&/^(?:Key[A-Z]|Digit[0-9]|Mouse[0-4]|Arrow(?:Up|Down|Left|Right)|(?:Shift|Control|Alt)(?:Left|Right)|Space|Tab|Escape|Enter|Backspace|CapsLock|Backquote|Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Comma|Period|Slash|Home|End|PageUp|PageDown|Insert|Delete|F(?:[1-9]|1[0-9]|2[0-4])|Intl(?:Backslash|Ro|Yen)|Lang[1-5]|Convert|NonConvert|KanaMode|NumLock|ScrollLock|ContextMenu|Numpad(?:[0-9]|Add|Subtract|Multiply|Divide|Decimal|Equal|Comma|Enter))$/.test(k);
const validPad=n=>Number.isInteger(n)&&n>=0&&n<16;
export function defaultBindings(){
  return {key:Object.fromEntries(Object.entries(actions).map(([k,[,a,b]])=>[k,[a,b??null]])),pad:{...typeA}};
}
export function readBindings(data){
  const result=defaultBindings();
  for(const device of ['key','pad']){
    const saved=data?.[device];if(!saved||typeof saved!=='object')continue;
    const parsed={},seen=new Set();
    let ok=true;
    for(const [id,defaultValue] of Object.entries(result[device])){
      const value=Object.hasOwn(saved,id)?saved[id]:defaultValue;
      const values=device==='key'?value:[value];
      if(!Array.isArray(values)||values.length!==(device==='key'?2:1)){ok=false;break;}
      for(const v of values){
        if(v===null)continue;
        if(!(device==='key'?validKey(v):validPad(v))||seen.has(v)){ok=false;break;}
        seen.add(v);
      }
      parsed[id]=device==='key'?[...values]:value;
    }
    if(ok)result[device]=parsed;
  }
  return result;
}
export function assignBinding(bindings,device,action,slot,value){
  const table=bindings[device];
  if(!table||!Object.hasOwn(table,action)||!(device==='key'?validKey(value)&&[0,1].includes(slot):validPad(value)))return false;
  const old=device==='key'?table[action][slot]:table[action];
  for(const id of Object.keys(table)){
    if(device==='key'){const at=table[id].indexOf(value);if(at>=0)table[id][at]=old;}
    else if(table[id]===value)table[id]=old;
  }
  if(device==='key')table[action][slot]=value;else table[action]=value;
  return true;
}
export function stickVector(x=0,y=0,dead=.15){
  const len=Math.hypot(x,y);
  if(!Number.isFinite(len)||len<=dead)return [0,0];
  const gain=(Math.min(1,len)-dead)/((1-dead)*len);
  return [x*gain,y*gain];
}
