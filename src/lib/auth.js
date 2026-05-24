'use strict';

const https = require('https');
const { spawn } = require('child_process');

// ── IMPORTANT: Replace this with YOUR OAuth App Client ID ────────────────────
// Create at: github.com → Settings → Developer settings → OAuth Apps → New
// Homepage URL: your repo URL
// Callback URL: http://localhost  (ignored for device flow)
const CLIENT_ID = 'Ov23lisM1NmIFYjOMip7';
const SCOPES    = 'user,repo,write:public_key';

// ── HTTP helpers ──────────────────────────────────────────────────────────────

function parseBody(raw) {
  try { return JSON.parse(raw); } catch {}
  try { return Object.fromEntries(new URLSearchParams(raw)); } catch {}
  return {};
}

// POST to github.com — OAuth endpoints (device code, token exchange)
// MUST use form-encoded body, NOT JSON
function postAuth(path, fields) {
  return new Promise((resolve, reject) => {
    const data = new URLSearchParams(fields).toString();
    const opts = {
      hostname: 'github.com',
      path,
      method:  'POST',
      headers: {
        'Content-Type':   'application/x-www-form-urlencoded',
        'Accept':         'application/json',
        'Content-Length': Buffer.byteLength(data),
        'User-Agent':     'ghswitch-cli/1.0',
      },
    };
    const req = https.request(opts, (res) => {
      let raw = '';
      res.on('data', c => raw += c);
      res.on('end', () => resolve({ status: res.statusCode, body: parseBody(raw) }));
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

// POST to api.github.com — REST API
function postApi(path, body, token) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const opts = {
      hostname: 'api.github.com',
      path,
      method:  'POST',
      headers: {
        'Content-Type':   'application/json',
        'Accept':         'application/json',
        'Content-Length': Buffer.byteLength(data),
        'User-Agent':     'ghswitch-cli/1.0',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    };
    const req = https.request(opts, (res) => {
      let raw = '';
      res.on('data', c => raw += c);
      res.on('end', () => resolve({ status: res.statusCode, body: parseBody(raw) }));
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

// DELETE to api.github.com
function deleteApi(path, token) {
  return new Promise((resolve, reject) => {
    const opts = {
      hostname: 'api.github.com',
      path,
      method:  'DELETE',
      headers: {
        'Accept':      'application/json',
        'User-Agent':  'ghswitch-cli/1.0',
        Authorization: `Bearer ${token}`,
      },
    };
    const req = https.request(opts, (res) => {
      res.resume();
      resolve({ status: res.statusCode });
    });
    req.on('error', reject);
    req.end();
  });
}

// GET from api.github.com
function getApi(path, token) {
  return new Promise((resolve, reject) => {
    const opts = {
      hostname: 'api.github.com',
      path,
      method:  'GET',
      headers: {
        'Accept':      'application/json',
        'User-Agent':  'ghswitch-cli/1.0',
        Authorization: `Bearer ${token}`,
      },
    };
    const req = https.request(opts, (res) => {
      let raw = '';
      res.on('data', c => raw += c);
      res.on('end', () => resolve({ status: res.statusCode, body: parseBody(raw), headers: res.headers }));
    });
    req.on('error', reject);
    req.end();
  });
}

// ── Revoke existing token BEFORE requesting new one ───────────────────────────
// This forces GitHub to show a fresh authorization screen with all requested
// scopes, instead of reusing an old limited-scope token silently.

async function revokeExistingToken(oldToken) {
  if (!oldToken) return;
  try {
    // DELETE /applications/{client_id}/token revokes it immediately
    await deleteApi(`/applications/${CLIENT_ID}/token`, oldToken);
  } catch { /* best-effort */ }
}

// ── Step 1: Request device + user code ───────────────────────────────────────

async function requestDeviceCode() {
  const res = await postAuth('/login/device/code', {
    client_id: CLIENT_ID,
    scope:     SCOPES,
  });

  const b = res.body;
  if (!b.device_code) {
    throw new Error(
      b.error_description || b.error ||
      `GitHub returned unexpected response (HTTP ${res.status})`
    );
  }
  return {
    device_code:      b.device_code,
    user_code:        b.user_code,
    verification_uri: b.verification_uri,
    expires_in:       parseInt(b.expires_in || '900', 10),
    interval:         parseInt(b.interval   || '5',   10),
  };
}

// ── Step 2: Open browser ──────────────────────────────────────────────────────

function openBrowser(url) {
  try {
    if (process.platform === 'win32') {
      spawn('cmd.exe', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
    return true;
  } catch { return false; }
}

// ── Step 3: Poll for access token ────────────────────────────────────────────

async function pollForToken(deviceCode, intervalSecs) {
  let interval = (intervalSecs || 5) * 1000;
  const deadline = Date.now() + 15 * 60 * 1000;

  while (Date.now() < deadline) {
    await new Promise(r => setTimeout(r, interval));

    const res = await postAuth('/login/oauth/access_token', {
      client_id:   CLIENT_ID,
      device_code: deviceCode,
      grant_type:  'urn:ietf:params:oauth:grant-type:device_code',
    });

    const b = res.body;
    if (b.access_token)                 return b.access_token;
    if (b.error === 'authorization_pending') continue;
    if (b.error === 'slow_down')        { interval += 5000; continue; }

    throw new Error(b.error_description || b.error || `unexpected HTTP ${res.status}`);
  }
  throw new Error('Authentication timed out — the code expires after 15 minutes.');
}

// ── Step 4: Validate scopes ───────────────────────────────────────────────────

async function validateTokenScopes(token) {
  const res = await getApi('/user', token);
  const raw = (res.headers['x-oauth-scopes'] || '').split(',').map(s => s.trim()).filter(Boolean);
  return {
    hasRepo:     raw.includes('repo'),
    hasUser:     raw.includes('user') || raw.includes('read:user'),
    hasWriteKey: raw.includes('write:public_key'),
    scopes:      raw,
  };
}

// ── Step 5: Fetch user info ───────────────────────────────────────────────────

async function fetchUser(token) {
  const res = await getApi('/user', token);
  if (res.status !== 200) throw new Error(`GitHub /user returned HTTP ${res.status}`);
  return res.body;
}

async function fetchUserEmails(token) {
  const res = await getApi('/user/emails', token);
  if (res.status !== 200) return [];
  const emails = Array.isArray(res.body) ? res.body : [];
  const primary = emails.find(e => e.primary && e.verified);
  return primary
    ? [primary.email, ...emails.filter(e => !e.primary).map(e => e.email)]
    : emails.map(e => e.email);
}

// ── Step 6: Upload SSH key ────────────────────────────────────────────────────

async function uploadSshKey(token, title, publicKeyContent) {
  const res = await postApi('/user/keys', { title, key: publicKeyContent }, token);
  if (res.status === 201) return { ok: true };
  if (res.status === 422) {
    const msgs = (res.body.errors || []).map(e => e.message).join(', ');
    if (msgs.toLowerCase().includes('already in use')) return { ok: true, alreadyExists: true };
  }
  return { ok: false, error: res.body.message || `HTTP ${res.status}` };
}

// ── Step 7: Revoke token (on account delete) ──────────────────────────────────

async function revokeToken(token) {
  try {
    await deleteApi(`/applications/${CLIENT_ID}/token`, token);
  } catch { /* best-effort */ }
}

module.exports = {
  requestDeviceCode,
  openBrowser,
  pollForToken,
  validateTokenScopes,
  fetchUser,
  fetchUserEmails,
  uploadSshKey,
  revokeToken,
  revokeExistingToken,
};
