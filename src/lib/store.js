'use strict';

const fs   = require('fs');
const path = require('path');
const os   = require('os');

const GHAM_DIR      = path.join(os.homedir(), '.ghswitch');
const ACCOUNTS_FILE = path.join(GHAM_DIR, 'accounts.json');
const ACTIVE_FILE   = path.join(GHAM_DIR, 'active');

function ensureDir() {
  if (!fs.existsSync(GHAM_DIR)) {
    fs.mkdirSync(GHAM_DIR, { recursive: true });
  }
}

function loadAccounts() {
  ensureDir();
  if (!fs.existsSync(ACCOUNTS_FILE)) return {};
  try {
    return JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function saveAccounts(accounts) {
  ensureDir();
  fs.writeFileSync(ACCOUNTS_FILE, JSON.stringify(accounts, null, 2), 'utf8');
}

function getActive() {
  if (!fs.existsSync(ACTIVE_FILE)) return null;
  return fs.readFileSync(ACTIVE_FILE, 'utf8').trim() || null;
}

function setActive(name) {
  ensureDir();
  fs.writeFileSync(ACTIVE_FILE, name, 'utf8');
}

function getAccount(name) {
  const accounts = loadAccounts();
  return accounts[name] || null;
}

function accountExists(name) {
  return !!getAccount(name);
}

function addAccount(name, data) {
  const accounts = loadAccounts();
  accounts[name] = { ...data, created_at: new Date().toISOString() };
  saveAccounts(accounts);
}

function removeAccount(name) {
  const accounts = loadAccounts();
  delete accounts[name];
  saveAccounts(accounts);
  // clear active if it was the removed account
  if (getActive() === name) {
    fs.writeFileSync(ACTIVE_FILE, '', 'utf8');
  }
}

module.exports = {
  GHAM_DIR,
  loadAccounts,
  saveAccounts,
  getActive,
  setActive,
  getAccount,
  accountExists,
  addAccount,
  removeAccount,
};
