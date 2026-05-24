'use strict';

const { accountExists, getAccount, loadAccounts } = require('../lib/store');
const { getPublicKey, testConnection, keyExists, generateKey } = require('../lib/ssh');
const { print, ok, warn, err, info, bold, dim, die } = require('../lib/print');

module.exports = function sshCmd(name, opts = {}) {
  if (!name) {
    const names = Object.keys(loadAccounts());
    print('');
    print(warn('Specify an account name.'));
    if (names.length) {
      print('');
      names.forEach((n) => print(`  • ${n}`));
    }
    print('');
    print(info('Usage:'));
    print(dim('  ghswitch ssh <name>          — show public key'));
    print(dim('  ghswitch ssh <name> --test   — test GitHub connection'));
    return;
  }

  if (!accountExists(name)) {
    die(`Account "${name}" not found.  Run: ghswitch list`);
  }

  const acct = getAccount(name);

  if (opts.test) {
    print('');
    print(info(`Testing SSH connection for "${bold(name)}" …`));
    const result = testConnection(name);
    if (result.ok) {
      print(ok(`Successfully authenticated as ${acct.github_username}`));
    } else {
      print(err(`Connection failed: ${result.reason}`));
      print('');
      print(dim('Make sure the public key is added to your GitHub account:'));
      print(dim('  GitHub → Settings → SSH and GPG keys → New SSH key'));
    }
    print('');
    return;
  }

  // show public key
  if (!keyExists(name)) {
    print('');
    print(warn(`No SSH key found for "${name}".`));
    print(dim(`  Generate one with: ghswitch add  (or re-add the account)`));
    print('');
    return;
  }

  const pub = getPublicKey(name);
  print('');
  print(bold(`Public SSH key for "${name}" (${acct.github_username}):`));
  print('');
  print(pub);
  print('');
  print(dim('Add this to GitHub → Settings → SSH and GPG keys → New SSH key'));
  print(dim(`Test it with: ghswitch ssh ${name} --test`));
  print('');
};
