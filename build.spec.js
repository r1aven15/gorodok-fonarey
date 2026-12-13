/**
 * build.spec.js — тесты ресурсов и стройки. Один набор для Node и браузера.
 * Запуск: node --test build.test.js
 */
(function (root, factory) {
  const B = root.LanternBuild
    || (typeof module === 'object' && module && module.exports ? require('./build.js') : null);
  const api = factory(B);
  if (root) root.LanternBuildSpec = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (B) {
  'use strict';

  function show(v) { try { return JSON.stringify(v); } catch (e) { return String(v); } }
  function eq(a, b, msg) {
    if (a !== b) throw new Error((msg ? msg + ': ' : '') + 'ожидалось ' + show(b) + ', получено ' + show(a));
  }
  function ok(c, msg) { if (!c) throw new Error(msg || 'условие не выполнено'); }

  function fullInv() {
    const inv = B.emptyInventory();
    inv.wood = 50; inv.stone = 50; inv.crystal = 50;
    return inv;
  }

  function defineTests(t) {
    t('emptyInventory: все ресурсы по нулям', () => {
      const inv = B.emptyInventory();
      eq(B.RES_KEYS.length, 3);
      B.RES_KEYS.forEach(k => eq(inv[k], 0, k));
    });

    t('gather: прибавляет и упирается в предел', () => {
      const inv = B.emptyInventory();
      eq(B.gather(inv, 'wood', 3), 3);
      eq(inv.wood, 3);
      inv.wood = 98;
      eq(B.gather(inv, 'wood', 10), 1, 'должно дойти только до 99');
      eq(inv.wood, 99);
      eq(B.gather(inv, 'nonsense', 5), 0);
      eq(B.gather(inv, 'wood', -5), 0, 'отрицательная добыча невозможна');
    });

    t('canAfford / missing: считают нехватку по каждому ресурсу', () => {
      const inv = { wood: 5, stone: 1, crystal: 0 };
      ok(!B.canAfford(inv, { wood: 5, stone: 2 }), 'камня не хватает');
      const miss = B.missing(inv, { wood: 5, stone: 2, crystal: 3 });
      eq(miss.stone, 1);
      eq(miss.crystal, 3);
      ok(!('wood' in miss), 'дерева хватает — в нехватке его быть не должно');
      ok(B.canAfford(inv, { wood: 5 }), 'ровно столько же — можно');
    });

    t('spend: не уводит в минус и не портит исходный инвентарь', () => {
      const inv = { wood: 5, stone: 1, crystal: 0 };
      eq(B.spend(inv, { wood: 6 }), null);
      eq(inv.wood, 5, 'исходный инвентарь не должен меняться');
      const left = B.spend(inv, { wood: 4 });
      eq(left.wood, 1);
      eq(inv.wood, 5);
    });

    t('build: дом начинается с пустого места', () => {
      const home = B.newHome();
      eq(home.stage, 0);
      const info = B.stageInfo(home);
      eq(info.name, 'Пустое место');
      eq(info.next.id, 'camp');
      ok(!info.done);
    });

    t('build: шалаш строится за 4 дерева', () => {
      const inv = { wood: 4, stone: 0, crystal: 0 };
      const r = B.build(B.newHome(), inv);
      ok(r, 'должно получиться');
      eq(r.home.stage, 1);
      eq(r.inv.wood, 0);
      eq(r.built.id, 'camp');
    });

    t('build: без ресурсов — отказ и дом не растёт', () => {
      const home = B.newHome();
      eq(B.build(home, B.emptyInventory()), null);
      eq(home.stage, 0);
    });

    t('build: этапы идут по порядку и все проходятся', () => {
      let home = B.newHome();
      let inv = fullInv();
      const order = [];
      for (let i = 0; i < B.STAGES.length; i++) {
        const r = B.build(home, inv);
        ok(r, 'этап ' + (i + 1) + ' должен строиться');
        home = r.home; inv = r.inv;
        order.push(r.built.id);
      }
      eq(order.join(','), B.STAGES.map(s => s.id).join(','));
      eq(home.stage, B.STAGES.length);
      eq(B.nextStage(home), null, 'после последнего этапа строить нечего');
      eq(B.build(home, inv), null);
      ok(B.stageInfo(home).done);
    });

    t('build: полный дом стоит ровно столько, сколько сумма этапов', () => {
      const need = { wood: 0, stone: 0, crystal: 0 };
      B.STAGES.forEach(s => Object.keys(s.cost).forEach(k => { need[k] += s.cost[k]; }));
      let home = B.newHome();
      let inv = B.normalizeInventory(need);
      eq(inv.wood, need.wood);
      for (let i = 0; i < B.STAGES.length; i++) {
        const r = B.build(home, inv);
        ok(r, 'ровно этого количества должно хватить на этап ' + (i + 1));
        home = r.home; inv = r.inv;
      }
      B.RES_KEYS.forEach(k => eq(inv[k], 0, 'после полного дома ' + k + ' должно остаться 0'));
    });

    t('build: одного ресурса меньше — последний этап не строится', () => {
      let home = B.newHome();
      let inv = fullInv();
      for (let i = 0; i < B.STAGES.length - 1; i++) {
        const r = B.build(home, inv);
        home = r.home; inv = r.inv;
      }
      inv.crystal = 0;
      eq(B.build(home, inv), null);
      eq(home.stage, B.STAGES.length - 1);
    });

    t('normalizeInventory: чистит мусор, дроби и перебор', () => {
      const inv = B.normalizeInventory({ wood: '7.9', stone: -3, crystal: 1000, junk: 5 });
      eq(inv.wood, 7);
      eq(inv.stone, 0);
      eq(inv.crystal, B.RESOURCES.crystal.cap);
      ok(!('junk' in inv));
      eq(B.normalizeInventory(null).wood, 0);
    });

    t('stageInfo: показывает, что построено и что дальше', () => {
      const home = B.newHome();
      home.stage = 2;
      const info = B.stageInfo(home);
      eq(info.name, B.STAGES[1].name);
      eq(info.next.id, B.STAGES[2].id);
      eq(info.total, B.STAGES.length);
      ok(!info.done);
    });

    t('costText: человекочитаемая цена', () => {
      const s = B.costText(B.STAGES[1].cost);
      ok(/дер/.test(s) && /кам/.test(s), 'должны быть дерево и камень: ' + s);
    });

    t('каждый этап имеет смысл: имя, подсказку и хотя бы один ресурс', () => {
      B.STAGES.forEach(s => {
        ok(s.id && s.name && s.hint, 'пустой этап: ' + show(s));
        const keys = Object.keys(s.cost);
        ok(keys.length > 0, 'этап без цены: ' + s.id);
        keys.forEach(k => ok(B.RESOURCES[k], 'неизвестный ресурс ' + k + ' в ' + s.id));
      });
    });
  }

  return { defineTests };
});
