'use strict';

const { getActive, getAccount } = require('../lib/store');
const { getGlobalIdentity }     = require('../lib/gitconfig');
const { currentStoredUser, getHelperName } = require('../lib/credentials');
const { print, bold, dim, warn, info, ok } = require('../lib/print');

module.exports = function show() {
  const active = getActive();
  const git    = getGlobalIdentity();
  const stored = currentStoredUser();

  print('');
  print(bold('Current global git identity:'));
  print(dim(`  user.name  : ${git.name  || '(not set)'}`));
  print(dim(`  user.email : ${git.email || '(not set)'}`));

  print('');
  print(bold('Credential store (HTTPS):'));
  print(dim(`  helper : ${getHelperName()}`));
  if (stored) {
    print(dim(`  stored user : ${stored}`));
    if (active && getAccount(active)) {
      const acct = getAccount(active);
      if (stored === acct.github_username) {
        print(ok(`  matches active account "${active}"`));
      } else {
        print(warn(`  MISMATCH — stored as "${stored}" but active account is "${active}" (${acct.github_username})`));
        print(dim(`  Fix with: ghswitch switch ${active}`));
      }
    }
  } else {
    print(dim('  (nothing stored — HTTPS pushes will prompt for credentials)'));
  }

  if (active) {
    const acct = getAccount(active);
    print('');
    print(info(`Active ghswitch account: ${bold(active)}`));
    if (acct) {
      print(dim(`  github user : ${acct.github_username}`));
      print(dim(`  email       : ${acct.email}`));
      print(dim(`  PAT saved   : ${acct.pat ? 'yes' : 'no  (add with: ghswitch pat ' + active + ')'}`));
    }
  } else {
    print('');
    print(warn('No active ghswitch account set.  Run: ghswitch switch <name>'));
  }
  print('');
};
