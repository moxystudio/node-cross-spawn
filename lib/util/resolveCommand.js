'use strict';

const path = require('path');
const url = require('url');
const which = require('which');
const getPathKey = require('path-key');

const isWin = process.platform === 'win32';
// Same as `which`, which treats commands with a path separator as paths instead of searching PATH
const pathSeparatorRegExp = isWin ? /[\\/]/ : /\//;

// Node.js also accepts a `file:` URL as `cwd`, but `path` only accepts strings
// URLs are detected by their properties, like Node.js does, so that URLs from other contexts (e.g. `vm`) work too
function isUrl(value) {
    return value != null && typeof value === 'object' && typeof value.href === 'string' && typeof value.protocol === 'string';
}

// Returns the directories to look for the command in, in order
function getSearchDirs(command, cwd, env) {
    // A command with a path separator is a path, relative to the cwd
    if (pathSeparatorRegExp.test(command)) {
        return [''];
    }

    // Like `which`, fall back to the parent's PATH if the custom `env` has none
    const pathEnv = env[getPathKey({ env })] || process.env[getPathKey()] || '';
    const pathEntries = pathEnv.split(path.delimiter);

    // Windows searches the cwd before PATH
    return isWin ? [cwd, ...pathEntries] : pathEntries;
}

// Returns the PATHEXT extensions to pass to `which`
// `which` tries a name without an extension before the PATHEXT extensions if the name contains a dot, but as it's
// given full paths, a dot in a directory name (e.g. `node_modules\.bin`) counts too. With an empty PATHEXT entry
// (e.g. a trailing `;`), that would pick a file without an extension, such as the sh shim next to a `.cmd` shim,
// so empty entries are left out here and a name without an extension is tried after the extensions instead
function getPathExt() {
    const entries = (process.env.PATHEXT || '.EXE;.CMD;.BAT;.COM').split(path.delimiter);
    const extensions = entries.filter((entry) => entry !== '');

    return {
        pathExt: extensions.length ? extensions.join(path.delimiter) : path.delimiter,
        allowsNoExtension: extensions.length !== entries.length,
    };
}

function findInDir(candidate, withoutPathExt) {
    const find = (pathExt) => which.sync(candidate, { pathExt, nothrow: true });

    if (withoutPathExt) {
        return find(path.delimiter);
    }

    if (!isWin) {
        return find(undefined);
    }

    const { pathExt, allowsNoExtension } = getPathExt();

    return find(pathExt) || (allowsNoExtension ? find(path.delimiter) : null);
}

function resolveCommandAttempt(parsed, withoutPathExt) {
    const env = parsed.options.env || process.env;
    let cwd = process.cwd();

    if (isUrl(parsed.options.cwd)) {
        // Not a `file:` URL, let Node.js report the error when spawning
        if (parsed.options.cwd.protocol !== 'file:') {
            return undefined;
        }

        cwd = url.fileURLToPath(parsed.options.cwd.href);
    } else if (parsed.options.cwd != null) {
        cwd = parsed.options.cwd;
    }

    const command = parsed.command;
    const dirs = getSearchDirs(command, cwd, env);

    // `which` is only ever given absolute paths, so that it never searches anything relative to the process cwd
    // This avoids having to change the process cwd, which affects the whole process, including other threads,
    // and isn't possible in worker threads
    for (const dir of dirs) {
        // Relative PATH entries are relative to the cwd, and entries may be quoted, as `which` supports
        const candidate = path.resolve(cwd, dir.replace(/^"(.*)"$/, '$1'), command);
        const resolved = findInDir(candidate, withoutPathExt);

        if (resolved) {
            return resolved;
        }
    }

    return undefined;
}

function resolveCommand(parsed) {
    return resolveCommandAttempt(parsed) || resolveCommandAttempt(parsed, true);
}

module.exports = resolveCommand;
