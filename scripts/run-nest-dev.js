/**
 * Launches the Nest CLI for local development with a 4GB V8 heap.
 *
 * npm scripts run through cmd.exe on Windows, so a shell prefix such as
 * NODE_OPTIONS=--max-old-space-size=4096 is not portable. This wrapper sets
 * the flag in the environment and then starts the existing Nest CLI.
 *
 * Production `npm run start:prod` does not use this file.
 */
'use strict';

const { spawn } = require('node:child_process');
const path = require('node:path');

const HEAP_FLAG = '--max-old-space-size=4096';
const nestCli = path.join(
  __dirname,
  '..',
  'node_modules',
  '@nestjs',
  'cli',
  'bin',
  'nest.js',
);

const env = { ...process.env };
const current = env.NODE_OPTIONS ?? '';
if (!/(^|\s)--max-old-space-size(=|\s|$)/.test(current)) {
  env.NODE_OPTIONS = [current, HEAP_FLAG].filter(Boolean).join(' ');
}

const child = spawn(process.execPath, [nestCli, ...process.argv.slice(2)], {
  cwd: path.join(__dirname, '..'),
  env,
  stdio: 'inherit',
});

child.on('exit', (code) => {
  process.exit(code ?? 1);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    if (!child.killed) {
      child.kill(signal);
    }
  });
}
