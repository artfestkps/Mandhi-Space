import { lighting } from './lighting.js';
import { disposeWorld } from './decor.js';
import * as THREE from 'three';
import { createAvatar, OUTFIT_OPTIONS, SKIN_TONES, HAIR_STYLES } from './avatars.js';
import { buildCherpulasseryWorld, createMandiVessel, createIndividualPlate } from './world.js';
import { CITIES } from './menuData.js';

// A separate district keeps the existing restaurant multiplayer rooms intact.
for (const parent of [document.getElementById('city-select-screen')?.querySelector('.where-card'), document.getElementById('city-modal')?.querySelector('.where-card')]) {
  if (!parent) continue;
  const link = document.createElement('a');
  link.href = '/shops'; link.className = 'primary-btn'; link.textContent = 'Mandhi Space — Player shops';
  link.style.cssText = 'display:block;text-align:center;margin:12px 0;padding:12px'; parent.append(link);
}
const shopLink = document.createElement('a');
shopLink.href = '/shops'; shopLink.textContent = '🏪 Player shops';
shopLink.style.cssText = 'position:fixed;left:12px;top:60px;z-index:30;background:#153e30;color:#ffe3a0;padding:8px 12px;border-radius:20px;font:600 13px sans-serif;text-decoration:none';
document.body.append(shopLink);

// --- Active City & Invite State ---
const urlParams = new URLSearchParams(window.location.search);
const inviteRoomParam = urlParams.get('room');
const inviteCityParam = urlParams.get('city');
const inviteGroupParam = urlParams.get('group');
const hasInvite = Boolean(inviteRoomParam || inviteGroupParam);

function detectCityFromInvite() {
  if (inviteCityParam && CITIES[inviteCityParam]) return inviteCityParam;
  if (inviteRoomParam?.startsWith('perinthalmanna')) return 'perinthalmanna';
  if (inviteRoomParam?.startsWith('cherpulassery')) return 'cherpulassery';
  return null;
}

const invitedCity = detectCityFromInvite();
const savedCityId = localStorage.getItem('mandi_city');
let selectedCityId = invitedCity || ((savedCityId && CITIES[savedCityId]) ? savedCityId : 'perinthalmanna');
let currentCity = CITIES[selectedCityId];
let isDisconnectedFromGroup = false;
let roomId = `${selectedCityId}-public`;
let groupId = inviteGroupParam || (inviteRoomParam && !inviteRoomParam.endsWith('-public') ? inviteRoomParam : null);

// --- DOM ---
const container = document.getElementById('game-container');
const previewContainer = document.getElementById('preview-container');
const loginScreen = document.getElementById('login-screen');
const entryGuestBtn = document.getElementById('entry-guest-btn');
const entryEmail = document.getElementById('entry-email');
const entryPassword = document.getElementById('entry-password');
const entryError = document.getElementById('entry-error');
const entryLoginBtn = document.getElementById('entry-login-btn');
const entryRegisterBtn = document.getElementById('entry-register-btn');
const soundBtn = document.getElementById('sound-btn');
const onboarding = document.getElementById('onboarding-screen');
const hud = document.getElementById('hud');
const skinSwatches = document.getElementById('skin-swatches');
const hairStylesDiv = document.getElementById('hair-styles');
const outfitPills = document.getElementById('outfit-pills');
const startBtn = document.getElementById('start-game-btn');
const micBtn = document.getElementById('mic-btn');
const inviteBtn = document.getElementById('invite-btn');
const enterCarBtn = document.getElementById('enter-car-btn');
const settingsBtn = document.getElementById('settings-btn');
const userLabelBadge = document.getElementById('user-label-badge');
const settingsModal = document.getElementById('settings-modal');
const closeSettingsBtn = document.getElementById('close-settings-btn');
const settingsAccountLabel = document.getElementById('settings-account-label');
const settingsChangeCharBtn = document.getElementById('settings-change-char-btn');
const settingsChangeLoginBtn = document.getElementById('settings-change-login-btn');
const settingsHistoryBtn = document.getElementById('settings-history-btn');
const settingsClearDataBtn = document.getElementById('settings-clear-data-btn');
const historyModal = document.getElementById('history-modal');
const closeHistoryBtn = document.getElementById('close-history-btn');
const totalSpentLabel = document.getElementById('total-spent-label');
const coinHistoryList = document.getElementById('coin-history-list');
const accountModal = document.getElementById('account-modal');
const closeAccountBtn = document.getElementById('close-account-btn');
const accountStatusText = document.getElementById('account-status-text');
const authFormArea = document.getElementById('auth-form-area');
const accountSignedInArea = document.getElementById('account-signed-in-area');
const authEmail = document.getElementById('auth-email');
const authPassword = document.getElementById('auth-password');
const authError = document.getElementById('auth-error');
const loginBtn = document.getElementById('login-btn');
const registerBtn = document.getElementById('register-btn');
const logoutBtn = document.getElementById('logout-btn');
const closeCustomizerBtn = document.getElementById('close-customizer-btn');
const whereModal = document.getElementById('where-to-modal');
const destEmaarat = document.getElementById('dest-emaarat');
const closeWhereBtn = document.getElementById('close-where-btn');
const rideBanner = document.getElementById('car-ride-banner');
const rideCountdown = document.getElementById('ride-countdown');
const blinkOverlay = document.getElementById('blink-overlay');
const alarmOverlay = document.getElementById('alarm-overlay');
const statusBanner = document.getElementById('status-banner');
const grabChestBtn = document.getElementById('grab-chest-btn');
const openMenuBtn = document.getElementById('open-menu-btn');
const eatBtn = document.getElementById('eat-btn');
const balanceBadge = document.getElementById('balance-badge');
const menuModal = document.getElementById('menu-modal');
const menuCategories = document.getElementById('menu-categories');
const cartSummary = document.getElementById('cart-summary');
const cartTotalEl = document.getElementById('cart-total');
const cartItemsList = document.getElementById('cart-items-list');
const placeOrderBtn = document.getElementById('place-order-btn');
const closeMenuBtn = document.getElementById('close-menu-btn');
const paymentModal = document.getElementById('payment-modal');
const payBillAmount = document.getElementById('pay-bill-amount');
const splitPreview = document.getElementById('split-preview');
const paySplitBtn = document.getElementById('pay-split-btn');
const payAloneBtn = document.getElementById('pay-alone-btn');
const paySpinBtn = document.getElementById('pay-spin-btn');
const closePayBtn = document.getElementById('close-pay-btn');
const spinWheelArea = document.getElementById('spin-wheel-area');
const spinCanvas = document.getElementById('spin-canvas');
const spinResult = document.getElementById('spin-result');
const locationBadge = document.getElementById('location-badge');
const runBtn = document.getElementById('run-btn');
const jumpBtn = document.getElementById('jump-btn');
const contextBtn = document.getElementById('context-action-btn');

// --- Customizer State ---
const avatarConfig = {
  gender: 'male',
  skinTone: SKIN_TONES[1],
  hairStyle: 'short',
  outfit: 'casual'
};

// --- Live 3D Preview Renderer ---
const prevScene = new THREE.Scene();
prevScene.background = new THREE.Color(0x07120e);
const prevCam = new THREE.PerspectiveCamera(40, 1, 0.1, 20);
prevCam.position.set(0, 1.15, 3.1);
const prevRenderer = new THREE.WebGLRenderer({ antialias: true });
previewContainer.appendChild(prevRenderer.domElement);

prevScene.add(new THREE.AmbientLight(0xffffff, 0.8));
const prevLight = new THREE.DirectionalLight(0xffffff, 0.9);
prevLight.position.set(2, 4, 3);
prevScene.add(prevLight);

const pedestal = new THREE.Mesh(
  new THREE.CylinderGeometry(0.7, 0.75, 0.1, 24),
  new THREE.MeshStandardMaterial({ color: 0xa8e6cf })
);
prevScene.add(pedestal);

let previewMesh = null;
let previewRotY = 0;

function rebuildPreview() {
  if (previewMesh) prevScene.remove(previewMesh);
  previewMesh = createAvatar(avatarConfig);
  previewMesh.position.y = 0.05;
  previewMesh.rotation.y = previewRotY;
  prevScene.add(previewMesh);
}

function resizePreview() {
  const w = previewContainer.clientWidth || 220;
  const h = previewContainer.clientHeight || 280;
  prevCam.aspect = w / h;
  prevCam.updateProjectionMatrix();
  prevRenderer.setSize(w, h);
}
setTimeout(resizePreview, 50);

document.getElementById('rot-left-btn').onclick = () => { previewRotY -= 0.5; if (previewMesh) previewMesh.rotation.y = previewRotY; };
document.getElementById('rot-right-btn').onclick = () => { previewRotY += 0.5; if (previewMesh) previewMesh.rotation.y = previewRotY; };

// Populate Customizer UI
SKIN_TONES.forEach((hex, idx) => {
  const sw = document.createElement('div');
  sw.className = 'swatch' + (idx === 1 ? ' active' : '');
  sw.style.background = '#' + hex.toString(16).padStart(6, '0');
  sw.onclick = () => {
    document.querySelectorAll('.swatch').forEach((s) => s.classList.remove('active'));
    sw.classList.add('active');
    avatarConfig.skinTone = hex;
    rebuildPreview();
  };
  skinSwatches.appendChild(sw);
});

HAIR_STYLES.forEach((h, idx) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'pill-btn' + (idx === 0 ? ' active' : '');
  btn.textContent = h.label;
  btn.onclick = () => {
    document.querySelectorAll('#hair-styles .pill-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    avatarConfig.hairStyle = h.id;
    rebuildPreview();
  };
  hairStylesDiv.appendChild(btn);
});

function renderOutfits() {
  outfitPills.innerHTML = '';
  const list = OUTFIT_OPTIONS[avatarConfig.gender];
  avatarConfig.outfit = list[0].id;
  list.forEach((o, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pill-btn' + (idx === 0 ? ' active' : '');
    btn.textContent = o.label;
    btn.onclick = () => {
      document.querySelectorAll('#outfit-pills .pill-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      avatarConfig.outfit = o.id;
      rebuildPreview();
    };
    outfitPills.appendChild(btn);
  });
}

document.querySelectorAll('#gender-group .choice-btn').forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll('#gender-group .choice-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    avatarConfig.gender = btn.dataset.gender;
    renderOutfits();
    rebuildPreview();
  };
});

renderOutfits();
rebuildPreview();

// --- Main 3D World ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 35, 110);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 200);
const renderer = new THREE.WebGLRenderer({ antialias: false });
container.appendChild(renderer.domElement);
const effects = lighting(renderer,scene,camera);
camera.position.set(2,3,10);
camera.lookAt(-1,1,-5);

let world = buildCherpulasseryWorld(scene, currentCity);

function rebuildCityWorld(cityId) {
  if (!CITIES[cityId]) return;
  selectedCityId = cityId;
  currentCity = CITIES[cityId];
  localStorage.setItem('mandi_city', cityId);
  if (world) {
    disposeWorld(world);
    scene.remove(world.cityGroup);
    scene.remove(world.interiorGroup);
  }
  world = buildCherpulasseryWorld(scene, currentCity);
  locationBadge.textContent = `📍 ${currentCity.name}`;
  renderMenu();
  renderWhereToModal();
}

