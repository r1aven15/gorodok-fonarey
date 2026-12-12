/**
 * core.js — чистое ядро «Городка Фонарей».
 *
 * Здесь только функции без DOM и без three.js: аналитика событий, экономика,
 * кривая сложности, коллизии. Файл грузится и в браузере (window.LanternCore),
 * и в Node (module.exports) — поэтому его можно покрыть тестами без jsdom.
 */
(function (root, factory) {
  const api = factory();
  if (root) root.LanternCore = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MS_PER_DAY = 86400000;
  // «Пассивные» выборы: ребёнок не действовал сразу, а наблюдал или уходил.
  const WAIT_CHOICES = new Set(['wait', 'leave', 'refuse', 'observe']);

  /* ---------------- даты ---------------- */

  /**
   * Номер календарного дня (локального) как целое число.
   * Date.UTC(...) от локальных Y/M/D всегда даёт кратное 86400000,
   * поэтому разница двух номеров — это ровно число дней, без сюрпризов с DST.
   */
  function dayNum(ts) {
    const d = new Date(ts);
    const t = d.getTime();
    if (!Number.isFinite(t)) return NaN;
    return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / MS_PER_DAY);
  }

  /** 'YYYY-MM-DD' — совместимость со старым форматом ключа. */
  function dayKey(ts) {
    const d = new Date(ts);
    if (!Number.isFinite(d.getTime())) return '';
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  /* ---------------- математика ---------------- */

  /** Медиана без мутации входа: копируем перед sort. */
  function median(arr) {
    const n = arr.length;
    if (!n) return 0;
    const s = arr.slice().sort((a, b) => a - b);
    const mid = n >> 1;
    return n % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
  }

  /** Самая длинная серия подряд идущих дней по множеству номеров дней. */
  function streakFromDays(days) {
    if (!days.size) return 0;
    const list = Array.from(days).sort((a, b) => a - b);
    let best = 1, cur = 1;
    for (let i = 1; i < list.length; i++) {
      cur = list[i] - list[i - 1] === 1 ? cur + 1 : 1;
      if (cur > best) best = cur;
    }
    return best;
  }

  /** Серия дней по сырому списку событий (публичный API, используется в отчётах). */
  function maxStreak(events) {
    const days = new Set();
    for (let i = 0; i < events.length; i++) {
      const n = dayNum(events[i].ts);
      if (Number.isFinite(n)) days.add(n);
    }
    return streakFromDays(days);
  }

  /* ---------------- аналитика ---------------- */

  function emptyWeek() {
    return { days: new Set(), sessions: 0, ms: 0, wins: 0, loses: 0, retries: 0, quitAfterFail: 0 };
  }

  function closeWeek(b) {
    return {
      days: b.days.size,
      sessions: b.sessions,
      ms: b.ms,
      wins: b.wins,
      loses: b.loses,
      retries: b.retries,
      quitAfterFail: b.quitAfterFail,
    };
  }

  /**
   * Все метрики кабинета за ОДИН проход по событиям.
   *
   * Старая версия делала ~15 filter() по всему массиву плюс два прогона
   * weekCompare (по 7 filter каждый) — итого ~30 проходов и ~30 созданных
   * массивов на каждый рендер кабинета. Здесь один проход и ноль промежуточных
   * массивов: только счётчики, Set'ы и список латентностей.
   */
  function computeMetrics(events, world, now) {
    const at = now || Date.now();
    const W = 7 * MS_PER_DAY;
    const curFrom = at - W;
    const prevFrom = at - 2 * W;

    let sessions = 0, totalMs = 0;
    let choices = 0, games = 0, wins = 0;
    let retries = 0, quitAfterFail = 0;
    let quiet = 0, quietAfterFail = 0;
    let waits = 0, rituals = 0, returns = 0;

    const lat = [];
    const days = new Set();
    const scenes = new Set();
    const cur = emptyWeek();
    const prev = emptyWeek();

    for (let i = 0; i < events.length; i++) {
      const e = events[i];
      const ts = e.ts;
      const dn = dayNum(ts);
      const hasDay = Number.isFinite(dn);
      if (hasDay) days.add(dn);

      // Окно недели определяем один раз на событие, а не 14 раз, как раньше.
      let bucket = null;
      if (ts > prevFrom) {
        bucket = ts > curFrom ? cur : prev;
        if (hasDay) bucket.days.add(dn);
      }

      switch (e.event) {
        case 'session_end': {
          const d = e.duration_ms || 0;
          sessions++;
          totalMs += d;
          if (bucket) { bucket.sessions++; bucket.ms += d; }
          break;
        }
        case 'choice_made': {
          choices++;
          const l = e.latency_ms;
          if (typeof l === 'number' && l > 0) lat.push(l);
          if (WAIT_CHOICES.has(e.choice_id)) waits++;
          break;
        }
        case 'minigame_result': {
          games++;
          if (e.outcome === 'win') {
            wins++;
            if (bucket) bucket.wins++;
          } else if (e.outcome === 'lose') {
            if (bucket) bucket.loses++;
          }
          break;
        }
        case 'retry':
          retries++;
          if (bucket) bucket.retries++;
          break;
        case 'quit_after_fail':
          quitAfterFail++;
          if (bucket) bucket.quitAfterFail++;
          break;
        case 'quiet_corner_enter':
          quiet++;
          if (e.after_fail) quietAfterFail++;
          break;
        case 'day_advanced':
          rituals++;
          break;
        case 'scene_enter':
          scenes.add(e.content_id);
          break;
        case 'return_after_gap':
          returns++;
          break;
      }
    }

    return {
      sessions,
      totalMs,
      days: days.size,
      streak: streakFromDays(days),
      choices,
      medLat: median(lat),
      games,
      wins,
      loses: games - wins,
      retries,
      quitAfterFail,
      quiet,
      quietAfterFail,
      waits,
      rituals,
      variety: scenes.size,
      returns,
      day: world.day,
      coins: world.coins,
      sparks: world.sparks.length,
      items: world.house.items.length,
      week: { prev: closeWeek(prev), cur: closeWeek(cur) },
    };
  }

  /* ---------------- экономика ---------------- */

  const ACT_REWARD = { firstWin: 5, firstLose: 3, repeat: 1 };

  /** Награда за сцену: за первое прохождение дня — больше, за повтор — 1. */
  function actCoins(first, win) {
    if (first) return win ? ACT_REWARD.firstWin : ACT_REWARD.firstLose;
    return ACT_REWARD.repeat;
  }

  /** Бонус за серию дней: день 1 — 0, день 2 — 1, ... потолок 5. */
  function streakBonus(streak) {
    return Math.min(5, Math.max(0, (streak | 0) - 1));
  }

  /** Сколько огоньков накапает за отсутствие: 1–3, как раньше. */
  function catchUpCoins(daysAway) {
    const d = Math.max(1, Math.min(7, daysAway | 0));
    return Math.min(3, d);
  }

  /* ---------------- сложность и награды ---------------- */

  /**
   * Кривая сложности. Вверх — только на уверенной победе (перевыполнил цель),
   * вниз — после двух неудач подряд, чтобы ребёнок не застрял на неподъёмном
   * уровне и не бросил игру. Старое поведение «только вверх» сохранено для win.
   */
  function nextTier(tier, opts) {
    const o = opts || {};
    const max = o.max || 3;
    if (o.win) return o.confident && tier < max ? tier + 1 : tier;
    return (o.lossStreak || 0) >= 2 && tier > 1 ? tier - 1 : tier;
  }

  const SPARK_CHANCE = 0.25;
  const SPARK_PITY = 6; // после стольких пустых попыток искра выпадает гарантированно

  /**
   * Ролл искры с «pity timer»: без него при шансе 25% реальны серии из
   * 10+ пустых сцен, и награда ощущается сломанной.
   * rng — функция, возвращающая [0,1); передаётся в тестах.
   */
  function rollSpark(rng, pity, chance) {
    const p = pity || 0;
    const c = p + 1 >= SPARK_PITY ? 1 : (typeof chance === 'number' ? chance : SPARK_CHANCE);
    const hit = rng() < c;
    return { hit, pity: hit ? 0 : p + 1 };
  }

  /* ---------------- коллизии ---------------- */

  const GRID_SHIFT = 512;   // мир маленький, хватает с запасом
  const GRID_SPAN = 1024;

  function cellKey(gx, gz) {
    return (gx + GRID_SHIFT) * GRID_SPAN + (gz + GRID_SHIFT);
  }

  /**
   * Пространственная сетка для препятствий.
   *
   * Было: каждый кадр собирался массив из ~110 объектов через spread + map
   * (3 аллокации на препятствие, ~20k аллокаций в секунду) и по всем 110
   * считался Math.hypot. Стало: сетка строится один раз при изменении мира,
   * а в кадре проверяются только 9 соседних ячеек — обычно 0–2 препятствия.
   */
  class ObstacleGrid {
    constructor(cell) {
      this.cell = cell || 6;
      this.cells = new Map();
      this.count = 0;
      this._buf = [];   // переиспользуемый буфер кандидатов: ноль аллокаций в кадре
      this._stamp = 0;  // метка прохода, чтобы не проверять одно препятствие дважды
      this._res = { x: 0, z: 0 };
    }

    build(list) {
      this.cells.clear();
      this.count = list.length;
      const cell = this.cell;
      for (let i = 0; i < list.length; i++) {
        const o = list[i];
        const r = o.r;
        const x0 = Math.floor((o.x - r) / cell), x1 = Math.floor((o.x + r) / cell);
        const z0 = Math.floor((o.z - r) / cell), z1 = Math.floor((o.z + r) / cell);
        for (let gx = x0; gx <= x1; gx++) {
          for (let gz = z0; gz <= z1; gz++) {
            const k = cellKey(gx, gz);
            let arr = this.cells.get(k);
            if (!arr) { arr = []; this.cells.set(k, arr); }
            arr.push(o);
          }
        }
      }
      return this;
    }

    /** Кандидаты в радиусе 3×3 ячеек вокруг точки. Переиспользует буфер. */
    near(x, z, out) {
      const res = out || this._buf;
      res.length = 0;
      const stamp = ++this._stamp;
      const gx = Math.floor(x / this.cell), gz = Math.floor(z / this.cell);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          const arr = this.cells.get(cellKey(gx + dx, gz + dz));
          if (!arr) continue;
          for (let i = 0; i < arr.length; i++) {
            const o = arr[i];
            if (o.__s === stamp) continue; // препятствие лежит в нескольких ячейках
            o.__s = stamp;
            res.push(o);
          }
        }
      }
      return res;
    }

    /** Выталкивает точку из препятствий. Возвращает {x, z}. */
    resolve(x, z, out) {
      const list = this.near(x, z);
      let px = x, pz = z;
      for (let i = 0; i < list.length; i++) {
        const o = list[i];
        const dx = px - o.x, dz = pz - o.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < o.r * o.r && d2 > 1e-8) {
          const d = Math.sqrt(d2);
          px = o.x + dx / d * o.r;
          pz = o.z + dz / d * o.r;
        }
      }
      const res = out || this._res;
      res.x = px;
      res.z = pz;
      return res;
    }
  }

  return {
    MS_PER_DAY,
    dayNum,
    dayKey,
    median,
    maxStreak,
    streakFromDays,
    computeMetrics,
    actCoins,
    streakBonus,
    catchUpCoins,
    nextTier,
    rollSpark,
    ObstacleGrid,
    SPARK_CHANCE,
    SPARK_PITY,
    ACT_REWARD,
  };
});
