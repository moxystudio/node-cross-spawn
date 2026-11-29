# Security policy

## Supported versions

| Version | Supported |
| ------- | --------- |
| 8.x     | Yes |
| 7.x     | Security fixes |
| 6.x     | Critical security fixes only, case by case |
| < 6     | No |

Please upgrade to the latest 8.x release to get all fixes.

## Reporting a vulnerability

Please don't report vulnerabilities in public issues or pull requests. Report them privately through [GitHub's private vulnerability reporting](https://github.com/moxystudio/node-cross-spawn/security/advisories/new) instead, with a description of the issue, the affected versions and, if possible, a way to reproduce it.

Reports are acknowledged as soon as possible. Fixes are prepared privately, released for all supported versions at the same time, and disclosed in a [security advisory](https://github.com/moxystudio/node-cross-spawn/security/advisories), crediting the reporter unless they prefer otherwise.

## Windows

Most of cross-spawn's security-sensitive code is about running commands through `cmd.exe` on Windows, which can't escape everything. Please read the [Windows argument escaping](https://github.com/moxystudio/node-cross-spawn#windows-argument-escaping) section of the README for the known limitations before reporting them.
