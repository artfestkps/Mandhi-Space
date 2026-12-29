import * as THREE from 'three';

export const SKIN_TONES = [0xf5cba7, 0xe0ac69, 0xc68642, 0x8d5524, 0x5c3818];

export const HAIR_STYLES = [
  { id: 'short', label: 'Short' },
  { id: 'side', label: 'Side Part' },
  { id: 'curly', label: 'Curly' }
];

export const OUTFIT_OPTIONS = {
  male: [
    { id: 'casual', label: 'Pant & Shirt' },
    { id: 'suit', label: 'Coat & Suit' },
    { id: 'jersey', label: 'Jersey & Tracksuit' },
    { id: 'trousers', label: 'Trousers & Polo' },
    { id: 'usthad', label: 'Usthad (Dhoti + Cap)' }
  ],
  female: [
    { id: 'kurti', label: 'Salwar / Kurti' },
    { id: 'casual', label: 'Casual Dress' },
    { id: 'pardha', label: 'Pardha (Open Face)' },
    { id: 'suit', label: 'Coat & Suit' }
  ]
};

const OUTFIT_COLORS = {
  usthad: { top: 0xffffff, bottom: 0xf4f4f4, hat: 0xffffff },
  suit: { top: 0x2c3e50, bottom: 0x1a252f },
  jersey: { top: 0xe74c3c, bottom: 0x2c3e50 },
  trousers: { top: 0x0984e3, bottom: 0x2d3436 },
  casual: { top: 0xf5f6fa, bottom: 0x2980b9 },
  pardha: { top: 0x2c2c34, bottom: 0x1e1e24 },
  kurti: { top: 0x8e44ad, bottom: 0xf5f6fa }
};

