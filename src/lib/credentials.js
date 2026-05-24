'use strict';

const { execSync, spawnSync } = require('child_process');
const fs   = require('fs');
const path = require('path');
const os   = require('os');

const IS_WIN         = process.platform === 'win32';
const GIT_CREDS_FILE = path.join(os.homedir(), '.git-credentials');

// ── git config ────────────────────────────────────────────────────────────────

function gitSet(key, value) {
  execSync(`git config --global "${key}" "${value}"`, { stdio: 'pipe' });
}

function gitGet(key) {
  try { return execSync(`git config --global "${key}"`, { stdio: 'pipe' }).toString().trim(); }
  catch { return null; }
}

function gitUnset(key) {
  try { execSync(`git config --global --unset "${key}"`, { stdio: 'pipe' }); } catch {}
}

// ── Windows: PowerShell writes to Credential Manager ─────────────────────────
// cmdkey fails with special chars in tokens.
// PowerShell's CredentialManager API handles them correctly.

function winWrite(username, token) {
  // Use PowerShell to write — handles special chars, no shell injection
  const ps = `
$username = '${username}'
$token = '${token.replace(/'/g, "''")}'  # escape single quotes for PS
$target = "git:https://$username@github.com"
$cred = New-Object System.Management.Automation.PSCredential(
  $username,
  (ConvertTo-SecureString $token -AsPlainText -Force)
)
[void][Windows.Security.Credentials.PasswordVault, Windows.Security.Credentials.PasswordVault, ContentType=WindowsRuntime]
$vault = New-Object Windows.Security.Credentials.PasswordVault
# Use cmdkey via .NET to avoid shell quoting issues
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$cm = [System.Runtime.InteropServices.Marshal]
$ptr = $cm::SecureStringToBSTR($cred.Password)
$plainToken = $cm::PtrToStringBSTR($ptr)
$cm::ZeroFreeBSTR($ptr)
cmd /c "cmdkey /add:$target /user:$username /pass:$plainToken"
`.trim();

  // Simpler approach: use PowerShell's credential cmdlet directly via .NET
  const psSimple = [
    `$u = '${username}'`,
    `$t = [System.Runtime.InteropServices.Marshal]::PtrToStringBSTR(`,
    `  [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR(`,
    `    (ConvertTo-SecureString '${token.replace(/'/g, "''")}' -AsPlainText -Force)`,
    `  )`,
    `)`,
    `$target = "git:https://$u@github.com"`,
    `$wc = New-Object System.Net.NetworkCredential($u, $t)`,
    `[void](cmdkey /delete:$target 2>$null)`,
    `$env:TEMP_TOKEN = $t`,
    `$env:TEMP_USER = $u`,
    `$env:TEMP_TARGET = $target`,
  ].join('; ');

  // Simplest reliable approach: write via .NET CredentialCache directly
  // using a here-string to avoid ALL quoting issues
  const script = `
$username = @'
${username}
'@
$username = $username.Trim()
$token = @'
${token}
'@
$token = $token.Trim()
$target = "git:https://$username@github.com"
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public class WinCred {
    [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
    public struct CREDENTIAL {
        public uint Flags;
        public uint Type;
        public string TargetName;
        public string Comment;
        public System.Runtime.InteropServices.ComTypes.FILETIME LastWritten;
        public uint CredentialBlobSize;
        public IntPtr CredentialBlob;
        public uint Persist;
        public uint AttributeCount;
        public IntPtr Attributes;
        public string TargetAlias;
        public string UserName;
    }
    [DllImport("advapi32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
    public static extern bool CredWrite([In] ref CREDENTIAL Credential, [In] uint Flags);
    [DllImport("advapi32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
    public static extern bool CredDelete(string target, uint type, uint flags);
}
'@
[void][WinCred]::CredDelete($target, 1, 0)
$tokenBytes = [System.Text.Encoding]::Unicode.GetBytes($token)
$blobPtr = [System.Runtime.InteropServices.Marshal]::AllocHGlobal($tokenBytes.Length)
[System.Runtime.InteropServices.Marshal]::Copy($tokenBytes, 0, $blobPtr, $tokenBytes.Length)
$cred = New-Object WinCred+CREDENTIAL
$cred.Type = 1
$cred.TargetName = $target
$cred.UserName = $username
$cred.CredentialBlobSize = $tokenBytes.Length
$cred.CredentialBlob = $blobPtr
$cred.Persist = 2
$result = [WinCred]::CredWrite([ref]$cred, 0)
[System.Runtime.InteropServices.Marshal]::FreeHGlobal($blobPtr)
if ($result) { Write-Output "OK" } else { Write-Error "CredWrite failed: $([System.Runtime.InteropServices.Marshal]::GetLastWin32Error())" }
`;

  const result = spawnSync('powershell', [
    '-NoProfile', '-NonInteractive', '-Command', script,
  ], { encoding: 'utf8', stdio: 'pipe' });

  if (result.error) throw result.error;
  if (result.stderr && result.stderr.includes('Error')) {
    throw new Error(result.stderr.trim());
  }
}

