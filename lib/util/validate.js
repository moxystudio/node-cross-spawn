'use strict';

// cmd.exe treats CR and LF as command separators and there's no way to escape them
// Allowing them would enable command injection, so we reject them instead
const lineBreakRegExp = /[\r\n]/;

// Windows file names can't contain double quotes, so a command with them can only be an attempt at quoting it,
// which we do ourselves, and cmd.exe would ignore them and might run a batch file that isn't detected as one,
// e.g. for `"foo.bat"`
const doubleQuoteRegExp = /"/;

// Batch files may parse their own path again, e.g. with `call "%~dp0other.bat"`, where `%` would expand variables
// and `^` would be removed, so their path can't contain them, like Rust does
// They are rejected in any command, so that the same rules apply to all of them
const caretOrPercentRegExp = /[\^%]/;

// Windows strips trailing dots and spaces from file names, so e.g. cmd.exe runs `foo.bat ` as `foo.bat`, a batch file
// that isn't detected as one, so they're rejected too, as well as any other trailing whitespace, such as tabs
// See CVE-2024-36138 for the equivalent Node.js vulnerability
const trailingDotOrWhitespaceRegExp = /[.\s]$/;

// Values that can't be escaped for cmd.exe are rejected with the same error as the one Node.js throws for invalid
// values, e.g. a NUL byte in an argument
function createInvalidValueError(message) {
    return Object.assign(new TypeError(message), { code: 'ERR_INVALID_ARG_VALUE' });
}

// Validates a command, or a file it resolves to, on Windows
function assertValidCommand(command) {
    if (lineBreakRegExp.test(command)) {
        throw createInvalidValueError('The command cannot contain line breaks on Windows');
    }

    if (doubleQuoteRegExp.test(command)) {
        throw createInvalidValueError('The command cannot contain double quotes on Windows, pass its path without quotes');
    }

    if (caretOrPercentRegExp.test(command)) {
        throw createInvalidValueError('The command and the file it resolves to cannot contain ^ or % on Windows');
    }

    if (trailingDotOrWhitespaceRegExp.test(command)) {
        throw createInvalidValueError('The command cannot end with a dot or whitespace on Windows');
    }
}

// Validates an argument passed through cmd.exe
function assertValidArgument(arg) {
    if (lineBreakRegExp.test(`${arg}`)) {
        throw createInvalidValueError('Arguments cannot contain line breaks when executed through cmd.exe');
    }
}

module.exports.assertValidCommand = assertValidCommand;
module.exports.assertValidArgument = assertValidArgument;
