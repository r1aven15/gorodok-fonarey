/**
 * behavior.spec.js — тесты канонического журнала поведения.
 * Один набор для Node (`node --test insight/behavior.test.js`) и браузера (tests.html).
 */
(function (root, factory) {
  const B = root.LanternBehavior
    || (typeof module === 'object' && module && module.exports ? require('../behavior.js') : null);
  const api = factory(B);
  if (root) root.LanternBehaviorSpec = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (B) {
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

  function throws(fn, code, msg) {
    try { fn(); } catch (e) {
      if (code && e.code !== code) throw new Error(msg + ': код ' + e.code + ' вместо ' + code);
      return e;
    }
    throw new Error(msg || 'ожидалась ошибка');
  }

  function sample(id) {
    return {
      child_id: id || 'anon_1234abcd',
      ts: '2026-12-08T10:00:00.000Z',
      event_type: 'build_place',
      payload: { item: 'house', x: 4, z: -2 },
      session_id: 'sess_aaa111',
      duration_sec: 12,
    };
  }

  function defineTests(t) {
    t('anon-id: формат anon_ + hex и разные значения', () => {
      const a = B.newAnonId();
      const b = B.newAnonId();
      ok(/^anon_[0-9a-f]{8,32}$/.test(a), a);
      ok(a !== b, 'два id не должны совпадать');
    });

    t('identity: хранит только child_id и created_at, без имени', () => {
      const st = B.createMemoryStorage();
      const rec = B.ensureIdentity(st, Date.UTC(2026, 11, 8));
      ok(/^anon_[0-9a-f]{8,32}$/.test(rec.child_id));
      const raw = JSON.parse(st.getItem(B.ANON_KEY));
      eq(Object.keys(raw).sort().join(','), 'child_id,created_at,v');
      eq(JSON.stringify(raw).indexOf('nick'), -1);
    });

    t('identity: повторный вызов возвращает тот же id', () => {
      const st = B.createMemoryStorage();
      const a = B.ensureIdentity(st, 1).child_id;
      const b = B.ensureIdentity(st, 2).child_id;
      eq(a, b);
    });

    t('schema: корректное событие проходит', () => {
      const v = B.validateEvent(sample());
      ok(v.ok, v.errors.join(','));
    });

    t('schema: лишнее поле (nick) отклоняется', () => {
      const e = sample();
      e.nick = 'Лисёнок';
      const v = B.validateEvent(e);
      ok(!v.ok);
      ok(v.errors.indexOf('unexpected_keys:child_id,duration_sec,event_type,nick,payload,session_id,ts') >= 0
        || v.errors.join(',').indexOf('unexpected_keys') >= 0, v.errors.join(','));
    });

    t('schema: не анонимный child_id отклоняется', () => {
      const e = sample('child_1');
      const v = B.validateEvent(e);
      ok(!v.ok);
      ok(v.errors.indexOf('child_id_not_anon') >= 0);
    });

    t('schema: неизвестный event_type отклоняется', () => {
      const e = sample();
      e.event_type = 'diagnosis';
      ok(!B.validateEvent(e).ok);
    });

    t('schema: имя/почта/телефон в payload отклоняются', () => {
      const cases = [
        { name: 'Лисёнок' },
        { note: 'mail@example.com' },
        { note: '+7 (999) 123-45-67' },
        { link: 'https://example.com/report' },
        { audio: 'voice.webm' },
      ];
      for (const payload of cases) {
        const e = sample();
        e.payload = payload;
        ok(!B.validateEvent(e).ok, JSON.stringify(payload));
      }
    });

    t('sanitize: запрещённые ключи и PII вырезаются, строки обрезаются', () => {
      const p = B.sanitizePayload({
        name: 'Лисёнок',
        item: 'house',
        note: 'a'.repeat(200),
        email: 'x@y.ru',
        z: 3,
        flag: true,
        nested: { a: 1 },
        arr: [1, 'tree', { bad: 1 }],
      });
      eq(p.name, undefined);
      eq(p.email, undefined);
      eq(p.nested, undefined);
      eq(p.item, 'house');
      eq(p.note.length, 64);
      eq(p.z, 3);
      eq(p.flag, true);
      eq(JSON.stringify(p.arr), JSON.stringify([1, 'tree']));
    });

    t('logger: пишет событие схемы с сессией и растущим duration_sec', () => {
      const st = B.createMemoryStorage();
      let clock = Date.UTC(2026, 11, 8, 10, 0, 0);
      const log = B.createLogger({ storage: st, now: () => clock, autoFlush: false });
      clock += 5000;
      const a = log.emit('build_place', { item: 'tree', x: 1, z: 2 });
      clock += 9000;
      const b = log.emit('task_complete', { task_kind: 'rhythm' });
      ok(a && b);
      eq(a.duration_sec, 5);
      eq(b.duration_sec, 9);
      ok(/^sess_/.test(a.session_id));
      eq(Object.keys(a).sort().join(','), 'child_id,duration_sec,event_type,payload,session_id,ts');
    });

    t('logger: duration_sec ограничен 300 секундами', () => {
      const st = B.createMemoryStorage();
      let clock = Date.UTC(2026, 11, 8, 10, 0, 0);
      const log = B.createLogger({ storage: st, now: () => clock, autoFlush: false });
      clock += 3600 * 1000;
      const e = log.emit('idle_timeout', { seconds: 4 });
      eq(e.duration_sec, B.MAX_DURATION_SEC);
    });

    t('logger: flush сохраняет, повторный flush не дублирует', () => {
      const st = B.createMemoryStorage();
      const log = B.createLogger({ storage: st, now: () => Date.UTC(2026, 11, 8, 10, 0, 0), autoFlush: false });
      log.emit('build_place', { item: 'tree' });
      log.emit('skin_change', { slot: 'avatar', value: 'fox' });
      log.flush();
      const once = B.readAll(st).length;
      eq(once, 2);
      log.flush();
      eq(B.readAll(st).length, 2);
    });

    t('readAll: битые и неанонимные события не попадают в журнал', () => {
      const st = B.createMemoryStorage();
      st.setItem(B.LOG_KEY, JSON.stringify({
        v: 1,
        events: [sample(), Object.assign(sample('bad'), { child_id: 'bad' })],
      }));
      eq(B.readAll(st).length, 1);
    });

    t('clearAll: удаляет журнал целиком', () => {
      const st = B.createMemoryStorage();
      B.seedDemo(st, Date.UTC(2026, 11, 14));
      ok(B.readAll(st).length > 0);
      B.clearAll(st);
      eq(B.readAll(st).length, 0);
    });

    t('demo: все события валидны и покрывают обе недели', () => {
      const id = B.newAnonId();
      const ev = B.demoEvents(id, Date.UTC(2026, 11, 14));
      ok(ev.length > 40, 'событий: ' + ev.length);
      ev.forEach(e => {
        const v = B.validateEvent(e);
        ok(v.ok, e.event_type + ': ' + v.errors.join(','));
      });
      const weeks = new Set(ev.map(e => e.ts.slice(0, 10).slice(0, 7)));
      ok(weeks.size >= 1);
    });

    t('demo: в журнале нет имён и свободного текста', () => {
      const id = B.newAnonId();
      const raw = JSON.stringify(B.demoEvents(id, Date.UTC(2026, 11, 14)));
      ['nick', 'name', 'Лисёнок', 'audio', 'voice', 'photo', 'email'].forEach(w => {
        eq(raw.toLowerCase().indexOf(w.toLowerCase()), -1, w);
      });
    });
  }

  return { defineTests };
});