export function createAvatar({
  nickname = '',
  gender = 'male',
  outfit = 'casual',
  skinTone = 0xe0ac69,
  hairStyle = 'short',
  isWaiter = false
}) {
  const group = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: skinTone, roughness: 0.55 });

  let colors = OUTFIT_COLORS[outfit] || OUTFIT_COLORS.casual;
  if (isWaiter) colors = { top: 0xc0392b, bottom: 0x2c3e50 };

  // Head + Clear Face
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.56;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 24, 24), skinMat);
  head.scale.set(0.92, 1.08, 0.94);
  head.castShadow = true;
  headGroup.add(head);

  // Eyes, Eyebrows, Nose, Mouth
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
  [-0.06, 0.06].forEach((ex) => {
    const eyeW = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), whiteMat);
    eyeW.position.set(ex, 0.02, 0.155);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), pupilMat);
    pupil.position.set(ex, 0.02, 0.174);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.01, 0.01), pupilMat);
    brow.position.set(ex, 0.055, 0.165);
    headGroup.add(eyeW, pupil, brow);
  });

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.05, 8), skinMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, -0.01, 0.178);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.01), new THREE.MeshBasicMaterial({ color: 0x993333 }));
  mouth.position.set(0, -0.065, 0.165);
  headGroup.add(nose, mouth);

  // Hair (never blocks face)
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x241711, roughness: 0.8 });
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.19, 20, 20, 0, Math.PI * 2, 0, Math.PI * 0.52),
    hairMat
  );
  hair.position.set(0, 0.03, -0.01);
  if (hairStyle === 'curly') hair.scale.set(1.08, 1.12, 1.08);
  if (hairStyle === 'side') hair.rotation.z = 0.14;
  headGroup.add(hair);
  const tuftGeo = new THREE.SphereGeometry(.059,10,7);
  for (let i=-2;i<=2;i++) {
    const tuft = new THREE.Mesh(tuftGeo,hairMat);
    tuft.position.set(i*.058,.173-.011*i*i,.063);
    tuft.scale.set(1.18,hairStyle==='curly'?1.1:.72,1.42);
    if (!colors.hat) headGroup.add(tuft);
  }
  for (const side of [-1,1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(.037,10,8),skinMat);
    ear.position.set(side*.165,-.012,0);
    ear.scale.y=1.34;
    headGroup.add(ear);
  }

  if (gender === 'female') {
    const backHair = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.28, 14), hairMat);
    backHair.position.set(0, -0.08, -0.08);
    headGroup.add(backHair);
  }

  if (colors.hat) {
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.16, 0.09, 18),
      new THREE.MeshStandardMaterial({ color: colors.hat })
    );
    cap.position.y = 0.18;
    headGroup.add(cap);
  }
  group.add(headGroup);

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.12, 12), skinMat);
  neck.position.y = 1.35;
  group.add(neck);

  // Smooth Rounded Torso (Cylinder instead of Box)
  const torsoMat = new THREE.MeshStandardMaterial({ color: colors.top, roughness: 0.65 });
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.16, 0.56, 18), torsoMat);
  torso.scale.set(1.15, 1, 0.72);
  torso.position.y = 1.03;
  torso.castShadow = true;
  group.add(torso);

  if (isWaiter) {
    const badge = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.06, 0.02),
      new THREE.MeshStandardMaterial({ color: 0xf6d365 })
    );
    badge.position.set(0, 1.12, 0.14);
    group.add(badge);
  }

  // Smooth Capsule Arms
  const armGeo = new THREE.CapsuleGeometry(0.052, 0.4, 8, 12);
  armGeo.translate(0, -0.22, 0);
  const leftArm = new THREE.Mesh(armGeo, torsoMat);
  leftArm.position.set(-0.25, 1.25, 0);
  const rightArm = new THREE.Mesh(armGeo, torsoMat);
  rightArm.position.set(0.25, 1.25, 0);
  group.add(leftArm, rightArm);

  // Smooth Capsule Legs / Dhoti / Abaya
  const legMat = new THREE.MeshStandardMaterial({ color: colors.bottom, roughness: 0.7 });
  let leftLeg, rightLeg;
  if (outfit === 'usthad' || outfit === 'pardha') {
    const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.23, 0.74, 18), legMat);
    robe.position.y = 0.37;
    robe.castShadow = true;
    group.add(robe);
  } else {
    const legGeo = new THREE.CapsuleGeometry(0.068, 0.56, 8, 12);
    legGeo.translate(0, -0.34, 0);
    leftLeg = new THREE.Mesh(legGeo, legMat);
    leftLeg.position.set(-0.1, 0.74, 0);
    leftLeg.castShadow = true;
    rightLeg = new THREE.Mesh(legGeo, legMat);
    rightLeg.position.set(0.1, 0.74, 0);
    rightLeg.castShadow = true;
    group.add(leftLeg, rightLeg);
  }

  for (const limb of [leftArm,rightArm]) {
    const hand = new THREE.Mesh(new THREE.SphereGeometry(.061,10,8),skinMat);
    hand.position.y = -.47;
    limb.add(hand);
  }
  if (leftLeg) for (const leg of [leftLeg,rightLeg]) {
    const shoe = new THREE.Mesh(new THREE.SphereGeometry(.095,12,8),new THREE.MeshStandardMaterial({color:0x242437}));
    shoe.position.set(0,-.67,.045);
    shoe.scale.set(.92,.77,1.52);
    leg.add(shoe);
  }
  if (nickname) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(16, 42, 32, 0.78)';
    ctx.fillRect(16, 12, 224, 40);
    ctx.fillStyle = '#f6d365';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(nickname.slice(0, 14), 128, 32);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas) }));
    sprite.position.y = 2.08;
    sprite.scale.set(1.2, 0.3, 1);
    group.add(sprite);
  }

  const shade = new THREE.Mesh(new THREE.CircleGeometry(.39,20),
    new THREE.MeshBasicMaterial({color:0x241724,transparent:true,opacity:.25,depthWrite:false}));
  shade.rotation.x=-Math.PI/2;
  shade.scale.y=.65;
  shade.position.y=.045;
  group.add(shade);
  group.userData = { headGroup, leftArm, rightArm, leftLeg, rightLeg };
  return group;
}
