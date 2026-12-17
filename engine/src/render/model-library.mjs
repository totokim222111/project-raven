import {GLTFLoader} from '../vendor/three-addons/loaders/GLTFLoader.js';
import {finishSkinnedMaterial} from './semireal-finish.mjs';

const loader=new GLTFLoader(), library=new Map();
const flightFinishes=new WeakMap();

export function flightArmorMaterial(source,hostile,finish){
  let cache;
  if(finish){
    cache=flightFinishes.get(source);
    if(!cache)flightFinishes.set(source,cache=new Map());
    if(cache.has(hostile))return cache.get(hostile);
  }
  const material=source.clone();
  if(hostile){
    material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        float turn=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
        ${finish?`float width=max(.025,fwidth(turn));
        float rim=smoothstep(.74-width,.92+width,turn);
        float separation=smoothstep(.43-width,.73+width,turn);
        outgoingLight=mix(outgoingLight,mix(outgoingLight*.47,vec3(.78,.027,.046),rim*.88),
          separation*(1.-smoothstep(.005,.055,emission)));`:
        'outgoingLight+=pow(turn,.98)*vec3(1.15,.22,.072);'}
        #include <opaque_fragment>`);
    };
  }
  if(cache)cache.set(hostile,finishSkinnedMaterial(material,finish,hostile?'shrimp':'armor'));
  return material;
}
function harborFinish(asset){
  const materials=new Set();
  asset.scene.traverse(part=>{if(part.isMesh)materials.add(part.material);});
  for(const mat of materials){
    if(!mat.isMeshStandardMaterial)continue;
    // A low-frequency reflection of the stage sky and deck. It follows the pilot's
    // view and joint normals without a reflection camera or a per-frame cube capture.
    mat.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 outlook=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
        float band=smoothstep(-.23,.17,outlook.y)*(1.-smoothstep(.24,.71,outlook.y));
        float sunset=smoothstep(.42,.93,dot(outlook,normalize(vec3(.76,.34,-.55))));
        vec3 harborSky=mix(vec3(.035,.046,.053),vec3(.17,.26,.34),smoothstep(-.1,.83,outlook.y));
        harborSky+=band*mix(vec3(.15,.24,.31),vec3(.80,.44,.20),sunset);
        float border=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
        vec3 coating=mix(vec3(.05+border*.18),diffuseColor.rgb,metalnessFactor);
        outgoingLight+=harborSky*coating*(1.-.67*roughnessFactor);
        #include <opaque_fragment>`);
    };
  }
  return asset;
}
export function loadModel(name){
  if(!library.has(name)){
    const url=new URL('../../assets/models/trellis/'+name+'.glb',import.meta.url);
    library.set(name,loader.loadAsync(url.href).then(harborFinish).catch(error=>{library.delete(name);throw error;}));
  }
  return library.get(name);
}
