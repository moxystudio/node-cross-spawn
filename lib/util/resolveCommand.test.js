'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const { Worker } = require('worker_threads');
const resolveCommand = require('./resolveCommand');

const isWin = process.platform === 'win32';
const testDir = path.resolve(__dirname, '../../test');
const fixturesDir = path.join(testDir, 'fixtures');
const shebangFile = path.join(fixturesDir, 'shebang');

// Resolves the command from a worker thread, which can't change the process cwd
function resolveCommandFromWorker(command, { cwd, env }) {
    const workerCode = [
        'const { parentPort, workerData } = require("worker_threads");',
        'const resolveCommand = require(workerData.modulePath);',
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
            modulePath: require.resolve('./resolveCommand'),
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
    afterEach(() => jest.restoreAllMocks());

    describe('relative paths with a custom cwd', () => {
        it('should resolve them against the cwd', () => {
            expect(resolveCommand({ command: './fixtures/shebang', options: { cwd: testDir } })).toBe(shebangFile);
            expect(resolveCommand({ command: 'fixtures/shebang', options: { cwd: testDir } })).toBe(shebangFile);
        });

        it('should resolve them against a `file:` URL cwd', () => {
            expect(resolveCommand({ command: './fixtures/shebang', options: { cwd: pathToFileURL(`${testDir}/`) } })).toBe(shebangFile);
        });

        it('should resolve them against a `file:` URL from another context', () => {
            // URLs from other contexts, e.g. `vm`, aren't instances of this context's URL
            const cwd = { href: pathToFileURL(`${testDir}/`).href, protocol: 'file:' };

            expect(resolveCommand({ command: './fixtures/shebang', options: { cwd } })).toBe(shebangFile);
        });

        it('should resolve them against the cwd from worker threads', async () => {
            expect(await resolveCommandFromWorker('./fixtures/shebang', { cwd: testDir })).toEqual({ resolved: shebangFile });
        });

        it('should resolve them against a `file:` URL cwd from worker threads', async () => {
            expect(await resolveCommandFromWorker('./fixtures/shebang', { cwd: pathToFileURL(`${testDir}/`) })).toEqual({ resolved: shebangFile });
        });
    });

    describe('PATH entries', () => {
        it('should resolve relative entries against the cwd', () => {
            expect(resolveCommand({ command: 'shebang', options: { cwd: testDir, env: envWithPath('fixtures') } })).toBe(shebangFile);
        });

        it('should resolve relative entries against the cwd from worker threads', async () => {
            expect(await resolveCommandFromWorker('shebang', { cwd: testDir, env: envWithPath('fixtures') })).toEqual({ resolved: shebangFile });
        });

        it('should support quoted entries', () => {
            expect(resolveCommand({ command: 'shebang', options: { env: envWithPath(`"${fixturesDir}"`) } })).toBe(shebangFile);
        });

        it('should search the entries in order', () => {
            const env = envWithPath(['somedirthatwillneverexist', fixturesDir].join(path.delimiter));

            expect(resolveCommand({ command: 'shebang', options: { env } })).toBe(shebangFile);
        });

        it('should not resolve commands that are in none of them', () => {
            expect(resolveCommand({ command: 'shebang', options: { env: envWithPath(testDir) } })).toBe(undefined);
        });
    });

    it('should not resolve commands if the cwd is a URL other than `file:`', () => {
        const cwd = new URL('https://example.com/');

        expect(resolveCommand({ command: './fixtures/shebang', options: { cwd } })).toBe(undefined);
        expect(resolveCommand({ command: 'node', options: { cwd } })).toBe(undefined);
    });

    it('should fall back to the parent PATH if the custom env has none', () => {
        const expected = resolveCommand({ command: 'node', options: {} });

        expect(expected).toBeTruthy();
        expect(resolveCommand({ command: 'node', options: { env: { CROSS_SPAWN_TEST: '1' } } })).toBe(expected);
        expect(resolveCommand({ command: 'node', options: { env: envWithPath('') } })).toBe(expected);
    });

    it('should never change the process cwd', () => {
        const chdir = jest.spyOn(process, 'chdir');

        resolveCommand({ command: './fixtures/shebang', options: { cwd: testDir } });
        resolveCommand({ command: 'shebang', options: { cwd: testDir, env: envWithPath('fixtures') } });
        resolveCommand({ command: 'node', options: { cwd: testDir } });

        expect(chdir).not.toHaveBeenCalled();
    });

    if (isWin) {
        describe('PATHEXT with an empty entry on Windows', () => {
            const originalPathExt = process.env.PATHEXT;
            let dir;

            beforeAll(() => {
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

            afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

            it('should prefer a file with an extension, even if the directory has a dot', () => {
                const resolved = resolveCommand({ command: 'tool', options: { env: envWithPath(path.join(dir, 'shims.bin')) } });

                expect(resolved.toLowerCase()).toBe(path.join(dir, 'shims.bin', 'tool.cmd').toLowerCase());
            });

            it('should prefer a file with an extension in a cwd with a dot', () => {
                const resolved = resolveCommand({ command: 'tool', options: { cwd: path.join(dir, 'shims.bin'), env: envWithPath('') } });

                expect(resolved.toLowerCase()).toBe(path.join(dir, 'shims.bin', 'tool.cmd').toLowerCase());
            });

            it('should still find a file without an extension if there is no other', () => {
                const resolved = resolveCommand({ command: 'tool', options: { env: envWithPath(path.join(dir, 'only-sh.bin')) } });

                expect(resolved.toLowerCase()).toBe(path.join(dir, 'only-sh.bin', 'tool').toLowerCase());
            });
        });

        describe('bare command names on Windows', () => {
            let dir;

            beforeAll(() => {
                dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cross-spawn-'));
                fs.writeFileSync(path.join(dir, 'cross-spawn-tool.bat'), '@echo off\r\n');
            });

            afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

            it('should be searched in the cwd before PATH', () => {
                const resolved = resolveCommand({ command: 'cross-spawn-tool', options: { cwd: dir, env: envWithPath(fixturesDir) } });

                expect(resolved.toLowerCase()).toBe(path.join(dir, 'cross-spawn-tool.bat').toLowerCase());
            });

            it('should be searched in the cwd from worker threads', async () => {
                const { resolved } = await resolveCommandFromWorker('cross-spawn-tool', { cwd: dir, env: envWithPath(fixturesDir) });

                expect(resolved.toLowerCase()).toBe(path.join(dir, 'cross-spawn-tool.bat').toLowerCase());
            });
        });
    }
});
