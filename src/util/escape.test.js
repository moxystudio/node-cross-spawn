import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { escapeCommand, escapeArgument, escapeBatchArgument } from './escape.js';

describe('escape', () => {
    it('should quote batch arguments, doubling quotes and neutralizing %', () => {
        assert.equal(escapeBatchArgument('hello'), '"hello"');
        assert.equal(escapeBatchArgument(''), '""');
        assert.equal(escapeBatchArgument(1234), '"1234"');
        assert.equal(escapeBatchArgument('a & b'), '"a & b"');
        assert.equal(escapeBatchArgument('a"b'), '"a""b"');
        assert.equal(escapeBatchArgument('a\\"b'), '"a\\\\""b"');
        assert.equal(escapeBatchArgument('C:\\dir\\'), '"C:\\dir\\\\"');
        assert.equal(escapeBatchArgument('%PATH%'), '"%%cd:~,%PATH%%cd:~,%"');
        assert.equal(escapeBatchArgument('x^y!'), '"x^y!"');
    });

    it('should neutralize % instead of escaping it with ^', () => {
        // ^% doesn't prevent %VAR% expansion if a variable named `VAR^` exists
        assert.equal(escapeArgument('%x%'), '^"%%cd:~,%x%%cd:~,%^"');
        assert.equal(escapeArgument('a,b'), '^"a^,b^"');
    });

    it('should double backslashes only before a quote or at the end', () => {
        assert.equal(escapeArgument('a\\b'), '^"a\\b^"');
        assert.equal(escapeArgument('a\\\\"b'), '^"a\\\\\\\\\\^"b^"');
        assert.equal(escapeArgument('C:\\dir\\\\'), '^"C:\\dir\\\\\\\\^"');
        assert.equal(escapeBatchArgument('a\\b'), '"a\\b"');
        assert.equal(escapeBatchArgument('a\\\\"b'), '"a\\\\\\\\""b"');
        assert.equal(escapeBatchArgument('C:\\dir\\\\'), '"C:\\dir\\\\\\\\"');
    });

    it('should escape long sequences of backslashes in linear time', () => {
        const arg = `${'\\'.repeat(1e6)}"`;
        const start = Date.now();

        escapeArgument(arg);
        escapeBatchArgument(arg);

        assert.ok(Date.now() - start < 1000);
    });

    it('should quote commands, so that cmd.exe treats them as a single name', () => {
        assert.equal(escapeCommand('npm install'), '"npm install"');
        assert.equal(escapeCommand('foo\tbar,baz;qux=quux'), '"foo\tbar,baz;qux=quux"');
        assert.equal(escapeCommand('a&b'), '"a&b"');
        assert.equal(escapeCommand('C:\\foo bar\\x&y.bat'), '"C:\\foo bar\\x&y.bat"');
    });
});
