import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { assertValidCommand, assertValidShellCommand, assertValidArgument } from './validate.js';

const invalidValueError = { name: 'TypeError', code: 'ERR_INVALID_ARG_VALUE' };

describe('validate', () => {
    describe('assertValidCommand()', () => {
        it('should accept commands and paths', () => {
            for (const command of ['node', 'foo.bat', 'C:\\foo bar\\x&y!.bat', '..\\foo', './foo', 'a,b;c=d']) {
                assertValidCommand(command);
            }
        });

        it('should accept ^ and %', () => {
            // They're only special to cmd.exe, and a command without a shell takes its path as is, see #221
            for (const command of ['C:\\foo\\%CD%.bat', 'C:\\100%\\x.exe', 'C:\\a^b\\x.bat', 'x^y', '%PATH%']) {
                assertValidCommand(command);
            }
        });

        it('should reject line breaks', () => {
            for (const command of ['foo\ncalc.exe', 'foo\rcalc.exe']) {
                assert.throws(() => assertValidCommand(command), invalidValueError);
            }
        });

        it('should reject double quotes', () => {
            for (const command of ['"foo"', 'foo"', '"foo.bat"', 'C:\\"foo bar"\\x.exe']) {
                assert.throws(() => assertValidCommand(command), invalidValueError);
            }
        });

        it('should reject a trailing dot or whitespace', () => {
            for (const command of ['foo.bat ', 'foo.bat.', 'foo ', 'foo.', 'foo\t', '..']) {
                assert.throws(() => assertValidCommand(command), invalidValueError);
            }
        });

        it('should not include the command in the error message', () => {
            assert.throws(() => assertValidCommand('C:\\a"b\\secret.bat'), (err) => !err.message.includes('secret'));
        });
    });

    describe('assertValidShellCommand()', () => {
        it('should accept commands and paths', () => {
            for (const command of ['node', 'foo.bat', 'C:\\foo bar\\x&y!.bat', '..\\foo', './foo', 'a,b;c=d']) {
                assertValidShellCommand(command);
            }
        });

        it('should reject line breaks', () => {
            for (const command of ['foo\ncalc.exe', 'foo\rcalc.exe']) {
                assert.throws(() => assertValidShellCommand(command), invalidValueError);
            }
        });

        it('should reject double quotes', () => {
            for (const command of ['"foo"', 'foo"', '"foo.bat"', 'C:\\"foo bar"\\x.exe']) {
                assert.throws(() => assertValidShellCommand(command), invalidValueError);
            }
        });

        it('should reject ^ and %', () => {
            for (const command of ['C:\\foo\\%CD%.bat', 'C:\\100%\\x.exe', 'C:\\a^b\\x.bat', 'x^y', '%PATH%']) {
                assert.throws(() => assertValidShellCommand(command), invalidValueError);
            }
        });

        it('should reject a trailing dot or whitespace', () => {
            for (const command of ['foo.bat ', 'foo.bat.', 'foo ', 'foo.', 'foo\t', '..']) {
                assert.throws(() => assertValidShellCommand(command), invalidValueError);
            }
        });

        it('should not include the command in the error message', () => {
            assert.throws(() => assertValidShellCommand('C:\\a^b\\secret.bat'), (err) => !err.message.includes('secret'));
        });
    });

    describe('assertValidArgument()', () => {
        it('should accept arguments, including non-strings', () => {
            for (const arg of ['foo', '', '" & echo injected & "', '%PATH%', 'x^y', 1234]) {
                assertValidArgument(arg);
            }
        });

        it('should reject line breaks', () => {
            for (const arg of ['safe.js\ncalc.exe', 'safe.js\rcalc.exe', 'safe.js\r\ncalc.exe', '\n']) {
                assert.throws(() => assertValidArgument(arg), invalidValueError);
            }
        });

        it('should not include the argument in the error message', () => {
            assert.throws(() => assertValidArgument('secret\n'), (err) => !err.message.includes('secret'));
        });
    });
});
