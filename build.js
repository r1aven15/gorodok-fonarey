/* Дом и ресурсы: сырьё → материалы на верстаке → блоки дома по одному.
   Ни three.js, ни DOM — только правила, поэтому всё покрыто build.spec.js. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LanternBuild = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------------- сырьё и материалы ---------------- */
  const RES_KEYS = ['wood', 'stone', 'crystal'];
  const MAT_KEYS = ['plank', 'block', 'glass'];
  const ALL_KEYS = RES_KEYS.concat(MAT_KEYS);

  const RES_NAMES = {
    wood: { one: 'дерево', few: 'дерева', many: 'дерева', short: 'дер' },
    stone: { one: 'камень', few: 'камня', many: 'камня', short: 'кам' },
    crystal: { one: 'кристалл', few: 'кристалла', many: 'кристаллов', short: 'кр' },
  };
  const MAT_NAMES = {
    plank: { one: 'доска', few: 'доски', many: 'досок', short: 'доск', acc: 'доску', need: 'Нужна доска' },
    block: { one: 'блок', few: 'блока', many: 'блоков', short: 'блок', acc: 'блок', need: 'Нужен блок' },
    glass: { one: 'стекло', few: 'стекла', many: 'стёкол', short: 'стек', acc: 'стекло', need: 'Нужно стекло' },
  };

  const CAP = 9999;

  function emptyInventory() {
    const inv = {};
    for (const k of ALL_KEYS) inv[k] = 0;
    return inv;
  }

  function normalizeInventory(raw) {
    const inv = emptyInventory();
    if (!raw || typeof raw !== 'object') return inv;
    for (const k of ALL_KEYS) {
      const v = Math.floor(Number(raw[k]) || 0);
      inv[k] = v < 0 ? 0 : Math.min(CAP, v);
    }
    return inv;
  }

  function gather(inv, key, n) {
    const next = normalizeInventory(inv);
    if (!ALL_KEYS.includes(key)) return next;
    const add = Math.max(0, Math.floor(Number(n) || 0));
    next[key] = Math.min(CAP, next[key] + add);
    return next;
  }

  /* ---------------- верстак: сырьё → материалы ---------------- */
  const RECIPES = [
    { id: 'plank', out: 'plank', n: 2, cost: { wood: 3 }, hint: 'Дерево → доски. Из них стены и крыша.' },
    { id: 'block', out: 'block', n: 2, cost: { stone: 3 }, hint: 'Камень → блоки. Из них пол и каркас.' },
    { id: 'glass', out: 'glass', n: 1, cost: { crystal: 2, stone: 1 }, hint: 'Кристалл и камень → стекло. Окна и фонарь.' },
  ];

  function canAfford(inv, cost) {
    const have = normalizeInventory(inv);
    for (const k in cost) if (have[k] < cost[k]) return false;
    return true;
  }

  function missing(inv, cost) {
    const have = normalizeInventory(inv);
    const lack = {};
    for (const k in cost) {
      const need = cost[k] - have[k];
      if (need > 0) lack[k] = need;
    }
    return lack;
  }

  function spend(inv, cost) {
    const next = normalizeInventory(inv);
    if (!canAfford(next, cost)) return null;
    for (const k in cost) next[k] -= cost[k];
    return next;
  }

  function recipe(id) {
    return RECIPES.find(r => r.id === id) || null;
  }

  function craftable(inv, id) {
    const r = recipe(id);
    if (!r) return 0;
    const have = normalizeInventory(inv);
    let times = Infinity;
    for (const k in r.cost) times = Math.min(times, Math.floor(have[k] / r.cost[k]));
    return Number.isFinite(times) ? times : 0;
  }

  function craft(inv, id) {
    const r = recipe(id);
    if (!r) return null;
    const next = spend(inv, r.cost);
    if (!next) return null;
    next[r.out] = Math.min(CAP, next[r.out] + r.n);
    return { inv: next, out: r.out, n: r.n };
  }

  /* ---------------- план дома: блоки по одному ----------------
     Дом не выдаётся готовым: это список блоков, и каждый ставится отдельно.
     Порядок в списке — порядок стройки, поэтому друг видит те же блоки. */
  const GROUPS = [
    { id: 'foundation', name: 'Основание', hint: 'Четыре каменных блока — пол дома.' },
    { id: 'frame', name: 'Каркас', hint: 'Угловые столбы: на них держатся стены.' },
    { id: 'walls', name: 'Стены', hint: 'Доски по кругу, с проёмом под дверь и окна.' },
    { id: 'roof', name: 'Крыша', hint: 'Два ската из досок.' },
    { id: 'windows', name: 'Окна', hint: 'Стёкла в проёмы — вечером светятся.' },
    { id: 'door', name: 'Дверь', hint: 'Последняя доска в проёме.' },
    { id: 'lantern', name: 'Фонарь', hint: 'Столб и стекло у крыльца.' },
    { id: 'garden', name: 'Садик', hint: 'Три доски забора перед домом.' },
  ];

  const PARTS = (function plan() {
    const list = [];
    const add = (group, kind, x, y, z, w, h, d, rx) => {
      list.push({ i: list.length, group, kind, x, y, z, w, h, d, rx: rx || 0 });
    };

    /* пол: 2×2 каменных блока */
    for (const ix of [-1, 1]) for (const iz of [-1, 1]) add('foundation', 'block', ix * 0.9, 0.15, iz * 0.9, 1.8, 0.3, 1.8);

    /* углы */
    for (const ix of [-1, 1]) for (const iz of [-1, 1]) add('frame', 'block', ix * 1.7, 1.3, iz * 1.7, 0.4, 2.6, 0.4);

    /* стены: спереди проём под дверь, по бокам — под окна */
    for (const x of [-1.15, 1.15]) add('walls', 'plank', x, 1.3, 1.7, 1.15, 2.2, 0.18);
    for (const x of [-1.15, 0, 1.15]) add('walls', 'plank', x, 1.3, -1.7, 1.15, 2.2, 0.18);
    for (const z of [-1.15, 1.15]) {
      add('walls', 'plank', -1.7, 1.3, z, 0.18, 2.2, 1.15);
      add('walls', 'plank', 1.7, 1.3, z, 0.18, 2.2, 1.15);
    }

    /* крыша: два ската по три доски, сходятся на коньке */
    for (const x of [-1.2, 0, 1.2]) {
      add('roof', 'plank', x, 3.15, -1.1, 1.25, 0.16, 2.46, 0.464);
      add('roof', 'plank', x, 3.15, 1.1, 1.25, 0.16, 2.46, -0.464);
    }

    /* окна в боковых проёмах */
    for (const x of [-1.78, 1.78]) add('windows', 'glass', x, 1.5, 0, 0.12, 0.9, 0.95);

    /* дверь */
    add('door', 'plank', 0, 1.15, 1.72, 0.9, 2.3, 0.16);

    /* фонарь у крыльца */
    add('lantern', 'block', 2.45, 1.2, 1.9, 0.16, 2.4, 0.16);
    add('lantern', 'glass', 2.45, 2.55, 1.9, 0.34, 0.42, 0.34);

    /* забор перед домом */
    for (const x of [-1.0, 0, 1.0]) add('garden', 'plank', x, 0.3, 2.55, 1.0, 0.6, 0.1);

    return list;
  })();

  const TOTAL_PARTS = PARTS.length;

  function groupParts(id) {
    return PARTS.filter(p => p.group === id);
  }

  function num(v, fallback) {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function newHome() {
    return { x: 0, z: 0, r: 0, color: '#c98b5e', parts: [], stage: 0 };
  }

  function normalizeHome(raw) {
    const home = newHome();
    if (!raw || typeof raw !== 'object') return home;
    home.x = num(raw.x, 0);
    home.z = num(raw.z, 0);
    home.r = num(raw.r, 0);
    if (typeof raw.color === 'string' && raw.color) home.color = raw.color;
    if (Array.isArray(raw.parts)) {
      const seen = new Set();
      for (const v of raw.parts) {
        const i = Math.floor(Number(v));
        if (Number.isFinite(i) && i >= 0 && i < TOTAL_PARTS && !seen.has(i)) seen.add(i);
      }
      home.parts = Array.from(seen).sort((a, b) => a - b);
    } else if (num(raw.stage, 0) > 0) {
      /* старое сохранение: был только номер этапа — считаем, что блоки этих групп стоят */
      const upto = Math.min(GROUPS.length, Math.floor(num(raw.stage, 0)));
      const keep = new Set();
      for (const g of GROUPS.slice(0, upto)) for (const p of groupParts(g.id)) keep.add(p.i);
      home.parts = Array.from(keep).sort((a, b) => a - b);
    }
    home.stage = homeStage(home);
    return home;
  }

  function progress(home) {
    const h = home && Array.isArray(home.parts) ? home : newHome();
    return { placed: h.parts.length, total: TOTAL_PARTS };
  }

  /* сколько групп закрыто полностью */
  function homeStage(home) {
    const h = home && Array.isArray(home.parts) ? home : { parts: [] };
    const have = new Set(h.parts);
    let stage = 0;
    for (const g of GROUPS) {
      if (groupParts(g.id).every(p => have.has(p.i))) stage += 1;
      else break;
    }
    return stage;
  }

  /* следующий блок, который ставят: самый первый ещё не поставленный */
  function nextPart(home) {
    const h = home && Array.isArray(home.parts) ? home : { parts: [] };
    const have = new Set(h.parts);
    for (const p of PARTS) if (!have.has(p.i)) return p;
    return null;
  }

  function nextGroup(home) {
    const part = nextPart(home);
    if (!part) return null;
    return GROUPS.find(g => g.id === part.group) || null;
  }

  function kindName(kind) {
    return MAT_NAMES[kind] || { one: kind, few: kind, many: kind, short: kind, acc: kind, need: 'Нужно: ' + kind };
  }

  /* поставить один блок: нужен ровно один материал этого вида */
  function placePart(home, inv) {
    const h = normalizeHome(home);
    const part = nextPart(h);
    if (!part) return null;
    const bag = normalizeInventory(inv);
    if (bag[part.kind] < 1) return null;
    bag[part.kind] -= 1;
    const next = normalizeHome(h);
    next.parts = h.parts.concat([part.i]);
    next.stage = homeStage(next);
    return { home: next, inv: bag, part, stage: next.stage, group: part.group };
  }

  /* сколько материалов уйдёт на весь дом (для подсказки «чего не хватает») */
  function houseCost() {
    const cost = {};
    for (const p of PARTS) cost[p.kind] = (cost[p.kind] || 0) + 1;
    return cost;
  }

  /* чего не хватает, чтобы достроить дом до конца */
  function planFor(home, inv) {
    const h = normalizeHome(home);
    const bag = normalizeInventory(inv);
    const have = new Set(h.parts);
    const need = {};
    for (const p of PARTS) if (!have.has(p.i)) need[p.kind] = (need[p.kind] || 0) + 1;
    const lack = {};
    for (const k in need) {
      const d = need[k] - bag[k];
      if (d > 0) lack[k] = d;
    }
    return { need, lack, done: h.parts.length >= TOTAL_PARTS };
  }

  function plural(n, forms) {
    const a = Math.abs(n) % 100, b = a % 10;
    if (a > 10 && a < 20) return forms.many;
    if (b === 1) return forms.one;
    if (b >= 2 && b <= 4) return forms.few;
    return forms.many;
  }

  function textOf(bag, names) {
    if (!bag || typeof bag !== 'object') return '';
    const parts = [];
    for (const k of Object.keys(bag)) {
      if (!bag[k]) continue;
      const nm = names[k] || { one: k, few: k, many: k, short: k };
      parts.push(bag[k] + ' ' + plural(bag[k], nm));
    }
    return parts.join(' · ');
  }

  function costText(cost) {
    const t = textOf(cost, MAT_NAMES);
    return t || 'ничего';
  }

  function inventoryText(inv) {
    const bag = normalizeInventory(inv);
    const res = textOf({ wood: bag.wood, stone: bag.stone, crystal: bag.crystal }, RES_NAMES);
    const mat = textOf({ plank: bag.plank, block: bag.block, glass: bag.glass }, MAT_NAMES);
    if (!res && !mat) return 'пусто';
    return [res, mat].filter(Boolean).join(' · ');
  }

  function shortText(inv) {
    const bag = normalizeInventory(inv);
    return {
      wood: bag.wood + ' дер', stone: bag.stone + ' кам', crystal: bag.crystal + ' кр',
      plank: bag.plank + ' доск', block: bag.block + ' блок', glass: bag.glass + ' стек',
    };
  }

  function stageInfo(home) {
    const h = normalizeHome(home);
    const have = new Set(h.parts);
    const stage = homeStage(h);
    const next = nextGroup(h);
    const done = h.parts.length >= TOTAL_PARTS;
    return {
      stage, total: GROUPS.length, done,
      name: done ? 'Дом построен' : (next ? next.name : 'Дом построен'),
      hint: done ? 'Всё на месте. Приходи вечером — фонарь горит.' : (next ? next.hint : ''),
      next,
      part: nextPart(h),
      placed: h.parts.length,
      parts: TOTAL_PARTS,
      have,
      groupProgress: GROUPS.map(g => {
        const all = groupParts(g.id);
        const got = all.filter(p => have.has(p.i)).length;
        return { id: g.id, name: g.name, got, all: all.length, done: got === all.length };
      }),
    };
  }

  return {
    RES_KEYS, MAT_KEYS, ALL_KEYS, RES_NAMES, MAT_NAMES, CAP,
    emptyInventory, normalizeInventory, gather, canAfford, missing, spend,
    RECIPES, recipe, craftable, craft,
    GROUPS, PARTS, TOTAL_PARTS, groupParts, newHome, normalizeHome,
    progress, homeStage, nextPart, nextGroup, placePart,
    houseCost, planFor, costText, inventoryText, shortText, kindName,
    stageInfo, plural,
  };
});
