/**
 * Тонкий адаптер: тот же набор, что в tests.html, но под node:test.
 * Запуск: node --test privacy.test.js
 */
const test = require('node:test');
const { defineTests } = require('./privacy.spec.js');

defineTests((name, fn) => test(name, fn));
