// A headset frame and the lightest desktop tier go straight to the screen: no last pass exists that could shape them.
// The film's contrast and shoulder are therefore folded into the closing line of every world material. It costs a dozen
// operations per pixel, no extra target and no new program. Displays (plain textured panels, the glass sight) stay as drawn.
//
// Three hands renderer.toneMappingExposure to every program that declares it. 1, its resting value, leaves a colour alone;
// while the battle is drawn directly it carries 1/middle grey of the chapter's air (3.3 to 33).
import {ShaderChunk} from 'three';

const channel='#ifndef TONE_CHANNEL\n#define TONE_CHANNEL\nuniform float toneMappingExposure;\n#endif\n';
if(!ShaderChunk.colorspace_fragment.includes('plainTone')){
  // The film pass brings the same uniform with three's tone curves. Whichever chunk comes first declares it.
  ShaderChunk.tonemapping_pars_fragment=ShaderChunk.tonemapping_pars_fragment.replace('uniform float toneMappingExposure;',channel);
  ShaderChunk.colorspace_pars_fragment=channel+ShaderChunk.colorspace_pars_fragment+`
vec3 plainTone(vec3 c){
  c=max(c,vec3(0.));
  c*=clamp(pow(max(dot(c,vec3(.2126,.7152,.0722)),.00001)*toneMappingExposure,.165),.62,1.40)*.92;
  return c*(2.51*c+.045)/(c*(2.43*c+.59)+.14);
}
`;
  // Only three's own materials include this chunk. Of those, the lit ones belong to the world; plain textured ones are
  // panels and lettering unless they say otherwise with FIELD_INK.
  ShaderChunk.tonemapping_fragment+='\n#define STOCK_INK';
  ShaderChunk.colorspace_fragment=`
#if !defined(STOCK_INK)||defined(STANDARD)||defined(PHONG)||defined(LAMBERT)||defined(FIELD_INK)
  if(toneMappingExposure>1.5)gl_FragColor.rgb=plainTone(gl_FragColor.rgb);
#endif
`+ShaderChunk.colorspace_fragment;
}

const luma=v=>v.x*.2126+v.y*.7152+v.z*.0722;
/** The same middle the film turns its contrast around. */
export const toneOf=air=>1/Math.min(.30,Math.max(.030,luma(air)*.62));
/** The hangar has no weather. Its middle grey is the painted steel under the ceiling strips. */
export const hallAir={x:.17,y:.20,z:.23};
/** Draw with the curve in the materials. */
export function drawPlain(renderer,air,draw){
  const kept=renderer.toneMappingExposure;
  renderer.toneMappingExposure=toneOf(air);
  try{return draw();}finally{renderer.toneMappingExposure=kept;}
}
