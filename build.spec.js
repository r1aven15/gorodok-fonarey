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

  /* Хватает на весь дом: сырьё, материалы и запас. */
  function fullInv() {
    const inv = B.emptyInventory();
    B.ALL_KEYS.forEach(k => { inv[k] = 50; });
    return inv;
  }

  function matsOnly() {
    const inv = B.emptyInventory();
    B.MAT_KEYS.forEach(k => { inv[k] = 50; });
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

    t('build: шалаш строится за 2 доски, а не за сырьё', () => {
      const inv = { plank: 2 };
      const r = B.build(B.newHome(), inv);
      ok(r, 'должно получиться');
      eq(r.home.stage, 1);
      eq(r.inv.plank, 0);
      eq(r.built.id, 'camp');
      eq(B.build(B.newHome(), { wood: 40, stone: 40, crystal: 40 }), null,
        'сырьё без досок дом не строит');
    });

    t('верстак: доски из дерева, блоки из камня, стекло из кристалла', () => {
      const inv = B.emptyInventory();
      inv.wood = 3; inv.stone = 4; inv.crystal = 2;
      let r = B.craft(inv, 'plank');
      ok(r, 'доски должны получиться');
      eq(r.inv.plank, 2);
      eq(r.inv.wood, 0);
      r = B.craft(r.inv, 'block');
      ok(r, 'блоки должны получиться');
      eq(r.inv.block, 2);
      eq(r.inv.stone, 1);
      r = B.craft(r.inv, 'glass');
      ok(r, 'стекло должно получиться');
      eq(r.inv.glass, 1);
      eq(r.inv.stone, 0);
      eq(r.inv.crystal, 0);
    });

    t('верстак: без сырья — отказ, инвентарь не портится', () => {
      const inv = B.emptyInventory();
      inv.wood = 2;
      eq(B.craft(inv, 'plank'), null, 'двух брёвен на две доски не хватает');
      eq(inv.wood, 2, 'исходный инвентарь не должен меняться');
      eq(B.craft(inv, 'nonsense'), null);
      eq(B.craftable(inv, 'plank'), 0);
    });

    t('верстак: craftable считает, сколько раз рецепт влезает', () => {
      const inv = B.emptyInventory();
      inv.wood = 7;
      eq(B.craftable(inv, 'plank'), 2);
      inv.wood = 9;
      eq(B.craftable(inv, 'plank'), 3);
      eq(B.craftable(inv, 'glass'), 0);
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
      const need = {};
      B.STAGES.forEach(s => Object.keys(s.cost).forEach(k => { need[k] = (need[k] || 0) + s.cost[k]; }));
      let home = B.newHome();
      let inv = B.normalizeInventory(need);
      for (let i = 0; i < B.STAGES.length; i++) {
        const r = B.build(home, inv);
        ok(r, 'ровно этого количества должно хватить на этап ' + (i + 1));
        home = r.home; inv = r.inv;
      }
      Object.keys(need).forEach(k => eq(inv[k], 0, 'после полного дома ' + k + ' должно остаться 0'));
    });

    t('build: одного материала меньше — последний этап не строится', () => {
      let home = B.newHome();
      let inv = fullInv();
      for (let i = 0; i < B.STAGES.length - 1; i++) {
        const r = B.build(home, inv);
        home = r.home; inv = r.inv;
      }
      inv.glass = 0;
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

    t('costText: человекочитаемая цена в материалах', () => {
      const s = B.costText(B.STAGES[1].cost);
      ok(/доск/.test(s) && /блок/.test(s), 'должны быть доски и блоки: ' + s);
      eq(B.costText(null), '');
    });

    t('planFor: показывает, чего не хватает до конца стройки', () => {
      const home = B.newHome();
      const lack = B.planFor(home, B.emptyInventory());
      ok(lack.plank > 0 && lack.block > 0 && lack.glass > 0, 'нужны все материалы: ' + show(lack));
      const rich = B.planFor(home, matsOnly());
      eq(Object.keys(rich).length, 0, 'из готовых материалов нехватки нет');
      home.stage = B.STAGES.length;
      eq(Object.keys(B.planFor(home, B.emptyInventory())).length, 0, 'дом готов — плана нет');
    });

    t('inventoryText: пустой инвентарь читается как «пусто»', () => {
      eq(B.inventoryText(B.emptyInventory()), 'пусто');
      ok(/Доска: 2/.test(B.inventoryText({ plank: 2 })), B.inventoryText({ plank: 2 }));
    });

    t('каждый этап имеет смысл: имя, подсказку и хотя бы один материал', () => {
      B.STAGES.forEach(s => {
        ok(s.id && s.name && s.hint, 'пустой этап: ' + show(s));
        const keys = Object.keys(s.cost);
        ok(keys.length > 0, 'этап без цены: ' + s.id);
        keys.forEach(k => ok(B.MATERIALS[k], 'этап должен стоить материалы, а не ' + k + ' в ' + s.id));
      });
    });

    t('каждый рецепт имеет смысл: сырьё, результат и подсказку', () => {
      ok(B.RECIPES.length >= 3, 'нужны доски, блоки и стекло');
      B.RECIPES.forEach(r => {
        ok(r.id && r.name && r.hint, 'пустой рецепт: ' + show(r));
        const cost = Object.keys(r.cost), out = Object.keys(r.out);
        ok(cost.length && out.length, 'рецепт без входа или выхода: ' + r.id);
        cost.forEach(k => ok(B.RESOURCES[k], 'на входе должно быть сырьё, а не ' + k));
        out.forEach(k => ok(B.MATERIALS[k], 'на выходе должен быть материал, а не ' + k));
      });
    });

    t('материалы нельзя добыть руками — только на верстаке', () => {
      const inv = B.emptyInventory();
      B.MAT_KEYS.forEach(k => eq(B.gather(inv, k, 5), 0, k));
      B.MAT_KEYS.forEach(k => eq(inv[k], 0, k));
    });
  }

  return { defineTests };
});
