import * as T from 'three';

// All maps are generated locally, without texture downloads.
function surface(color, kind, x, y) {
  const canvas = document.createElement('canvas');
  canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#ececec';
  ctx.fillRect(0,0,256,256);
  for(let i=0;i<11000;i++){
    ctx.fillStyle=i%2?'#00000019':'#ffffff38';
    ctx.fillRect(Math.random()*256,Math.random()*256,kind==='wood'?Math.random()*60:2,1);
  }
  if(kind==='tile'){
    ctx.strokeStyle='#888';
    ctx.lineWidth=3;
    ctx.strokeRect(0,0,256,256);
    ctx.strokeStyle='#c4b39b';
    ctx.strokeRect(9,9,238,238);
    ctx.translate(128,128);
    ctx.rotate(Math.PI/4);
    ctx.strokeRect(-18,-18,36,36);
  }
  const map=new T.CanvasTexture(canvas);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.repeat.set(x,y);
  map.anisotropy=4;
  const height=map.clone();
  map.colorSpace=T.SRGBColorSpace;
  return new T.MeshStandardMaterial({color,map,bumpMap:height,bumpScale:kind==='road'?.013:.004,
    roughnessMap:height,roughness:kind==='tile'?.32:kind==='road'?.72:.54, metalness:kind==='tile'?.18:.02});
}

// Group repeated parts by geometry and finish. Positions are local to the parent.
function batch(parent) {
  const sets=new Map(), dummy=new T.Object3D();
  function add(shape,material,x,y,z,w,h,d,rx=0,ry=0,rz=0) {
    const key=shape.uuid+material.uuid;
    if(!sets.has(key)) sets.set(key,{shape,material,matrices:[]});
    dummy.position.set(x,y,z);
    dummy.scale.set(w,h,d);
    dummy.rotation.set(rx,ry,rz,'YXZ');
    dummy.updateMatrix();
    sets.get(key).matrices.push(dummy.matrix.clone());
  }
  function finish(){
    for(const {shape,material,matrices} of sets.values()){
      const mesh=new T.InstancedMesh(shape,material,matrices.length);
      matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
      mesh.receiveShadow=true;
      mesh.castShadow=!material.transparent && material.emissive?.getHex() === 0;
      parent.add(mesh);
    }
  }
  return {add,finish};
}

// Integrate a tapered pool of scattered light along the camera ray inside a lamp volume.
function shafts(){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.FrontSide,blending:T.AdditiveBlending,
    vertexShader:`varying vec3 p,eye;
      void main(){
        p=position;
        mat4 m=modelMatrix*instanceMatrix;
        vec3 offset=cameraPosition-m[3].xyz;
        eye=vec3(dot(offset,m[0].xyz)/dot(m[0].xyz,m[0].xyz),
                 dot(offset,m[1].xyz)/dot(m[1].xyz,m[1].xyz),
                 dot(offset,m[2].xyz)/dot(m[2].xyz,m[2].xyz));
        gl_Position=projectionMatrix*viewMatrix*m*vec4(p,1.);
      }`,
    fragmentShader:`varying vec3 p,eye;
      void main(){
        vec3 dir=normalize(p-eye);
        float density=0.;
        for(int i=0;i<10;i++){
          vec3 q=p+dir*(float(i)+.5)*.115;
          float h=clamp(.5-q.y,0.,1.);
          float r=length(q.xz)/(.065+.42*h);
          density+=(1.-smoothstep(.0,1.,r))*smoothstep(0.,.07,h)*(1.-smoothstep(.6,1.,h));
        }
        gl_FragColor=vec4(1.,.56,.19,.035*density);
      }`
  });
}

