const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { io } = require('socket.io-client');
const { once } = require('node:events');

test('city groups, voice signaling, and table penalties stay isolated', { timeout: 8000 }, async (t) => {
  const port = 32000 + Math.floor(Math.random() * 20000);
  const env = { ...process.env, PORT: String(port) };
  delete env.SUPABASE_URL;
  delete env.SUPABASE_SECRET_KEY;
  const child = spawn(process.execPath, ['server.js'], { env, stdio: 'ignore' });
  t.after(() => child.kill());
  const base = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let n = 0; n < 50; n++) {
    try { if ((await fetch(`${base}/ping`)).ok) { ready = true; break; } } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(ready, 'server started');
  const clients = [0, 1, 2].map(() => io(base, { transports: ['websocket'], forceNew: true }));
  t.after(() => clients.forEach(client => client.disconnect()));
  await Promise.all(clients.map(client => once(client, 'connect')));
  const [a, b, c] = clients;
  const leaders = new Map();
  clients.forEach(client => client.on('leader-changed', ({ leaderId }) => leaders.set(client.id, leaderId)));
  const join = async (client, groupId) => {
    const state = once(client, 'room-state');
    client.emit('join-room', { roomId: 'cherpulassery-test', groupId, player: { nickname: 'Tester' } });
    await state;
  };
  await join(a, 'group-one');
  await join(b, 'group-two');
  await join(c, 'group-one');
  await new Promise(resolve => setTimeout(resolve, 100));
  assert.equal(leaders.get(a.id), a.id);
  assert.equal(leaders.get(b.id), b.id);
  assert.equal(leaders.get(c.id), a.id);
  let sameGroupReady = false;
  let otherGroupReady = false;
  a.on('voice-peer-ready', () => { sameGroupReady = true; });
  b.on('voice-peer-ready', () => { otherGroupReady = true; });
  c.emit('voice-ready');
  await new Promise(resolve => setTimeout(resolve, 150));
  assert.equal(sameGroupReady, true);
  assert.equal(otherGroupReady, false);

  for (const client of clients) {
    const entered = once(client, 'shop-enter-ok');
    client.emit('try-enter-shop');
    await entered;
  }
  a.emit('seat-update', { seatId: 0, occupied: true, tableId: 0 });
  b.emit('seat-update', { seatId: 2, occupied: true, tableId: 1 });
  c.emit('seat-update', { seatId: 1, occupied: true, tableId: 0 });
  const cooked = once(a, 'order-cooking');
  a.emit('place-order', { tableId: 0, items: [{ name: 'Chicken Mandi (Q)', price: 1, qty: 1 }], totalBill: 1 });
  const [order] = await cooked;
  assert.equal(order.totalBill, 200);
  let unrelatedPenalty = false;
  b.on('group-penalty', () => { unrelatedPenalty = true; });
  const penalty = once(a, 'group-penalty');
  a.emit('player-move', { inShop: false });
  const [result] = await penalty;
  assert.equal(result.tableId, 0);
  assert.equal(result.penalty, 400);
  await new Promise(resolve => setTimeout(resolve, 100));
  assert.equal(unrelatedPenalty, false);
});
