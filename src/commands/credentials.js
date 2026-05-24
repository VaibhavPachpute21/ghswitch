'use strict';

/**
 * ghswitch credentials [name]
 *
 * Debug command: shows credential store status and lets you
 * manually force-write credentials for an account.
 * Useful when pull/push still uses the wrong account.
 */

const { getAccount, loadAccounts, getActive } = require('../lib/store');
const { applyCredentials, currentStoredUser, getHelperName, getPinnedUsername } = require('../lib/credentials');
const { execSync } = require('child_process');
const { print, ok, warn, err, info, bold, dim, die } = require('../lib/print');

module.exports = function credentials(name) {
  const accounts = loadAccounts();
  const active   = getActive();

  print('');
  print(bold('Credential store status'));
  print(dim('─────────────────────────────────────────'));

  // Show what git credential helper is configured
  const helper = getHelperName();
  print(info(`git credential.helper : ${helper}`));

  if (!helper || helper === '(none configured)') {
    print(warn('No credential helper configured! Git will always prompt for password.'));
    print(dim('  Fix: git config --global credential.helper manager'));
  }

  // Show what is currently stored
  const pinned = getPinnedUsername();
  const stored = currentStoredUser();
  print(info(`GCM pinned username    : ${pinned || '(not set — picker will appear!)'}`));
  print(info(`Currently stored user : ${stored || '(nothing stored)'}`));

  if (active) {
    const acct = getAccount(active);
    if (acct) {
      const match = stored === acct.github_username;
      if (match) {
        print(ok(`Matches active account "${active}" (${acct.github_username})`));
      } else {
        print(warn(`MISMATCH — stored="${stored || 'none'}" but active="${active}" expects "${acct.github_username}"`));
        print(dim(`  Fix: ghswitch switch ${active}`));
      }
    }
  }

  print('');

  // If a name was given, force-write credentials for that account
  if (name) {
    if (!accounts[name]) die(`Account "${name}" not found. Run: ghswitch list`);
    const acct = accounts[name];

    if (!acct.pat) {
      print(warn(`No token stored for "${name}".`));
      print(dim('  Add one: ghswitch pat ' + name));
      return;
    }

    print(info(`Force-writing credentials for "${name}" (${acct.github_username})…`));
    const result = applyCredentials(acct);
    if (result.ok) {
      print(ok('Credentials written to git credential store.'));
      const verify = currentStoredUser();
      print(ok(`Verified stored user: ${verify}`));
    } else {
      print(err(`Failed: ${result.message}`));
    }
    print('');
    return;
  }

  // Show all accounts and their token status
  const names = Object.keys(accounts);
  if (names.length) {
    print(bold('Saved accounts:'));
    for (const n of names) {
      const acct = accounts[n];
      const isActive = n === active;
      const hasPat = !!acct.pat;
      const activeTag = isActive ? dim(' (active)') : '';
      if (hasPat) {
        print(ok(`  ${n}${activeTag} — token saved`));
      } else {
        print(warn(`  ${n}${activeTag} — no token  →  ghswitch pat ${n}`));
      }
    }
    print('');
    print(dim('To force-write credentials: ghswitch credentials <name>'));
  }

  print('');
};
