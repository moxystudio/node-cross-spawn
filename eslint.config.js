'use strict';

const js = require('@eslint/js');
const globals = require('globals');
const jest = require('eslint-plugin-jest');

const styleRules = {
    strict: ['error', 'global'],
    indent: ['error', 4, { SwitchCase: 1, MemberExpression: 0 }],
    quotes: ['error', 'single', { avoidEscape: true, allowTemplateLiterals: true }],
    semi: ['error', 'always'],
    'comma-dangle': ['error', {
        arrays: 'always-multiline',
        objects: 'always-multiline',
        imports: 'always-multiline',
        exports: 'always-multiline',
        functions: 'never',
    }],
    curly: ['error', 'all'],
    eqeqeq: ['error', 'always', { null: 'ignore' }],
    'no-var': 'error',
    'prefer-const': 'error',
    'prefer-rest-params': 'error',
    'no-unused-vars': ['error', { args: 'after-used', caughtErrors: 'none' }],
};

// Unit tests live next to the code they test, e.g. `lib/util/escape.test.js`, while `test/` keeps the end-to-end tests
const testFiles = ['test/**/*.js', 'lib/**/*.test.js'];

module.exports = [
    {
        ignores: ['coverage/', 'test/tmp/', 'test/fixtures/(*'],
    },
    js.configs.recommended,
    {
        // Runtime code must keep working on the Node versions declared in `engines`
        files: ['index.js', 'lib/**/*.js'],
        ignores: ['lib/**/*.test.js'],
        languageOptions: {
            ecmaVersion: 2015,
            sourceType: 'commonjs',
            globals: globals.node,
        },
        rules: styleRules,
    },
    {
        files: ['eslint.config.js', ...testFiles],
        languageOptions: {
            ecmaVersion: 'latest',
            sourceType: 'commonjs',
            globals: globals.node,
        },
        rules: styleRules,
    },
    {
        files: ['test/**/*.test.js', 'lib/**/*.test.js'],
        ...jest.configs['flat/recommended'],
        rules: {
            ...jest.configs['flat/recommended'].rules,
            // The suite is parameterized by method name and asserts rejections via try/catch + expect.assertions()
            'jest/valid-title': 'off',
            'jest/no-conditional-expect': 'off',
        },
    },
];
