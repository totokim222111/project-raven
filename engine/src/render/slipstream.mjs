import * as T from 'three';

// Short, tapered wisps near the periphery share one geometry. They render into each eye's existing depth buffer.
export class Slipstream {
  constructor(scene){
    const corners=[],seeds=[],indices=[];
    for(let i=0;i<52;i++){
      const a=i*2.39996323,s=(i*.61803399+.19)%1,w=(i*.41421356+.37)%1;
      for(const [across,along] of [[-1,0],[1,0],[-1,1],[1,1]]){
        corners.push(across,along,0);seeds.push(Math.cos(a),Math.sin(a),s,w);
      }
      const j=i*4;indices.push(j,j+1,j+2,j+2,j+1,j+3);
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(corners,3));
    geometry.setAttribute('lane',new T.Float32BufferAttribute(seeds,4));geometry.setIndex(indices);
    const uniforms={strength:{value:0},clock:{value:0},travel:{value:new T.Vector3()}};
    const material=new T.ShaderMaterial({uniforms,toneMapped:false,transparent:true,depthWrite:false,
      blending:T.AdditiveBlending,side:T.DoubleSide,
      vertexShader:`
        attribute vec4 lane;uniform float strength,clock;uniform vec3 travel;
        varying vec2 shape,screenPos;varying float pulse;
        void main(){
          vec3 d=vec3(dot(modelMatrix[0].xyz,travel),dot(modelMatrix[1].xyz,travel),dot(modelMatrix[2].xyz,travel));
          vec2 focus=clamp(d.xy/max(.75,-d.z),vec2(-.7),vec2(.7));
          float phase=fract(clock*(.8+.55*lane.z)+lane.w);
          float distance=.67+.46*phase+.12*lane.z;
          vec2 dir=normalize(lane.xy-.35*focus);
          vec2 at=lane.xy*distance+dir*position.y*(.13+.29*lane.z)*strength;
          at+=vec2(-dir.y,dir.x)*position.x*(.003+.009*lane.w)*(1.-.68*position.y);
          shape=position.xy;screenPos=at;pulse=sin(phase*3.14159)*strength;
          // Place the moving air six metres from the eye. Nearby pillars and the physical cockpit occlude it.
          // Use the same point in head space for both eyes, including optical
          // centre offset and IPD. The mesh is anchored to the viewer below.
          gl_Position=projectionMatrix*modelViewMatrix*vec4(at*6.,-6.,1.);
        }`,
      fragmentShader:`
        varying vec2 shape,screenPos;varying float pulse;
        void main(){
          float ink=(1.-shape.x*shape.x)*sin(shape.y*3.14159)*smoothstep(.62,.86,length(screenPos));
          gl_FragColor=vec4(.48,.77,.88,ink*pulse*.37);
          #include <colorspace_fragment>
        }`
    });
    material.forceSinglePass=true;
    this.mesh=new T.Mesh(geometry,material);this.mesh.name='peripheral-slipstream';
    this.mesh.frustumCulled=false;this.mesh.renderOrder=1;this.mesh.visible=false;scene.add(this.mesh);
    this.uniforms=uniforms;
  }
  update(amount,time,velocity){
    this.mesh.visible=amount>.015&&!!velocity;
    this.uniforms.strength.value=this.mesh.visible?amount:0;
    if(!this.mesh.visible)return;
    this.uniforms.clock.value=time;
    this.uniforms.travel.value.copy(velocity).normalize();
  }
}
