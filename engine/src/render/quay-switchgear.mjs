import * as T from 'three';
import {loadModel} from './model-library.mjs';
import {uploadActive} from './instances.mjs';
import {deckReflectionLayer} from './deck-mirror.mjs';

// The desks share one geometry and atlas. Destroyed crates revert to the existing debris and collider state.
export function switchgear(field,rows,neutral){
  if(!rows.length)return;
  const target=new T.Box3().setFromObject(neutral),cache=new Map(),offset=new T.Matrix4();
  const goal=target.getCenter(new T.Vector3());goal.y=target.min.y;
  let current=null,choice=null,revision=0;
  function prepare(compact){
    const key=compact?'switchbox-compact':'switchbox';
    if(!cache.has(key))cache.set(key,loadModel(key).then(asset=>{
      let source;asset.scene.traverse(m=>{if(m.isMesh)source=m;});asset.scene.updateWorldMatrix(true,true);
      const geometry=source.geometry.clone().applyMatrix4(source.matrixWorld);
      geometry.rotateY(Math.PI/12);geometry.computeBoundingBox();
      const box=geometry.boundingBox,from=box.getCenter(new T.Vector3());from.y=box.min.y;
      const scale=(target.max.y-target.min.y)/(box.max.y-box.min.y);
      geometry.translate(-from.x,-from.y,-from.z).scale(scale,scale,scale).translate(goal.x,goal.y,goal.z);
      const mesh=new T.InstancedMesh(geometry,source.material,rows.length);
      mesh.name=key;mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;
      mesh.layers.enable(deckReflectionLayer);mesh.castShadow=mesh.receiveShadow=true;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);field.add(mesh);return mesh;
    }).catch(error=>{cache.delete(key);throw error;}));
    if(choice===key)return cache.get(key);
    choice=key;
    return cache.get(key).then(mesh=>{
      if(choice!==key)return;
      if(current)current.visible=false;
      current=mesh;revision++;
    }).catch(()=>{if(choice===key)choice=null;});
  }
  for(const row of rows)row.group.userData.intactModel=row.models[0];
  let applied=-1;
  field.userData.prepareEquipment=prepare;
  field.userData.refreshSwitchgear=(x,z,changed)=>{
    if(!current||(!changed&&applied===revision))return;
    applied=revision;let count=0;
    const radius=choice==='switchbox-compact'?82:165;
    for(const {group,models,spec} of rows){
      const distance=(x-spec.x)**2+(z-spec.z)**2;
      const show=group.visible&&models[0].visible&&distance<(radius+(group.userData.generatedIntact?10:0))**2;
      group.userData.generatedIntact=show;
      for(const m of models[0].children)m.visible=!show;
      if(show)current.setMatrixAt(count++,offset.makeTranslation(spec.x,0,spec.z));
    }
    current.count=count;current.visible=count>0;uploadActive(current.instanceMatrix,count);
  };
}
