'use strict';

const cp = require('child_process');
const parse = require('./lib/parse');

function spawn(command, args, options) {
    // Parse the arguments
    const parsed = parse(command, args, options);

    // Spawn the child process
    return cp.spawn(parsed.command, parsed.args, parsed.options);
}

function spawnSync(command, args, options) {
    // Parse the arguments
    const parsed = parse(command, args, options);

    // Spawn the child process
    return cp.spawnSync(parsed.command, parsed.args, parsed.options);
}

module.exports = spawn;
module.exports.spawn = spawn;
module.exports.sync = spawnSync;

module.exports._parse = parse;
