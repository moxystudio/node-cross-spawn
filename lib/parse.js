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

function detectShebang(parsed) {
    parsed.file = resolveCommand(parsed);

    const shebang = parsed.file && readShebang(parsed.file);

    if (shebang) {
        parsed.args.unshift(parsed.file);
        parsed.command = shebang;

        return resolveCommand(parsed);
    }

    return parsed.file;
}

// Returns the batch file that cmd.exe will run, as its resolved path if known, or null if it's not a batch file
function getBatchFile(parsed, commandFile) {
    if (commandFile) {
        return isBatchFileRegExp.test(commandFile.replace(trailingDotsAndSpacesRegExp, '')) ? commandFile : null;
    }

    // The command couldn't be resolved, but cmd.exe might still find a batch file after stripping
    // trailing dots and spaces, e.g.: `foo ` might run `foo.bat`
    const command = parsed.command.replace(trailingDotsAndSpacesRegExp, '');
    const file = command !== parsed.command ? resolveCommand(Object.assign({}, parsed, { command })) : null;

    return isBatchFileRegExp.test(file || command) ? file || parsed.command : null;
}

function parseNonShell(parsed) {
    if (!isWin) {
        return parsed;
    }

    // Detect & add support for shebangs
    const commandFile = detectShebang(parsed);

    // We don't need a shell if the command filename is an executable
    const needsShell = !isExecutableRegExp.test(commandFile);

    // If a shell is required, use cmd.exe and take care of escaping everything correctly
    // Note that `forceShell` is an hidden option used only in tests
    if (parsed.options.forceShell || needsShell) {
        // Normalize posix paths into OS compatible paths (e.g.: foo/bar -> foo\bar)
        // This is necessary otherwise it will always fail with ENOENT in those cases
        parsed.command = path.normalize(parsed.command);

        // Reject commands that can't be escaped for cmd.exe, e.g. with double quotes
        validate.assertValidCommand(parsed.command);

        // Arguments can't contain values that can't be escaped for cmd.exe either, e.g. line breaks
        parsed.args.forEach((arg) => validate.assertValidArgument(arg));

        // Escape command & arguments
        // Batch files need a different escaping strategy, see `lib/util/escape.js` for more information
        const batchFile = getBatchFile(parsed, commandFile);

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
        file: undefined,
        original: {
            command,
            args,
        },
    };

    // Delegate further parsing to shell or non-shell
    return options.shell ? parsed : parseNonShell(parsed);
}

module.exports = parse;
