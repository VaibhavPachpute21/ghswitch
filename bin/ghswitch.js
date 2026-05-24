#!/usr/bin/env node
'use strict';

const { Command } = require('commander');
const pkg         = require('../package.json');

const list   = require('../src/commands/list');
const show   = require('../src/commands/show');
const add    = require('../src/commands/add');
const switchCmd = require('../src/commands/switch');
const use    = require('../src/commands/use');
const remove = require('../src/commands/remove');
const sshCmd = require('../src/commands/ssh');
const patCmd = require('../src/commands/pat');
const credsCmd = require('../src/commands/credentials');
const fixCmd   = require('../src/commands/fix');
const doctor = require('../src/commands/doctor');

const program = new Command();

program
  .name('ghswitch')
  .description('GitHub Account Manager — switch between multiple GitHub accounts')
  .version(pkg.version, '-v, --version');

program
  .command('list')
  .alias('ls')
  .description('List all saved accounts')
  .action(list);

program
  .command('show')
  .description('Show currently active account and global git identity')
  .action(show);

program
  .command('add')
  .description('Add a new GitHub account (interactive)')
  .action(add);

program
  .command('switch [name]')
  .alias('sw')
  .description('Switch global git identity to a saved account')
  .action(switchCmd);

program
  .command('use [name]')
  .description('Set git identity for the current repo only (local override)')
  .action(use);

program
  .command('remove [name]')
  .alias('rm')
  .description('Remove a saved account')
  .action(remove);

program
  .command('ssh [name]')
  .description('Show public SSH key for an account')
  .option('--test', 'Test the SSH connection to GitHub')
  .action((name, opts) => sshCmd(name, opts));

program
  .command('fix')
  .description('Clean up stale credential config and re-apply active account (run if push still prompts)')
  .action(fixCmd);

program
  .command('credentials [name]')
  .alias('creds')
  .description('Show credential store status, or force-write credentials for an account')
  .action(credsCmd);

program
  .command('pat [name]')
  .description('Save a Personal Access Token for an account (fixes HTTPS credential issues)')
  .action(patCmd);

program
  .command('doctor')
  .description('Diagnose configuration issues')
  .action(doctor);

// Show help if no command given
if (process.argv.length < 3) {
  program.help();
}

program.parse(process.argv);
