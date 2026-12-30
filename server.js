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
const DATA_DIR = process.env.MANDHI_DATA_DIR || path.join(__dirname, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

let users = Object.create(null); // email -> { email, passwordHash, salt, nickname, balance, history }
const sessions = new Map();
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
    const op = writes.then(async () => {
      if (reloadBeforeWrite) { await loadUsers(); reloadBeforeWrite = false; }
      if (users[id]) throw Error('Account already exists');
      if (accountStore.configured()) {
        try { await accountStore.create(id, user); }
        catch (error) { reloadBeforeWrite = true; throw error; }
      } else await saveUser(id, user);
      users[id] = user;
    });
    writes = op.catch(() => {});
    await op;
  } finally {
    accountCreations.delete(id);
  }
}

// Single game instance. Serialize changes so a friend update cannot overwrite a payment.
let writes = Promise.resolve();
let reloadBeforeWrite = false;
function change(ids, mutate) {
  const op = writes.then(async () => {
    // A timed-out HTTP write may have committed. Reconcile before any later write.
    if (reloadBeforeWrite) {
      await loadUsers();
      reloadBeforeWrite = false;
    }
    const records = Object.create(null);
    for (const id of new Set(typeof ids === 'function' ? ids() : ids)) {
      if (!users[id]) throw Error('Missing account');
      records[id] = structuredClone(users[id]);
    }
    mutate(records);
    if (accountStore.configured()) {
      try { await accountStore.saveBatch(records); }
      catch (error) { reloadBeforeWrite = true; throw error; }
    }
    else {
      fs.writeFileSync(USERS_FILE + '.tmp', JSON.stringify({ ...users, ...records }));
      fs.renameSync(USERS_FILE + '.tmp', USERS_FILE);
    }
    Object.assign(users, records);
  });
  writes = op.catch(() => {});
  return op;
}

const digest = token => crypto.createHash('sha256').update(token).digest('hex');
function identify(token) {
  if (typeof token !== 'string' || token.length !== 48) return;
  const hash = digest(token);
  const id = sessions.get(hash);
  if (id && users[id]?.sessions?.some(s => s.hash === hash && s.until > Date.now())) return id;
}

async function issue(id, res) {
  const token = crypto.randomBytes(24).toString('hex');
  const hash = digest(token);
  try {
    await change([id], rows => {
      const u = rows[id];
      u.sessions = [{ hash, until: Date.now() + 30 * 86400000 },
        ...(u.sessions || []).filter(s => s.until > Date.now()).slice(0, 4)];
    });
    sessions.set(hash, id);
    res.json({ token, guestId: users[id].isGuest ? id : undefined, user: sanitizeUser(users[id]) });
  } catch { res.status(503).json({ error: 'Could not save session. Please retry.' }); }
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 32).toString('hex');
}

function sanitizeUser(u) {
  return {
    email: u.email, isGuest: !!u.isGuest,
    friends: (u.friends || []).map(id => users[id]?.nickname || 'Friend'),
    nickname: u.nickname,
    balance: u.balance,
    history: u.history || []
  };
}

app.post(['/api/auth/login', '/api/auth/register'], async (req, res) => {
  const register = req.path.endsWith('register');
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const nickname = String(req.body?.nickname || 'Player').trim().slice(0, 16) || 'Player';
  if (!/^[^@\s]+@[^@\s]+$/.test(email) || email.length > 254 || password.length > 1024 ||
      (register && password.length < 8)) return res.status(400).json({ error: 'Enter a valid email and use at least 8 characters for new passwords.' });
  const old = users[email];
  if (register && old) return res.status(409).json({ error: 'Account already exists. Please sign in.' });
  let credentials;
  if (accountStore.configured() && !old?.passwordHash) {
    let authId;
    try { authId = await accountStore.signIn(email, password, register); }
    catch { return res.status(401).json({ error: 'Check your email, password and confirmation status, then retry.' }); }
    if (!authId) return res.status(403).json({ error: 'Confirm your email, then return here to sign in.' });
    if (old && old.authId !== authId) return res.sendStatus(403);
    credentials = { authId };
  } else if (register) {
    const salt = crypto.randomBytes(16).toString('hex');
    credentials = { salt, passwordHash: hashPassword(password, salt) };
  } else if (!old?.salt || hashPassword(password, old.salt) !== old.passwordHash) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  if (!old) {
    try { await createUser(email, { email, ...credentials, nickname, balance: 10000, history: [] }); }
    catch { return res.status(409).json({ error: 'Could not create account. Try signing in again.' }); }
  }
  return issue(email, res);
});

