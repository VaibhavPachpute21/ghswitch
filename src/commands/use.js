'use strict';

const { getAccount, accountExists, loadAccounts } = require('../lib/store');
const { applyToLocal } = require('../lib/gitconfig');
const { print, ok, warn, info, bold, dim, die } = require('../lib/print');

module.exports = function use(name) {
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
    print(info('Usage: ghswitch use <name>'));
    return;
  }

  if (!accountExists(name)) {
    die(`Account "${name}" not found.  Run: ghswitch list`);
  }

  const acct = getAccount(name);

  try {
    applyToLocal(acct);
  } catch (e) {
    die(e.message);
  }

  print('');
  print(ok(`Local repo identity set to "${bold(name)}"`));
  print(dim(`  user.name  = ${acct.github_username}`));
  print(dim(`  user.email = ${acct.email}`));
  print('');
  print(dim('  (Only affects this repo — global config unchanged)'));
  print('');

  if (acct.ssh_key) {
    print(info('Tip: this repo\'s remote still uses the globally active SSH key.'));
    print(dim('     If you need per-repo SSH, update the remote URL to use the ssh alias:'));
    print(dim(`     git remote set-url origin git@github.com:<org>/<repo>.git`));
    print('');
  }
};
