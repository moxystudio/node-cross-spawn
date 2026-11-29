import js from '@eslint/js';
import globals from 'globals';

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

// Unit tests live next to the code they test, e.g. `src/util/escape.test.js`, while `test/` keeps the end-to-end tests
const testFiles = ['test/**/*.js', 'src/**/*.test.js'];

// ESLint requires the config to be the default export
export default [
    {
        ignores: ['coverage/', 'test/tmp/', 'test/fixtures/(*'],
    },
    js.configs.recommended,
    {
        // Runtime code must keep working on the Node versions declared in `engines`
        files: ['src/**/*.js'],
        ignores: ['src/**/*.test.js'],
        languageOptions: {
            ecmaVersion: 2024,
            sourceType: 'module',
            globals: globals.nodeBuiltin,
        },
        rules: styleRules,
    },
    {
        files: ['eslint.config.js', ...testFiles],
        languageOptions: {
            ecmaVersion: 'latest',
            sourceType: 'module',
            globals: globals.nodeBuiltin,
        },
        rules: styleRules,
    },
];
