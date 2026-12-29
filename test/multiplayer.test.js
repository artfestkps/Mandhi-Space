const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { io } = require('socket.io-client');
const { once } = require('node:events');

test('city groups, voice signaling, and table penalties stay isolated', { timeout: 8000 }, async (t) => {
  const port = 32000 + Math.floor(Math.random() * 20000);
  const fs = require('node:fs');
  const dir = fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'mandhi-'));
  const env = { MANDHI_DATA_DIR: dir, ...process.env, PORT: String(port) };
  delete env.SUPABASE_URL;
  delete env.SUPABASE_SECRET_KEY;
  const child = spawn(process.execPath, ['server.js'], { env, stdio: 'inherit' });
  t.after(async () => {
    const done = once(child, 'exit');
    child.kill();
    await done;
    fs.unlinkSync(dir + '/users.json');
    fs.rmdirSync(dir);
  });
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
  const accounts = [];
  for (const client of clients) {
    const data = await (await fetch(base + '/api/auth/guest', { method: 'POST' })).json();
    accounts.push(data);
    const synced = once(client, 'account-sync');
    client.emit('authenticate', { token: data.token });
    await synced;
  }
  const profile = async i => (await (await fetch(base + '/api/auth/me', {
    headers: { Authorization: 'Bearer ' + accounts[i].token }
  })).json()).user;
  assert.equal((await fetch(base + '/api/history/add', { method: 'POST' })).status, 404);
  const leaders = new Map();
  clients.forEach(client => client.on('leader-changed', ({ leaderId }) => leaders.set(client.id, leaderId)));
  const join = async (client, groupId) => {
    const state = once(client, 'room-state');
    client.emit('join-room', { roomId: 'cherpulassery-public', groupId, player: { nickname: 'Tester' } });
    await state;
  };
  await join(a, 'grp-' + 'a'.repeat(32));
  await join(b, 'grp-' + 'b'.repeat(32));
  await join(c, 'grp-' + 'a'.repeat(32));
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
  a.emit('player-move', { inShop: false });
  a.emit('seat-update', { seatId: 0, occupied: true, tableId: 0 });
  b.emit('seat-update', { seatId: 5, occupied: true, tableId: 1 });
  c.emit('seat-update', { seatId: 1, occupied: true, tableId: 0 });
  await new Promise(resolve => setTimeout(resolve, 80));
  const cooked = once(a, 'order-cooking');
  a.emit('place-order', { tableId: 0, items: [{ name: 'Chicken Mandi (Q)', price: 1, qty: 1 }], totalBill: 1 });
  const [order] = await cooked;
  assert.equal(order.totalBill, 200);
  let unrelatedPenalty = false;
  b.on('group-penalty', () => { unrelatedPenalty = true; });
  const penalty = once(a, 'group-penalty');
  a.emit('exit-shop');
  const [result] = await penalty;
  assert.equal(result.tableId, 0);
  assert.equal(result.penalty, 400);
  await new Promise(resolve => setTimeout(resolve, 100));
  assert.equal(unrelatedPenalty, false);
  assert.equal((await profile(0)).balance, 9600);
  assert.equal((await profile(2)).balance, 10000);
  const request = once(c, 'friend-request-received');
  a.emit('friend-request', { toId: c.id });
  await request;
  const linked = once(a, 'friend-linked');
  c.emit('friend-accept', { fromId: a.id });
  await linked;
  assert.deepEqual((await profile(0)).friends, ['Tester']);
  assert.deepEqual((await profile(2)).friends, ['Tester']);
  const back = once(a, 'shop-enter-ok');
  a.emit('try-enter-shop');
  await back;
  a.emit('seat-update', { seatId: 0, occupied: true });
  const orderAgain = once(c, 'order-cooking');
  a.emit('place-order', { tableId: 0, items: [{ name: 'Chicken Mandi (Q)', qty: 1 }] });
  await orderAgain;
  b.emit('start-paying', { tableId: 0 });
  b.emit('pay-bill', { tableId: 0, mode: 'alone' });
  a.emit('seat-update', { seatId: 0, occupied: false });
  const paid = once(c, 'table-paid');
  a.emit('start-paying', { tableId: 0 });
  for (let i = 0; i < 2; i++) a.emit('pay-bill', { tableId: 0, mode: 'split' });
  assert.equal((await paid)[0].mode, 'split');
  assert.equal((await profile(0)).balance, 9500);
  assert.equal((await profile(2)).balance, 9900);
  assert.equal((await profile(1)).balance, 10000);
  assert.equal((await profile(0)).history.length, 2);
});
