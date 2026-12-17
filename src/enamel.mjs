import * as T from 'three';

// Use the four incidence bands, cold shadow and narrow enamel rim of the 15-stage armor.
// Three's toon vertex shader also handles the new frame's skinning and the enemy batches.
export function flightEnamel(source,palette){
  const m=new T.MeshToonMaterial({
    color:source?.color??0xffffff,map:source?.map??null,vertexColors:source?.vertexColors??false,
    side:source?.side??T.FrontSide,fog:true,toneMapped:false
  });
  const paint=palette?Object.fromEntries(Object.entries(palette).map(([k,c])=>[k,{value:new T.Color(c)}])):null;
  if(paint)m.userData.paint=paint;
  m.onBeforeCompile=shader=>{
    if(paint){
      Object.assign(shader.uniforms,{rArmor:paint.armor,rTrim:paint.trim,rSensor:paint.light});
      shader.fragmentShader='uniform vec3 rArmor;uniform vec3 rTrim;uniform vec3 rSensor;\n'+shader.fragmentShader;
      shader.vertexShader='varying vec3 factoryMask; varying vec3 frameTint;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <color_vertex>',`#include <color_vertex>
        factoryMask=vec3(.85,0.,.85);frameTint=vec3(1.);
        #ifdef USE_COLOR
        factoryMask=color.rgb;
        #endif
        #ifdef USE_COLOR_ALPHA
        factoryMask=color.rgb;
        #endif
        #ifdef USE_INSTANCING_COLOR
        frameTint=instanceColor;
        #endif`);
      shader.fragmentShader='varying vec3 factoryMask; varying vec3 frameTint;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
        vec3 printMask=diffuseColor.rgb;
        float coat=smoothstep(.23,.75,factoryMask.r)*(1.-printMask.g*.78);
        vec3 enamel=mix(rTrim,rArmor,coat)*(.96+.10*factoryMask.b)*(.67+.33*printMask.b);
        float accent=max(smoothstep(.34,.88,factoryMask.g),printMask.r*.88);
        diffuseColor.rgb=mix(enamel,rSensor*(.99+.08*printMask.b),accent)*frameTint;
      `);
    }
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 sun=normalize(mat3(viewMatrix)*normalize(vec3(-.54,.77,-.42)));
      vec3 n=normalize(normal),v=normalize(vViewPosition);
      float nl=dot(n,sun),band=.22+.19*smoothstep(-.44,-.35,nl)+.41*smoothstep(-.06,.03,nl)+.27*smoothstep(.55,.63,nl);
      vec3 sky=mix(vec3(.58,.70,.82),vec3(1.07,1.00,.88),smoothstep(-.24,.60,nl));
      float rim=pow(1.-clamp(dot(n,v),0.,1.),3.);
      float shine=dot(n,normalize(sun+v));
      outgoingLight=diffuseColor.rgb*(sky*band+vec3(.12,.14,.15));
      outgoingLight*=mix(.62,1.,smoothstep(.025,.14,abs(dot(n,v))));
      outgoingLight+=vec3(.16,.24,.28)*rim*.40+vec3(.18,.16,.12)*smoothstep(.93,.981,shine);
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey=()=>paint?'gulf-enamel-livery-1':'gulf-enamel-1';
  return m;
}
