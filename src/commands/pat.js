'use strict';

/**
 * ghswitch pat <name>
 *
 * Saves a GitHub Personal Access Token for an account.
 * The token is used to update Windows Credential Manager (or ~/.git-credentials
 * on Linux/Mac) when switching accounts, so HTTPS pushes/pulls authenticate
 * as the correct user.
 *
 * How to create a PAT:
 *   GitHub → Settings → Developer settings → Personal access tokens → Tokens (classic)
 *   Scopes needed: repo  (for private repos)  or  public_repo  (public only)
 */

const readline = require('readline');

const { accountExists, getAccount, loadAccounts, addAccount } = require('../lib/store');
const { applyCredentials } = require('../lib/credentials');
const { print, ok, warn, info, bold, dim, die } = require('../lib/print');

function prompt(rl, question) {
  return new Promise((resolve) => {
    rl.question(`${question}: `, (ans) => resolve(ans.trim()));
  });
}

module.exports = async function pat(name) {
  if (!name) {
    const names = Object.keys(loadAccounts());
    print('');
    print(warn('Specify an account name.'));
    if (names.length) {
      print('');
      names.forEach((n) => print(`  • ${n}`));
    }
    print('');
    print(info('Usage: ghswitch pat <name>'));
    print('');
    print(dim('A PAT lets ghswitch update Windows Credential Manager (or ~/.git-credentials)'));
    print(dim('so HTTPS git operations use the correct account.'));
    print('');
    print(dim('Create one at: GitHub → Settings → Developer settings → Personal access tokens'));
    return;
  }

  if (!accountExists(name)) {
    die(`Account "${name}" not found.  Run: ghswitch list`);
  }

  const acct = getAccount(name);

  print('');
  print(bold(`Set Personal Access Token for "${name}" (${acct.github_username})`));
  print('');
  print(dim('  Create a PAT at:'));
  print(dim('  https://github.com/settings/tokens'));
  print(dim('  Scopes needed: repo (or public_repo for public repos only)'));
  print('');

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  try {
    const token = await prompt(rl, 'Paste your PAT (input is visible — clear screen after if needed)');
    if (!token) die('No token entered.');
    if (!token.startsWith('ghp_') && !token.startsWith('github_pat_')) {
      print(warn('Token does not look like a GitHub PAT (expected ghp_... or github_pat_...) — saving anyway.'));
    }

    // Save token into account record
    const accounts = require('../lib/store').loadAccounts();
    accounts[name].pat = token;
    require('../lib/store').saveAccounts(accounts);

    print('');
    print(ok('Token saved.'));

    // Apply immediately to OS credential store
    const result = applyCredentials({ ...acct, pat: token });
    if (result.ok) {
      print(ok(`Credential store updated → ${acct.github_username}`));
    } else {
      print(warn(`Could not update credential store: ${result.message}`));
    }

    print('');
    print(dim('Token will be applied automatically on every: ghswitch switch ' + name));
    print('');

  } finally {
    rl.close();
  }
};
