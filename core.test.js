/**
 * Тонкий адаптер: тот же набор тестов, что и в tests.html, но под node:test.
 * Запуск: node --test core.test.js
 */
const test = require('node:test');
const { defineTests } = require('./core.spec.js');

defineTests((name, fn) => test(name, fn));
