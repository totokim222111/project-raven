// Shared by the opaque yard, armor and the painted horizon, in linear light.
import {Color} from 'three';
export const marineLayer={value:0};
export const nightHaze={value:new Color(0x101820)},nightHarbor={value:0};
export const airlight=/* glsl */`
uniform float marineLayer, nightHarbor;
uniform vec3 nightHaze;
float fogDepth(vec3 eye,vec3 point,float base,float clearRange){
  if(marineLayer<0.)return 0.;
  float air=max(0.,length(point-eye)-clearRange);
  float a=max(0.,eye.y)/29.,b=max(0.,point.y)/29.;
  // Mean density along a slanted sight line, with a stable limit at equal elevation.
  float lowLayer=abs(a-b)<.035?exp(-.5*(a+b)):(exp(-a)-exp(-b))/(b-a);
  return 1.-exp(-air*(base+marineLayer*(.00040+.0032*lowLayer)));
}
vec3 seaScatter(vec3 ray){
  float sun=pow(max(0.,dot(ray,normalize(vec3(-.69,.35,-.55)))),3.);
  return mix(mix(vec3(.255,.334,.366),vec3(.50,.448,.348),sun*.72),nightHaze,nightHarbor);
}
vec3 skylineAir(vec3 paint,vec3 ray){
  if(marineLayer<0.)return paint;
  float low=exp(-max(ray.y,0.)*5.8);
  return mix(paint,seaScatter(ray),marineLayer*(.085+.58*low));
}
`;
