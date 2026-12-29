const { test } = require('node:test');
const assert = require('node:assert/strict');

process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SECRET_KEY = 'sb_secret_test_only';
const store = require('../account-store');

test('account store uses server key, reads rows and upserts records', async () => {
  const calls = [];
  global.fetch = async (url, options) => {
    calls.push({ url, options });
    return options.method === 'POST'
      ? new Response(null, { status: 201 })
      : new Response(JSON.stringify([{ account_id: 'player', account_data: { balance: 10 } }]));
  };
  const users = await store.load();
  assert.equal(users.player.balance, 10);
  await store.save('player', users.player);
  assert.equal(calls[1].options.headers.apikey, 'sb_secret_test_only');
  assert.equal(calls[1].options.headers.Authorization, undefined);
  assert.deepEqual(JSON.parse(calls[1].options.body), { account_id: 'player', account_data: { balance: 10 } });
});

test('account store reports database failures', async () => {
  global.fetch = async () => new Response('denied', { status: 403 });
  await assert.rejects(store.load(), /HTTP 403/);
});
