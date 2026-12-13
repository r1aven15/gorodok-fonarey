/**
 * build.js — ресурсы, материалы и свой дом.
 *
 * Правило игры: дом не выдаётся готовым и не ставится одним нажатием.
 * Сначала сырьё (дерево, камень, кристаллы), потом материалы на верстаке
 * (доски, блоки, стекло), и только из них — стройка по этапам.
 * Логика чистая: ни three.js, ни DOM, поэтому проверяется в Node.
 */
(function (root, factory) {
  const api = factory();
  if (root) root.LanternBuild = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const RESOURCES = {
    wood:    { name: 'Дерево',   short: 'дер',  icon: 'wood',    cap: 99 },
    stone:   { name: 'Камень',   short: 'кам',  icon: 'stone',   cap: 99 },
    crystal: { name: 'Кристалл', short: 'кр',   icon: 'crystal', cap: 99 },
  };
  const RES_KEYS = Object.keys(RESOURCES);

  const MATERIALS = {
    plank: { name: 'Доска',         short: 'доск', cap: 99 },
    block: { name: 'Каменный блок', short: 'блок', cap: 99 },
    glass: { name: 'Стекло',        short: 'стек', cap: 99 },
  };
  const MAT_KEYS = Object.keys(MATERIALS);

  const ALL = Object.assign({}, RESOURCES, MATERIALS);
  const ALL_KEYS = RES_KEYS.concat(MAT_KEYS);

  /* Верстак: сырьё превращается в материалы. */
  const RECIPES = [
    {
      id: 'plank', name: 'Натесать досок', out: { plank: 2 }, cost: { wood: 3 },
      hint: 'Три бревна — две ровные доски.',
    },
    {
      id: 'block', name: 'Натесать блоков', out: { block: 2 }, cost: { stone: 3 },
      hint: 'Из трёх камней — два блока для стен.',
    },
    {
      id: 'glass', name: 'Выплавить стекло', out: { glass: 1 }, cost: { crystal: 2, stone: 1 },
      hint: 'Кристалл и камень дают светлое стекло.',
    },
  ];

  /* Этапы идут строго по порядку: крышу не поставить на пустое место. */
  const STAGES = [
    {
      id: 'camp', name: 'Шалаш', cost: { plank: 2 },
      hint: 'Связать доски — уже можно переждать ночь.',
    },
    {
      id: 'walls', name: 'Стены', cost: { plank: 5, block: 2 },
      hint: 'Доски и блоки: стены держат ветер.',
    },
    {
      id: 'roof', name: 'Крыша', cost: { plank: 4, block: 3 },
      hint: 'Крыша, чтобы не капало.',
    },
    {
      id: 'windows', name: 'Окна и дверь', cost: { plank: 2, glass: 2 },
      hint: 'Свет внутри — уже почти настоящий дом.',
    },
    {
      id: 'lantern', name: 'Фонарь у крыльца', cost: { block: 1, glass: 1 },
      hint: 'Чтобы тебя видели издалека.',
    },
    {
      id: 'garden', name: 'Садик', cost: { plank: 1, glass: 1 },
      hint: 'Цветы у дома. Просто красиво.',
    },
  ];

  function emptyInventory() {
    const inv = {};
    for (const k of ALL_KEYS) inv[k] = 0;
    return inv;
  }

  function normalizeInventory(inv) {
    const out = emptyInventory();
    if (!inv || typeof inv !== 'object') return out;
    for (const k of ALL_KEYS) {
      const v = Math.floor(Number(inv[k]));
      out[k] = Number.isFinite(v) && v > 0 ? Math.min(v, ALL[k].cap) : 0;
    }
    return out;
  }

  function gather(inv, kind, amount) {
    if (!RESOURCES[kind]) return 0;
    const add = Math.max(0, Math.floor(Number(amount) || 0));
    const before = inv[kind] || 0;
    inv[kind] = Math.min(RESOURCES[kind].cap, before + add);
    return inv[kind] - before;
  }

  function canAfford(inv, cost) {
    if (!cost) return true;
    for (const k of Object.keys(cost)) {
      if ((inv[k] || 0) < cost[k]) return false;
    }
    return true;
  }

  function missing(inv, cost) {
    const out = {};
    for (const k of Object.keys(cost || {})) {
      const lack = cost[k] - (inv[k] || 0);
      if (lack > 0) out[k] = lack;
    }
    return out;
  }

  /* Возвращает новый инвентарь или null, если не хватает. Исходный не меняется. */
  function spend(inv, cost) {
    if (!canAfford(inv, cost)) return null;
    const out = normalizeInventory(inv);
    for (const k of Object.keys(cost)) out[k] -= cost[k];
    return out;
  }

  /* Верстак: тратит сырьё, добавляет материалы. Возвращает { inv, made } или null. */
  function craft(inv, recipeId) {
    const recipe = RECIPES.find(r => r.id === recipeId);
    if (!recipe) return null;
    const left = spend(inv, recipe.cost);
    if (!left) return null;
    for (const k of Object.keys(recipe.out)) {
      left[k] = Math.min(ALL[k].cap, (left[k] || 0) + recipe.out[k]);
    }
    return { inv: left, made: recipe };
  }

  /* Сколько раз рецепт ещё влезает в инвентарь. */
  function craftable(inv, recipeId) {
    const recipe = RECIPES.find(r => r.id === recipeId);
    if (!recipe) return 0;
    let n = Infinity;
    for (const k of Object.keys(recipe.cost)) {
      n = Math.min(n, Math.floor((inv[k] || 0) / recipe.cost[k]));
    }
    return n === Infinity ? 0 : Math.max(0, n);
  }

  /* Чего не хватает для материалов под все оставшиеся этапы. */
  function planFor(home, inv) {
    const have = normalizeInventory(inv);
    const need = {};
    for (let i = (home && home.stage) || 0; i < STAGES.length; i++) {
      const cost = STAGES[i].cost;
      for (const k of Object.keys(cost)) need[k] = (need[k] || 0) + cost[k];
    }
    const lack = {};
    for (const k of Object.keys(need)) {
      const d = need[k] - have[k];
      if (d > 0) lack[k] = d;
    }
    return lack;
  }

  function newHome() {
    return { x: 0, z: 0, r: 0, stage: 0, color: 'green' };
  }

  function nextStage(home) {
    const s = STAGES[(home && home.stage) || 0];
    return s || null;
  }

  /* Строим следующий этап. Возвращает { home, inv, built } или null. */
  function build(home, inv) {
    const stage = nextStage(home);
    if (!stage) return null;
    const left = spend(inv, stage.cost);
    if (!left) return null;
    return {
      home: Object.assign({}, home, { stage: (home.stage || 0) + 1 }),
      inv: left,
      built: stage,
    };
  }

  function stageInfo(home) {
    const idx = (home && home.stage) || 0;
    const next = STAGES[idx] || null;
    return {
      stage: idx,
      total: STAGES.length,
      done: idx >= STAGES.length,
      name: idx > 0 ? STAGES[idx - 1].name : 'Пустое место',
      next,
    };
  }

  function costText(cost) {
    if (!cost) return '';
    return Object.keys(cost).map(k => cost[k] + ' ' + ALL[k].short).join(' + ');
  }

  function inventoryText(inv) {
    return ALL_KEYS.filter(k => (inv[k] || 0) > 0)
      .map(k => ALL[k].name + ': ' + inv[k]).join(' · ') || 'пусто';
  }

  return {
    RESOURCES,
    RES_KEYS,
    MATERIALS,
    MAT_KEYS,
    ALL,
    ALL_KEYS,
    RECIPES,
    STAGES,
    emptyInventory,
    normalizeInventory,
    gather,
    canAfford,
    missing,
    spend,
    craft,
    craftable,
    planFor,
    newHome,
    nextStage,
    build,
    stageInfo,
    costText,
    inventoryText,
  };
});
