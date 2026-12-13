/**
 * build.spec.js — тесты ресурсов, верстака и поштучной стройки. Один набор для Node и браузера.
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

  function matsOnly() {
    const inv = B.emptyInventory();
    B.MAT_KEYS.forEach(k => { inv[k] = 50; });
    return inv;
  }

  /* ставим блоки, пока не кончатся материалы или пока дом не встанет целиком */
  function buildAll(home, inv) {
    let h = home, bag = inv, n = 0;
    for (;;) {
      const r = B.placePart(h, bag);
      if (!r) break;
      h = r.home; bag = r.inv; n++;
      if (n > 500) throw new Error('стройка не заканчивается');
    }
    return { home: h, inv: bag, placed: n };
  }

  function defineTests(t) {
    t('emptyInventory: все ресурсы по нулям', () => {
      const inv = B.emptyInventory();
      for (const k of B.ALL_KEYS) eq(inv[k], 0, k);
    });

    t('gather: прибавляет и упирается в предел', () => {
      let inv = B.gather(B.emptyInventory(), 'wood', 3);
      eq(inv.wood, 3);
      inv = B.gather(inv, 'wood', 2);
      eq(inv.wood, 5);
      inv = B.gather(inv, 'wood', B.CAP * 2);
      eq(inv.wood, B.CAP);
      eq(B.gather(inv, 'nonsense', 5).nonsense, undefined);
    });

    t('canAfford / missing: считают нехватку по каждому ресурсу', () => {
      const inv = B.gather(B.emptyInventory(), 'wood', 2);
      ok(!B.canAfford(inv, { wood: 3 }));
      ok(B.canAfford(inv, { wood: 2 }));
      eq(B.missing(inv, { wood: 3, stone: 1 }).wood, 1);
      eq(B.missing(inv, { wood: 3, stone: 1 }).stone, 1);
      eq(B.missing(inv, { wood: 1 }).wood, undefined);
    });

    t('spend: не уводит в минус и не портит исходный инвентарь', () => {
      const inv = B.gather(B.emptyInventory(), 'stone', 2);
      eq(B.spend(inv, { stone: 3 }), null);
      const next = B.spend(inv, { stone: 2 });
      eq(next.stone, 0);
      eq(inv.stone, 2, 'исходный не тронут');
    });

    t('normalizeInventory: чистит мусор, дроби и перебор', () => {
      const inv = B.normalizeInventory({ wood: '3.7', stone: -5, crystal: 1e9, junk: 4 });
      eq(inv.wood, 3);
      eq(inv.stone, 0);
      eq(inv.crystal, B.CAP);
      eq(inv.junk, undefined);
      eq(B.normalizeInventory(null).wood, 0);
    });

    t('верстак: доски из дерева, блоки из камня, стекло из кристалла', () => {
      let inv = B.gather(B.emptyInventory(), 'wood', 3);
      let r = B.craft(inv, 'plank');
      eq(r.n, 2);
      eq(r.inv.plank, 2);
      eq(r.inv.wood, 0);

      inv = B.gather(B.emptyInventory(), 'stone', 3);
      r = B.craft(inv, 'block');
      eq(r.inv.block, 2);

      inv = B.gather(B.gather(B.emptyInventory(), 'crystal', 2), 'stone', 1);
      r = B.craft(inv, 'glass');
      eq(r.inv.glass, 1);
      eq(r.inv.crystal, 0);
      eq(r.inv.stone, 0);
    });

    t('верстак: без сырья — отказ, инвентарь не портится', () => {
      const inv = B.gather(B.emptyInventory(), 'wood', 2);
      eq(B.craft(inv, 'plank'), null, 'двух брёвен на две доски не хватает');
      eq(inv.wood, 2, 'исходный инвентарь цел');
      eq(B.craft(inv, 'nonsense'), null);
    });

    t('верстак: craftable считает, сколько раз рецепт влезает', () => {
      const inv = B.gather(B.emptyInventory(), 'wood', 7);
      eq(B.craftable(inv, 'plank'), 2);
      eq(B.craftable(B.emptyInventory(), 'plank'), 0);
      eq(B.craftable(inv, 'nonsense'), 0);
    });

    t('план: дом начинается с пустого места', () => {
      const h = B.newHome();
      eq(h.parts.length, 0);
      eq(B.homeStage(h), 0);
      eq(B.progress(h).placed, 0);
      ok(B.progress(h).total > 20, 'дом из десятков блоков, а не из трёх');
      eq(B.PARTS.length, B.progress(h).total);
    });

    t('план: блоки идут строго по одному и в одном порядке', () => {
      const h = B.newHome();
      const first = B.nextPart(h);
      ok(first && first.i === 0, 'первый блок — нулевой');
      const r = B.placePart(h, matsOnly());
      eq(r.part.i, 0);
      eq(r.home.parts.length, 1);
      eq(B.nextPart(r.home).i, 1, 'следующий блок — второй');
      eq(h.parts.length, 0, 'исходный дом не меняется');
    });

    t('план: каждый блок стоит ровно один материал своего вида', () => {
      const inv = matsOnly();
      const before = { ...inv };
      const r = B.placePart(B.newHome(), inv);
      const spent = B.MAT_KEYS.filter(k => r.inv[k] !== before[k]);
      eq(spent.length, 1, 'уходит один вид материала');
      eq(spent[0], r.part.kind, 'именно тот, из которого блок');
      eq(r.inv[r.part.kind], before[r.part.kind] - 1);
    });

    t('план: без материала — отказ, дом не растёт', () => {
      const h = B.newHome();
      eq(B.placePart(h, B.emptyInventory()), null);
      eq(B.placePart(h, B.gather(B.emptyInventory(), 'wood', 5)), null, 'сырьё не годится');
      eq(h.parts.length, 0);
    });

    t('план: дом ставится до конца и больше блоков нет', () => {
      const all = buildAll(B.newHome(), matsOnly());
      eq(all.placed, B.TOTAL_PARTS);
      eq(all.home.parts.length, B.TOTAL_PARTS);
      eq(B.nextPart(all.home), null, 'после последнего блока — тишина');
      eq(B.placePart(all.home, matsOnly()), null);
      eq(B.progress(all.home).placed, B.progress(all.home).total);
    });

    t('план: на весь дом уходит ровно houseCost материалов', () => {
      const cost = B.houseCost();
      const inv = matsOnly();
      const all = buildAll(B.newHome(), inv);
      for (const k of B.MAT_KEYS) eq(inv[k] - all.inv[k], cost[k] || 0, 'потрачено ' + k);
      let sum = 0;
      for (const k in cost) sum += cost[k];
      eq(sum, B.TOTAL_PARTS, 'блоков столько же, сколько материалов');
    });

    t('план: дом нельзя построить одним материалом', () => {
      const onlyBlocks = B.gather(B.emptyInventory(), 'block', 200);
      const all = buildAll(B.newHome(), onlyBlocks);
      ok(all.placed > 0, 'блоки ставятся');
      ok(all.placed < B.TOTAL_PARTS, 'но без досок и стекла дом не достроить');
      eq(all.inv.block, 200 - all.placed, 'лишние блоки остаются');
    });

    t('нормализация дома: мусор, дубли и выход за пределы', () => {
      const h = B.normalizeHome({ x: '5', z: 3, parts: [0, 0, 1, 999, -2, 'x'] });
      eq(h.x, 5);
      eq(h.z, 3);
      eq(h.parts.join(','), '0,1');
      eq(B.normalizeHome(null).parts.length, 0);
      eq(B.normalizeHome({ parts: 'junk' }).parts.length, 0);
    });

    t('старое сохранение: этап превращается в поставленные блоки', () => {
      const h = B.normalizeHome({ x: 1, z: 2, stage: 3 });
      ok(h.parts.length > 0, 'блоки появились');
      eq(h.parts[0], 0);
      ok(B.homeStage(h) >= 3, 'этап не потерялся');
    });

    t('stageInfo: показывает группу, блок и прогресс', () => {
      const h = B.newHome();
      const i = B.stageInfo(h);
      eq(i.stage, 0);
      eq(i.name, B.GROUPS[0].name);
      ok(i.hint && i.hint.length > 5, 'есть подсказка');
      eq(i.placed, 0);
      eq(i.groupProgress.length, B.GROUPS.length);
      eq(i.part.i, 0);

      const first = B.GROUPS[0];
      const done = buildAll(h, matsOnly());
      const gi = B.stageInfo(done.home).groupProgress.find(g => g.id === first.id);
      ok(gi.done, 'первая группа закрыта');
      eq(gi.got, gi.all);
    });

    t('stageInfo: после всех блоков дом построен', () => {
      const done = buildAll(B.newHome(), matsOnly()).home;
      const i = B.stageInfo(done);
      eq(i.done, true);
      eq(i.stage, B.GROUPS.length);
      eq(i.name, 'Дом построен');
      eq(i.part, null);
      eq(i.placed, i.parts);
      ok(i.groupProgress.every(g => g.done));
    });

    t('stageInfo: этап растёт только вместе с блоками', () => {
      let h = B.newHome(), bag = matsOnly(), prev = 0;
      for (;;) {
        const r = B.placePart(h, bag);
        if (!r) break;
        h = r.home; bag = r.inv;
        const stage = B.homeStage(h);
        ok(stage >= prev, 'этап не откатывается');
        ok(stage <= B.GROUPS.length);
        prev = stage;
      }
      eq(prev, B.GROUPS.length);
    });

    t('planFor: показывает, чего не хватает до конца стройки', () => {
      const h = B.newHome();
      const empty = B.planFor(h, B.emptyInventory());
      eq(empty.done, false);
      const cost = B.houseCost();
      for (const k in cost) eq(empty.lack[k], cost[k], 'не хватает ' + k);

      eq(Object.keys(B.planFor(h, matsOnly()).lack).length, 0, 'всё есть');

      const done = buildAll(h, matsOnly()).home;
      eq(B.planFor(done, B.emptyInventory()).done, true);
    });

    t('costText: человекочитаемая цена в материалах', () => {
      const s = B.costText({ plank: 3, block: 1 });
      ok(/3 дос/.test(s) && /1 блок/.test(s), 'должны быть доски и блок: ' + s);
      eq(B.costText(null), 'ничего');
    });

    t('inventoryText: пустой инвентарь читается как «пусто»', () => {
      eq(B.inventoryText(B.emptyInventory()), 'пусто');
      ok(/2 доск/.test(B.inventoryText({ plank: 2 })), B.inventoryText({ plank: 2 }));
      ok(/дерев/.test(B.inventoryText({ wood: 5 })), B.inventoryText({ wood: 5 }));
    });

    t('shortText: короткие подписи для шапки', () => {
      const s = B.shortText(B.gather(B.emptyInventory(), 'wood', 4));
      eq(s.wood, '4 дер');
      eq(s.plank, '0 доск');
    });

    t('каждая группа имеет смысл: имя, подсказку и хотя бы один блок', () => {
      for (const g of B.GROUPS) {
        ok(g.name && g.name.length > 2, 'имя группы: ' + g.id);
        ok(g.hint && g.hint.length > 8, 'подсказка группы: ' + g.id);
        ok(B.groupParts(g.id).length > 0, 'блоки группы: ' + g.id);
      }
      let sum = 0;
      for (const g of B.GROUPS) sum += B.groupParts(g.id).length;
      eq(sum, B.TOTAL_PARTS, 'каждый блок входит ровно в одну группу');
    });

    t('каждый блок плана валиден: место, размер и материал', () => {
      for (const p of B.PARTS) {
        ok(B.MAT_KEYS.includes(p.kind), 'материал блока ' + p.i + ': ' + p.kind);
        ok([p.x, p.y, p.z, p.w, p.h, p.d].every(v => typeof v === 'number' && isFinite(v)), 'числа блока ' + p.i);
        ok(p.w > 0 && p.h > 0 && p.d > 0, 'размер блока ' + p.i);
        ok(p.y >= 0, 'блок не под землёй: ' + p.i);
        ok(Math.abs(p.x) < 3 && Math.abs(p.z) < 3, 'блок в пределах дома: ' + p.i);
      }
    });

    t('каждый рецепт имеет смысл: сырьё, результат и подсказку', () => {
      for (const r of B.RECIPES) {
        ok(B.RES_KEYS.some(k => r.cost[k] > 0), 'рецепт из сырья: ' + r.id);
        ok(B.MAT_KEYS.includes(r.out), 'результат — материал: ' + r.id);
        ok(r.n > 0, 'сколько даёт: ' + r.id);
        ok(r.hint && r.hint.length > 8, 'подсказка: ' + r.id);
        for (const k in r.cost) ok(B.RES_KEYS.includes(k), 'в рецепте только сырьё: ' + r.id);
      }
    });

    t('материалы даёт только верстак, а не сбор на карте', () => {
      for (const k of B.MAT_KEYS) ok(!B.RES_KEYS.includes(k), 'материал не сырьё: ' + k);
      const nodes = ['wood', 'stone', 'crystal'];
      for (const k of nodes) ok(B.RES_KEYS.includes(k), 'на карте лежит сырьё: ' + k);
    });

    t('полный цикл: сырьё → верстак → дом по блокам', () => {
      let inv = B.gather(B.gather(B.gather(B.emptyInventory(), 'wood', 60), 'stone', 40), 'crystal', 12);
      const home = B.newHome();
      const cost = B.houseCost();

      for (const r of B.RECIPES) {
        while ((inv[r.out] || 0) < cost[r.out]) {
          const c = B.craft(inv, r.id);
          if (!c) break;
          inv = c.inv;
        }
      }
      ok(inv.plank >= cost.plank, 'досок хватает');
      ok(inv.block >= cost.block, 'блоков хватает');
      ok(inv.glass >= cost.glass, 'стекла хватает');

      const all = buildAll(home, inv);
      eq(all.home.parts.length, B.TOTAL_PARTS);
      eq(B.stageInfo(all.home).done, true);
    });
  }

  return { defineTests };
});
