import {iceSurface} from './campaign-ice.mjs';
import {campaignProjection} from './sky.mjs';
import {harborUniforms} from './harbor-light.mjs';
import {fieldLight,lightShader} from './environment-light.mjs';
import * as T from 'three';
import {airlight,marineLayer,nightHaze,nightHarbor} from './airlight.mjs';
import {spillShader,spillUniforms} from './optics.mjs';
import {FieldVisibility} from './field-visibility.mjs';
import {fieldGround,fieldSightline,horizonBlend} from './field-horizon.mjs';

// Bake transforms into a shared vertex stream once. A prop changing state then needs only a new index range.
export function packField(rows,attributes,step=0){
  const count=rows.reduce((sum,row)=>sum+row.mesh.geometry.attributes.position.count,0);
  const indexCount=rows.reduce((sum,{mesh})=>sum+(mesh.geometry.index?.count??mesh.geometry.attributes.position.count),0);
  const indices=count>65535?new Uint32Array(indexCount):new Uint16Array(indexCount);
  const geometry=new T.BufferGeometry(),buffers={};
  for(const [name,size] of Object.entries(attributes)){
    const array=name==='tint'||name==='edgeDistance'?new Uint8Array(count*size):name==='normal'?new Int8Array(count*size):new Float32Array(count*size);
    const attr=new T.BufferAttribute(array,size,name==='normal'||name==='tint');
    geometry.setAttribute(name,attr);buffers[name]=attr;
  }
  const v=new T.Vector3(),normal=new T.Matrix3();
  let offset=0,written=0;
  for(const row of rows){
    const m=row.mesh,g=m.geometry,p=g.attributes.position,matrix=m.matrixWorld;
    normal.getNormalMatrix(matrix);
    const extras=Object.entries(buffers).filter(([key])=>key!=='position'&&g.attributes[key]);
    for(let i=0;i<p.count;i++){
      const j=i+offset;
      v.fromBufferAttribute(p,i).applyMatrix4(matrix);
      if(step){v.x=Math.round(v.x/step)*step;v.y=Math.round(v.y/step)*step;v.z=Math.round(v.z/step)*step;}
      buffers.position.setXYZ(j,v.x,v.y,v.z);
      for(const [key,dest] of extras){
        const src=g.attributes[key];
        if(key==='normal'){v.fromBufferAttribute(src,i).applyNormalMatrix(normal);dest.setXYZ(j,v.x,v.y,v.z);}
        else if(dest.itemSize===1)dest.setX(j,src.getX(i));
        else if(dest.itemSize===2)dest.setXY(j,src.getX(i),src.getY(i));
        else if(dest.itemSize===3)dest.setXYZ(j,src.getX(i),src.getY(i),src.getZ(i));
        else dest.setXYZW(j,src.getX(i),src.getY(i),src.getZ(i),src.getW(i));
      }
    }
    row.first=written;
    const index=g.index?.array,n=g.index?.count??p.count,pos=buffers.position.array;
    for(let i=0;i<n;i+=3){
      const a=(index?index[i]:i)+offset,b=(index?index[i+1]:i+1)+offset,c=(index?index[i+2]:i+2)+offset;
      if(step){
        const ax=pos[b*3]-pos[a*3],ay=pos[b*3+1]-pos[a*3+1],az=pos[b*3+2]-pos[a*3+2];
        const bx=pos[c*3]-pos[a*3],by=pos[c*3+1]-pos[a*3+1],bz=pos[c*3+2]-pos[a*3+2];
        if((ay*bz-az*by)**2+(az*bx-ax*bz)**2+(ax*by-ay*bx)**2<.0000001)continue;
      }
      indices[written++]=a;indices[written++]=b;indices[written++]=c;
    }
    row.last=written;offset+=p.count;
  }
  geometry.setIndex(new T.BufferAttribute(written===indexCount?indices:indices.slice(0,written),1));
  geometry.computeBoundingSphere();return geometry;
}

