import path from 'path';
import { resolveCommand } from './util/command.js';
import { escapeCommand, escapeArgument, escapeBatchArgument } from './util/escape.js';
import { assertValidCommand, assertValidShellCommand, assertValidArgument } from './util/validate.js';
import { readShebang } from './util/shebang.js';

const isWin = process.platform === 'win32';
const isExecutableRegExp = /\.(?:com|exe)$/i;
const isBatchFileRegExp = /\.(?:bat|cmd)$/i;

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

function isBatchFile(file) {
    return Boolean(file) && isBatchFileRegExp.test(file);
}

function parseNonShell(parsed) {
    if (!isWin) {
        return parsed;
    }

    // Reject commands that can't be escaped for cmd.exe, e.g. with double quotes or trailing dots
    // This is done up front, so that they always throw the same error, whether or not they resolve to a file
    assertValidCommand(parsed.command);

    // Resolve the command, adding support for shebangs
    resolveFiles(parsed);

    // If the command doesn't exist, run it without cmd.exe, so that Node.js reports ENOENT itself, like on other
    // platforms, instead of guessing it from cmd.exe's exit code
    // Shell built-ins, such as `dir`, aren't programs, so they need `shell: true`, like with Node.js
    if (!parsed.commandFile) {
        return parsed;
    }

    // The same rules apply to the files the command resolves to, e.g. a batch file sees its path in `%~dp0`, and to
    // the interpreter of a shebang script
    [parsed.command, parsed.commandFile, parsed.executableFile]
    .filter(Boolean)
    .forEach((file) => assertValidCommand(file));

    // We don't need a shell if the command filename is an executable
    const needsShell = !isExecutableRegExp.test(parsed.executableFile);

    // If a shell is required, use cmd.exe and take care of escaping everything correctly
    // Note that `forceShell` is an hidden option used only in tests
    if (parsed.options.forceShell || needsShell) {
        // cmd.exe removes `^` and expands `%VAR%` in the quoted command, so the command and the file it runs can't
        // contain them. An executable that runs without cmd.exe takes its path as is, so `^` and `%` are only
        // rejected here, see #221
        [parsed.command, parsed.executableFile]
        .filter(Boolean)
        .forEach((file) => assertValidShellCommand(file));

        // Normalize posix paths into OS compatible paths (e.g.: foo/bar -> foo\bar), as cmd.exe expects `\` as the path
        // separator and might otherwise not find the command
        // Batch files don't need it, as they are run by their resolved path below
        parsed.command = path.normalize(parsed.command);

        // Arguments can't contain values that can't be escaped for cmd.exe either, e.g. line breaks
        parsed.args.forEach((arg) => assertValidArgument(arg));

        // Escape command & arguments
        // Batch files need a different escaping strategy, see `src/util/escape.js` for more information
        if (isBatchFile(parsed.executableFile)) {
            // Run the batch file by its resolved path, so that cmd.exe runs exactly the file that was detected
            parsed.command = escapeCommand(parsed.executableFile);
            parsed.args = parsed.args.map((arg) => escapeBatchArgument(arg));
        } else {
            parsed.command = escapeCommand(parsed.command);
            parsed.args = parsed.args.map((arg) => escapeArgument(arg));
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

export { parse };
