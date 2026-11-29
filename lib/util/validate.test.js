'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const validate = require('./validate');

const invalidValueError = { name: 'TypeError', code: 'ERR_INVALID_ARG_VALUE' };

describe('validate', () => {
    describe('assertValidCommand()', () => {
        it('should accept commands and paths', () => {
            for (const command of ['node', 'foo.bat', 'C:\\foo bar\\x&y!.bat', '..\\foo', './foo', 'a,b;c=d']) {
                validate.assertValidCommand(command);
            }
        });

        it('should reject line breaks', () => {
            for (const command of ['foo\ncalc.exe', 'foo\rcalc.exe']) {
                assert.throws(() => validate.assertValidCommand(command), invalidValueError);
            }
        });

        it('should reject double quotes', () => {
            for (const command of ['"foo"', 'foo"', '"foo.bat"', 'C:\\"foo bar"\\x.exe']) {
                assert.throws(() => validate.assertValidCommand(command), invalidValueError);
            }
        });

        it('should reject a trailing dot or whitespace', () => {
            for (const command of ['foo.bat ', 'foo.bat.', 'foo ', 'foo.', 'foo\t', '..']) {
                assert.throws(() => validate.assertValidCommand(command), invalidValueError);
            }
        });

        it('should not include the command in the error message', () => {
            assert.throws(() => validate.assertValidCommand('"secret"'), (err) => !err.message.includes('secret'));
        });
    });

    describe('assertValidBatchFile()', () => {
        it('should accept paths', () => {
            validate.assertValidBatchFile('C:\\foo bar\\x&y!.bat');
        });

        it('should reject ^ and %', () => {
            for (const file of ['C:\\foo\\%CD%.bat', 'C:\\100%\\x.bat', 'C:\\a^b\\x.bat']) {
                assert.throws(() => validate.assertValidBatchFile(file), invalidValueError);
            }
        });

        it('should not include the path in the error message', () => {
            assert.throws(() => validate.assertValidBatchFile('C:\\a^b\\secret.bat'), (err) => !err.message.includes('secret'));
        });
    });

    describe('assertValidArgument()', () => {
        it('should accept arguments, including non-strings', () => {
            for (const arg of ['foo', '', '" & echo injected & "', '%PATH%', 'x^y', 1234]) {
                validate.assertValidArgument(arg);
            }
        });

        it('should reject line breaks', () => {
            for (const arg of ['safe.js\ncalc.exe', 'safe.js\rcalc.exe', 'safe.js\r\ncalc.exe', '\n']) {
                assert.throws(() => validate.assertValidArgument(arg), invalidValueError);
            }
        });

        it('should not include the argument in the error message', () => {
            assert.throws(() => validate.assertValidArgument('secret\n'), (err) => !err.message.includes('secret'));
        });
    });
});
