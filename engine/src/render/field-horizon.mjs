import * as T from 'three';

// At the far cut both terrain and the deck already match the painted horizon along this eye ray.
// Keep a guard band for the cached culling pose, IPD and the surface of each cell's bounding sphere.
export const fieldSightline=1480;
export const fieldGround={value:new T.Color()};
export const horizonBlend = /* glsl */ `
  uniform vec3 fieldGround;
  vec3 fadeField(vec3 color,vec3 ray,float distanceM,sampler2D sky){
    if(distanceM<=940.)return color;
    float ground=smoothstep(.002,.025,-ray.y);
    vec3 horizon=fieldGround;
    if(ground<1.){
      vec2 uv=fieldCoordinates(ray);uv.y=clamp(uv.y,.015,.99);
      horizon=mix(sampleFieldSky(sky,uv,0.),fieldGround,ground);
    }
    return mix(color,horizon,smoothstep(940.,1410.,distanceM));
  }
`;
