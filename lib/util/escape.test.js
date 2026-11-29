'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const escape = require('./escape');

describe('escape', () => {
    it('should reject line breaks in the command', () => {
        assert.throws(() => escape.command('foo\ncalc.exe'), TypeError);
        assert.throws(() => escape.command('foo\rcalc.exe'), TypeError);
    });

    it('should reject line breaks in arguments', () => {
        ['safe.js\ncalc.exe', 'safe.js\rcalc.exe', 'safe.js\r\ncalc.exe', '\n'].forEach((arg) => {
            assert.throws(() => escape.argument(arg), TypeError);
        });
    });

    it('should reject line breaks in batch commands and arguments', () => {
        assert.throws(() => escape.batchCommand('foo\ncalc.exe'), TypeError);
        assert.throws(() => escape.batchArgument('safe.js\ncalc.exe'), TypeError);
        assert.throws(() => escape.batchArgument('safe.js\rcalc.exe'), TypeError);
    });

    it('should quote batch arguments, doubling quotes and neutralizing %', () => {
        assert.equal(escape.batchArgument('hello'), '"hello"');
        assert.equal(escape.batchArgument(''), '""');
        assert.equal(escape.batchArgument(1234), '"1234"');
        assert.equal(escape.batchArgument('a & b'), '"a & b"');
        assert.equal(escape.batchArgument('a"b'), '"a""b"');
        assert.equal(escape.batchArgument('a\\"b'), '"a\\\\""b"');
        assert.equal(escape.batchArgument('C:\\dir\\'), '"C:\\dir\\\\"');
        assert.equal(escape.batchArgument('%PATH%'), '"%%cd:~,%PATH%%cd:~,%"');
        assert.equal(escape.batchArgument('x^y!'), '"x^y!"');
    });

    it('should neutralize % instead of escaping it with ^', () => {
        // ^% doesn't prevent %VAR% expansion if a variable named `VAR^` exists
        assert.equal(escape.argument('%x%'), '^"%%cd:~,%x%%cd:~,%^"');
        assert.equal(escape.argument('a,b'), '^"a^,b^"');
        assert.equal(escape.command('C:\\foo\\%CD%'), '"C:\\foo\\%%cd:~,%CD%%cd:~,%"');
    });

    it('should double backslashes only before a quote or at the end', () => {
        assert.equal(escape.argument('a\\b'), '^"a\\b^"');
        assert.equal(escape.argument('a\\\\"b'), '^"a\\\\\\\\\\^"b^"');
        assert.equal(escape.argument('C:\\dir\\\\'), '^"C:\\dir\\\\\\\\^"');
        assert.equal(escape.batchArgument('a\\b'), '"a\\b"');
        assert.equal(escape.batchArgument('a\\\\"b'), '"a\\\\\\\\""b"');
        assert.equal(escape.batchArgument('C:\\dir\\\\'), '"C:\\dir\\\\\\\\"');
    });

    it('should escape long sequences of backslashes in linear time', () => {
        const arg = `${'\\'.repeat(1e6)}"`;
        const start = Date.now();

        escape.argument(arg);
        escape.batchArgument(arg);

        assert.ok(Date.now() - start < 1000);
    });

    it('should quote commands, so that cmd.exe treats them as a single name', () => {
        assert.equal(escape.command('npm install'), '"npm install"');
        assert.equal(escape.command('foo\tbar,baz;qux=quux'), '"foo\tbar,baz;qux=quux"');
        assert.equal(escape.command('a&b^c'), '"a&b^c"');
    });

    it('should reject double quotes in commands', () => {
        assert.throws(() => escape.command('"foo"'), TypeError);
        assert.throws(() => escape.command('foo"'), TypeError);
        assert.throws(() => escape.batchCommand('"foo.bat"'), TypeError);
    });

    it('should quote batch commands', () => {
        assert.equal(escape.batchCommand('C:\\foo bar\\x&y.bat'), '"C:\\foo bar\\x&y.bat"');
    });

    it('should reject ^ and % in batch commands', () => {
        assert.throws(() => escape.batchCommand('C:\\foo\\%CD%.bat'), TypeError);
        assert.throws(() => escape.batchCommand('C:\\100%\\x.bat'), TypeError);
        assert.throws(() => escape.batchCommand('C:\\a^b\\x.bat'), TypeError);
        assert.throws(() => escape.batchCommand('C:\\a^b\\secret.bat'), (err) => !err.message.includes('secret'));
    });

    it('should use the same error code as Node.js for values that can\'t be escaped', () => {
        const error = { name: 'TypeError', code: 'ERR_INVALID_ARG_VALUE' };

        assert.throws(() => escape.argument('a\nb'), error);
        assert.throws(() => escape.command('"foo"'), error);
        assert.throws(() => escape.batchCommand('C:\\a^b\\x.bat'), error);
    });

    it('should not include the offending value in the error message', () => {
        assert.throws(() => escape.argument('secret\n'), (err) => !err.message.includes('secret'));
    });
});
