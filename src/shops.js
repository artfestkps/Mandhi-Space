import { createShopEditor } from './shop-editor.js';
const $ = id => document.getElementById(id);
let token = localStorage.getItem('mandi_auth_token'), current, listing, world;
const params = new URLSearchParams(location.search);
// Keep the bearer claim out of subsequent URL sharing and referrers.
let claim = params.get('claim');
if (claim) { sessionStorage.setItem('mandhi_shop_claim', claim); history.replaceState(null, '', '/shops'); }
claim ||= sessionStorage.getItem('mandhi_shop_claim');
const message = text => { $('status').textContent = text; };
function element(tag, text, parent) { const el = document.createElement(tag); el.textContent = text; parent?.append(el); return el; }
function button(text, parent, action) { const el = element('button', text, parent); el.type = 'button'; el.onclick = async () => { el.disabled = true; try { await action(); } catch (e) { message(e.message); } finally { el.disabled = false; } }; return el; }
async function api(path, body, method = 'POST') {
  const response = await fetch('/api/' + path, { method: body === undefined ? 'GET' : method,
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error || 'Unable to connect. Please retry.'), { status: response.status });
  return data;
}
function balance(value) { $('balance').textContent = `${value.toLocaleString('en-IN')} coins`; }
async function list(district = 1) {
  listing = await api('shops?district=' + district); balance(listing.balance);
  $('district').replaceChildren();
  for (let i = 1; i <= listing.districts; i++) { const option = element('option', String(i), $('district')); option.value = i; }
  $('district').value = listing.district;
  $('directory').replaceChildren();
  for (const shop of listing.shops) button(`${shop.name} · Plot ${shop.slot}`, $('directory'), () => visit(shop.id));
  if (!listing.shops.length) element('p', 'This district is waiting for its first shop. Open yours!', $('directory'));
  world?.show(listing.shops);
}
async function visit(id) {
  const data = await api('shops/' + encodeURIComponent(id)); current = data.shop; balance(data.balance); world?.enter(current);
  $('inside-tools').hidden = true;
  const detail = $('detail'); detail.replaceChildren(); detail.hidden = false;
  const card = element('section', '', detail); card.className = 'shop-card';
  element('h2', current.name, card);
  element('p', `Mandhi Space · District ${current.district} · Plot ${current.slot}`, card);
  const notice = element('p', '', card); notice.setAttribute('role', 'status');
  button('View dining room', card, () => { detail.hidden = true; $('panel').hidden = true; $('inside-tools').hidden = false; });
  button('Copy invitation', card, async () => {
    const link = `${location.origin}/shops?shop=${encodeURIComponent(id)}`;
    try { await navigator.clipboard.writeText(link); notice.textContent = 'Invitation copied! Friends can visit; only you can edit.'; }
    catch { notice.textContent = link; }
  });
  if (current.isOwner) button('Edit shop and menu', card, () => {
    const shop = current;
    document.body.append(createShopEditor({ shop, onSave: async clean => {
      await api('shops/' + id, { ...clean, revision: shop.revision }, 'PUT'); await visit(id);
    } }));
  });
  const form = element('form', '', card), quantities = [];
  for (const [index, item] of current.menu.entries()) {
    const row = element('label', '', form); row.className = 'dish';
    element('span', `${item.name} · ${item.price} coins`, row);
    const input = element('input', '', row); input.type = 'number'; input.min = 0; input.max = 20; input.step = 1; input.value = 0; input.setAttribute('aria-label', item.name + ' quantity');
    quantities.push(input);
  }
  const total = element('p', 'Total: 0 coins', form);
  form.oninput = () => { total.textContent = `Total: ${quantities.reduce((sum, input, i) => sum + Number(input.value) * current.menu[i].price, 0).toLocaleString('en-IN')} coins`; };
  const pay = element('button', 'Pay & eat', form); pay.type = 'submit'; pay.disabled = current.isOwner;
  if (current.isOwner) element('p', 'Share your invitation to earn virtual coins from friends’ purchases.', card);
  const pendingKey = 'mandhi_purchase:' + token;
  let pending;
  try { pending = JSON.parse(localStorage.getItem(pendingKey)); } catch { localStorage.removeItem(pendingKey); }
  if (pending && pending.shopId !== id) {
    pay.disabled = true;
    notice.textContent = 'Finish checking your previous payment before starting another.';
    button('Check previous payment', card, () => visit(pending.shopId));
  } else if (pending) { pay.textContent = 'Retry saved payment'; notice.textContent = 'A previous payment needs confirmation. Retrying cannot charge it twice.'; }
  form.onsubmit = async event => {
    event.preventDefault(); pay.disabled = true;
    try {
      if (!pending) {
        const items = quantities.map((input, index) => ({ index, quantity: Number(input.value) })).filter(item => item.quantity > 0);
        if (!items.length) throw new Error('Choose at least one dish.');
        pending = { shopId: id, requestId: crypto.randomUUID(), sequence: data.sequence, revision: current.revision, items };
        localStorage.setItem(pendingKey, JSON.stringify(pending));
      }
      const result = await api('shops/' + id + '/pay', pending);
      localStorage.removeItem(pendingKey); pending = null; balance(result.balance);
      world?.serve();
      form.replaceChildren();
      const receipt = element('div', '', form); receipt.className = 'receipt';
      element('h3', 'Enjoy your Mandhi!', receipt);
      element('p', `${result.receipt.amount} coins paid to ${result.receipt.shop}. Your meal is served.`, receipt);
      for (const line of result.receipt.lines) element('p', `${line.quantity} × ${line.name}`, receipt);
      button('Order again', receipt, () => visit(id));
    } catch (e) {
      notice.textContent = e.message;
      if (e.status >= 400 && e.status < 500) { localStorage.removeItem(pendingKey); pending = null; }
      // Keep uncertain payments for safe retry. A definitive validation response can be refreshed.
      button('Refresh menu / check payment', card, async () => {
        const fresh = await api('shops/' + id);
        if (fresh.sequence <= (pending?.sequence || 0)) { localStorage.removeItem(pendingKey); pending = null; }
        await visit(id);
      });
    } finally { pay.disabled = false; }
  };
  button('Back to district', card, async () => { detail.hidden = true; $('panel').hidden = false; await list(current.district); });
}
async function ready() {
  const { user } = await api('auth/me');
  $('account').replaceChildren(); $('actions').hidden = false;
  element('p', 'Signed in as ' + user.nickname + (user.isGuest ? ' (guest)' : ''), $('account'));
  button('Switch account', $('account'), async () => {
    await fetch('/api/auth/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + token } });
    localStorage.removeItem('mandi_auth_token'); token = null; $('detail').hidden = true; $('directory').replaceChildren(); login();
  });
  if (claim) {
    const claimButton = button('Claim the shop from your Instagram link', $('account'), async () => {
      const shop = await api('shops/claim', { token: claim });
      sessionStorage.removeItem('mandhi_shop_claim'); claim = null; claimButton.remove(); await list(shop.district); await visit(shop.id);
    });
    element('p', 'Claim it for the account currently signed in on this device.', $('account'));
  }
  await list();
  if (params.get('shop')) await visit(params.get('shop'));
  else if (listing.own && !claim) { await list(listing.own.district); await visit(listing.own.id); }
}
function login() {
  $('actions').hidden = true;
  const area = $('account'); area.replaceChildren();
  element('p', 'Sign in with your game account, or continue as a guest.', area);
  const form = element('form', '', area);
  const email = element('input', '', form); email.type = 'email'; email.placeholder = 'Email'; email.autocomplete = 'username';
  const password = element('input', '', form); password.type = 'password'; password.placeholder = 'Password'; password.autocomplete = 'current-password';
  const submit = element('button', 'Sign in', form); submit.type = 'submit';
  async function auth(path, body) {
    const result = await api('auth/' + path, body); token = result.token;
    localStorage.setItem('mandi_auth_token', token);
    if (result.guestId) localStorage.setItem('mandi_guest_id', result.guestId);
    message(''); await ready();
  }
  form.onsubmit = async e => { e.preventDefault(); submit.disabled = true; try { await auth('login', { email: email.value, password: password.value }); } catch (e) { message(e.message); } finally { submit.disabled = false; } };
  button('Continue as guest', area, () => auth('guest', { guestId: localStorage.getItem('mandi_guest_id') }));
  const link = element('a', 'Create an account in the main game', area); link.href = '/';
}
$('own').onclick = async () => {
  $('own').disabled = true;
  try { const shop = listing.own || await api('shops/claim', {}); await list(shop.district); await visit(shop.id); }
  catch (e) { message(e.message); } finally { $('own').disabled = false; }
};
$('district').onchange = () => list(Number($('district').value)).catch(e => message(e.message));
$('refresh').onclick = () => list(Number($('district').value)).catch(e => message(e.message));
$('inside-menu').onclick = () => { $('detail').hidden = false; $('inside-tools').hidden = true; };
$('inside-leave').onclick = () => { $('inside-tools').hidden = true; $('panel').hidden = false; list(current.district).catch(e => message(e.message)); };
// The directory and purchases remain available if WebGL is unavailable.
try { const { shopWorld } = await import('./shop-world.js'); world = shopWorld($('world'), id => visit(id).catch(e => message(e.message))); }
catch { message('3D view unavailable on this device. You can still visit shops using the directory.'); }
if (token) { try { await ready(); } catch (e) { message(e.message); login(); } } else login();
