import * as T from 'three';
let weave;
const mats=new Map();
export function fabric(color){
  if(!weave){
    const c=document.createElement('canvas');c.width=c.height=128;
    const ctx=c.getContext('2d');ctx.fillStyle='#aaa';ctx.fillRect(0,0,128,128);
    for(let i=0;i<128;i+=2){ctx.fillStyle=i%4?'#777':'#ddd';ctx.fillRect(i,0,1,128);ctx.fillRect(0,i,128,1);}
    weave=new T.CanvasTexture(c);weave.wrapS=weave.wrapT=T.RepeatWrapping;weave.repeat.set(3,3);
  }
  if(!mats.has(color)) mats.set(color,new T.MeshPhysicalMaterial({color,roughness:.85,bumpMap:weave,bumpScale:.002,sheen:.5,sheenColor:new T.Color(color)}));
  return mats.get(color);
}
const sphere=new T.SphereGeometry(1,20,16), box=new T.BoxGeometry(1,1,1);
export function detail(group,head,torso,leftArm,rightArm,outfit,female,skin,hair){
  const metal=new T.MeshStandardMaterial({color:0xdab66d,metalness:.8,roughness:.23});
  const white=new T.MeshStandardMaterial({color:0xd8d8d2,roughness:.4});
  const iris=new T.MeshStandardMaterial({color:0x241b13,roughness:.24});
  function mesh(parent,geo,mat,pos,scale,rot=0){
    const m=new T.Mesh(geo,mat);m.position.set(...pos);m.scale.set(...scale);m.rotation.z=rot;m.castShadow=true;parent.add(m);return m;
  }
  // Upper eyelids, iris highlights, cheekbones, nose bridge and lips.
  for(const side of [-1,1]){
    mesh(head,sphere,skin,[side*.055,.03,.139],[.042,.027,.022]);
    mesh(head,sphere,white,[side*.055,.022,.157],[.028,.012,.009]);
    mesh(head,sphere,iris,[side*.055,.022,.165],[.011,.011,.005]);
    mesh(head,sphere,white,[side*.052,.026,.17],[.003,.003,.002]);
    mesh(head,sphere,hair,[side*.055,.055,.145],[.037,.006,.008],side*-.08);
    mesh(head,sphere,skin,[side*.076,-.03,.113],[.046,.042,.031]);
    if(female) mesh(head,sphere,metal,[side*.157,-.045,.01],[.012,.024,.012]);
  }
  mesh(head,sphere,skin,[0,.004,.151],[.019,.048,.022]);
  mesh(head,sphere,skin,[0,-.025,.17],[.024,.017,.022]);
  const lip=new T.MeshStandardMaterial({color:skin.color.clone().multiplyScalar(.62),roughness:.5});
  mesh(head,sphere,lip,[0,-.071,.137],[.033,.007,.011]);
  mesh(head,sphere,skin,[0,-.112,.102],[.051,.026,.035]);
  const jacket=fabric(outfit==='suit'?0x293440:outfit==='jersey'?0x193e55:0xe5d6be);
  const cuff=outfit==='suit'?fabric(0xe5dfcc):torso;
  for(const side of [-1,1]){
    const arm=side<0?leftArm:rightArm;
    mesh(arm,box,cuff,[0,-.4,.003],[.108,.055,.111]);
    if(['suit','casual','trousers'].includes(outfit)){
      mesh(group,box,cuff,[side*.067,1.27,.11],[.075,.12,.025],side*.6);
    }
    if(outfit==='suit'){
      mesh(group,box,jacket,[side*.105,1.12,.132],[.08,.25,.028],side*-.28);
      mesh(group,box,jacket,[side*.128,.9,.136],[.07,.025,.024]);
    }
    if(outfit==='jersey'){
      mesh(arm,box,white,[side*.049,-.21,.004],[.018,.35,.09]);
    }
  }
  if(outfit==='suit'){
    mesh(group,box,fabric(0x994c36),[0,1.12,.153],[.045,.25,.016]);
    mesh(group,box,metal,[0,.99,.17],[.056,.012,.01]);
  }
  if(outfit==='kurti'||outfit==='pardha'||female&&outfit==='casual'){
    const cloth=outfit==='kurti'?fabric(0x146d70):torso;
    mesh(group,new T.CylinderGeometry(.17,.255,.57,32),cloth,[0,.65,0],[1,1,.73]);
    mesh(group,new T.TorusGeometry(.245,.012,6,32),metal,[0,.37,0],[1,.73,1]).rotation.x=Math.PI/2;
  }
  if(outfit==='kurti'){
    mesh(group,box,fabric(0xdca064),[-.14,1.05,.13],[.105,.5,.035],-.12);
    mesh(group,box,fabric(0xdca064),[.11,.87,.14],[.08,.62,.03],.08);
  }
  if(outfit==='pardha'){
    const hood=mesh(head,new T.SphereGeometry(.18,24,20,Math.PI*.43,Math.PI*1.14),torso,[0,0,-.035],[1.1,1.32,1]);
    mesh(group,box,torso,[0,1.22,-.12],[.36,.24,.12]);
  }
  // Repeated fasteners are drawn as instances within each animated character.
  const buttons=new T.InstancedMesh(sphere,metal,4), dummy=new T.Object3D();
  for(let i=0;i<4;i++){
    dummy.position.set(outfit==='suit'?.07:0,1.21-i*.105,.151);
    dummy.scale.set(.009,.009,.005);dummy.updateMatrix();buttons.setMatrixAt(i,dummy.matrix);
  }
  if(outfit!=='jersey')group.add(buttons);
  for(const arm of [leftArm,rightArm]) {
    mesh(arm,sphere,skin,[.023,-.47,.014],[.037,.069,.025]);
  }
}