// --- Player & Controls State ---
let playerMesh = null;
let inShop = false;
let atShopOutside = false;
let isSeated = false;
let balance = 10000;
let currentTableId = null;
let lastTableDinerCount = 1;
let unpaidBill = 0;
let payingUserId = null;
let payingUserName = null;
let tableOrderStatus = 'idle'; // idle | cooking | served | paid
let cart = [];
let cookingInterval = null;
let eatInterval = null;
let hangoutInterval = null;
let waiterTarget = null;
const WAITER_HOME = { x: 0, z: -8.5 };
const tableVessels = new Map(); // tableId -> 3D vessel mesh
const seatPlates = new Map(); // seatIdx -> individual plate mesh
let myNickname = 'Guest';

function placePlateForSeat(seatIdx) {
  const s = world.seats[seatIdx];
  if (!s || seatPlates.has(seatIdx)) return;
  const p = createIndividualPlate();
  // Position plate on the table edge directly in front of this seat
  const dx = s.x - s.tx;
  const dz = s.z - s.tz;
  const px = s.tx + dx * 0.58;
  const pz = s.tz + dz * 0.58;
  p.position.set(px, 0.82, pz);
  world.interiorGroup.add(p);
  seatPlates.set(seatIdx, p);
}

function removePlateForSeat(seatIdx) {
  const p = seatPlates.get(seatIdx);
  if (p) {
    world.interiorGroup.remove(p);
    seatPlates.delete(seatIdx);
  }
}

function clearTableIfEmpty(tableId) {
  const anyOccupied = world.seats.some((s) => s.tableId === tableId && s.occupied);
  if (!anyOccupied) {
    const v = tableVessels.get(tableId);
    if (v) {
      world.interiorGroup.remove(v);
      tableVessels.delete(tableId);
    }
  }
}

function removeAllTablePlates(tableId) {
  world.seats.forEach((s, idx) => {
    if (s.tableId === tableId) removePlateForSeat(idx);
  });
}

function ensureTablePlates(tableId) {
  world.seats.forEach((s, idx) => {
    if (s.tableId === tableId && s.occupied) {
      placePlateForSeat(idx);
    }
  });
}

function setTablePlatesFoodVisible(tableId, visible) {
  world.seats.forEach((s, idx) => {
    if (s.tableId === tableId) {
      const p = seatPlates.get(idx);
      if (p && p.userData.food) p.userData.food.visible = visible;
    }
  });
}

function clearTableFood(tableId) {
  const v = tableVessels.get(tableId);
  if (v && v.userData.food) v.userData.food.visible = false;
  setTablePlatesFoodVisible(tableId, false);
}

function sendWaiterHome() {
  if (world.waiter.userData.plates) world.waiter.userData.plates.visible = false;
  waiterTarget = { ...WAITER_HOME };
}

function updateBalanceUI() {
  balanceBadge.textContent = `💰 ₹${balance.toLocaleString('en-IN')}`;
}

function showStatus(text, durationMs = 0) {
  statusBanner.textContent = text;
  statusBanner.classList.remove('hidden');
  if (durationMs > 0) {
    setTimeout(() => {
      if (statusBanner.textContent === text) statusBanner.classList.add('hidden');
    }, durationMs);
  }
}

function renderMenu() {
  const menuHeaderTitle = document.querySelector('#menu-modal .menu-header h3');
  const menuHeaderSub = document.querySelector('#menu-modal .menu-header .subtitle');
  if (menuHeaderTitle) menuHeaderTitle.textContent = `🍛 ${currentCity.openShop.name} — Menu`;
  if (menuHeaderSub) menuHeaderSub.textContent = `Unlimited Rice Available for Dine-In • ${currentCity.name}`;
  menuCategories.innerHTML = '';
  currentCity.menu.categories.forEach((cat) => {
    const sec = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'menu-cat-title';
    title.textContent = cat.name;
    sec.appendChild(title);

    cat.items.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'menu-item-row';
      const nameDiv = document.createElement('div');
      nameDiv.className = 'menu-item-name';
      nameDiv.textContent = item.name;
      const btns = document.createElement('div');
      btns.className = 'menu-price-btns';

      Object.entries(item.prices).forEach(([portion, price]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'add-item-btn';
        b.textContent = `${portion} ₹${price}`;
        b.onclick = () => {
          const label = `${item.name} (${portion})`;
          const existing = cart.find((c) => c.name === label);
          if (existing) existing.qty += 1;
          else cart.push({ name: label, price, qty: 1 });
          updateCartUI();
        };
        btns.appendChild(b);
      });
      row.append(nameDiv, btns);
      sec.appendChild(row);
    });
    menuCategories.appendChild(sec);
  });
}

function updateCartUI() {
  const totalCount = cart.reduce((s, it) => s + it.qty, 0);
  const total = cart.reduce((s, it) => s + it.price * it.qty, 0);
  cartSummary.textContent = `${totalCount} item${totalCount === 1 ? '' : 's'}`;
  cartTotalEl.textContent = `₹${total}`;
  cartItemsList.innerHTML = '';
  if (cart.length === 0) {
    cartItemsList.innerHTML = '<div class="cart-empty">Tap items to add them here</div>';
    return;
  }
  cart.forEach((it, idx) => {
    const row = document.createElement('div');
    row.className = 'cart-item-row';
    const info = document.createElement('div');
    info.className = 'cart-item-info';
    const name = document.createElement('span');
    name.className = 'cart-item-name';
    name.textContent = `${it.qty}× ${it.name}`;
    const price = document.createElement('span');
    price.className = 'cart-item-price';
    price.textContent = `₹${it.price * it.qty}`;
    info.append(name, price);

    const qtyControls = document.createElement('div');
    qtyControls.style.cssText = 'display:flex;gap:4px;align-items:center;flex-shrink:0;';
    const minus = document.createElement('button');
    minus.type = 'button';
    minus.className = 'cart-remove-btn';
    minus.textContent = '−';
    minus.onclick = () => {
      if (it.qty > 1) it.qty -= 1;
      else cart.splice(idx, 1);
      updateCartUI();
    };
    const plus = document.createElement('button');
    plus.type = 'button';
    plus.className = 'cart-remove-btn';
    plus.style.cssText = 'background:#145a32;border-color:#2ecc71;';
    plus.textContent = '+';
    plus.onclick = () => {
      it.qty += 1;
      updateCartUI();
    };
    qtyControls.append(minus, plus);
    row.append(info, qtyControls);
    cartItemsList.appendChild(row);
  });
}
renderMenu();

openMenuBtn.onclick = () => {
  menuModal.classList.remove('hidden');
  openMenuBtn.classList.add('hidden');
};
closeMenuBtn.onclick = () => {
  menuModal.classList.add('hidden');
  sendWaiterHome();
  if (isSeated && (tableOrderStatus === 'idle' || tableOrderStatus === 'paid')) {
    openMenuBtn.classList.remove('hidden');
  }
};
placeOrderBtn.onclick = () => {
  if (cart.length === 0) {
    showStatus('Please pick at least 1 item from the menu!', 2500);
    return;
  }
  const items = [...cart];
  menuModal.classList.add('hidden');
  openMenuBtn.classList.add('hidden');
  sendWaiterHome();
  socket?.emit('place-order', { tableId: currentTableId, items });
};

function onOrderCooking({ tableId, totalBill, waitSeconds }) {
  if (currentTableId !== null && tableId === currentTableId) {
    unpaidBill = totalBill;
    tableOrderStatus = 'cooking';
    let left = waitSeconds || 30;
    if (cookingInterval) clearInterval(cookingInterval);
    showStatus(`⏳ Food will be ready in ${left}s | Bill: ₹${totalBill}`);
    cookingInterval = setInterval(() => {
      left -= 1;
      if (left > 0) {
        showStatus(`⏳ Food will be ready in ${left}s | Bill: ₹${totalBill}`);
      } else {
        clearInterval(cookingInterval);
        cookingInterval = null;
      }
    }, 1000);
  }
}

function onFoodServed({ tableId, totalBill, count }) {
  if (tableId === currentTableId && cookingInterval) { clearInterval(cookingInterval); cookingInterval = null; }
  const tPos = world.tablePositions[tableId];
  const seatedCount = count ?? world.seats.filter((s) => s.tableId === tableId && s.occupied).length;
  if (tPos) {
    ensureTablePlates(tableId);
    waiterTarget = { x: tPos[0], z: tPos[1] - 1.6 };
    setTimeout(() => sendWaiterHome(), 2200);
    if (tableVessels.has(tableId)) {
      const old = tableVessels.get(tableId);
      if (old.userData.food) old.userData.food.visible = true;
    } else {
      const v = createMandiVessel();
      v.position.set(tPos[0], 0.82, tPos[1]);
      world.interiorGroup.add(v);
      tableVessels.set(tableId, v);
    }
  }
  if (tableId !== currentTableId) return;
  lastTableDinerCount = Math.max(1, seatedCount);
  unpaidBill = totalBill;
  tableOrderStatus = 'served';
  if (seatedCount >= 2) {
    showStatus(`🍛 ${currentCity.openShop.name} is served! Race to grab the Chest Piece!`);
    if (inShop && (currentTableId === tableId || currentTableId === null)) {
      grabChestBtn.classList.remove('hidden');
      eatBtn.classList.remove('hidden');
    }
  } else {
    showStatus(`🍛 ${currentCity.openShop.name} is served! Enjoy your meal.`);
    if (inShop && (currentTableId === tableId || currentTableId === null)) {
      grabChestBtn.classList.add('hidden');
      eatBtn.classList.remove('hidden');
    }
  }
}

grabChestBtn.onclick = () => {
  grabChestBtn.classList.add('hidden');
  if (socket) {
    socket.emit('grab-chest-piece', { tableId: currentTableId ?? 0 });
  } else {
    onChestPieceWon({ tableId: currentTableId ?? 0, winnerId: 'local', winnerName: myNickname });
  }
};

function playSingleBurstEffect(mesh) {
  if (!mesh) return;
  const burstGroup = new THREE.Group();
  const colors = [0xf6d365, 0xf39c12, 0xfff3b0, 0xe74c3c];
  const particles = [];
  for (let i = 0; i < 14; i++) {
    const p = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 8, 8),
      new THREE.MeshBasicMaterial({ color: colors[i % colors.length], transparent: true, opacity: 1 })
    );
    const angle = (i / 14) * Math.PI * 2;
    p.userData = {
      vx: Math.cos(angle) * 0.04,
      vy: 0.03 + Math.random() * 0.03,
      vz: Math.sin(angle) * 0.04
    };
    p.position.set(0, 2.0, 0);
    burstGroup.add(p);
    particles.push(p);
  }
  mesh.add(burstGroup);
  let frame = 0;
  const step = () => {
    frame += 1;
    particles.forEach((p) => {
      p.position.x += p.userData.vx;
      p.position.y += p.userData.vy;
      p.position.z += p.userData.vz;
      p.material.opacity = Math.max(0, 1 - frame / 38);
    });
    if (frame < 40) requestAnimationFrame(step);
    else mesh.remove(burstGroup);
  };
  step();
}

function attachChestPieceToHand(mesh) {
  if (!mesh || !mesh.userData.rightArm) return;
  const arm = mesh.userData.rightArm;
  if (arm.userData.chestPiece) arm.remove(arm.userData.chestPiece);
  const piece = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0x9c4221, roughness: 0.6 })
  );
  piece.scale.set(1.25, 0.72, 0.9);
  piece.position.set(0, -0.44, 0.08);
  arm.add(piece);
  arm.userData.chestPiece = piece;

  // Quick grab animation: reach forward to plate then lift up
  arm.rotation.x = -1.2;
  setTimeout(() => { arm.rotation.x = -1.8; }, 350);
  setTimeout(() => { arm.rotation.x = -0.7; }, 900);
}

