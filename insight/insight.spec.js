/**
 * insight.spec.js — тесты конвейера Agent-Insight и границ приватности.
 * Один набор для Node (`node --test insight/insight.test.js`) и браузера (tests.html).
 */
(function (root, factory) {
  const B = root.LanternBehavior
    || (typeof module === 'object' && module && module.exports ? require('../behavior.js') : null);
  const P = root.LanternPrivacy
    || (typeof module === 'object' && module && module.exports ? require('../privacy.js') : null);
  const I = root.LanternInsight
    || (typeof module === 'object' && module && module.exports ? require('./insight.js') : null);
  const api = factory(B, P, I);
  if (root) root.LanternInsightSpec = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (B, P, I) {
  'use strict';

  const CHILD = 'anon_1234abcd';
  const S1 = 'sess_aaa111';
  const S2 = 'sess_bbb222';

  function eq(actual, expected, msg) {
    if (actual !== expected) {
      throw new Error((msg ? msg + ': ' : '') + 'ожидалось ' + JSON.stringify(expected)
        + ', получено ' + JSON.stringify(actual));
    }
  }

  function ok(cond, msg) {
    if (!cond) throw new Error(msg || 'условие не выполнено');
  }

  function has(list, needle) {
    return list.some(x => String(x).indexOf(needle) !== -1);
  }

  function ev(type, iso, payload, sid, dur) {
    return {
      child_id: CHILD,
      ts: iso,
      event_type: type,
      payload: payload || {},
      session_id: sid || S1,
      duration_sec: dur == null ? 60 : dur,
    };
  }

  function currentWeek() {
    return [
      ev('build_place', '2026-12-08T10:00:00.000Z', { item: 'tree', x: 1, z: 1 }),
      ev('build_place', '2026-12-08T10:10:00.000Z', { item: 'house', x: 3, z: 1 }),
      ev('build_place', '2026-12-08T10:20:00.000Z', { item: 'bench', x: 5, z: 1 }),
      ev('task_accept', '2026-12-08T10:30:00.000Z', { task_kind: 'build', wait_sec: 35 }),
      ev('task_abandon', '2026-12-08T10:31:00.000Z', { task_kind: 'build', wait_sec: 36 }),
      ev('skin_change', '2026-12-08T10:35:00.000Z', { slot: 'avatar', value: 'fox' }),
      ev('social_interact', '2026-12-08T10:40:00.000Z', { npc_id: 'hedgehog' }),
      ev('idle_timeout', '2026-12-08T10:45:00.000Z', { object_type: 'door', seconds: 3 }),
      ev('emotional_expression', '2026-12-08T10:50:00.000Z', { expression: 'joy', trigger: 'task_complete' }),
      ev('build_remove', '2026-12-08T10:55:00.000Z', { item: 'tree' }),
      ev('build_remove', '2026-12-08T11:00:00.000Z', { item: 'house' }),
      ev('task_accept', '2026-12-09T10:00:00.000Z', { task_kind: 'rhythm' }, S2),
      ev('task_complete', '2026-12-09T10:10:00.000Z', { task_kind: 'rhythm' }, S2),
      ev('build_remove', '2026-12-09T10:20:00.000Z', { item: 'bench' }, S2),
      ev('build_remove', '2026-12-09T10:30:00.000Z', { item: 'bench' }, S2),
      ev('build_remove', '2026-12-09T10:35:00.000Z', { item: 'bench' }, S2),
      ev('idle_timeout', '2026-12-09T10:38:00.000Z', { object_type: 'lantern', seconds: 4 }, S2),
      ev('social_interact', '2026-12-09T10:39:00.000Z', { npc_id: 'frog' }, S2),
    ];
  }

  function agg(o) {
    return Object.assign({
      child_id: CHILD,
      period: '2026-W50',
      events: 20,
      sessions: 2,
      total_play_seconds: 3600,
      total_play_minutes: 60,
      avg_session_minutes: 30,
      build_events: 10,
      build_remove_events: 2,
      task_accepts: 4,
      task_completes: 2,
      task_abandons: 2,
      task_complete_rate: 0.5,
      task_abandon_rate: 0.5,
      skin_changes: 1,
      social_interactions: 3,
      idle_timeouts: 2,
      emotional_expressions: 0,
      abandons_by_kind: {},
      expressions: {},
      removes_total: 0,
      removes_end_of_session: 0,
      idle_per_hour: 1,
    }, o);
  }

  function consent(train) {
    return P.createConsent({ guardian: true, insightAllowed: true, modelTrainingAllowed: !!train });
  }

  function defineTests(t) {
    /* ---------------- недели ---------------- */

    t('isoWeek: границы года считаются по ISO-8601', () => {
      eq(I.isoWeek('2026-01-01T00:00:00Z'), '2026-W01');
      eq(I.isoWeek('2025-12-29T00:00:00Z'), '2026-W01');
      eq(I.isoWeek('2026-12-31T00:00:00Z'), '2026-W53');
      eq(I.isoWeek('2026-12-14T00:00:00Z'), '2026-W51');
    });

    t('previousPeriod: переход через год', () => {
      eq(I.previousPeriod('2026-W51'), '2026-W50');
      eq(I.previousPeriod('2026-W01'), '2025-W52');
    });

    t('periodBounds: понедельник и воскресенье', () => {
      const b = I.periodBounds('2026-W50');
      eq(b.from, '2026-12-07T00:00:00.000Z');
      eq(b.to, '2026-12-13T23:59:59.999Z');
    });

    /* ---------------- агрегация ---------------- */

    t('aggregate: считает частоты по схеме', () => {
      const a = I.aggregate(currentWeek(), { period: '2026-W50' });
      eq(a.events, 18);
      eq(a.sessions, 2);
      eq(a.build_events, 3);
      eq(a.build_remove_events, 5);
      eq(a.task_accepts, 2);
      eq(a.task_completes, 1);
      eq(a.task_abandons, 1);
      eq(a.task_complete_rate, 0.5);
      eq(a.skin_changes, 1);
      eq(a.social_interactions, 2);
      eq(a.idle_timeouts, 2);
      eq(a.emotional_expressions, 1);
      eq(a.total_play_minutes, 18);
    });

    t('aggregate: без принятых заданий ставка null, а не 0', () => {
      const a = I.aggregate([
        ev('build_place', '2026-12-08T10:00:00.000Z', { item: 'tree' }),
      ], { period: '2026-W50' });
      eq(a.task_complete_rate, null);
      eq(a.task_abandon_rate, null);
    });

    t('aggregate: снос в конце сессии считается по последней четверти', () => {
      const a = I.aggregate(currentWeek(), { period: '2026-W50' });
      eq(a.removes_total, 5);
      eq(a.removes_end_of_session, 4);
    });

    /* ---------------- тренды ---------------- */

    t('trendNotes: рост стройки и доля брошенных заданий', () => {
      const cur = agg({ build_events: 20, task_abandon_rate: 0.28 });
      const prev = agg({ build_events: 10, task_abandon_rate: 0.15 });
      const notes = I.trendNotes(cur, prev);
      ok(has(notes, 'Строительная активность выросла на 100%'), notes.join(' | '));
      ok(has(notes, 'с 15% до 28%'), notes.join(' | '));
      eq(I.complianceScan({ trend_notes: notes }).length, 0);
    });

    t('trendNotes: длительность сессии в минутах', () => {
      const cur = agg({ avg_session_minutes: 24 });
      const prev = agg({ avg_session_minutes: 36 });
      ok(has(I.trendNotes(cur, prev), 'снизилась на 12 мин'));
    });

    t('trendNotes: без базы не выдумывает сравнений', () => {
      const notes = I.trendNotes(agg({ events: 5, sessions: 1 }), agg({ events: 2, sessions: 1 }));
      ok(has(notes, 'Пока недостаточно данных прошлой недели'), notes.join(' | '));
    });

    t('trendNotes: пустая неделя — честная строка', () => {
      const notes = I.trendNotes(agg({ events: 0, sessions: 0 }), null);
      eq(notes.length, 1);
      ok(has(notes, 'не зафиксировано игровых событий'));
    });

    /* ---------------- observation_flags ---------------- */

    t('flags: отказ концентрируется в строительных задачах с ожиданием >30 с', () => {
      const cur = agg({
        task_abandons: 6,
        abandons_by_kind: { build: { count: 4, wait_over_30: 4 }, rhythm: { count: 2, wait_over_30: 0 } },
      });
      const flags = I.observationFlags(cur, null);
      ok(has(flags, 'Отказ от заданий концентрируется в строительных задачах'), flags.join(' | '));
      ok(has(flags, 'более 30 секунд'), flags.join(' | '));
      ok(has(flags, '4 из 6'), flags.join(' | '));
      eq(I.complianceScan({ observation_flags: flags }).length, 0);
    });

    t('flags: build_remove растут в конце сессии', () => {
      const flags = I.observationFlags(agg({ removes_total: 4, removes_end_of_session: 3 }), null);
      ok(has(flags, '3 из 4'), flags.join(' | '));
      ok(has(flags, 'в конце сессии'), flags.join(' | '));
    });

    t('flags: частота idle_timeout к базовой линии', () => {
      const flags = I.observationFlags(agg({ idle_per_hour: 2.3, idle_timeouts: 12 }), agg({ idle_per_hour: 1 }));
      ok(has(flags, 'в 2,3 раза'), flags.join(' | '));
    });

    t('flags: без изменений — одна нейтральная строка', () => {
      const flags = I.observationFlags(agg({}), agg({}));
      eq(flags.length, 1);
      ok(has(flags, 'Заметных изменений'));
    });

    /* ---------------- формы и линтер ---------------- */

    t('run: форма родительского отчёта ровно по спецификации', () => {
      const r = I.run({ events: currentWeek(), period: '2026-W50', consent: consent(false) });
      eq(Object.keys(r.parent).sort().join(','), I.PARENT_KEYS.slice().sort().join(','));
      eq(Object.keys(r.parent.activity_summary).sort().join(','), I.SUMMARY_KEYS.slice().sort().join(','));
      eq(r.parent.child_id, CHILD);
      eq(r.parent.period, '2026-W50');
      eq(r.parent.activity_summary.task_complete_rate, 0.5);
      eq(Object.keys(r.parent).indexOf('observation_flags'), -1);
    });

    t('run: файл психолога = родительский формат + flags + дисклеймер', () => {
      const r = I.run({ events: currentWeek(), period: '2026-W50', consent: consent(false) });
      eq(Object.keys(r.specialist).sort().join(','), I.SPECIALIST_KEYS.slice().sort().join(','));
      eq(r.specialist.disclaimer, I.DISCLAIMER);
      ok(Array.isArray(r.specialist.observation_flags));
      eq(I.complianceScan(r.specialist).length, 0);
    });

    t('run: без согласия опекуна запуск заблокирован', () => {
      let err = null;
      try { I.run({ events: currentWeek(), period: '2026-W50', consent: null }); } catch (e) { err = e; }
      ok(err, 'ожидалась ошибка');
      eq(err.code, 'INSIGHT_BLOCKED');
      const c = err.statuses.filter(s => s.id === 'consent')[0];
      eq(c.status, 'FAIL');
    });

    t('run: отозванное согласие блокирует запуск', () => {
      const c = P.revokeInsight(consent(false), Date.UTC(2026, 11, 14));
      let err = null;
      try { I.run({ events: currentWeek(), period: '2026-W50', consent: c }); } catch (e) { err = e; }
      ok(err && err.code === 'INSIGHT_BLOCKED');
    });

    t('run: неанонимные события блокируют запуск', () => {
      const events = currentWeek();
      events[0] = Object.assign({}, events[0], { child_id: 'child_1' });
      let err = null;
      try { I.run({ events: events, period: '2026-W50', consent: consent(false) }); } catch (e) { err = e; }
      ok(err && err.code === 'INSIGHT_BLOCKED');
      eq(err.statuses.filter(s => s.id === 'deid')[0].status, 'FAIL');
    });

    t('run: событие с именем в payload блокирует запуск', () => {
      const events = currentWeek();
      events[0] = Object.assign({}, events[0], { payload: { name: 'Лисёнок' } });
      let err = null;
      try { I.run({ events: events, period: '2026-W50', consent: consent(false) }); } catch (e) { err = e; }
      ok(err && err.code === 'INSIGHT_BLOCKED');
    });

    t('run: чек-лист PASS при согласии и готовом интерфейсе', () => {
      const r = I.run({
        events: currentWeek(),
        period: '2026-W50',
        consent: consent(false),
        product: { delete_all: true, child_notice: true },
      });
      eq(r.checklist.map(s => s.status).join(','), 'PASS,PASS,PASS,PASS,PASS,PASS');
    });

    t('линтер: клинические ярлыки, причины, баллы и МКБ отклоняются', () => {
      const bad = [
        'У ребёнка тревожность',
        'Это потому что он устал',
        'Уровень риска: 3',
        'Прогнозный балл 7',
        'DSM-5',
        'МКБ-10',
        'F90.0',
        'ADHD',
      ];
      bad.forEach(s => {
        ok(I.complianceScan({ trend_notes: [s] }).length > 0, s);
      });
    });

    t('линтер: чистые частоты и вопросы проходят', () => {
      const good = {
        trend_notes: ['Строительная активность выросла на 40% к прошлой неделе (23 против 16).'],
        suggested_conversation_starters: ['Что самое классное ты построил на этой неделе?'],
        observation_flags: ['События build_remove заметно растут в конце сессии: 3 из 4 удалений — в последней четверти сессии.'],
      };
      eq(I.complianceScan(good).length, 0);
    });

    t('линтер: дисклеймер не считается нарушением, а ключ name — считается', () => {
      eq(I.complianceScan({ disclaimer: I.DISCLAIMER }).length, 0);
      ok(I.complianceScan({ name: 'Лисёнок' }).length > 0);
      ok(I.complianceScan({ child: { nick: 'Лисёнок' } }).length > 0);
    });

    /* ---------------- обучение моделей ---------------- */

    t('training: без отдельного согласия экспорт запрещён', () => {
      let err = null;
      try { P.buildTrainingExport({ period: '2026-W50' }, consent(false)); } catch (e) { err = e; }
      ok(err);
      eq(err.code, 'TRAINING_CONSENT_REQUIRED');
    });

    t('training: с согласием экспорт помечен отзываемым', () => {
      const out = P.buildTrainingExport({ period: '2026-W50', activity_summary: {} }, consent(true));
      eq(out.usage.purpose, 'model_training');
      eq(out.usage.revocable, true);
      ok(/^ct_/.test(out.usage.consent_id));
    });

    t('training: отзыв согласия сразу закрывает экспорт', () => {
      const c = P.revokeTraining(consent(true), Date.UTC(2026, 11, 14));
      let err = null;
      try { P.buildTrainingExport({ period: '2026-W50' }, c); } catch (e) { err = e; }
      ok(err && err.code === 'TRAINING_CONSENT_REQUIRED');
    });

    t('training: события, а не агрегаты, выгружать нельзя', () => {
      let err = null;
      try {
        P.buildTrainingExport({ events: currentWeek() }, consent(true));
      } catch (e) { err = e; }
      ok(err && err.code === 'AGGREGATED_ONLY');
    });

    /* ---------------- удаление ---------------- */

    t('purgeAll: удаляет только пространство lantern.*', () => {
      const st = B.createMemoryStorage({
        'lantern.v2': '{}',
        'lantern.anon': '{}',
        'lantern.behavior': '{}',
        'lantern.consent': '{}',
        'other.key': 'keep',
      });
      const removed = P.purgeAll(st);
      eq(removed.length, 4);
      eq(st.getItem('other.key'), 'keep');
      eq(st.getItem('lantern.v2'), null);
    });

    /* ---------------- маркеры продукта ---------------- */

    t('product markers: находят кнопку удаления, детское уведомление и согласие', () => {
      const m = I.checkProductMarkers({
        appJs: "LanternPrivacy.purgeAll(localStorage); renderChildNotice(); id='child-notice'; LanternPrivacy.createConsent({});",
        indexHtml: '<input id="c4" type="checkbox">',
        privacyJs: "e.code = 'TRAINING_CONSENT_REQUIRED'",
        world3dHtml: 'const BLog = LanternBehavior.createLogger({})',
      });
      eq(m.delete_all, true);
      eq(m.child_notice, true);
      eq(m.consent_ui, true);
      eq(m.training_gate, true);
      eq(m.world3d_hooks, true);
    });
  }

  return { defineTests };
});
