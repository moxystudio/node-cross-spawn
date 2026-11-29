// Type tests for ES modules, checked with `npm run typecheck`
import type * as childProcess from 'node:child_process';
import type { ChildProcess, ChildProcessWithoutNullStreams, SpawnSyncReturns } from 'node:child_process';
import { spawn, spawnSync, type SpawnOptions, type SpawnSyncOptions } from 'cross-spawn';
// @ts-expect-error There's no default export
import crossSpawn from 'cross-spawn';

// Whether two types are exactly the same
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;

// The functions have exactly the same types as Node's, as they're drop in replacements
const sameSpawn: Equal<typeof spawn, typeof childProcess.spawn> = true;
const sameSpawnSync: Equal<typeof spawnSync, typeof childProcess.spawnSync> = true;
const sameOptions: Equal<SpawnOptions, childProcess.SpawnOptions> = true;
const sameSyncOptions: Equal<SpawnSyncOptions, childProcess.SpawnSyncOptions> = true;

const options: SpawnOptions = { cwd: '/', stdio: 'inherit' };
const syncOptions: SpawnSyncOptions = { cwd: '/', encoding: 'utf8' };

// Same overloads as Node's spawn
const child1: ChildProcess = spawn('npm', ['install'], options);
const child2: ChildProcess = spawn('npm', options);
const child3: ChildProcessWithoutNullStreams = spawn('npm', ['install']);

// Same overloads as Node's spawnSync
const result1: SpawnSyncReturns<Buffer> = spawnSync('npm', ['install']);
const result2: SpawnSyncReturns<string> = spawnSync('npm', ['install'], { encoding: 'utf8' });
const result3: SpawnSyncReturns<string | Buffer> = spawnSync('npm', syncOptions);

// @ts-expect-error The command must be a string
spawn(1);

// @ts-expect-error The arguments must be strings
spawnSync('npm', [1]);

// @ts-expect-error `spawn.sync()` is now `spawnSync()`
spawn.sync('npm');

export { sameSpawn, sameSpawnSync, sameOptions, sameSyncOptions, crossSpawn, child1, child2, child3, result1, result2, result3 };
