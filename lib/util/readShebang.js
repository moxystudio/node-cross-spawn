'use strict';

const fs = require('fs');
const shebangCommand = require('shebang-command');

function readShebang(command) {
    // Read the first 150 bytes from the file
    const size = 150;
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
    return shebangCommand(buffer.subarray(0, bytesRead).toString());
}

module.exports = readShebang;
