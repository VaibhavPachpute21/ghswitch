'use strict';

const fs   = require('fs');
const path = require('path');
const os   = require('os');
const { execSync } = require('child_process');

const { loadAccounts, getActive, GHAM_DIR } = require('../lib/store');
const { getGlobalIdentity }                  = require('../lib/gitconfig');
const { keyExists, getPublicKey }            = require('../lib/ssh');
const { currentStoredUser, IS_WIN, getHelperName } = require('../lib/credentials');
const { print, ok, warn, err, bold, dim, info } = require('../lib/print');

function cmd(c) {
  try { return execSync(c, { stdio: 'pipe' }).toString().trim(); }
  catch { return null; }
}

module.exports = function doctor() {
  print('');
  print(bold('ghswitch doctor — system check'));
  print(dim('─────────────────────────────────────────'));

  // 1. git installed?
  const gitVersion = cmd('git --version');
  if (gitVersion) print(ok(`git found: ${gitVersion}`));
  else            print(err('git not found — please install git first'));

  // 2. ssh-keygen installed?
  const sshKeygen = cmd('ssh-keygen -V 2>&1 || ssh-keygen --version 2>&1 || which ssh-keygen');
  if (sshKeygen)  print(ok('ssh-keygen found'));
  else            print(warn('ssh-keygen not found — SSH key generation will not work'));

  // 3. GHAM config dir
  if (fs.existsSync(GHAM_DIR)) print(ok(`~/.ghswitch exists`));
  else                          print(warn('~/.ghswitch does not exist yet (will be created on first use)'));

  // 4. Accounts
  const accounts = loadAccounts();
  const names    = Object.keys(accounts);
  const active   = getActive();
  print('');

  if (names.length === 0) {
    print(warn('No accounts configured.  Run: ghswitch add'));
  } else {
    print(info(`${names.length} account(s) configured:`));
    for (const name of names) {
      const acct     = accounts[name];
      const isActive = name === active;
      const marker   = isActive ? '(active)' : '';
      print('');
      print(`  ${bold(name)} ${dim(marker)}`);
      print(dim(`    username : ${acct.github_username}`));
      print(dim(`    email    : ${acct.email}`));

      if (acct.ssh_key) {
        if (keyExists(name)) print(ok(`    SSH key  : ~/.ssh/ghswitch_${name}  ✓`));
        else                  print(err(`    SSH key  : path saved but file missing`));
      } else {
        print(warn(`    SSH key  : not configured`));
      }
    }
  }

  // 5. Global git identity
  print('');
  const identity = getGlobalIdentity();
  print(info('Global git identity:'));
  print(dim(`  user.name  = ${identity.name  || '(not set)'}`));
  print(dim(`  user.email = ${identity.email || '(not set)'}`));

  if (active) {
    const acct = accounts[active];
    if (acct && identity.name === acct.github_username && identity.email === acct.email) {
      print(ok(`git identity matches active account "${active}"`));
    } else if (acct) {
      print(warn(`git identity does not match active account "${active}" — run: ghswitch switch ${active}`));
    }
  }

  // 6. Credential store
  print('');
  print(info('Credential store (HTTPS):'));
  const helper = getHelperName();
  print(dim(`  helper   : ${helper}`));
  print(dim(`  platform : ${IS_WIN ? 'Windows (Git Credential Manager)' : 'Linux/Mac'}`));
  const stored = currentStoredUser();
  if (stored) {
    print(dim(`  stored user : ${stored}`));
    if (active && accounts[active]) {
      const expected = accounts[active].github_username;
      if (stored === expected) {
        print(ok(`  matches active account "${active}"`));
      } else {
        print(warn(`  MISMATCH — stored="${stored}"  active account expects="${expected}"`));
        print(dim(`  Fix: ghswitch switch ${active}`));
      }
    }
  } else {
    print(dim('  nothing stored — HTTPS pushes will prompt for credentials'));
  }

  // 7. PAT status per account
  if (names.length > 0) {
    print('');
    print(info('PAT status:'));
    for (const name of names) {
      const hasPat = !!accounts[name].pat;
      if (hasPat) print(ok(`  ${name} — PAT saved`));
      else        print(warn(`  ${name} — no PAT  (add with: ghswitch pat ${name})`));
    }
  }

  // 8. SSH config block
  const sshConfig = path.join(os.homedir(), '.ssh', 'config');
  print('');
  if (fs.existsSync(sshConfig)) {
    const raw = fs.readFileSync(sshConfig, 'utf8');
    if (raw.includes('BEGIN GHAM MANAGED')) {
      print(ok('~/.ssh/config has ghswitch managed block'));
    } else {
      print(dim('~/.ssh/config exists but has no ghswitch block (will be added on next switch)'));
    }
  } else {
    print(dim('~/.ssh/config not found (will be created on next switch)'));
  }

  // 9. gh CLI (optional)
  const gh = cmd('gh --version');
  print('');
  if (gh) print(ok(`GitHub CLI (gh) found: ${gh.split('\n')[0]}`));
  else    print(dim('GitHub CLI (gh) not found — optional, not required'));

  print('');
  print(dim('─────────────────────────────────────────'));
  print(dim('Run  ghswitch ssh <name> --test  to test a specific account connection'));
  print('');
};
