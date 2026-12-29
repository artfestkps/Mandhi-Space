const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const accountStore = require('./account-store');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.json());
// Only the browser-facing assets should be accessible over HTTP.
app.use('/src', express.static(path.join(__dirname, 'src')));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/style.css', (req, res) => res.sendFile(path.join(__dirname, 'style.css')));

// --- Simple Persistent User Store (data/users.json) ---
const DATA_DIR = path.join(__dirname, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

let users = Object.create(null); // email -> { email, passwordHash, salt, nickname, balance, history }
const sessions = new Map(); // token -> email
const accountCreations = new Set();
let cities = null;

async function loadUsers() {
  if (accountStore.configured()) {
    users = await accountStore.load();
    return;
  }
  try {
    if (fs.existsSync(USERS_FILE)) {
      users = Object.assign(Object.create(null), JSON.parse(fs.readFileSync(USERS_FILE, 'utf8')));
    }
  } catch {
    throw new Error('Unable to load local account data');
  }
}

async function saveUser(id, user) {
  if (accountStore.configured()) return accountStore.save(id, user);
  fs.writeFileSync(USERS_FILE, JSON.stringify({ ...users, [id]: user }, null, 2));
}

async function createUser(id, user) {
  if (accountCreations.has(id) || users[id]) {
    const error = new Error('Account already exists');
    error.status = 409;
    throw error;
  }
  accountCreations.add(id);
  try {
    if (accountStore.configured()) await accountStore.create(id, user);
    else await saveUser(id, user);
    users[id] = user;
  } finally {
    accountCreations.delete(id);
  }
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 32).toString('hex');
}

function sanitizeUser(u) {
  return {
    email: u.email,
    nickname: u.nickname,
    balance: u.balance,
    history: u.history || []
  };
}

app.post('/api/auth/register', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const nickname = String(req.body?.nickname || 'Player').trim().slice(0, 16) || 'Player';
  if (!email || email.length > 254 || !email.includes('@')) return res.status(400).json({ error: 'Enter a valid email address.' });
  if (password.length < 4 || password.length > 1024) return res.status(400).json({ error: 'Password must be between 4 and 1024 characters.' });
  if (users[email]) return res.status(409).json({ error: 'Account already exists. Please sign in.' });

  const salt = crypto.randomBytes(16).toString('hex');
  const newUser = {
    email,
    salt,
    passwordHash: hashPassword(password, salt),
    nickname,
    balance: 10000,
    history: []
  };
  try { await createUser(email, newUser); } catch (err) {
    if (err.status === 409) return res.status(409).json({ error: 'Account already exists. Please sign in.' });
    console.error('Account save failed:', err.message);
    return res.status(503).json({ error: 'Account storage unavailable. Please try again.' });
  }

  const token = crypto.randomBytes(24).toString('hex');
  sessions.set(token, email);
  res.json({ token, user: sanitizeUser(users[email]) });
});

app.post('/api/auth/login', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const u = users[email];
  if (!u || u.isGuest || !u.salt || !u.passwordHash || password.length > 1024 || hashPassword(password, u.salt) !== u.passwordHash) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  const token = crypto.randomBytes(24).toString('hex');
  sessions.set(token, email);
  res.json({ token, user: sanitizeUser(u) });
});

app.post('/api/auth/guest', async (req, res) => {
  const existingId = String(req.body?.guestId || '').trim().toLowerCase();
  const key = /^guest-[a-f0-9]{16}$|^guest-[a-f0-9]{64}$/.test(existingId) ? existingId : `guest-${crypto.randomBytes(32).toString('hex')}`;
  if (!users[key]) {
    const newUser = {
      email: key,
      isGuest: true,
      nickname: String(req.body?.nickname || 'Guest').trim().slice(0, 16) || 'Guest',
      balance: 10000,
      history: []
    };
    try { await createUser(key, newUser); } catch (err) {
      console.error('Guest save failed:', err.message);
      return res.status(503).json({ error: 'Account storage unavailable. Please try again.' });
    }
  }
  const token = crypto.randomBytes(24).toString('hex');
  sessions.set(token, key);
  res.json({ token, guestId: key, user: sanitizeUser(users[key]) });
});

