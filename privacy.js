/**
 * privacy.js — согласие опекуна, удаление данных и запрет обучения без согласия.
 *
 * Здесь нет аналитики: только юридические переключатели и физическое удаление.
 * Модуль общий для браузера (window.LanternPrivacy) и Node (require).
 */
(function (root, factory) {
  const api = factory();
  if (root) root.LanternPrivacy = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const CONSENT_VERSION = '2026-12-14';
  const CONSENT_KEY = 'lantern.consent';
  const STORAGE_PREFIX = 'lantern.';

  function toIso(now) {
    const d = now == null ? new Date() : new Date(now);
    return Number.isFinite(d.getTime()) ? d.toISOString() : new Date().toISOString();
  }

  function randomHex(bytes) {
    const n = bytes || 8;
    const out = new Array(n);
    let i = 0;
    const c = typeof globalThis !== 'undefined' ? globalThis.crypto : null;
    if (c && typeof c.getRandomValues === 'function') {
      const buf = new Uint8Array(n);
      c.getRandomValues(buf);
      for (i = 0; i < n; i++) out[i] = (buf[i] & 0x0f).toString(16);
      return out.join('');
    }
    for (i = 0; i < n; i++) out[i] = Math.floor(Math.random() * 16).toString(16);
    return out.join('');
  }

  /**
   * Запись согласия. Согласие на обучение моделей — отдельное, необязательное
   * и отзываемое; без него buildTrainingExport() бросает ошибку.
   */
  function createConsent(opts) {
    const o = opts || {};
    const at = toIso(o.now);
    const train = o.modelTrainingAllowed === true;
    return {
      v: 1,
      version: CONSENT_VERSION,
      guardian_confirmed: o.guardian !== false,
      insight_allowed: o.insightAllowed !== false,
      granted_at: at,
      revoked_at: null,
      model_training: {
        allowed: train,
        granted_at: train ? at : null,
        revoked_at: null,
        consent_id: train ? 'ct_' + randomHex(8) : null,
        revocable: true,
      },
    };
  }

  function validateConsent(consent, opts) {
    const o = opts || {};
    const errors = [];
    if (!consent || typeof consent !== 'object') {
      errors.push('consent_missing');
      return { ok: false, errors };
    }
    if (consent.guardian_confirmed !== true) errors.push('guardian_not_confirmed');
    if (o.requireInsight && consent.insight_allowed !== true) errors.push('insight_not_allowed');
    if (consent.revoked_at) errors.push('consent_revoked');
    return { ok: errors.length === 0, errors };
  }

  function trainingAllowed(consent) {
    const t = consent && consent.model_training;
    return !!(t && t.allowed === true && t.consent_id && !t.revoked_at);
  }

  function revokeTraining(consent, now) {
    if (!consent) return consent;
    const next = JSON.parse(JSON.stringify(consent));
    next.model_training = next.model_training || {};
    next.model_training.allowed = false;
    next.model_training.revoked_at = toIso(now);
    return next;
  }

  function grantTraining(consent, now) {
    const at = toIso(now);
    const next = consent ? JSON.parse(JSON.stringify(consent)) : createConsent({ now: at });
    next.model_training = next.model_training || {};
    next.model_training.allowed = true;
    next.model_training.granted_at = at;
    next.model_training.revoked_at = null;
    next.model_training.consent_id = next.model_training.consent_id || 'ct_' + randomHex(8);
    next.model_training.revocable = true;
    return next;
  }

  function revokeInsight(consent, now) {
    if (!consent) return consent;
    const next = JSON.parse(JSON.stringify(consent));
    next.insight_allowed = false;
    next.revoked_at = toIso(now);
    return next;
  }

  function grantInsight(consent, now) {
    const at = toIso(now);
    const next = consent ? JSON.parse(JSON.stringify(consent)) : createConsent({ now: at });
    next.guardian_confirmed = true;
    next.insight_allowed = true;
    next.revoked_at = null;
    if (!next.granted_at) next.granted_at = at;
    return next;
  }

  function trainingConsentError() {
    const e = new Error('Для обучения моделей нужно отдельное отзываемое согласие опекуна');
    e.code = 'TRAINING_CONSENT_REQUIRED';
    return e;
  }

  /**
   * Экспорт для обучения. Разрешён только по агрегатам (никаких событий),
   * только при действующем отдельном согласии и всегда с пометкой revocable.
   */
  function buildTrainingExport(dataset, consent, now) {
    if (!trainingAllowed(consent)) throw trainingConsentError();
    if (!dataset || typeof dataset !== 'object') throw new Error('dataset_required');
    if (Array.isArray(dataset.events) && dataset.events.length) {
      const e = new Error('Для обучения выгружаются только агрегаты, не события');
      e.code = 'AGGREGATED_ONLY';
      throw e;
    }
    return Object.assign({}, dataset, {
      usage: {
        purpose: 'model_training',
        consent_id: consent.model_training.consent_id,
        granted_at: consent.model_training.granted_at,
        revocable: true,
        exported_at: toIso(now),
      },
    });
  }

  /* ---------------- удаление ---------------- */

  function storageKeys(storage) {
    const keys = [];
    if (!storage) return keys;
    if (typeof storage.length === 'number' && typeof storage.key === 'function') {
      for (let i = 0; i < storage.length; i++) {
        const k = storage.key(i);
        if (k != null) keys.push(k);
      }
      return keys;
    }
    if (storage._map && typeof storage._map.keys === 'function') {
      return Array.from(storage._map.keys());
    }
    return keys;
  }

  function sensitiveKeys(storage, prefix) {
    const p = prefix || STORAGE_PREFIX;
    return storageKeys(storage).filter(k => k.indexOf(p) === 0);
  }

  /** Удаляет все ключи пространства игры: профиль, anon-id, журнал, согласие. */
  function purgeAll(storage, prefix) {
    const st = storage;
    const p = prefix || STORAGE_PREFIX;
    const removed = sensitiveKeys(st, p);
    for (let i = 0; i < removed.length; i++) {
      try { st.removeItem(removed[i]); } catch (e) {}
    }
    return removed;
  }

  return {
    CONSENT_VERSION,
    CONSENT_KEY,
    STORAGE_PREFIX,
    createConsent,
    validateConsent,
    trainingAllowed,
    grantTraining,
    revokeTraining,
    revokeInsight,
    grantInsight,
    buildTrainingExport,
    sensitiveKeys,
    purgeAll,
  };
});
