// Type tests for CommonJS, checked with `npm run typecheck`
import type { ChildProcess, SpawnSyncReturns } from 'node:child_process';
import { spawn, spawnSync } from 'cross-spawn';
import crossSpawn = require('cross-spawn');

const child: ChildProcess = spawn('npm', ['install'], { stdio: 'inherit' });
const result: SpawnSyncReturns<Buffer> = crossSpawn.spawnSync('npm', ['install']);

// @ts-expect-error There's no default export, the module is required as a namespace
crossSpawn('npm');

export { child, result, spawnSync };
