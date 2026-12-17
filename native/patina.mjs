import * as T from 'three';

// A single linear mask atlas for all shells. Armour carries its own rest
// coordinates, even when skins or the whole clock are turning in opposite directions.
const textures=new Map();
function fields(low){
  if(!textures.has(low)){
    const url=new URL('../../assets/flight/tide/patina'+(low?'-m':'')+'.webp',import.meta.url);
    let done;
    const ready=new Promise(resolve=>{done=resolve;});
    const tex=new T.TextureLoader().load(url.href,()=>done(),undefined,()=>done());
    tex.userData.ready=ready;
    tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=low?1:4;
    tex.name='oxidation / runoff / scoring';textures.set(low,tex);
  }
  return textures.get(low);
}

export function primePatina(low,renderer){
  if(typeof document==='undefined')return;
  const map=fields(!!low);
  return map.userData.ready.then(()=>{if(map.image)renderer?.initTexture?.(map);});
}

export function patina(mat,low,zone='quay',type='metal'){
  if(typeof document==='undefined')return mat;
  const tile=fields(!!low),prior=mat.onBeforeCompile,key=mat.customProgramCacheKey();
  const frost=zone==='ice',sea=zone==='brine',small=zone==='orbit';
  const period=small?6.7:frost?20.8:sea?12.6:17.8;
  const guard=type==='worm'?'float(kind<3.5)':type==='camel'?'(1.-lamp)':
    type==='metal'?'(1.-step(1.01,max(vColor.r,vColor.b)))':'1.';
  mat.customProgramCacheKey=()=>key+'-salt-'+zone+'-'+type+(low?'-m':'');
  mat.onBeforeCompile=(shader,r)=>{
    prior.call(mat,shader,r);
    shader.uniforms.ageField={value:tile};
    const vary='varying vec3 ageP,ageN;\n';
    shader.vertexShader=vary+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      ageP=position;ageN=normal;`);
    const read=low?`
      vec3 ax=step(vec3(max(max(anAge.x,anAge.y),anAge.z)),anAge);
      vec2 shelf=ax.x>.5?uvAge.zy:ax.y>.5?uvAge.xz:uvAge.xy;
      vec3 spots=texture2D(ageField,shelf,.54).rgb;
      vec3 bloomAge=texture2D(ageField,shelf*.318+.361).rgb;`:`
      vec3 axes=anAge*anAge;axes*=axes;axes/=max(.0001,axes.x+axes.y+axes.z);
      vec3 spots=texture2D(ageField,uvAge.zy+.347,1.08).rgb*axes.x+
                 texture2D(ageField,uvAge.xz+.297,1.08).rgb*axes.y+
                 texture2D(ageField,uvAge.xy,1.08).rgb*axes.z;
      vec3 bloomAge=texture2D(ageField,vec2(uvAge.x-.56*uvAge.z,uvAge.y+.32*uvAge.z)*.398+.361).rgb;
      vec3 pitting=texture2D(ageField,vec2(uvAge.x+.69*uvAge.z,uvAge.y-.48*uvAge.z)*1.8,.94).rgb;
      spots.rg+=(pitting.rg-.5)*.092;
      spots.b=max(spots.b,pitting.b*.38);`;
    shader.fragmentShader='uniform sampler2D ageField;\n'+vary+shader.fragmentShader
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec3 uvAge=ageP/${period.toFixed(2)},anAge=abs(normalize(ageN));
        ${read}
        float soundMetal=${guard};
        float shelfUp=smoothstep(.06,.9,normalize(ageN).y);
        float ridge=1.-smoothstep(.013,.081,abs(fract(uvAge.y*2.27+.31)-.5));
        float footprint=max(length(dFdx(uvAge)),length(dFdy(uvAge)));
        float grainFocus=1.-smoothstep(.003,.017,footprint);
        float scuff=smoothstep(.19,.65,spots.b)*soundMetal*(.08+.43*grainFocus);
        // Keep large scores from blooming into white bands beside the pilot.
        scuff*=.46+.54*smoothstep(.0005,.006,footprint);
        float flow=smoothstep(.53,.87,spots.g)*(.24+.76*bloomAge.r);
        float underBolt=0.;
        ${!low&&zone==='quay'&&type==='metal'?`
        #ifndef USE_SKINNING
          // Fasteners at theta = (j - .5) * PI / 6 + .064 in each race.
          float ageRadius=length(ageP);
          if(ageRadius>20.4&&ageRadius<22.) {
            float latitude=asin(clamp(ageP.y/ageRadius,-1.,1.));
            float meridian=atan(ageP.x,ageP.z)-.064;
            float leak=abs(fract(meridian*1.90985932+.013*(spots.g-.5))-.5);
            float drop=fract(latitude/.31+.5);
            underBolt=(1.-smoothstep(.001,.048,leak))*smoothstep(.02,.67,drop)*(1.-smoothstep(.76,.83,drop));
            ridge=max(ridge,1.-smoothstep(.025,.082,min(drop,1.-drop)));
          }
        #endif`:''}
        // Streaks and seams carry most of the oxidation. Leave broad readable
        // steel faces and suppress subpixel glints on foreshortened surfaces.
        float clump=spots.r*.34+bloomAge.g*.66+flow*.18+.092*ridge+.32*underBolt;
        float flake=smoothstep(.588,.832,clump)*soundMetal*.86;
        float moss=smoothstep(.631,.841,.61*bloomAge.r+.31*spots.g+.095*shelfUp+
           .142*ridge+.072*spots.r)*soundMetal*${frost?'.24':small?'.49':'.73'};
        // Protect machined surfaces on the giant bearings. Keep scale in the
        // runoff, rather than stretching individual grains over a whole boot.
        ${sea&&type==='metal'?`
          flake*=.34;
          moss*=.36;
          scuff*=.39;
        `:''}
        float patinated=max(flake,moss);
        float dull=clamp(patinated+.28*flow*soundMetal,0.,1.);
        vec3 oxidation=mix(vec3(.071,.019,.008),vec3(.352,.099,.028),clamp(.46+1.4*(spots.g-.5)+spots.b,0.,1.));
        vec3 lichen=mix(vec3(.022,.048,.016),vec3(.131,.197,.059),smoothstep(.38,.82,spots.r));
        vec3 agedColour=mix(oxidation,lichen,moss);
        vec3 deposit=mix(diffuseColor.rgb*(.84+.33*spots.r),oxidation,.89*flake);
        deposit=mix(deposit,lichen,.96*moss);
        vec3 polished=vec3(.53,.43,.336);
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(deposit,polished,.34*scuff),soundMetal);
        metalnessFactor=mix(metalnessFactor,.068,dull*.95);
        roughnessFactor=mix(roughnessFactor,.81,dull*.92);
        roughnessFactor=mix(roughnessFactor,.26,scuff);
        ${low?'':`
        // Surface gradient from the same corrosion field. View-space derivatives
        // keep grooves fixed under skinning and do not require a tangent stream.
        float pitDepth=(.0034*spots.r+.005*patinated-.003*spots.b+.004*moss)*(.11+.89*grainFocus);
        ${sea&&type==='metal'?'pitDepth*=.26;':''}
        vec3 aDx=dFdx(-vViewPosition),aDy=dFdy(-vViewPosition);
        vec3 aRx=cross(aDy,normal),aRy=cross(normal,aDx);
        float aDet=dot(aDx,aRx);
        vec3 aGrad=(aRx*dFdx(pitDepth)+aRy*dFdy(pitDepth))*sign(aDet)/max(.00008,abs(aDet));
        normal=normalize(normal-soundMetal*clamp(aGrad,vec3(-.12),vec3(.12)));
        `}`)
      .replace('#include <opaque_fragment>',`
        float wash=.27+.45*clamp(dot(normal,normalize(mat3(viewMatrix)*vec3(-.52,.42,-.76))),0.,1.);
        outgoingLight*=1.-.36*dull;
        outgoingLight+=agedColour*(.29+.71*patinated)*dull*wash;
        outgoingLight+=scuff*vec3(.081,.068,.049)*(.5+wash);
        ${sea&&!low&&(type==='worm'||type==='metal')?`
        // Recessed joints, burnished lips and bolt heads on large service
        // plates. Object coordinates follow the rotating machining, while
        // derivative filtering suppresses subpixel seams on distant parts.
        {
        vec2 sheet=anAge.x>max(anAge.y,anAge.z)?ageP.zy:anAge.y>anAge.z?ageP.xz:ageP.xy;
        vec2 pitch=vec2(8.6,5.7);
        // Offset alternating courses. The same rest-space index selects
        // a blank, an inspection hatch, or a row of heat exchanger slots.
        vec2 panel=sheet/pitch+.5;
        panel.x+=.41*mod(floor(panel.y),2.);
        vec2 plate=floor(panel);
        float stamp=fract(dot(plate,vec2(.381966,.2284)));
        float hatch=step(.57,stamp);
        float grille=1.-step(.185,stamp);
        vec2 fw=fwidth(sheet);
        vec2 lip=(.5-abs(fract(panel)-.5))*pitch;
        float edge=min(lip.x,lip.y);
        float aa=clamp(max(fw.x,fw.y)*.45,.013,.21);
        float mask=soundMetal*(1.-smoothstep(.085,.31,aa))*
            smoothstep(.56,.72,max(anAge.x,max(anAge.y,anAge.z)));
        // Stamped strakes and inspection covers with recessed latches.
        vec2 panelXY=abs(fract(panel)-.5)*pitch;
        vec2 corner=panelXY-vec2(2.07,1.06);
        float lipBox=length(max(corner,0.))+min(max(corner.x,corner.y),0.)-.25;
        float shade=(1.-smoothstep(.0,.62,lipBox))*.085;
        float slit=abs(fract(sheet.x*.987+.5)-.5);
        float fins=(1.-smoothstep(.095,.125+aa,slit))*(1.-smoothstep(.64,.94,panelXY.y))*
          (1.-smoothstep(2.6,3.14,panelXY.x));
        float access=1.-smoothstep(.024,.041+aa,abs(lipBox));
        float stepBead=1.-smoothstep(.041,.069+aa,abs(lipBox+.106));
        float groove=1.-smoothstep(.032,.046+aa,edge);
        vec2 fastener=vec2(abs(panelXY.x-1.94),abs(panelXY.y-.94));
        float bolt=length(fastener);
        float handle=1.-smoothstep(.07,.09+aa,bolt);
        float channel=1.-smoothstep(.03,.04+aa,abs(panelXY.y-.56));
        channel*=1.-smoothstep(1.24,1.37,panelXY.x);
        float sheen=dot(normalize(vViewPosition),normal);
        vec3 baseAlloy=vec3(.031,.042,.053)*(.46+.54*sheen);
        // Lighter replacement plates and pooled deposits along the lower seal.
        float streak=flow*smoothstep(.46,2.76,sheet.y-floor(panel.y)*pitch.y);
        vec3 agedPanel=outgoingLight*(.64+.18*stamp-.13*streak)+baseAlloy;
        outgoingLight=mix(outgoingLight,agedPanel,mask);
        outgoingLight*=1.-mask*(grille*fins*.67+hatch*shade);
        outgoingLight*=1.-mask*hatch*(.53*access+.4*channel+.77*handle);
        outgoingLight+=mask*hatch*vec3(.073,.067,.053)*(stepBead*.62+handle*.5);
        
        float ageLip=smoothstep(.037,.071+aa,edge)*(1.-smoothstep(.092,.126+aa,edge));
        float head=length(lip-vec2(.32,.28));
        float drive=1.-smoothstep(.066,.094+aa,head);
        float cap=1.-smoothstep(.025,.062+aa,head);
        outgoingLight*=1.-mask*(.49*groove+.58*drive);
        outgoingLight+=mask*(ageLip*.052+cap*.14)*vec3(.69,.65,.57);
        }
        `:''}
        #include <opaque_fragment>`);
  };
  return mat;
}