app.get('/api/auth/me', (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  const email = token && sessions.get(token);
  if (!email || !users[email]) return res.status(401).json({ error: 'Not signed in.' });
  res.json({ user: sanitizeUser(users[email]) });
});

app.post('/api/history/add', async (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  const email = token && sessions.get(token);
  if (!email || !users[email]) return res.status(401).json({ error: 'Not signed in.' });

  const u = { ...users[email], history: [...(users[email].history || [])] };
  const newBalance = Number(req.body?.balance);
  if (Number.isFinite(newBalance) && newBalance >= 0) u.balance = newBalance;

  if (req.body?.entry) {
    u.history = u.history || [];
    u.history.unshift({
      date: new Date().toLocaleString('en-IN'),
      shop: req.body.entry.shop || 'Emaarat Yemeni Mandi',
      amount: Number(req.body.entry.amount) || 0,
      mode: req.body.entry.mode || 'paid'
    });
    u.history = u.history.slice(0, 30);
  }
  try { await saveUser(email, u); } catch (err) {
    console.error('History save failed:', err.message);
    return res.status(503).json({ error: 'Account storage unavailable. Please try again.' });
  }
  users[email] = u;
  res.json({ user: sanitizeUser(u) });
});

const rooms = new Map(); // roomId -> Map<socketId, playerState>
const roomTables = new Map(); // roomId -> Map<tableId, tableState>
const MAX_SHOP_CAPACITY = 30;

function updateGroupLeaders(roomId) {
  const players = rooms.get(roomId);
  if (!players) return;
  for (const player of players.values()) {
    const leader = player.groupId
      ? Array.from(players.values()).find((other) => other.groupId === player.groupId)
      : player;
    io.to(player.id).emit('leader-changed', { leaderId: leader.id });
  }
}

function getTableState(roomId, tableId) {
  if (!roomTables.has(roomId)) roomTables.set(roomId, new Map());
  const tables = roomTables.get(roomId);
  if (!tables.has(tableId)) {
    tables.set(tableId, {
      orderItems: [],
      totalBill: 0,
      status: 'idle', // idle | cooking | served | paid
      chestWinnerId: null,
      chestWinnerName: null,
      payingUserId: null,
      payingUserName: null,
      timerHandle: null
    });
  }
  return tables.get(tableId);
}

const uniqueVisitors = new Set();
let totalOrdersPlaced = 0;

app.get('/api/admin/stats', (req, res) => {
  let activePlayers = 0;
  let inCherpulassery = 0;
  let inPerinthalmanna = 0;
  rooms.forEach((roomMap, roomKey) => {
    activePlayers += roomMap.size;
    if (String(roomKey).startsWith('perinthalmanna')) inPerinthalmanna += roomMap.size;
    else inCherpulassery += roomMap.size;
  });
  const allUsers = Object.values(users);
  const guestUsersCount = allUsers.filter((u) => u.isGuest || String(u.email).startsWith('guest-')).length;
  const registeredUsersCount = allUsers.length - guestUsersCount;

  res.json({
    activePlayers,
    inCherpulassery,
    inPerinthalmanna,
    uniqueVisits: uniqueVisitors.size,
    totalOrdersPlaced,
    guestUsersCount,
    registeredUsersCount,
    totalAccounts: allUsers.length,
    activeRooms: rooms.size
  });
});

app.get('/ping', (req, res) => {
  res.status(200).send('ok');
});

app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'admin.html'));
});

