/**
 * Тонкий адаптер: тот же набор, что в tests.html, но под node:test.
 * Запуск: node --test insight/behavior.test.js
 */
const test = require('node:test');
const { defineTests } = require('./behavior.spec.js');

defineTests((name, fn) => test(name, fn));
