const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const http = require('node:http');
const crypto = require('node:crypto');
const { signClaim, readClaim } = require('../shops-api');

test('claim signatures reject tampering and expired links', () => {
  const token = signClaim('ig:1234', 'test-secret');
  assert.equal(readClaim(token, 'test-secret'), 'ig:1234');
  assert.throws(() => readClaim(token, 'wrong'));
  assert.throws(() => readClaim(token + 'a', 'test-secret'));
  assert.throws(() => readClaim(signClaim('ig:1234', 'test-secret', Date.now() - 1), 'test-secret'));
});

test('shop lifecycle, permissions, transfers, concurrency, uncertain saves and restart', { timeout: 20000 }, async t => {
  const records = new Map();
  const secret = 'c'.repeat(40);
  let failure = null;
  const db = http.createServer(async (req, res) => {
    if (req.method === 'GET') return res.end(JSON.stringify([...records.values()]));
    let text = ''; for await (const chunk of req) text += chunk;
    const body = JSON.parse(text);
    const mode = failure; failure = null;
    if (mode !== 'before') for (const row of [].concat(body)) records.set(row.account_id, row);
    if (mode) return res.writeHead(503).end();
    res.writeHead(201).end();
  });
  db.listen(0, '127.0.0.1'); await once(db, 'listening'); t.after(() => db.close());
  let child, base;
  async function start() {
    child = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: '0',
      SUPABASE_URL: 'http://127.0.0.1:' + db.address().port, SUPABASE_SECRET_KEY: 'test',
      SHOP_CLAIM_SECRET: secret, SHOP_CLAIM_ADMIN_TOKEN: 'a'.repeat(40) } });
    // The child reports its actual allocated port.
    const [output] = await once(child.stdout, 'data');
    base = 'http://127.0.0.1:' + output.toString().match(/localhost:(\d+)/)[1];
  }
  async function stop() { if (child && child.exitCode === null) { const done = once(child, 'exit'); child.kill(); await done; } }
  t.after(stop);
  await start();
  async function request(path, token, body, method = 'POST') {
    const response = await fetch(base + '/api/' + path, { method: body === undefined ? 'GET' : method,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: response.status, data: await response.json() };
  }
  const owner = (await request('auth/guest', '', { nickname: 'Owner' })).data;
  const buyer = (await request('auth/guest', '', { nickname: 'Buyer' })).data;
  const stranger = (await request('auth/guest', '', { nickname: 'Other' })).data;
  assert.equal((await request('shops')).status, 401);
  assert.equal((await fetch(base + '/api/shop-claims', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ instagramUserId: '5678' }) })).status, 403);
  const issued = await request('shop-claims', 'a'.repeat(40), { instagramUserId: '5678' });
  assert.equal(issued.status, 200);
  const claim = new URL(issued.data.path, base).searchParams.get('claim');
  assert.equal(readClaim(claim, secret), 'ig:5678');
  const shop = (await request('shops/claim', owner.token, { token: claim })).data;
  assert.equal(shop.slot, 1);
  assert.equal((await request('shops/claim', owner.token, { token: claim })).data.id, shop.id);
  assert.equal((await request('shops/claim', stranger.token, { token: claim })).status, 409);
  assert.equal((await request('shops/claim', buyer.token, { token: claim + 'x' })).status, 400);
  const [other1, other2] = await Promise.all([request('shops/claim', buyer.token, {}), request('shops/claim', stranger.token, {})]);
  assert.notEqual(other1.data.slot, other2.data.slot);
  const edit = { name: 'Owner Kitchen', revision: 1, menu: [{ name: 'Rice', price: 250 }] };
  assert.equal((await request('shops/' + shop.id, buyer.token, edit, 'PUT')).status, 403);
  assert.equal((await request('shops/' + shop.id, owner.token, { ...edit, menu: [{ name: 'Rice', price: -2 }] }, 'PUT')).status, 400);
  assert.equal((await request('shops/' + shop.id, owner.token, edit, 'PUT')).status, 200);
  assert.equal((await request('shops/' + shop.id, owner.token, edit, 'PUT')).status, 409);
  const pay = 'shops/' + shop.id + '/pay';
  const order = { requestId: crypto.randomUUID(), sequence: 1, revision: 2, items: [{ index: 0, quantity: 2 }], amount: 1, owner: buyer.guestId };
  assert.equal((await request(pay, owner.token, order)).status, 400);
  assert.equal((await request(pay, buyer.token, { ...order, revision: 1 })).status, 409);
  assert.equal((await request(pay, buyer.token, { ...order, items: [{ index: 10, quantity: 1 }] })).status, 400);
  assert.equal((await request(pay, buyer.token, { ...order, items: [{ index: 0, quantity: -1 }] })).status, 400);
  const paid = await Promise.all([request(pay, buyer.token, order), request(pay, buyer.token, order)]);
  assert.ok(paid.every(r => r.status === 200));
  assert.equal(paid[0].data.receipt.amount, 500);
  const profile = async token => (await request('auth/me', token)).data.user;
  assert.equal((await profile(buyer.token)).balance, 9500);
  assert.equal((await profile(owner.token)).balance, 10500);
  assert.equal((await request(pay, buyer.token, { ...order, requestId: crypto.randomUUID() })).status, 409);
  const next = { ...order, requestId: crypto.randomUUID(), sequence: 2 };
  failure = 'after'; // Commit happened, but the caller sees a failed response.
  assert.equal((await request(pay, buyer.token, next)).status, 503);
  assert.equal((await request(pay, buyer.token, next)).status, 200);
  assert.equal((await profile(buyer.token)).balance, 9000);
  assert.equal((await profile(owner.token)).balance, 11000);
  failure = 'before';
  const third = { ...order, requestId: crypto.randomUUID(), sequence: 3 };
  assert.equal((await request(pay, buyer.token, third)).status, 503);
  assert.equal((await request(pay, buyer.token, third)).status, 200);
  assert.equal((await profile(buyer.token)).balance, 8500);
  await stop(); await start();
  assert.equal((await request(pay, buyer.token, third)).status, 200);
  assert.equal((await profile(buyer.token)).balance, 8500);
  assert.equal((await profile(owner.token)).balance, 11500);
  assert.equal((await profile(owner.token)).history[0].mode, 'shop-income');
  const restored = await request('shops/' + shop.id, buyer.token);
  assert.equal(restored.data.shop.name, 'Owner Kitchen');
  assert.equal(restored.data.shop.isOwner, false);
  assert.equal('owner_account' in restored.data.shop, false);
  assert.equal('claimSubject' in restored.data.shop, false);
  assert.equal(restored.data.sequence, 4);
  // Both debits and credits survive restart; no coins are minted by the transfer.
  assert.equal((await profile(buyer.token)).balance + (await profile(owner.token)).balance, 20000);
  await request('shops/' + shop.id, owner.token, { ...edit, revision: 2, menu: [{ name: 'Premium', price: 100000 }] }, 'PUT');
  const declined = await request(pay, buyer.token, { ...order, requestId: crypto.randomUUID(), sequence: 4, revision: 3 });
  assert.equal(declined.status, 400);
  assert.equal((await profile(buyer.token)).balance, 8500);
  assert.equal((await profile(owner.token)).balance, 11500);
});
