// Dust, soot and vapour have no light of their own. They take it from the chapter while a battle is drawn,
// and from the painted field light everywhere else.
import * as T from 'three';
import {fieldLight} from './environment-light.mjs';
import {placeUniforms} from './place-light.mjs';
import {fireShader,fireUniforms} from './fire-light.mjs';

export const dustUniforms={
  fieldKey:fieldLight.fieldKey,fieldShade:fieldLight.fieldShade,fieldSun:fieldLight.fieldSun,
  dustPlace:placeUniforms.placeOn,dustSky:placeUniforms.placeSky,dustKey:placeUniforms.placeKey,
  dustSun:placeUniforms.placeSun,dustAir:placeUniforms.placeAir,dustFog:placeUniforms.placeFog,dustWet:placeUniforms.placeWet
};
export const dustShader=/*glsl*/`
uniform float dustPlace,dustFog;
uniform vec3 fieldKey,fieldShade,fieldSun,dustSky,dustKey,dustSun,dustAir;
float dustNoise(vec2 p){p=fract(p*vec2(.1031,.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float dustCloud(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(dustNoise(i),dustNoise(i+vec2(1.,0.)),f.x),mix(dustNoise(i+vec2(0.,1.)),dustNoise(i+vec2(1.,1.)),f.x),f.y);
}
// facing: 0 away from the sun, 1 towards it. up: 0 underside, 1 top.
vec3 dustLight(float facing,float up){
  vec3 open=min(vec3(1.1),fieldKey*(.22+.46*facing)+fieldShade*(.46+.36*up));
  vec3 place=dustSky*(.36+.62*up)+dustKey*(.16+.92*facing);
  return mix(open,place,dustPlace);
}
vec3 dustHaze(vec3 rgb,float depth){
  return mix(rgb,dustAir*1.02,dustPlace*min(.90,1.-exp(-max(0.,depth-11.)*dustFog)));
}
`;
// What drifts in the air tells the last picture pass how much of the solid world it hides: that share of the picture's alpha goes.
// The pass then keeps the creases, contact shadows and mist of what lies behind off the smoke in front. Colour blends as ever.
export function overcast(material,premultiplied=false){
  material.blending=T.CustomBlending;material.blendEquation=T.AddEquation;
  material.blendSrc=premultiplied?T.OneFactor:T.SrcAlphaFactor;material.blendDst=T.OneMinusSrcAlphaFactor;
  material.blendSrcAlpha=T.ZeroFactor;material.blendDstAlpha=T.OneMinusSrcAlphaFactor;
  return material;
}
// One puff: a soft ball eaten away by its own turbulence as it ages.
// The unused third scale of the quad carries a seed (whole part) and the age (fraction), see puffCode.
export function puffMaterial(){
  return overcast(new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,toneMapped:false,
    uniforms:{...dustUniforms,...fireUniforms},
    vertexShader:fireShader+/*glsl*/`
      varying vec3 warm;varying vec2 at;varying vec3 paint;varying float seed,age,depth,rise,damp;varying vec2 lee;varying vec2 sunward;
      uniform vec3 dustSun,fieldSun;uniform float dustPlace,dustWet;
      void main(){
        float code=(length(instanceMatrix[2].xyz)-1.)*64.;
        seed=floor(code)*.37;age=clamp(fract(code)*1.0204,0.,1.);
        at=position.xy*2.;
        #ifdef USE_INSTANCING_COLOR
          paint=instanceColor;
        #else
          paint=vec3(1.);
        #endif
        // The card is flat, so its third column is free: [2].w carries the deck height the dust lies on, 0 for none.
        vec4 spot=instanceMatrix*vec4(position.xy,0.,1.),eye=modelViewMatrix*spot;
        rise=instanceMatrix[2].w==0.?9.:((modelMatrix*spot).y-instanceMatrix[2].w)/(length(instanceMatrix[1].xyz)*.2+.02);
        // Pale dust off a wet deck is spray: colder, thinner, half as bright.
        damp=instanceMatrix[2].w==0.?0.:dustPlace*min(1.,dustWet*1.25)*smoothstep(.10,.30,dot(paint,vec3(.3,.5,.2)));
        depth=-eye.z;warm=fireIn((modelMatrix*spot).xyz)*dustPlace;
        vec3 s=(viewMatrix*vec4(mix(fieldSun,dustSun,dustPlace),0.)).xyz;
        sunward=s.xy;lee=vec2(s.z,0.);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:dustShader+/*glsl*/`
      varying vec3 warm;varying vec2 at;varying vec3 paint;varying float seed,age,depth,rise,damp;varying vec2 lee;varying vec2 sunward;
      void main(){
        float r2=dot(at,at);if(r2>=1.)discard;
        float c=cos(seed*5.+age*.7),s=sin(seed*5.+age*.7);
        vec2 q=mat2(c,s,-s,c)*at;
        float big=dustCloud(q*1.5+seed*vec2(7.1,3.7)-age*.5),fine=dustCloud(q*3.9+seed*vec2(2.3,9.1)+age*.8),grit=dustCloud(q*9.+seed*5.);
        float puff=big*.55+fine*.31+grit*.14;
        float body=smoothstep(.12,.70,(1.-r2)*(.36+1.05*puff)-age*.34);
        float alpha=body*(1.-age)*(1.-age*.4)*smoothstep(0.,.10,age)*smoothstep(1.0,3.2,depth)*.62;
        alpha*=smoothstep(0.,1.,rise+(fine-.5)*.8)*(1.-.36*damp);
        if(alpha<.004)discard;
        // The billow is a dome facing the eye; its folds turn the light a little further.
        vec3 n=normalize(vec3(at+(vec2(fine,big)-.5)*.9,sqrt(1.-r2)+.25));
        float facing=clamp(.5+.5*(dot(n.xy,sunward)+n.z*lee.x),0.,1.);
        vec3 rgb=mix(paint,vec3(.235,.262,.285),damp)*dustLight(facing*facing*(.55+.6*puff),.5+.5*n.y);
        // Spray and smoke have no colour of their own next to a fire: they show the fire's.
        rgb+=(dot(paint,vec3(.3,.5,.2))*.5+.10)*min(warm,vec3(4.))*(.10+.26*puff);
        gl_FragColor=vec4(dustHaze(rgb,depth),alpha);
        #include <colorspace_fragment>
      }`}));
}
// Glows are flat cards too. Hung over a deck they thin out towards it, and the light leaves no straight edge on the ground.
// A card with a third scale of 2 is fire, not a lamp: white at the heart and gone a short way out.
export function softDeck(material){
  material.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying float deckRise,steep;')
      .replace('#include <project_vertex>',`#include <project_vertex>
      deckRise=1.;steep=0.;
      #ifdef USE_INSTANCING
        steep=clamp(length(instanceMatrix[2].xyz)-1.,0.,1.);
        if(instanceMatrix[2].w!=0.)deckRise=((modelMatrix*instanceMatrix*vec4(position.xy,0.,1.)).y-instanceMatrix[2].w)/(length(instanceMatrix[1].xyz)*.20+.02);
      #endif`);
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying float deckRise,steep;')
      .replace('#include <opaque_fragment>','#include <opaque_fragment>\ngl_FragColor.a*=mix(1.,gl_FragColor.a*gl_FragColor.a,steep)*smoothstep(0.,1.,deckRise);');
  };
  material.customProgramCacheKey=()=>'soft-deck';
  return material;
}
// A torn piece of plate: dark steel in the chapter's light, still glowing where the instance colour says so.
export function chunkMaterial(){
  return new T.ShaderMaterial({toneMapped:false,uniforms:{...dustUniforms},
    vertexShader:/*glsl*/`
      varying vec3 face,heat;varying float depth;
      void main(){
        mat3 turn=mat3(instanceMatrix);
        face=turn*(normal/vec3(dot(turn[0],turn[0]),dot(turn[1],turn[1]),dot(turn[2],turn[2])));
        #ifdef USE_INSTANCING_COLOR
          heat=instanceColor;
        #else
          heat=vec3(0.);
        #endif
        vec4 eye=modelViewMatrix*instanceMatrix*vec4(position,1.);
        depth=-eye.z;gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:dustShader+/*glsl*/`
      varying vec3 face,heat;varying float depth;
      void main(){
        vec3 n=normalize(face);
        float sun=max(0.,dot(n,normalize(mix(fieldSun,dustSun,dustPlace))));
        vec3 steel=vec3(.115,.108,.100)*dustLight(sun,.5+.5*n.y)*1.5;
        gl_FragColor=vec4(dustHaze(steel,depth)+heat,1.);
        #include <colorspace_fragment>
      }`});
}
// Kept close to one, so the culling sphere of the quad stays honest.
export const puffCode=(seed,age)=>1+(Math.floor((seed%1+1)%1*40)+Math.min(.98,Math.max(0,age)*.98))/64;
