const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { verifySignature, shopMessages } = require('../instagram-events');

test('webhook rejects tampered payloads and malformed signatures', () => {
  const body = Buffer.from('{"object":"instagram"}');
  const signature = 'sha256=' + crypto.createHmac('sha256', 'test-secret').update(body).digest('hex');
  assert.equal(verifySignature(body, signature, 'test-secret'), true);
  assert.equal(verifySignature(Buffer.from('{}'), signature, 'test-secret'), false);
  assert.equal(verifySignature(body, 'sha256=bad', 'test-secret'), false);
});

test('only SHOP messages sent to the configured account qualify', () => {
  const payload = { object: 'instagram', entry: [{ id: 'account', messaging: [
    { sender: { id: 'visitor' }, recipient: { id: 'account' }, message: { mid: 'msg-1', text: ' shop ' } },
    { sender: { id: 'visitor' }, recipient: { id: 'account' }, message: { mid: 'msg-2', text: 'SHOP', is_echo: true } },
    { sender: { id: 'visitor' }, recipient: { id: 'other' }, message: { mid: 'msg-3', text: 'SHOP' } }
  ] }] };
  assert.deepEqual(shopMessages(payload, 'account'), [{ messageId: 'msg-1', senderId: 'visitor' }]);
  assert.deepEqual(shopMessages(payload, 'other'), []);
});
