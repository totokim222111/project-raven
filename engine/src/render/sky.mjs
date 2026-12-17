import {environmentArt} from '../content/campaign/environment.mjs';
import {airlight,marineLayer,nightHaze,nightHarbor} from './airlight.mjs';
import * as T from 'three';

// Shared by the paint and its traced paths. Longitude covers one half-turn of art
// and the reflected return. Latitude is in radians, measured above the horizon.
const mapping = /* glsl */ String.raw`
  const float skyPI = 3.141592653589793;
  const float horizon = 0.255;
  const float latitudeScale = 0.94;
  const float azimuthOffset = 0.52;
`;

export const panoramaMapping = mapping + /* glsl */ String.raw`
  vec2 skyCoordinates(vec3 d) {
    float angle = dot(d.xz, d.xz) > 0.00000001 ? atan(d.x, -d.z) : 0.0;
    return vec2(1.0 - abs(mod(angle / skyPI + azimuthOffset, 2.0) - 1.0),
                horizon + asin(clamp(d.y, -1.0, 1.0)) * latitudeScale);
  }
`;

export const campaignProjection = /* glsl */ `
  vec2 fieldCoordinates(vec3 ray){
    vec3 d=normalize(ray);
    float yaw=dot(d.xz,d.xz)>.0000001?atan(d.x,-d.z):0.;
    return vec2(.5+yaw/6.283185307,.30+asin(clamp(d.y,-1.,1.))*.91);
  }
  vec3 sampleFieldSky(sampler2D paint,vec2 uv,float blur){
    // Atan jumps a full turn behind the player. The periodic atlas already joins
    // there, so only unwrap the derivatives used to choose its mip level.
    vec2 dx=dFdx(uv),dy=dFdy(uv);dx.x-=floor(dx.x+.5);dy.x-=floor(dy.x+.5);
    float footprint=exp2(blur);
    return textureGrad(paint,uv,dx*footprint,dy*footprint).rgb;
  }
`;

const projection = mapping + /* glsl */ String.raw`
  vec4 projectSky(vec3 direction) {
    vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * direction, 1.0);
    clip.z = clip.w * 0.99999;
    return clip;
  }
`;

const poles = /* glsl */ String.raw`
  float paintWeight(float v) {
    return smoothstep(0.015, 0.085, v) * (1.0 - smoothstep(0.90, 0.99, v));
  }
`;

