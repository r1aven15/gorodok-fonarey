/**
 * spawnpoint.spec.js — тесты детерминированного компилятора и headless-плейтеста.
 * Один набор для Node (`node --test spawnpoint/spawnpoint.test.js`) и браузера (tests.html).
 */
(function (root, factory) {
  const S = root.LanternSpawnPoint
    || (typeof module === 'object' && module && module.exports ? require('./compiler.js') : null);
  const blueprint = root.LanternBlueprint
    || (typeof module === 'object' && module && module.exports
      ? require('./blueprints/gorodok.pack.json') : null);
  const api = factory(S, blueprint);
  if (root) root.LanternSpawnPointSpec = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (S, BLUEPRINT) {
  'use strict';

  function eq(actual, expected, msg) {
    if (actual !== expected) {
      throw new Error((msg ? msg + ': ' : '') + 'ожидалось ' + JSON.stringify(expected)
        + ', получено ' + JSON.stringify(actual));
    }
  }

  function ok(cond, msg) {
    if (!cond) throw new Error(msg || 'условие не выполнено');
  }

  function clone(v) {
    return JSON.parse(JSON.stringify(v));
  }

  function base() {
    return clone(BLUEPRINT);
  }

  function defineTests(t) {
    t('blueprint: пример компилируется без ошибок', () => {
      const { pack, report } = S.compile(base());
      ok(pack, report.errors.join(','));
      eq(report.ok, true, JSON.stringify(report));
      eq(report.stats.tasks, 4);
      eq(report.stats.patrols, 3);
      ok(report.stats.build_items > 20);
      eq(report.log_coverage.missing.length, 0);
      eq(report.log_coverage.source, 'blueprint');
    });

    t('детерминизм: одинаковый blueprint даёт одинаковый пак и отчёт', () => {
      const a = S.compile(base());
      const b = S.compile(base());
      eq(JSON.stringify(a.pack), JSON.stringify(b.pack));
      eq(JSON.stringify(a.report), JSON.stringify(b.report));
    });

    t('коллизии: дерево на доме ловится', () => {
      const bp = base();
      bp.components.push({ id: 'bad_tree', kind: 'tree', at: [14, 14] });
      const { report } = S.compile(bp);
      eq(report.ok, false);
      ok(report.collisions.length >= 1, 'коллизий: ' + report.collisions.length);
      const hit = report.collisions[0];
      ok(hit.a === 'house' || hit.b === 'house', JSON.stringify(hit));
    });

    t('границы: постройка за build_radius ловится', () => {
      const bp = base();
      bp.components.push({ id: 'far_tree', kind: 'tree', at: [58, 0] });
      const { report } = S.compile(bp);
      eq(report.ok, false);
      ok(report.out_of_bounds.some(x => x.id === 'far_tree'), JSON.stringify(report.out_of_bounds));
    });

    t('достижимость: задание внутри дома недостижимо', () => {
      const bp = base();
      bp.tasks.push({
        id: 'inside_house', kind: 'search', target: 'house',
        timeout_sec: 60, interact_radius: 1.5, reward: { coins: 1 },
      });
      const { report } = S.compile(bp);
      eq(report.ok, false);
      ok(report.unreachable_tasks.some(x => x.id === 'inside_house'), JSON.stringify(report.unreachable_tasks));
      eq(report.unreachable_tasks[0].reason, 'no_walkable_path');
    });

    t('достижимость: задание за границей мира ловится отдельно', () => {
      const bp = base();
      bp.tasks.push({
        id: 'outside', kind: 'search', target: [70, 0],
        timeout_sec: 60, reward: { coins: 1 },
      });
      const { report } = S.compile(bp);
      ok(report.unreachable_tasks.some(x => x.id === 'outside' && x.reason === 'target_out_of_bounds'));
    });

    t('журнал: пропущенный тип события виден в отчёте', () => {
      const bp = base();
      delete bp.log_map.idle_timeout;
      const { report } = S.compile(bp);
      eq(report.ok, false);
      ok(report.log_coverage.missing_actions.indexOf('idle_timeout') >= 0);
      ok(report.log_coverage.missing.indexOf('idle_timeout') >= 0);
    });

    t('журнал: неизвестный тип события отклоняется', () => {
      const bp = base();
      bp.log_map.task_abandon = 'diagnosis';
      const { report } = S.compile(bp);
      eq(report.ok, false);
      ok(report.log_coverage.invalid.indexOf('diagnosis') >= 0);
    });

    t('схема: неизвестный компонент — ошибка, а не молчаливый пропуск', () => {
      const bp = base();
      bp.components.push({ id: 'ufo', kind: 'spaceship', at: [0, 0] });
      const { pack, report } = S.compile(bp);
      eq(pack, null);
      ok(report.errors.some(e => e.indexOf('unknown_kind:spaceship') >= 0), report.errors.join(','));
    });

    t('схема: дубли id и битые дороги отклоняются', () => {
      const bp = base();
      bp.components.push({ id: 'square', kind: 'lantern', at: [3, 3] });
      bp.components.push({ id: 'bad_road', kind: 'road', from: [0, 0], to: 'nope' });
      const { report } = S.compile(bp);
      ok(report.errors.some(e => e.indexOf('duplicate_id:square') >= 0));
      ok(report.errors.some(e => e.indexOf('road_points') >= 0));
    });

    t('дороги: детерминированный декор не встаёт на дорогу', () => {
      const { pack } = S.compile(base());
      const road = pack.roads[0];
      pack.build.filter(b => b.decor).forEach(b => {
        const d = S.pointSegmentDistance(b.x, b.z, road.from[0], road.from[1], road.to[0], road.to[1]);
        ok(d >= road.width / 2, b.x + ',' + b.z + ' на дороге: ' + d);
      });
    });
  }

  return { defineTests };
});
