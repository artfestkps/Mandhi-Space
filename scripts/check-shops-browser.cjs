// Explicit browser check; kept separate from the portable Node test suite.
const { chromium } = require('playwright-core');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mandhi-browser-'));
  const env = { ...process.env, PORT: '0', MANDHI_DATA_DIR: dir, SHOP_CLAIM_SECRET: 'local-browser-test-secret-only' };
  delete env.SUPABASE_URL; delete env.SUPABASE_SECRET_KEY;
  const server = spawn(process.execPath, ['server.js'], { env });
  let browser;
  try {
    const [output] = await once(server.stdout, 'data');
    const base = 'http://127.0.0.1:' + output.toString().match(/localhost:(\d+)/)[1];
    browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
    const errors = [];
    const owner = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    owner.on('pageerror', e => errors.push(e.message));
    await owner.goto(base + '/shops');
    await owner.getByRole('button', { name: 'Continue as guest' }).click();
    await owner.getByRole('button', { name: 'Open my shop' }).click();
    await owner.getByRole('button', { name: 'Edit shop and menu' }).click();
    const editor = owner.locator('.overlay');
    await editor.locator('input').nth(0).fill('Golden Rice Kitchen');
    await editor.locator('input').nth(1).fill('Special Mandhi');
    await editor.locator('input').nth(2).fill('350');
    await editor.getByRole('button', { name: 'Save shop' }).click();
    await owner.getByRole('heading', { name: 'Golden Rice Kitchen' }).waitFor();
    const own = await owner.evaluate(async () => (await (await fetch('/api/shops', { headers: { Authorization: 'Bearer ' + localStorage.getItem('mandi_auth_token') } })).json()).own);
    const claim = require('../shops-api').signClaim('ig:67890', env.SHOP_CLAIM_SECRET);
    await owner.goto(base + '/shops?claim=' + claim);
    await owner.getByRole('button', { name: 'Claim the shop from your Instagram link' }).click();
    await owner.getByRole('heading', { name: 'Golden Rice Kitchen' }).waitFor();
    assert.equal(new URL(owner.url()).search, '');
    const visitor = await browser.newPage({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
    visitor.on('pageerror', e => errors.push(e.message));
    await visitor.goto(base + '/shops?shop=' + own.id);
    await visitor.getByRole('button', { name: 'Continue as guest' }).click();
    await visitor.getByRole('heading', { name: 'Golden Rice Kitchen' }).waitFor();
    assert.equal(await visitor.getByRole('button', { name: 'Edit shop and menu' }).count(), 0);
    await visitor.getByRole('spinbutton', { name: 'Special Mandhi quantity' }).fill('2');
    await visitor.getByRole('button', { name: 'Pay & eat' }).click();
    await visitor.getByRole('heading', { name: 'Enjoy your Mandhi!' }).waitFor();
    assert.match(await visitor.locator('#balance').textContent(), /9,300/);
    assert.match(await visitor.locator('.receipt').textContent(), /700 coins/);
    await visitor.getByRole('button', { name: 'Order again' }).click();
    await visitor.getByRole('button', { name: 'Pay & eat' }).waitFor();
    assert.match(await visitor.locator('#balance').textContent(), /9,300/);
    await visitor.getByRole('button', { name: 'View dining room' }).click();
    await visitor.locator('#inside-menu').click();
    await owner.reload();
    await owner.getByRole('heading', { name: 'Golden Rice Kitchen' }).waitFor();
    assert.match(await owner.locator('#balance').textContent(), /10,700/);
    await owner.getByRole('button', { name: 'Back to district' }).click();
    assert.equal(await visitor.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.equal(await owner.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    if (process.env.SHOP_SCREENSHOT_DIR) {
      await owner.screenshot({ path: path.join(process.env.SHOP_SCREENSHOT_DIR, 'shops-desktop.png') });
      await visitor.screenshot({ path: path.join(process.env.SHOP_SCREENSHOT_DIR, 'shops-mobile.png') });
    }
    assert.deepEqual(errors, []);
    console.log('PASS: desktop owner editor, mobile visitor invitation, purchase receipt, owner credit and layout; no browser exceptions.');
  } finally {
    await browser?.close();
    const done = once(server, 'exit'); server.kill(); await done;
    // Only the known files in this newly created temporary test directory.
    for (const name of ['users.json', 'users.json.tmp']) if (fs.existsSync(path.join(dir, name))) fs.unlinkSync(path.join(dir, name));
    fs.rmdirSync(dir);
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
