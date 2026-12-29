// Supabase is accessed only from the server: never expose SUPABASE_SECRET_KEY to browsers.
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;

function configured() { return Boolean(url && key); }

async function request(path, options = {}) {
  const response = await fetch(`${url.replace(/\/$/, '')}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: key,
      'Content-Type': 'application/json',
      ...options.headers
    }
  });
  if (!response.ok) {
    const error = new Error(`Supabase account storage failed (HTTP ${response.status})`);
    error.status = response.status;
    throw error;
  }
  const body = await response.text();
  return body ? JSON.parse(body) : null;
}

async function load() {
  // Page through results instead of silently truncating at the API's default limit.
  const accounts = Object.create(null);
  for (let offset = 0; ; offset += 1000) {
    const rows = await request(`mandhi_accounts?select=account_id,account_data&order=account_id&limit=1000&offset=${offset}`);
    for (const row of rows) accounts[row.account_id] = row.account_data;
    if (rows.length < 1000) return accounts;
  }
}

async function save(accountId, account) {
  await request('mandhi_accounts?on_conflict=account_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ account_id: accountId, account_data: account })
  });
}

async function create(accountId, account) {
  await request('mandhi_accounts', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ account_id: accountId, account_data: account })
  });
}

module.exports = { configured, load, save, create };
