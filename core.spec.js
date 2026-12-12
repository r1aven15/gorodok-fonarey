/**
 * core.spec.js — сами тесты, без привязки к раннеру.
 *
 * Один и тот же набор запускается:
 *   • в Node   → core.test.js  (`node --test core.test.js`)
 *   • в браузере → tests.html  (открыть страницу)
 *
 * Поэтому здесь нет node:test и node:assert — только микро-assert,
 * который бросает Error. Раннер сам решает, как показать результат.
 */
(function (root, factory) {
  const Core = root.LanternCore
    || (typeof module === 'object' && module && module.exports ? require('./core.js') : null);
  const api = factory(Core);
  if (root) root.LanternSpec = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Core) {
  'use strict';

  /* ---------------- микро-assert ---------------- */

  function show(v) {
    if (typeof v === 'string') return "'" + v + "'";
    try { return JSON.stringify(v); } catch (e) { return String(v); }
  }

  function eq(actual, expected, msg) {
    if (actual !== expected) {
      throw new Error((msg ? msg + ': ' : '') + 'ожидалось ' + show(expected) + ', получено ' + show(actual));
    }
  }

  function ok(cond, msg) {
    if (!cond) throw new Error(msg || 'условие не выполнено');
  }

  function diff(a, b, path) {
    if (a === b) return null;
    if (typeof a !== typeof b) return path + ': разные типы (' + typeof a + ' vs ' + typeof b + ')';
    if (a === null || b === null) return path + ': ' + show(a) + ' != ' + show(b);
    if (typeof a !== 'object') return path + ': ' + show(a) + ' != ' + show(b);
    if (Array.isArray(a) !== Array.isArray(b)) return path + ': массив vs объект';
    if (Array.isArray(a)) {
      if (a.length !== b.length) return path + ': длина ' + a.length + ' != ' + b.length;
      for (let i = 0; i < a.length; i++) {
        const d = diff(a[i], b[i], path + '[' + i + ']');
        if (d) return d;
      }
      return null;
    }
    const ka = Object.keys(a).sort(), kb = Object.keys(b).sort();
    if (ka.join() !== kb.join()) return path + ': набор полей ' + ka.join() + ' != ' + kb.join();
    for (const k of ka) {
      const d = diff(a[k], b[k], path + '.' + k);
      if (d) return d;
    }
    return null;
  }

  function deepEq(actual, expected, msg) {
    const d = diff(actual, expected, '$');
    if (d) throw new Error((msg ? msg + ': ' : '') + d);
  }

  /* ---------------- эталон: старая реализация метрик из app.js ---------------- */

  const ref = {
    dayKey(ts) {
      const d = new Date(ts);
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    },
    median(arr) {
      if (!arr.length) return 0;
      const s = arr.slice().sort((a, b) => a - b);
      const mid = Math.floor(s.length / 2);
      return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
    },
    maxStreak(ev) {
      const ds = Array.from(new Set(ev.map(e => ref.dayKey(e.ts)))).sort();
      let best = 0, cur = 0, prev = null;
      ds.forEach(d => {
        const t = new Date(d).getTime();
        cur = prev !== null && Math.round((t - prev) / 86400000) === 1 ? cur + 1 : 1;
        best = Math.max(best, cur);
        prev = t;
      });
      return best;
    },
    weekCompare(ev, now) {
      const W = 7 * 86400000;
      const slice = (from, to) => ev.filter(e => e.ts > from && e.ts <= to);
      const agg = arr => ({
        days: new Set(arr.map(e => ref.dayKey(e.ts))).size,
        sessions: arr.filter(e => e.event === 'session_end').length,
        ms: arr.filter(e => e.event === 'session_end').reduce((s, e) => s + (e.duration_ms || 0), 0),
        wins: arr.filter(e => e.event === 'minigame_result' && e.outcome === 'win').length,
        loses: arr.filter(e => e.event === 'minigame_result' && e.outcome === 'lose').length,
        retries: arr.filter(e => e.event === 'retry').length,
        quitAfterFail: arr.filter(e => e.event === 'quit_after_fail').length,
      });
      return { prev: agg(slice(now - 2 * W, now - W)), cur: agg(slice(now - W, now)) };
    },
    metrics(ev, w, now) {
      const sessions = ev.filter(e => e.event === 'session_end');
      const totalMs = sessions.reduce((s, e) => s + (e.duration_ms || 0), 0);
      const choices = ev.filter(e => e.event === 'choice_made');
      const lat = choices.map(c => c.latency_ms).filter(n => typeof n === 'number' && n > 0);
      const games = ev.filter(e => e.event === 'minigame_result');
      const wins = games.filter(g => g.outcome === 'win').length;
      const waits = choices.filter(c => ['wait', 'leave', 'refuse', 'observe'].includes(c.choice_id)).length;
      const sceneIds = ev.filter(e => e.event === 'scene_enter').map(e => e.content_id);
      return {
        sessions: sessions.length, totalMs,
        days: new Set(ev.map(e => ref.dayKey(e.ts))).size,
        streak: ref.maxStreak(ev),
        choices: choices.length, medLat: ref.median(lat),
        games: games.length, wins, loses: games.length - wins,
        retries: ev.filter(e => e.event === 'retry').length,
        quitAfterFail: ev.filter(e => e.event === 'quit_after_fail').length,
        quiet: ev.filter(e => e.event === 'quiet_corner_enter').length,
        quietAfterFail: ev.filter(e => e.event === 'quiet_corner_enter' && e.after_fail).length,
        waits,
        rituals: ev.filter(e => e.event === 'day_advanced').length,
        variety: new Set(sceneIds).size,
        returns: ev.filter(e => e.event === 'return_after_gap').length,
        day: w.day, coins: w.coins, sparks: w.sparks.length, items: w.house.items.length,
        week: ref.weekCompare(ev, now),
      };
    },
  };

  /* ---------------- генератор событий (детерминированный) ---------------- */

  function makeEvents(n, seed) {
    let s = seed || 1;
    const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const kinds = ['scene_enter', 'choice_made', 'minigame_result', 'reward', 'retry',
      'quit_after_fail', 'quiet_corner_enter', 'day_advanced', 'return_after_gap',
      'session_start', 'session_end'];
    const now = Date.now();
    const out = [];
    for (let i = 0; i < n; i++) {
      const kind = kinds[Math.floor(rnd() * kinds.length)];
      const e = { event: kind, ts: now - Math.floor(rnd() * 30 * 86400000), session_id: 's' + (i % 7) };
      if (kind === 'choice_made') {
        e.choice_id = ['go', 'wait', 'leave', 'refuse', 'observe', 'play'][Math.floor(rnd() * 6)];
        e.latency_ms = Math.floor(rnd() * 12000);
      }
      if (kind === 'minigame_result') e.outcome = ['win', 'lose', 'win'][Math.floor(rnd() * 3)];
      if (kind === 'session_end') e.duration_ms = Math.floor(rnd() * 900000);
      if (kind === 'scene_enter') e.content_id = 'scene_' + Math.floor(rnd() * 9);
      if (kind === 'quiet_corner_enter') e.after_fail = rnd() > 0.5;
      out.push(e);
    }
    return out.sort((a, b) => a.ts - b.ts);
  }

  const world = { day: 4, coins: 17, sparks: ['a', 'b'], house: { items: ['plant'] } };

  function bruteForce(x, z, list) {
    let px = x, pz = z;
    for (const o of list) {
      const dx = px - o.x, dz = pz - o.z;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d < o.r && d > 0.0001) { px = o.x + dx / d * o.r; pz = o.z + dz / d * o.r; }
    }
    return { x: px, z: pz };
  }

  /* ---------------- набор тестов ---------------- */

  function defineTests(t) {
    /* 1. даты */
    t('dayNum: соседние календарные дни отличаются ровно на 1', () => {
      const a = Core.dayNum(new Date(2026, 0, 1, 23, 59).getTime());
      const b = Core.dayNum(new Date(2026, 0, 2, 0, 1).getTime());
      eq(b - a, 1);
    });

    t('dayNum: переход на летнее время не ломает счёт дней', () => {
      const before = Core.dayNum(new Date(2026, 2, 28, 12, 0).getTime());
      const after = Core.dayNum(new Date(2026, 2, 30, 12, 0).getTime());
      eq(after - before, 2);
    });

    t('dayKey: формат YYYY-MM-DD и согласован с dayNum', () => {
      const ts = new Date(2026, 10, 5, 9, 30).getTime();
      eq(Core.dayKey(ts), '2026-11-05');
      eq(Core.dayNum(ts) - Core.dayNum(new Date(2026, 10, 4, 9, 30).getTime()), 1);
    });

    /* 2. медиана */
    t('median: чётное, нечётное, пустое; вход не мутирует', () => {
      const src = [7, 1, 5];
      eq(Core.median(src), 5);
      deepEq(src, [7, 1, 5], 'исходный массив не должен сортироваться');
      eq(Core.median([1, 2, 3, 4]), 3);
      eq(Core.median([]), 0);
    });

    /* 3. серия дней */
    t('maxStreak: пусто → 0, один день → 1, разрыв сбрасывает серию', () => {
      const day = d => new Date(2026, 0, d, 12).getTime();
      eq(Core.maxStreak([]), 0);
      eq(Core.maxStreak([{ ts: day(1) }]), 1);
      eq(Core.maxStreak([{ ts: day(1) }, { ts: day(2) }, { ts: day(3) }]), 3);
      eq(Core.maxStreak([{ ts: day(1) }, { ts: day(3) }, { ts: day(4) }]), 2);
      eq(Core.maxStreak([{ ts: day(1) }, { ts: day(1) + 3600000 }, { ts: day(2) }]), 2);
    });

    /* 4. метрики */
    t('computeMetrics: полное совпадение со старой реализацией на 60 случайных наборах', () => {
      for (let seed = 1; seed <= 60; seed++) {
        const ev = makeEvents(200, seed);
        const now = Date.now();
        deepEq(Core.computeMetrics(ev, world, now), ref.metrics(ev, world, now), 'seed=' + seed);
      }
    });

    t('computeMetrics: границы недельных окон (как в старом weekCompare)', () => {
      const now = 1800000000000;
      const W = 7 * 86400000;
      const ev = [
        { event: 'session_end', ts: now - 2 * W, duration_ms: 1 },
        { event: 'session_end', ts: now - 2 * W + 1, duration_ms: 10 },
        { event: 'session_end', ts: now - W, duration_ms: 100 },
        { event: 'session_end', ts: now, duration_ms: 1000 },
      ];
      const m = Core.computeMetrics(ev, world, now);
      eq(m.week.prev.sessions, 2);
      eq(m.week.prev.ms, 110);
      eq(m.week.cur.sessions, 1);
      eq(m.week.cur.ms, 1000);
      eq(m.sessions, 4);
      eq(m.totalMs, 1111);
    });

    t('computeMetrics: неизвестные события игнорируются, variety считает уникальные сцены', () => {
      const ev = [
        { event: 'scene_enter', ts: Date.now(), content_id: 'garden' },
        { event: 'scene_enter', ts: Date.now(), content_id: 'garden' },
        { event: 'scene_enter', ts: Date.now(), content_id: 'pond' },
        { event: 'something_new', ts: Date.now() },
      ];
      const m = Core.computeMetrics(ev, world);
      eq(m.variety, 2);
      eq(m.games, 0);
      eq(m.sessions, 0);
    });

    /* 5. экономика */
    t('actCoins: первая победа 5, первое поражение 3, повтор 1', () => {
      eq(Core.actCoins(true, true), 5);
      eq(Core.actCoins(true, false), 3);
      eq(Core.actCoins(false, true), 1);
      eq(Core.actCoins(false, false), 1);
    });

    t('streakBonus: растёт на 1 в день и упирается в 5', () => {
      deepEq([0, 1, 2, 3, 6, 99].map(Core.streakBonus), [0, 0, 1, 2, 5, 5]);
    });

    t('catchUpCoins: 1–3 огонька, некорректный ввод не ломает', () => {
      eq(Core.catchUpCoins(1), 1);
      eq(Core.catchUpCoins(2), 2);
      eq(Core.catchUpCoins(5), 3);
      eq(Core.catchUpCoins(0), 1);
      eq(Core.catchUpCoins(-4), 1);
    });

    /* 6. сложность */
    t('nextTier: вверх только на уверенной победе, вниз — после двух неудач', () => {
      eq(Core.nextTier(1, { win: true, confident: true }), 2);
      eq(Core.nextTier(1, { win: true, confident: false }), 1);
      eq(Core.nextTier(3, { win: true, confident: true }), 3, 'потолок 3');
      eq(Core.nextTier(2, { win: false, lossStreak: 1 }), 2, 'одной неудачи мало');
      eq(Core.nextTier(2, { win: false, lossStreak: 2 }), 1);
      eq(Core.nextTier(1, { win: false, lossStreak: 9 }), 1, 'ниже первого уровня не падаем');
    });

    /* 7. pity timer */
    t('rollSpark: pity гарантирует искру и сбрасывается после выпадения', () => {
      const never = () => 0.999;
      const always = () => 0;
      eq(Core.rollSpark(never, 0, Core.SPARK_CHANCE).hit, false);
      eq(Core.rollSpark(never, 0, Core.SPARK_CHANCE).pity, 1);
      eq(Core.rollSpark(never, Core.SPARK_PITY - 1, Core.SPARK_CHANCE).hit, true, 'на последней попытке — гарантия');
      eq(Core.rollSpark(always, 3, Core.SPARK_CHANCE).pity, 0, 'выпало — счётчик обнулился');
      eq(Core.rollSpark(never, 0, 1).hit, true, 'первая искра дня выпадает всегда');
    });

    t('rollSpark: без pity серия пустых попыток ограничена', () => {
      const never = () => 0.999;
      let pity = 0, got = false;
      for (let i = 0; i < Core.SPARK_PITY; i++) {
        const r = Core.rollSpark(never, pity, Core.SPARK_CHANCE);
        pity = r.pity;
        if (r.hit) { got = true; break; }
      }
      eq(got, true);
    });

    /* 8. коллизии */
    t('ObstacleGrid: результат совпадает с полным перебором', () => {
      const list = [
        { x: 0, z: 0, r: 4.6 },
        { x: 20, z: 0, r: 4.4 },
        { x: 0, z: 20, r: 2.0 },
        { x: 5, z: 5, r: 1.0 },
      ];
      const grid = new Core.ObstacleGrid(6).build(list);
      const pts = [[0.5, 0.5], [20.1, 0.2], [3, 3], [30, 30], [-2, 1], [5, 6]];
      for (const [x, z] of pts) {
        const got = grid.resolve(x, z);
        const want = bruteForce(x, z, list);
        ok(Math.abs(got.x - want.x) < 1e-9 && Math.abs(got.z - want.z) < 1e-9,
          'точка (' + x + ',' + z + '): ' + show(got) + ' != ' + show(want));
      }
    });

    t('ObstacleGrid: точка снаружи всех препятствий не сдвигается', () => {
      const grid = new Core.ObstacleGrid(6).build([{ x: 0, z: 0, r: 2 }]);
      const p = grid.resolve(10, 10);
      eq(p.x, 10);
      eq(p.z, 10);
    });

    t('ObstacleGrid: препятствие на стыке ячеек не теряется', () => {
      const grid = new Core.ObstacleGrid(6).build([{ x: 6, z: 6, r: 1 }]);
      const p = grid.resolve(6.2, 6.2);
      const d = Math.sqrt((p.x - 6) * (p.x - 6) + (p.z - 6) * (p.z - 6));
      ok(d >= 1 - 1e-9, 'точка должна быть вытолкнута на радиус, получили ' + d);
    });

    t('ObstacleGrid: 90 построек — в кадре проверяется малая часть', () => {
      const list = [];
      for (let i = 0; i < 90; i++) list.push({ x: (i % 10) * 5 - 20, z: Math.floor(i / 10) * 5 - 20, r: 1.2 });
      const grid = new Core.ObstacleGrid(6).build(list);
      const near = grid.near(0, 0);
      ok(near.length < list.length / 2, 'сетка должна отсекать большинство: ' + near.length);
      ok(near.length > 0, 'но не терять соседей');
    });
  }

  return { defineTests, makeEvents, ref };
});
