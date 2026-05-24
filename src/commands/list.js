'use strict';

const { loadAccounts, getActive } = require('../lib/store');
const { print, bold, ok, dim, warn } = require('../lib/print');

module.exports = function list() {
  const accounts = loadAccounts();
  const active   = getActive();
  const names    = Object.keys(accounts);

  if (names.length === 0) {
    print(warn('No accounts saved yet.  Run: ghswitch add'));
    return;
  }

  print('');
  print(bold('Saved accounts:'));
  print('');

  for (const name of names) {
    const acct   = accounts[name];
    const isActive = name === active;
    const marker = isActive ? ok('') : '  ';
    const tag    = isActive ? bold(name) + dim(' (active)') : name;
    print(`  ${marker} ${tag}`);
    print(dim(`       user  : ${acct.github_username}`));
    print(dim(`       email : ${acct.email}`));
    print(dim(`       ssh   : ${acct.ssh_key ? 'yes' : 'no (HTTPS token only)'}`));
    print('');
  }
};
