const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const express = require('express');
const { once } = require('node:events');
const { createInstagramWebhook } = require('../instagram-webhook');

test('webhook verifies setup and signatures before processing SHOP', async t => {
  const events = [];
  const app = express();
  app.use('/hook', createInstagramWebhook({ verifyToken: 'verify-test', appSecret: 'secret-test', professionalId: 'account', handleMessage: async e => events.push(e) }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}/hook`;
  assert.equal((await fetch(`${url}?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=abc`)).status, 403);
  assert.equal(await (await fetch(`${url}?hub.mode=subscribe&hub.verify_token=verify-test&hub.challenge=abc`)).text(), 'abc');
  const body = JSON.stringify({ object: 'instagram', entry: [{ id: 'account', messaging: [{ sender: { id: 'visitor' }, recipient: { id: 'account' }, message: { mid: 'm1', text: 'SHOP' } }] }] });
  assert.equal((await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body })).status, 403);
  const signature = 'sha256=' + crypto.createHmac('sha256', 'secret-test').update(body).digest('hex');
  assert.equal((await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-hub-signature-256': signature }, body })).status, 200);
  assert.deepEqual(events, [{ messageId: 'm1', senderId: 'visitor' }]);
});
