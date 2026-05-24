'use strict';

const readline = require('readline');

const { requestDeviceCode, openBrowser, pollForToken,
        fetchUser, fetchUserEmails, uploadSshKey,
        validateTokenScopes, revokeExistingToken } = require('../lib/auth');
const { accountExists, addAccount, getAccount, loadAccounts } = require('../lib/store');
const { generateKey, getPublicKey }    = require('../lib/ssh');
const { applyCredentials }             = require('../lib/credentials');
const { print, ok, warn, info, bold, dim, die, err } = require('../lib/print');

function prompt(rl, question, fallback = '') {
  return new Promise((resolve) => {
    const q = fallback ? `${question} [${dim(fallback)}]: ` : `${question}: `;
    rl.question(q, (ans) => resolve(ans.trim() || fallback));
  });
}

function spinner(label) {
  const frames = ['⠋','⠙','⠹','⠸','⠼','⠴','⠦','⠧','⠇','⠏'];
  let i = 0;
  const id = setInterval(() => {
    process.stdout.write(`\r${frames[i++ % frames.length]}  ${label}   `);
  }, 100);
  return () => { clearInterval(id); process.stdout.write('\r' + ' '.repeat(label.length + 8) + '\r'); };
}

module.exports = async function add() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  print('');
  print(bold('Add a new GitHub account'));
  print(dim('─────────────────────────────────────────'));

  try {
    // ── Account alias ─────────────────────────────────────────────────────────
    const name = await prompt(rl, 'Account alias (e.g. work, personal)');
    if (!name) die('Alias cannot be empty.');
    if (!/^[a-zA-Z0-9_-]+$/.test(name)) die('Alias must be letters, numbers, _ or -');
    if (accountExists(name)) {
      die(`Account "${name}" already exists.  Delete it first: ghswitch remove ${name}`);
    }

    // ── Revoke any existing token for this app BEFORE requesting new one ──────
    // This prevents GitHub from reusing an old limited-scope authorization.
    // We check if any saved account has a token we can revoke first.
    print('');
    print(info('Starting GitHub login…'));

    const allAccounts = loadAccounts();
    const anyOldToken = Object.values(allAccounts).find(a => a.pat)?.pat;
    if (anyOldToken) {
      process.stdout.write(dim('  Revoking old authorization to ensure fresh scopes… '));
      await revokeExistingToken(anyOldToken);
      print(dim('done'));
    }

    // ── OAuth Device Flow ─────────────────────────────────────────────────────
    let deviceData;
    try {
      deviceData = await requestDeviceCode();
    } catch (e) {
      die(`Could not reach GitHub: ${e.message}\nCheck your internet connection.`);
    }

    const { device_code, user_code, verification_uri, interval } = deviceData;

    print('');
    print(bold('Open your browser and enter this code:'));
    print('');
    print('  ' + bold(user_code));
    print('');
    print(dim(`  URL: ${verification_uri}`));
    print('');

    const opened = openBrowser(verification_uri);
    if (opened) print(ok('Browser opened — enter the code above and click Authorize'));
    else        print(warn(`Open manually: ${verification_uri}`));
    print(dim('  (polling every 5 seconds — you have 15 minutes to authorize)'));
    print('');

    // ── Poll for token ────────────────────────────────────────────────────────
    let token;
    const stopSpinner = spinner('Waiting for you to click Authorize in the browser…');
    try {
      token = await pollForToken(device_code, interval || 5);
    } catch (e) {
      stopSpinner();
      die(`Authorization failed: ${e.message}`);
    }
    stopSpinner();
    print(ok('Authorized!'));

    // ── Validate scopes ───────────────────────────────────────────────────────
    const scopes = await validateTokenScopes(token);
    if (!scopes.hasRepo) {
      // Scopes are still insufficient even after fresh auth.
      // Revoke this token immediately and abort — don't save a broken token.
      await revokeExistingToken(token);
      print('');
      die(
        'Token is missing "repo" scope.\n\n' +
        '  This means the OAuth App has a stale authorization on GitHub.\n' +
        '  Fix it manually (one time only):\n\n' +
        '  1. Go to: github.com → Settings → Applications → Authorized OAuth Apps\n' +
        '  2. Find your app → click it → click "Revoke"\n' +
        '  3. Run: ghswitch add again\n\n' +
        '  After revoking, GitHub will always ask for full permissions fresh.'
      );
    }

    const keyBadge = scopes.hasWriteKey ? '✔' : '✖';
    print(ok(`Token scopes verified — repo ✔  user ✔  write:public_key ${keyBadge}`));

    // ── Fetch user info ───────────────────────────────────────────────────────
    print('');
    print(info('Fetching your GitHub profile…'));

    let user;
    try { user = await fetchUser(token); }
    catch (e) { die(`Could not fetch GitHub user: ${e.message}`); }

    const github_username = user.login;
    let email = user.email;
    if (!email) {
      const emails = await fetchUserEmails(token);
      email = emails[0] || null;
    }

    let finalEmail = email;
    if (!finalEmail) {
      print(warn('No public email on your GitHub profile.'));
      finalEmail = await prompt(rl, 'Enter commit email address');
      if (!finalEmail || !finalEmail.includes('@')) die('Invalid email.');
    }

    print(ok(`GitHub user : ${github_username}`));
    print(ok(`Email       : ${finalEmail}`));

    // ── Generate SSH key ──────────────────────────────────────────────────────
    print('');
    print(info('Generating SSH key…'));
    const keyPath = generateKey(name, finalEmail);
    const pubKey  = getPublicKey(name);
    print(ok(`SSH key generated: ~/.ssh/ghswitch_${name}`));

    // ── Upload SSH key ────────────────────────────────────────────────────────
    print(info('Uploading SSH key to GitHub…'));
    const keyTitle    = `ghswitch-${name} (${new Date().toISOString().slice(0,10)})`;
    const uploadResult = await uploadSshKey(token, keyTitle, pubKey);

    if (uploadResult.ok) {
      if (uploadResult.alreadyExists) print(ok('SSH key already on GitHub'));
      else                            print(ok(`SSH key added to GitHub: "${keyTitle}"`));
    } else {
      print(warn(`SSH key upload failed: ${uploadResult.error}`));
      print(dim(`  Add manually: ghswitch ssh ${name}`));
    }

    // ── Save account ──────────────────────────────────────────────────────────
    addAccount(name, { github_username, email: finalEmail, ssh_key: keyPath, pat: token });
    applyCredentials({ github_username, pat: token });

    print('');
    print(dim('─────────────────────────────────────────'));
    print(ok(`Account "${bold(name)}" is ready!`));
    print('');
    print(info(`Activate globally:   ghswitch switch ${name}`));
    print(info(`Use in this repo:    ghswitch use ${name}`));
    print('');

  } finally {
    rl.close();
  }
};
