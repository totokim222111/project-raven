import {GLTFLoader} from '../vendor/three-addons/loaders/GLTFLoader.js';

const loader=new GLTFLoader(), library=new Map();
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
