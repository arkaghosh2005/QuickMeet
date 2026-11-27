import js from '@eslint/js';
import reactPlugin from 'eslint-plugin-react';
import reactHooksPlugin from 'eslint-plugin-react-hooks';

export default [
    js.configs.recommended,
    {
        files: ['src/**/*.{js,jsx}'],
        plugins: {
            react: reactPlugin,
            'react-hooks': reactHooksPlugin,
        },
        languageOptions: {
            ecmaVersion: 'latest',
            sourceType: 'module',
            parserOptions: {
                ecmaFeatures: { jsx: true },
            },
            globals: {
                window: 'readonly',
                document: 'readonly',
                localStorage: 'readonly',
                setTimeout: 'readonly',
                clearTimeout: 'readonly',
                setInterval: 'readonly',
                clearInterval: 'readonly',
                console: 'readonly',
                navigator: 'readonly',
                MediaStream: 'readonly',
                RTCPeerConnection: 'readonly',
                AudioContext: 'readonly',
                URL: 'readonly',
                HTMLCanvasElement: 'readonly',
                HTMLVideoElement: 'readonly',
                URLSearchParams: 'readonly',
                fetch: 'readonly',
                AbortController: 'readonly',
            },
        },
        rules: {
            // React
            'react/jsx-uses-react': 'off',       // Not needed with React 19 JSX transform
            'react/react-in-jsx-scope': 'off',    // Not needed with React 19 JSX transform
            'react/prop-types': 'off',            // Using no prop-types in this project
            'react/jsx-key': 'warn',

            // React Hooks
            'react-hooks/rules-of-hooks': 'error',
            'react-hooks/exhaustive-deps': 'warn',

            // General
            'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
            'no-console': ['warn', { allow: ['warn', 'error'] }],
        },
        settings: {
            react: { version: 'detect' },
        },
    },
    {
        ignores: ['dist/', 'node_modules/', 'vitest.config.js'],
    },
];
