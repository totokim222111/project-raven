// A primary and alternate keyboard/mouse input share each gameplay action.
export const actions={
  access:['단말 조작 · 귀환'],
  forward:['전진','KeyW'],back:['후진','KeyS'],left:['왼쪽 이동','KeyA'],right:['오른쪽 이동','KeyD'],
  lookLeft:['시점 왼쪽','ArrowLeft'],lookRight:['시점 오른쪽','ArrowRight'],lookUp:['시점 위','ArrowUp'],lookDown:['시점 아래','ArrowDown'],
  w1:['왼손 무장','Mouse2','Digit2'],w3:['왼쪽 어깨 무장','KeyQ','Digit4'],
  w0:['오른손 무장','Mouse0','Digit1'],w2:['오른쪽 어깨 무장','KeyE','Digit3'],
  fly:['점프 / 상승','Space'],qb:['퀵부스트','ShiftLeft','ShiftRight'],ab:['어설트 부스트','KeyF'],boost:['활주 전환','ControlLeft'],
  lock:['타깃 어시스트','KeyC','Mouse1'],cycle:['다음 표적','Tab'],repair:['리페어','KeyR'],pause:['일시정지','Escape'],vr:['VR 전환','KeyV'],scan:['스캔','KeyG'],
};
export const typeA={w1:6,w3:4,w0:7,w2:5,fly:0,qb:2,ab:10,boost:1,lock:11,cycle:null,repair:12,pause:9};
const scanButton=13;
const padNames=['A / ×','B / ○','X / □','Y / △','LB / L1','RB / R1','LT / L2','RT / R2','View / Create','Menu / Options','LS / L3','RS / R3','십자 ↑','십자 ↓','십자 ←','십자 →'];
const labels={Mouse0:'마우스 왼쪽',Mouse1:'휠 클릭',Mouse2:'마우스 오른쪽',Mouse3:'마우스 4',Mouse4:'마우스 5',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→',ShiftLeft:'왼쪽 Shift',ShiftRight:'오른쪽 Shift',ControlLeft:'왼쪽 Ctrl',ControlRight:'오른쪽 Ctrl',AltLeft:'왼쪽 Alt',AltRight:'오른쪽 Alt',Escape:'Esc'};
const short={Mouse0:'LMB',Mouse1:'MMB',Mouse2:'RMB',ShiftLeft:'L Shift',ShiftRight:'R Shift',ControlLeft:'L Ctrl',ControlRight:'R Ctrl'};
export const keyName=(code,compact=false)=>!code?'—':(compact&&short[code])||labels[code]||code.replace(/^(Key|Digit)/,'');
const layouts={
  xbox:['A','B','X','Y','LB','RB','LT','RT','View','Menu','LS','RS'],
  ps:['×','○','□','△','L1','R1','L2','R2','Create','Options','L3','R3'],
  switch:['B','A','Y','X','L','R','ZL','ZR','−','+','LS','RS']
};
// The browser may hide hardware identifiers. The user can override only
// glyphs. No vendor identifiers or device indices go into the pilot save.
const connected=new WeakMap();
export function setPadFamily(bindings,name){
  if(Object.hasOwn(layouts,name))connected.set(bindings,name);
  else connected.delete(bindings);
}
export function padFamily(bindings){
  return Object.hasOwn(layouts,bindings?.symbols)?bindings.symbols:connected.get(bindings)??null;
}
export function padName(index,compact=false,bindings){
  if(index==null)return '—';
  const family=typeof bindings==='string'?bindings:padFamily(bindings);
  if(index>=12)return padNames[index]??'—';
  return layouts[family]?.[index]??(compact?layouts.xbox[index]:padNames[index])??'—';
}
export const validKey=k=>typeof k==='string'&&/^(?:Key[A-Z]|Digit[0-9]|Mouse[0-4]|Arrow(?:Up|Down|Left|Right)|(?:Shift|Control|Alt)(?:Left|Right)|Space|Tab|Escape|Enter|Backspace|CapsLock|Backquote|Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Comma|Period|Slash|Home|End|PageUp|PageDown|Insert|Delete|F(?:[1-9]|1[0-9]|2[0-4])|Intl(?:Backslash|Ro|Yen)|Lang[1-5]|Convert|NonConvert|KanaMode|NumLock|ScrollLock|ContextMenu|Numpad(?:[0-9]|Add|Subtract|Multiply|Divide|Decimal|Equal|Comma|Enter))$/.test(k);
const validPad=n=>Number.isInteger(n)&&n>=0&&n<16;
export function defaultBindings(scanner=false){
  return {key:Object.fromEntries(Object.entries(actions).filter(([id])=>id!=='access'&&(scanner||id!=='scan')).map(([k,[,a,b]])=>[k,[a,b??null]])),
    pad:scanner?{...typeA,scan:scanButton,access:3}:{...typeA}};
}
export function readBindings(data,scanner=false){
  const result=defaultBindings(scanner);
  if(Object.hasOwn(layouts,data?.symbols))result.symbols=data.symbols;
  for(const device of ['key','pad']){
    const saved=data?.[device];if(!saved||typeof saved!=='object')continue;
    const parsed={},seen=new Set();
    let ok=true;
    for(const [id,defaultValue] of Object.entries(result[device])){
      let value=Object.hasOwn(saved,id)?saved[id]:defaultValue;
      if(scanner){
        if(device==='pad'){
          if(id==='access'&&!Object.hasOwn(saved,id)&&seen.has(3))value=null;
          if(id==='scan')value=scanButton;
          else if(value===scanButton){
            const taken=Object.keys(saved).some(k=>k!==id&&k!=='scan'&&Object.hasOwn(result.pad,k)&&saved[k]===defaultValue);
            value=taken?null:defaultValue;
          }
        }
        else if(id==='scan'&&!Object.hasOwn(saved,id)&&seen.has(defaultValue[0]))value=[null,null];
      }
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
  if(device==='pad'&&Object.hasOwn(table,'scan')&&(action==='scan'||value===scanButton))return false;
  const old=device==='key'?table[action][slot]:table[action];
  for(const id of Object.keys(table)){
    if(device==='key'){const at=table[id].indexOf(value);if(at>=0)table[id][at]=old;}
    else if(table[id]===value)table[id]=old;
  }
  if(device==='key')table[action][slot]=value;else table[action]=value;
  return true;
}
export const flightLook={mouse:.0026,keyYaw:1.9,keyPitch:1.5,stickYaw:1.57*1.9,stickPitch:1.50*1.5,xrYaw:2.05,xrPitch:1.38};
export function stickVector(x=0,y=0,dead=.15){
  const len=Math.hypot(x,y);
  if(!Number.isFinite(len)||len<=dead)return [0,0];
  const gain=(Math.min(1,len)-dead)/((1-dead)*len);
  return [x*gain,y*gain];
}