app.post('/api/auth/guest', async (req, res) => {
  const existingId = String(req.body?.guestId || '').trim().toLowerCase();
  const key = users[existingId]?.isGuest && /^guest-[a-f0-9]{16}$|^guest-[a-f0-9]{64}$/.test(existingId) ? existingId : `guest-${crypto.randomBytes(32).toString('hex')}`;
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
  return issue(key, res);
});

app.get('/api/auth/me', (req, res) => {
  const id = identify(req.headers.authorization?.replace('Bearer ', ''));
  if (!id) return res.status(401).json({ error: 'Not signed in.' });
  res.json({ user: sanitizeUser(users[id]) });
});

app.post('/api/auth/logout', async (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  const id = identify(token);
  if (id) {
    const hash = digest(token);
    try { await change([id], rows => { rows[id].sessions = rows[id].sessions.filter(s => s.hash !== hash); }); }
    catch { return res.sendStatus(503); }
    sessions.delete(hash);
    for (const client of io.sockets.sockets.values()) if (client.data.token === token) client.disconnect();
  }
  res.sendStatus(204);
});

const rooms = new Map(); // roomId -> Map<socketId, playerState>
const roomTables = new Map(); // city:table -> open order
const MAX_SHOP_CAPACITY = 30;

function updateGroupLeaders(roomId) {
  const players = rooms.get(roomId);
  if (!players) return;
  for (const player of players.values()) {
    const leader = player.groupId
      ? Array.from(players.values()).find((other) => other.groupId === player.groupId)
      : player;
    const peers = [...players.values()].filter(p => player.groupId && p.groupId === player.groupId).map(p => p.id);
    io.to(player.id).emit('leader-changed', { leaderId: leader.id, peers, group: player.groupId });
  }
}

const bills = new Map(); // account -> shared order, independent of socket/seat changes
const active = new Map();
require('./shops-api').mountShops(app, {
  users: () => users, identify, change,
  notify: id => active.get(id)?.emit('account-sync', sanitizeUser(users[id]))
});
function sendBill(t, name, payload) {
  for (const id of t.ids) active.get(id)?.emit(name, { tableId: t.tableId, ...payload });
}
function unlock(t) {
  clearTimeout(t.lockTimer);
  t.lock = null;
  sendBill(t, 'paying-status', { payingUserId: null });
}

async function settle(t, id, mode) {
  if (!t || t.busy || !t.ids.includes(id)) return;
  t.busy = true;
  const penalty = mode === 'penalty_2x';
  const payer = mode === 'spin' ? t.ids[crypto.randomInt(t.ids.length)] : id;
  const payers = mode === 'split' ? t.ids : [payer];
  const amount = t.totalBill * (penalty ? 2 : 1);
  try {
    await change(t.ids, rows => {
      for (const key of t.ids) {
        if (rows[key].pending?.id !== t.id) throw Error('Order changed');
        delete rows[key].pending;
      }
      payers.forEach((key, index) => {
        const u = rows[key];
        const share = Math.floor(amount / payers.length) + Number(index < amount % payers.length);
        if (!penalty && u.balance < share) throw Error('Insufficient coins');
        const debit = Math.min(u.balance, share);
        u.balance -= debit;
        u.history = [{ date: new Date().toLocaleString('en-IN'), shop: t.shop, amount: debit, mode, order: t.id },
          ...(u.history || [])].slice(0, 30);
      });
    });
  } catch (err) {
    t.busy = false;
    unlock(t);
    if (!penalty && t.exited) return settle(t, t.exited, 'penalty_2x');
    sendBill(t, 'game-error', { message: err.message === 'Insufficient coins' ? 'Insufficient coins. Choose another payment method.' : 'Payment could not be saved. Please retry.' });
    return;
  }
  clearTimeout(t.timer);
  clearTimeout(t.lockTimer);
  if (roomTables.get(t.key) === t) roomTables.delete(t.key);
  for (const key of t.ids) {
    bills.delete(key);
    active.get(key)?.emit('account-sync', sanitizeUser(users[key]));
  }
  if (penalty) active.get(id)?.emit('group-penalty', { tableId: t.tableId, penalty: users[id].history[0].amount });
  sendBill(t, 'table-paid', { mode, bill: t.totalBill, payerName: mode === 'split' ? 'Everyone' : t.names[t.ids.indexOf(payer)],
    winnerIndex: t.ids.indexOf(payer), names: t.names });
}

