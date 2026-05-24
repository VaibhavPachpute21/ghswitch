# ghswitch — GitHub Account Manager

Switch between multiple GitHub accounts from the terminal — no copy-pasting tokens, no digging through Settings.

Works on **Windows, Linux, and macOS**. Requires Node.js ≥ 14.

```
$ ghswitch add
  Account alias: work
  Opening browser… ↗  (one click to Authorize)
  ✔ Authorized!
  ✔ GitHub user  : john-doe-corp
  ✔ Email        : john@company.com
  ✔ SSH key generated and uploaded to GitHub automatically
  ✔ Account "work" is ready!

$ ghswitch switch personal
  ✔ git config  user.name  → johndoe
  ✔ git config  user.email → john@gmail.com
  ✔ credentials → johndoe (HTTPS token updated)
  ✔ ssh config  → ~/.ssh/config updated
```

---

## Installation

### Option A — npm (recommended)

```bash
npm install -g ghswitch
```

### Option B — from source

```bash
git clone https://github.com/yourusername/gham
cd gham
npm install
npm install -g .
```

### Option C — without installing globally

```bash
# inside the gham folder:
node bin/ghswitch.js add
node bin/ghswitch.js switch work
```

---

## First-time setup (from scratch)

### Step 1 — Add your first account

```bash
ghswitch add
```

You'll be asked for a short alias (`work`, `personal`, anything you like).  
Then your browser opens to GitHub. Enter the short code shown in the terminal, click **Authorize**.  
That's it — gham fetches your username, email, generates an SSH key, and uploads it to GitHub automatically.

### Step 2 — Add your second account

Log out of GitHub in the browser first (or use a different browser / incognito window).  
Then:

```bash
ghswitch add
```

Same process — different alias this time (`personal`, `client`, etc.).

### Step 3 — Switch accounts

```bash
ghswitch switch work      # global — affects all repos
ghswitch switch personal  # global — affects all repos
```

### Step 4 — Per-repo override (optional)

If you keep work and personal repos mixed in the same folder:

```bash
cd ~/projects/my-personal-app
ghswitch use personal     # only affects this repo, global unchanged
```

### Step 5 — Verify everything works

```bash
ghswitch show             # current identity + credential store status
ghswitch doctor           # full system check
ghswitch ssh work --test  # test SSH connection for a specific account
```

---

## All commands

| Command | Alias | Description |
|---|---|---|
| `ghswitch add` | | Add an account (browser OAuth — no copy-paste) |
| `ghswitch list` | `ghswitch ls` | List all saved accounts |
| `ghswitch show` | | Show active account + git identity + credential store |
| `ghswitch switch <name>` | `gham sw` | Switch **global** git identity |
| `ghswitch use <name>` | | Set identity for **current repo only** |
| `ghswitch ssh <name>` | | Print public SSH key |
| `ghswitch ssh <name> --test` | | Test SSH connection to GitHub |
| `ghswitch pat <name>` | | Manually save a PAT (if OAuth isn't available) |
| `ghswitch remove <name>` | `gham rm` | Delete account + optionally revoke token |
| `ghswitch doctor` | | Full system diagnostic |

---

## How it works

### `ghswitch add` — OAuth Device Flow

ghswitch uses GitHub's **Device Authorization Flow** (the same one used by the GitHub CLI and VS Code):

```
1. gham  →  POST /login/device/code   →  GitHub
2. GitHub returns a short user_code (e.g. XXXX-XXXX)
3. gham opens your browser to github.com/login/device
4. You enter the code and click Authorize (one click, you're already logged in)
5. gham polls for the token automatically
6. gham calls GET /user to fetch your username + email
7. gham generates a local SSH key, uploads it via POST /user/keys
8. Everything saved — no Settings, no copy-pasting
```

### `ghswitch switch <name>` — what it updates

Every switch touches three things:

```
1. ~/.gitconfig         user.name + user.email (global git identity)
2. ~/.ssh/config        which SSH key to use for github.com
3. Credential store     Windows: Credential Manager  |  Mac/Linux: ~/.git-credentials
```

This means both SSH remotes (`git@github.com:...`) and HTTPS remotes (`https://github.com/...`) work correctly after switching.

### `ghswitch use <name>` — per-repo

Runs `git config --local` inside the current folder. Only affects that one repo.  
Useful when work and personal repos live in mixed folders.

---

## What gham stores

```
~/.ghswitch/
  accounts.json   — saved accounts (username, email, ssh key path, OAuth token)
  active          — name of currently active account

~/.ssh/
  gham_work           — SSH private key for "work" account
  gham_work.pub       — SSH public key
  gham_personal       — SSH private key for "personal" account
  gham_personal.pub   — SSH public key
  config              — managed block added/updated by gham
```

The OAuth token stored in `accounts.json` is the same token used for HTTPS git operations.  
It is stored locally — gham never sends it anywhere except the GitHub API.

---

## Windows notes

- Run in **Git Bash**, **PowerShell**, or **Windows Terminal** — all work
- The native Windows Command Prompt (`cmd.exe`) works but has no colour output
- Credential Manager is updated automatically via `cmdkey` (built into Windows)
- SSH keys work via Git for Windows's built-in SSH

## Linux notes

- SSH key upload requires `ssh-keygen` to be installed (usually pre-installed)
- HTTPS credentials are stored in `~/.git-credentials` (git's built-in store)
- Browser opens via `xdg-open` — works on GNOME, KDE, etc.

## macOS notes

- Browser opens via `open`
- HTTPS credentials go into `~/.git-credentials` (not Keychain, for simplicity)
- To use Keychain instead, set `git config --global credential.helper osxkeychain` manually

---

## Troubleshooting

**`ghswitch add` — browser didn't open**  
→ Copy the URL printed in the terminal and open it manually.

**SSH: "Permission denied (publickey)"**  
→ The key may not have uploaded. Run `ghswitch ssh work --test` to check.  
→ If it failed, run `ghswitch ssh work` to print the key, then add it at [github.com/settings/keys](https://github.com/settings/keys).

**Commits show wrong email**  
→ A repo-level git config may be overriding the global. Run `ghswitch use work` inside the repo.

**HTTPS push still uses old account (Windows)**  
→ Run `ghswitch show` — check if the credential store matches the active account.  
→ If not, run `ghswitch switch <name>` again to force-update Credential Manager.

**"Account already exists" error**  
→ Run `ghswitch remove <name>` first, then `ghswitch add` again.

```bash
ghswitch doctor     # always the first thing to run when something's wrong
```

---

## Publishing to npm

```bash
# Update version in package.json
npm publish
```

Users install with:
```bash
npm install -g ghswitch
```

---

## License

MIT
