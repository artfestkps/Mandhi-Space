import { decorate } from './decor.js';
import * as THREE from 'three';
import { createAvatar } from './avatars.js';

function makeGreenHighwayBoard(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0b6623';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 80, 460);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function curvedPanel(w,h,d,r) {
  const geometry=new THREE.BoxGeometry(w,h,d,12,8,16);
  const {position,normal}=geometry.attributes;
  const limit=new THREE.Vector3(w/2-r,h/2-r,d/2-r);
  const p=new THREE.Vector3(), q=new THREE.Vector3();
  for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(position,i);
    q.copy(p).clamp(limit.clone().negate(),limit);
    p.sub(q).normalize();
    normal.setXYZ(i,p.x,p.y,p.z);
    q.addScaledVector(p,r);
    position.setXYZ(i,q.x,q.y,q.z);
  }
  return geometry;
}

function createDetailedCar() {
  const car = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x126472, metalness: 0.65, roughness: 0.21 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x537589, metalness: 0.8, roughness: 0.1 });

  // Lower chassis
  const chassis = new THREE.Mesh(curvedPanel(2.0, 0.65, 4.1,.18), bodyMat);
  chassis.position.y = 0.58;
  chassis.castShadow = true;
  car.add(chassis);

  // Cabin
  const cabin = new THREE.Mesh(curvedPanel(1.75, 0.67, 2.1,.19), bodyMat);
  cabin.position.set(0, 1.15, -0.2);
  cabin.castShadow = true;
  car.add(cabin);

  // Windshield & Rear glass
  const windshield = new THREE.Mesh(curvedPanel(1.77, 0.47, 2.19,.12), glassMat);
  windshield.position.set(0, 1.13, -0.2);
  car.add(windshield);

  // Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 0.7, roughness: .21 });

  [[-0.98, 1.25], [0.98, 1.25], [-0.98, -1.25], [0.98, -1.25]].forEach(([wx, wz]) => {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, 0.36, wz);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.26, 12).rotateZ(Math.PI / 2), rimMat);
    rim.position.copy(w.position);
    car.add(w, rim);
  });

  // Headlights & Taillights
  const headMat = new THREE.MeshStandardMaterial({ emissive: 0xffdc91, emissiveIntensity: 6 });
  const tailMat = new THREE.MeshStandardMaterial({ emissive: 0xff1505, emissiveIntensity: 3, color:0x930000 });
  [-0.65, 0.65].forEach((lx) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.16, 0.05), headMat);
    hl.position.set(lx, 0.62, 2.06);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.16, 0.05), tailMat);
    tl.position.set(lx, 0.62, -2.06);
    car.add(hl, tl);
  });

  return car;
}

