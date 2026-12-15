/**
 * Тонкий адаптер: тот же набор, что в tests.html, но под node:test.
 * Запуск: node --test spawnpoint/spawnpoint.test.js
 */
const test = require('node:test');
const { defineTests } = require('./spawnpoint.spec.js');

defineTests((name, fn) => test(name, fn));
