/**
 * compiler.js — детерминированный компилятор Spawn Point.
 *
 * LLM не пишет сцены и скрипты напрямую: он собирает JSON-граф из проверенных
 * компонентов. Компилятор превращает граф в пак для world3d.html и в отчёт
 * headless-плейтеста: коллизии, выход за границы, достижимость заданий,
 * полнота журнала поведения.
 */
(function (root, factory) {
  const Core = root && root.LanternCore
    || (typeof require === 'function' ? require('../core.js') : null);
  const Behavior = root && root.LanternBehavior
    || (typeof require === 'function' ? require('../behavior.js') : null);
  const api = factory(Core, Behavior);
  if (root) root.LanternSpawnPoint = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Core, Behavior) {
  'use strict';

  const VERSION = 1;

  // Радиусы совпадают с BUILD_TYPES в world3d.html.
  const CATALOG = {
    house: { type: 'house', radius: 3.3, solid: true },
    workshop: { type: 'house', radius: 3.3, solid: true },
    mill: { type: 'house', radius: 3.3, solid: true },
    lantern: { type: 'lantern', radius: 0.7, solid: true },
    tree: { type: 'tree', radius: 1.0, solid: true },
    bench: { type: 'bench', radius: 1.0, solid: true },
    fence: { type: 'fence', radius: 1.1, solid: true },
    flowers: { type: 'flowers', radius: 0.8, solid: false },
  };

  const AREA_KINDS = new Set(['plaza', 'road']);
  const TASK_KINDS = new Set(['build', 'search', 'social']);

  const DEFAULT_LOG_MAP = {
    build_place: 'build_place',
    build_remove: 'build_remove',
    task_accept: 'task_accept',
    task_complete: 'task_complete',
    task_abandon: 'task_abandon',
    skin_change: 'skin_change',
    social_interact: 'social_interact',
    idle_timeout: 'idle_timeout',
    emotional_expression: 'emotional_expression',
  };

  const COLLISION_SCALE = 0.85; // как obstacles в world3d.html

  function isNum(v) {
    return typeof v === 'number' && Number.isFinite(v);
  }

  function isPoint(p) {
    return Array.isArray(p) && p.length === 2 && isNum(p[0]) && isNum(p[1]);
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function pointSegmentDistance(px, pz, ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az;
    const len2 = dx * dx + dz * dz;
    let t = len2 ? ((px - ax) * dx + (pz - az) * dz) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
  }

  function validateBlueprint(bp) {
    const errors = [];
    if (!bp || typeof bp !== 'object' || Array.isArray(bp)) return ['blueprint_not_object'];
    if (typeof bp.id !== 'string' || !bp.id) errors.push('id_required');
    const w = bp.world || {};
    if (!isNum(w.radius) || w.radius <= 0) errors.push('world_radius');
    if (!isNum(w.build_radius) || w.build_radius <= 0) errors.push('world_build_radius');
    if (isNum(w.radius) && isNum(w.build_radius) && w.build_radius > w.radius) {
      errors.push('build_radius_above_world');
    }

    const comps = Array.isArray(bp.components) ? bp.components : null;
    if (!comps) errors.push('components_required');
    const ids = new Set();
    (comps || []).forEach((c, i) => {
      const at = 'components[' + i + ']';
      if (!c || typeof c !== 'object') { errors.push(at + ':not_object'); return; }
      if (typeof c.id !== 'string' || !c.id) errors.push(at + ':id');
      else if (ids.has(c.id)) errors.push(at + ':duplicate_id:' + c.id);
      else ids.add(c.id);
      if (typeof c.kind !== 'string') errors.push(at + ':kind');
      else if (!CATALOG[c.kind] && !AREA_KINDS.has(c.kind)) errors.push(at + ':unknown_kind:' + c.kind);
      if (c.kind === 'road') {
        if (!isPoint(c.from) || !isPoint(c.to)) errors.push(at + ':road_points');
        if (c.width != null && (!isNum(c.width) || c.width <= 0)) errors.push(at + ':road_width');
      } else if (c.kind === 'plaza') {
        if (!isPoint(c.at)) errors.push(at + ':at');
        if (c.size != null && (!Array.isArray(c.size) || c.size.length !== 2
          || !isNum(c.size[0]) || !isNum(c.size[1]))) errors.push(at + ':size');
      } else if (!isPoint(c.at)) {
        errors.push(at + ':at');
      }
      if (c.rot != null && (!Number.isInteger(c.rot) || c.rot < 0 || c.rot > 3)) errors.push(at + ':rot');
      if (c.overlap != null && typeof c.overlap !== 'boolean') errors.push(at + ':overlap');
    });

    (Array.isArray(bp.npcs) ? bp.npcs : []).forEach((n, i) => {
      const at = 'npcs[' + i + ']';
      if (!n || typeof n.id !== 'string') { errors.push(at + ':id'); return; }
      if (n.kind !== 'patrol') errors.push(at + ':kind');
      const route = n.route || [];
      const refs = n.route_refs || [];
      if (!route.length && !refs.length) errors.push(at + ':route_required');
      route.forEach((p, j) => { if (!isPoint(p)) errors.push(at + ':route[' + j + ']'); });
      refs.forEach((r, j) => { if (ids.has(r) === false) errors.push(at + ':route_ref[' + j + ']:' + r); });
    });

    (Array.isArray(bp.tasks) ? bp.tasks : []).forEach((t2, i) => {
      const at = 'tasks[' + i + ']';
      if (!t2 || typeof t2.id !== 'string') { errors.push(at + ':id'); return; }
      if (!TASK_KINDS.has(t2.kind)) errors.push(at + ':kind');
      if (!isPoint(t2.target) && !ids.has(t2.target)) errors.push(at + ':target');
      if (t2.timeout_sec != null && (!isNum(t2.timeout_sec) || t2.timeout_sec <= 0)) errors.push(at + ':timeout_sec');
      (t2.requires || []).forEach((r, j) => {
        if (ids.has(r) === false) errors.push(at + ':requires[' + j + ']:' + r);
      });
    });

    const map = bp.log_map;
    if (map != null && (typeof map !== 'object' || Array.isArray(map))) errors.push('log_map_object');
    return errors;
  }

  function centerOf(c) {
    if (!c) return null;
    if (c.kind === 'road') return [(c.from[0] + c.to[0]) / 2, (c.from[1] + c.to[1]) / 2];
    return c.at || null;
  }

  function resolvePoint(target, byId) {
    if (isPoint(target)) return [target[0], target[1]];
    const c = byId[target];
    return c ? centerOf(c) : null;
  }

  function compile(bp) {
    const errors = validateBlueprint(bp);
    if (errors.length) {
      return {
        pack: null,
        report: {
          ok: false, blueprint_id: bp && bp.id || '', errors: errors,
          collisions: [], out_of_bounds: [], unreachable_tasks: [],
          log_coverage: { mapped: [], missing: [], invalid: [], missing_actions: [] },
          stats: { components: 0, build_items: 0, solid_items: 0, patrols: 0, tasks: 0, decor: 0 },
        },
      };
    }

    const world = bp.world || {};
    const R = world.build_radius;
    const spawn = isPoint(world.spawn) ? world.spawn.slice() : [0, 0];
    const byId = {};
    (bp.components || []).forEach(c => { byId[c.id] = c; });

    const build = [];
    const roads = [];
    const plazas = [];

    (bp.components || []).forEach(c => {
      if (c.kind === 'road') {
        roads.push({ from: c.from.slice(), to: c.to.slice(), width: c.width || 4 });
        return;
      }
      if (c.kind === 'plaza') {
        plazas.push({ at: c.at.slice(), size: c.size || [10, 10] });
        return;
      }
      const cat = CATALOG[c.kind];
      const item = { t: cat.type, x: c.at[0], z: c.at[1], r: cat.radius };
      if (c.color) item.c = c.color;
      if (c.rot) item.rot = c.rot;
      build.push(item);
    });

    // Декор: детерминированный разброс по кольцу, без коллизий и дорог.
    const decor = [];
    (bp.decor || []).forEach(group => {
      const cat = CATALOG[group.kind];
      if (!cat) return;
      const count = Math.max(0, group.count | 0);
      const minR = isNum(group.radius && group.radius[0]) ? group.radius[0] : 20;
      const maxR = isNum(group.radius && group.radius[1]) ? group.radius[1] : 40;
      const rnd = mulberry32(group.seed == null ? 1 : group.seed);
      let placed = 0;
      for (let tries = 0; tries < count * 30 && placed < count; tries++) {
        const a = rnd() * Math.PI * 2;
        const d = minR + (maxR - minR) * rnd();
        const x = Math.cos(a) * d;
        const z = Math.sin(a) * d;
        const r = cat.radius * COLLISION_SCALE;
        if (Math.hypot(x, z) + r > R) continue;
        if (roads.some(road => pointSegmentDistance(x, z, road.from[0], road.from[1], road.to[0], road.to[1]) < road.width / 2 + r + 1)) continue;
        if (build.some(b => Math.hypot(x - b.x, z - b.z) < r + b.r * COLLISION_SCALE - 0.01)) continue;
        decor.push({ t: cat.type, x: +x.toFixed(2), z: +z.toFixed(2), r: cat.radius, decor: true });
        placed++;
      }
    });

    const allBuild = build.concat(decor);

    const patrols = (bp.npcs || []).map(n => {
      const route = (n.route || []).slice();
      (n.route_refs || []).forEach(ref => {
        const p = centerOf(byId[ref]);
        if (p) route.push(p);
      });
      return { id: n.id, route: route.map(p => [+p[0].toFixed(2), +p[1].toFixed(2)]), speed: n.speed || 1.2 };
    });

    const tasks = (bp.tasks || []).map(t2 => {
      const p = resolvePoint(t2.target, byId) || [0, 0];
      return {
        id: t2.id,
        kind: t2.kind,
        target: [+p[0].toFixed(2), +p[1].toFixed(2)],
        requires: (t2.requires || []).slice(),
        timeout_sec: t2.timeout_sec || 120,
        interact_radius: t2.interact_radius || 2.5,
        reward: t2.reward || { coins: 1 },
      };
    });

    const map = bp.log_map || DEFAULT_LOG_MAP;
    const mapped = Array.from(new Set(Object.keys(map).map(k => map[k]).filter(v => typeof v === 'string')));
    const eventTypes = Behavior ? Behavior.EVENT_TYPES : Object.keys(DEFAULT_LOG_MAP);
    const missing = eventTypes.filter(t2 => mapped.indexOf(t2) === -1);
    const invalid = mapped.filter(v => eventTypes.indexOf(v) === -1);
    const missingActions = Object.keys(DEFAULT_LOG_MAP).filter(k => typeof map[k] !== 'string');

    /* ---- коллизии и границы ---- */
    const collisions = [];
    for (let i = 0; i < allBuild.length; i++) {
      for (let j = i + 1; j < allBuild.length; j++) {
        const a = allBuild[i], b = allBuild[j];
        const min = (a.r + b.r) * COLLISION_SCALE;
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        if (d < min - 0.01) {
          collisions.push({
            a: componentLabel(byId, a, i), b: componentLabel(byId, b, j),
            distance: +d.toFixed(2), min: +min.toFixed(2),
          });
        }
      }
    }

    const outOfBounds = [];
    allBuild.forEach((b, i) => {
      const d = Math.hypot(b.x, b.z) + b.r;
      if (d > R) outOfBounds.push({ id: componentLabel(byId, b, i), distance: +d.toFixed(2), limit: R });
    });
    roads.forEach((r, i) => {
      [r.from, r.to].forEach(p => {
        if (Math.hypot(p[0], p[1]) > R) outOfBounds.push({ id: 'road[' + i + ']', distance: +Math.hypot(p[0], p[1]).toFixed(2), limit: R });
      });
    });

    /* ---- достижимость заданий ---- */
    const obstacles = allBuild.map(b => ({ x: b.x, z: b.z, r: b.r * COLLISION_SCALE }));
    const grid = new Core.ObstacleGrid(6).build(obstacles);
    const reachable = makeReachability(grid, spawn, R);
    const unreachable = [];
    tasks.forEach(t2 => {
      const d = Math.hypot(t2.target[0], t2.target[1]);
      if (d > R) {
        unreachable.push({ id: t2.id, reason: 'target_out_of_bounds' });
        return;
      }
      if (!reachable(t2.target[0], t2.target[1], t2.interact_radius)) {
        unreachable.push({ id: t2.id, reason: 'no_walkable_path' });
      }
    });

    const report = {
      ok: errors.length === 0 && collisions.length === 0 && outOfBounds.length === 0
        && unreachable.length === 0 && missing.length === 0 && invalid.length === 0
        && missingActions.length === 0,
      blueprint_id: bp.id,
      errors: errors,
      collisions: collisions,
      out_of_bounds: outOfBounds,
      unreachable_tasks: unreachable,
      log_coverage: {
        mapped: mapped,
        missing: missing,
        invalid: invalid,
        missing_actions: missingActions,
        source: bp.log_map ? 'blueprint' : 'default',
      },
      stats: {
        components: (bp.components || []).length,
        build_items: allBuild.length,
        solid_items: allBuild.filter(b => (CATALOG[byKind(b.t)] || {}).solid !== false).length,
        patrols: patrols.length,
        tasks: tasks.length,
        decor: decor.length,
      },
    };

    const pack = {
      v: VERSION,
      id: bp.id,
      source: bp.id,
      world: { radius: world.radius, build_radius: R, cell: world.cell || 2 },
      spawn: spawn,
      build: allBuild,
      roads: roads,
      plazas: plazas,
      patrols: patrols,
      tasks: tasks,
      log_map: map,
    };

    return { pack: pack, report: report };
  }

  function byKind(type) {
    const keys = Object.keys(CATALOG);
    for (let i = 0; i < keys.length; i++) if (CATALOG[keys[i]].type === type) return keys[i];
    return '';
  }

  function componentLabel(byId, item, index) {
    const ids = Object.keys(byId);
    for (let i = 0; i < ids.length; i++) {
      const c = byId[ids[i]];
      const p = centerOf(c);
      if (p && Math.abs(p[0] - item.x) < 0.001 && Math.abs(p[1] - item.z) < 0.001) return c.id;
    }
    return item.decor ? 'decor[' + index + ']' : 'item[' + index + ']';
  }

  function makeReachability(grid, spawn, radius) {
    const cache = new Map();
    function walkable(x, z) {
      const key = x + ',' + z;
      if (cache.has(key)) return cache.get(key);
      if (Math.hypot(x, z) > radius - 0.5) { cache.set(key, false); return false; }
      const p = grid.resolve(x, z);
      const ok = Math.hypot(p.x - x, p.z - z) < 0.01;
      cache.set(key, ok);
      return ok;
    }
    return function (tx, tz, interactRadius) {
      const start = [Math.round(spawn[0]), Math.round(spawn[1])];
      if (!walkable(start[0], start[1])) return false;
      if (Math.hypot(start[0] - tx, start[1] - tz) <= interactRadius) return true;
      const seen = new Set([start.join(',')]);
      const queue = [start];
      let head = 0;
      const limit = 4 * Math.ceil(radius) * Math.ceil(radius) + 16;
      while (head < queue.length && head < limit) {
        const [x, z] = queue[head++];
        if (Math.hypot(x - tx, z - tz) <= interactRadius) return true;
        const next = [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]];
        for (let i = 0; i < next.length; i++) {
          const nx = next[i][0], nz = next[i][1];
          const k = nx + ',' + nz;
          if (seen.has(k)) continue;
          seen.add(k);
          if (!walkable(nx, nz)) continue;
          queue.push([nx, nz]);
        }
      }
      return false;
    };
  }

  return {
    VERSION,
    CATALOG,
    DEFAULT_LOG_MAP,
    validateBlueprint,
    compile,
    pointSegmentDistance,
  };
});
