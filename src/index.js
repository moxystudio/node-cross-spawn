import cp from 'child_process';
import { parse } from './parse.js';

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

export { spawn, spawnSync };
