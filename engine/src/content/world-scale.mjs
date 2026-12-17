import {frames} from './frames.mjs';

// Metres in the collision world and the renderer use the same scale.
export const crossingSeconds=120;
export const maximumAssaultSpeed=Math.max(...Object.values(frames).map(frame=>frame.assaultSpeed));
export const maximumFieldSpan=maximumAssaultSpeed*crossingSeconds;

export function operationLimits(width=3000,ceiling=104){
  if(!(width>0&&width<maximumFieldSpan&&ceiling>0))throw new RangeError('Invalid operation dimensions');
  return {x:width/2,z:Math.sqrt(maximumFieldSpan**2-width**2)/2,ceiling};
}
