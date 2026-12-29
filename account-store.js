// Supabase is accessed only from the server: never expose SUPABASE_SECRET_KEY to browsers.
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;

function configured() { return Boolean(url && key); }

async function request(path, options = {}) {
  const response = await fetch(`${url.replace(/\/$/, '')}/rest/v1/${path}`, {
    signal: AbortSignal.timeout(15000),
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

// One PostgREST statement for every participant, including split payments.
async function saveBatch(records) {
  return request('mandhi_accounts?on_conflict=account_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(Object.entries(records).map(([account_id, account_data]) => ({ account_id, account_data })))
  });
}

async function signIn(email, password, register) {
  const endpoint = register ? 'signup' : 'token?grant_type=password';
  const response = await fetch(url.replace(/\/$/, '') + '/auth/v1/' + endpoint, {
    method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }), signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error('Sign-in failed');
  const data = await response.json();
  if (!data.access_token || !data.user?.id || data.user.email?.toLowerCase() !== email) return null;
  return data.user.id;
}

module.exports = { configured, load, save, create, saveBatch, signIn };