export function buildCherpulasseryWorld(scene, cityConfig = null) {
  const isPmn = cityConfig?.id === 'perinthalmanna';
  const townBoardText = cityConfig?.boardText || 'CHERPULASSERY';
  const shopBoardText = cityConfig?.openShop?.boardText || 'EMIRATES MANDHI';
  const cityGroup = new THREE.Group();
  const interiorGroup = new THREE.Group();
  interiorGroup.visible = false;

  // Lush Green Ground (extended for 5s car drive)
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 420),
    new THREE.MeshStandardMaterial({ color: 0x4f772d })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = -110;
  ground.receiveShadow = true;
  cityGroup.add(ground);

  // Asphalt Road + White Edge Lines
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 420),
    new THREE.MeshStandardMaterial({ color: 0x2b2d42 })
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.02, -110);
  road.receiveShadow = true;
  cityGroup.add(road);

  [-5.6, 5.6].forEach((lx) => {
    const line = new THREE.Mesh(
      new THREE.PlaneGeometry(0.22, 420),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    line.rotation.x = -Math.PI / 2;
    line.position.set(lx, 0.03, -110);
    cityGroup.add(line);
  });

  // Green Highway Signboard (CHERPULASSERY or PERINTHALMANNA)
  const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 5), new THREE.MeshStandardMaterial({ color: 0xaaaaaa }));
  postL.position.set(-4.5, 2.5, -22);
  const postR = postL.clone();
  postR.position.x = 4.5;
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(10, 2.6, 0.25),
    new THREE.MeshStandardMaterial({ map: makeGreenHighwayBoard(townBoardText) })
  );
  board.position.set(0, 4.6, -22);
  cityGroup.add(postL, postR, board);

  // City-specific landmarks are stylized interpretations, outside the playable road.
  const landmark = new THREE.Group();
  landmark.name = isPmn ? 'kodikuthimala' : 'cherpulassery-heritage';
  if (isPmn) {
    const green = new THREE.MeshStandardMaterial({ color: 0x467c49, roughness: .95 });
    for (const [x,z,r,h] of [[0,0,25,16],[-18,3,18,12],[17,5,20,13]]) {
      const hill = new THREE.Mesh(new THREE.SphereGeometry(1,32,16),green);
      hill.scale.set(r,h,r*.72);
      hill.position.set(x,0,z);
      landmark.add(hill);
    }
    const path = new THREE.Mesh(new THREE.BoxGeometry(3,.16,27), new THREE.MeshStandardMaterial({color:0xc6b18a}));
    path.position.set(0,13,3); path.rotation.x=-.35; landmark.add(path);
    const towerMat = new THREE.MeshStandardMaterial({color:0xe0c391});
    for (const x of [-1.6,1.6]) for (const z of [-1.6,1.6]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(.32,6,.32),towerMat);
      pillar.position.set(x,18,z); landmark.add(pillar);
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.5,1.5,4),new THREE.MeshStandardMaterial({color:0x8d4937}));
    roof.position.set(0,21.7,0); roof.rotation.y=Math.PI/4; landmark.add(roof);
    landmark.position.set(48,0,-34);
  } else {
    // An arts pavilion evokes Cherpulassery's local performance traditions.
    const ivory = new THREE.MeshStandardMaterial({color:0xf1d7a8,roughness:.85});
    const wood = new THREE.MeshStandardMaterial({color:0x6f3828,roughness:.7});
    const tile = new THREE.MeshStandardMaterial({color:0xb65139,roughness:.75});
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(19,1,12),wood);
    plinth.position.y=.5; landmark.add(plinth);
    for(const x of [-8,-4,0,4,8]) for(const z of [-4.5,4.5]) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(.35,.42,6,12),ivory);
      pillar.position.set(x,4,z); landmark.add(pillar);
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(12,4,4),tile);
    roof.rotation.y=Math.PI/4; roof.scale.z=.68; roof.position.y=9; landmark.add(roof);
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(19.5,.28,12.5),wood);
    fascia.position.y=7; landmark.add(fascia);
    const stage = new THREE.Mesh(new THREE.BoxGeometry(11,.5,5),ivory);
    stage.position.set(0,1.25,0); landmark.add(stage);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(8,1.2,.16),
      new THREE.MeshStandardMaterial({map:makeGreenHighwayBoard('ARTS PAVILION')}));
    sign.position.set(0,5.6,5); landmark.add(sign);
    landmark.position.set(32,0,-17);
  }
  cityGroup.add(landmark);

  const cityColliders = [];
  const bColors = [0xeae2b7, 0xd6ccc2, 0x8ecae6, 0xcbd5e1];
  for (let i = 0; i < 18; i++) {
    const h = 7 + (i % 3) * 4;
    const bx = i % 2 === 0 ? -18 : 18;
    const bz = -210 + i * 14;
    const b = new THREE.Mesh(
      new THREE.BoxGeometry(9, h, 9),
      new THREE.MeshStandardMaterial({ color: bColors[i % bColors.length] })
    );
    b.position.set(bx, h / 2, bz);
    b.castShadow = true;
    cityGroup.add(b);
    cityColliders.push({ x: bx, z: bz, hw: 4.8, hd: 4.8 });
  }

  // Detailed Car parked on the road
  const car = createDetailedCar();
  car.position.set(-3.2, 0, -4);
  cityGroup.add(car);
  cityColliders.push({ x: -3.2, z: -4, hw: 1.3, hd: 2.3, isCar: true });

  // Emaarat Yemeni Mandi Exterior (at arrival point z = -120, away from hub)
  const shopExt = new THREE.Mesh(
    new THREE.BoxGeometry(12, 6, 12),
    new THREE.MeshStandardMaterial({ color: 0x5c2c16 })
  );
  shopExt.position.set(14, 3, -120);
  cityGroup.add(shopExt);

  const shopBoard = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 2.2, 10),
    new THREE.MeshStandardMaterial({ map: makeGreenHighwayBoard(shopBoardText) })
  );
  shopBoard.position.set(7.9, 4.8, -120);
  cityGroup.add(shopBoard);

  // Open Entrance Doorway
  const doorFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 3.2, 3.2),
    new THREE.MeshStandardMaterial({ color: 0xf6d365 })
  );
  doorFrame.position.set(7.95, 1.6, -120);
  cityGroup.add(doorFrame);

  // --- EMAARAT INTERIOR (30 Seats: 6 tables x 5 seats) ---
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 22),
    new THREE.MeshStandardMaterial({ color: 0x3d2817 })
  );
  floor.rotation.x = -Math.PI / 2;
  interiorGroup.add(floor);

  // Shop Walls & Visible Front Exit Door
  const shopWallMat = new THREE.MeshStandardMaterial({ color: 0x2c1810, side: THREE.DoubleSide });
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(26, 6), shopWallMat);
  backWall.position.set(0, 3, -11);
  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(22, 6), shopWallMat);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.position.set(-13, 3, 0);
  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(22, 6), shopWallMat);
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.position.set(13, 3, 0);

  // Front wall with doorway gap in the center (x = -2 to +2)
  const frontLeft = new THREE.Mesh(new THREE.PlaneGeometry(11, 6), shopWallMat);
  frontLeft.position.set(-7.5, 3, 11);
  const frontRight = new THREE.Mesh(new THREE.PlaneGeometry(11, 6), shopWallMat);
  frontRight.position.set(7.5, 3, 11);

  const exitDoorFrame = new THREE.Mesh(
    new THREE.BoxGeometry(3.6, 3.4, 0.25),
    new THREE.MeshStandardMaterial({ color: 0xf6d365, emissive: 0x3a2505 })
  );
  exitDoorFrame.position.set(0, 1.7, 11);
  const exitDoorGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(3.0, 3.0),
    new THREE.MeshStandardMaterial({ color: 0x81ecec, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
  );
  exitDoorGlass.position.set(0, 1.6, 10.95);
  const exitSign = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.6, 0.15),
    new THREE.MeshStandardMaterial({ map: makeGreenHighwayBoard('EXIT DOOR') })
  );
  exitSign.position.set(0, 3.8, 10.85);

  interiorGroup.add(backWall, leftWall, rightWall, frontLeft, frontRight, exitDoorFrame, exitDoorGlass, exitSign);

  const counter = new THREE.Mesh(
    new THREE.BoxGeometry(4, 1.1, 1.4),
    new THREE.MeshStandardMaterial({ color: 0xd35400 })
  );
  counter.position.set(-8, 0.55, 8.5);
  interiorGroup.add(counter);

  // Enclosed Washroom with Taps/Pipes & Sign
  const washGroup = new THREE.Group();
  const washWallMat = new THREE.MeshStandardMaterial({ color: 0x3b2416 });
  const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.2, 4.2), washWallMat);
  sideWall.position.set(6.2, 1.6, 8.2);
  const washSign = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 0.65, 0.15),
    new THREE.MeshStandardMaterial({ map: makeGreenHighwayBoard('WASHROOM') })
  );
  washSign.position.set(8.5, 3.0, 6.2);
  washGroup.add(sideWall, washSign);

  const washSink = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 1.0, 1.1),
    new THREE.MeshStandardMaterial({ color: 0xecf0f1 })
  );
  washSink.position.set(8.5, 0.5, 8.5);
  const washMirror = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 1.2, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x74b9ff, metalness: 0.8, roughness: 0.1 })
  );
  washMirror.position.set(8.5, 1.7, 9.0);
  washGroup.add(washSink, washMirror);

  // Taps / Pipes
  const tapMat = new THREE.MeshStandardMaterial({ color: 0xbdc3c7, metalness: 0.85, roughness: 0.2 });
  [7.6, 8.5, 9.4].forEach((tx) => {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.35, 10), tapMat);
    pipe.position.set(tx, 1.15, 8.85);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 10), tapMat);
    spout.rotation.x = Math.PI / 2;
    spout.position.set(tx, 1.3, 8.75);
    washGroup.add(pipe, spout);
  });
  interiorGroup.add(washGroup);

  const interiorColliders = [
    { x: -8, z: 8.5, hw: 2.2, hd: 0.9 },
    { x: 8.5, z: 8.5, hw: 1.8, hd: 0.8 },
    { x: 6.2, z: 8.2, hw: 0.3, hd: 2.2 }
  ];
  const seats = [];
  const tablePositions = [[-6, -5], [0, -5], [6, -5], [-6, 2], [0, 2], [6, 2]];
  tablePositions.forEach(([tx, tz], tIdx) => {
    interiorColliders.push({ x: tx, z: tz, hw: 1.5, hd: 1.1 });

    [[-1.0, -1.3], [1.0, -1.3], [-1.0, 1.3], [1.0, 1.3], [1.8, 0]].forEach(([ox, oz]) => {
      seats.push({ x: tx + ox, z: tz + oz, tx, tz, tableId: tIdx, occupied: false });
    });
  });

  const waiter = createAvatar({ gender: 'male', outfit: 'casual', isWaiter: true });
  waiter.position.set(0, 0, -8.5);
  // Stack of plates in waiter's hands
  const waiterPlates = new THREE.Group();
  const plateStackMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
  for (let i = 0; i < 4; i++) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.03, 16), plateStackMat);
    p.position.set(0, i * 0.035, 0);
    waiterPlates.add(p);
  }
  waiterPlates.position.set(0, 1.0, 0.34);
  waiterPlates.visible = false;
  waiter.add(waiterPlates);
  waiter.userData.plates = waiterPlates;
  interiorGroup.add(waiter);

  // Payment Counter Sign
  const paySign = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.55, 0.15),
    new THREE.MeshStandardMaterial({ map: makeGreenHighwayBoard('PAY HERE') })
  );
  paySign.position.set(-8, 1.9, 8.5);
  interiorGroup.add(paySign);

  // Female Cashier behind the Payment Desk
  const cashier = createAvatar({ nickname: 'Cashier', gender: 'female', outfit: 'kurti' });
  cashier.position.set(-8, 0, 9.7);
  cashier.rotation.y = Math.PI;
  interiorGroup.add(cashier);

  const tick = decorate({ cityGroup, interiorGroup, tablePositions, seats, ground, road, floor, car, waiter });
  scene.add(cityGroup);
  scene.add(interiorGroup);

  return { tick, cityGroup, interiorGroup, car, seats, tablePositions, waiter, cityColliders, interiorColliders };
}