function paintDome(texture, caps, fullTurn=false, gain=1, altitude=false, stars=false, fieldLook=null) {
  const material = new T.ShaderMaterial({
    side: T.BackSide, depthTest: false, depthWrite: false,
    defines:{...(altitude&&{ALTITUDE_SKY:1}),...(stars&&{ORBITAL_SKY:1}),...(fieldLook&&{RAVEN_SKY:1}),
      ...(fieldLook?.nightClouds&&{NIGHT_CLOUDS:1})},
    uniforms: {
      marineLayer,nightHaze,nightHarbor,skyGain:{value:gain},altitudeMix:{value:0},
      altitudeZenith:{value:new T.Color()},altitudeNadir:{value:new T.Color()},art: {value: texture},
      zenith: {value: new T.Color(caps?.zenith ?? 0x206f94)},
      nadir: {value: new T.Color(caps?.nadir ?? 0x7096aa)},
      hasCaps: {value: Boolean(caps)},
      fieldZenith:{value:new T.Color(fieldLook?.zenith??0)},fieldHorizon:{value:new T.Color(fieldLook?.horizon??0)},
      fieldSunInk:{value:new T.Color(fieldLook?.key??0)},fieldSunDir:{value:new T.Vector3().fromArray(fieldLook?.direction??[0,1,0]).normalize()},
      fieldExposure:{value:2**(fieldLook?.exposureEV??0)},
    },
    vertexShader: projection + String.raw`
      varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = projectSky(position);
      }
    `,
    fragmentShader: panoramaMapping + campaignProjection + poles + airlight + (fullTurn ? '#define FULL_TURN\n' : '') + String.raw`
      varying vec3 direction;
      uniform sampler2D art;
      uniform vec3 zenith, nadir;
      uniform bool hasCaps;
      uniform float skyGain,altitudeMix;
      uniform vec3 altitudeZenith,altitudeNadir;
      #ifdef RAVEN_SKY
      uniform vec3 fieldZenith,fieldHorizon,fieldSunInk,fieldSunDir;
      uniform float fieldExposure;
      #endif
      void main() {
        vec3 d = normalize(direction);
        #ifdef FULL_TURN
        vec2 uv = fieldCoordinates(d);
        #else
        vec2 uv = skyCoordinates(d);
        #endif
        float v = uv.y;
        #ifdef FULL_TURN
        vec3 paint=sampleFieldSky(art,vec2(uv.x,clamp(v,.015,.99)),0.);
        #else
        vec3 paint=texture2D(art,vec2(uv.x,clamp(v,.015,.99))).rgb;
        #endif
        if (hasCaps) {
          vec3 highSky = zenith * mix(1.23, 0.90, smoothstep(0.65, 1.0, d.y));
          paint = mix(v > 0.5 ? highSky : nadir, paint, paintWeight(v));
        }
        vec3 lower=skylineAir(paint*mix(1.,skyGain,nightHarbor),d)*mix(skyGain,1.,nightHarbor);
        #ifdef RAVEN_SKY
        float cloud=dot(paint,vec3(.25,.53,.22));
        float height=smoothstep(-.09,.54,d.y);
        float toward=max(0.,dot(d,fieldSunDir));
        vec3 horizonInk=mix(fieldHorizon,fieldZenith,height);
        // Modulate the local sky colour. Subtracting a horizon-coloured wave
        // from the dark zenith clipped all three channels in the pirate sky.
        float hazeRibbons=1.+.11*sin(d.y*19.+sin(d.x*11.+d.z*8.));
        lower=horizonInk*(.56+.57*smoothstep(.06,.74,cloud))*hazeRibbons;
        lower+=fieldSunInk*(.15*pow(toward,11.)+.55*smoothstep(.9982,.99945,toward))*(.60+.4*cloud);
        #ifdef NIGHT_CLOUDS
          float tier=d.y+.07*d.x+.05*sin(d.z*7.+d.x*5.);
          float wisps=sin(tier*28.5+1.4*sin(d.x*10.-d.z*8.));
          float highVeil=smoothstep(-.19,.84,wisps+.30*sin(tier*64.+d.z*8.));
          float rim=exp(-pow((tier-.40)*3.4,2.));
          lower+=vec3(.008,.017,.037)*rim*(.11+.83*highVeil);
        #endif
        #endif
        #ifdef ALTITUDE_SKY
        vec3 upper=mix(altitudeNadir,altitudeZenith,smoothstep(-.20,.28,d.y));
        #ifdef ORBITAL_SKY
        if(altitudeMix>0.){
          vec2 grid=uv*vec2(640.,320.);
          vec2 cell=floor(grid);
          float seed=fract(52.9829189*fract(dot(cell,vec2(.06711056,.00583715))));
          vec2 offset=vec2(fract(seed*11.57),fract(seed*5.81))*.42+.29;
          float star=step(.967,seed)*(1.-smoothstep(.055,.27,length(fract(grid)-offset)));
          upper+=vec3(.63,.81,1.)*star*smoothstep(-.1,.24,d.y);
          #ifdef RAVEN_SKY
          float stream=d.y+.21*d.x+.12*sin(d.z*5.+d.x*2.3)-.34;
          float swirls=sin(d.z*17.+d.x*8.+sin(d.y*19.)*.7);
          float belt=exp(-pow(stream*5.1,2.))*(.47+.25*sin(d.x*10.-d.z*11.)+.28*swirls);
          upper+=vec3(.021,.035,.092)*belt+vec3(.014,.009,.035)*smoothstep(.37,.93,swirls)*belt;
          float limb=d.y+.025*sin(d.x*4.+d.z*2.);
          float atmosphere=exp(-pow((limb-.033)*21.,2.));
          float haze=.970+.024*sin(d.x*17.+d.z*9.);
          vec3 limbColor=mix(vec3(.024,.124,.83),vec3(.043,.148,.62),belt*.27);
          upper=mix(upper,limbColor,atmosphere*haze);
          #endif
          lower=mix(lower,upper,altitudeMix);
        }
        #else
        #ifdef RAVEN_SKY
        float farCloud=cloud+.14*sin(d.x*13.+d.z*5.+3.*sin(d.y*34.));
        float bank=smoothstep(.16,.56,farCloud)*(1.-smoothstep(-.05,.36,d.y));
        vec3 crests=mix(vec3(.22,.32,.50),vec3(.85,.52,.25),pow(toward,4.));
        upper=mix(upper,crests,.62*bank);
        float highCloud=smoothstep(.15,.69,cloud+.22*sin(d.y*39.+sin(d.x*13.-d.z*9.)));
        highCloud*=smoothstep(.06,.23,d.y)*(1.-smoothstep(.36,.69,d.y));
        upper=mix(upper,mix(vec3(.39,.39,.53),vec3(.86,.59,.40),pow(toward,3.)),highCloud*.54);
        upper+=fieldSunInk*(.18*pow(toward,16.)+.8*smoothstep(.9984,.9995,toward));
        lower=mix(lower,upper,altitudeMix);
        #else
        lower=mix(lower,mix(upper,paint*1.2,.26),altitudeMix);
        #endif
        #endif
        #endif
        #ifdef RAVEN_SKY
        lower*=fieldExposure;
        #endif
        gl_FragColor = vec4(lower,1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  // The fragment shader samples a normalized ray, so six planes cover the entire angular panorama.
  const mesh = new T.Mesh(new T.BoxGeometry(2,2,2), material);
  mesh.name = 'panorama-paint';
  mesh.frustumCulled = false;
  mesh.renderOrder = -15;
  return mesh;
}

function contourGeometry(buffer) {
  const data = new DataView(buffer);
  if (data.byteLength < 20 || data.getUint32(0) !== 0x47564332) throw Error('Invalid horizon contour file');
  const width = data.getUint16(4, true), height = data.getUint16(6, true);
  const precision = data.getUint16(8, true), count = data.getUint32(12, true), points = data.getUint32(16, true);
  if (!width || !height || !precision || data.byteLength !== 20 + count * 2 + points * 4) throw Error('Invalid horizon contour size');
  const vertices = [], normals = [], caps = [], indices = [];
  let cursor = 20;
  for (let path = 0; path < count; path++) {
    const length = data.getUint16(cursor, true);
    cursor += 2;
    if (length < 2 || cursor + length * 4 > data.byteLength) throw Error('Invalid horizon path length');
    const curve = [];
    for (let i = 0; i < length; i++, cursor += 4) {
      const x = data.getUint16(cursor, true) / precision, y = data.getUint16(cursor + 2, true) / precision;
      const last = curve[curve.length - 1];
      if (last) {
        // Keep a long straight antenna or cloud edge on the sphere between its knots.
        const steps = Math.ceil(Math.hypot(x - last[0], y - last[1]) / 12);
        for (let k = 1; k < steps; k++) curve.push([last[0] + (x - last[0]) * k / steps, last[1] + (y - last[1]) * k / steps]);
      }
      curve.push([x, y]);
    }
    const end = curve.length - 1;
    const closed = curve[0][0] === curve[end][0] && curve[0][1] === curve[end][1];
    const distance = [0];
    for (let i = 1; i <= end; i++) {
      distance.push(distance[i - 1] + Math.hypot(curve[i][0] - curve[i - 1][0], curve[i][1] - curve[i - 1][1]));
    }
    for (let i = 0; i <= end; i++) {
      const p = curve[i];
      const a = curve[i - 1] ?? (closed ? curve[end - 1] : p);
      const b = curve[i + 1] ?? (closed ? curve[1] : p);
      // Average the incident unit tangents to give adjoining segments a common join.
      const aLen = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, bLen = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1;
      const tx = (p[0] - a[0]) / aLen + (b[0] - p[0]) / bLen, ty = (p[1] - a[1]) / aLen + (b[1] - p[1]) / bLen;
      const len = Math.hypot(tx, ty) || 1, nx = -ty / len, ny = tx / len;
      const miter = (i < end || closed) ? 1 / Math.max(.68, (-(b[1] - p[1]) * nx + (b[0] - p[0]) * ny) / bLen) : 1;
      const base = vertices.length / 3;
      vertices.push(p[0], p[1], -2.1, p[0], p[1], 2.1);
      normals.push(nx * miter, ny * miter, nx * miter, ny * miter);
      const fromStart = closed ? 3 : distance[i], toEnd = closed ? 3 : distance[end] - distance[i];
      caps.push(fromStart, toEnd, fromStart, toEnd);
      if (i) indices.push(base - 2, base - 1, base, base, base - 1, base + 1);
    }
  }
  if (cursor !== data.byteLength) throw Error('Unexpected trailing horizon data');
  const geo = new T.InstancedBufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('extrusion', new T.Float32BufferAttribute(normals, 2));
  geo.setAttribute('capDistances', new T.Float32BufferAttribute(caps, 2));
  geo.setAttribute('hemisphere', new T.InstancedBufferAttribute(new Float32Array([1, -1]), 1));
  geo.setIndex(indices);
  geo.instanceCount = 2;
  return {geo, size: new T.Vector2(width, height)};
}

function contourMesh(buffer, texture) {
  const {geo, size} = contourGeometry(buffer);
  const material = new T.ShaderMaterial({
    // In the opaque queue, immediately above the sky and behind all world geometry.
    // Blend only the antialiased edge into its original paint, including at junctions.
    depthTest: false, depthWrite: false, side: T.DoubleSide,
    blending: T.CustomBlending, blendEquation: T.AddEquation,
    blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor,
    blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor,
    uniforms: {marineLayer,nightHaze,nightHarbor,art: {value: texture}, artSize: {value: size}},
    vertexShader: projection + String.raw`
      attribute vec2 extrusion, capDistances;
      attribute float hemisphere;
      uniform vec2 artSize;
      varying vec2 paintUV, probe, cap;
      varying vec3 skyRay;
      varying float across;
      void main() {
        cap = capDistances;
        probe = normalize(extrusion) * vec2(1.0, -1.0) / artSize;
        across = position.z;
        vec2 p = (position.xy + extrusion * across) / artSize;
        paintUV = vec2(p.x, 1.0 - p.y);
        float yaw = (hemisphere * p.x - azimuthOffset) * skyPI;
        float pitch = (1.0 - p.y - horizon) / latitudeScale;
        skyRay=vec3(sin(yaw)*cos(pitch),sin(pitch),-cos(yaw)*cos(pitch));
        gl_Position=projectSky(skyRay);
      }
    `,
    fragmentShader: poles + airlight + String.raw`
      uniform sampler2D art;
      varying vec2 paintUV, probe, cap;
      varying vec3 skyRay;
      varying float across;
      void main() {
        float footprint = max(fwidth(across), 0.12);
        float cover = smoothstep(0.0, 2.4, min(cap.x, cap.y))
                    * (1.0 - smoothstep(1.10, 2.1, footprint)) * paintWeight(paintUV.y);
        cover *= smoothstep(0.015, 0.023, paintUV.y) * (1.0 - smoothstep(0.982, 0.99, paintUV.y));
        // Compress the painted transition towards the traced boundary. The sample
        // returns to its exact original position outside the edge, even on a thin mast.
        float push = 1.18 * (1.0 - smoothstep(0.05, 1.85, abs(across)));
        vec2 dx = dFdx(paintUV), dy = dFdy(paintUV);
        vec3 a = textureGrad(art, paintUV - push * probe, dx, dy).rgb;
        vec3 b = textureGrad(art, paintUV + push * probe, dx, dy).rgb;
        vec3 contrast = abs(sqrt(a) - sqrt(b));
        cover *= 0.94 * smoothstep(0.04, 0.17, max(contrast.r, max(contrast.g, contrast.b)));
        float edge = smoothstep(-0.56 * footprint, 0.56 * footprint, across);
        gl_FragColor = vec4(skylineAir(mix(a,b,edge),normalize(skyRay)), cover);
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new T.Mesh(geo, material);
  mesh.name = 'panorama-contours';
  mesh.frustumCulled = false;
  mesh.renderOrder = -14;
  return mesh;
}

function campaignSky(stage){
  const style=stage.setting.style;
  // The trace is baked at display angular density offline. Entering stereo or
  // changing graphics quality must not decode a huge SVG or replace a live sky.
  const root=new T.Group(),caps=environmentArt[style];
  const texture=new T.TextureLoader().load(stage.flightArt||stage.fieldArt);
  root.name='field-sky';texture.colorSpace=T.SRGBColorSpace;texture.wrapS=T.RepeatWrapping;
  texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;
  const band=stage.setting.altitudeSky;
  const dome=paintDome(texture,caps,true,stage.setting.skyGain??1,!!band,band?.stars,stage.ravenLook);
  root.userData.panorama=texture;root.add(dome);
  if(band){
    const {altitudeMix,altitudeZenith,altitudeNadir}=dome.material.uniforms;
    altitudeZenith.value.setHex(band.skyZenith??band.zenith);altitudeNadir.value.setHex(band.skyNadir??band.nadir);
    root.userData.altitude=y=>{altitudeMix.value=T.MathUtils.smoothstep(y,band.from,band.to);};
  }
  return root;
}

export function makeSky(stage, compact=false) {
  if(environmentArt[stage.setting?.style])return campaignSky(stage);
  const root = new T.Group();
  root.name = 'field-sky';
  const original = stage.fieldArt || './assets/art/horizon.webp';
  const quay = stage.harbor && original === './assets/art/horizon.webp';
  const texture = new T.TextureLoader().load(quay ? './assets/art/quay-horizon.webp' : original);
  texture.colorSpace = T.SRGBColorSpace;
  const caps = quay && stage.skyContours ? {...stage.skyContours, zenith:0x437caa, nadir:0x8ba0ad} : stage.skyContours;
  root.userData.panorama = texture;
  const dome=paintDome(texture,caps,false,1,false,false,stage.ravenLook);root.add(dome);
  if(stage.ravenLook){
    root.userData.release=()=>texture.dispose();
    return root;
  }
  let contours=null,baked=null,loadingCurves=false,loadingBake=false,flight=compact;
  const onError=err=>console.warn('Could not load traced horizon',err);
  const apply=()=>{
    dome.material.uniforms.art.value=flight&&baked?baked:texture;
    if(contours)contours.visible=!flight||!baked;
  };
  // Keep the original vectors for full detail. The low stereo atlas has the same traced edges and angular mapping.
  root.userData.setCompact=enabled=>{
    flight=!!(enabled&&quay&&stage.skyContours?.flightBake);
    if(flight&&!baked&&!loadingBake){
      loadingBake=true;
      new T.TextureLoader().load(stage.skyContours.flightBake,t=>{
        t.colorSpace=T.SRGBColorSpace;baked=t;apply();
      },undefined,err=>{onError(err);root.userData.setCompact(false);});
    }
    if(!flight&&stage.skyContours&&!contours&&!loadingCurves){
      loadingCurves=true;
      new T.FileLoader().setResponseType('arraybuffer').load(stage.skyContours.url,data=>{
        try{contours=contourMesh(data,texture);root.add(contours);apply();}catch(err){onError(err);}
      },undefined,onError);
    }
    apply();
  };
  root.userData.setCompact(compact);
  return root;
}
