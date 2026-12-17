// Integrate paint over the pixel's footprint in world space. Take derivatives of the continuous
// phase before wrapping it; opposite sides of a repeating seam can belong to adjacent eye pixels.
export const surfaceFilter = /* glsl */ `
  float paintBand(float offset,float radius){
    float width=max(fwidth(offset),.0001),x=abs(offset);
    return clamp((min(x+.5*width,radius)-max(x-.5*width,-radius))/width,0.,1.);
  }
  float paintPulse(float phase,float duty,float width){
    width=max(width,.0001);
    float lo=fract(phase+.5*duty)-.5*width,hi=lo+width;
    float area=(floor(hi)-floor(lo))*duty+min(fract(hi),duty)-min(fract(lo),duty);
    return mix(clamp(area/width,0.,1.),duty,smoothstep(.65,1.5,width));
  }
  float paintPulse(float phase,float duty){return paintPulse(phase,duty,fwidth(phase));}
`;
