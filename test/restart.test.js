const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const http = require('node:http');
const { io } = require('socket.io-client');

test('cloud login, unpaid bill recovery, failed write and server-selected payer', { timeout: 15000 }, async t => {
  const records = new Map();
  let rejectPayment = false;
  const db = http.createServer(async (req, res) => {
    let text = '';
    for await (const chunk of req) text += chunk;
    if (req.headers.apikey !== 'test-only') return res.writeHead(403).end();
    if (req.url.startsWith('/auth/v1/')) {
      const { email } = JSON.parse(text);
      return res.end(JSON.stringify({ access_token: 'test', user: { email, id: 'user1' } }));
    }
    if (req.method === 'GET') return res.end(JSON.stringify([...records.values()]));
    const body = JSON.parse(text);
    if (rejectPayment) return res.writeHead(503).end();
    for (const row of [].concat(body)) records.set(row.account_id, row);
    res.writeHead(201).end();
  });
  db.listen(0, '127.0.0.1');
  await once(db, 'listening');
  t.after(() => db.close());
  const port = 52000 + Math.floor(Math.random() * 9000);
  const url = 'http://127.0.0.1:' + port;
  let server, client;
  async function start() {
    server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(port),
      SUPABASE_URL: 'http://127.0.0.1:' + db.address().port, SUPABASE_SECRET_KEY: 'test-only' } });
    await once(server.stdout, 'data');
    client = io(url, { transports: ['websocket'] });
    await once(client, 'connect');
  }
  async function stop() {
    client?.disconnect();
    if (!server || server.exitCode !== null) return;
    const stopped = once(server, 'exit');
    server.kill();
    await stopped;
  }
  t.after(stop);
  await start();
  const { token } = await (await fetch(url + '/api/auth/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'tester@example.org', password: 'test-only-password' })
  })).json();
  assert.ok(token);
  const join = async event => {
    const result = once(client, event);
    client.emit('authenticate', { token });
    client.emit('join-room', { roomId: 'cherpulassery-public', player: { nickname: 'Tester' } });
    client.emit('try-enter-shop');
    return (await result)[0];
  };
  await join('shop-enter-ok');
  client.emit('seat-update', { seatId: 6, occupied: true });
  const order = once(client, 'order-cooking');
  client.emit('place-order', { tableId: 1, items: [{ name: 'Chicken Mandi (Q)', qty: 2 }] });
  assert.equal((await order)[0].totalBill, 400);
  await stop();
  await start();
  assert.equal((await join('bill-restored')).totalBill, 400);
  const pay = async (mode, event) => {
    const result = once(client, event);
    client.emit('start-paying', { tableId: 1 });
    client.emit('pay-bill', { tableId: 1, mode, payerId: 'stranger' });
    return (await result)[0];
  };
  const account = () => records.get('tester@example.org').account_data;
  rejectPayment = true;
  await pay('alone', 'game-error');
  assert.equal(account().balance, 10000);
  assert.ok(account().pending);
  rejectPayment = false;
  assert.equal((await pay('spin', 'table-paid')).payerName, 'Tester');
  assert.equal(account().balance, 9600);
  assert.equal(account().pending, undefined);
  assert.equal(account().history.length, 1);
  assert.ok(!JSON.stringify(account()).includes(token));
});