export function createMandiVessel() {
  const vessel = new THREE.Group();
  const plate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.52, 0.08, 20),
    new THREE.MeshStandardMaterial({ color: 0xdcdde1, metalness: 0.8, roughness: 0.2 })
  );
  const food = new THREE.Group();
  const rice = new THREE.Mesh(
    new THREE.SphereGeometry(0.5, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
    new THREE.MeshStandardMaterial({ color: 0xf6c90e, roughness: 0.9 })
  );
  rice.scale.y = 0.35;
  rice.position.y = 0.04;
  food.add(rice);

  // Chicken pieces on top
  const meatMat = new THREE.MeshStandardMaterial({ color: 0x9c4221, roughness: 0.7 });
  [[-0.18, 0.05], [0.18, -0.05], [0, -0.18]].forEach(([mx, mz]) => {
    const piece = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), meatMat);
    piece.scale.set(1.2, 0.7, 0.9);
    piece.position.set(mx, 0.2, mz);
    food.add(piece);
  });
  vessel.add(plate, food);
  vessel.userData.food = food;
  return vessel;
}

export function createIndividualPlate() {
  const group = new THREE.Group();
  const plate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.19, 0.03, 18),
    new THREE.MeshStandardMaterial({ color: 0xf5f6fa, roughness: 0.35 })
  );
  const food = new THREE.Group();
  const rice = new THREE.Mesh(
    new THREE.SphereGeometry(0.17, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
    new THREE.MeshStandardMaterial({ color: 0xf6c90e, roughness: 0.9 })
  );
  rice.scale.y = 0.35;
  rice.position.y = 0.015;
  const meat = new THREE.Mesh(
    new THREE.SphereGeometry(0.065, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0x9c4221, roughness: 0.7 })
  );
  meat.scale.set(1.2, 0.7, 0.9);
  meat.position.set(0.02, 0.075, 0);
  food.add(rice, meat);
  food.visible = false;
  group.add(plate, food);
  group.userData.food = food;
  return group;
}
