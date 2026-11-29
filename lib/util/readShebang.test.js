'use strict';

const { describe, it, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const readShebang = require('./readShebang');

describe('readShebang', () => {
    afterEach(() => mock.restoreAll());

    it('should read the shebang command', () => {
        const close = mock.method(fs, 'closeSync');

        assert.equal(readShebang(path.join(__dirname, '../../test/fixtures/shebang')), 'node');
        assert.equal(close.mock.callCount(), 1);
    });

    it('should read the shebang command of a short file without a trailing newline', () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cross-spawn-'));
        const file = path.join(dir, 'shebang');

        try {
            fs.writeFileSync(file, '#!/usr/bin/env node');

            assert.equal(readShebang(file), 'node');
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('should return null if the file has no shebang', () => {
        assert.equal(readShebang(path.join(__dirname, '../../test/fixtures/echo.js')), null);
    });

    it('should close the file descriptor when reading fails, including descriptor zero', () => {
        mock.method(fs, 'openSync', () => 0);
        mock.method(fs, 'readSync', () => {
            throw new Error('read failed');
        });
        const close = mock.method(fs, 'closeSync', () => {});

        assert.equal(readShebang('command'), null);
        assert.equal(close.mock.callCount(), 1);
        assert.deepEqual(close.mock.calls[0].arguments, [0]);
    });

    it('should close the file descriptor when the file is a directory', () => {
        const open = mock.method(fs, 'openSync');
        const close = mock.method(fs, 'closeSync');

        assert.equal(readShebang(__dirname), null);

        // Opening a directory fails on Windows, but succeeds on other platforms and then reading fails
        assert.equal(close.mock.callCount(), open.mock.calls.filter((call) => call.error === undefined).length);
    });

    it('should not close a file descriptor when opening fails', () => {
        mock.method(fs, 'openSync', () => {
            throw new Error('open failed');
        });
        const close = mock.method(fs, 'closeSync', () => {});

        assert.equal(readShebang('command'), null);
        assert.equal(close.mock.callCount(), 0);
    });

    it('should return null when closing also fails', () => {
        mock.method(fs, 'openSync', () => 0);
        mock.method(fs, 'readSync', () => {
            throw new Error('read failed');
        });
        mock.method(fs, 'closeSync', () => {
            throw new Error('close failed');
        });

        assert.equal(readShebang('command'), null);
    });
});
