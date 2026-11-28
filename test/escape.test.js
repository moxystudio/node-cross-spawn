'use strict';

const escape = require('../lib/util/escape');

describe('escape', () => {
    it('should reject line breaks in the command', () => {
        expect(() => escape.command('foo\ncalc.exe')).toThrow(TypeError);
        expect(() => escape.command('foo\rcalc.exe')).toThrow(TypeError);
    });

    it('should reject line breaks in arguments', () => {
        ['safe.js\ncalc.exe', 'safe.js\rcalc.exe', 'safe.js\r\ncalc.exe', '\n'].forEach((arg) => {
            expect(() => escape.argument(arg)).toThrow(TypeError);
        });
    });

    it('should reject line breaks in batch commands and arguments', () => {
        expect(() => escape.batchCommand('foo\ncalc.exe')).toThrow(TypeError);
        expect(() => escape.batchArgument('safe.js\ncalc.exe')).toThrow(TypeError);
        expect(() => escape.batchArgument('safe.js\rcalc.exe')).toThrow(TypeError);
    });

    it('should quote batch arguments, doubling quotes and neutralizing %', () => {
        expect(escape.batchArgument('hello')).toBe('"hello"');
        expect(escape.batchArgument('')).toBe('""');
        expect(escape.batchArgument(1234)).toBe('"1234"');
        expect(escape.batchArgument('a & b')).toBe('"a & b"');
        expect(escape.batchArgument('a"b')).toBe('"a""b"');
        expect(escape.batchArgument('a\\"b')).toBe('"a\\\\""b"');
        expect(escape.batchArgument('C:\\dir\\')).toBe('"C:\\dir\\\\"');
        expect(escape.batchArgument('%PATH%')).toBe('"%%cd:~,%PATH%%cd:~,%"');
        expect(escape.batchArgument('x^y!')).toBe('"x^y!"');
    });

    it('should neutralize % instead of escaping it with ^', () => {
        // ^% doesn't prevent %VAR% expansion if a variable named `VAR^` exists
        expect(escape.argument('%x%')).toBe('^"%%cd:~,%x%%cd:~,%^"');
        expect(escape.argument('a,b')).toBe('^"a^,b^"');
        expect(escape.command('C:\\foo\\%CD%')).toBe('"C:\\foo\\%%cd:~,%CD%%cd:~,%"');
    });

    it('should double backslashes only before a quote or at the end', () => {
        expect(escape.argument('a\\b')).toBe('^"a\\b^"');
        expect(escape.argument('a\\\\"b')).toBe('^"a\\\\\\\\\\^"b^"');
        expect(escape.argument('C:\\dir\\\\')).toBe('^"C:\\dir\\\\\\\\^"');
        expect(escape.batchArgument('a\\b')).toBe('"a\\b"');
        expect(escape.batchArgument('a\\\\"b')).toBe('"a\\\\\\\\""b"');
        expect(escape.batchArgument('C:\\dir\\\\')).toBe('"C:\\dir\\\\\\\\"');
    });

    it('should escape long sequences of backslashes in linear time', () => {
        const arg = `${'\\'.repeat(1e6)}"`;
        const start = Date.now();

        escape.argument(arg);
        escape.batchArgument(arg);

        expect(Date.now() - start).toBeLessThan(1000);
    });

    it('should quote commands, so that cmd.exe treats them as a single name', () => {
        expect(escape.command('npm install')).toBe('"npm install"');
        expect(escape.command('foo\tbar,baz;qux=quux')).toBe('"foo\tbar,baz;qux=quux"');
        expect(escape.command('a&b^c')).toBe('"a&b^c"');
    });

    it('should quote batch commands and neutralize %', () => {
        expect(escape.batchCommand('C:\\foo\\%CD%.bat')).toBe('"C:\\foo\\%%cd:~,%CD%%cd:~,%.bat"');
    });

    it('should not include the offending value in the error message', () => {
        expect(() => escape.argument('secret\n')).toThrow(/^(?!.*secret)/);
    });
});
