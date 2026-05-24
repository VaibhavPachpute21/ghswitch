'use strict';

const { execSync } = require('child_process');

function gitSet(key, value, opts = {}) {
  const scope = opts.local ? '--local' : '--global';
  execSync(`git config ${scope} ${key} "${value}"`, { stdio: 'pipe' });
}

function gitGet(key, opts = {}) {
  const scope = opts.local ? '--local' : '--global';
  try {
    return execSync(`git config ${scope} ${key}`, { stdio: 'pipe' }).toString().trim();
  } catch {
    return null;
  }
}

function gitUnset(key, opts = {}) {
  const scope = opts.local ? '--local' : '--global';
  try {
    execSync(`git config ${scope} --unset ${key}`, { stdio: 'pipe' });
  } catch {
    // key may not exist, that's fine
  }
}

function applyToGlobal(account) {
  gitSet('user.name',  account.github_username);
  gitSet('user.email', account.email);
}

function applyToLocal(account) {
  try {
    gitSet('user.name',  account.github_username, { local: true });
    gitSet('user.email', account.email,            { local: true });
  } catch {
    throw new Error('Not inside a git repository. Run this from inside a repo folder.');
  }
}

function getGlobalIdentity() {
  return {
    name:  gitGet('user.name'),
    email: gitGet('user.email'),
  };
}

module.exports = { applyToGlobal, applyToLocal, getGlobalIdentity, gitGet, gitSet, gitUnset };
