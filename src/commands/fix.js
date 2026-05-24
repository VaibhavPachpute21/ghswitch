'use strict';

/**
 * ghswitch fix
 *
 * Cleans up misconfigured git credential settings from previous ghswitch
 * versions and re-applies the active account's credentials correctly.
 * Run this if push/pull still asks for login after switching.
 */

const { execSync } = require('child_process');
const { getActive, getAccount } = require('../lib/store');
const { applyCredentials, IS_WIN } = require('../lib/credentials');
const { print, ok, warn, info, bold, dim, die } = require('../lib/print');

module.exports = function fix() {
  print('');
  print(bold('ghswitch fix — cleaning up credential configuration'));
  print(dim('─────────────────────────────────────────────────────'));
  print('');

  // Step 1: Remove the broken per-host helper override from previous versions
  print(info('Step 1: Removing stale credential helper overrides…'));
  try {
    execSync('git config --global --unset credential.https://github.com.helper', { stdio: 'pipe' });
    print(ok('Removed credential.https://github.com.helper override'));
  } catch {
    print(dim('  (no override was set — OK)'));
  }

  // Step 2: Remove broken generic target from Windows Credential Manager
  if (IS_WIN) {
    print(info('Step 2: Removing old generic GitHub entries from Credential Manager…'));
    const oldTargets = [
      'git:https://github.com',
      'git:https://www.github.com',
      'GitHub for Windows',
      'git:https://oauth2@github.com',
    ];
    for (const t of oldTargets) {
      try {
        execSync(`cmdkey /delete:"${t}"`, { stdio: 'pipe', shell: true });
        print(ok(`  Deleted: ${t}`));
      } catch {
        print(dim(`  Not found: ${t}`));
      }
    }
    // Scan and nuke all remaining github.com entries
    try {
      const out = execSync('cmdkey /list', { stdio: 'pipe', shell: true }).toString();
      for (const line of out.split('\n')) {
        if (line.toLowerCase().includes('github.com')) {
          const m = line.match(/LegacyGeneric:target=(.+)/i);
          if (m) {
            const target = m[1].trim();
            try {
              execSync(`cmdkey /delete:"${target}"`, { stdio: 'pipe', shell: true });
              print(ok(`  Deleted: ${target}`));
            } catch {}
          }
        }
      }
    } catch {}
  } else {
    print(info('Step 2: Clearing github.com from ~/.git-credentials…'));
    const credFile = require('path').join(require('os').homedir(), '.git-credentials');
    const fs = require('fs');
    if (require('fs').existsSync(credFile)) {
      const lines = fs.readFileSync(credFile, 'utf8').split('\n').filter(l => !l.includes('github.com'));
      fs.writeFileSync(credFile, lines.join('\n'), 'utf8');
      print(ok('Cleared github.com from ~/.git-credentials'));
    } else {
      print(dim('  No .git-credentials file found — OK'));
    }
  }

  // Step 3: Re-apply active account credentials
  print('');
  print(info('Step 3: Re-applying active account credentials…'));
  const active = getActive();
  if (!active) {
    print(warn('No active account set. Run: ghswitch switch <name>'));
    return;
  }
  const acct = getAccount(active);
  if (!acct) {
    print(warn(`Active account "${active}" not found in store.`));
    return;
  }
  if (!acct.pat) {
    print(warn(`No token for "${active}". Run: ghswitch pat ${active}`));
    return;
  }

  const result = applyCredentials(acct);
  if (result.ok) {
    print(ok(`Credentials written for "${bold(active)}" (${acct.github_username})`));
    if (IS_WIN) {
      print(ok(`Windows Credential Manager target: git:https://${acct.github_username}@github.com`));
    }
  } else {
    print(warn(`Failed to apply credentials: ${result.message}`));
  }

  print('');
  print(bold('Done! Now try your git push again.'));
  print(dim('If it still fails, run: ghswitch doctor'));
  print('');
};