function removeChestPieceFromHand(mesh) {
  const arm = mesh?.userData?.rightArm;
  if (arm && arm.userData.chestPiece) {
    arm.remove(arm.userData.chestPiece);
    arm.userData.chestPiece = null;
  }
}

function onChestPieceWon({ winnerId, winnerName }) {
  grabChestBtn.classList.add('hidden');
  showStatus(`🍗 ${winnerName} got the Chest Piece!`, 4500);
  let targetMesh = null;
  if (winnerId === 'local' || (socket && winnerId === socket.id)) {
    targetMesh = playerMesh;
  } else if (remotePlayers.has(winnerId)) {
    targetMesh = remotePlayers.get(winnerId).mesh;
  }
  if (targetMesh) {
    playSingleBurstEffect(targetMesh);
    attachChestPieceToHand(targetMesh);
  }
}

let isLeader = true;
const forceLandscapeBtn = document.getElementById('force-landscape-btn');
if (forceLandscapeBtn) {
  forceLandscapeBtn.onclick = async () => {
    try {
      await document.documentElement.requestFullscreen?.();
      await screen.orientation?.lock?.('landscape');
    } catch {}
  };
}

function playRemoteEatingAnimation(mesh) {
  if (!mesh?.userData?.rightArm) return;
  const arm = mesh.userData.rightArm;
  let ticks = 10;
  const iv = setInterval(() => {
    ticks -= 1;
    arm.rotation.x = ticks % 2 === 0 ? -1.4 : -0.6;
    if (ticks <= 0) {
      clearInterval(iv);
      arm.rotation.x = 0;
      removeChestPieceFromHand(mesh);
    }
  }, 1000);
}

function startGroupEating(tId) {
  eatBtn.classList.add('hidden');
  grabChestBtn.classList.add('hidden');
  ensureTablePlates(tId);
  setTablePlatesFoodVisible(tId, true); // Serve rice + piece to ALL friends' plates on table
  let sec = 10;
  const { rightArm } = playerMesh.userData;
  if (eatInterval) clearInterval(eatInterval);
  showStatus(`😋 Eating ${currentCity.openShop.name}... ${sec}s left`);
  eatInterval = setInterval(() => {
    sec -= 1;
    if (rightArm) rightArm.rotation.x = sec % 2 === 0 ? -1.4 : -0.6;
    if (sec > 0) {
      showStatus(`😋 Eating ${currentCity.openShop.name}... ${sec}s left`);
    } else {
      clearInterval(eatInterval);
      eatInterval = null;
      if (rightArm) rightArm.rotation.x = 0;
      removeChestPieceFromHand(playerMesh);
      clearTableFood(tId); // Clear rice & piece from center + all plates, leaving empty plates!
      startHangoutTimer();
    }
  }, 1000);
}

eatBtn.onclick = () => {
  const tId = currentTableId ?? 0;
  socket?.emit('player-eating', { tableId: tId });
};

function startHangoutTimer() {
  let left = 600; // 10 minutes
  if (hangoutInterval) clearInterval(hangoutInterval);
  showStatus(`✅ Finished eating! Chat for up to 10:00 — Pay at counter near door.`);
  hangoutInterval = setInterval(() => {
    left -= 1;
    const m = Math.floor(left / 60);
    const s = String(left % 60).padStart(2, '0');
    if (left <= 0) {
      clearInterval(hangoutInterval);
      hangoutInterval = null;
      if (unpaidBill > 0) showStatus('Hangout finished. Pay at the counter before leaving.');
    } else if (isSeated && tableOrderStatus === 'served') {
      showStatus(`💬 Hangout time: ${m}:${s} — Pay ₹${unpaidBill} at counter before leaving!`);
    }
  }, 1000);
}

// --- Payment Counter & Spin Wheel ---
function openPaymentModal() {
  if (payingUserId && socket && payingUserId !== socket.id) {
    showStatus(`💳 ${payingUserName} went to pay, please wait...`, 3000);
    return;
  }
  if (socket) socket.emit('start-paying', { tableId: currentTableId ?? 0 });
  payBillAmount.textContent = `₹${unpaidBill}`;
  const isGroup = lastTableDinerCount >= 2;
  paySplitBtn.classList.toggle('hidden', !isGroup);
  paySpinBtn.classList.toggle('hidden', !isGroup);
  splitPreview.textContent = '';
  if (isGroup) {
    splitPreview.textContent = `~₹${Math.ceil(unpaidBill / lastTableDinerCount)} each`;
  }
  spinWheelArea.classList.add('hidden');
  spinResult.textContent = '';
  paymentModal.classList.remove('hidden');
}

closePayBtn.onclick = () => {
  paymentModal.classList.add('hidden');
  if (socket) socket.emit('cancel-paying', { tableId: currentTableId ?? 0 });
};
function pay(mode) {
  if (!socket?.connected) return showStatus('Reconnecting…');
  paymentModal.classList.add('hidden');
  socket.emit('pay-bill', { tableId: currentTableId, mode });
}
paySplitBtn.onclick = () => pay('split');
payAloneBtn.onclick = () => pay('alone');
paySpinBtn.onclick = () => pay('spin');

function animateWheel(names, winnerIdx, bill) {
  const candidates = names.map(name => ({ name }));
  paymentModal.classList.remove('hidden');
  const buttons = [payAloneBtn, paySpinBtn, paySplitBtn];
  buttons.forEach(b => b.disabled = true);
  spinWheelArea.classList.remove('hidden');
  const ctx = spinCanvas.getContext('2d');
  const colors = ['#e67e22', '#2ecc71', '#3498db', '#9b59b6', '#e74c3c', '#f1c40f'];
  const slice = (Math.PI * 2) / candidates.length;
  const target = 10 * Math.PI - Math.PI / 2 - (winnerIdx + 0.5) * slice;
  const start = performance.now();

  const spinLoop = () => {
    const progress = Math.min(1, (performance.now() - start) / 2200);
    const angle = target * (1 - (1 - progress) ** 3);
    ctx.clearRect(0, 0, 220, 220);
    candidates.forEach((c, i) => {
      ctx.beginPath();
      ctx.moveTo(110, 110);
      ctx.arc(110, 110, 98, angle + i * slice, angle + (i + 1) * slice);
      ctx.fillStyle = colors[i % colors.length];
      ctx.fill();
      ctx.save();
      ctx.translate(110, 110);
      ctx.rotate(angle + (i + 0.5) * slice);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(c.name.slice(0, 9), 30, 5);
      ctx.restore();
    });
    // Pointer arrow at top
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(100, 4); ctx.lineTo(120, 4); ctx.lineTo(110, 22); ctx.fill();

    if (progress < 1) {
      requestAnimationFrame(spinLoop);
    } else {
      const chosen = candidates[winnerIdx];
      spinResult.textContent = `🎉 ${chosen.name} paid ₹${bill}!`;
      setTimeout(() => {
        paymentModal.classList.add('hidden');
        buttons.forEach(b => b.disabled = false);
      }, 1500);
    }
  };
  spinLoop();
}

// --- Dine-and-Dash Alarm & 2x Penalty ---
function playAlarmSiren() {
  if (!soundEnabled) return;
  try {
    const ctx = getAudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(680, ctx.currentTime);
    osc.frequency.setValueAtTime(920, ctx.currentTime + 0.25);
    osc.frequency.setValueAtTime(680, ctx.currentTime + 0.5);
    osc.frequency.setValueAtTime(920, ctx.currentTime + 0.75);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.4);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 1.5);
  } catch {}
}

// --- Milestone 4: Accounts & Order History ---
let authToken = localStorage.getItem('mandi_auth_token') || null;
let currentUser = null;

function renderHistory(history = []) {
  // History is now shown in Settings -> Coin & Spending History
  renderCoinHistory(history);
}

function applySignedInUser(user) {
  currentUser = user;
  socket?.emit('authenticate', { token: authToken });
  const isGuestUser = user.isGuest;
  balance = Number.isFinite(user.balance) ? user.balance : 10000;
  updateBalanceUI();
  accountBtn_label(isGuestUser ? 'Playing as Guest' : `Signed in as ${user.email}`);
  updateUserLabelBadge(user);
  accountStatusText.textContent = isGuestUser
    ? 'Playing as Guest — Sign in to switch accounts.'
    : `Signed in as ${user.email}`;
  authFormArea.classList.toggle('hidden', !isGuestUser);
  accountSignedInArea.classList.remove('hidden');
  logoutBtn.classList.toggle('hidden', isGuestUser);
  const nickInput = document.getElementById('nickname-input');
  if (nickInput && user.nickname && user.nickname !== 'Guest' && user.nickname !== 'Player') {
    nickInput.value = user.nickname;
  }
  renderHistory(user.history || []);
}

function openCustomizerScreen() {
  loginScreen.classList.add('hidden');
  const savedAvatar = localStorage.getItem('mandi_avatar_config');
  if (savedAvatar && !playerMesh) {
    try {
      const parsed = JSON.parse(savedAvatar);
      if (parsed.nickname) {
        const { nickname, ...look } = parsed;
        Object.assign(avatarConfig, look);
        document.getElementById('nickname-input').value = parsed.nickname;
        spawnLocalPlayer(parsed.nickname);
        return;
      }
    } catch {}
  }
  onboarding.classList.remove('hidden');
  setTimeout(resizePreview, 40);
}

async function handleGuestEntry() {
  entryError.classList.add('hidden');
  const existingGuestId = localStorage.getItem('mandi_guest_id') || '';
  const nickname = document.getElementById('nickname-input').value.trim() || 'Guest';
  try {
    const res = await fetch('/api/auth/guest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ guestId: existingGuestId, nickname })
    });
    const data = await res.json();
    if (!res.ok || !data.token) {
      entryError.textContent = data.error || 'Could not start guest account. Please try again.';
      entryError.classList.remove('hidden');
      return;
    }
    authToken = data.token;
    localStorage.setItem('mandi_auth_token', authToken);
    localStorage.setItem('mandi_guest_id', data.guestId);
    applySignedInUser(data.user);
  } catch {
    entryError.textContent = 'Network error. Please try again.';
    entryError.classList.remove('hidden');
    return;
  }
  openCustomizerScreen();
}

async function handleEntryAuth(endpoint) {
  entryError.classList.add('hidden');
  const email = entryEmail.value.trim();
  const password = entryPassword.value;
  const nickname = document.getElementById('nickname-input').value.trim() || 'Player';
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, nickname })
    });
    const data = await res.json();
    if (!res.ok) {
      entryError.textContent = data.error || 'Sign in failed.';
      entryError.classList.remove('hidden');
      return;
    }
    authToken = data.token;
    localStorage.setItem('mandi_auth_token', authToken);
    applySignedInUser(data.user);
    openCustomizerScreen();
  } catch {
    entryError.textContent = 'Network error. Please try again.';
    entryError.classList.remove('hidden');
  }
}

entryGuestBtn.onclick = handleGuestEntry;
entryLoginBtn.onclick = () => handleEntryAuth('/api/auth/login');
entryRegisterBtn.onclick = () => handleEntryAuth('/api/auth/register');
// Auto-restore saved account (Email OR Guest) without re-login!
if (authToken) {
  fetch('/api/auth/me', { headers: { Authorization: `Bearer ${authToken}` } })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (d?.user) {
        applySignedInUser(d.user);
        openCustomizerScreen();
      } else {
        authToken = null;
        localStorage.removeItem('mandi_auth_token');
        if (localStorage.getItem('mandi_guest_id')) handleGuestEntry();
      }
    })
    .catch(() => {});
} else if (localStorage.getItem('mandi_guest_id')) {
  handleGuestEntry();
}

