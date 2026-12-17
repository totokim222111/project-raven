import * as T from 'three';
import {packField} from './field-batches.mjs';
import {airlight} from './airlight.mjs';
import {panoramaMapping} from './sky.mjs';
import {spillShader} from './optics.mjs';
import {deckOpeningShader} from './deck-relief.mjs';
import {surfaceFilter} from './surface-filter.mjs';

// Draw the apron, water and lane markings bottom to top before any solids. This also orders two
// layers that round to the same hardware depth at a grazing angle; a depth tie cannot erase a road.
export function flightDeck(pieces,uniforms){
  const rows=pieces.slice().sort((a,b)=>a.renderOrder-b.renderOrder).map(mesh=>({mesh}));
  const geometry=packField(rows,{position:3,lane:2,pad:1,utility:1});
  const mat=new T.ShaderMaterial({uniforms,depthFunc:T.AlwaysDepth,
    vertexShader:`
      attribute vec2 lane;attribute float pad,utility;varying vec3 P;varying vec2 road;varying float apron,kind;
      void main(){P=position;road=lane;apron=pad;kind=utility;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}
    `,
    fragmentShader:panoramaMapping+airlight+spillShader+surfaceFilter+deckOpeningShader+`
      uniform sampler2D deck,filmMap,portSky;uniform float flowClock,hasYardFog;uniform vec3 yardFog;
      varying vec3 P;varying vec2 road;varying float apron,kind;
      void main(){
        vec2 p=P.xz;if(insideDeckOpening(p))discard;vec3 v=normalize(cameraPosition-P);
        float d=abs(road.x),lane=1.-smoothstep(.98,1.03,d);
        vec3 tex=texture2D(deck,p/12.8).rgb,coat=texture2D(filmMap,p/44.).rgb;
        float wet=smoothstep(.50,.75,coat.r+.12*tex.g+.07*lane);
        vec3 color=mix(vec3(.135,.153,.163),vec3(.077,.095,.115),lane)*(.65+.89*tex.g+.22*coat.g);
        vec2 tile=(p+vec2(3.,2.))/vec2(7.,9.)-.5;
        color*=1.-.39*max(paintPulse(tile.x,.110/7.),paintPulse(tile.y,.130/9.));
        float strip=max(paintBand(d-.95,.020),paintBand(d-.88,.013));
        strip=max(strip,paintBand(road.x,.011)*paintPulse(road.y/14.-.725,.55));
        color=mix(color,vec3(.83,.82,.69),strip*.89);
        float warning=paintBand(d-1.16,.033)*paintPulse(road.y*.34+d*4.-.71,.58);
        warning=max(warning,paintPulse((road.y+d*7.)/164.,.56/164.)*(1.-smoothstep(.53,.62,d)));
        color=mix(color,vec3(.86,.46,.14),warning*.85);
        if(kind>.5&&kind<3.5)color=mix(color,vec3(.28,.30,.28),paintBand(d-.67,.038)+.29*paintPulse(road.y*.30-.5,.110)*lane);
        if(kind>3.5&&kind<4.5){color=mix(vec3(.031,.117,.129),vec3(.12,.31,.33),coat.g);wet=.86;}
        if(kind>4.5){color=mix(vec3(.29,.24,.19),vec3(.35,.30,.25),tex.g)*(.70+coat.g*.5);wet*=.24;}
        vec3 n=normalize(vec3((coat.g-.50)*.09,1.,(tex.g-.48)*.07));
        vec3 ray=reflect(-v,n);vec2 sky=skyCoordinates(ray);
        vec3 reflected=texture2D(portSky,vec2(sky.x,clamp(sky.y,.015,.99))).rgb;
        float fresnel=.10+.48*pow(1.-abs(v.y),2.);
        color=mix(color,reflected*.73,wet*fresnel*(1.-.64*strip));
        color+=wet*.33*pow(max(0.,dot(ray,normalize(vec3(-.69,.81,-.55)))),30.)*vec3(.98,.70,.37);
        color+=reflectedPulse(P,n,v,color+.07,.14+.32*wet);
        float f=fogDepth(cameraPosition,P,.00115,34.);
        vec3 distant=mix(mix(vec3(.36,.44,.46),seaScatter(-v),marineLayer),yardFog,hasYardFog);
        float plate=fract(sin(dot(floor(p/vec2(7.,9.)),vec2(127.1,311.7)))*43758.5453);
        vec3 obsidian=mix(vec3(.005,.007,.011),vec3(.011,.016,.023),tex.g);
        color=mix(color,mix(color*vec3(.48,.57,.71),obsidian,step(.53,plate)*.99*(1.-.8*strip)),hasYardFog);
        gl_FragColor=vec4(mix(color,distant,min(.987,f)),1.);
        #include <colorspace_fragment>
      }`
  });
  const mesh=new T.Mesh(geometry,mat);mesh.name='quay-flight-deck';mesh.renderOrder=-10;return mesh;
}
