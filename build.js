/**
 * build.js — ресурсы и свой дом.
 *
 * Правило игры: дом не выдаётся готовым. Сначала дерево, камень и кристаллы,
 * потом стройка по этапам. Каждый этап — видимая часть дома, а не абстрактный
 * счётчик. Логика чистая: ни three.js, ни DOM, поэтому проверяется в Node.
 */
(function (root, factory) {
  const api = factory();
  if (root) root.LanternBuild = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const RESOURCES = {
    wood:    { name: 'Дерево',    short: 'дер', icon: 'wood',    cap: 99 },
    stone:   { name: 'Камень',    short: 'кам', icon: 'stone',   cap: 99 },
    crystal: { name: 'Кристалл',  short: 'кр',  icon: 'crystal', cap: 99 },
  };
  const RES_KEYS = Object.keys(RESOURCES);

  /* Этапы идут строго по порядку: крышу не поставить на пустое место. */
  const STAGES = [
    {
      id: 'camp', name: 'Шалаш', cost: { wood: 4 },
      hint: 'Связать ветки — уже можно переждать ночь.',
    },
    {
      id: 'walls', name: 'Стены', cost: { wood: 6, stone: 3 },
      hint: 'Обложить шалаш брёвнами и камнем.',
    },
    {
      id: 'roof', name: 'Крыша', cost: { wood: 5, stone: 4 },
      hint: 'Крыша, чтобы не капало.',
    },
    {
      id: 'windows', name: 'Окна и дверь', cost: { wood: 3, crystal: 2 },
      hint: 'Свет внутри — уже почти настоящий дом.',
    },
    {
      id: 'lantern', name: 'Фонарь у крыльца', cost: { stone: 2, crystal: 2 },
      hint: 'Чтобы тебя видели издалека.',
    },
    {
      id: 'garden', name: 'Садик', cost: { wood: 2, crystal: 1 },
      hint: 'Цветы у дома. Просто красиво.',
    },
  ];

  function emptyInventory() {
    const inv = {};
    for (const k of RES_KEYS) inv[k] = 0;
    return inv;
  }

  function normalizeInventory(inv) {
    const out = emptyInventory();
    if (!inv || typeof inv !== 'object') return out;
    for (const k of RES_KEYS) {
      const v = Math.floor(Number(inv[k]));
      out[k] = Number.isFinite(v) && v > 0 ? Math.min(v, RESOURCES[k].cap) : 0;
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

  function newHome() {
    return { x: 0, z: 0, r: 0, stage: 0, color: 'green' };
  }

  function nextStage(home) {
    const s = STAGES[(home && home.stage) || 0];
    return s || null;
  }

  /* Строим следующий этап. Возвращает { home, inv } или null. */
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
    return Object.keys(cost).map(k => cost[k] + ' ' + RESOURCES[k].short).join(' + ');
  }

  function inventoryText(inv) {
    return RES_KEYS.map(k => RESOURCES[k].name + ': ' + (inv[k] || 0)).join(' · ');
  }

  return {
    RESOURCES,
    RES_KEYS,
    STAGES,
    emptyInventory,
    normalizeInventory,
    gather,
    canAfford,
    missing,
    spend,
    newHome,
    nextStage,
    build,
    stageInfo,
    costText,
    inventoryText,
  };
});
