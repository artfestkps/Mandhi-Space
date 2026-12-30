const crypto = require('node:crypto');
const path = require('node:path');
const { validateShop, shopLocation } = require('./shop-domain');
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
function fail(message, status = 400) { throw Object.assign(new Error(message), { status }); }

function signClaim(subject, secret, expires = Date.now() + 7 * 86400000) {
  const payload = Buffer.from(JSON.stringify({ subject, expires })).toString('base64url');
  return payload + '.' + crypto.createHmac('sha256', secret).update(payload).digest('base64url');
}
function readClaim(token, secret) {
  if (!secret || typeof token !== 'string' || token.length > 1024) fail('Claim link is unavailable.');
  const [payload, signature, extra] = token.split('.');
  const expected = crypto.createHmac('sha256', secret).update(payload || '').digest('base64url');
  if (extra || !/^[A-Za-z0-9_-]{43}$/.test(signature || '') || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) fail('Invalid claim link.');
  let value;
  try { value = JSON.parse(Buffer.from(payload, 'base64url')); } catch { fail('Invalid claim link.'); }
  if (typeof value.subject !== 'string' || !/^ig:[0-9]{1,40}$/.test(value.subject) || !Number.isSafeInteger(value.expires) || value.expires <= Date.now()) fail('Claim link expired. Request a new link.');
  return value.subject;
}