export function quayMaterial(paint,field=false,hostile=false){
  return new T.ShaderMaterial({
    defines:{...(field?{FIELD_FINISH:1}:{}),...(hostile?{HOSTILE_RIM:1}:{})},uniforms:{paint:{value:paint},marineLayer,nightHaze,nightHarbor,fieldGround,...fieldLight,...spillUniforms,...harborUniforms},
    vertexShader:lightShader+airlight+`
      #ifdef FIELD_FINISH
      attribute float surface;varying float coating;
      #endif
      attribute vec3 tint;attribute float glow;
      varying vec3 world,pigment,N;varying vec2 panel;varying float fog;
      void main(){
        #ifdef FIELD_FINISH
        coating=surface;
        #endif
        mat4 frame=modelMatrix;
        #ifdef USE_INSTANCING
          frame=frame*instanceMatrix;
        #endif
        world=(frame*vec4(position,1.)).xyz;N=mat3(frame)*normal;panel=uv*.085;
        vec3 n=normalize(N),d=fieldSun;float sun=dot(n,d);
        vec3 light=mix(fieldShade*.93,fieldKey*.96,smoothstep(-.28,.62,sun));
        pigment=tint*light*(.43+.29*smoothstep(-.34,-.12,sun)+.37*smoothstep(.37,.58,sun));
        pigment=mix(pigment,tint*1.45,clamp(glow,0.,1.));fog=fogDepth(cameraPosition,world,.00106,32.);
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:spillShader+airlight+campaignProjection+iceSurface+horizonBlend+`
      #ifdef FIELD_FINISH
      uniform sampler2D portSky;varying float coating;
      #endif
      uniform sampler2D paint;varying vec3 world,pigment,N;varying vec2 panel;varying float fog;
      void main(){
        vec3 v=normalize(cameraPosition-world),n=normalize(N);
        float ink=texture2D(paint,panel).g;
        vec3 color=pigment*(.68+.65*ink)+vec3(.08,.12,.15)*pow(1.-abs(dot(n,v)),3.);
        #ifdef FIELD_FINISH
        vec2 uv=fieldCoordinates(reflect(-v,n));uv.y=clamp(uv.y,.025,.96);
        color=mix(pigment*(.92+.18*ink),sampleFieldSky(portSky,uv,2.),fract(coating)*(.04+.37*pow(1.-abs(dot(v,n)),3.)));
        if(coating>1.5)color=iceFractures(color,world,n);
        #endif
        #ifdef HOSTILE_RIM
        color+=vec3(.79,.025,.032)*pow(1.-abs(dot(n,v)),2.4);
        #endif
        color+=reflectedPulse(world,n,v,pigment,.20);
        color=mix(color,mix(vec3(.32,.39,.47),seaScatter(-v),max(nightHarbor,marineLayer)),min(.96,fog));
        #ifdef FIELD_FINISH
        color=fadeField(color,-v,length(world-cameraPosition),portSky);
        #endif
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`
  });
}

const shellAttributes={position:3,normal:3,tint:3,glow:1,uv:2};

function equipmentVisible(mode,eye){
  const {site,near,cargo,model}=mode;
  if(!site)return cargo.visible&&model.visible&&!(cargo.userData.generatedIntact&&model===cargo.userData.intactModel);
  const r2=(site.position.x-eye.x)**2+(site.position.z-eye.z)**2;
  // Retain authored detail and range hysteresis for both the steel and its window coating.
  const detail=site.userData.compactDetail?r2<139**2:r2<111**2;
  site.userData.compactDetail=detail;
  const inRange=r2<(site.userData.compactInRange?1060:950)**2;
  site.userData.compactInRange=inRange;return inRange&&near===detail;
}

export class FlightFieldBatches{
  constructor(field){
    this.field=field;this.root=new T.Group();this.root.name='flight-field';
    this.originals=[];this.moving=[];this.switchRows=[];this.staticViews=[];this.active=false;this.ready=false;
  }
  // XR-TRANSITION: one shared step sequence, run whole (build) or a pack at a time behind the shutter.
  build(){const it=this.steps();for(let r=it.next();!r.done;r=it.next());}
  steps(){return this.building??=this.buildSteps();}
  *buildSteps(){
    const f=this.field,buckets=new Map(),center=new T.Vector3(),sectors=[],signs=[],stations=[];
    f.updateWorldMatrix(true,true);
    const remember=node=>this.originals.push([node,node.parent]);
    const add=(root,mode=null)=>{
      root.traverse(m=>{
        if(!m.isMesh||!m.geometry.attributes.tint)return;
        m.geometry.computeBoundingSphere();
        center.copy(m.geometry.boundingSphere.center).applyMatrix4(m.matrixWorld);
        const glass=m.material.transparent;
        if(!glass&&!this.material&&m.material.uniforms?.paint?.value)this.material=quayMaterial(m.material.uniforms.paint.value);
        const zone=!glass?'city':mode?'equipment':Math.floor((center.x+300)/610)+','+Math.floor((center.z+300)/610);
        const key=(glass?'window-':'plate-')+zone;
        if(!buckets.has(key))buckets.set(key,{rows:[],glass,material:m.material,dynamic:glass&&!!mode});
        const row={mesh:m,mode,shown:false};
        if(!glass&&mode){
          // Add selectable/degradable props to the existing opaque city draw; every row keeps
          // its own switch and stereo-safe spatial cells. Transparent coatings retain their order.
          row.sector={visible:false};row.movable=true;row.range=Infinity;this.switchRows.push(row);
        }
        buckets.get(key).rows.push(row);
      });
    };
    for(const node of [...f.children]){
      if(node.name.startsWith('operation-sector-')){
        if(f.userData.hideOperationSectors)continue;
        // The compact pass tracks fittings and structural silhouettes inside each sector.
        sectors.push({mesh:node,farLimit:fieldSightline});remember(node);
      }else if(node.name==='harbor-sign'){
        signs.push({mesh:node.levels[0].object,range:1150});remember(node);
      }else if(node.name==='fieldwork-station'){
        for(const mesh of node.levels[0].object.children){
          if(mesh.name==='fieldwork-foundation'||mesh.userData.recoverable){
            stations.push({mesh,range:680,sector:mesh,movable:mesh.userData.recoverable});remember(mesh);
          }
        }
      }else if(node.name==='perimeter-district'&&node.populate){
        node.populate(node.far,false);add(node.far);remember(node);
      }else if(node.isLOD&&node.levels[0]?.object.name.startsWith('yard-district-')){
        add(node.levels[0].object);remember(node);
      }else if(node.isLOD&&node.name.startsWith('harbor-')&&node.levels.length>2){
        add(node.levels[0].object,{site:node,near:true});add(node.levels[1].object,{site:node,near:false});remember(node);
      }else if(node.name.startsWith('harbor-prop-')){
        for(const model of node.children.slice(0,2)){add(model,{cargo:node,model});remember(model);}
      }else if(node.name==='quarantine-control-windows'){add(node);remember(node);}
    }
    // These rows share a material already. Keep surface coatings and recoverable equipment state.
    for(const [rows,layout,name] of [[sectors,{...shellAttributes,surface:1},'campaign-terrain'],[signs,{position:3,uv:2},'harbor-signs'],[stations,shellAttributes,'fieldwork-stations']]){
      if(!rows.length)continue;
      const geometry=packField(rows,layout),mesh=new T.Mesh(geometry,rows[0].mesh.material);
      mesh.name='flight-'+name;this.root.add(mesh);
      const progressive=!!f.userData.ravenScenery&&name==='campaign-terrain';
      if(progressive){
        mesh.material=mesh.material.clone();
        mesh.material.uniforms=rows[0].mesh.material.uniforms;
        mesh.material.defines={...mesh.material.defines,FIELD_DETAIL:1};
        mesh.userData.fieldDetailMaterial=true;
      }
      this.staticViews.push({mesh,visibility:new FieldVisibility(geometry,rows,progressive)});
      yield name;
    }
    for(const [key,group] of buckets){
      // Adjacent steel skins, lamps and foundations can be only centimetres apart.
      const geometry=packField(group.rows,shellAttributes);
      const mat=group.glass?group.material:(this.material??group.material);
      const mesh=new T.Mesh(geometry,mat);mesh.name='flight-'+key;
      this.root.add(mesh);
      if(!group.dynamic&&!group.glass)this.staticViews.push({mesh,visibility:new FieldVisibility(geometry,group.rows)});
      if(group.dynamic){
        group.mesh=mesh;group.originalIndex=geometry.index.array.slice();geometry.index.setUsage(T.DynamicDrawUsage);
        group.fresh=true;this.moving.push(group);
      }
      yield key;
    }
    this.ready=true;
  }
  set(enabled){
    if(this.active===enabled)return;
    if(enabled&&!this.ready)this.build();
    this.active=enabled;
    for(const [node,parent] of this.originals){if(enabled)node.removeFromParent();else parent.add(node);}
    if(enabled){this.field.add(this.root);for(const {visibility} of this.staticViews)visibility.fresh=true;for(const group of this.moving)group.fresh=true;}
    else this.root.removeFromParent();
  }
  select(origin,rotation,frusta,count){
    for(const {mesh,visibility} of this.staticViews){
      visibility.update(origin,rotation,frusta,count);mesh.visible=mesh.geometry.drawRange.count>0;
    }
  }
  dispose(){
    this.set(false);
    for(const mesh of this.root.children){
      mesh.geometry.dispose();
      if(mesh.userData.fieldDetailMaterial)mesh.material.dispose();
    }
    this.material?.dispose();
  }
  update(eye){
    if(!this.active)return;
    for(const row of this.switchRows)row.sector.visible=equipmentVisible(row.mode,eye);
    for(const group of this.moving){
      let changed=group.fresh;
      for(const row of group.rows){
        const show=equipmentVisible(row.mode,eye);
        if(row.shown!==show){row.shown=show;changed=true;}
      }
      if(!changed)continue;
      const g=group.mesh.geometry,index=g.index;let length=0;
      for(const row of group.rows)if(row.shown){
        index.array.set(group.originalIndex.subarray(row.first,row.last),length);length+=row.last-row.first;
      }
      g.setDrawRange(0,length);group.mesh.visible=length>0;group.fresh=false;
      if(length){index.clearUpdateRanges();index.addUpdateRange(0,length);index.needsUpdate=true;}
    }
  }
}
