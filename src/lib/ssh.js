'use strict';

const fs   = require('fs');
const path = require('path');
const os   = require('os');
const { execSync } = require('child_process');

const SSH_DIR        = path.join(os.homedir(), '.ssh');
const SSH_CONFIG     = path.join(SSH_DIR, 'config');
const BLOCK_START    = '# BEGIN GHSWITCH MANAGED';
const BLOCK_END      = '# END GHSWITCH MANAGED';

// ── helpers ──────────────────────────────────────────────────────────────────

function ensureSshDir() {
  if (!fs.existsSync(SSH_DIR)) {
    fs.mkdirSync(SSH_DIR, { recursive: true });
    // unix permissions
    if (process.platform !== 'win32') {
      fs.chmodSync(SSH_DIR, 0o700);
    }
  }
}

function readConfig() {
  if (!fs.existsSync(SSH_CONFIG)) return '';
  return fs.readFileSync(SSH_CONFIG, 'utf8');
}

function writeConfig(content) {
  ensureSshDir();
  fs.writeFileSync(SSH_CONFIG, content, 'utf8');
  if (process.platform !== 'win32') {
    fs.chmodSync(SSH_CONFIG, 0o600);
  }
}

// ── managed-block read/write ──────────────────────────────────────────────────

function readManagedBlock(raw) {
  const start = raw.indexOf(BLOCK_START);
  const end   = raw.indexOf(BLOCK_END);
  if (start === -1 || end === -1) return null;
  return raw.slice(start + BLOCK_START.length, end).trim();
}

function replaceManagedBlock(raw, inner) {
  const start = raw.indexOf(BLOCK_START);
  const end   = raw.indexOf(BLOCK_END);
  const block = `${BLOCK_START}\n${inner}\n${BLOCK_END}`;

  if (start === -1) {
    // append
    return (raw ? raw + '\n\n' : '') + block + '\n';
  }
  return raw.slice(0, start) + block + raw.slice(end + BLOCK_END.length);
}

// ── SSH key generation ────────────────────────────────────────────────────────

function keyPath(accountName) {
  return path.join(SSH_DIR, `ghswitch_${accountName}`);
}

function keyExists(accountName) {
  return fs.existsSync(keyPath(accountName));
}

function generateKey(accountName, email) {
  const kp = keyPath(accountName);
  if (fs.existsSync(kp)) return kp;          // already exists

  const cmd = `ssh-keygen -t ed25519 -C "${email}" -f "${kp}" -N ""`;
  execSync(cmd, { stdio: 'pipe' });

  if (process.platform !== 'win32') {
    fs.chmodSync(kp, 0o600);
  }
  return kp;
}

function getPublicKey(accountName) {
  const pub = keyPath(accountName) + '.pub';
  if (!fs.existsSync(pub)) return null;
  return fs.readFileSync(pub, 'utf8').trim();
}

function deleteKey(accountName) {
  const priv = keyPath(accountName);
  const pub  = priv + '.pub';
  if (fs.existsSync(priv)) fs.unlinkSync(priv);
  if (fs.existsSync(pub))  fs.unlinkSync(pub);
}

// ── activate an account in the managed SSH block ──────────────────────────────

function activateAccount(accountName) {
  if (!keyExists(accountName)) return false;   // no key → nothing to do

  const kp  = keyPath(accountName);
  const raw = readConfig();

  // Build the managed block — just set the active key for github.com
  const inner = [
    'Host github.com',
    `  HostName github.com`,
    `  User git`,
    `  IdentityFile ${kp}`,
    `  IdentitiesOnly yes`,
  ].join('\n');

  writeConfig(replaceManagedBlock(raw, inner));
  return true;
}

// ── remove the managed block entirely (on delete/unset) ──────────────────────

function removeManagedBlock() {
  const raw   = readConfig();
  const start = raw.indexOf(BLOCK_START);
  if (start === -1) return;
  const end = raw.indexOf(BLOCK_END);
  const cleaned = (raw.slice(0, start) + raw.slice(end + BLOCK_END.length)).trim();
  writeConfig(cleaned ? cleaned + '\n' : '');
}

// ── test SSH connection for an account ───────────────────────────────────────

function testConnection(accountName) {
  const kp = keyPath(accountName);
  if (!fs.existsSync(kp)) return { ok: false, reason: 'No SSH key found' };
  try {
    execSync(`ssh -i "${kp}" -o StrictHostKeyChecking=no -T git@github.com`, {
      stdio: 'pipe',
      timeout: 8000,
    });
    return { ok: true };
  } catch (e) {
    const out = (e.stderr || e.stdout || '').toString();
    // GitHub returns exit code 1 but prints "successfully authenticated"
    if (out.includes('successfully authenticated')) return { ok: true };
    return { ok: false, reason: out.trim() || 'Connection failed' };
  }
}

module.exports = {
  keyPath,
  keyExists,
  generateKey,
  getPublicKey,
  deleteKey,
  activateAccount,
  removeManagedBlock,
  testConnection,
};
