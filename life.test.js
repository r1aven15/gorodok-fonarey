/**
 * Адаптер: тесты жизни городка под node:test.
 * Запуск: node --test life.test.js
 */
const test = require('node:test');
const { defineTests } = require('./life.spec.js');

defineTests((name, fn) => test(name, fn));