function accountBtn_label(txt) {
  if (settingsAccountLabel) settingsAccountLabel.textContent = txt;
}

function updateUserLabelBadge(user) {
  if (!userLabelBadge) return;
  const isGuestUser = !user || user.isGuest;
  userLabelBadge.textContent = isGuestUser ? '👤 Guest' : `👤 ${user.nickname || user.email}`;
}

function renderCoinHistory(history = []) {
  if (!coinHistoryList || !totalSpentLabel) return;
  const totalSpent = history.reduce((sum, h) => sum + (Number(h.amount) || 0), 0);
  totalSpentLabel.textContent = `₹${totalSpent.toLocaleString('en-IN')}`;
  coinHistoryList.innerHTML = '';
  if (!history.length) {
    coinHistoryList.innerHTML = '<div class="cart-empty">No spending history yet</div>';
    return;
  }
  history.forEach((h) => {
    const row = document.createElement('div');
    row.className = 'history-row';
    const isPen = h.mode === 'penalty_2x';
    const details = document.createElement('div');
    const shop = document.createElement('strong');
    shop.textContent = h.shop;
    const date = document.createElement('div');
    date.style.cssText = 'font-size:10px;color:#95a5a6;';
    date.textContent = `${h.date} • ${isPen ? '2x Penalty' : h.mode}`;
    const amount = document.createElement('strong');
    amount.style.color = isPen ? '#ff7675' : '#2ecc71';
    amount.textContent = `-₹${h.amount}`;
    details.append(shop, date);
    row.append(details, amount);
    coinHistoryList.appendChild(row);
  });
}

settingsBtn.onclick = () => settingsModal.classList.remove('hidden');
closeSettingsBtn.onclick = () => settingsModal.classList.add('hidden');
settingsHistoryBtn.onclick = () => {
  settingsModal.classList.add('hidden');
  renderCoinHistory(currentUser?.history || []);
  historyModal.classList.remove('hidden');
};
if (settingsClearDataBtn) {
  settingsClearDataBtn.onclick = () => {
    const ok = window.confirm('Clear all saved data (Guest account, character, city & balance) and return to the login screen?');
    if (!ok) return;
    localStorage.clear();
    window.location.href = window.location.origin + window.location.pathname;
  };
}
closeHistoryBtn.onclick = () => historyModal.classList.add('hidden');
settingsChangeLoginBtn.onclick = () => {
  settingsModal.classList.add('hidden');
  authError.classList.add('hidden');
  accountModal.classList.remove('hidden');
};
settingsChangeCharBtn.onclick = () => {
  settingsModal.classList.add('hidden');
  hud.classList.add('hidden');
  if (closeCustomizerBtn) closeCustomizerBtn.classList.remove('hidden');
  startBtn.textContent = 'Save Character';
  onboarding.classList.remove('hidden');
  setTimeout(resizePreview, 40);
};
if (closeCustomizerBtn) {
  closeCustomizerBtn.onclick = () => {
    onboarding.classList.add('hidden');
    hud.classList.remove('hidden');
  };
}
closeAccountBtn.onclick = () => accountModal.classList.add('hidden');

async function handleAuth(endpoint) {
  authError.classList.add('hidden');
  const email = authEmail.value.trim();
  const password = authPassword.value;
  const nickname = document.getElementById('nickname-input').value.trim() || 'Player';
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, nickname })
    });
    const data = await res.json();
    if (!res.ok) {
      authError.textContent = data.error || 'Authentication failed.';
      authError.classList.remove('hidden');
      return;
    }
    authToken = data.token;
    localStorage.setItem('mandi_auth_token', authToken);
    location.reload();
  } catch {
    authError.textContent = 'Network error. Please try again.';
    authError.classList.remove('hidden');
  }
}

