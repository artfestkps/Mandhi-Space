import * as THREE from 'three';

// Forty plots per district bound draw calls and avoid rendering an endless city.
export function shopWorld(canvas, onEnter) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#a9d5d2');
  scene.fog = new THREE.Fog('#a9d5d2', 150, 420);
  const camera = new THREE.PerspectiveCamera(48, 1, .1, 600);
  scene.add(new THREE.HemisphereLight(0xe8ffff, 0x6c7250, 2.5));
  const sun = new THREE.DirectionalLight(0xffe2a7, 3); sun.position.set(-50, 90, 40); scene.add(sun);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -.0005; sun.shadow.normalBias = .04;
  Object.assign(sun.shadow.camera, { left: -150, right: 150, top: 150, bottom: -150, far: 300 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(550, 400), new THREE.MeshStandardMaterial({ color: '#658c69', roughness: .95 }));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);
  ground.receiveShadow = true;
  let district = new THREE.Group(); scene.add(district);
  let targets = [], radius = 145, yaw = .28, pitch = .65, focus = new THREE.Vector3(0, 0, 30), interior = false;
  const box = new THREE.BoxGeometry(1, 1, 1);
  function block(parent, size, position, color, metalness = 0) {
    const mesh = new THREE.Mesh(box, new THREE.MeshStandardMaterial({ color, roughness: metalness ? .28 : .78, metalness }));
    mesh.scale.set(...size); mesh.position.set(...position); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
  }
  function sign(parent, text, position, width = 16) {
    const c = document.createElement('canvas'); c.width = 768; c.height = 128;
    const ctx = c.getContext('2d'); ctx.fillStyle = '#123d32'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = '#f4ca78'; ctx.lineWidth = 6; ctx.strokeRect(4, 4, 760, 120);
    ctx.fillStyle = '#fff0c7'; ctx.font = 'bold 42px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(text, 384, 80, 730);
    const texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, width / 6), new THREE.MeshStandardMaterial({ map: texture, roughness: .55 }));
    mesh.position.set(...position); parent.add(mesh);
  }
  function clear() {
    scene.remove(district);
    district.traverse(o => { if (o.isMesh) { if (o.geometry !== box) o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); } });
    district = new THREE.Group(); scene.add(district); targets = [];
  }
  function show(shops) {
    clear(); interior = false;
    const positions = shops.map(shop => { const local = (shop.slot - 1) % 40; return { x: (local % 10 - 4.5) * 24, z: Math.floor(local / 10) * 24 }; });
    const minX = Math.min(...positions.map(p => p.x), positions[0]?.x ?? 0), maxX = Math.max(...positions.map(p => p.x), positions[0]?.x ?? 0);
    const minZ = Math.min(...positions.map(p => p.z), positions[0]?.z ?? 0), maxZ = Math.max(...positions.map(p => p.z), positions[0]?.z ?? 0);
    const centerX = (minX + maxX) / 2;
    radius = Math.max(48, (maxX - minX) * .8 + (maxZ - minZ) * .7);
    focus.set(centerX - (innerWidth > 650 ? 9 : 0), 2, (minZ + maxZ) / 2);
    sign(district, 'MANDHI SPACE', [centerX, 11, -17], 23);
    for (const x of [-10, 10]) block(district, [.4, 10, .4], [centerX + x, 5, -17], '#5c7367', .4);
    for (let row = 0; row < 4; row++) block(district, [260, .06, 7], [0, .04, row * 24 + 12], '#5e6966');
    for (const shop of shops) {
      const local = (shop.slot - 1) % 40;
      const x = (local % 10 - 4.5) * 24, z = Math.floor(local / 10) * 24;
      const group = new THREE.Group(); group.position.set(x, 0, z); district.add(group);
      block(group, [21, .2, 20], [0, .1, 1], '#d6c5a5');
      const body = block(group, [18, 7, 14], [0, 3.5, 0], ['#d5b898', '#adc2a4', '#c8b8aa'][shop.slot % 3]);
      body.userData.shop = shop; targets.push(body);
      block(group, [19, .6, 16], [0, 7.2, 0], '#245846');
      block(group, [16, 2, .3], [0, 4.2, 7.2], '#31595d', .45);
      block(group, [3, 4.5, .3], [0, 2.25, 7.4], '#153b32');
      block(group, [19, .3, 3], [0, 5.4, 8.3], '#c7994d', .3);
      sign(group, shop.name, [0, 6.35, 7.45]);
      sign(group, `Plot ${shop.slot}`, [0, 1, 9], 4);
      for (const side of [-1, 1]) {
        block(group, [1.3, .8, 1.3], [side * 8.8, .6, 8.6], '#805b3d');
        const shrub = new THREE.Mesh(new THREE.SphereGeometry(.9, 10, 8), new THREE.MeshStandardMaterial({ color: '#477c46', roughness: .95 }));
        shrub.position.set(side * 8.8, 1.5, 8.6); group.add(shrub);
      }
    }
  }
  function enter(shop) {
    clear(); interior = true; radius = 26; yaw = .3; pitch = .36; focus.set(0, 2, 0);
    block(district, [24, .3, 22], [0, 0, 0], '#c3a376');
    block(district, [24, 9, .4], [0, 4.5, -11], '#184f42');
    block(district, [.4, 9, 22], [-12, 4.5, 0], '#d3bc93');
    sign(district, shop.name, [0, 6, -10.7], 19);
    for (const x of [-6, 6]) for (const z of [-4, 5]) {
      block(district, [6, .35, 4], [x, 2.5, z], '#985e36');
      for (const dx of [-2, 2]) for (const dz of [-1.3, 1.3]) block(district, [.25, 2.5, .25], [x + dx, 1.25, z + dz], '#7d623a');
      for (const dz of [-3, 3]) {
        block(district, [2, .3, 2], [x, 1.4, z + dz], '#28644b');
        block(district, [2, 2, .25], [x, 2.3, z + dz + Math.sign(dz)], '#28644b');
      }
    }
  }
  function serve() {
    const meal = new THREE.Group(); district.add(meal); meal.position.set(6, 2.8, 5);
    const platter = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.6, .12, 32), new THREE.MeshStandardMaterial({ color: '#c7d4ce', roughness: .2, metalness: .8 }));
    meal.add(platter);
    const rice = new THREE.InstancedMesh(new THREE.SphereGeometry(.07, 5, 4), new THREE.MeshStandardMaterial({ color: '#f5d28b', roughness: .9 }), 220);
    const transform = new THREE.Object3D();
    for (let i = 0; i < 220; i++) {
      const angle = i * 2.39996, radius = 1.4 * Math.sqrt(i / 220);
      transform.position.set(Math.cos(angle) * radius, .1 + .3 * (1 - radius / 1.4), Math.sin(angle) * radius);
      transform.scale.set(.6, .6, 1.6); transform.rotation.y = angle; transform.updateMatrix(); rice.setMatrixAt(i, transform.matrix);
    }
    meal.add(rice);
    const chicken = new THREE.Mesh(new THREE.SphereGeometry(.5, 16, 12), new THREE.MeshStandardMaterial({ color: '#ac5826', roughness: .6 }));
    chicken.scale.set(1, .6, 1.5); chicken.position.y = .6; meal.add(chicken);
    focus.set(6, 2.5, 5); radius = 20;
    meal.scale.setScalar(.01);
    const start = performance.now();
    function animate(now) { if (!meal.parent) return; const progress = Math.min(1, (now - start) / 650); meal.scale.setScalar(Math.max(.01, 1 - Math.pow(1 - progress, 3))); if (progress < 1) requestAnimationFrame(animate); }
    requestAnimationFrame(animate);
  }
  let down;
  canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, moved: false }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (!down) return; const dx = e.clientX - down.x, dy = e.clientY - down.y; if (Math.abs(dx) + Math.abs(dy) > 3) down.moved = true; yaw -= dx * .006; pitch = Math.max(.15, Math.min(1.3, pitch + dy * .004)); down.x = e.clientX; down.y = e.clientY; });
  canvas.addEventListener('pointerup', e => {
    if (down && !down.moved && !interior) {
      const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera);
      const hit = ray.intersectObjects(targets)[0]; if (hit) onEnter(hit.object.userData.shop.id);
    }
    down = null;
  });
  canvas.addEventListener('pointercancel', () => { down = null; });
  canvas.addEventListener('wheel', e => { e.preventDefault(); radius = Math.max(interior ? 15 : 45, Math.min(230, radius + e.deltaY * .08)); }, { passive: false });
  function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
  addEventListener('resize', resize); resize();
  renderer.setAnimationLoop(() => {
    if (document.hidden) return;
    camera.position.set(focus.x + Math.sin(yaw) * Math.cos(pitch) * radius, focus.y + Math.sin(pitch) * radius, focus.z + Math.cos(yaw) * Math.cos(pitch) * radius);
    camera.lookAt(focus); renderer.render(scene, camera);
  });
  show([]);
  return { show, enter, serve };
}
