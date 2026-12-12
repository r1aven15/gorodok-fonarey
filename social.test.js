/**
 * Адаптер: тесты комнаты друзей под node:test.
 * Запуск: node --test social.test.js
 */
const test = require('node:test');
const { defineTests } = require('./social.spec.js');

defineTests((name, fn) => test(name, fn));
