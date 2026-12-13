/**
 * Адаптер: тесты ресурсов и стройки под node:test.
 * Запуск: node --test build.test.js
 */
const test = require('node:test');
const { defineTests } = require('./build.spec.js');

defineTests((name, fn) => test(name, fn));
