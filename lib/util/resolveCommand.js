'use strict';

const path = require('path');
const url = require('url');
const which = require('which');
const getPathKey = require('path-key');

const isWin = process.platform === 'win32';
// Same as `which`, which treats commands with a path separator as paths instead of searching PATH
const pathSeparatorRegExp = isWin ? /[\\/]/ : /\//;

// Node.js also accepts a `file:` URL as `cwd`, but `process.chdir()` and `path` only accept strings
function getCustomCwd(options) {
    const cwd = options.cwd;

    if (typeof URL !== 'undefined' && cwd instanceof URL) {
        try {
            return url.fileURLToPath(cwd);
        } catch (err) {
            // Not a `file:` URL, let Node.js report the error when spawning
            return null;
        }
    }

    return cwd;
}

function resolveCommandAttempt(parsed, withoutPathExt) {
    const env = parsed.options.env || process.env;
    const cwd = process.cwd();
    const customCwd = getCustomCwd(parsed.options);
    const hasCustomCwd = customCwd != null;
    // Worker threads do not have process.chdir()
    const shouldSwitchCwd = hasCustomCwd && process.chdir !== undefined && !process.chdir.disabled;

    // If a custom `cwd` was specified, we need to change the process cwd
    // because `which` will do stat calls but does not support a custom cwd
    // Note that worker threads can't, so they still look up bare command names from the process cwd
    if (shouldSwitchCwd) {
        try {
            process.chdir(customCwd);
        } catch (err) {
            /* Empty */
        }
    }

    let resolved;
    let command = parsed.command;

    // Resolve explicit relative paths, e.g. `./foo`, against the custom `cwd` before looking them up
    // This gives the same result as switching the cwd, and also works in worker threads
    if (hasCustomCwd && !path.isAbsolute(command) && pathSeparatorRegExp.test(command)) {
        command = path.resolve(customCwd, command);
    }

    try {
        resolved = which.sync(command, {
            path: env[getPathKey({ env })],
            pathExt: withoutPathExt ? path.delimiter : undefined,
        });
    } catch (e) {
        /* Empty */
    } finally {
        if (shouldSwitchCwd) {
            process.chdir(cwd);
        }
    }

    // If we successfully resolved, ensure that an absolute path is returned
    // Note that when a custom `cwd` was used, we need to resolve to an absolute path based on it
    if (resolved) {
        resolved = path.resolve(hasCustomCwd ? customCwd : '', resolved);
    }

    return resolved;
}

function resolveCommand(parsed) {
    return resolveCommandAttempt(parsed) || resolveCommandAttempt(parsed, true);
}

module.exports = resolveCommand;
