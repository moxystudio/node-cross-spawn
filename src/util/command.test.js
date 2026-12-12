import { describe, it, before, after, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { pathToFileURL } from 'url';
import { Worker } from 'worker_threads';
import { resolveCommand } from './command.js';

const isWin = process.platform === 'win32';
const testDir = path.resolve(import.meta.dirname, '../../test');
const fixturesDir = path.join(testDir, 'fixtures');
const shebangFile = path.join(fixturesDir, 'shebang');

// Resolves the command from a worker thread, which can't change the process cwd
function resolveCommandFromWorker(command, { cwd, env }) {
    const workerCode = [
        'const { parentPort, workerData } = require("worker_threads");',
        'const { resolveCommand } = require(workerData.modulePath);',
        'const cwd = workerData.isUrl ? new URL(workerData.cwd) : workerData.cwd;',
        'try {',
        '    const options = { cwd, env: workerData.env };',
        '    parentPort.postMessage({ resolved: resolveCommand({ command: workerData.command, options }) });',
        '} catch (err) {',
        '    parentPort.postMessage({ error: err.code || err.message });',
        '}',
    ].join('\n');

    const worker = new Worker(workerCode, {
        eval: true,
        workerData: {
            modulePath: path.join(import.meta.dirname, 'command.js'),
            command,
            cwd: cwd instanceof URL ? cwd.href : cwd,
            isUrl: cwd instanceof URL,
            env,
        },
    });

    return new Promise((resolve, reject) => {
        worker.once('message', resolve);
        worker.once('error', reject);
        worker.once('exit', (code) => reject(new Error(`Worker exited with code ${code} without a result`)));
    });
}

// An environment whose PATH is only the given value, keeping the rest (e.g. PATHEXT on Windows)
function envWithPath(value) {
    const env = { ...process.env };

    Object.keys(env).filter((key) => key.toUpperCase() === 'PATH').forEach((key) => delete env[key]);

    return { ...env, PATH: value };
}

describe('resolveCommand', () => {
    afterEach(() => mock.restoreAll());

    describe('relative paths with a custom cwd', () => {
        it('should resolve them against the cwd', () => {
            assert.equal(resolveCommand({ command: './fixtures/shebang', options: { cwd: testDir } }), shebangFile);
            assert.equal(resolveCommand({ command: 'fixtures/shebang', options: { cwd: testDir } }), shebangFile);
        });

        it('should resolve them against a `file:` URL cwd', () => {
            assert.equal(resolveCommand({ command: './fixtures/shebang', options: { cwd: pathToFileURL(`${testDir}/`) } }), shebangFile);
        });

        it('should resolve them against a `file:` URL from another context', () => {
            // URLs from other contexts, e.g. `vm`, aren't instances of this context's URL
            const cwd = { href: pathToFileURL(`${testDir}/`).href, protocol: 'file:' };

            assert.equal(resolveCommand({ command: './fixtures/shebang', options: { cwd } }), shebangFile);
        });

        it('should resolve them against the cwd from worker threads', async () => {
            assert.deepEqual(await resolveCommandFromWorker('./fixtures/shebang', { cwd: testDir }), { resolved: shebangFile });
        });

        it('should resolve them against a `file:` URL cwd from worker threads', async () => {
            assert.deepEqual(await resolveCommandFromWorker('./fixtures/shebang', { cwd: pathToFileURL(`${testDir}/`) }), { resolved: shebangFile });
        });
    });

    describe('PATH entries', () => {
        it('should resolve relative entries against the cwd', () => {
            assert.equal(resolveCommand({ command: 'shebang', options: { cwd: testDir, env: envWithPath('fixtures') } }), shebangFile);
        });

        it('should resolve relative entries against the cwd from worker threads', async () => {
            assert.deepEqual(await resolveCommandFromWorker('shebang', { cwd: testDir, env: envWithPath('fixtures') }), { resolved: shebangFile });
        });

        it('should support quoted entries', () => {
            assert.equal(resolveCommand({ command: 'shebang', options: { env: envWithPath(`"${fixturesDir}"`) } }), shebangFile);
        });

        it('should search the entries in order', () => {
            const env = envWithPath(['somedirthatwillneverexist', fixturesDir].join(path.delimiter));

            assert.equal(resolveCommand({ command: 'shebang', options: { env } }), shebangFile);
        });

        it('should not resolve commands that are in none of them', () => {
            assert.equal(resolveCommand({ command: 'shebang', options: { env: envWithPath(testDir) } }), undefined);
        });

        it('should skip files that can\'t be read', () => {
            // e.g. on Windows, the App Execution Aliases of Microsoft Store apps, such as `winget.exe`, fail with EACCES
            const unreadableDir = path.join(testDir, 'unreadable');
            const { statSync } = fs;

            mock.method(fs, 'statSync', (file, options) => {
                if (path.dirname(file) === unreadableDir) {
                    throw Object.assign(new Error(`EACCES: permission denied, stat '${file}'`), { code: 'EACCES' });
                }

                return statSync(file, options);
            });

            const env = envWithPath([unreadableDir, fixturesDir].join(path.delimiter));

            assert.equal(resolveCommand({ command: 'shebang', options: { env } }), shebangFile);
            assert.equal(resolveCommand({ command: 'somecommandthatwillneverexist', options: { env } }), undefined);
        });
    });

    it('should not resolve commands if the cwd is a URL other than `file:`', () => {
        const cwd = new URL('https://example.com/');

        assert.equal(resolveCommand({ command: './fixtures/shebang', options: { cwd } }), undefined);
        assert.equal(resolveCommand({ command: 'node', options: { cwd } }), undefined);
    });

    it('should fall back to the parent PATH if the custom env has none', () => {
        const expected = resolveCommand({ command: 'node', options: {} });

        assert.ok(expected);
        assert.equal(resolveCommand({ command: 'node', options: { env: { CROSS_SPAWN_TEST: '1' } } }), expected);
        assert.equal(resolveCommand({ command: 'node', options: { env: envWithPath('') } }), expected);
    });

    it('should never change the process cwd', () => {
        const chdir = mock.method(process, 'chdir');

        resolveCommand({ command: './fixtures/shebang', options: { cwd: testDir } });
        resolveCommand({ command: 'shebang', options: { cwd: testDir, env: envWithPath('fixtures') } });
        resolveCommand({ command: 'node', options: { cwd: testDir } });

        assert.equal(chdir.mock.callCount(), 0);
    });

    if (isWin) {
        describe('PATHEXT with an empty entry on Windows', () => {
            const originalPathExt = process.env.PATHEXT;
            let dir;

            before(() => {
                // A dot in the directory name, like in `node_modules\.bin`
                dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cross-spawn.'));
                fs.mkdirSync(path.join(dir, 'shims.bin'));
                fs.writeFileSync(path.join(dir, 'shims.bin', 'tool'), '#!/bin/sh\n');
                fs.writeFileSync(path.join(dir, 'shims.bin', 'tool.cmd'), '@echo off\r\n');
                fs.mkdirSync(path.join(dir, 'only-sh.bin'));
                fs.writeFileSync(path.join(dir, 'only-sh.bin', 'tool'), '#!/bin/sh\n');
            });

            beforeEach(() => {
                process.env.PATHEXT = '.COM;.EXE;.BAT;.CMD;';
            });

            afterEach(() => {
                process.env.PATHEXT = originalPathExt;
            });

            after(() => fs.rmSync(dir, { recursive: true, force: true }));

            it('should prefer a file with an extension, even if the directory has a dot', () => {
                const resolved = resolveCommand({ command: 'tool', options: { env: envWithPath(path.join(dir, 'shims.bin')) } });

                assert.equal(resolved.toLowerCase(), path.join(dir, 'shims.bin', 'tool.cmd').toLowerCase());
            });

            it('should prefer a file with an extension in a cwd with a dot', () => {
                const resolved = resolveCommand({ command: 'tool', options: { cwd: path.join(dir, 'shims.bin'), env: envWithPath('') } });

                assert.equal(resolved.toLowerCase(), path.join(dir, 'shims.bin', 'tool.cmd').toLowerCase());
            });

            it('should still find a file without an extension if there is no other', () => {
                const resolved = resolveCommand({ command: 'tool', options: { env: envWithPath(path.join(dir, 'only-sh.bin')) } });

                assert.equal(resolved.toLowerCase(), path.join(dir, 'only-sh.bin', 'tool').toLowerCase());
            });
        });

        describe('bare command names on Windows', () => {
            let dir;

            before(() => {
                dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cross-spawn-'));
                fs.writeFileSync(path.join(dir, 'cross-spawn-tool.bat'), '@echo off\r\n');
            });

            after(() => fs.rmSync(dir, { recursive: true, force: true }));

            it('should be searched in the cwd before PATH', () => {
                const resolved = resolveCommand({ command: 'cross-spawn-tool', options: { cwd: dir, env: envWithPath(fixturesDir) } });

                assert.equal(resolved.toLowerCase(), path.join(dir, 'cross-spawn-tool.bat').toLowerCase());
            });

            it('should be searched in the cwd from worker threads', async () => {
                const { resolved } = await resolveCommandFromWorker('cross-spawn-tool', { cwd: dir, env: envWithPath(fixturesDir) });

                assert.equal(resolved.toLowerCase(), path.join(dir, 'cross-spawn-tool.bat').toLowerCase());
            });
        });
    }
});
