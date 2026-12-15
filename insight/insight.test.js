/**
 * Тонкий адаптер: тот же набор, что в tests.html, но под node:test.
 * Запуск: node --test insight/insight.test.js
 */
const test = require('node:test');
const { defineTests } = require('./insight.spec.js');

defineTests((name, fn) => test(name, fn));
