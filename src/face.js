import * as T from 'three';

// Shared topology and maps for every character, avoiding per-avatar GPU allocations.
let geometry, maps;
export function faceGeometry(){
  if(geometry)return geometry;
  geometry=new T.SphereGeometry(1,64,48);
  const p=geometry.attributes.position;
  for(let i=0;i<p.count;i++){
    let x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const front=Math.max(0,Math.min(1,(z-.15)*4));
    const jaw=1-.29*Math.max(0,-y)**1.3;
    let X=x*.157*jaw, Y=y*.205, Z=z*.151;
    const g=(cx,cy,sx,sy)=>Math.exp(-(((X-cx)/sx)**2)-(((Y-cy)/sy)**2));
    Z+=front*(.036*g(0,-.012,.027,.073)+.018*g(0,-.046,.032,.022)
      -.019*(g(.055,.026,.037,.026)+g(-.055,.026,.037,.026))
      +.009*(g(.083,-.035,.036,.037)+g(-.083,-.035,.036,.037))
      +.010*g(0,-.125,.06,.035));
    p.setXYZ(i,X,Y,Z);
  }
  geometry.computeVertexNormals();
  geometry.setAttribute('uv2',geometry.attributes.uv.clone());
  return geometry;
}
export function skinMaterial(color){
  if(!maps){
    const c=document.createElement('canvas');c.width=c.height=256;
    const x=c.getContext('2d');x.fillStyle='#bcbcbc';x.fillRect(0,0,256,256);
    let seed=7123;
    for(let i=0;i<16000;i++){seed=(1664525*seed+1013904223)>>>0;const a=seed%256;seed=(1664525*seed+1013904223)>>>0;x.fillStyle=i%2?'#ffffff18':'#00000012';x.fillRect(a,seed%256,1,1);}
    const rough=new T.CanvasTexture(c);
    const aoCanvas=document.createElement('canvas');aoCanvas.width=aoCanvas.height=256;
    const a=aoCanvas.getContext('2d');a.fillStyle='white';a.fillRect(0,0,256,256);
    a.fillStyle='#c9c9c9';
    for(const u of [112,144]){a.beginPath();a.ellipse(u,119,11,7,0,0,Math.PI*2);a.fill();}
    maps={rough,ao:new T.CanvasTexture(aoCanvas)};
  }
  return new T.MeshPhysicalMaterial({color,roughness:.84,roughnessMap:maps.rough,bumpMap:maps.rough,bumpScale:.0008,
    aoMap:maps.ao,aoMapIntensity:.35,sheen:.24,sheenColor:new T.Color(color),sheenRoughness:.85});
}

