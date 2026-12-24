import { describe, it, before, after, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import fs from 'fs';
import childProcess from 'child_process';
import util from 'util';
import { pathToFileURL } from 'url';
import { Worker } from 'worker_threads';
import getPathKey from 'path-key';
import { run, methods, isMethodSync, isForceShell } from './util/run.js';
import { spawnSync } from '../src/index.js';
import { parse } from '../src/parse.js';

const isWin = process.platform === 'win32';
const pathKey = getPathKey();

// Collects the events of a child process until it closes, then waits a bit longer to catch late events
function waitForClose(cp) {
    const events = { errors: [], exits: [] };

    return new Promise((resolve) => {
        cp
        .on('error', (err) => events.errors.push(err))
        .on('exit', (...args) => events.exits.push(args))
        .on('close', (code, signal) => {
            Object.assign(events, { code, signal });
            setTimeout(() => resolve(events), 1000);
        });
    });
}

describe('package', () => {
    // Runs code that loads the package by its name, from its own directory
    const runNode = (...args) => childProcess.spawnSync(process.execPath, args, {
        cwd: path.resolve(import.meta.dirname, '..'),
        encoding: 'utf8',
    });

    it('should be importable from ES modules', () => {
        const code = 'import { spawn, spawnSync } from "cross-spawn"; console.log(typeof spawn, typeof spawnSync);';
        const { status, stdout, stderr } = runNode('--input-type=module', '-e', code);

        assert.equal(stderr, '');
        assert.equal(status, 0);
        assert.equal(stdout.trim(), 'function function');
    });

    it('should be requirable from CommonJS without printing warnings', () => {
        // require() of an ES module prints an ExperimentalWarning on some Node.js versions
        const code = 'const { spawn, spawnSync } = require("cross-spawn"); console.log(typeof spawn, typeof spawnSync);';
        const { status, stdout, stderr } = runNode('--input-type=commonjs', '-e', code);

        assert.equal(stderr, '');
        assert.equal(status, 0);
        assert.equal(stdout.trim(), 'function function');
    });

    it('should only export the entry point and package.json', () => {
        const { status: status1 } = runNode('--input-type=commonjs', '-e', 'require("cross-spawn/package.json");');

        assert.equal(status1, 0);

        const { status: status2, stderr } = runNode('--input-type=commonjs', '-e', 'require("cross-spawn/src/parse.js");');

        assert.notEqual(status2, 0);
        assert.match(stderr, /ERR_PACKAGE_PATH_NOT_EXPORTED/);
    });
});

methods.forEach((method) => {
    describe(method, () => {
        const originalPathEnv = process.env[pathKey];

        before(() => fs.mkdirSync(`${import.meta.dirname}/tmp`, { recursive: true }));

        after(() => fs.rmSync(`${import.meta.dirname}/tmp`, { recursive: true, force: true }));

        afterEach(() => {
            mock.restoreAll();

            process.env[pathKey] = originalPathEnv;
        });

        it('should expand using PATHEXT properly', async () => {
            const { stdout } = await run(method, `${import.meta.dirname}/fixtures/say-foo`);

            assert.equal(stdout.trim(), 'foo');
        });

        it('should support shebang in executables with `/usr/bin/env`', async () => {
            const { stdout: stdout1 } = await run(method, `${import.meta.dirname}/fixtures/shebang`);

            assert.equal(stdout1, 'shebang works!');

            // Test if the actual shebang file is resolved against the options.env.PATH
            const { stdout: stdout2 } = await run(method, 'shebang', {
                env: {
                    ...process.env,
                    [pathKey]: path.normalize(`${import.meta.dirname}/fixtures`) + path.delimiter + process.env[pathKey],
                },
            });

            assert.equal(stdout2, 'shebang works!');

            // Test if the actual shebang file is resolved against the process.env.PATH
            process.env[pathKey] = path.normalize(`${import.meta.dirname}/fixtures`) + path.delimiter + process.env[pathKey];

            const { stdout: stdout3 } = await run(method, 'shebang');

            assert.equal(stdout3, 'shebang works!');
        });

        it('should handle commands with special shell chars', async () => {
            fs.writeFileSync(
                `${import.meta.dirname}/fixtures/()%!^&;, `,
                fs.readFileSync(`${import.meta.dirname}/fixtures/pre_()%!^&;, .sh`),
                { mode: 0o0777 }
            );
            fs.writeFileSync(
                `${import.meta.dirname}/fixtures/()%!^&;, .bat`,
                fs.readFileSync(`${import.meta.dirname}/fixtures/pre_()%!^&;, .bat`)
            );

            // On Windows, the command resolves to a batch file, whose path can't contain ^ or %
            if (isWin) {
                assert.throws(() => run(method, `${import.meta.dirname}/fixtures/()%!^&;, `), TypeError);

                return;
            }

            const { stdout } = await run(method, `${import.meta.dirname}/fixtures/()%!^&;, `);

            assert.equal(stdout.trim(), 'special');
        });

        it('should handle empty arguments and arguments with spaces', async () => {
            const { stdout } = await run(method, 'node', [
                `${import.meta.dirname}/fixtures/echo`,
                'foo',
                '',
                'bar',
                'André Cruz',
            ]);

            assert.equal(stdout, 'foo\n\nbar\nAndré Cruz');
        });

        it('should handle non-string arguments', async () => {
            const { stdout } = await run(method, 'node', [
                `${import.meta.dirname}/fixtures/echo`,
                1234,
            ]);

            assert.equal(stdout, '1234');
        });

        it('should handle arguments with shell special chars', async () => {
            const args = [
                'foo',
                '()',
                'foo',
                '[]',
                'foo',
                '%!',
                'foo',
                '^<',
                'foo',
                '>&',
                'foo',
                '|;',
                'foo',
                ', ',
                'foo',
                '!=',
                'foo',
                '\\*',
                'foo',
                '"f"',
                'foo',
                '?.',
                'foo',
                '=`',
                'foo',
                '\'',
                'foo',
                '\\"',
                'bar\\',
                // See https://github.com/IndigoUnited/node-cross-spawn/issues/82
                '"foo|bar>baz"',
                '"(foo|bar>baz|foz)"',
            ];

            const { stdout } = await run(method, 'node', [`${import.meta.dirname}/fixtures/echo`].concat(args));

            assert.equal(stdout, args.join('\n'));
        });

        it('should handle arguments with sequences of backslashes', async () => {
            // A sequence of backslashes swallowing a closing quote would split these into extra arguments
            const args = [
                'a\\b',
                'a\\"b',
                'a\\\\"b',
                'x\\\\" --evil',
                'C:\\dir\\',
                'C:\\dir\\\\',
                '\\\\server\\share\\',
            ];

            const { stdout } = await run(method, 'node', [`${import.meta.dirname}/fixtures/echo`].concat(args));

            assert.equal(stdout, args.join('\n'));
        });

        if (isWin) {
            it('should double escape when executing `node_modules/.bin/<file>.cmd`', async () => {
                fs.mkdirSync(`${import.meta.dirname}/fixtures/node_modules/.bin`, { recursive: true });
                fs.writeFileSync(`${import.meta.dirname}/fixtures/node_modules/.bin/echo-cmd-shim.cmd`,
                    fs.readFileSync(`${import.meta.dirname}/fixtures/echo-cmd-shim.cmd`));

                const arg = '"(foo|bar>baz|foz)"';

                const { stdout } = await run(method, `${import.meta.dirname}/fixtures/node_modules/.bin/echo-cmd-shim`, [arg]);

                assert.equal(stdout, arg);
            });

            it('should reject arguments with line breaks when executing `node_modules/.bin/<file>.cmd`', () => {
                fs.mkdirSync(`${import.meta.dirname}/fixtures/node_modules/.bin`, { recursive: true });
                fs.writeFileSync(`${import.meta.dirname}/fixtures/node_modules/.bin/echo-cmd-shim.cmd`,
                    fs.readFileSync(`${import.meta.dirname}/fixtures/echo-cmd-shim.cmd`));

                const command = `${import.meta.dirname}/fixtures/node_modules/.bin/echo-cmd-shim`;

                assert.throws(() => run(method, command, ['foo\necho injected']), TypeError);
                assert.throws(() => run(method, command, ['foo\recho injected']), TypeError);
            });

            it('should escape arguments when executing a batch file outside `node_modules/.bin`', async () => {
                // Batch files that proxy arguments with %* make cmd.exe parse them a second time
                const args = [
                    'hello',
                    'foo bar',
                    '%PATH%',
                    'x^y',
                    'C:\\dir\\',
                    'C:\\dir\\\\',
                    'x\\\\" --evil',
                    '',
                    '" & echo injected & "',
                    '\\" & echo injected & \\"',
                    'a"b & echo injected',
                    '"|echo injected',
                    '"(foo|bar>baz|foz)"',
                ];

                const { stdout } = await run(method, `${import.meta.dirname}/fixtures/echo-forward.bat`, args);

                assert.equal(stdout, args.join('\n'));
            });

            it('should escape arguments when executing a batch file that reads them with "%~1"', async () => {
                const args = [
                    'hello',
                    'foo bar',
                    'a&b',
                    '%PATH%',
                    '!PATH!',
                    'x^y',
                    'C:\\dir\\',
                    '"quoted"',
                    '" & echo injected & "',
                    '"|echo injected',
                ];

                for (const arg of args) {
                    const { stdout } = await run(method, `${import.meta.dirname}/fixtures/echo-first-quoted.bat`, [arg]);

                    assert.equal(stdout, arg);
                }
            });

            it('should reject commands ending with a dot or whitespace', () => {
                // Windows strips trailing dots and spaces from file names, so cmd.exe would still run the batch file
                const commands = [
                    `${import.meta.dirname}/fixtures/echo-forward.bat `,
                    `${import.meta.dirname}/fixtures/echo-forward.bat.`,
                    `${import.meta.dirname}/fixtures/echo-forward `,
                    `${import.meta.dirname}/fixtures/echo-forward. `,
                    `${import.meta.dirname}/fixtures/echo-forward.bat\t`,
                ];

                for (const command of commands) {
                    assert.throws(() => run(method, command, ['foo']), { name: 'TypeError', code: 'ERR_INVALID_ARG_VALUE' });
                }
            });

            it('should reject batch files whose resolved path contains ^ or %', async () => {
                // The batch file sees its resolved path, e.g. in `%~dp0`, even if the command is just a name
                const dirs = ['a^b', '100%', 'safe'].map((name) => path.join(import.meta.dirname, 'tmp', name));

                for (const dir of dirs) {
                    fs.mkdirSync(dir, { recursive: true });
                    fs.writeFileSync(path.join(dir, 'cs-tool.bat'), '@echo off\r\necho tool ran\r\n');
                }

                const env = (dir) => ({ ...process.env, PATH: `${dir};${process.env[pathKey]}` });

                for (const dir of dirs.slice(0, 2)) {
                    assert.throws(() => run(method, 'cs-tool', { env: env(dir) }), TypeError);
                    assert.throws(() => run(method, 'cs-tool', { cwd: dir }), TypeError);
                }

                const { stdout } = await run(method, 'cs-tool', { env: env(dirs[2]) });

                assert.equal(stdout.trim(), 'tool ran');
            });

            it('should run executables whose path contains ^ or %', async () => {
                // An executable doesn't go through cmd.exe, which is the only place ^ and % are special, see #221
                for (const name of ['100%', 'a^b']) {
                    const dir = path.join(import.meta.dirname, 'tmp', name);
                    fs.mkdirSync(dir, { recursive: true });
                    const exe = path.join(dir, 'node.exe');
                    if (!fs.existsSync(exe)) {
                        fs.copyFileSync(process.execPath, exe);
                    }

                    if (isForceShell(method)) {
                        // A command that is forced through cmd.exe is still rejected
                        assert.throws(() => run(method, exe, ['-p', '1']), TypeError);

                        continue;
                    }

                    const { stdout } = await run(method, exe, ['-p', '1']);

                    assert.equal(stdout.trim(), '1');
                }
            });

            it('should run shebang scripts whose path contains ^ or %', async () => {
                // cmd.exe runs the interpreter of the shebang, and the script is an argument of it, see #221
                for (const name of ['100%', 'a^b']) {
                    const dir = path.join(import.meta.dirname, 'tmp', name);
                    fs.mkdirSync(dir, { recursive: true });
                    const script = path.join(dir, 'cs-script.js');

                    fs.writeFileSync(script, '#!/usr/bin/env node\nconsole.log("script ran");\n');

                    const { stdout } = await run(method, script);

                    assert.equal(stdout.trim(), 'script ran');
                }
            });

            it('should let batch files found in PATH know their own directory', async () => {
                // cmd.exe sets %~dp0 to the current directory if a batch file is run with a quoted name found in PATH,
                // which breaks batch files that use it to find their own files, e.g. Gradle's, see #203
                const dir = path.join(import.meta.dirname, 'fixtures', 'own-dir');
                const env = { ...process.env, [pathKey]: `${dir}${path.delimiter}${process.env[pathKey]}` };

                const { stdout } = await run(method, 'print-own-dir', { cwd: path.join(import.meta.dirname, 'fixtures'), env });

                assert.equal(stdout.trim().toLowerCase(), `${dir}${path.sep}`.toLowerCase());
            });

            it('should reject commands with double quotes', () => {
                // Windows file names can't contain double quotes, and cmd.exe would ignore them
                const commands = [
                    '"echo-forward.bat"',
                    '"echo-forward"',
                    '"echo-forward.bat',
                    'echo-forward.bat"',
                    'ech"o-forw"ard.bat',
                    `"${process.execPath}"`,
                ];

                for (const command of commands) {
                    assert.throws(() => run(method, command, ['foo'], { cwd: `${import.meta.dirname}/fixtures` }), TypeError);
                }
            });

            it('should escape arguments for batch files whose command isn\'t written as a plain name or path', async () => {
                // cmd.exe ends command names at the first space, tab, `,`, `;` or `=`, and finds them with the
                // child's PATHEXT, so it may run a batch file that isn't obvious from the command
                const fixtures = `${import.meta.dirname}/fixtures`;
                const pathExtWithBatch = { ...process.env, PATHEXT: '.COM;.EXE;.BAT;.CMD' };
                const cases = [
                    // [command, options, whether the batch file must run]
                    ['echo-forward.bat foo', {}, false],
                    ['echo-forward foo', {}, false],
                    ['echo-forward\tfoo', {}, false],
                    ['echo-forward,foo', {}, false],
                    ['echo-forward;foo', {}, false],
                    ['echo-forward=foo', {}, false],
                    ['echo-forward', { env: pathExtWithBatch }, true],
                ];
                const payloads = ['"&echo injected', '" & echo injected & "'];
                const originalPathExt = process.env.PATHEXT;

                for (const [command, options, mustRun] of cases) {
                    for (const payload of payloads) {
                        // The PATHEXT case checks that the child's PATHEXT is used, not the parent's
                        if (options.env) {
                            process.env.PATHEXT = '.COM;.EXE';
                        }

                        let stdout;

                        try {
                            ({ stdout } = await run(method, command, [payload], { cwd: fixtures, ...options }));
                        } catch (err) {
                            stdout = err.stdout || '';

                            assert.ok(!mustRun, `${JSON.stringify(command)} failed: ${err.message}`);
                        } finally {
                            process.env.PATHEXT = originalPathExt;
                        }

                        assert.doesNotMatch(stdout, /^injected/m);

                        if (mustRun) {
                            assert.equal(stdout, payload);
                        }
                    }
                }
            });

            it('should turn echo off, enable command extensions and disable delayed expansion in cmd.exe', () => {
                const parsed = parse(`${import.meta.dirname}/fixtures/echo-forward.bat`, ['!PATH!']);

                assert.deepEqual(parsed.args.slice(0, 6), ['/d', '/q', '/e:on', '/v:off', '/s', '/c']);
            });

            it('should not print the commands of batch files without `@echo off`', async () => {
                // See https://github.com/moxystudio/node-cross-spawn/issues/135
                const { stdout } = await run(method, `${import.meta.dirname}/fixtures/say-hello-echo-on.bat`);

                assert.equal(stdout.trim(), 'hello');
            });
        }

        if (isWin) {
            it('should not expand environment variables in arguments, even if a variable named `VAR^` exists', async () => {
                // See https://github.com/moxystudio/node-cross-spawn/issues/171
                const env = { ...process.env, 'CROSS_SPAWN_TEST^': '"&echo injected', CROSS_SPAWN_TEST: 'expanded' };
                const args = ['%CROSS_SPAWN_TEST%', '"%CROSS_SPAWN_TEST%"'];

                const { stdout: stdout1 } = await run(method, 'node', [`${import.meta.dirname}/fixtures/echo`].concat(args), { env });
                const { stdout: stdout2 } = await run(method, `${import.meta.dirname}/fixtures/echo-forward.bat`, args, { env });

                assert.equal(stdout1, args.join('\n'));
                assert.equal(stdout2, args.join('\n'));
            });
        }

        if (isWin && isForceShell(method)) {
            it('should reject arguments with line breaks when a shell is needed', () => {
                assert.throws(() => run(method, 'node', [`${import.meta.dirname}/fixtures/echo`, 'foo\nbar']), TypeError);
            });
        }

        it('should handle commands with names of environment variables', async () => {
            // On Windows, the command resolves to a batch file, whose path can't contain %
            if (isWin) {
                assert.throws(() => run(method, `${import.meta.dirname}/fixtures/%CD%`), TypeError);

                return;
            }

            const { stdout } = await run(method, `${import.meta.dirname}/fixtures/%CD%`);

            assert.equal(stdout.trim(), 'special');
        });

        it('should handle optional spawn optional arguments correctly', async () => {
            const { stdout: stdout1 } = await run(method, `${import.meta.dirname}/fixtures/say-foo`);

            assert.equal(stdout1.trim(), 'foo');

            const { stdout: stdout2 } = await run(method, `${import.meta.dirname}/fixtures/say-foo`, { stdio: 'ignore' });

            assert.equal(stdout2, null);

            const { stdout: stdout3 } = await run(method, `${import.meta.dirname}/fixtures/say-foo`, null, { stdio: 'ignore' });

            assert.equal(stdout3, null);
        });

        it('should not mutate args nor options', async () => {
            const args = [];
            const options = {};

            await run(method, `${import.meta.dirname}/fixtures/say-foo`, args, options);

            assert.deepEqual(args, []);
            assert.deepEqual(options, {});
        });

        if (isMethodSync(method)) {
            it('should not set `error` if there is no error', () => {
                // Like Node.js, see https://github.com/moxystudio/node-cross-spawn/issues/151
                const result = spawnSync('node', ['-e', '0'], { forceShell: isForceShell(method) });

                assert.equal(result.status, 0);
                assert.ok(!('error' in result));
            });
        }

        it('should give correct exit code', async () => {
            await assert.rejects(async () => run(method, 'node', [`${import.meta.dirname}/fixtures/exit-25`]), { exitCode: 25 });
        });

        it('should work with a relative posix path to a command', async () => {
            const relativeFixturesPath = path.relative(process.cwd(), `${import.meta.dirname}/fixtures`).replace(/\\/, '/');

            const { stdout: stdout1 } = await run(method, `${relativeFixturesPath}/say-foo`);

            assert.equal(stdout1.trim(), 'foo');

            const { stdout: stdout2 } = await run(method, `./${relativeFixturesPath}/say-foo`);

            assert.equal(stdout2.trim(), 'foo');

            if (!isWin) {
                return;
            }

            const { stdout: stdout3 } = await run(method, `./${relativeFixturesPath}/say-foo.bat`);

            assert.equal(stdout3.trim(), 'foo');
        });

        it('should work with a relative posix path to a command with a custom `cwd`', async () => {
            const relativeTestPath = path.relative(process.cwd(), import.meta.dirname).replace(/\\/, '/');

            const { stdout: stdout1 } = await run(method, 'fixtures/say-foo', { cwd: relativeTestPath });

            assert.equal(stdout1.trim(), 'foo');

            const { stdout: stdout2 } = await run(method, './fixtures/say-foo', { cwd: `./${relativeTestPath}` });

            assert.equal(stdout2.trim(), 'foo');

            if (!isWin) {
                return;
            }

            const { stdout: stdout3 } = await run(method, './fixtures/say-foo.bat', { cwd: `./${relativeTestPath}` });

            assert.equal(stdout3.trim(), 'foo');
        });

        {
            const assertError = (err) => {
                const syscall = isMethodSync(method) ? 'spawnSync' : 'spawn';

                assert.ok(err.message.includes(syscall));
                assert.ok(err.message.includes('ENOENT'));
                assert.ok(!err.message.includes('undefined'));
                assert.equal(err.code, 'ENOENT');
                assert.equal(typeof err.errno, 'number');
                assert.equal(util.getSystemErrorName(err.errno), 'ENOENT');
                assert.ok(err.syscall.includes(syscall));
                assert.ok(!err.syscall.includes('undefined'));
                assert.ok(err.path.includes('somecommandthatwillneverexist'));
                assert.deepEqual(err.spawnargs, ['foo']);

                return true;
            };

            if (isMethodSync(method)) {
                it('should fail with ENOENT if the command does not exist', () => {
                    assert.throws(() => run(method, 'somecommandthatwillneverexist', ['foo']), assertError);
                });
            } else {
                it('should emit `error` and `close` if command does not exist', async () => {
                    const promise = run(method, 'somecommandthatwillneverexist', ['foo']);

                    promise.catch(() => {});

                    const { errors, exits, code, signal } = await waitForClose(promise.cp);

                    assert.equal(errors.length, 1);
                    assertError(errors[0]);
                    assert.deepEqual(exits, [], 'Should not emit exit');
                    assert.notEqual(code, 0);
                    assert.equal(signal, null);
                });
            }
        }

        if (isMethodSync(method)) {
            it('should NOT fail with ENOENT if the command actual exists but exited with 1', () => {
                assert.throws(() => run(method, `${import.meta.dirname}/fixtures/exit-1`), (err) => err.code !== 'ENOENT');
            });
        } else {
            it('should NOT emit `error` if the command actual exists but exited with 1', async () => {
                const promise = run(method, `${import.meta.dirname}/fixtures/exit-1`);

                promise.catch(() => {});

                const { errors, exits, code, signal } = await waitForClose(promise.cp);

                assert.deepEqual(errors, [], 'Should not emit error');
                assert.equal(code, 1);
                assert.equal(signal, null);
                assert.deepEqual(exits, [[1, null]]);
            });
        }

        if (isMethodSync(method)) {
            it('should NOT fail with ENOENT if shebang command does not exist', () => {
                assert.throws(() => run(method, `${import.meta.dirname}/fixtures/shebang-enoent`), (err) => err.code !== 'ENOENT');
            });
        } else {
            it('should NOT emit `error` if shebang command does not exist', async () => {
                const promise = run(method, `${import.meta.dirname}/fixtures/shebang-enoent`);

                promise.catch(() => {});

                const { errors, exits, code, signal } = await waitForClose(promise.cp);

                assert.deepEqual(errors, [], 'Should not emit error');
                assert.notEqual(code, 0);
                assert.equal(signal, null);
                assert.equal(exits.length, 1);
                assert.notDeepEqual(exits[0], [0, null]);
            });
        }

        if (isMethodSync(method)) {
            it('should fail with ENOENT a non-existing `cwd` was specified', () => {
                assert.throws(() => run(method, 'fixtures/say-foo', { cwd: 'somedirthatwillneverexist' }), { code: 'ENOENT' });
            });
        } else {
            it('should emit `error` and `close` if a non-existing `cwd` was specified', async () => {
                const promise = run(method, 'somecommandthatwillneverexist', ['foo']);

                promise.catch(() => {});

                const { errors, exits, code, signal } = await waitForClose(promise.cp);

                assert.equal(errors.length, 1);
                assert.equal(errors[0].code, 'ENOENT');
                assert.deepEqual(exits, [], 'Should not emit exit');
                assert.notEqual(code, 0);
                assert.equal(signal, null);
            });
        }

        it('should not fail with ENOENT if a command run with options.shell exits with 1', async () => {
            await assert.rejects(async () => run(method, 'exit 1', { shell: true }), (err) => err.exitCode === 1 && err.code !== 'ENOENT');
        });

        if (isWin) {
            it('should not run commands that don\'t exist through cmd.exe, so that Node.js reports ENOENT', () => {
                // See https://github.com/moxystudio/node-cross-spawn/issues/104
                const parsed = parse('somecommandthatwillneverexist', ['foo']);

                assert.equal(parsed.command, 'somecommandthatwillneverexist');
                assert.deepEqual(parsed.args, ['foo']);
            });
        }

        if (isWin) {
            it('should use nodejs\' spawn when options.shell is specified (windows)', async () => {
                const { stdout } = await run(method, 'echo', ['%RANDOM%'], { shell: true });

                assert.match(stdout.trim(), /\d+/);
            });
        } else {
            it('should use nodejs\' spawn when options.shell is specified (linux)', async () => {
                const { stdout } = await run(method, 'echo', ['hello &&', 'echo there'], { shell: true });

                assert.deepEqual(stdout.trim(), 'hello\nthere');
            });
        }

        if (isWin && !isForceShell(method)) {
            it('should NOT spawn a shell for a .exe', async () => {
                const { stdout } = await run(method, `${import.meta.dirname}/fixtures/win-ppid.js`);

                assert.equal(Number(stdout.trim()), process.pid);
            });
        }

        if (isWin) {
            const differentPathKey = pathKey.startsWith('p') ? 'PATH' : 'path';

            it('should work if the path key is different in options.env', async () => {
                const env = {
                    ...process.env,
                    [differentPathKey]: `${import.meta.dirname}\\fixtures;${process.env[pathKey]}`,
                };

                delete env[pathKey];

                const { stdout } = await run(method, 'whoami', { env });

                assert.equal(stdout.trim(), 'you sure are someone');
            });
        }
    });
});

if (isWin) {
    it('should rely on Node.js refusing to run batch files without a shell', () => {
        // Commands that don't resolve are passed to Node.js as is, so it must never run a batch file without cmd.exe,
        // as its arguments wouldn't be escaped for it. Node.js refuses since its fix for CVE-2024-27980
        const file = `${import.meta.dirname}/fixtures/echo-forward.bat`;

        assert.throws(() => childProcess.spawn(file, ['foo']), { code: 'EINVAL' });
        assert.equal(childProcess.spawnSync(file, ['foo']).error.code, 'EINVAL');
    });
}

if (isWin) {
    // Spawns the command from a worker thread, which can't change the process cwd
    const spawnFromWorker = (command, cwd) => {
        const workerCode = [
            'const { parentPort, workerData } = require("worker_threads");',
            'const { spawnSync } = require(workerData.modulePath);',
            'const cwd = workerData.isUrl ? new URL(workerData.cwd) : workerData.cwd;',
            'const result = spawnSync(workerData.command, [], { cwd });',
            'parentPort.postMessage({',
            '    status: result.status,',
            '    error: result.error && result.error.code,',
            '    stdout: result.stdout && result.stdout.toString(),',
            '});',
        ].join('\n');

        const worker = new Worker(workerCode, {
            eval: true,
            workerData: {
                modulePath: path.resolve(import.meta.dirname, '..'),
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
    };

    describe('worker threads', () => {
        it('should resolve relative shebangs with a custom cwd', async () => {
            const result = await spawnFromWorker('./fixtures/shebang', import.meta.dirname);

            assert.equal(result.error, undefined);
            assert.equal(result.status, 0);
            assert.equal(result.stdout, 'shebang works!');
        });

        it('should resolve relative shebangs with a `file:` URL as custom cwd', async () => {
            const result = await spawnFromWorker('./fixtures/shebang', pathToFileURL(`${import.meta.dirname}/`));

            assert.equal(result.error, undefined);
            assert.equal(result.status, 0);
            assert.equal(result.stdout, 'shebang works!');
        });
    });
}
