import fs from 'fs';
import path from 'path';
import url from 'url';
import getPathKey from 'path-key';

const isWin = process.platform === 'win32';
// A command with a path separator is a path, instead of a name to search for in PATH
const pathSeparatorRegExp = isWin ? /[\\/]/ : /\//;
// Used when PATHEXT isn't set, the same as `which`, which cross-spawn used before
const defaultPathExt = '.EXE;.CMD;.BAT;.COM';

// Node.js also accepts a `file:` URL as `cwd`, but `path` only accepts strings
// URLs are detected by their properties, like Node.js does, so that URLs from other contexts (e.g. `vm`) work too
function isUrl(value) {
    return value != null && typeof value === 'object' && typeof value.href === 'string' && typeof value.protocol === 'string';
}

// Returns the cwd as a path, or null if it's a URL that Node.js will reject when spawning
function getCwd(options) {
    if (isUrl(options.cwd)) {
        return options.cwd.protocol === 'file:' ? url.fileURLToPath(options.cwd.href) : null;
    }

    return options.cwd ?? process.cwd();
}

// Returns the directories to look for the command in, in order
function getSearchDirs(command, cwd, env) {
    // A command with a path separator is a path, relative to the cwd
    if (pathSeparatorRegExp.test(command)) {
        return [''];
    }

    // Fall back to the parent's PATH if the custom `env` has none
    const pathEnv = env[getPathKey({ env })] || process.env[getPathKey()] || '';
    const pathEntries = pathEnv.split(path.delimiter);

    // Windows searches the cwd before PATH
    return isWin ? [cwd, ...pathEntries] : pathEntries;
}

// Returns the child's PATHEXT extensions, which cmd.exe uses to find the command
function getPathExt(env) {
    const key = Object.keys(env).find((name) => name.toUpperCase() === 'PATHEXT');

    return ((key && env[key]) || process.env.PATHEXT || defaultPathExt).split(path.delimiter);
}

// Returns the extensions to try, in order
// On Windows, these are the PATHEXT extensions, and a name with a dot is also tried as is, first
function getExtensions(command, pathExt, withoutPathExt) {
    if (!isWin || withoutPathExt) {
        return [''];
    }

    return path.basename(command).includes('.') && pathExt[0] !== '' ? ['', ...pathExt] : pathExt;
}

// Whether the file is executable, on Windows by its extension, like cmd.exe, and elsewhere by its permissions
function isExecutable(file, pathExt, withoutPathExt) {
    let stat;

    // A file that can't be read is skipped, like `which` did, instead of failing the whole lookup
    // e.g. on Windows, the App Execution Aliases of Microsoft Store apps, such as `winget.exe`, fail with EACCES,
    // and a PATH entry on a network share that can't be reached fails with UNKNOWN
    try {
        stat = fs.statSync(file, { throwIfNoEntry: false });
    } catch {
        return false;
    }

    if (!stat || !stat.isFile()) {
        return false;
    }

    if (!isWin) {
        try {
            fs.accessSync(file, fs.constants.X_OK);

            return true;
        } catch {
            return false;
        }
    }

    // An empty PATHEXT entry, e.g. a trailing `;`, makes every file executable
    return withoutPathExt || pathExt.some((ext) => ext === '' || file.toLowerCase().endsWith(ext.toLowerCase()));
}

// Looks for the command in the cwd and PATH without changing the process cwd, which would affect the whole process,
// including other threads, and isn't possible in worker threads
function resolveCommandAttempt(parsed, withoutPathExt) {
    const cwd = getCwd(parsed.options);

    if (cwd == null) {
        return undefined;
    }

    const env = parsed.options.env || process.env;
    const pathExt = getPathExt(env);
    const extensions = getExtensions(parsed.command, pathExt, withoutPathExt);

    for (const dir of getSearchDirs(parsed.command, cwd, env)) {
        // Relative PATH entries are relative to the cwd, and entries may be quoted
        const base = path.resolve(cwd, dir.replace(/^"(.*)"$/, '$1'), parsed.command);
        const file = extensions.map((ext) => base + ext).find((candidate) => isExecutable(candidate, pathExt, withoutPathExt));

        if (file) {
            return file;
        }
    }

    return undefined;
}

function resolveCommand(parsed) {
    return resolveCommandAttempt(parsed) || resolveCommandAttempt(parsed, true);
}

export { resolveCommand };
