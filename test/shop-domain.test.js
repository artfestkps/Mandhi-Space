const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { validateShop, shopLocation, claimToken } = require('../shop-domain');

test('shop locations are unique and spaced apart', () => {
  const plots = Array.from({ length: 1000 }, (_, i) => shopLocation(i + 1));
  assert.equal(new Set(plots.map(p => `${p.x},${p.z}`)).size, 1000);
  assert.equal(Math.abs(plots[1].x - plots[0].x), 24);
  assert.equal(plots[10].z - plots[0].z, 24);
});

test('menu rejects invalid or duplicate names and prices', () => {
  assert.deepEqual(validateShop('  My Mandhi  ', [{ name: ' Rice ', price: 200 }]), { name: 'My Mandhi', menu: [{ name: 'Rice', price: 200 }] });
  assert.throws(() => validateShop('Shop', [{ name: 'Rice', price: -1 }]));
  assert.throws(() => validateShop('Shop', [{ name: 'Rice', price: 1 }, { name: 'rice', price: 2 }]));
  assert.throws(() => validateShop('Shop', [{ name: 'Rice', price: 1.5 }]));
});

test('claim tokens are unpredictable and stored as hashes', () => {
  const a = claimToken(), b = claimToken();
  assert.notEqual(a.token, b.token);
  assert.equal(a.hash, crypto.createHash('sha256').update(a.token).digest('hex'));
  assert.notEqual(a.token, a.hash);
});
