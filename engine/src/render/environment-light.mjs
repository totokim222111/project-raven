import * as T from 'three';
import {environmentArt,paintedLights,keyDirection} from '../content/campaign/environment.mjs';

export const fieldLight={
  fieldSun:{value:new T.Vector3(-69,79,-55).normalize()},
  fieldKey:{value:new T.Color().setRGB(1.29,1.12,.88)},
  fieldShade:{value:new T.Color().setRGB(.60,.76,.91)}
};
export const lightShader='uniform vec3 fieldSun,fieldKey,fieldShade;';

export function lightStage(stage,scene,sun,disc){
  const light=stage.setting?.light??environmentArt[stage.setting?.style],hemi=scene.getObjectByName('armor-skylight');
  const {fieldSun,fieldKey,fieldShade}=fieldLight;
  if(light){
    fieldSun.value.fromArray(keyDirection(stage.setting.style)).normalize();
    disc.userData.painted=!!paintedLights[stage.setting.style];fieldKey.value.setHex(light.key).multiplyScalar(1.36);
    fieldShade.value.setHex(light.shade).multiplyScalar(1.15);
    sun.color.setHex(light.key);hemi.color.setHex(light.key);hemi.groundColor.setHex(light.shade);
    disc.material.color.setHex(light.key);disc.visible=light.sunDisc>0;disc.userData.gain=light.sunDisc;
  }else{
    fieldSun.value.set(-69,79,-55).normalize();fieldKey.value.setRGB(1.29,1.12,.88);fieldShade.value.setRGB(.60,.76,.91);
    sun.color.setHex(0xffdeab);hemi.color.setHex(0xe5f2f1);hemi.groundColor.setHex(0x807265);
    disc.material.color.setHex(0xffffff);disc.visible=true;disc.userData.gain=1;disc.userData.painted=false;
  }
  if(stage.ravenLook){
    const exposure=2**(stage.ravenLook.exposureEV??0);
    fieldKey.value.multiplyScalar(exposure);
    fieldShade.value.multiplyScalar(exposure);
    fieldSun.value.fromArray(stage.ravenLook.direction).normalize();
    sun.target.position.set(0,0,0);
    sun.position.copy(fieldSun.value).multiplyScalar(118.45);
    sun.color.setHex(stage.ravenLook.key);
    disc.visible=false;
  }
}