function winDeleteAll(oldUsername) {
  const targets = [
    'git:https://github.com',
    'git:https://www.github.com',
    'GitHub for Windows',
    'git:https://oauth2@github.com',
    ...(oldUsername ? [
      `git:https://${oldUsername}@github.com`,
      `git:https://${oldUsername}@www.github.com`,
    ] : []),
  ];

  // Use PowerShell for deletion too (consistent, no quoting issues)
  const deleteScript = targets.map(t =>
    `[void](cmdkey /delete:"${t}" 2>$null)`
  ).join('; ');

  // Also scan for any remaining github.com entries
  const scanScript = `
$list = cmdkey /list 2>$null
$list | Select-String 'github.com' | ForEach-Object {
  if ($_ -match 'LegacyGeneric:target=(.+)') {
    cmdkey /delete:$Matches[1].Trim() 2>$null
  }
}
`;

  spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', deleteScript + '; ' + scanScript], {
    encoding: 'utf8', stdio: 'pipe',
  });
}

// ── Linux/Mac: ~/.git-credentials ────────────────────────────────────────────

function unixNuke() {
  if (!fs.existsSync(GIT_CREDS_FILE)) return;
  const lines = fs.readFileSync(GIT_CREDS_FILE, 'utf8')
    .split('\n').filter(l => !l.includes('github.com'));
  fs.writeFileSync(GIT_CREDS_FILE, lines.join('\n') + '\n', 'utf8');
  fs.chmodSync(GIT_CREDS_FILE, 0o600);
}

function unixWrite(username, token) {
  unixNuke();
  const entry = `https://${encodeURIComponent(username)}:${encodeURIComponent(token)}@github.com`;
  const existing = fs.existsSync(GIT_CREDS_FILE)
    ? fs.readFileSync(GIT_CREDS_FILE, 'utf8').trimEnd() : '';
  fs.writeFileSync(GIT_CREDS_FILE,
    (existing ? existing + '\n' : '') + entry + '\n', 'utf8');
  fs.chmodSync(GIT_CREDS_FILE, 0o600);
  const helper = gitGet('credential.helper');
  if (!helper) gitSet('credential.helper', 'store');
}

function unixReadCurrentUser() {
  if (!fs.existsSync(GIT_CREDS_FILE)) return null;
  const line = fs.readFileSync(GIT_CREDS_FILE, 'utf8')
    .split('\n').find(l => l.includes('github.com'));
  if (!line) return null;
  const m = line.match(/https?:\/\/([^:@]+)[:|@]/);
  return m ? decodeURIComponent(m[1]) : null;
}

// ── Public API ────────────────────────────────────────────────────────────────

function applyCredentials(account) {
  if (!account.pat) {
    return { ok: false, message: 'No token saved. Run: ghswitch pat <name>' };
  }
  try {
    const oldUsername = gitGet('credential.https://github.com.username');

    if (IS_WIN) {
      winDeleteAll(oldUsername);
      gitSet('credential.https://github.com.username', account.github_username);
      winWrite(account.github_username, account.pat);
    } else {
      unixNuke();
      unixWrite(account.github_username, account.pat);
      gitSet('credential.https://github.com.username', account.github_username);
    }

    return { ok: true };
  } catch (e) {
    return { ok: false, message: e.message };
  }
}

function clearCredentials(username) {
  try {
    if (IS_WIN) winDeleteAll(username);
    else unixNuke();
    gitUnset('credential.https://github.com.username');
  } catch {}
}

function currentStoredUser() {
  const pinned = gitGet('credential.https://github.com.username');
  if (pinned) return pinned;
  if (!IS_WIN) return unixReadCurrentUser();
  return null;
}

function getHelperName() {
  const global = gitGet('credential.helper');
  const pinned = gitGet('credential.https://github.com.username');
  return [
    global  ? `global: ${global}` : 'global: (none)',
    pinned  ? `pinned user: ${pinned}` : 'pinned user: (not set — GCM will prompt!)',
  ].join(' | ');
}

function getPinnedUsername() {
  return gitGet('credential.https://github.com.username');
}

module.exports = {
  applyCredentials,
  clearCredentials,
  currentStoredUser,
  getHelperName,
  getPinnedUsername,
  IS_WIN,
};
