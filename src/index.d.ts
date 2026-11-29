import type * as childProcess from 'node:child_process';

/**
 * Cross platform `child_process.spawn()`, with the same arguments and return value.
 */
export declare const spawn: typeof childProcess.spawn;

/**
 * Cross platform `child_process.spawnSync()`, with the same arguments and return value.
 */
export declare const spawnSync: typeof childProcess.spawnSync;

export type { SpawnOptions, SpawnSyncOptions } from 'node:child_process';
