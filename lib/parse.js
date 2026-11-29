'use strict';

const path = require('path');
const resolveCommand = require('./util/resolveCommand');
const escape = require('./util/escape');
const validate = require('./util/validate');
const readShebang = require('./util/readShebang');

const isWin = process.platform === 'win32';
const isExecutableRegExp = /\.(?:com|exe)$/i;
const isBatchFileRegExp = /\.(?:bat|cmd)$/i;
// Windows strips trailing dots and spaces from file names, so `cmd.exe` runs `foo.bat ` as `foo.bat`
// Other trailing whitespace, such as tabs, is treated the same way to be safe
// See CVE-2024-36138 for the equivalent Node.js vulnerability
const trailingDotsAndSpacesRegExp = /[.\s]+$/;

// Resolves the files of the command:
// - `parsed.commandFile` is the file the command resolves to
// - for a shebang script, the command and arguments are rewritten to run its interpreter with the script
// - `parsed.executableFile` is the file that will be executed, i.e. the interpreter for a shebang script
function resolveFiles(parsed) {
    parsed.commandFile = resolveCommand(parsed);
    parsed.executableFile = parsed.commandFile;

    const shebang = parsed.commandFile && readShebang(parsed.commandFile);

    if (shebang) {
        parsed.args.unshift(parsed.commandFile);
        parsed.command = shebang;
        parsed.executableFile = resolveCommand(parsed);
    }
}

// cmd.exe might find a file the command couldn't be resolved to after stripping trailing dots and spaces,
// e.g.: `foo ` might run `foo.bat`
function resolveWithoutTrailingDotsAndSpaces(parsed) {
    const command = parsed.command.replace(trailingDotsAndSpacesRegExp, '');

    return command !== parsed.command ? resolveCommand(Object.assign({}, parsed, { command })) : null;
}

// Returns the batch file that cmd.exe will run, as its resolved path if known, or null if it's not a batch file
function getBatchFile(parsed) {
    const { executableFile } = parsed;

    if (executableFile) {
        return isBatchFileRegExp.test(executableFile.replace(trailingDotsAndSpacesRegExp, '')) ? executableFile : null;
    }

    const file = resolveWithoutTrailingDotsAndSpaces(parsed);
    const command = parsed.command.replace(trailingDotsAndSpacesRegExp, '');

    return isBatchFileRegExp.test(file || command) ? file || parsed.command : null;
}

function parseNonShell(parsed) {
    if (!isWin) {
        return parsed;
    }

    // Reject commands that can't be escaped for cmd.exe, e.g. with double quotes
    // This is done up front, so that they always throw the same error, whether or not they resolve to a file
    validate.assertValidCommand(parsed.command);

    // Resolve the command, adding support for shebangs
    resolveFiles(parsed);

    // If the command doesn't exist, run it without cmd.exe, so that Node.js reports ENOENT itself, like on other
    // platforms, instead of guessing it from cmd.exe's exit code
    // Shell built-ins, such as `dir`, aren't programs, so they need `shell: true`, like with Node.js
    if (!parsed.commandFile && !resolveWithoutTrailingDotsAndSpaces(parsed)) {
        return parsed;
    }

    // We don't need a shell if the command filename is an executable
    const needsShell = !isExecutableRegExp.test(parsed.executableFile);

    // If a shell is required, use cmd.exe and take care of escaping everything correctly
    // Note that `forceShell` is an hidden option used only in tests
    if (parsed.options.forceShell || needsShell) {
        // Normalize posix paths into OS compatible paths (e.g.: foo/bar -> foo\bar)
        // This is necessary otherwise it will always fail with ENOENT in those cases
        parsed.command = path.normalize(parsed.command);

        // Arguments can't contain values that can't be escaped for cmd.exe either, e.g. line breaks
        parsed.args.forEach((arg) => validate.assertValidArgument(arg));

        // Escape command & arguments
        // Batch files need a different escaping strategy, see `lib/util/escape.js` for more information
        const batchFile = getBatchFile(parsed);

        if (batchFile) {
            // Run the batch file by its resolved path, so that cmd.exe runs exactly the file that was detected
            // The batch file also sees that path, e.g. in `%~dp0`, so it's the one that must be safe
            validate.assertValidBatchFile(batchFile);
            parsed.command = escape.batchCommand(batchFile);
            parsed.args = parsed.args.map((arg) => escape.batchArgument(arg));
        } else {
            parsed.command = escape.command(parsed.command);
            parsed.args = parsed.args.map((arg) => escape.argument(arg));
        }

        const shellCommand = [parsed.command].concat(parsed.args).join(' ');

        // Turn echo off with /q, otherwise batch files without `@echo off` print each command before running it
        // Enable command extensions with /e:on, needed by the %cd:~,% trick, as they might be disabled in the registry
        // Disable delayed expansion with /v:off, otherwise !VAR! would be expanded if enabled in the registry
        parsed.args = ['/d', '/q', '/e:on', '/v:off', '/s', '/c', `"${shellCommand}"`];
        parsed.command = process.env.comspec || 'cmd.exe';
        parsed.options.windowsVerbatimArguments = true; // Tell node's spawn that the arguments are already escaped
    }

    return parsed;
}

function parse(command, args, options) {
    // Normalize arguments, similar to nodejs
    if (args && !Array.isArray(args)) {
        options = args;
        args = null;
    }

    args = args ? args.slice(0) : []; // Clone array to avoid changing the original
    options = Object.assign({}, options); // Clone object to avoid changing the original

    // Build our parsed object
    const parsed = {
        command,
        args,
        options,
        commandFile: undefined,
        executableFile: undefined,
        original: {
            command,
            args,
        },
    };

    // Delegate further parsing to shell or non-shell
    return options.shell ? parsed : parseNonShell(parsed);
}

module.exports = parse;
