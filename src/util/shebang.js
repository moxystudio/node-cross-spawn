import fs from 'fs';

// Escape sequences of `env -S`, any other escaped character is used as is
const escapes = { _: ' ', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v' };

// Matches the program and the rest of the line
// Windows paths may contain spaces, so they end with their extension or, if they have none, after the last `\`
const programRegExp = /^([^ \t/]*\\(?:.*?\.(?:exe|com|cmd|bat)(?=[ \t]|$)|.*\\[^ \t]*)|[^ \t]+)[ \t]*(.*)/is;

// Environment variables are case-insensitive on Windows
function isSameVariable(name1, name2) {
    return name1.toUpperCase() === name2.toUpperCase();
}

// If the names of several variables only differ in case, returns the first one in alphabetical order, like Node.js does
function getVariable(env, name) {
    const keys = [];

    for (const key in env) {
        if (isSameVariable(key, name)) {
            keys.push(key);
        }
    }

    return keys.length ? env[keys.sort()[0]] : undefined;
}

// Returns a copy of the environment with the variable set, including inherited variables, like Node.js does
function setVariable(env, name, value) {
    const newEnv = {};

    for (const key in env) {
        if (!isSameVariable(key, name)) {
            newEnv[key] = env[key];
        }
    }

    newEnv[name] = value;

    return newEnv;
}

// Splits a string into words like `env -S` does, with support for quotes, escape sequences, `${VAR}` and comments
// Strings that GNU env rejects, e.g. because of a missing quote, are accepted
function splitString(str, env) {
    const words = [];
    let word; // Undefined between words, as a word may be empty, e.g. `""`
    let quote;

    // Each token is an escape sequence, a variable or a single character
    for (const [token, escaped, name] of str.matchAll(/\\(.)|\$\{(\w+)\}|./gs)) {
        if (token === quote) {
            quote = undefined;
        } else if (!quote && /^['"]$/.test(token)) {
            quote = token;
            word ??= '';
        } else if (!quote && /^(?:[ \t\v\f]|\\_)$/.test(token)) {
            word !== undefined && words.push(word);
            word = undefined;
        } else if (!quote && (token === '\\c' || (token === '#' && word === undefined))) {
            break;
        } else {
            let value = token;

            if (quote === '\'') {
                value = /^\\['\\]$/.test(token) ? escaped : token;
            } else if (escaped) {
                value = escapes[escaped] ?? escaped;
            } else if (name) {
                value = getVariable(env, name);
            }

            // Variables that aren't set don't start a word
            if (value !== undefined) {
                word = (word ?? '') + value;
            }
        }
    }

    return word === undefined ? words : [...words, word];
}

// Returns the program that runs the script, its arguments and its environment, or null if there's no program
// Only the name of the program is used for paths such as `/usr/bin/node`, as they don't exist on Windows
function parseShebang(str, env) {
    const match = str.match(/^#![ \t]*([^\r\n]+)/)?.[1].match(programRegExp);

    if (!match) {
        return null;
    }

    const [, interpreter, rest] = match;
    const program = interpreter.split('/').pop();

    // Arguments are separated by whitespace and may be followed by a comment, like on macOS
    // Linux passes them as a single argument, unless `env -S` is used to split them
    const args = rest.replace(/(^|[ \t])#.*/s, '').match(/[^ \t]+/g) || [];

    if (program !== 'env') {
        return program ? { command: program, args, env } : null;
    }

    const words = rest.startsWith('-S') ? splitString(rest.slice(2), env) : args;

    if (words[0] === '--') {
        words.shift();
    } else if (words[0]?.startsWith('-')) {
        // Other options of `env` aren't supported, so they are run like a program, which isn't found
        return { command: words[0], args: words.slice(1), env };
    }

    // Variables may be set before the program, e.g. `NODE_ENV=production node`
    while (words[0]?.includes('=', 1)) {
        const word = words.shift();
        const index = word.indexOf('=', 1);

        env = setVariable(env, word.slice(0, index), word.slice(index + 1));
    }

    const command = words.shift()?.replace(/^\/.*\//, '');

    return command ? { command, args: words, env } : null;
}

function readShebang(command, env) {
    // Read the first 512 bytes from the file, which is the longest shebang that macOS supports, and Linux supports 256
    const size = 512;
    const buffer = Buffer.alloc(size);

    let fd;
    let bytesRead = 0;

    try {
        fd = fs.openSync(command, 'r');
        bytesRead = fs.readSync(fd, buffer, 0, size, 0);
    } catch (e) { /* Empty */ } finally {
        // Always close the file descriptor, even if reading failed
        if (fd !== undefined) {
            try {
                fs.closeSync(fd);
            } catch (e) { /* Empty */ }
        }
    }

    // Attempt to extract shebang (null is returned if not a shebang)
    // Only the bytes that were read are used, otherwise the zeros filling the rest of the buffer would end up in the
    // command of a file shorter than the buffer without a trailing newline
    return parseShebang(buffer.subarray(0, bytesRead).toString(), env);
}

export { readShebang };
