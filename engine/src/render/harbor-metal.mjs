import {airlight} from './airlight.mjs';
import * as T from 'three';
import {shadowVertexHeader,shadowVertex,shadowFragment} from './lighting.mjs';
import {spillShader} from './optics.mjs';
import {portLighting} from './harbor-light.mjs';

let enamel;

// Near-field plates, rolled beam edges and fittings use the existing steel atlas and combat lights.
export function enamelHarbor(mesh){
  if(!mesh)return;
  if(!enamel)enamel=new T.ShaderMaterial({
    lights:true,uniforms:mesh.material.uniforms,
    vertexShader:[shadowVertexHeader,`
      attribute vec3 tint; attribute float glow;
      varying vec3 P,N,pigment; varying vec2 panel; varying float lamp;
      void main(){`,shadowVertex,`
        P=worldPosition.xyz;N=normalize(mat3(modelMatrix)*normal);
        pigment=tint;panel=uv;lamp=glow;gl_Position=projectionMatrix*mvPosition;
      }`].join('\n'),
    fragmentShader:[shadowFragment,spillShader,portLighting,airlight,`
      varying vec3 P,N,pigment; varying vec2 panel; varying float lamp;
      uniform sampler2D paint;
      void main(){
        vec3 n=normalize(N),v=normalize(cameraPosition-P);
        vec3 key=normalize(vec3(-.69,.79,-.55)),sunset=normalize(vec3(.90,.20,-.42));
        vec3 tex=texture2D(paint,panel*.085).rgb;
        float ink=dot(tex,vec3(.25,.55,.20)),sh=getShadowMask(),facing=dot(n,key);
        float cut=.24+.15*smoothstep(-.45,-.32,facing)+sh*(.40*smoothstep(-.09,.03,facing)+.29*smoothstep(.47,.61,facing));
        vec3 light=mix(vec3(.59,.72,.99),vec3(1.24,1.06,.85),sh*smoothstep(-.27,.62,facing));
        vec3 color=pigment*cut*light*clamp(.29+1.39*ink,.27,1.39);
        float rim=pow(1.-abs(dot(n,v)),3.);
        float spec=clamp(dot(n,normalize(v+key)),0.,1.);
        float gold=clamp(dot(n,normalize(v+sunset)),0.,1.);
        // The low warm band comes from the sunset in the sky painting. The overhead key casts the shadows.
        color+=pigment*vec3(.27,.12,.039)*max(0.,dot(n,sunset))*(.34+.66*sh);
        color+=vec3(.80,.57,.30)*pow(spec,72.)*sh*(.22+.50*ink);
        color+=vec3(.88,.40,.13)*pow(gold,52.)*(.16+.57*rim)*(.34+.66*sh);
        color+=rim*mix(vec3(.07,.12,.19),vec3(.53,.31,.13),max(0.,dot(n,sunset)))*(.49+.42*ink);
        color=mix(color,pigment*(1.15+.43*lamp),min(1.,lamp));
        float haze=fogDepth(cameraPosition,P,.00106,32.);
        if(haze<.2)color+=harborSpill(P,n,v,pigment,.26)*(1.-.89*lamp);
        color+=reflectedPulse(P,n,v,pigment,.28)*(1.-.87*lamp);
        gl_FragColor=vec4(mix(color,mix(vec3(.32,.39,.47),seaScatter(-v),marineLayer),min(.94,haze)),1.);
      `, '#include <colorspace_fragment>', '}'].join('\n'),
  });
  mesh.material=enamel;
}
