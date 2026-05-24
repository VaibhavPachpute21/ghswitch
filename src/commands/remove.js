'use strict';

const readline = require('readline');

const { accountExists, removeAccount, getActive, loadAccounts, getAccount } = require('../lib/store');
const { deleteKey, removeManagedBlock } = require('../lib/ssh');
const { revokeToken } = require('../lib/auth');
const { print, ok, warn, bold, dim, die, info } = require('../lib/print');

function promptYN(rl, question) {
  return new Promise((resolve) => {
    rl.question(`${question} [y/N]: `, (ans) => {
      resolve(ans.trim().toLowerCase() === 'y');
    });
  });
}

module.exports = async function remove(name) {
  if (!name) {
    const names = Object.keys(loadAccounts());
    print('');
    print(warn('Specify an account to remove.'));
    if (names.length) {
      print('');
      print('Saved accounts:');
      names.forEach((n) => print(`  • ${n}`));
    }
    print('');
    print(info('Usage: ghswitch remove <name>'));
    return;
  }

  if (!accountExists(name)) {
    die(`Account "${name}" not found.  Run: ghswitch list`);
  }

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  try {
    const confirmed = await promptYN(rl, `Remove account "${bold(name)}"?`);
    if (!confirmed) {
      print(dim('Aborted.'));
      return;
    }

    const delKey = await promptYN(rl, 'Also delete the SSH key files from disk?');
    const revokeOAuth = await promptYN(rl, 'Revoke the GitHub OAuth token for this account?');

    // Revoke OAuth token if requested
    if (revokeOAuth) {
      const acct = getAccount(name);
      if (acct && acct.pat) {
        process.stdout.write(dim('  Revoking token… '));
        await revokeToken(acct.pat);
        print(ok('Token revoked.'));
      } else {
        print(dim('  No token stored — skipping revoke.'));
      }
    }

    // Remove key files if requested
    if (delKey) {
      deleteKey(name);
      print(ok('SSH key files deleted.'));
    }

    // If this was the active account, clear SSH managed block
    if (getActive() === name) {
      removeManagedBlock();
      print(ok('Removed ghswitch SSH config block (was active account).'));
    }

    removeAccount(name);
    print(ok(`Account "${bold(name)}" removed.`));
    print('');

  } finally {
    rl.close();
  }
};
