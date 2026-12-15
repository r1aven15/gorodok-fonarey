/**
 * privacy.spec.js — тесты согласия, отзыва и удаления данных.
 * Один набор для Node (`node --test privacy.test.js`) и браузера (tests.html).
 */
(function (root, factory) {
  const P = root.LanternPrivacy
    || (typeof module === 'object' && module && module.exports ? require('./privacy.js') : null);
  const api = factory(P);
  if (root) root.LanternPrivacySpec = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (P) {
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

  function throwsCode(fn, code, msg) {
    try { fn(); } catch (e) {
      if (e.code !== code) throw new Error(msg + ': код ' + e.code + ' вместо ' + code);
      return e;
    }
    throw new Error(msg || 'ожидалась ошибка');
  }

  function memoryStorage(initial) {
    const map = new Map(Object.entries(initial || {}));
    return {
      get length() { return map.size; },
      key(i) { return Array.from(map.keys())[i] || null; },
      getItem(k) { return map.has(k) ? map.get(k) : null; },
      setItem(k, v) { map.set(k, String(v)); },
      removeItem(k) { map.delete(k); },
      _map: map,
    };
  }

  const AT = '2026-12-14T10:00:00.000Z';

  function defineTests(test) {
    test('согласие: по умолчанию опекун подтверждён, наблюдения разрешены', () => {
      const c = P.createConsent({ now: AT });
      eq(c.guardian_confirmed, true);
      eq(c.insight_allowed, true);
      eq(c.model_training.allowed, false);
      eq(c.model_training.consent_id, null);
      eq(c.model_training.revocable, true);
      eq(P.validateConsent(c, { requireInsight: true }).ok, true);
    });

    test('согласие: обучение включается только отдельным флагом и получает consent_id', () => {
      const c = P.createConsent({ now: AT, modelTrainingAllowed: true });
      eq(c.model_training.allowed, true);
      ok(/^ct_[0-9a-f]{8}$/.test(c.model_training.consent_id), c.model_training.consent_id);
      eq(P.trainingAllowed(c), true);
    });

    test('согласие: без записи — consent_missing', () => {
      eq(P.validateConsent(null).ok, false);
      eq(P.validateConsent(null).errors[0], 'consent_missing');
    });

    test('согласие: отказ опекуна блокирует', () => {
      const c = P.createConsent({ now: AT, guardian: false });
      const v = P.validateConsent(c, { requireInsight: true });
      eq(v.ok, false);
      ok(v.errors.indexOf('guardian_not_confirmed') >= 0);
    });

    test('согласие: отзыв наблюдений блокирует requireInsight', () => {
      const c = P.revokeInsight(P.createConsent({ now: AT }), AT);
      eq(c.insight_allowed, false);
      eq(c.revoked_at, AT);
      const v = P.validateConsent(c, { requireInsight: true });
      eq(v.ok, false);
      ok(v.errors.indexOf('insight_not_allowed') >= 0);
      ok(v.errors.indexOf('consent_revoked') >= 0);
    });

    test('согласие: grantInsight возвращает наблюдения после отзыва', () => {
      const revoked = P.revokeInsight(P.createConsent({ now: AT }), AT);
      const back = P.grantInsight(revoked, '2026-12-15T10:00:00.000Z');
      eq(back.insight_allowed, true);
      eq(back.revoked_at, null);
      eq(back.granted_at, AT);
      eq(P.validateConsent(back, { requireInsight: true }).ok, true);
    });

    test('согласие: grantInsight не включает обучение моделей', () => {
      const c = P.grantInsight(null, AT);
      eq(c.model_training.allowed, false);
      eq(P.trainingAllowed(c), false);
    });

    test('обучение: grantTraining на пустом согласии создаёт запись', () => {
      const c = P.grantTraining(null, AT);
      eq(c.guardian_confirmed, true);
      eq(c.model_training.allowed, true);
      eq(P.trainingAllowed(c), true);
    });

    test('обучение: revokeTraining отзывает, но не трогает наблюдения', () => {
      const c = P.revokeTraining(P.createConsent({ now: AT, modelTrainingAllowed: true }), AT);
      eq(c.model_training.allowed, false);
      eq(c.model_training.revoked_at, AT);
      eq(c.insight_allowed, true);
      eq(P.trainingAllowed(c), false);
      eq(P.validateConsent(c, { requireInsight: true }).ok, true);
    });

    test('обучение: consent_id без allowed не считается согласием', () => {
      const c = P.createConsent({ now: AT });
      c.model_training.consent_id = 'ct_deadbeef';
      eq(P.trainingAllowed(c), false);
    });

    test('экспорт для обучения: без согласия — TRAINING_CONSENT_REQUIRED', () => {
      throwsCode(() => P.buildTrainingExport({ total_play_minutes: 10 }, P.createConsent({ now: AT })),
        'TRAINING_CONSENT_REQUIRED', 'без согласия');
    });

    test('экспорт для обучения: события запрещены, только агрегаты', () => {
      const c = P.createConsent({ now: AT, modelTrainingAllowed: true });
      throwsCode(() => P.buildTrainingExport({ events: [{ child_id: 'anon_1' }] }, c),
        'AGGREGATED_ONLY', 'события');
    });

    test('экспорт для обучения: агрегаты помечены revocable и consent_id', () => {
      const c = P.createConsent({ now: AT, modelTrainingAllowed: true });
      const out = P.buildTrainingExport({ total_play_minutes: 42 }, c, AT);
      eq(out.total_play_minutes, 42);
      eq(out.usage.purpose, 'model_training');
      eq(out.usage.revocable, true);
      eq(out.usage.consent_id, c.model_training.consent_id);
      eq(out.usage.exported_at, AT);
    });

    test('удаление: purgeAll убирает только ключи пространства игры', () => {
      const st = memoryStorage({
        'lantern.v2': '{}',
        'lantern.anon': '{}',
        'lantern.behavior': '{}',
        'lantern.consent': '{}',
        other: 'keep',
      });
      const removed = P.purgeAll(st);
      eq(removed.length, 4);
      eq(st.getItem('other'), 'keep');
      eq(st.getItem('lantern.v2'), null);
      eq(st.getItem('lantern.behavior'), null);
    });

    test('удаление: sensitiveKeys не отдаёт чужие ключи', () => {
      const st = memoryStorage({ 'lantern.a': '1', 'theme': 'dark' });
      eq(P.sensitiveKeys(st).join(','), 'lantern.a');
    });
  }

  return { defineTests };
});
