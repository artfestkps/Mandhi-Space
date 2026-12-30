// Shop settings view. The caller supplies save and close actions.
export function createShopEditor({ shop, onSave, onClose }) {
  const overlay = document.createElement('div');
  overlay.className = 'overlay';
  const panel = document.createElement('div');
  panel.className = 'where-card account-card';
  panel.style.cssText = 'width:min(92vw,560px);max-height:88vh;overflow:auto;';
  const heading = document.createElement('h2');
  heading.textContent = 'Edit your Mandhi shop';
  const form = document.createElement('form');
  const nameLabel = document.createElement('label');
  nameLabel.textContent = 'Shop name';
  const name = document.createElement('input');
  name.required = true;
  name.maxLength = 50;
  name.value = shop?.name || '';
  nameLabel.append(name);
  const menuHeading = document.createElement('h3');
  menuHeading.textContent = 'Menu and prices';
  const rows = document.createElement('div');
  const error = document.createElement('p');
  error.setAttribute('role', 'alert');
  error.style.color = '#ff9b91';
  function addRow(item = {}) {
    if (rows.children.length >= 30) return;
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:6px;margin:8px 0;align-items:center';
    const itemName = document.createElement('input');
    itemName.required = true;
    itemName.maxLength = 60;
    itemName.placeholder = 'Dish name';
    itemName.value = item.name || '';
    const price = document.createElement('input');
    price.type = 'number';
    price.required = true;
    price.min = '1';
    price.max = '100000';
    price.step = '1';
    price.placeholder = 'Coins';
    price.style.width = '105px';
    price.value = item.price ?? '';
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Remove';
    remove.onclick = () => row.remove();
    row.append(itemName, price, remove);
    rows.append(row);
  }
  (shop?.menu?.length ? shop.menu : [{}]).forEach(addRow);
  const add = document.createElement('button');
  add.type = 'button';
  add.textContent = '+ Add dish';
  add.onclick = () => addRow();
  const save = document.createElement('button');
  save.type = 'submit';
  save.className = 'primary-btn';
  save.textContent = 'Save shop';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'secondary-btn';
  close.textContent = 'Cancel';
  close.onclick = () => { overlay.remove(); onClose?.(); };
  form.onsubmit = async event => {
    event.preventDefault();
    error.textContent = '';
    const menu = [...rows.children].map(row => ({ name: row.children[0].value.trim(), price: Number(row.children[1].value) }));
    if (!name.value.trim() || !menu.length || menu.some(item => !item.name || !Number.isSafeInteger(item.price) || item.price < 1 || item.price > 100000)) {
      error.textContent = 'Add a shop name and at least one dish with a valid whole-coin price.';
      return;
    }
    if (new Set(menu.map(item => item.name.toLowerCase())).size !== menu.length) {
      error.textContent = 'Please use a different name for each dish.';
      return;
    }
    save.disabled = true;
    try {
      await onSave({ name: name.value.trim(), menu });
      overlay.remove();
    } catch (err) {
      error.textContent = err.message || 'Could not save. Please try again.';
    } finally { save.disabled = false; }
  };
  form.append(nameLabel, menuHeading, rows, add, error, save, close);
  panel.append(heading, form);
  overlay.append(panel);
  return overlay;
}
