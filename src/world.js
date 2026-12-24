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
  ctx.fillText(text, 256, 80);
  return new THREE.CanvasTexture(canvas);
}

function createDetailedCar() {
  const car = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, metalness: 0.5, roughness: 0.3 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e272e, metalness: 0.8, roughness: 0.1 });

  // Lower chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.65, 4.1), bodyMat);
  chassis.position.y = 0.58;
  chassis.castShadow = true;
  car.add(chassis);

  // Cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.58, 2.1), bodyMat);
  cabin.position.set(0, 1.15, -0.2);
  cabin.castShadow = true;
  car.add(cabin);

  // Windshield & Rear glass
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.45, 2.15), glassMat);
  windshield.position.set(0, 1.13, -0.2);
  car.add(windshield);

  // Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 0.7 });

  [[-0.98, 1.25], [0.98, 1.25], [-0.98, -1.25], [0.98, -1.25]].forEach(([wx, wz]) => {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, 0.36, wz);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.26, 12).rotateZ(Math.PI / 2), rimMat);
    rim.position.copy(w.position);
    car.add(w, rim);
  });

  // Headlights & Taillights
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff5cc });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xe84118 });
  [-0.65, 0.65].forEach((lx) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.16, 0.05), headMat);
    hl.position.set(lx, 0.62, 2.06);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.16, 0.05), tailMat);
    tl.position.set(lx, 0.62, -2.06);
    car.add(hl, tl);
  });

  return car;
}

function createTree(x, z) {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.25, 2.4, 8),
    new THREE.MeshStandardMaterial({ color: 0x5c3a21 })
  );
  trunk.position.y = 1.2;
  const leaves = new THREE.Mesh(
    new THREE.DodecahedronGeometry(1.4, 1),
    new THREE.MeshStandardMaterial({ color: 0x2d6a4f })
  );
  leaves.position.y = 3.0;
  leaves.castShadow = true;
  tree.add(trunk, leaves);
  tree.position.set(x, 0, z);
  return tree;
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

  // Hill Landmark (Kodikuthi Hill with flag for Perinthalmanna)
  if (isPmn) {
    const kodikuthi = new THREE.Group();
    const mountain = new THREE.Mesh(
      new THREE.ConeGeometry(28, 24, 18),
      new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.9 })
    );
    mountain.position.y = 12;
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.25, 9, 8),
      new THREE.MeshStandardMaterial({ color: 0xecf0f1 })
    );
    pole.position.y = 28;
    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(5.5, 2.8, 0.15),
      new THREE.MeshStandardMaterial({ color: 0xe74c3c })
    );
    flag.position.set(2.8, 30.8, 0);
    kodikuthi.add(mountain, pole, flag);
    kodikuthi.position.set(52, 0, -45); // Visible from center, far out of reach
    cityGroup.add(kodikuthi);
  } else {
    const hill = new THREE.Mesh(
      new THREE.ConeGeometry(28, 16, 16),
      new THREE.MeshStandardMaterial({ color: 0x386641 })
    );
    hill.position.set(36, 7, -15);
    cityGroup.add(hill);
  }

  // Trees & City Buildings along the full road (NO Mandi shop buildings in hub)
  for (let z = -220; z <= 50; z += 14) {
    cityGroup.add(createTree(-9, z));
    cityGroup.add(createTree(9, z + 5));
  }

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
    const table = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.8, 1.8),
      new THREE.MeshStandardMaterial({ color: 0x8c5230 })
    );
    table.position.set(tx, 0.4, tz);
    interiorGroup.add(table);
    interiorColliders.push({ x: tx, z: tz, hw: 1.5, hd: 1.1 });

    [[-1.0, -1.3], [1.0, -1.3], [-1.0, 1.3], [1.0, 1.3], [1.8, 0]].forEach(([ox, oz]) => {
      const chair = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.5, 0.55),
        new THREE.MeshStandardMaterial({ color: 0x1e272e })
      );
      chair.position.set(tx + ox, 0.25, tz + oz);
      interiorGroup.add(chair);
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

  scene.add(cityGroup);
  scene.add(interiorGroup);

  return { cityGroup, interiorGroup, car, seats, tablePositions, waiter, cityColliders, interiorColliders };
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