io.on('connection', (socket) => {
  const ip = socket.handshake.headers['x-forwarded-for']?.split(',')[0]?.trim() || socket.handshake.address || socket.id;
  uniqueVisitors.add(ip);
  let currentRoom = null;

  socket.on('register-visitor', ({ visitorId }) => {
    if (visitorId) uniqueVisitors.add(`vid:${visitorId}`);
  });

  // Public chat within the current city room
  socket.on('public-chat', ({ text }) => {
    if (!currentRoom || !rooms.has(currentRoom)) return;
    const clean = String(text || '').trim().slice(0, 140);
    if (!clean) return;
    const p = rooms.get(currentRoom).get(socket.id);
    io.to(currentRoom).emit('public-chat-msg', {
      fromId: socket.id,
      nickname: p?.nickname || 'Player',
      text: clean
    });
  });

  // Friend request system for non-friends
  socket.on('friend-request', ({ toId }) => {
    if (!currentRoom || !rooms.has(currentRoom) || !toId) return;
    const fromP = rooms.get(currentRoom).get(socket.id);
    const target = io.sockets.sockets.get(toId);
    if (!fromP || !rooms.get(currentRoom).has(toId) || !target || toId === socket.id) return;
    target.data.friendRequests ||= new Set();
    target.data.friendRequests.add(socket.id);
    io.to(toId).emit('friend-request-received', {
      fromId: socket.id,
      fromName: fromP.nickname || 'Player'
    });
  });

  socket.on('friend-accept', ({ fromId }) => {
    if (!currentRoom || !rooms.has(currentRoom) || !fromId) return;
    const roomPlayers = rooms.get(currentRoom);
    const me = roomPlayers.get(socket.id);
    const other = roomPlayers.get(fromId);
    if (!me || !other || !socket.data.friendRequests?.delete(fromId)) return;
    io.to(currentRoom).emit('voice-group-reset', { peerIds: [socket.id, fromId] });
    const sharedGroup = other.groupId || me.groupId || `grp-${crypto.randomBytes(16).toString('hex')}`;
    me.groupId = sharedGroup;
    other.groupId = sharedGroup;
    io.to(socket.id).emit('friend-linked', { groupId: sharedGroup, friendId: fromId, friendName: other.nickname || 'Friend' });
    io.to(fromId).emit('friend-linked', { groupId: sharedGroup, friendId: socket.id, friendName: me.nickname || 'Friend' });
    updateGroupLeaders(currentRoom);
  });

  socket.on('join-room', ({ roomId, groupId, player }) => {
    if (currentRoom && rooms.has(currentRoom)) {
      socket.to(currentRoom).emit('voice-group-reset', { peerIds: [socket.id] });
      rooms.get(currentRoom).delete(socket.id);
      updateGroupLeaders(currentRoom);
      socket.to(currentRoom).emit('player-left', socket.id);
      socket.leave(currentRoom);
    }
    currentRoom = roomId || 'cherpulassery-public';
    socket.join(currentRoom);
    if (!rooms.has(currentRoom)) rooms.set(currentRoom, new Map());

    const roomPlayers = rooms.get(currentRoom);
    const slotIndex = roomPlayers.size;
    const spawnX = 1.5 + (slotIndex % 4) * 1.5;
    const spawnZ = 4 + Math.floor(slotIndex / 4) * 1.5;
    const state = {
      ...player,
      id: socket.id,
      groupId: groupId || null,
      x: spawnX,
      y: 0,
      z: spawnZ,
      rotY: 0,
      inShop: false,
      isSeated: false
    };
    roomPlayers.set(socket.id, state);

    // Send existing players in room to newcomer + leader info
    socket.emit('room-state', Array.from(roomPlayers.values(), p => ({
      ...p, groupId: p.groupId && p.groupId === state.groupId ? p.groupId : null
    })));
    updateGroupLeaders(currentRoom);
    // Notify others
    for (const viewer of roomPlayers.values()) {
      if (viewer.id !== socket.id) {
        io.to(viewer.id).emit('player-joined', {
          ...state, groupId: state.groupId && viewer.groupId === state.groupId ? state.groupId : null
        });
      }
    }
  });

  socket.on('leave-group', () => {
    if (!currentRoom || !rooms.has(currentRoom)) return;
    socket.to(currentRoom).emit('voice-group-reset', { peerIds: [socket.id] });
    const p = rooms.get(currentRoom).get(socket.id);
    if (p) p.groupId = null;
    updateGroupLeaders(currentRoom);
  });

  socket.on('player-move', (data) => {
    if (!currentRoom || !rooms.has(currentRoom)) return;
    const roomPlayers = rooms.get(currentRoom);
    const p = roomPlayers.get(socket.id);
    if (!p) return;
    const wasInShop = p.inShop;
    const movement = {};
    for (const field of ['x', 'y', 'z', 'rotY']) {
      if (Number.isFinite(data?.[field])) movement[field] = data[field];
    }
    if (typeof data?.inShop === 'boolean') movement.inShop = data.inShop;
    Object.assign(p, movement);
    socket.to(currentRoom).emit('player-moved', { id: socket.id, ...movement });

    // An unpaid diner leaving triggers a penalty for that table only.
    if (wasInShop && movement.inShop === false) {
      const tId = p.tableId;
      const t = roomTables.get(currentRoom)?.get(tId);
      if (t && t.totalBill > 0 && t.status !== 'paid') {
        const bill = t.totalBill;
        const penalty = bill * 2;
        if (t.timerHandle) clearTimeout(t.timerHandle);
        t.timerHandle = null;
        t.status = 'paid';
        t.totalBill = 0;
        t.payingUserId = null;
        t.payingUserName = null;
        socket.emit('group-penalty', { tableId: tId, penalty });
        io.to(currentRoom).emit('table-paid', { tableId: tId, mode: 'penalty', bill, payerName: p.nickname || 'Player' });
      }
      p.tableId = null;
    }
  });

  socket.on('start-car-ride', () => {
    if (!currentRoom || !rooms.has(currentRoom)) return;
    const roomPlayers = rooms.get(currentRoom);
    const sender = roomPlayers.get(socket.id);
    if (sender && sender.groupId) {
      // Only friends in the same invite group travel together
      const groupMembers = Array.from(roomPlayers.values()).filter((p) => p.groupId === sender.groupId);
      groupMembers.forEach((p, idx) => {
        io.to(p.id).emit('car-ride-started', { slotIndex: idx });
      });
    } else {
      // Solo player travels in their own car without pulling strangers
      io.to(socket.id).emit('car-ride-started', { slotIndex: 0 });
    }
  });

  socket.on('seat-update', ({ seatId, occupied, tableId }) => {
    if (!currentRoom) return;
    const p = rooms.get(currentRoom)?.get(socket.id);
    if (p) {
      p.isSeated = !!occupied;
      if (occupied) p.tableId = tableId;
    }
    socket.to(currentRoom).emit('seat-updated', { seatId, occupied, tableId: p?.tableId, playerId: socket.id });
  });

  // --- Milestone 3: Ordering, Chest Piece Race & Payment ---
  socket.on('place-order', ({ tableId, items }) => {
    if (!currentRoom || tableId === null || tableId === undefined) return;
    const orderRoom = currentRoom;
    const players = rooms.get(currentRoom);
    const player = players?.get(socket.id);
    if (!player?.inShop || !player.isSeated || player.tableId !== tableId) return;
    const leader = player.groupId
      ? Array.from(players.values()).find((p) => p.groupId === player.groupId)
      : player;
    if (leader?.id !== socket.id) return;
    const t = getTableState(currentRoom, tableId);
    if (t.status !== 'idle' && t.status !== 'paid') return;
    if (!Array.isArray(items) || !items.length || items.length > 100) return;
    const city = cities[String(currentRoom).split('-')[0]];
    if (!city) return;
    const prices = new Map();
    for (const category of city.menu.categories) {
      for (const item of category.items) {
        for (const [portion, price] of Object.entries(item.prices)) {
          prices.set(`${item.name} (${portion})`, price);
        }
      }
    }
    const validated = [];
    for (const item of items) {
      const price = prices.get(item?.name);
      if (!price || !Number.isSafeInteger(item.qty) || item.qty < 1 || item.qty > 100) return;
      validated.push({ name: item.name, price, qty: item.qty });
    }
    const totalBill = validated.reduce((sum, item) => sum + item.price * item.qty, 0);
    t.orderItems = validated;
    t.totalBill = totalBill;
    t.status = 'cooking';
    totalOrdersPlaced += 1;
    t.chestWinnerId = null;
    t.chestWinnerName = null;
    if (t.timerHandle) clearTimeout(t.timerHandle);

    io.to(currentRoom).emit('order-cooking', {
      tableId,
      totalBill: t.totalBill,
      items: t.orderItems,
      waitSeconds: 30
    });

    t.timerHandle = setTimeout(() => {
      t.status = 'served';
      t.timerHandle = null;
      io.to(orderRoom).emit('food-served', {
        tableId,
        totalBill: t.totalBill
      });
    }, 30 * 1000);
  });

  socket.on('grab-chest-piece', ({ tableId }) => {
    if (!currentRoom || tableId === null || tableId === undefined) return;
    const t = getTableState(currentRoom, tableId);
    if (t.status !== 'served' || t.chestWinnerId) return;
    const p = rooms.get(currentRoom)?.get(socket.id);
    t.chestWinnerId = socket.id;
    t.chestWinnerName = p?.nickname || 'Player';
    io.to(currentRoom).emit('chest-piece-won', {
      tableId,
      winnerId: socket.id,
      winnerName: t.chestWinnerName
    });
  });

  socket.on('start-paying', ({ tableId }) => {
    if (!currentRoom || tableId === null || tableId === undefined) return;
    const t = getTableState(currentRoom, tableId);
    if (t.payingUserId && t.payingUserId !== socket.id) {
      socket.emit('paying-locked', { tableId, payingUserId: t.payingUserId, payingUserName: t.payingUserName });
      return;
    }
    const p = rooms.get(currentRoom)?.get(socket.id);
    t.payingUserId = socket.id;
    t.payingUserName = p?.nickname || 'Player';
    io.to(currentRoom).emit('paying-status', { tableId, payingUserId: t.payingUserId, payingUserName: t.payingUserName });
  });

  socket.on('cancel-paying', ({ tableId }) => {
    if (!currentRoom || tableId === null || tableId === undefined) return;
    const t = getTableState(currentRoom, tableId);
    if (t.payingUserId === socket.id) {
      t.payingUserId = null;
      t.payingUserName = null;
      io.to(currentRoom).emit('paying-status', { tableId, payingUserId: null, payingUserName: null });
    }
  });

  socket.on('pay-bill', ({ tableId, mode, payerId }) => {
    if (!currentRoom || tableId === null || tableId === undefined) return;
    const t = getTableState(currentRoom, tableId);
    if (t.totalBill <= 0 || t.status === 'paid') return;

    const roomPlayers = rooms.get(currentRoom);
    const requester = roomPlayers?.get(socket.id);
    const diners = roomPlayers ? Array.from(roomPlayers.values()).filter((pl) => pl.inShop && pl.tableId === tableId) : [];
    if (!requester?.inShop || requester.tableId !== tableId || !['alone', 'split', 'spin'].includes(mode)) return;
    if (t.payingUserId && t.payingUserId !== socket.id) return;
    if (mode === 'spin' && !diners.some((p) => p.id === payerId)) return;

    const bill = t.totalBill;
    t.status = 'paid';
    t.totalBill = 0;
    t.payingUserId = null;
    t.payingUserName = null;

    if (mode === 'split' && diners.length > 0) {
      const share = Math.ceil(bill / diners.length);
      diners.forEach((d) => {
        io.to(d.id).emit('bill-paid', { tableId, deducted: share, mode: 'split', payerName: `Split (₹${share} each)` });
      });
      io.to(currentRoom).emit('table-paid', { tableId, mode: 'split', bill, payerName: `Everyone (₹${share} each)` });
    } else {
      const targetId = mode === 'spin' ? payerId : socket.id;
      const payer = roomPlayers?.get(targetId);
      const payerName = payer?.nickname || 'Player';
      io.to(targetId).emit('bill-paid', { tableId, deducted: bill, mode, payerName });
      io.to(currentRoom).emit('table-paid', { tableId, mode, bill, payerName });
    }
  });

  socket.on('player-eating', ({ tableId }) => {
    if (!currentRoom) return;
    socket.to(currentRoom).emit('player-started-eating', { playerId: socket.id, tableId });
  });

  socket.on('try-enter-shop', () => {
    if (!currentRoom || !rooms.has(currentRoom)) return;
    const roomPlayers = rooms.get(currentRoom);
    const insideCount = Array.from(roomPlayers.values()).filter((p) => p.inShop).length;
    if (insideCount >= MAX_SHOP_CAPACITY) {
      socket.emit('shop-full');
    } else {
      const p = roomPlayers.get(socket.id);
      if (p) p.inShop = true;
      socket.emit('shop-enter-ok');
      socket.to(currentRoom).emit('player-moved', { id: socket.id, inShop: true });
    }
  });

  // --- Milestone 4: Friend-Only WebRTC Voice Chat Signaling (scoped to currentRoom) ---
  socket.on('voice-ready', () => {
    const players = rooms.get(currentRoom);
    const sender = players?.get(socket.id);
    if (!sender?.groupId) return;
    for (const peer of players.values()) {
      if (peer.id !== socket.id && peer.groupId === sender.groupId) {
        io.to(peer.id).emit('voice-peer-ready', { peerId: socket.id });
      }
    }
  });

  function sameVoiceGroup(to) {
    const players = rooms.get(currentRoom);
    const sender = players?.get(socket.id);
    const peer = players?.get(to);
    return !!(sender?.groupId && peer && sender.groupId === peer.groupId);
  }

  socket.on('voice-offer', ({ to, sdp }) => {
    if (!sameVoiceGroup(to)) return;
    io.to(to).emit('voice-offer', { from: socket.id, sdp });
  });

  socket.on('voice-answer', ({ to, sdp }) => {
    if (!sameVoiceGroup(to)) return;
    io.to(to).emit('voice-answer', { from: socket.id, sdp });
  });

  socket.on('voice-ice', ({ to, candidate }) => {
    if (!sameVoiceGroup(to)) return;
    io.to(to).emit('voice-ice', { from: socket.id, candidate });
  });

  socket.on('voice-muted', ({ muted }) => {
    if (!currentRoom) return;
    socket.to(currentRoom).emit('voice-peer-muted', { peerId: socket.id, muted: !!muted });
  });

  socket.on('disconnect', () => {
    if (currentRoom && rooms.has(currentRoom)) {
      const roomPlayers = rooms.get(currentRoom);
      roomPlayers.delete(socket.id);
      socket.to(currentRoom).emit('player-left', socket.id);
      updateGroupLeaders(currentRoom);
    }
  });
});

const PORT = process.env.PORT || 3000;
if (Boolean(process.env.SUPABASE_URL) !== Boolean(process.env.SUPABASE_SECRET_KEY)) {
  throw new Error('Set both SUPABASE_URL and SUPABASE_SECRET_KEY');
}
const menuSource = fs.readFileSync(path.join(__dirname, 'src', 'menuData.js'), 'utf8');
const menuModule = import(`data:text/javascript;base64,${Buffer.from(menuSource).toString('base64')}`);
Promise.all([loadUsers(), menuModule]).then(([, menu]) => {
  cities = menu.CITIES;
  if (!accountStore.configured()) console.warn('Using local account storage; data may be lost on redeployment.');
  server.listen(PORT, () => {
    console.log(`Virtual Mandi multiplayer server running on http://localhost:${PORT}`);
  });
}).catch((err) => {
  console.error('Unable to start account storage:', err.message);
  process.exitCode = 1;
});
