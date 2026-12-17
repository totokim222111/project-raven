// Inlaid grid and stone lacquer. All markings are flush to the slab.
// The 19 x 19 grid has the same nine-unit pitch as the machine sockets.
export const boardLight=/*glsl*/`
#ifdef GO_BOARD
uniform vec3 lastPoint;
uniform float moveSide;
float inlayDistance(vec2 coord){
  return min(coord.x,coord.y);
}
vec3 underGlass(vec3 rgb,vec3 n,vec3 viewRay,vec3 reflection,vec2 ambient,float mode,vec4 dirt,float grit){
  if(mode> -40.)return rgb;
  vec3 light=skyLight*(.218+.36*max(n.y,0.))+vec3(1.28,1.1,.83)*max(.0,dot(n,sunDir))*ambient.y;
  float fresnel=power(1.+dot(viewRay,n),4.);
  if(mode> -42.){
    vec2 c=abs(fract(wp.xz/9.+.5)-.5)*9.;
    float grid=inlayDistance(c);
    float aa=max(.024,min(.84,.54*max(fwidth(wp.x),fwidth(wp.z))));
    float border=max(abs(wp.x),abs(wp.z));
    float mask=1.-smoothstep(81.08,81.35,border);
    float rail=(1.-smoothstep(.086-aa,.092+aa,grid))*mask;
    float bead=length(abs(fract(wp.xz/54.+.5)-.5)*54.);
    float crown=(1.-smoothstep(.625-aa,.675+aa,bead))*mask;
    float lip=(1.-smoothstep(.12-aa,.145+aa,abs(border-83.)));
    float score=(1.-smoothstep(.16-aa,.21+aa,grid))*mask;
    vec3 metal=mix(vec3(.186,.101,.043),vec3(.87,.579,.271),.33+.66*dirt.b);
    vec3 slate=vec3(.036,.041,.043)*(.54+dirt.r+.23*grit);
    float grain=sin(wp.x*.489+3.14*dirt.r+.11*wp.z);
    vec3 wood=vec3(.396,.184,.08)*(.68+dirt.b*.59+.075*grain);
    vec3 base=mix(wood,slate,step(82.4,border));
    vec3 veins=mix(base,vec3(.025,.018,.012),score);
    veins=mix(veins,metal*(1.11+fresnel),max(max(crown,lip),rail));
    rgb=veins*light*ambient.x+rgb*.335;
    rgb+=vec3(.207,.115,.061)*rail*(.22+.6*dirt.a);
    // A faint amber impulse travels from the last point to its neighbours.
    float radialTime=time-lastPoint.y;
    float ring=length(wp.xz-lastPoint.xz);
    float tail=(1.-smoothstep(1.36,2.47,radialTime))*step(.0,radialTime);
    float pulse=(1.-smoothstep(.18,2.3,abs(ring-radialTime*21.)))*rail;
    rgb+=vec3(1.18,.48,.107)*tail*pulse;
  }else{
    float lightSide=mode< -44.?moveSide:step(mode,-43.);
    vec3 lacquer=mix(vec3(.021,.028,.035),vec3(.821,.79,.653),lightSide);
    vec3 body=lacquer*(.54+.56*dirt.g+.26*grit);
    float rim=power(dot(reflection,sunDir),58.);
    vec3 view=skyLight*power(.51+.49*reflection.y,2.);
    rgb=mix(rgb,body*light*ambient.x,.83);
    rgb+=view*(.041+.39*fresnel)*ambient.x;
    rgb+=vec3(1.56,1.07,.52)*rim*ambient.y;
    rgb+=vec3(.097,.086,.054)*pow(.5+.5*cos(wp.y*16.1),10.)*(1.-abs(n.y));
  }
  return rgb;
}
#endif
`;
