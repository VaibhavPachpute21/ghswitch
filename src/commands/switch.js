'use strict';

const { getAccount, setActive, accountExists, loadAccounts } = require('../lib/store');
const { applyToGlobal }   = require('../lib/gitconfig');
const { activateAccount } = require('../lib/ssh');
const { applyCredentials } = require('../lib/credentials');
const { print, ok, warn, info, bold, dim, die } = require('../lib/print');

module.exports = function switchAccount(name) {
  // No name given → show available accounts
  if (!name) {
    const accounts = loadAccounts();
    const names    = Object.keys(accounts);
    if (names.length === 0) {
      die('No accounts saved.  Add one with: ghswitch add');
    }
    print('');
    print(warn('Please specify an account name.'));
    print('');
    print('Available accounts:');
    names.forEach((n) => print(`  • ${n}`));
    print('');
    print(info('Usage: ghswitch switch <name>'));
    return;
  }

  if (!accountExists(name)) {
    die(`Account "${name}" not found.  Run: ghswitch list`);
  }

  const acct = getAccount(name);

  print('');

  // 1. Update global git config (user.name + user.email)
  applyToGlobal(acct);
  print(ok(`git config  user.name  → ${acct.github_username}`));
  print(ok(`git config  user.email → ${acct.email}`));

  // 2. Update Windows Credential Manager / ~/.git-credentials (HTTPS token)
  const credResult = applyCredentials(acct);
  if (credResult.ok) {
    print(ok(`credentials → Windows Credential Manager updated for ${acct.github_username}`));
    print(dim(`               target: git:https://${acct.github_username}@github.com`));
  } else {
    print(warn(`credentials → ${credResult.message}`));
    print(dim(`             Add a token with: ghswitch pat ${name}`));
  }

  // 3. Update SSH config managed block (if key exists)
  if (acct.ssh_key) {
    const sshUpdated = activateAccount(name);
    if (sshUpdated) {
      print(ok(`ssh config  → ~/.ssh/config updated for "${name}"`));
    } else {
      print(warn('ssh config  → key path saved but file not found (skipped)'));
    }
  } else {
    print(dim('ssh config  → no SSH key for this account (skipped)'));
  }

  // 4. Record active account
  setActive(name);

  print('');
  print(bold(`Switched to: ${name}`));
  print(dim(`  github : ${acct.github_username}`));
  print(dim(`  email  : ${acct.email}`));
  print('');
};
