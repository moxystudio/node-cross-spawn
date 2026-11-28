'use strict';

const path = require('path');
const { pathToFileURL } = require('url');
const { Worker } = require('worker_threads');
const resolveCommand = require('./resolveCommand');

const testDir = path.resolve(__dirname, '../../test');
const shebangFile = path.join(testDir, 'fixtures', 'shebang');

// Resolves the command from a worker thread, which can't change the process cwd
function resolveCommandFromWorker(command, cwd) {
    const workerCode = [
        'const { parentPort, workerData } = require("worker_threads");',
        'const resolveCommand = require(workerData.modulePath);',
        'const cwd = workerData.isUrl ? new URL(workerData.cwd) : workerData.cwd;',
        'try {',
        '    parentPort.postMessage({ resolved: resolveCommand({ command: workerData.command, options: { cwd } }) });',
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
        },
    });

    return new Promise((resolve, reject) => {
        worker.once('message', resolve);
        worker.once('error', reject);
        worker.once('exit', (code) => reject(new Error(`Worker exited with code ${code} without a result`)));
    });
}

describe('resolveCommand', () => {
    describe('relative paths with a custom cwd', () => {
        it('should resolve them against the cwd', () => {
            expect(resolveCommand({ command: './fixtures/shebang', options: { cwd: testDir } })).toBe(shebangFile);
            expect(resolveCommand({ command: 'fixtures/shebang', options: { cwd: testDir } })).toBe(shebangFile);
        });

        it('should resolve them against a `file:` URL cwd', () => {
            expect(resolveCommand({ command: './fixtures/shebang', options: { cwd: pathToFileURL(`${testDir}/`) } }))
            .toBe(shebangFile);
        });

        it('should not resolve them if the cwd is a URL other than `file:`', () => {
            expect(resolveCommand({ command: './fixtures/shebang', options: { cwd: new URL('https://example.com/') } }))
            .toBe(undefined);
        });

        it('should resolve them against the cwd from worker threads', async () => {
            await expect(resolveCommandFromWorker('./fixtures/shebang', testDir)).resolves.toEqual({ resolved: shebangFile });
        });

        it('should resolve them against a `file:` URL cwd from worker threads', async () => {
            await expect(resolveCommandFromWorker('./fixtures/shebang', pathToFileURL(`${testDir}/`)))
            .resolves.toEqual({ resolved: shebangFile });
        });
    });
});
