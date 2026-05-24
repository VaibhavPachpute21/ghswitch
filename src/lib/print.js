'use strict';

// Tiny colour helpers — no chalk dependency needed
const c = {
  reset:  '\x1b[0m',
  bold:   '\x1b[1m',
  dim:    '\x1b[2m',
  green:  '\x1b[32m',
  yellow: '\x1b[33m',
  red:    '\x1b[31m',
  cyan:   '\x1b[36m',
  white:  '\x1b[37m',
};

// Disable colours when not a TTY (piped output, CI, etc.)
const noColor = !process.stdout.isTTY;
function col(code, text) {
  return noColor ? text : `${code}${text}${c.reset}`;
}

const ok   = (t) => col(c.green,  `✔ ${t}`);
const warn = (t) => col(c.yellow, `⚠ ${t}`);
const err  = (t) => col(c.red,    `✖ ${t}`);
const info = (t) => col(c.cyan,   `→ ${t}`);
const bold = (t) => col(c.bold,   t);
const dim  = (t) => col(c.dim,    t);

function print(msg = '')  { process.stdout.write(msg + '\n'); }
function die(msg, code=1) { process.stderr.write(err(msg) + '\n'); process.exit(code); }

module.exports = { ok, warn, err, info, bold, dim, print, die, col, c };