export function decorate({cityGroup,interiorGroup,tablePositions,seats,ground,road,floor,car,waiter}) {
  const box=new T.BoxGeometry(), ball=new T.SphereGeometry(.5,12,8);
  const rod=new T.CylinderGeometry(.5,.5,1,10);
  const shade=new T.CylinderGeometry(.25,.5,1,12);
  const crown=new T.IcosahedronGeometry(.5,0);
  const patch=new T.PlaneGeometry();
  const halo=document.createElement('canvas');
  halo.width=halo.height=96;
  const brush=halo.getContext('2d');
  const radial=brush.createRadialGradient(48,48,0,48,48,48);
  radial.addColorStop(0,'#fff');
  radial.addColorStop(.52,'#ffffff85');
  radial.addColorStop(1,'#ffffff00');
  brush.fillStyle=radial;
  brush.fillRect(0,0,96,96);
  const fade=new T.CanvasTexture(halo);
  const contact=new T.MeshBasicMaterial({map:fade,color:0x24121a,transparent:true,opacity:.72,depthWrite:false});
  const pool=new T.MeshBasicMaterial({map:fade,color:0xffb75a,transparent:true,opacity:.38,depthWrite:false,blending:T.AdditiveBlending});
  const mat=(color,metalness=0,roughness=.7)=>new T.MeshStandardMaterial({color,metalness,roughness});
  const brass=mat(0xe5aa55,.77,.24), dark=mat(0x163335,.35,.35);
  const trim=mat(0xf6dbac), glass=mat(0x355971,.64,.16), clay=mat(0xc95a35);
  const wood=surface(0x9c4e2b,'wood',1,2), velvet=mat(0x148477);
  const lamp=new T.MeshStandardMaterial({color:0xffc273,emissive:0xffa64e,emissiveIntensity:4.7});
  const lit=new T.MeshStandardMaterial({color:0xffd38f,emissive:0xffa347,emissiveIntensity:1.65});
  const beam=shafts();
  const street=batch(cityGroup), hall=batch(interiorGroup);
  const out=street.add, room=hall.add;
  for(const [obj,m] of [[ground,surface(0x688452,'grass',42,88)],[road,surface(0x414354,'road',3,105)],[floor,surface(0xb68e73,'tile',17,14)]]){
    obj.material.dispose();
    obj.material=m;
    obj.receiveShadow=true;
  }
  for(let i=0;i<18;i++){
    const sign=i%2?1:-1, x=sign*18, z=-210+i*14, h=7+i%3*4;
    out(box,trim,x,h,z,9.6,.36,9.6);
    out(box,clay,x,h+.35,z,9.2,.4,9.2);
    for(let level=1.65;level<h;level+=3.45){
      for(const k of [-2.8,0,2.8]){
        const pane=(i+level+k)%4<1.6 ? lit:glass;
        out(box,pane,sign*13.43,level,z+k,.15,1.85,1.68);
        out(box,pane,x+k,level,z+4.53,1.68,1.85,.15);
        out(box,dark,sign*13.3,level,z+k,.16,1.88,.07);
        out(box,dark,x+k,level,z+4.65,.07,1.88,.16);
      }
      out(box,trim,sign*13.2,level+1.17,z,.9,.18,9.35);
      out(box,trim,x,level+1.17,z+4.8,9.35,.18,.9);
    }
    for(let k=-4;k<=4;k++) out(box,k%2?clay:trim,sign*12.75,2.94,z+k,1.8,.16,1,0,0,sign*.28);
  }
  for(let z=-210;z<=48;z+=6) out(box,trim,0,.033,z,.13,.014,2.45);
  const leaves=[mat(0x146054),mat(0x498642),mat(0x91ab43)];
  const paving=surface(0xad9580,'tile',2,112);
  for(const side of [-1,1]){
    out(box,paving,side*7.41,.007,-110,2.8,.009,420);
    for(let z=-195;z<55;z+=2){
      out(box, z%4===-1 || z%4===3 ? dark : trim,side*6.04,.065,z,.18,.13,1.99);
      if(side>0 && Math.abs(z+120)<8) continue;
      for(let i=0;i<4;i++){
        const x=side*(9.48+.36*i), h=.55+.32*Math.sin(z*i+side);
        out(crown,leaves[(i+Math.abs(z))%3],x,h*.55,z+.5*i,1.5,h*1.7,1.65);
      }
      out(patch,contact,side*10,.02,z,4,3,1,-Math.PI/2);
    }
  }
  const frond=new T.SphereGeometry(.5,10,6);
  const pos=frond.attributes.position;
  for(let i=0;i<pos.count;i++) pos.setY(i,pos.getY(i)-3.4*pos.getZ(i)**2);
  frond.computeVertexNormals();
  const time={value:0};
  for(const m of leaves) m.onBeforeCompile=shader=>{
    shader.uniforms.clockTime=time;
    shader.vertexShader='uniform float clockTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n transformed.y += .11*sin(clockTime*1.45+instanceMatrix[3].z+position.z*3.);');
  };
  for(const side of [-1,1]){
    for(let z=-185;z<50;z+=17){
      if(side>0 && Math.abs(z+120)<9) continue;
      const x=side*8.2, h=6.3+Math.sin(z)*.85;
      out(shade,wood,x,h/2,z,.54,h,.54);
      for(let i=0;i<11;i++){
        const a=i*2.4, r=i<7?1.15:.75;
        out(frond,leaves[i%3],x+r*Math.sin(a),h+(i<7?0:.6),z+r*Math.cos(a),.85,.36,r*2.4,i<7?.19:-.7,a);
      }
      for(let k=0;k<3;k++) out(ball,clay,x+.22*Math.sin(k*2),h-.28,z+.22*Math.cos(k*2),.32,.42,.32);
    }
    for(let z=-150;z<40;z+=18){
      if(side>0 && Math.abs(z+120)<5) continue;
      const x=side*6.6;
      out(rod,dark,x,2.6,z,.13,5.2,.13);
      out(box,dark,x-side*.57,5.12,z,1.3,.11,.12);
      out(shade,brass,x-side*1.15,4.93,z,.68,.34,.68);
      out(ball,lamp,x-side*1.15,4.73,z,.39,.41,.39);
      out(box,beam,x-side*1.15,2.34,z,4.5,4.7,4.5);
      out(patch,pool,x-side*1.15,.039,z,5,5,1,-Math.PI/2);
    }
  }
  for(const z of [-6,-42,-78,-114]){
    for(let i=-12;i<=12;i++){
      const y=4.98+.001*i*i;
      out(box,dark,i*.55,y,z,.57,.028,.028,0,0,i*.0036);
      if(i%2===0) out(ball,lamp,i*.55,y-.12,z,.145,.19,.145);
    }
  }
  // Restaurant frontage and brass-edged entrance.
  for(const side of [-1,1]){
    out(box,glass,7.9,1.64,-120+side*3.7,.25,2.75,3.6);
    for(let i=0;i<5;i++) out(box,brass,7.71,1.62,-120+side*(1.8+i*.92),.14,3.24,.095);
  }
  out(box,dark,7.72,1.46,-120,.1,2.9,2.86);
  out(box,lit,7.68,3.32,-120,.45,.11,11.8);
  out(box,brass,7.7,5.94,-120,.6,.25,12.2);

  for(const [x,z] of tablePositions){
    room(patch,contact,x,.01,z,5.3,4,1,-Math.PI/2);
    room(patch,pool,x,.81,z,2.55,1.78,1,-Math.PI/2);
    room(box,wood,x,.74,z,2.65,.12,1.85);
    room(box,brass,x,.655,z,2.64,.05,1.84);
    for(const dx of [-1.1,1.1]) for(const dz of [-.72,.72]) room(box,dark,x+dx,.32,z+dz,.105,.64,.105);
    room(rod,brass,x,4.85,z,.045,2.3,.045);
    room(shade,brass,x,3.72,z,1.05,.48,1.05);
    room(ball,lamp,x,3.45,z,.52,.56,.52);
    room(box,beam,x,2.08,z,3.5,2.77,3.5);
    room(rod,brass,x,3.46,z,1.09,.04,1.09);
  }
  for(const {x,z,tx,tz} of seats){
    const a=Math.atan2(tx-x,tz-z);
    room(patch,contact,x,.012,z,1.55,1.4,1,-Math.PI/2);
    room(box,velvet,x,.44,z,.67,.14,.58,0,a);
    room(box,wood,x,.34,z,.65,.08,.57,0,a);
    room(box,velvet,x-.29*Math.sin(a),.78,z-.29*Math.cos(a),.65,.61,.1,0,a);
    room(box,brass,x-.29*Math.sin(a),1.09,z-.29*Math.cos(a),.66,.045,.115,0,a);
    for(const dx of [-.255,.255]) for(const dz of [-.22,.22])
      room(box,dark,x+dx*Math.cos(a)+dz*Math.sin(a),.16,z+dz*Math.cos(a)-dx*Math.sin(a),.065,.32,.065);
  }
  for(let x=-12;x<=12;x+=3){
    room(box,velvet,x,2.1,-10.91,2.45,2.3,.1);
    room(rod,velvet,x,3.24,-10.91,2.45,.11,2.45,Math.PI/2);
    for(let n=0;n<16;n++){
      const a=n*Math.PI/16;
      room(box,brass,x+1.25*Math.cos(a),3.24+1.25*Math.sin(a),-10.79,.085,.28,.07,0,0,a);
    }
    for(const side of [-1,1]) room(box,brass,x+side*1.25,2,-10.79,.08,2.55,.08);
    room(box,lit,x,2.65,-10.79,.52,.52,.09,0,0,.785);
    room(box,brass,x,2.65,-10.72,.38,.38,.08);
  }
  for(const side of [-1,1]){
    for(let z=-10;z<11;z+=2){
      room(box,wood,side*12.88,2.55,z,.19,5.1,.22);
      room(box,lit,side*12.73,3.25,z,.18,1.25,.1);
    }
    room(box,brass,side*12.79,1,0,.2,.11,22);
  }
  for(let x=-12;x<=12;x+=2) room(box,wood,x,5.88,0,.32,.22,22);
  room(box,lit,0,5.19,-10.78,26,.12,.15);
  room(box,wood,-8,1.14,8.5,4.2,.1,1.5);
  for(let i=-10;i<=10;i++) room(box,brass,-8+i*.19,.55,7.78,.05,1.08,.06);
  street.finish();
  hall.finish();
  const wheels=car.children.filter(m=>m.geometry?.type==='CylinderGeometry');
  const auto=batch(car);
  for(const side of [-1,1]){
    auto.add(box,glass,side*.88,1.15,-.2,.04,.43,1.84);
    auto.add(box,brass,side*.91,1.16,-.19,.045,.49,.055);
    auto.add(box,dark,side*1.04,1.02,.66,.28,.14,.2);
    auto.add(box,brass,0,.37,side*2.06,1.88,.055,.08);
  }
  auto.add(patch,contact,0,.044,0,3.5,6.3,1,-Math.PI/2);
  for(const side of [-1,1]){
    auto.add(box,dark,side*1.01,.34,0,.06,.105,1.78);
    for(const z of [-.73,.34]) auto.add(box,brass,side*1.016,.795,z,.04,.047,.22);
    for(const z of [-1.25,1.25]){
      auto.add(rod,dark,side*1.119,.36,z,.3,.04,.3,0,0,Math.PI/2);
      auto.add(rod,brass,side*1.149,.36,z,.12,.045,.12,0,0,Math.PI/2);
    }
  }
  auto.add(box,dark,0,.56,-2.063,.8,.24,.05);
  auto.add(box,trim,0,.56,-2.099,.55,.14,.022);
  auto.add(box,dark,0,.56,2.063,.83,.29,.05);
  for(let i=-3;i<=3;i++) auto.add(box,brass,i*.105,.56,2.1,.032,.25,.02);
  auto.finish();
  car.rotation.y=Math.PI;
  let previous=car.position.z;
  return seconds=>{
    time.value=seconds;
    const distance=car.position.z-previous;
    previous=car.position.z;
    for(const wheel of wheels) wheel.rotation.x-=distance/.36;
    lamp.emissiveIntensity=4.65+.18*Math.sin(seconds*2.1);
    if(interiorGroup.visible){
      const arms=waiter.userData;
      arms.leftArm.rotation.x=arms.rightArm.rotation.x=arms.plates.visible?-1.08:0;
    }
  };
}

export function disposeWorld(world){
  const resources=new Set();
  for(const root of [world.cityGroup,world.interiorGroup]) root.traverse(obj=>{
    if(obj.isInstancedMesh) obj.dispose();
    if(obj.geometry) resources.add(obj.geometry);
    if(obj.material){
      resources.add(obj.material);
      for(const m of Object.values(obj.material)) if(m?.isTexture) resources.add(m);
    }
  });
  for(const item of resources) item.dispose();
}