loginBtn.onclick = () => handleAuth('/api/auth/login');
registerBtn.onclick = () => handleAuth('/api/auth/register');
logoutBtn.onclick = async () => {
  try {
    const response = await fetch('/api/auth/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + authToken } });
    if (!response.ok) throw Error();
    localStorage.removeItem('mandi_auth_token');
    location.reload();
  } catch { showStatus('Could not sign out. Try again.', 3000); }
};

// --- Milestone 4: Friend-Only WebRTC Voice Chat (scoped to roomId) ---
let localAudioStream = null;
let micMuted = true;
const voicePeers = new Map(); // peerId -> { pc, audioEl }
const RTC_CONFIG = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

function closeVoicePeer(peerId) {
  const entry = voicePeers.get(peerId);
  if (entry) {
    try { entry.pc.close(); } catch {}
    if (entry.audioEl) entry.audioEl.remove();
    voicePeers.delete(peerId);
  }
}

function getOrCreatePeer(peerId) {
  if (voicePeers.has(peerId)) return voicePeers.get(peerId).pc;
  const pc = new RTCPeerConnection(RTC_CONFIG);
  const audioEl = document.createElement('audio');
  audioEl.autoplay = true;
  document.body.appendChild(audioEl);

  if (!localAudioStream) pc.addTransceiver('audio', { direction: 'recvonly' });
  if (localAudioStream) {
    localAudioStream.getTracks().forEach((t) => pc.addTrack(t, localAudioStream));
  }

  pc.ontrack = (e) => {
    if (e.streams && e.streams[0]) audioEl.srcObject = e.streams[0];
  };
  pc.onicecandidate = (e) => {
    if (e.candidate && socket) {
      socket.emit('voice-ice', { to: peerId, candidate: e.candidate });
    }
  };
  voicePeers.set(peerId, { pc, audioEl });
  return pc;
}

function stopMicrophone() {
  localAudioStream?.getTracks().forEach(track => track.stop());
  localAudioStream = null;
  micMuted = true;
  micBtn.textContent = '🔇 Mic Off';
  micBtn.classList.remove('mic-on');
}
micBtn.onclick = async () => {
  if (!groupId) return showStatus('Join a friend circle first.', 3000);
  if (!localAudioStream) {
    try {
      localAudioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micMuted = false;
      micBtn.textContent = '🎙️ Mic On';
      micBtn.classList.add('mic-on');
      // Add track to any existing peers
      voicePeers.forEach(({ pc }) => {
        localAudioStream.getTracks().forEach((t) => pc.addTrack(t, localAudioStream));
      });
      if (socket) socket.emit('voice-ready');
      showStatus('🎙️ Friend-only voice chat ON (only your invite room hears you)', 3500);
    } catch {
      showStatus('⚠️ Microphone permission denied or unavailable.', 3500);
    }
    return;
  }

  micMuted = !micMuted;
  localAudioStream.getAudioTracks().forEach((t) => { t.enabled = !micMuted; });
  micBtn.textContent = micMuted ? '🔇 Mic Off' : '🎙️ Mic On';
  micBtn.classList.toggle('mic-on', !micMuted);
  if (socket) socket.emit('voice-muted', { muted: micMuted });
};
let isDriving = false;
let isRunning = false;
let velY = 0;
let camYaw = 0;
let walkTime = 0;
const keys = {};
const joyInput = { x: 0, y: 0 };

// --- Multiplayer (Socket.io) ---
const socket = typeof io !== 'undefined' ? io() : null;
const remotePlayers = new Map(); // id -> { mesh, inShop, nickname }
const disconnectGroupBtn = document.getElementById('disconnect-group-btn');

if (groupId && disconnectGroupBtn) {
  disconnectGroupBtn.classList.remove('hidden');
}

function disconnectFromFriendsCircle() {
  if (isDisconnectedFromGroup) return;
  isDisconnectedFromGroup = true;
  groupId = null;
  stopMicrophone();
  voicePeers.forEach((_, peerId) => closeVoicePeer(peerId));
  if (disconnectGroupBtn) disconnectGroupBtn.classList.add('hidden');
  if (socket) socket.emit('leave-group');
  showStatus('🔓 Disconnected from friend circle. You can now travel freely!', 3500);
}

if (disconnectGroupBtn) {
  disconnectGroupBtn.onclick = disconnectFromFriendsCircle;
}

inviteBtn.onclick = async () => {
  if (!groupId) {
    groupId = `grp-${crypto.randomUUID()}`;
    isDisconnectedFromGroup = false;
    if (disconnectGroupBtn) disconnectGroupBtn.classList.remove('hidden');
    if (socket && playerMesh) {
      socket.emit('create-circle', { groupId });
    }
  }
  const link = `${window.location.origin}/?city=${selectedCityId}&group=${groupId}`;
  const shareText = `വാ.... നമുക്ക് മന്തി അടിക്കാൻ പോയാല്ലോ?? ഈ ലിങ്കിൽ കയറി വാ.... ഞാൻ നിന്നെ കാത്തിരിക്കുന്നു...`;
  const fullMessage = `${shareText}\n${link}`;

  if (navigator.share) {
    try {
      await navigator.share({
        title: `Mandhi Space — ${currentCity.name}`,
        text: shareText,
        url: link
      });
      return;
    } catch {
      // User cancelled or share failed — fall back to clipboard
    }
  }
  try {
    await navigator.clipboard?.writeText(fullMessage);
  } catch {}
  inviteBtn.textContent = '✅ Invite Copied!';
  setTimeout(() => { inviteBtn.textContent = '🔗 Invite Friends'; }, 2200);
};

// --- Persistent Visitor ID for Unique Visit Tracking ---
let visitorId = localStorage.getItem('mandi_visitor_id');
if (!visitorId) {
  visitorId = `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  localStorage.setItem('mandi_visitor_id', visitorId);
}

// --- Public Chat & Friend Request UI ---
const chatToggleBtn = document.getElementById('chat-toggle-btn');
const publicChatPanel = document.getElementById('public-chat-panel');
const closeChatBtn = document.getElementById('close-chat-btn');
const onlinePlayersList = document.getElementById('online-players-list');
const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');
const chatSendBtn = document.getElementById('chat-send-btn');
const friendReqPopup = document.getElementById('friend-req-popup');
const friendReqText = document.getElementById('friend-req-text');
const friendAcceptBtn = document.getElementById('friend-accept-btn');
const friendDeclineBtn = document.getElementById('friend-decline-btn');
let pendingFriendFromId = null;

function renderOnlinePlayersList() {
  if (!onlinePlayersList) return;
  onlinePlayersList.innerHTML = '';
  if (currentUser?.friends?.length) {
    const saved = document.createElement('div');
    saved.textContent = 'Friends · ' + currentUser.friends.join(', ');
    saved.style.cssText = 'width:100%;color:#f6d365;overflow-wrap:anywhere';
    onlinePlayersList.append(saved);
  }
  if (!remotePlayers.size && !currentUser?.friends?.length) {
    onlinePlayersList.innerHTML = '<span style="font-size:10px;color:#8ab09d;">No other players online in this city yet</span>';
    return;
  }
  remotePlayers.forEach((rp, id) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'player-chip-btn';
    const sameGroup = Boolean(groupId && rp.groupId && rp.groupId === groupId);
    btn.textContent = sameGroup ? `🤝 ${rp.nickname}` : `➕ ${rp.nickname}`;
    btn.title = sameGroup ? 'Already in your friend circle' : `Send friend request to ${rp.nickname}`;
    btn.onclick = () => {
      if (sameGroup || !socket) return;
      socket.emit('friend-request', { toId: id });
      showStatus(`📨 Friend request sent to ${rp.nickname}!`, 3000);
    };
    onlinePlayersList.appendChild(btn);
  });
}

function appendChatMessage(sender, text) {
  if (!chatMessages) return;
  const div = document.createElement('div');
  const name = document.createElement('strong');
  name.style.color = '#f6d365';
  name.textContent = `${sender}: `;
  div.appendChild(name);
  const span = document.createElement('span');
  span.textContent = text;
  div.appendChild(span);
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

if (chatToggleBtn) {
  chatToggleBtn.onclick = () => {
    publicChatPanel?.classList.toggle('hidden');
    renderOnlinePlayersList();
  };
}
if (closeChatBtn) closeChatBtn.onclick = () => publicChatPanel?.classList.add('hidden');

function sendPublicChat() {
  const txt = chatInput?.value.trim();
  if (!txt || !socket) return;
  socket.emit('public-chat', { text: txt });
  chatInput.value = '';
}
if (chatSendBtn) chatSendBtn.onclick = sendPublicChat;
if (chatInput) {
  chatInput.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') sendPublicChat();
  });
}

if (friendAcceptBtn) {
  friendAcceptBtn.onclick = () => {
    friendReqPopup?.classList.add('hidden');
    if (pendingFriendFromId && socket) {
      socket.emit('friend-accept', { fromId: pendingFriendFromId });
    }
    pendingFriendFromId = null;
  };
}
if (friendDeclineBtn) {
  friendDeclineBtn.onclick = () => {
    socket?.emit('friend-decline', { fromId: pendingFriendFromId });
    friendReqPopup?.classList.add('hidden');
    pendingFriendFromId = null;
  };
}

if (socket) {
  socket.on('disconnect', reason => {
    voicePeers.forEach((_, id) => closeVoicePeer(id));
    localAudioStream?.getTracks().forEach(track => track.stop());
    localAudioStream = null;
    if (!playerMesh) {
      if (currentUser && reason === 'transport close') socket.once('connect', () => location.reload());
      return;
    }
    if (reason === 'io server disconnect') showStatus('Session ended. Reload to play on this tab.');
    else {
      showStatus('Connection lost. Restoring your game…');
      socket.once('connect', () => location.reload());
    }
  });
  socket.on('login-required', () => {
    socket.disconnect();
    showStatus('Session expired. Reload to sign in.');
  });
  socket.on('restore-city', city => location.replace('/?city=' + city + '&room=' + city + '-public'));
  socket.on('account-sync', user => {
    currentUser = user;
    balance = user.balance;
    updateBalanceUI();
    renderHistory(user.history);
    renderOnlinePlayersList();
  });
  socket.on('bill-restored', ({ tableId, totalBill, count }) => {
    currentTableId = tableId;
    unpaidBill = totalBill;
    lastTableDinerCount = count;
    tableOrderStatus = 'served';
    showStatus('Your table has an open bill of ₹' + totalBill + '. Return to the restaurant to pay.', 8000);
  });
  socket.on('game-error', ({ message }) => {
    paymentModal.classList.add('hidden');
    if (isSeated && !unpaidBill && isLeader) openMenuBtn.classList.remove('hidden');
    showStatus(message, 5000);
  });
  socket.on('seat-confirmed', ({seatId,tableId}) => {
    if(currentSeatId === seatId) currentTableId = tableId;
  });
  socket.on('seat-rejected', ({ seatId }) => {
    if (currentSeatId !== seatId) return;
    currentTableId = savedTable;
    isSeated = false;
    currentSeatId = -1;
    world.seats[seatId].occupied = false;
    playerMesh.position.y = 0;
    showStatus('This seat or table is reserved. Choose another seat.', 3000);
  });
  socket.emit('register-visitor', { visitorId });

  socket.on('public-chat-msg', ({ nickname, text }) => {
    appendChatMessage(nickname, text);
  });

  socket.on('friend-request-received', ({ fromId, fromName }) => {
    pendingFriendFromId = fromId;
    if (friendReqText) friendReqText.textContent = `🤝 ${fromName} wants to be friends & eat together!`;
    friendReqPopup?.classList.remove('hidden');
  });

  socket.on('friend-linked', ({ groupId: newGroupId, friendId, friendName }) => {
    groupId = newGroupId;
    isDisconnectedFromGroup = false;
    if (disconnectGroupBtn) disconnectGroupBtn.classList.remove('hidden');
    const rp = remotePlayers.get(friendId);
    if (rp) rp.groupId = newGroupId;
    renderOnlinePlayersList();
    showStatus(`🎉 You and ${friendName} are now friends!`, 4000);
  });

  socket.on('room-state', (list) => {
    let buddyInShop = null;
    list.forEach((p) => {
      if (p.id !== socket.id && !remotePlayers.has(p.id)) {
        const m = createAvatar(p);
        m.position.set(p.x || 1.5, p.y || 0, p.z || 4);
        m.visible = (p.inShop === inShop);
        scene.add(m);
        remotePlayers.set(p.id, { mesh: m, inShop: !!p.inShop, nickname: p.nickname || 'Friend', groupId: p.groupId || null, tableId: p.tableId ?? null });
        if (groupId && p.groupId === groupId && p.inShop) buddyInShop = p.nickname || 'Your friend';
      }
    });
    renderOnlinePlayersList();
    if (buddyInShop && !inShop) {
      showStatus(`🍛 ${buddyInShop} is already inside ${currentCity.openShop.name}! Enter car to join.`, 5500);
    }
  });

  socket.on('player-joined', (p) => {
    if (p.id === socket.id || remotePlayers.has(p.id)) return;
    const m = createAvatar(p);
    m.position.set(p.x || 1.5, p.y || 0, p.z || 4);
    m.visible = (p.inShop === inShop);
    scene.add(m);
    remotePlayers.set(p.id, { mesh: m, inShop: !!p.inShop, nickname: p.nickname || 'Friend', groupId: p.groupId || null, tableId: p.tableId ?? null });
    renderOnlinePlayersList();
  });

  socket.on('player-moved', (d) => {
    const rp = remotePlayers.get(d.id);
    if (!rp) return;
    if (d.x !== undefined) rp.mesh.position.set(d.x, d.y || 0, d.z);
    if (d.rotY !== undefined) rp.mesh.rotation.y = d.rotY;
    if (d.inShop !== undefined) rp.inShop = d.inShop;
    rp.mesh.visible = (rp.inShop === inShop);
  });

  socket.on('player-left', (id) => {
    const rp = remotePlayers.get(id);
    if (rp) { scene.remove(rp.mesh); remotePlayers.delete(id); }
    closeVoicePeer(id);
    renderOnlinePlayersList();
  });

  socket.on('voice-group-reset', ({ peerIds }) => {
    if (peerIds.includes(socket.id)) {
      stopMicrophone();
      voicePeers.forEach((_, peerId) => closeVoicePeer(peerId));
    } else {
      peerIds.forEach(closeVoicePeer);
    }
  });

  // WebRTC Voice Signaling listeners (scoped to room)
  socket.on('voice-peer-ready', async ({ peerId }) => {
    try {
      if (!groupId || remotePlayers.get(peerId)?.groupId !== groupId) return;
      const pc = getOrCreatePeer(peerId);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socket.emit('voice-offer', { to: peerId, sdp: offer });
    } catch {}
  });

  socket.on('voice-offer', async ({ from, sdp }) => {
    try {
      if (!groupId || remotePlayers.get(from)?.groupId !== groupId) return;
      const pc = getOrCreatePeer(from);
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('voice-answer', { to: from, sdp: answer });
    } catch {}
  });

  socket.on('voice-answer', async ({ from, sdp }) => {
    try {
      const pc = voicePeers.get(from)?.pc;
      if (pc) await pc.setRemoteDescription(new RTCSessionDescription(sdp));
    } catch {}
  });

  socket.on('voice-ice', async ({ from, candidate }) => {
    try {
      const pc = voicePeers.get(from)?.pc;
      if (pc && candidate) await pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch {}
  });

  socket.on('shop-enter-ok', () => enterEmaaratShop());
  socket.on('shop-full', () => {
    setTimeout(() => { enteringShopLock = false; }, 3000);
    locationBadge.textContent = '🚫 Shop is Full (30/30) — Please Wait!';
  });
  socket.on('car-ride-started', ({ slotIndex }) => {
    beginCarRide(slotIndex);
  });
  socket.on('seat-updated', ({ seatId, occupied, tableId, playerId }) => {
    const remote = remotePlayers.get(playerId);
    if (remote && tableId !== undefined) remote.tableId = tableId;
    if (world.seats[seatId]) {
      world.seats[seatId].occupied = occupied;
      if (occupied) {
        placePlateForSeat(seatId);
      } else {
        removePlateForSeat(seatId);
        clearTableIfEmpty(world.seats[seatId].tableId);
      }
    }
  });
  socket.on('leader-changed', ({ leaderId, peers, group }) => {
    if (groupId !== group) stopMicrophone();
    groupId = group;
    disconnectGroupBtn?.classList.toggle('hidden', !group);
    remotePlayers.forEach((rp, id) => { rp.groupId = peers.includes(id) ? group : null; });
    voicePeers.forEach((_, id) => { if (!peers.includes(id)) closeVoicePeer(id); });
    renderOnlinePlayersList();
    // Solo players (no friend group) are always their own leader!
    isLeader = !socket || !groupId || leaderId === socket.id;
    if (isSeated && (tableOrderStatus === 'idle' || tableOrderStatus === 'paid')) {
      if (isLeader) {
        openMenuBtn.classList.remove('hidden');
      } else {
        openMenuBtn.classList.add('hidden');
        showStatus('🗣️ Ask the leader to order!');
      }
    }
  });
  socket.on('player-started-eating', ({ playerId, tableId }) => {
    const rp = remotePlayers.get(playerId);
    if (rp?.mesh) playRemoteEatingAnimation(rp.mesh);
    if (inShop && (currentTableId === tableId || currentTableId === null)) {
      startGroupEating(tableId);
    } else {
      ensureTablePlates(tableId);
      setTablePlatesFoodVisible(tableId, true);
      setTimeout(() => clearTableFood(tableId), 10000);
    }
  });
  socket.on('order-cooking', (d) => {
    cart = [];
    updateCartUI();
    currentTableId = d.tableId;
    lastTableDinerCount = d.count;
    if (d.tableId === currentTableId) openMenuBtn.classList.add('hidden');
    onOrderCooking(d);
  });
  socket.on('food-served', (d) => onFoodServed(d));
  socket.on('chest-piece-won', (d) => { if (d.tableId === currentTableId) onChestPieceWon(d); });
  socket.on('paying-status', ({ tableId, payingUserId: pId, payingUserName: pName }) => {
    if (tableId !== currentTableId) return;
    payingUserId = pId;
    payingUserName = pName;
    if (pId && pId !== socket.id) {
      paymentModal.classList.add('hidden');
      showStatus(`💳 ${pName} went to pay, please wait...`, 3500);
    } else if (!pId && unpaidBill > 0) {
      showStatus(`💳 Payment cancelled — anyone can pay now!`, 3000);
    }
  });
  socket.on('paying-locked', ({ payingUserName: pName }) => {
    paymentModal.classList.add('hidden');
    showStatus(`💳 ${pName} is already paying, please wait...`, 3000);
  });
  socket.on('group-penalty', ({ tableId, penalty }) => {
    if (tableId === currentTableId) {

      unpaidBill = 0;
      tableOrderStatus = 'paid';
      playAlarmSiren();
      alarmOverlay.classList.remove('hidden');
      showStatus(`🚨 ALARM! Left without paying — 2x Penalty ₹${penalty} deducted!`, 4500);
      setTimeout(() => alarmOverlay.classList.add('hidden'), 1800);
    }
  });
  socket.on('table-paid', ({ tableId, bill, payerName, mode, names, winnerIndex }) => {
    if (cookingInterval) clearInterval(cookingInterval);
    if (eatInterval) clearInterval(eatInterval);
    if (playerMesh?.userData.rightArm) playerMesh.userData.rightArm.rotation.x = 0;
    if (playerMesh) removeChestPieceFromHand(playerMesh);
    grabChestBtn.classList.add('hidden');
    eatBtn.classList.add('hidden');
    if (tableId !== currentTableId) return;
    unpaidBill = 0;
    payingUserId = null;
    payingUserName = null;
    tableOrderStatus = 'paid';
    paymentModal.classList.add('hidden');
    if (hangoutInterval) { clearInterval(hangoutInterval); hangoutInterval = null; }
    removeAllTablePlates(tableId);
    if (tableVessels.has(tableId)) {
      world.interiorGroup.remove(tableVessels.get(tableId));
      tableVessels.delete(tableId);
    }
    if (isSeated && isLeader) openMenuBtn.classList.remove('hidden');
    if (mode === 'spin' && inShop) {
      payBillAmount.textContent = '₹' + bill;
      animateWheel(names, winnerIndex, bill);
    }
    if (mode === 'penalty_2x' && !inShop) return;
    showStatus(`✅ Table bill ₹${bill} paid by ${payerName}!`, 4000);
  });
}

const citySelectScreen = document.getElementById('city-select-screen');
let pendingNickname = null;

function finalizeSpawn(nickname) {
  myNickname = nickname;
  localStorage.setItem('mandi_avatar_config', JSON.stringify({ nickname, ...avatarConfig }));
  if (playerMesh) {
    const oldPos = playerMesh.position.clone();
    const oldRot = playerMesh.rotation.y;
    scene.remove(playerMesh);
    playerMesh = createAvatar({ nickname, ...avatarConfig });
    playerMesh.position.copy(oldPos);
    playerMesh.rotation.y = oldRot;
    scene.add(playerMesh);
    onboarding.classList.add('hidden');
    hud.classList.remove('hidden');
    return;
  }
  const mySlot = remotePlayers.size;
  playerMesh = createAvatar({ nickname, ...avatarConfig });
  playerMesh.position.set(1.5 + (mySlot % 4) * 1.5, 0, 4 + Math.floor(mySlot / 4) * 1.5);
  scene.add(playerMesh);
  onboarding.classList.add('hidden');
  citySelectScreen?.classList.add('hidden');
  hud.classList.remove('hidden');
  startAmbientMusic();
  if (socket) {
    socket.emit('join-room', {
      roomId,
      groupId,
      player: { nickname, ...avatarConfig }
    });
  }
}

function spawnLocalPlayer(nickname) {
  if (playerMesh || hasInvite || localStorage.getItem('mandi_city_chosen')) {
    finalizeSpawn(nickname);
    return;
  }
  pendingNickname = nickname;
  onboarding.classList.add('hidden');
  citySelectScreen?.classList.remove('hidden');
}

document.querySelectorAll('[data-pick-city]').forEach((btn) => {
  btn.onclick = () => {
    const picked = btn.dataset.pickCity;
    if (!picked || !CITIES[picked]) return;
    localStorage.setItem('mandi_city_chosen', '1');
    if (!hasInvite) roomId = `${picked}-public`;
    rebuildCityWorld(picked);
    finalizeSpawn(pendingNickname || document.getElementById('nickname-input').value.trim() || 'Guest');
  };
});

startBtn.onclick = () => {
  const nickInput = document.getElementById('nickname-input');
  const nickname = nickInput.value.trim();
  if (!nickname) {
    nickInput.focus();
    nickInput.style.borderColor = '#e74c3c';
    nickInput.placeholder = 'Please enter your name first!';
    return;
  }
  nickInput.style.borderColor = '';
  spawnLocalPlayer(nickname);
};

// --- Simple Procedural Web Audio (No Copyright) + Mute Toggle ---
let audioCtx = null;
let musicInterval = null;
let soundEnabled = localStorage.getItem('mandi_sound_enabled') !== 'false';

function updateSoundBtnUI() {
  if (!soundBtn) return;
  soundBtn.textContent = soundEnabled ? '🔊 Sound On' : '🔇 Sound Off';
  soundBtn.style.opacity = soundEnabled ? '1' : '0.65';
}
updateSoundBtnUI();

if (soundBtn) {
  soundBtn.onclick = () => {
    soundEnabled = !soundEnabled;
    localStorage.setItem('mandi_sound_enabled', String(soundEnabled));
    updateSoundBtnUI();
    if (!soundEnabled && 'speechSynthesis' in window) window.speechSynthesis.cancel();
  };
}

function getAudioCtx() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function startAmbientMusic() {
  try {
    const ctx = getAudioCtx();
    const notes = [261.63, 329.63, 392.0, 329.63]; // C4 E4 G4 E4
    let i = 0;
    if (musicInterval) clearInterval(musicInterval);
    musicInterval = setInterval(() => {
      if (!soundEnabled || !audioCtx || audioCtx.state === 'closed') return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = notes[i % notes.length];
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.4);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 1.5);
      i++;
    }, 1600);
  } catch {}
}

function playCarEngineSound() {
  if (!soundEnabled) return;
  try {
    const ctx = getAudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(65, ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(115, ctx.currentTime + 4.5);
    gain.gain.setValueAtTime(0.16, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 4.8);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 4.9);
  } catch {}
}

window.addEventListener('beforeunload', () => {
  if (musicInterval) clearInterval(musicInterval);
  if (audioCtx && audioCtx.state !== 'closed') audioCtx.close().catch(() => {});
});

// Camera Drag Rotation (Mouse + Touch on canvas)
let draggingCam = false;
let lastX = 0;
container.addEventListener('pointerdown', (e) => { draggingCam = true; lastX = e.clientX; });
window.addEventListener('pointermove', (e) => {
  if (!draggingCam) return;
  camYaw -= (e.clientX - lastX) * 0.007;
  lastX = e.clientX;
});
window.addEventListener('pointerup', () => { draggingCam = false; });

// Run & Jump
runBtn.onclick = () => {
  isRunning = !isRunning;
  runBtn.classList.toggle('active', isRunning);
};
jumpBtn.onclick = () => {
  if (!isSeated && playerMesh && playerMesh.position.y <= 0.01) velY = 0.22;
};

// Car Flow: Enter Car -> Where To? -> 5s Zoom-out Drive
enterCarBtn.onclick = () => {
  if (inShop) {
    exitShopToOutside();
  } else if (atShopOutside) {
    returnToTownRide();
  } else {
    renderWhereToModal();
    whereModal.classList.remove('hidden');
  }
};
closeWhereBtn.onclick = () => whereModal.classList.add('hidden');

function renderWhereToModal() {
  const whereSub = document.getElementById('where-subtitle');
  const whereList = document.getElementById('where-dest-list');
  if (!whereList) return;
  whereList.innerHTML = '';

  // Check if a buddy in the friend circle is already inside the shop
  let buddyName = null;
  remotePlayers.forEach((rp) => { if (rp.inShop) buddyName = rp.nickname || 'Buddy'; });

  if (hasInvite && !isDisconnectedFromGroup && buddyName) {
    if (whereSub) whereSub.textContent = `${buddyName} is inside ${currentCity.openShop.name}!`;
    const goBuddyBtn = document.createElement('button');
    goBuddyBtn.className = 'dest-btn available';
    goBuddyBtn.innerHTML = `<span>🚗 Go to Buddy (${currentCity.openShop.name})</span><span class="tag-open">Join</span>`;
    goBuddyBtn.onclick = () => {
      whereModal.classList.add('hidden');
      beginCarRide(0);
    };
    const disconnectBtn = document.createElement('button');
    disconnectBtn.className = 'dest-btn available';
    disconnectBtn.style.borderColor = '#e74c3c';
    disconnectBtn.innerHTML = `<span>🔓 Disconnect &amp; Choose Other Shop</span><span class="tag-soon" style="color:#ff7675;">Solo</span>`;
    disconnectBtn.onclick = () => {
      disconnectFromFriendsCircle();
      renderWhereToModal();
    };
    whereList.append(goBuddyBtn, disconnectBtn);
    return;
  }

  if (whereSub) whereSub.textContent = `Select a Mandi spot in ${currentCity.name}`;
  const openBtn = document.createElement('button');
  openBtn.className = 'dest-btn available';
  openBtn.innerHTML = `<span>🍛 ${currentCity.openShop.name}</span><span class="tag-open">Open</span>`;
  openBtn.onclick = () => {
    whereModal.classList.add('hidden');
    if (socket && !isDisconnectedFromGroup) socket.emit('start-car-ride');
    else beginCarRide(0);
  };
  whereList.appendChild(openBtn);

  (currentCity.comingSoonShops || []).forEach((shopName) => {
    const b = document.createElement('button');
    b.className = 'dest-btn disabled';
    b.disabled = true;
    b.innerHTML = `<span>🍖 ${shopName}</span><span class="tag-soon">Coming Soon</span>`;
    whereList.appendChild(b);
  });
}

// Location Badge Switcher (top-left) — 3s blurred transition without reloading the page
const cityModal = document.getElementById('city-modal');
const closeCityBtn = document.getElementById('close-city-btn');
const cityTravelOverlay = document.getElementById('city-travel-overlay');
const cityTravelText = document.getElementById('city-travel-text');
const cityTravelSub = document.getElementById('city-travel-sub');

function switchCityWithTransition(nextCityId) {
  if (unpaidBill) {
    cityModal.classList.add('hidden');
    return showStatus('Please pay before changing cities.', 3500);
  }
  if (!CITIES[nextCityId] || nextCityId === selectedCityId) {
    cityModal?.classList.add('hidden');
    return;
  }
  cityModal?.classList.add('hidden');
  if (groupId && !isDisconnectedFromGroup) disconnectFromFriendsCircle();

  const targetCity = CITIES[nextCityId];
  if (cityTravelText) cityTravelText.textContent = `Going to ${targetCity.name}...`;
  if (cityTravelSub) cityTravelSub.textContent = 'Arriving in 3s...';
  cityTravelOverlay?.classList.remove('hidden');

  let left = 3;
  const iv = setInterval(() => {
    left -= 1;
    if (left > 0) {
      if (cityTravelSub) cityTravelSub.textContent = `Arriving in ${left}s...`;
    } else {
      clearInterval(iv);
      cityTravelOverlay?.classList.add('hidden');

      inShop = false;
      atShopOutside = false;
      isSeated = false;
      currentSeatId = -1;
      unpaidBill = 0;
      tableOrderStatus = 'idle';
      contextBtn.classList.add('hidden');
      grabChestBtn.classList.add('hidden');
      openMenuBtn.classList.add('hidden');
      eatBtn.classList.add('hidden');

      remotePlayers.forEach((rp) => scene.remove(rp.mesh));
      remotePlayers.clear();

      roomId = `${nextCityId}-public`;
      rebuildCityWorld(nextCityId);
      scene.background = new THREE.Color(0x87ceeb);
      scene.fog = new THREE.Fog(0x87ceeb, 35, 110);
      if (playerMesh) playerMesh.position.set(1.5, 0, 4);
      enterCarBtn.textContent = '🚗 Enter Car';

      if (socket && playerMesh) {
        socket.emit('join-room', {
          roomId,
          groupId: null,
          player: { nickname: myNickname, ...avatarConfig }
        });
      }
    }
  }, 1000);
}

locationBadge.onclick = () => cityModal?.classList.remove('hidden');
if (closeCityBtn) closeCityBtn.onclick = () => cityModal?.classList.add('hidden');
document.querySelectorAll('[data-switch-city]').forEach((btn) => {
  btn.onclick = () => switchCityWithTransition(btn.dataset.switchCity);
});

locationBadge.textContent = `📍 ${currentCity.name}`;
renderWhereToModal();

let driveStart, driveFrom, driveTo, driveDuration;
function startDrive(to, duration) {
  driveStart = performance.now();
  driveFrom = world.car.position.clone();
  driveTo = to;
  driveDuration = duration;
  world.car.rotation.y = to.z < driveFrom.z ? Math.PI : 0;
}
function beginCarRide(slotIndex = 0) {
  if (isDriving || inShop) return;
  whereModal.classList.add('hidden');
  isDriving = true;
  playerMesh.visible = false;
  rideBanner.innerHTML = `🚗 Driving to <strong>${currentCity.openShop.name}</strong> — <span id="ride-countdown">5s</span>`;
  rideBanner.classList.remove('hidden');
  playCarEngineSound();
  startDrive(new THREE.Vector3(2,0,-120),5000);
  let sec = 5;
  const timer = setInterval(() => {
    sec -= 1;
    const cd = document.getElementById('ride-countdown');
    if (sec === 1) {
      blinkOverlay.classList.remove('hidden');
      blinkOverlay.classList.add('active');
    }
    if (sec > 0) {
      if (cd) cd.textContent = `${sec}s`;
    } else {
      clearInterval(timer);
      isDriving = false;
      playerMesh.visible = true;
      rideBanner.classList.add('hidden');
      blinkOverlay.classList.remove('active');
      blinkOverlay.classList.add('hidden');
      // After the single blink, car is in front of Emaarat Yemeni Mandi
      atShopOutside = true;
      camYaw = -1.14;
      world.car.position.set(2, 0, -120);
      const carCol = world.cityColliders.find((c) => c.isCar);
      if (carCol) { carCol.x = 2; carCol.z = -120; }
      playerMesh.position.set(4.3, 0, -120 + slotIndex * 1.4);
      locationBadge.textContent = `📍 Outside ${currentCity.openShop.name}`;
      enterCarBtn.textContent = '🏙️ Return to Town';
    }
  }, 1000);
}

function returnToTownRide() {
  if (isDriving || inShop) return;
  isDriving = true;
  playerMesh.visible = false;
  rideBanner.innerHTML = `🚗 Returning to <strong>${currentCity.name} Town</strong> — <span id="ride-countdown">3s</span>`;
  rideBanner.classList.remove('hidden');
  playCarEngineSound();
  startDrive(new THREE.Vector3(-3.2,0,-4),3000);
  let sec = 3;
  const timer = setInterval(() => {
    sec -= 1;
    const cd = document.getElementById('ride-countdown');
    if (sec === 1) {
      blinkOverlay.classList.remove('hidden');
      blinkOverlay.classList.add('active');
    }
    if (sec > 0) {
      if (cd) cd.textContent = `${sec}s`;
    } else {
      clearInterval(timer);
      isDriving = false;
      atShopOutside = false;
      camYaw = 0;
      playerMesh.visible = true;
      rideBanner.classList.add('hidden');
      blinkOverlay.classList.remove('active');
      blinkOverlay.classList.add('hidden');
      rideBanner.innerHTML = `🚗 Driving to <strong>${currentCity.openShop.name}</strong> — <span id="ride-countdown">5s</span>`;
      world.car.position.set(-3.2, 0, -4);
      const carCol = world.cityColliders.find((c) => c.isCar);
      if (carCol) { carCol.x = -3.2; carCol.z = -4; }
      playerMesh.position.set(1.5, 0, 4);
      locationBadge.textContent = `📍 ${currentCity.name}`;
      enterCarBtn.textContent = '🚗 Enter Car';
    }
  }, 1000);
}

function syncRemoteVisibility() {
  remotePlayers.forEach((rp) => {
    rp.mesh.visible = (rp.inShop === inShop);
  });
}

let enteringShopLock = false;
function enterEmaaratShop() {
  if (inShop) return;
  inShop = true;
  enteringShopLock = false;
  world.cityGroup.visible = false;
  world.interiorGroup.visible = true;
  scene.background = new THREE.Color(0x1c120d);
  scene.fog = null;
  playerMesh.position.set(0, 0, 6.8);
  camYaw = 0;
  camera.position.set(0,3.2,9.8);
  locationBadge.textContent = `🍽️ ${currentCity.openShop.name}`;
  enterCarBtn.classList.add('hidden');
  syncRemoteVisibility();
  if (socket) socket.emit('player-move', { x: 0, y: 0, z: 6.8, rotY: 0, inShop: true });

  if (soundEnabled && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    const msg = new SpeechSynthesisUtterance(currentCity.openShop.welcomeText);
    msg.rate = 0.95;
    window.speechSynthesis.speak(msg);
  }
}

function exitShopToOutside() {
  socket?.emit('exit-shop');
  if (socket && payingUserId === socket.id) {
    socket.emit('cancel-paying', { tableId: currentTableId ?? 0 });
  }
  grabChestBtn.classList.add('hidden');
  openMenuBtn.classList.add('hidden');
  eatBtn.classList.add('hidden');
  menuModal.classList.add('hidden');
  paymentModal.classList.add('hidden');
  inShop = false;
  atShopOutside = true;
  isSeated = false;
  if (currentSeatId >= 0) {
    const tId = world.seats[currentSeatId].tableId;
    world.seats[currentSeatId].occupied = false;
    removePlateForSeat(currentSeatId);
    clearTableIfEmpty(tId);
    if (socket) socket.emit('seat-update', { seatId: currentSeatId, occupied: false, tableId: null });
    currentSeatId = -1;
  }
  world.cityGroup.visible = true;
  world.interiorGroup.visible = false;
  world.car.position.set(2, 0, -120);
  const carCol = world.cityColliders.find((c) => c.isCar);
  if (carCol) { carCol.x = 2; carCol.z = -120; }
  scene.background = new THREE.Color(0x87ceeb);
  scene.fog = new THREE.Fog(0x87ceeb, 35, 110);
  playerMesh.position.set(5.5, 0, -120);
  locationBadge.textContent = `📍 Outside ${currentCity.openShop.name}`;
  enterCarBtn.textContent = '🏙️ Return to Town';
  contextBtn.classList.add('hidden');
  syncRemoteVisibility();
  if (socket) socket.emit('player-move', { x: playerMesh.position.x, y: 0, z: playerMesh.position.z, rotY: 0, inShop: false });
}

// Keyboard & Joystick
window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'Space' && !isSeated && playerMesh && playerMesh.position.y <= 0.01) velY = 0.22;
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

const joyZone = document.getElementById('joystick-zone');
const joyStick = document.getElementById('joystick-stick');
let joyActive = false;
joyZone.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  joyActive = true;
  joyZone.setPointerCapture(e.pointerId);
  updateJoy(e);
});
joyZone.addEventListener('pointermove', (e) => {
  if (joyActive) { e.stopPropagation(); updateJoy(e); }
});
joyZone.addEventListener('pointerup', (e) => {
  e.stopPropagation();
  joyActive = false; joyInput.x = 0; joyInput.y = 0;
  joyStick.style.transform = 'translate(-50%, -50%)';
});
function updateJoy(t) {
  const r = joyZone.getBoundingClientRect();
  let dx = t.clientX - (r.left + r.width / 2);
  let dy = t.clientY - (r.top + r.height / 2);
  const maxR = r.width / 2 - 16;
  const d = Math.hypot(dx, dy);
  if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
  joyStick.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  joyInput.x = dx / maxR; joyInput.y = dy / maxR;
}

let savedTable = null;
let currentSeatId = -1;
let nearbyStrangerId = null;
contextBtn.onclick = () => {
  if (contextBtn.dataset.mode === 'addfriend' && nearbyStrangerId && socket) {
    socket.emit('friend-request', { toId: nearbyStrangerId });
    const rp = remotePlayers.get(nearbyStrangerId);
    showStatus(`📨 Friend request sent to ${rp?.nickname || 'Player'}!`, 3000);
    contextBtn.classList.add('hidden');
    return;
  }
  if (!inShop) return;
  if (contextBtn.dataset.mode === 'pay') {
    openPaymentModal();
    return;
  }
  if (contextBtn.dataset.mode === 'wash') {
    const { leftArm, rightArm } = playerMesh.userData;
    if (leftArm && rightArm) {
      leftArm.rotation.x = -1.1;
      rightArm.rotation.x = -1.1;
    }
    contextBtn.textContent = '🧼 Washing...';
    setTimeout(() => {
      if (leftArm && rightArm) { leftArm.rotation.x = 0; rightArm.rotation.x = 0; }
      contextBtn.textContent = '✅ Clean!';
      setTimeout(() => contextBtn.classList.add('hidden'), 900);
    }, 1500);
    return;
  }
  if (isSeated) {
    isSeated = false;
    openMenuBtn.classList.add('hidden');
    playerMesh.position.y = 0;
    if (currentSeatId >= 0) {
      const tId = world.seats[currentSeatId].tableId;
      world.seats[currentSeatId].occupied = false;
      removePlateForSeat(currentSeatId);
      clearTableIfEmpty(tId);
      if (socket) socket.emit('seat-update', { seatId: currentSeatId, occupied: false, tableId: null });
      currentSeatId = -1;
    }
    contextBtn.textContent = 'Sit';
    return;
  }
  const seatIdx = world.seats.findIndex((s) => !s.occupied && Math.hypot(s.x - playerMesh.position.x, s.z - playerMesh.position.z) < 2.2);
  if (seatIdx >= 0) {
    isSeated = true;
    currentSeatId = seatIdx;
    const s = world.seats[seatIdx];
    if (unpaidBill && currentTableId !== s.tableId) {
      isSeated = false;
      currentSeatId = -1;
      return showStatus('Settle your table bill first.', 3000);
    }
    savedTable = currentTableId;
    currentTableId = s.tableId;
    s.occupied = true;
    if (socket) socket.emit('seat-update', { seatId: seatIdx, occupied: true, tableId: s.tableId });
    playerMesh.position.set(s.x, -0.25, s.z);
    playerMesh.rotation.y = Math.atan2(s.tx - s.x, s.tz - s.z);
    if (socket) socket.emit('player-move', { x: s.x, y: -0.25, z: s.z, rotY: playerMesh.rotation.y, inShop });
    contextBtn.textContent = 'Stand';
    // Walk waiter carrying plates toward table, place plates ONLY for seated customers, then return home
    if (world.waiter.userData.plates) world.waiter.userData.plates.visible = true;
    waiterTarget = { x: s.tx, z: s.tz - 1.6 };
    setTimeout(() => {
      ensureTablePlates(s.tableId);
      sendWaiterHome();
      if (isSeated && (tableOrderStatus === 'idle' || tableOrderStatus === 'paid')) {
        if (isLeader) {
          openMenuBtn.classList.remove('hidden');
          showStatus('🍽️ Plates ready! Tap "Place Order" whenever you are ready.', 3500);
        } else {
          openMenuBtn.classList.add('hidden');
          showStatus('🗣️ Ask the leader to order!');
        }
      }
    }, 1200);
  }
};

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  effects.resize();
  resizePreview();
});

// Animate network avatars between movement updates without disturbing eating gestures.
function pose(mesh,seconds,delta) {
  const rig = mesh.userData;
  rig.last ||= mesh.position.clone();
  if (rig.last.distanceToSquared(mesh.position) > .0001) rig.walkUntil = seconds + .15;
  rig.last.copy(mesh.position);
  if (rig.leftLeg) {
    const target = mesh.position.y < -.1 ? -1.42 : seconds < rig.walkUntil ? .58*Math.sin(seconds*9) : 0;
    rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x,target,15,delta);
    rig.rightLeg.rotation.x = mesh.position.y < -.1 ? rig.leftLeg.rotation.x : -rig.leftLeg.rotation.x;
  }
  if (rig.headGroup) rig.headGroup.position.y = 1.56 + .012*Math.sin(seconds*2.8+mesh.id);
}

// --- Loop ---
const clock = new THREE.Clock();
function animate() {
  const delta = Math.min(.06, clock.getDelta());
  const seconds = clock.elapsedTime;
  requestAnimationFrame(animate);

  if (!onboarding.classList.contains('hidden')) {
    prevRenderer.render(prevScene, prevCam);
    return;
  }

  if (!playerMesh && !loginScreen.classList.contains('hidden') && seconds > 1) return;
  if (isDriving) {
    const t = Math.min(1,(performance.now()-driveStart)/driveDuration);
    world.car.position.lerpVectors(driveFrom, driveTo, t*t*(3-2*t));
    camera.position.lerp(new THREE.Vector3(world.car.position.x + 4, 4.7, world.car.position.z + (driveTo.z < driveFrom.z ? 9 : -9)), 1-Math.exp(-8*delta));
    camera.lookAt(world.car.position.x, 1, world.car.position.z);
    effects.draw(world, seconds);
    return;
  }

  if (playerMesh) {
    let ix = joyInput.x;
    let iz = joyInput.y;
    if (keys['KeyW'] || keys['ArrowUp']) iz -= 1;
    if (keys['KeyS'] || keys['ArrowDown']) iz += 1;
    if (keys['KeyA'] || keys['ArrowLeft']) ix -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) ix += 1;

    if (!isSeated && (ix !== 0 || iz !== 0)) {
      const len = Math.hypot(ix, iz);
      const speed = (isRunning ? 10.2 : 5.4) * Math.min(delta, .04);
      const sin = Math.sin(camYaw);
      const cos = Math.cos(camYaw);
      const mx = (ix * cos + iz * sin) / len;
      const mz = (iz * cos - ix * sin) / len;

      const nextX = playerMesh.position.x + mx * speed;
      const nextZ = playerMesh.position.z + mz * speed;
      const colliders = inShop ? world.interiorColliders : world.cityColliders;
      const blocked = colliders.some((c) => Math.abs(nextX - c.x) < c.hw && Math.abs(nextZ - c.z) < c.hd);

      if (!blocked) {
        if (inShop) {
          playerMesh.position.x = Math.max(-12.2, Math.min(12.2, nextX));
          playerMesh.position.z = Math.max(-10.2, Math.min(10.6, nextZ));
        } else {
          playerMesh.position.x = nextX;
          playerMesh.position.z = nextZ;
        }
      }
      playerMesh.rotation.y = Math.atan2(mx, mz);

      walkTime += delta * (isRunning ? 15 : 8.4);
      const { leftArm, rightArm, leftLeg, rightLeg } = playerMesh.userData;
      if (leftArm && rightArm) {
        leftArm.rotation.x = Math.sin(walkTime) * 0.6;
        rightArm.rotation.x = -Math.sin(walkTime) * 0.6;
      }
      if (leftLeg && rightLeg) {
        leftLeg.rotation.x = -Math.sin(walkTime) * 0.6;
        rightLeg.rotation.x = Math.sin(walkTime) * 0.6;
      }
    }

    // Jump / Gravity
    if (!isSeated) {
      const frames = delta * 60;
      playerMesh.position.y += velY * frames;
      if (playerMesh.position.y > 0) velY -= 0.014 * frames;
      else { playerMesh.position.y = 0; velY = 0; }
    }

    // Proximity check for Enter Car / Return to Town (never shown inside shop)
    if (!isDriving && !inShop) {
      const distToCar = Math.hypot(
        world.car.position.x - playerMesh.position.x,
        world.car.position.z - playerMesh.position.z
      );
      enterCarBtn.classList.toggle('hidden', distToCar > 3.8);
    } else {
      enterCarBtn.classList.add('hidden');
    }

    // Walk through open shop entrance door (guarded so it only fires once)
    if (!inShop && !enteringShopLock && playerMesh.position.x > 6.8 && Math.abs(playerMesh.position.z + 120) < 2.4) {
      enteringShopLock = true;
      if (socket) socket.emit('try-enter-shop');
      else enterEmaaratShop();
    }

    // Walk out through visible EXIT DOOR inside shop
    if (inShop && !isSeated && Math.abs(playerMesh.position.x) < 1.8 && playerMesh.position.z > 10.2) {
      exitShopToOutside();
    }

    // Only emit player-move when position/rotation actually changed, max ~10/sec (cuts bandwidth ~90%)
    if (socket?.connected && playerMesh) {
      const now = performance.now();
      const last = playerMesh.userData.lastNet || { t: 0, x: 999, y: 999, z: 999, r: 999, s: null };
      const moved =
        Math.abs(playerMesh.position.x - last.x) > 0.03 ||
        Math.abs(playerMesh.position.y - last.y) > 0.03 ||
        Math.abs(playerMesh.position.z - last.z) > 0.03 ||
        Math.abs(playerMesh.rotation.y - last.r) > 0.05 ||
        inShop !== last.s;
      if (moved && now - last.t > 100) {
        playerMesh.userData.lastNet = {
          t: now,
          x: playerMesh.position.x,
          y: playerMesh.position.y,
          z: playerMesh.position.z,
          r: playerMesh.rotation.y,
          s: inShop
        };
        socket.emit('player-move', {
          x: Number(playerMesh.position.x.toFixed(2)),
          y: Number(playerMesh.position.y.toFixed(2)),
          z: Number(playerMesh.position.z.toFixed(2)),
          rotY: Number(playerMesh.rotation.y.toFixed(2)),
          inShop
        });
      }
    }

    // Proximity check for nearby non-friend player -> "Add Friend" button
    nearbyStrangerId = null;
    if (!isSeated && !isDriving) {
      let closestDist = 3.2;
      remotePlayers.forEach((rp, id) => {
        if (rp.inShop !== inShop) return;
        const alreadyFriend = Boolean(groupId && rp.groupId && rp.groupId === groupId);
        if (alreadyFriend) return;
        const d = Math.hypot(rp.mesh.position.x - playerMesh.position.x, rp.mesh.position.z - playerMesh.position.z);
        if (d < closestDist) {
          closestDist = d;
          nearbyStrangerId = id;
        }
      });
    }

    if (inShop && !isSeated) {
      const nearPay = Math.hypot(-8 - playerMesh.position.x, 8.5 - playerMesh.position.z) < 2.8;
      const nearWash = Math.hypot(8.5 - playerMesh.position.x, 8.5 - playerMesh.position.z) < 2.4;
      const nearSeat = world.seats.some((s) => Math.hypot(s.x - playerMesh.position.x, s.z - playerMesh.position.z) < 2.2);
      if (nearPay && unpaidBill > 0) {
        if (payingUserId && socket && payingUserId !== socket.id) {
          contextBtn.dataset.mode = 'locked';
          contextBtn.textContent = `⏳ ${payingUserName} Paying...`;
          contextBtn.classList.remove('hidden');
        } else {
          contextBtn.dataset.mode = 'pay';
          contextBtn.textContent = `💳 Pay ₹${unpaidBill}`;
          contextBtn.classList.remove('hidden');
        }
      } else if (nearWash) {
        contextBtn.dataset.mode = 'wash';
        contextBtn.textContent = '🧼 Wash Hands';
        contextBtn.classList.remove('hidden');
      } else if (nearSeat) {
        contextBtn.dataset.mode = 'sit';
        contextBtn.textContent = 'Sit';
        contextBtn.classList.remove('hidden');
      } else if (nearbyStrangerId) {
        const rp = remotePlayers.get(nearbyStrangerId);
        contextBtn.dataset.mode = 'addfriend';
        contextBtn.textContent = `🤝 Add ${rp?.nickname || 'Friend'}`;
        contextBtn.classList.remove('hidden');
      } else {
        contextBtn.classList.add('hidden');
      }
    } else if (!inShop && !isDriving) {
      if (nearbyStrangerId) {
        const rp = remotePlayers.get(nearbyStrangerId);
        contextBtn.dataset.mode = 'addfriend';
        contextBtn.textContent = `🤝 Add ${rp?.nickname || 'Friend'}`;
        contextBtn.classList.remove('hidden');
      } else {
        contextBtn.classList.add('hidden');
      }
    }

    // Waiter smoothly walks to the table
    if (inShop && waiterTarget) {
      const dx = waiterTarget.x - world.waiter.position.x;
      const dz = waiterTarget.z - world.waiter.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.15) {
        world.waiter.position.x += (dx / dist) * Math.min(dist, delta * 4.8);
        world.waiter.position.z += (dz / dist) * Math.min(dist, delta * 4.8);
        world.waiter.rotation.y = Math.atan2(dx, dz);
      }
    }

    const rig = playerMesh.userData;
    if (rig.headGroup) rig.headGroup.position.y = 1.56 + .012 * Math.sin(seconds*2.8);
    if (rig.leftLeg && isSeated) rig.leftLeg.rotation.x = rig.rightLeg.rotation.x = -1.42;
    if (rig.leftLeg && !isSeated && !ix && !iz) rig.leftLeg.rotation.x = rig.rightLeg.rotation.x = 0;
    if (!ix && !iz && !eatInterval && !rig.rightArm.userData.chestPiece && contextBtn.dataset.mode !== 'wash') {
      rig.leftArm.rotation.x = .045*Math.sin(seconds*2.8);
      rig.rightArm.rotation.x = -rig.leftArm.rotation.x;
    }
    for (const {mesh} of remotePlayers.values()) {
      if (mesh.visible) pose(mesh,seconds,delta);
    }
    if (inShop) pose(world.waiter,seconds,delta);
    const camDist = inShop ? 5.0 : atShopOutside ? 8 : 6.5;
    let camTargetX = playerMesh.position.x + Math.sin(camYaw) * camDist;
    let camTargetZ = playerMesh.position.z + Math.cos(camYaw) * camDist;
    if (inShop) {
      // Keep camera inside the shop walls so it never clips behind a wall
      camTargetX = Math.max(-11.8, Math.min(11.8, camTargetX));
      camTargetZ = Math.max(-9.8, Math.min(9.8, camTargetZ));
    }
    camera.position.lerp(
      new THREE.Vector3(
        camTargetX,
        playerMesh.position.y + (inShop ? 3.2 : 3.6),
        camTargetZ
      ),
      1 - Math.exp(-10*delta)
    );
    camera.lookAt(playerMesh.position.x, playerMesh.position.y + (inShop ? 1.55 : atShopOutside ? 2.3 : 1.77), playerMesh.position.z);
  }

  effects.draw(world, seconds);
}
animate();