function mountShops(app, { users, identify, change, notify = () => {} }) {
  const entries = () => Object.entries(users()).filter(([, u]) => u.shop);
  const find = id => entries().find(([, u]) => u.shop.id === id);
  const publicShop = (shop, owner, viewer) => ({ id: shop.id, name: shop.name, menu: shop.menu, revision: shop.revision, slot: shop.slot,
    district: Math.floor((shop.slot - 1) / 40) + 1, location: shopLocation(shop.slot), isOwner: owner === viewer });
  app.get('/shops', (req, res) => res.sendFile(path.join(__dirname, 'shops.html')));
  // Optional server-to-server bridge for an authorized messaging automation.
  // This administrative credential must never be shipped to the browser.
  app.post('/api/shop-claims', (req, res) => {
    res.set('Cache-Control', 'no-store');
    const expected = process.env.SHOP_CLAIM_ADMIN_TOKEN;
    const supplied = req.headers.authorization?.replace('Bearer ', '');
    if (!expected || expected.length < 32 || !supplied || Buffer.byteLength(supplied) !== Buffer.byteLength(expected) || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(supplied))) return res.sendStatus(403);
    if (!process.env.SHOP_CLAIM_SECRET || process.env.SHOP_CLAIM_SECRET.length < 32) return res.status(503).json({ error: 'Claim signing is not configured.' });
    if (typeof req.body.instagramUserId !== 'string' || !/^[0-9]{1,40}$/.test(req.body.instagramUserId)) return res.status(400).json({ error: 'An Instagram-scoped numeric user ID is required.' });
    // Return a relative link; callers use the configured game URL, never a request Host header.
    res.json({ path: '/shops?claim=' + signClaim('ig:' + req.body.instagramUserId, process.env.SHOP_CLAIM_SECRET), expiresInDays: 7 });
  });
  const route = (method, url, action) => app[method](url, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const id = identify(req.headers.authorization?.replace('Bearer ', ''));
      if (!id) fail('Sign in to visit Mandhi Space.', 401);
      res.json(await action(req, id));
    } catch (e) {
      res.status(e.status || 503).json({ error: e.status ? e.message : 'Storage is temporarily unavailable. Retry the same action.' });
    }
  });
  route('get', '/api/shops', (req, id) => {
    const district = Math.max(1, Math.floor(Number(req.query.district) || 1));
    const all = entries();
    return { shops: all.filter(([, u]) => Math.floor((u.shop.slot - 1) / 40) + 1 === district).map(([owner, u]) => publicShop(u.shop, owner, id)),
      district, districts: Math.max(1, ...all.map(([, u]) => Math.floor((u.shop.slot - 1) / 40) + 1)),
      own: users()[id].shop ? publicShop(users()[id].shop, id, id) : null, balance: users()[id].balance };
  });
  route('post', '/api/shops/claim', async (req, id) => {
    const subject = req.body.token ? readClaim(req.body.token, process.env.SHOP_CLAIM_SECRET) : null;
    await change([id], records => {
      const other = subject && entries().find(([, u]) => u.shop.claimSubject === subject);
      if (other && other[0] !== id) fail('This Instagram shop has already been claimed.', 409);
      const u = records[id];
      if (u.shop) {
        if (subject && u.shop.claimSubject && u.shop.claimSubject !== subject) fail('Your shop is already linked to another claim.', 409);
        if (subject) u.shop.claimSubject = subject;
        return;
      }
      const slot = Math.max(0, ...entries().map(([, row]) => row.shop.slot)) + 1;
      u.shop = { id: crypto.randomUUID(), slot, revision: 1, claimSubject: subject,
        name: `${u.nickname || 'My'} Mandhi`.slice(0, 50), menu: [{ name: 'Chicken Mandhi', price: 200 }] };
    });
    return publicShop(users()[id].shop, id, id);
  });
  route('get', '/api/shops/:shop', (req, id) => {
    const row = find(req.params.shop);
    if (!row) fail('Shop not found.', 404);
    return { shop: publicShop(row[1].shop, row[0], id), sequence: (users()[id].shopPurchaseSeq || 0) + 1, balance: users()[id].balance };
  });
  route('put', '/api/shops/:shop', async (req, id) => {
    let clean;
    try { clean = validateShop(req.body.name, req.body.menu); } catch (e) { fail(e.message); }
    await change([id], records => {
      const shop = records[id].shop;
      if (!shop || shop.id !== req.params.shop) fail('Only the owner can edit this shop.', 403);
      if (req.body.revision !== shop.revision) fail('Shop changed. Reopen the editor and retry.', 409);
      Object.assign(shop, clean, { revision: shop.revision + 1 });
    });
    return publicShop(users()[id].shop, id, id);
  });
  route('post', '/api/shops/:shop/pay', async (req, id) => {
    const { requestId, sequence, revision, items } = req.body;
    if (!uuid(requestId) || !Number.isSafeInteger(sequence) || sequence < 1 || !Array.isArray(items) || !items.length || items.length > 30) fail('Invalid purchase.');
    let receipt, owner;
    await change(() => {
      const row = find(req.params.shop);
      if (!row) fail('Shop not found.', 404);
      owner = row[0];
      return [id, owner];
    }, records => {
      const buyer = records[id], seller = records[owner], shop = seller.shop;
      if (owner === id) fail('Invite friends to buy from your shop. You cannot pay yourself.');
      if (sequence <= (buyer.shopPurchaseSeq || 0)) {
        receipt = (buyer.shopReceipts || []).find(r => r.sequence === sequence && r.requestId === requestId && r.shopId === shop.id);
        if (!receipt) fail('This purchase number was already used. Refresh the menu.', 409);
        return;
      }
      if (sequence !== (buyer.shopPurchaseSeq || 0) + 1) fail('Refresh the menu before purchasing.', 409);
      if (revision !== shop.revision) fail('The menu changed. Refresh it before paying.', 409);
      const seen = new Set();
      const lines = items.map(item => {
        if (!Number.isInteger(item.index) || !shop.menu[item.index] || seen.has(item.index) || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 20) fail('Invalid dish or quantity.');
        seen.add(item.index);
        return { ...shop.menu[item.index], quantity: item.quantity };
      });
      const amount = lines.reduce((sum, item) => sum + item.price * item.quantity, 0);
      if (amount > 1000000) fail('Order total cannot exceed 1,000,000 coins.');
      if (!Number.isSafeInteger(buyer.balance) || buyer.balance < amount) fail('Not enough coins.');
      if (!Number.isSafeInteger(seller.balance) || seller.balance + amount > 1e12) fail('Shop balance limit reached.');
      buyer.balance -= amount;
      seller.balance += amount;
      receipt = { requestId, sequence, shopId: shop.id, shop: shop.name, amount, lines, date: new Date().toISOString() };
      buyer.shopPurchaseSeq = sequence;
      buyer.shopReceipts = [receipt, ...(buyer.shopReceipts || [])].slice(0, 50);
      buyer.history = [{ ...receipt, mode: 'shop-purchase' }, ...(buyer.history || [])].slice(0, 30);
      seller.history = [{ ...receipt, amount: -amount, mode: 'shop-income' }, ...(seller.history || [])].slice(0, 30);
    });
    notify(id); notify(owner);
    return { receipt, balance: users()[id].balance };
  });
}
module.exports = { mountShops, signClaim, readClaim };