function releaseVacantTable(t) {
  if (!t || t.busy || t.ready > Date.now() || roomTables.get(t.key) !== t) return;
  const players = rooms.get(t.room);
  if (!t.ids.some(id => players?.get(active.get(id)?.id)?.inShop)) roomTables.delete(t.key);
}

function remember(order) {
  const t = { ...order };
  // Unattended bills remain payable without reserving a physical table forever.
  if (order.ready > Date.now()) roomTables.set(t.key, t);
  for (const id of t.ids) bills.set(id, t);
  if (order.ready > Date.now()) t.timer = setTimeout(() => {
    sendBill(t, 'food-served', { totalBill: t.totalBill, count: t.ids.length });
    releaseVacantTable(t);
  }, t.ready - Date.now());
  return t;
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
  const guestUsersCount = allUsers.filter(u => u.isGuest).length;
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

  let account;
  const me = () => rooms.get(currentRoom)?.get(socket.id);
  const fail = message => socket.emit('game-error', { message });
  // Validate at dispatch time: several packets may arrive in one transport frame.
  function onGame(event, handler) {
    socket.on(event, arg => {
      if (arg !== undefined && (!arg || typeof arg !== 'object')) return;
      if (!account || identify(socket.data.token) !== account) return socket.emit('login-required');
      return handler(arg);
    });
  }
  socket.on('authenticate', data => {
    const token = data?.token;
    const id = identify(token);
    if (!id || (account && account !== id)) return socket.emit('login-required');
    const previous = active.get(id);
    if (previous && previous !== socket) previous.disconnect();
    socket.data.token = token;
    account = id;
    active.set(id, socket);
    socket.emit('account-sync', sanitizeUser(users[id]));
  });

  function releaseSeat() {
    const p = me();
    if (!p?.isSeated) return;
    socket.to(currentRoom).emit('seat-updated', { seatId: p.seatId, occupied: false, playerId: socket.id, tableId: null });
    p.isSeated = false;
    p.seatId = p.tableId = null;
  }
  function leave() {
    releaseSeat();
    const t = bills.get(account);
    if (t?.lock === socket.id && !t.busy) unlock(t);
    if (!currentRoom) return;
    const players = rooms.get(currentRoom);
    players.delete(socket.id);
    releaseVacantTable(t);
    socket.to(currentRoom).emit('player-left', socket.id);
    socket.leave(currentRoom);
    updateGroupLeaders(currentRoom);
    if (!players.size) rooms.delete(currentRoom);
  }

  socket.on('register-visitor', data => {
    const visitorId = typeof data?.visitorId === "string" && data.visitorId.slice(0, 64);
    if (visitorId) uniqueVisitors.add(`vid:${visitorId}`);
  });

  // Public chat within the current city room
  onGame('public-chat', ({ text } = {}) => {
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
  onGame('friend-request', ({ toId } = {}) => {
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

  onGame('friend-decline', ({ fromId } = {}) => socket.data.friendRequests?.delete(fromId));
  onGame('friend-accept', async ({ fromId } = {}) => {
    const other = rooms.get(currentRoom)?.get(fromId);
    const self = me();
    const peer = io.sockets.sockets.get(fromId);
    if (!other || !self || !peer || !socket.data.friendRequests?.delete(fromId)) return;
    const id = identify(peer.data.token);
    if (!id || id === account) return;
    try {
      await change([account, id], rows => {
        for (const [key, friend, name] of [[account, id, self.nickname], [id, account, other.nickname]]) {
          rows[key].friends = [...new Set([...(rows[key].friends || []), friend])];
          rows[key].nickname = name;
        }
      });
    } catch { return fail('Friendship could not be saved. Please retry.'); }
    for (const key of [account, id]) active.get(key)?.emit('account-sync', sanitizeUser(users[key]));
    if (me() !== self || rooms.get(currentRoom)?.get(fromId) !== other) return;
    io.to(currentRoom).emit('voice-group-reset', { peerIds: [socket.id, fromId] });
    self.groupId = other.groupId = other.groupId || self.groupId || 'grp-' + crypto.randomUUID();
    socket.emit('friend-linked', { groupId: self.groupId, friendId: fromId, friendName: other.nickname });
    peer.emit('friend-linked', { groupId: self.groupId, friendId: socket.id, friendName: self.nickname });
    updateGroupLeaders(currentRoom);
  });

  onGame('join-room', ({ roomId, groupId, player } = {}) => {
    if (!['cherpulassery-public', 'perinthalmanna-public'].includes(roomId)) return;
    const t = bills.get(account);
    if (t && t.room !== roomId) return socket.emit('restore-city', t.room.split('-')[0]);
    leave();
    currentRoom = roomId;
    socket.join(currentRoom);
    if (!rooms.has(currentRoom)) rooms.set(currentRoom, new Map());

    const roomPlayers = rooms.get(currentRoom);
    const slotIndex = roomPlayers.size;
    const spawnX = 1.5 + (slotIndex % 4) * 1.5;
    const spawnZ = 4 + Math.floor(slotIndex / 4) * 1.5;
    const state = {
      nickname: String(player?.nickname || 'Player').trim().slice(0,16),
      ...Object.fromEntries(['gender','outfit','skinTone','hairStyle'].filter(k =>
        typeof player?.[k] === 'string' && player[k].length < 40 || Number.isFinite(player?.[k])).map(k => [k, player[k]])),
      id: socket.id,
      groupId: typeof groupId === 'string' && /^grp-[a-z0-9-]{32,64}$/i.test(groupId) ? groupId : null,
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
    for (const p of roomPlayers.values()) if (p.isSeated) socket.emit('seat-updated', { seatId: p.seatId, occupied: true, tableId: p.tableId, playerId: p.id });
    if (t) socket.emit('bill-restored', { tableId: t.tableId, totalBill: t.totalBill, count: t.ids.length });
    // Notify others
    for (const viewer of roomPlayers.values()) {
      if (viewer.id !== socket.id) {
        io.to(viewer.id).emit('player-joined', {
          ...state, groupId: state.groupId && viewer.groupId === state.groupId ? state.groupId : null
        });
      }
    }
  });

  onGame('create-circle', ({ groupId } = {}) => {
    if (!me() || me().groupId || typeof groupId !== 'string' || !/^grp-[a-f0-9-]{36}$/i.test(groupId)) return;
    me().groupId = groupId;
    updateGroupLeaders(currentRoom);
  });

  onGame('leave-group', () => {
    if (!currentRoom || !rooms.has(currentRoom)) return;
    socket.to(currentRoom).emit('voice-group-reset', { peerIds: [socket.id] });
    const p = rooms.get(currentRoom).get(socket.id);
    if (p) p.groupId = null;
    updateGroupLeaders(currentRoom);
  });

  onGame('player-move', (data) => {
    if (!currentRoom || !rooms.has(currentRoom)) return;
    const roomPlayers = rooms.get(currentRoom);
    const p = roomPlayers.get(socket.id);
    if (!p) return;
    const movement = {};
    for (const field of ['x', 'y', 'z', 'rotY']) {
      if (Number.isFinite(data?.[field])) movement[field] = data[field];
    }
    Object.assign(p, movement);
    socket.to(currentRoom).emit('player-moved', { id: socket.id, ...movement });
  });

  onGame('exit-shop', () => {
    if (!me()?.inShop) return;
    releaseSeat();
    me().inShop = false;
    socket.to(currentRoom).emit('player-moved', { id: socket.id, inShop:false });
    const t = bills.get(account);
    if (t?.busy) t.exited ||= account;
    else if(t) settle(t,account,'penalty_2x');
  });
  onGame('start-car-ride', () => {
    if (!currentRoom || !rooms.has(currentRoom)) return;
    const roomPlayers = rooms.get(currentRoom);
    const sender = roomPlayers.get(socket.id);
    if (sender?.inShop) return;
    if (sender && sender.groupId) {
      // Only friends in the same invite group travel together
      const groupMembers = Array.from(roomPlayers.values()).filter((p) => !p.inShop && p.groupId === sender.groupId);
      groupMembers.forEach((p, idx) => {
        io.to(p.id).emit('car-ride-started', { slotIndex: idx });
      });
    } else {
      // Solo player travels in their own car without pulling strangers
      io.to(socket.id).emit('car-ride-started', { slotIndex: 0 });
    }
  });

  onGame('seat-update', ({ seatId, occupied } = {}) => {
    const p = me();
    if (!p?.inShop) return socket.emit('seat-rejected', { seatId });
    if (!occupied) return releaseSeat();
    if (!Number.isInteger(seatId)) return;
    const tableId = Math.floor(seatId / 5);
    const key = currentRoom + ':' + tableId;
    const open = bills.get(account);
    const t = roomTables.get(key) || (open?.key === key ? open : null);
    if (!Number.isInteger(seatId) || seatId < 0 || seatId >= 30 || p.isSeated ||
        (t && !t.ids.includes(account)) || (bills.has(account) && bills.get(account) !== t) ||
        [...rooms.get(currentRoom).values()].some(other => other.seatId === seatId)) {
      return socket.emit('seat-rejected', { seatId });
    }
    if (t) roomTables.set(key, t);
    Object.assign(p, { seatId, tableId, isSeated: true });
    socket.emit('seat-confirmed', { seatId, tableId });
    socket.to(currentRoom).emit('seat-updated', { seatId, occupied, tableId, playerId: socket.id });
    if (t && !t.eaten && t.ready <= Date.now()) socket.emit('food-served', { tableId, totalBill: t.totalBill, count: t.winner ? 1 : t.ids.length });
  });

  onGame('place-order', async ({ tableId, items } = {}) => {
    const players = rooms.get(currentRoom);
    const player = me();
    if (!Number.isInteger(tableId)) return;
    const key = currentRoom + ':' + tableId;
    if (!player?.isSeated || player.tableId !== tableId) return fail('Please stand and sit again to confirm your seat.');
    if (roomTables.has(key)) return fail('This table already has an order. Please settle its bill first.');
    if (player.groupId && [...players.values()].find(p => p.groupId === player.groupId) !== player)
      return fail('Ask your friend-circle leader to order, or leave the circle to dine alone.');
    const diners = [...players.values()].filter(p => p.isSeated && p.tableId === tableId &&
      (p === player || player.groupId && p.groupId === player.groupId));
    const ids = diners.map(p => identify(io.sockets.sockets.get(p.id)?.data.token));
    if (ids.some(id => !id || bills.has(id))) return fail('Please settle the existing bill first.');
    if (!Array.isArray(items) || !items.length || items.length > 100) return fail('Check the order.');
    const city = cities[currentRoom.split('-')[0]];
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
      if (!price || !Number.isSafeInteger(item.qty) || item.qty < 1 || item.qty > 100) return fail('Choose 1–100 portions per item.');
      validated.push({ name: item.name, price, qty: item.qty });
    }
    const totalBill = validated.reduce((sum, item) => sum + item.price * item.qty, 0);
    if (!ids.some(id => users[id].balance >= totalBill) &&
        !ids.every((id, i) => users[id].balance >= Math.floor(totalBill / ids.length) + Number(i < totalBill % ids.length))) return fail('Your table needs more coins.');
    const order = { id: crypto.randomUUID(), key, tableId, room: currentRoom, ids,
      names: diners.map(p => p.nickname), totalBill, shop: city.openShop.name, ready: Date.now() + 30000 };
    const t = remember(order);
    t.busy = true;
    try {
      await change(ids, rows => {
        for (const id of ids) rows[id].pending = order;
      });
    } catch {
      clearTimeout(t.timer);
      roomTables.delete(key);
      ids.forEach(id => bills.delete(id));
      return fail('The order could not be saved. Please retry.');
    }
    t.busy = false;
    totalOrdersPlaced++;
    sendBill(t, 'order-cooking', { totalBill, waitSeconds: Math.max(1, Math.ceil((t.ready - Date.now()) / 1000)), count: ids.length });
    if (t.exited) settle(t, t.exited, 'penalty_2x');
  });

  function myBill(tableId) {
    const t = bills.get(account);
    if (me()?.inShop && t && !t.busy && t.room === currentRoom && t.tableId === tableId) return t;
  }
  onGame('grab-chest-piece', ({ tableId } = {}) => {
    const t = myBill(tableId);
    if (!t || t.ready > Date.now() || t.eaten || t.winner || !me().isSeated ||
        t.ids.filter(id => rooms.get(currentRoom).get(active.get(id)?.id)?.isSeated).length < 2) return;
    t.winner = socket.id;
    sendBill(t, 'chest-piece-won', { winnerId: socket.id, winnerName: me().nickname });
  });
  onGame('player-eating', ({ tableId } = {}) => {
    const t = myBill(tableId);
    if (!t || t.ready > Date.now() || t.eaten || !me().isSeated) return;
    t.eaten = true;
    sendBill(t, 'player-started-eating', { playerId: socket.id });
  });
  onGame('start-paying', ({ tableId } = {}) => {
    const t = myBill(tableId);
    if (!t) return fail('No available bill.');
    if (t.lock && t.lock !== socket.id) return socket.emit('paying-locked', { payingUserName: t.lockName });
    t.lock = socket.id;
    t.lockName = me().nickname;
    clearTimeout(t.lockTimer);
    t.lockTimer = setTimeout(() => { if (!t.busy) unlock(t); }, 60000);
    sendBill(t, 'paying-status', { payingUserId: socket.id, payingUserName: t.lockName });
  });
  onGame('cancel-paying', ({ tableId } = {}) => {
    const t = myBill(tableId);
    if (t?.lock === socket.id) unlock(t);
  });
  onGame('pay-bill', ({ tableId, mode } = {}) => {
    const t = myBill(tableId);
    if (!t || t.lock !== socket.id || !['alone','split','spin'].includes(mode)) return;
    settle(t, account, mode);
  });

  onGame('try-enter-shop', () => {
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
  onGame('voice-ready', () => {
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

  onGame('voice-offer', ({ to, sdp } = {}) => {
    if (!sameVoiceGroup(to)) return;
    io.to(to).emit('voice-offer', { from: socket.id, sdp });
  });

  onGame('voice-answer', ({ to, sdp } = {}) => {
    if (!sameVoiceGroup(to)) return;
    io.to(to).emit('voice-answer', { from: socket.id, sdp });
  });

  onGame('voice-ice', ({ to, candidate } = {}) => {
    if (!sameVoiceGroup(to)) return;
    io.to(to).emit('voice-ice', { from: socket.id, candidate });
  });

  socket.on('disconnect', () => {
    leave();
    if (active.get(account) === socket) active.delete(account);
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
  for (const [id, user] of Object.entries(users)) {
    if (user.pending && !bills.has(id)) remember(user.pending);
    for (const s of user.sessions || []) if (s.until > Date.now()) sessions.set(s.hash, id);
  }
  if (!accountStore.configured()) console.warn('Using local account storage; data may be lost on redeployment.');
  server.listen(PORT, () => {
    console.log(`Virtual Mandi multiplayer server running on http://localhost:${server.address().port}`);
  });
}).catch((err) => {
  console.error('Unable to start account storage:', err.message);
  process.exitCode = 1;
});
