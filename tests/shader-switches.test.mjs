// A material whose shader reads something it never declared is refused by the driver, and everything painted with it is
// simply missing from the picture. The harbour's shaders are switched on and off per scene, so every combination of
// switches has to declare what it reads (the light title once asked for lamp pools without the baked light).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {dockAir} from '../dist/src/raven/tide-surface.mjs';
import {frameSurface} from '../dist/src/render/field-surface.mjs';

/** The part of a shader that is left once its switches are set. */
export function active(source,defines){
  const on=new Map(Object.entries(defines).map(([k,v])=>[k.replace(/\(.*/,''),v])),out=[],stack=[];
  const live=()=>stack.every(s=>s.now);
  const ask=e=>{
    const text=e.replace(/\/\/.*/,'').replace(/defined\s*\(?\s*(\w+)\s*\)?/g,(m,k)=>on.has(k)?'1':'0')
      .replace(/\b[A-Za-z_]\w*\b/g,k=>on.has(k)?(on.get(k)===''?'1':String(on.get(k))):'0');
    return Boolean(Function('return ('+text+')')());
  };
  for(const line of source.split('\n')){
    const m=line.match(/^\s*#\s*(ifdef|ifndef|if|elif|else|endif|define|undef)\b\s*(.*)$/);
    if(!m){if(live())out.push(line);continue;}
    const [,word,rest]=m,name=rest.match(/^\w+/)?.[0];
    if(word==='endif'){stack.pop();continue;}
    if(word==='else'||word==='elif'){const s=stack.at(-1),hit=!s.done&&(word==='else'||ask(rest));s.now=hit;s.done||=hit;continue;}
    if(word==='define'){if(live()){on.set(name,rest.slice(name.length).trim()||'1');out.push(line);}continue;}
    if(word==='undef'){if(live())on.delete(name);continue;}
    const hit=live()&&(word==='ifdef'?on.has(name):word==='ifndef'?!on.has(name):ask(rest));
    stack.push({now:hit,done:hit});
  }
  assert.equal(stack.length,0,'every switch is closed');
  return out.join('\n').replace(/\/\/.*$/gm,'').replace(/\/\*[\s\S]*?\*\//g,'');
}
const names=text=>new Set([...text.matchAll(/\b(?:uniform|varying|attribute)\s+(?:(?:low|medium|high)p\s+)?\w+\s+([^;]+);/g)].flatMap(m=>m[1].split(',').map(s=>s.trim().replace(/\[.*/,''))));
/** Names the switched shader reads although only a switched-off part declares them. */
export function missing(source,defines){
  const text=active(source,defines),known=names(text),used=new Set(text.match(/\b[A-Za-z_]\w*\b/g));
  return [...names(source)].filter(n=>used.has(n)&&!known.has(n)&&!new RegExp('\\b(?:float|int|bool|[biu]?vec[234]|mat[234]|sampler\\w+)\\s+(?:\\w+(?:=[^;,]*)?\\s*,\\s*)*'+n+'\\b').test(text));
}

// The pictures themselves do not matter here.
T.TextureLoader.prototype.load=()=>new T.Texture();
const v=()=>new T.Vector3(0,1,0),chart=()=>new T.DataTexture(new Uint8Array(4),1,1);
const switches={
  optical:()=>true,launchLane:v,frost:()=>1,lastPoint:()=>true,bulk:()=>true,
  berthLight:chart,lampChart:chart,harborView:chart,collarLight:v,clouds:chart,clearing:()=>0
};
const materials=(keys,compact)=>{
  const root=new T.Scene(),air=dockAir(root,compact,Object.fromEntries(keys.map(k=>[k,switches[k]()])));
  return [air.alloy,air.water.material,air.sky.material,air.rain.material];
};
test('Shaders | every combination of harbour switches declares what it reads',()=>{
  const all=Object.keys(switches),sets=[[],all,...all.map(k=>[k]),...all.map(k=>all.filter(o=>o!==k))];
  for(const [i,a] of all.entries())for(const b of all.slice(i+1))sets.push([a,b]);
  const faults=[];
  for(const compact of [false,true])for(const keys of sets)for(const m of materials(keys,compact))
    for(const [part,source] of [['fragment',m.fragmentShader],['vertex',m.vertexShader]]){
      const lost=missing(source,m.defines??{});
      if(lost.length)faults.push(`${compact?'light':'full'} ${part} [${keys}] reads ${lost}`);
    }
  assert.deepEqual([...new Set(faults)].slice(0,8),[]);
});
test('Shaders | the armour frame declares what it reads, light and full, own and opposing',()=>{
  const faults=[];
  for(const tier of ['flight','hangar'])for(const slot of ['head','core'])for(const spark of [false,true])for(const side of [{},{OPPOSITION:1},{OPPOSITION:1,ASTRA:1}]){
    const m=frameSurface({},[],tier,slot,spark),defines={...m.defines,...side};
    for(const source of [m.fragmentShader,m.vertexShader]){
      const lost=missing(source,defines);if(lost.length)faults.push(tier+' '+Object.keys(defines)+' reads '+lost);
    }
  }
  assert.deepEqual([...new Set(faults)],[]);
});
test('Shaders | the check itself notices a missing declaration',()=>{
  const source='#ifdef A\nuniform vec2 span;\n#endif\n#ifdef B\nuniform float gain;\n#endif\nvoid main(){\n#ifdef B\n gl_FragColor=vec4(span*gain,0.,1.);\n#endif\n}';
  assert.deepEqual(missing(source,{B:1}),['span']);
  assert.deepEqual(missing(source,{A:1,B:1}),[]);
  assert.deepEqual(missing(source,{}),[]);
});
