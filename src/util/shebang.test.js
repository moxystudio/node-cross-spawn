import { describe, it, after, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { readShebang } from './shebang.js';

describe('readShebang', () => {
    afterEach(() => mock.restoreAll());

    it('should read the shebang command', () => {
        const close = mock.method(fs, 'closeSync');

        assert.deepEqual(
            readShebang(path.join(import.meta.dirname, '../../test/fixtures/shebang'), {}),
            { command: 'node', args: [], env: {} }
        );
        assert.equal(close.mock.callCount(), 1);
    });

    describe('parsing', () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cross-spawn-'));
        const file = path.join(dir, 'shebang');
        const env = { Foo: 'foo bar', EMPTY: '', UNDEFINED: undefined, Path: 'a', PATH: 'b', __proto__: { INHERITED: 'c' } };

        after(() => fs.rmSync(dir, { recursive: true, force: true }));

        const read = (content) => {
            fs.writeFileSync(file, content);

            return readShebang(file, env);
        };

        it('should read the shebang command of a short file without a trailing newline', () => {
            assert.deepEqual(read('#!/usr/bin/env node'), { command: 'node', args: [], env });
        });

        [
            // Without `env -S`, arguments are only separated by whitespace
            ['#!/bin/sh', ['sh']],
            ['#! \t/bin/sh -e  -u\r\n', ['sh', '-e', '-u']],
            ['#!/usr/bin/env  node\t--flag \n', ['node', '--flag']],
            ['#!/usr/bin/env node "${FOO}\\_"', ['node', '"${FOO}\\_"']],
            ['#!/usr/bin/env node a#b # comment', ['node', 'a#b']],
            ['#!/usr/bin/env /usr/bin/node', ['node']],
            ['#!/usr/bin/env ./bin/node', ['./bin/node']],
            ['#!C:\\Program Files\\nodejs\\node.exe --flag\r\n', ['C:\\Program Files\\nodejs\\node.exe', '--flag']],
            ['#!C:\\Program Files\\node.exe.d\\node --flag', ['C:\\Program Files\\node.exe.d\\node', '--flag']],
            ['#!\\\\host\\my share\\node.EXE a\\b.exe', ['\\\\host\\my share\\node.EXE', 'a\\b.exe']],
            ['#!bin\\my node.cmd', ['bin\\my node.cmd']],
            ['#!C:/msys64/usr/bin/env node.exe', ['node.exe']],
            // With `env -S`, the results are the same as the ones of GNU env
            ['#!/usr/bin/env -S node --flag', ['node', '--flag']],
            ['#!/usr/bin/env -Snode\ta\fb\vc', ['node', 'a', 'b', 'c']],
            ['#!/usr/bin/env -S -- node --', ['node', '--']],
            ['#!/usr/bin/env -S node "a  b"\'c  d\' "" \'\'', ['node', 'a  bc  d', '', '']],
            ['#!/usr/bin/env -S node "it\'s" \'"\' ""a', ['node', 'it\'s', '"', 'a']],
            ['#!/usr/bin/env -S node ${FOO} "${foo}!" \'${FOO}\'', ['node', 'foo bar', 'foo bar!', '${FOO}']],
            ['#!/usr/bin/env -S node ${NOPE} ${UNDEFINED} "${NOPE}" ${EMPTY} a${NOPE}', ['node', '', '', 'a']],
            ['#!/usr/bin/env -S node\\_a "b\\_c" \\"\\\\\\#\\f\\n\\r\\t\\v', ['node', 'a', 'b c', '"\\#\f\n\r\t\v']],
            ['#!/usr/bin/env -S node \'\\\'\\\\\\n\\c\'', ['node', '\'\\\\n\\c']],
            ['#!/usr/bin/env -S node ${path} ${INHERITED}', ['node', 'b', 'c']],
            ['#!/usr/bin/env -S node a\u00a0b "\u2028"', ['node', 'a\u00a0b', '\u2028']],
            ['#!/usr/bin/env -S --unset=FOO node', ['--unset=FOO', 'node']],
            ['#!/usr/bin/env -S =FOO node', ['=FOO', 'node']],
            ['#!/usr/bin/env -S node a#b ""# "#" # comment', ['node', 'a#b', '#', '#']],
            ['#!/usr/bin/env -S node a\\cb c', ['node', 'a']],
            [`#!/usr/bin/env -S node ${'a'.repeat(300)}`, ['node', 'a'.repeat(300)]],
        ].forEach(([content, [command, ...args]]) => {
            it(`should parse ${JSON.stringify(content)}`, () => {
                assert.deepEqual(read(content), { command, args, env });
            });
        });

        it('should set variables without changing the original environment', () => {
            const original = { ...env };
            const { command, args, env: newEnv } = read('#!/usr/bin/env -S -- FOO=${FOO}=1 "BAR=a b" --BAZ=1 PATH= node A=1');

            assert.deepEqual([command, ...args], ['node', 'A=1']);
            assert.deepEqual(newEnv, {
                FOO: 'foo bar=1',
                BAR: 'a b',
                '--BAZ': '1',
                PATH: '',
                EMPTY: '',
                UNDEFINED: undefined,
                INHERITED: 'c',
            });
            assert.deepEqual({ ...env }, original);
        });

        ['', '#!', '#! \nnode', '#!/bin/', '#!/usr/bin/env', '#!/usr/bin/env -S FOO=1', '#!/usr/bin/env -S "" node', ' #!/bin/sh'].forEach((content) => {
            it(`should return null for ${JSON.stringify(content)}`, () => {
                assert.equal(read(content), null);
            });
        });
    });

    it('should return null if the file has no shebang', () => {
        assert.equal(readShebang(path.join(import.meta.dirname, '../../test/fixtures/echo.js')), null);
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

        assert.equal(readShebang(import.meta.dirname), null);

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
