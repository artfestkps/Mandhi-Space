// Pure rules shared by the future shop API and tests. No database writes happen here.
const crypto = require('node:crypto');

function validateShop(name, menu) {
  const shopName = typeof name === 'string' ? name.trim() : '';
  if (!shopName || shopName.length > 50) throw new Error('Shop name must be 1–50 characters.');
  if (!Array.isArray(menu) || menu.length < 1 || menu.length > 30) throw new Error('A shop needs 1–30 menu items.');
  const seen = new Set();
  return {
    name: shopName,
    menu: menu.map(item => {
      const itemName = typeof item?.name === 'string' ? item.name.trim() : '';
      if (!itemName || itemName.length > 60 || seen.has(itemName.toLowerCase())) throw new Error('Menu names must be unique and 1–60 characters.');
      if (!Number.isSafeInteger(item.price) || item.price < 1 || item.price > 100000) throw new Error('Prices must be whole coins between 1 and 100,000.');
      seen.add(itemName.toLowerCase());
      return { name: itemName, price: item.price };
    })
  };
}

function shopLocation(slot) {
  if (!Number.isSafeInteger(slot) || slot < 1) throw new Error('Invalid shop slot.');
  const index = slot - 1;
  // Grid spacing exceeds shop footprint, including the path around each plot.
  const columns = 10, spacing = 24;
  return { x: (index % columns - (columns - 1) / 2) * spacing, z: Math.floor(index / columns) * spacing };
}

function claimToken() {
  const token = crypto.randomBytes(32).toString('base64url');
  return { token, hash: crypto.createHash('sha256').update(token).digest('hex') };
}

module.exports = { validateShop, shopLocation, claimToken };
