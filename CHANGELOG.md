# Changelog

All notable changes to this project will be documented in this file. See [standard-version](https://github.com/conventional-changelog/standard-version) for commit guidelines.

## [8.0.0](https://github.com/moxystudio/node-cross-spawn/compare/v7.1.0...v8.0.0) (2026-11-29)

### ⚠ BREAKING CHANGES

* cross-spawn now requires Node.js 22.13 or later, the first release that can `require()` an ES module without a warning. Node.js 8 to 22.12 can keep using cross-spawn 7.
* cross-spawn is now an ES module with named exports only: there's no default export anymore, and `spawn.sync()` is now `spawnSync()`. Use `import { spawn, spawnSync } from 'cross-spawn'` or `const { spawn, spawnSync } = require('cross-spawn')`. Only the package itself can be imported, not its internal files, such as `cross-spawn/lib/parse`, and the private `_parse` and `_enoent` exports were removed.
* `spawnSync()` results no longer have `error: null` when there's no error, like Node.js's. Check `result.error` for truthiness, or compare it with `undefined`.
* On Windows, as on other platforms, the command must be the name or path of a single program, with its arguments passed separately: `spawn('npm install')` now fails with ENOENT.
* On Windows, commands that can't be run safely through cmd.exe now throw a `TypeError`: commands containing double quotes, e.g. `spawn('"C:\\Program Files\\tool.exe"')`, `^` or `%`, commands ending with a dot or whitespace, e.g. `spawn('tool.bat ')`, and commands that resolve to a file whose path contains `^` or `%`, e.g. a program found in a PATH entry such as `C:\tools\100%`.
* On Windows, the ENOENT error for a command that doesn't exist now comes from Node.js, with a numeric `errno`, and an exit code of 1 is never reported as ENOENT, including with `shell: true`. Shell built-ins such as `dir` or `echo` need `shell: true`, like with Node.js's own `spawn`.
* On Windows, batch files are run by their resolved path, which they see in `%0` instead of the command as written, and they no longer print the commands they run, even if they turn echo on with `@echo on`.

### Features

* rewrite as ES modules ([0977245](https://github.com/moxystudio/node-cross-spawn/commit/097724511bd8fb25a204756a25565797ead97166))
* ship TypeScript types ([4b27af5](https://github.com/moxystudio/node-cross-spawn/commit/4b27af5ecbdea8da64bb5f5a02b010934c3b784d))
* use the `ERR_INVALID_ARG_VALUE` code for values that can't be escaped ([807cc2f](https://github.com/moxystudio/node-cross-spawn/commit/807cc2fb08150b8713966333f6b67f248a3e3879))

### Bug Fixes

* always quote commands run through cmd.exe ([ea02faf](https://github.com/moxystudio/node-cross-spawn/commit/ea02faf986f07a7a913b9fac5a2d39a5df864b8e)), closes [#150](https://github.com/moxystudio/node-cross-spawn/issues/150)
* don't report ENOENT for commands run with `shell: true` ([bf607dc](https://github.com/moxystudio/node-cross-spawn/commit/bf607dc56f5dc5e9195fc5c024d0b55fc4ef50b2))
* leave `error` unset in `spawnSync()` results when there is no error ([d2b3b92](https://github.com/moxystudio/node-cross-spawn/commit/d2b3b9228acb858302d647f76c995550947864c0)), closes [#151](https://github.com/moxystudio/node-cross-spawn/issues/151)
* let Node.js report ENOENT for commands that don't exist ([4d7b621](https://github.com/moxystudio/node-cross-spawn/commit/4d7b6213101413579328d653fe94b5b177d49418)), closes [#104](https://github.com/moxystudio/node-cross-spawn/issues/104)
* look up commands without `which` or changing the process cwd ([8a6c8c4](https://github.com/moxystudio/node-cross-spawn/commit/8a6c8c49c4c73798d9ff9ce284387b0c9e48d38b))
* read shebangs of short files without a trailing newline ([2adf5ce](https://github.com/moxystudio/node-cross-spawn/commit/2adf5ce187585a8554dd60bec141844a3c8e3647))
* reject `^` and `%` in all commands and the files they resolve to ([c27e742](https://github.com/moxystudio/node-cross-spawn/commit/c27e7428966ef9cfc00d6cbf038f854c07b47fe3))
* reject commands ending with a dot or whitespace on Windows ([561245f](https://github.com/moxystudio/node-cross-spawn/commit/561245f8201a55852a403bcbe0aa49a2e4228067))
* resolve relative shebangs in worker threads ([d60bb95](https://github.com/moxystudio/node-cross-spawn/commit/d60bb95bd3786f12cfb887a1eba61d14249959f7))
* run batch files by their resolved path, and reject `^` and `%` in it ([6577a1b](https://github.com/moxystudio/node-cross-spawn/commit/6577a1b72ecdce28f87a3ac3bba6bded0570b296))
* turn echo off when running commands through cmd.exe ([cfb63a8](https://github.com/moxystudio/node-cross-spawn/commit/cfb63a892d62d2ff7efaa9ea1a7f3b66d462b265)), closes [#135](https://github.com/moxystudio/node-cross-spawn/issues/135)

### [7.1.2](https://github.com/moxystudio/node-cross-spawn/compare/v7.1.1...v7.1.2) (2026-11-29)


### Bug Fixes

* run batch files by their resolved path on Windows ([fe027b8](https://github.com/moxystudio/node-cross-spawn/commit/fe027b8a594c1260c45b1d1d3e5c543f2d9e8c57)), closes [#203](https://github.com/moxystudio/node-cross-spawn/issues/203)

### [7.1.1](https://github.com/moxystudio/node-cross-spawn/compare/v7.1.0...v7.1.1) (2026-11-28)


### Bug Fixes

* always quote commands run through cmd.exe ([d0ead35](https://github.com/moxystudio/node-cross-spawn/commit/d0ead352a7380492cbb0f6548fa86f19448323c9))

## [7.1.0](https://github.com/moxystudio/node-cross-spawn/compare/v7.0.6...v7.1.0) (2026-11-28)


### Bug Fixes

* close the file descriptor when reading a shebang fails ([9924b88](https://github.com/moxystudio/node-cross-spawn/commit/9924b880434f771b2bfdb341cb567ea0d2acbe9e))
* escape commands and arguments safely when running them through cmd.exe ([244ffea](https://github.com/moxystudio/node-cross-spawn/commit/244ffeaa8473de0080c93ebbf779bb953b94114b))

### [7.0.6](https://github.com/moxystudio/node-cross-spawn/compare/v7.0.5...v7.0.6) (2024-11-18)


### Bug Fixes

* update cross-spawn version to 7.0.5 in package-lock.json ([f700743](https://github.com/moxystudio/node-cross-spawn/commit/f700743918d901eff92960e15a8dd68f87bd4176))

### [7.0.5](https://github.com/moxystudio/node-cross-spawn/compare/v7.0.4...v7.0.5) (2024-11-07)


### Bug Fixes

* fix escaping bug introduced by backtracking ([640d391](https://github.com/moxystudio/node-cross-spawn/commit/640d391fde65388548601d95abedccc12943374f))

### [7.0.4](https://github.com/moxystudio/node-cross-spawn/compare/v7.0.3...v7.0.4) (2024-11-07)


### Bug Fixes

* disable regexp backtracking ([#160](https://github.com/moxystudio/node-cross-spawn/issues/160)) ([5ff3a07](https://github.com/moxystudio/node-cross-spawn/commit/5ff3a07d9add449021d806e45c4168203aa833ff))

### [7.0.3](https://github.com/moxystudio/node-cross-spawn/compare/v7.0.2...v7.0.3) (2020-05-25)


### Bug Fixes

* detect path key based on correct environment ([#133](https://github.com/moxystudio/node-cross-spawn/issues/133)) ([159e7e9](https://github.com/moxystudio/node-cross-spawn/commit/159e7e9785e57451cba034ae51719f97135074ae))

### [7.0.2](https://github.com/moxystudio/node-cross-spawn/compare/v7.0.1...v7.0.2) (2020-04-04)


### Bug Fixes

* fix worker threads in Node >=11.10.0 ([#132](https://github.com/moxystudio/node-cross-spawn/issues/132)) ([6c5b4f0](https://github.com/moxystudio/node-cross-spawn/commit/6c5b4f015814a6c4f6b33230dfd1a860aedc0aaf))

### [7.0.1](https://github.com/moxystudio/node-cross-spawn/compare/v7.0.0...v7.0.1) (2019-10-07)


### Bug Fixes

* **core:** support worker threads ([#127](https://github.com/moxystudio/node-cross-spawn/issues/127)) ([cfd49c9](https://github.com/moxystudio/node-cross-spawn/commit/cfd49c9))

## [7.0.0](https://github.com/moxystudio/node-cross-spawn/compare/v6.0.5...v7.0.0) (2019-09-03)


### ⚠ BREAKING CHANGES

* drop support for Node.js < 8

* drop support for versions below Node.js 8 ([#125](https://github.com/moxystudio/node-cross-spawn/issues/125)) ([16feb53](https://github.com/moxystudio/node-cross-spawn/commit/16feb53))

<a name="6.0.5"></a>
## [6.0.5](https://github.com/moxystudio/node-cross-spawn/compare/v6.0.4...v6.0.5) (2018-03-02)


### Bug Fixes

* avoid using deprecated Buffer constructor ([#94](https://github.com/moxystudio/node-cross-spawn/issues/94)) ([d5770df](https://github.com/moxystudio/node-cross-spawn/commit/d5770df)), closes [/nodejs.org/api/deprecations.html#deprecations_dep0005](https://github.com//nodejs.org/api/deprecations.html/issues/deprecations_dep0005)



<a name="6.0.4"></a>
## [6.0.4](https://github.com/moxystudio/node-cross-spawn/compare/v6.0.3...v6.0.4) (2018-01-31)


### Bug Fixes

* fix paths being incorrectly normalized on unix ([06ee3c6](https://github.com/moxystudio/node-cross-spawn/commit/06ee3c6)), closes [#90](https://github.com/moxystudio/node-cross-spawn/issues/90)



<a name="6.0.3"></a>
## [6.0.3](https://github.com/moxystudio/node-cross-spawn/compare/v6.0.2...v6.0.3) (2018-01-23)



<a name="6.0.2"></a>
## [6.0.2](https://github.com/moxystudio/node-cross-spawn/compare/v6.0.1...v6.0.2) (2018-01-23)



<a name="6.0.1"></a>
## [6.0.1](https://github.com/moxystudio/node-cross-spawn/compare/v6.0.0...v6.0.1) (2018-01-23)



<a name="6.0.0"></a>
# [6.0.0](https://github.com/moxystudio/node-cross-spawn/compare/5.1.0...6.0.0) (2018-01-23)


### Bug Fixes

* fix certain arguments not being correctly escaped or causing batch syntax error ([900cf10](https://github.com/moxystudio/node-cross-spawn/commit/900cf10)), closes [#82](https://github.com/moxystudio/node-cross-spawn/issues/82) [#51](https://github.com/moxystudio/node-cross-spawn/issues/51)
* fix commands as posix relatixe paths not working correctly, e.g.: `./my-command` ([900cf10](https://github.com/moxystudio/node-cross-spawn/commit/900cf10))
* fix `options` argument being mutated ([900cf10](https://github.com/moxystudio/node-cross-spawn/commit/900cf10))
* fix commands resolution when PATH was actually Path ([900cf10](https://github.com/moxystudio/node-cross-spawn/commit/900cf10))


### Features

* improve compliance with node's ENOENT errors ([900cf10](https://github.com/moxystudio/node-cross-spawn/commit/900cf10))
* improve detection of node's shell option support ([900cf10](https://github.com/moxystudio/node-cross-spawn/commit/900cf10))


### Chores

* upgrade tooling
* upgrate project to es6 (node v4)


### BREAKING CHANGES

* remove support for older nodejs versions, only `node >= 4` is supported


<a name="5.1.0"></a>
## [5.1.0](https://github.com/moxystudio/node-cross-spawn/compare/5.0.1...5.1.0) (2017-02-26)


### Bug Fixes

* fix `options.shell` support for NodeJS [v4.8](https://github.com/nodejs/node/blob/master/doc/changelogs/CHANGELOG_V4.md#4.8.0)


<a name="5.0.1"></a>
## [5.0.1](https://github.com/moxystudio/node-cross-spawn/compare/5.0.0...5.0.1) (2016-11-04)


### Bug Fixes

* fix `options.shell` support for NodeJS v7


<a name="5.0.0"></a>
# [5.0.0](https://github.com/moxystudio/node-cross-spawn/compare/4.0.2...5.0.0) (2016-10-30)


## Features

* add support for `options.shell`
* improve parsing of shebangs by using [`shebang-command`](https://github.com/kevva/shebang-command) module


## Chores

* refactor some code to make it more clear
* update README caveats
