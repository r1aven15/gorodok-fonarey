/**
 * behavior.js — канонический журнал игрового поведения.
 *
 * Один модуль для браузера (window.LanternBehavior) и Node (require).
 * Задача модуля — не дать сырым данным ребёнка попасть в конвейер Insight:
 *   • ребёнок известен только как случайный anon_xxxxxxxx;
 *   • в событии ровно шесть полей схемы, лишнее отбрасывается;
 *   • payload проходит allowlist-очистку: имена, фото, голос, контакты,
 *     геолокация и свободный текст не сохраняются;
 *   • события лежат отдельным ключом localStorage и удаляются одной кнопкой.
 *
 * Схема события (одна строка JSON = одно событие):
 * { child_id, ts, event_type, payload, session_id, duration_sec }
 */
(function (root, factory) {
  const api = factory();
  if (root) root.LanternBehavior = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const VERSION = 1;
  const ANON_KEY = 'lantern.anon';
  const LOG_KEY = 'lantern.behavior';
  const MAX_EVENTS = 4000;
  const MAX_PAYLOAD_KEYS = 12;
  const MAX_STRING = 64;
  const MAX_DURATION_SEC = 300;
  const MAX_ARRAY = 8;

  const EVENT_TYPES = [
    'build_place',
    'build_remove',
    'task_accept',
    'task_complete',
    'task_abandon',
    'skin_change',
    'social_interact',
    'idle_timeout',
    'emotional_expression',
  ];
  const EVENT_TYPE_SET = new Set(EVENT_TYPES);

  const ANON_RE = /^anon_[0-9a-f]{8,32}$/;
  const SESSION_RE = /^sess_[a-z0-9]{6,32}$/;
  const TS_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;

  // Ключи, которых не должно быть в payload ни при каких условиях.
  const FORBIDDEN_KEYS = new Set([
    'nick', 'nickname', 'name', 'full_name', 'first_name', 'last_name', 'fio',
    'имя', 'фио', 'face', 'photo', 'avatar_photo', 'audio', 'voice', 'record',
    'recording', 'phone', 'tel', 'email', 'e_mail', 'address', 'school',
    'class', 'birth', 'birthday', 'dob', 'geo', 'gps', 'location', 'lat',
    'lng', 'lon', 'ip', 'token', 'secret', 'code', 'pin', 'comment', 'text',
    'message', 'free_text',
  ]);

  const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
  const PHONE_RE = /(?:\+?\d[\s()-]*){7,}/;
  const URL_RE = /^(?:https?:\/\/|www\.)/i;

  /* ---------------- случайные идентификаторы ---------------- */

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

  function newAnonId() {
    return 'anon_' + randomHex(8);
  }

  function newSessionId() {
    return 'sess_' + Date.now().toString(36) + randomHex(4);
  }

  function toIso(ts) {
    const d = new Date(ts);
    if (!Number.isFinite(d.getTime())) return '';
    return d.toISOString();
  }

  /* ---------------- хранилище ---------------- */

  function createMemoryStorage(initial) {
    const map = new Map(Object.entries(initial || {}));
    return {
      getItem(k) { return map.has(k) ? map.get(k) : null; },
      setItem(k, v) { map.set(k, String(v)); },
      removeItem(k) { map.delete(k); },
      key(i) { return Array.from(map.keys())[i] || null; },
      get length() { return map.size; },
      _map: map,
    };
  }

  function defaultStorage() {
    try {
      if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
    } catch (e) {}
    return createMemoryStorage();
  }

  function ensureIdentity(storage, now) {
    const st = storage || defaultStorage();
    const at = toIso(now == null ? Date.now() : now);
    try {
      const raw = st.getItem(ANON_KEY);
      if (raw) {
        const rec = JSON.parse(raw);
        if (rec && ANON_RE.test(rec.child_id)) {
          return { child_id: rec.child_id, created_at: rec.created_at || at };
        }
      }
    } catch (e) {}
    const rec = { v: VERSION, child_id: newAnonId(), created_at: at };
    try { st.setItem(ANON_KEY, JSON.stringify(rec)); } catch (e) {}
    return { child_id: rec.child_id, created_at: rec.created_at };
  }

  function readStore(storage) {
    const st = storage || defaultStorage();
    try {
      const raw = st.getItem(LOG_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.filter(isValidEvent);
      if (parsed && Array.isArray(parsed.events)) return parsed.events.filter(isValidEvent);
    } catch (e) {}
    return [];
  }

  function writeStore(storage, events) {
    const st = storage || defaultStorage();
    try {
      st.setItem(LOG_KEY, JSON.stringify({ v: VERSION, events: events }));
      return true;
    } catch (e) {
      return false;
    }
  }

  /* ---------------- очистка payload ---------------- */

  function isPlainObject(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v);
  }

  function looksLikePii(s) {
    return EMAIL_RE.test(s) || PHONE_RE.test(s) || URL_RE.test(s);
  }

  function cleanValue(v) {
    if (v == null) return undefined;
    if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
    if (typeof v === 'boolean') return v;
    if (typeof v === 'string') {
      const s = v.trim();
      if (!s || looksLikePii(s)) return undefined;
      return s.slice(0, MAX_STRING);
    }
    if (Array.isArray(v)) {
      const out = [];
      for (let i = 0; i < v.length && out.length < MAX_ARRAY; i++) {
        const x = v[i];
        if (typeof x === 'number' && Number.isFinite(x)) out.push(x);
        else if (typeof x === 'boolean') out.push(x);
        else if (typeof x === 'string') {
          const s = x.trim();
          if (s && !looksLikePii(s)) out.push(s.slice(0, MAX_STRING));
        }
      }
      return out.length ? out : undefined;
    }
    return undefined;
  }

  function sanitizePayload(payload) {
    if (!isPlainObject(payload)) return {};
    const keys = Object.keys(payload).sort();
    const out = {};
    let n = 0;
    for (let i = 0; i < keys.length && n < MAX_PAYLOAD_KEYS; i++) {
      const k = keys[i];
      if (!/^[a-z][a-z0-9_]{0,31}$/.test(k)) continue;
      if (FORBIDDEN_KEYS.has(k)) continue;
      const v = cleanValue(payload[k]);
      if (v === undefined) continue;
      out[k] = v;
      n++;
    }
    return out;
  }

  function payloadHasPii(payload) {
    if (!isPlainObject(payload)) return true;
    const keys = Object.keys(payload);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (!/^[a-z][a-z0-9_]{0,31}$/.test(k) || FORBIDDEN_KEYS.has(k)) return true;
      const v = payload[k];
      if (v == null) continue;
      if (typeof v === 'number' && Number.isFinite(v)) continue;
      if (typeof v === 'boolean') continue;
      if (typeof v === 'string') {
        if (!v.trim() || v.length > MAX_STRING || looksLikePii(v)) return true;
        continue;
      }
      if (Array.isArray(v)) {
        if (v.length > MAX_ARRAY) return true;
        for (let j = 0; j < v.length; j++) {
          const x = v[j];
          if (typeof x === 'number' && Number.isFinite(x)) continue;
          if (typeof x === 'boolean') continue;
          if (typeof x === 'string' && x.trim() && x.length <= MAX_STRING && !looksLikePii(x)) continue;
          return true;
        }
        continue;
      }
      return true;
    }
    return false;
  }

  /* ---------------- валидация события ---------------- */

  const EVENT_KEYS = ['child_id', 'ts', 'event_type', 'payload', 'session_id', 'duration_sec'];

  function validateEvent(e) {
    const errors = [];
    if (!isPlainObject(e)) return { ok: false, errors: ['event_not_object'] };
    const keys = Object.keys(e).sort();
    const want = EVENT_KEYS.slice().sort();
    if (keys.join(',') !== want.join(',')) errors.push('unexpected_keys:' + keys.join(','));
    if (!ANON_RE.test(String(e.child_id || ''))) errors.push('child_id_not_anon');
    if (!TS_RE.test(String(e.ts || ''))) errors.push('ts_not_iso_utc');
    else if (!Number.isFinite(new Date(e.ts).getTime())) errors.push('ts_invalid');
    if (!EVENT_TYPE_SET.has(e.event_type)) errors.push('event_type_unknown');
    if (!isPlainObject(e.payload)) errors.push('payload_not_object');
    else if (Object.keys(e.payload).length > MAX_PAYLOAD_KEYS) errors.push('payload_too_many_keys');
    else if (payloadHasPii(e.payload)) errors.push('payload_pii_or_unclean');
    if (!SESSION_RE.test(String(e.session_id || ''))) errors.push('session_id_invalid');
    if (!Number.isInteger(e.duration_sec) || e.duration_sec < 0 || e.duration_sec > MAX_DURATION_SEC) {
      errors.push('duration_sec_invalid');
    }
    return { ok: errors.length === 0, errors: errors };
  }

  function isValidEvent(e) {
    return validateEvent(e).ok;
  }

  /* ---------------- журнал ---------------- */

  function eventKey(e) {
    return [e.session_id, e.ts, e.event_type, JSON.stringify(e.payload)].join('|');
  }

  function mergeEvents(base, extra, max) {
    const seen = new Set();
    const all = [];
    const push = (e) => {
      if (!isValidEvent(e)) return;
      const k = eventKey(e);
      if (seen.has(k)) return;
      seen.add(k);
      all.push(e);
    };
    for (let i = 0; i < base.length; i++) push(base[i]);
    for (let i = 0; i < extra.length; i++) push(extra[i]);
    all.sort((a, b) => String(a.ts).localeCompare(String(b.ts)));
    const cap = max || MAX_EVENTS;
    return all.length > cap ? all.slice(all.length - cap) : all;
  }

  function createLogger(opts) {
    const o = opts || {};
    const storage = o.storage || defaultStorage();
    const clock = typeof o.now === 'function' ? o.now : () => Date.now();
    const identity = o.childId ? { child_id: o.childId } : ensureIdentity(storage, clock());
    const sessionId = o.sessionId || newSessionId();
    const maxEvents = o.maxEvents || MAX_EVENTS;
    let pending = [];
    let lastTs = clock();
    let timer = null;

    function flush() {
      if (timer) { clearTimeout(timer); timer = null; }
      if (!pending.length) return false;
      const merged = mergeEvents(readStore(storage), pending, maxEvents);
      const ok = writeStore(storage, merged);
      if (ok) pending = [];
      return ok;
    }

    function schedule() {
      if (o.autoFlush === false || timer) return;
      timer = setTimeout(() => { timer = null; flush(); }, o.flushMs || 400);
    }

    function emit(eventType, payload) {
      if (!EVENT_TYPE_SET.has(eventType)) return null;
      const ts = clock();
      const gap = Math.round((ts - lastTs) / 1000);
      const duration = Math.max(0, Math.min(MAX_DURATION_SEC, gap));
      lastTs = ts;
      const event = {
        child_id: identity.child_id,
        ts: toIso(ts),
        event_type: eventType,
        payload: sanitizePayload(payload),
        session_id: sessionId,
        duration_sec: duration,
      };
      if (!isValidEvent(event)) return null;
      pending.push(event);
      schedule();
      return event;
    }

    function all() {
      return mergeEvents(readStore(storage), pending, maxEvents);
    }

    function clear() {
      pending = [];
      if (timer) { clearTimeout(timer); timer = null; }
      try { storage.removeItem(LOG_KEY); } catch (e) {}
    }

    return {
      emit,
      flush,
      all,
      clear,
      pending: () => pending.slice(),
      childId: () => identity.child_id,
      sessionId: () => sessionId,
      storage,
    };
  }

  function readAll(storage) {
    return readStore(storage);
  }

  function clearAll(storage) {
    const st = storage || defaultStorage();
    try { st.removeItem(LOG_KEY); } catch (e) {}
  }

  /* ---------------- демо-события ---------------- */

  function lcg(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function demoEvents(childId, now) {
    const rnd = lcg(20261214);
    const DAY = 86400000;
    const at = now == null ? Date.now() : now;
    const out = [];
    const kinds = ['rhythm', 'bridge', 'search', 'build'];
    let sessionNo = 0;

    function session(daysAgo, minutes, fn) {
      sessionNo++;
      const sid = 'sess_demo' + String(sessionNo).padStart(2, '0');
      let ts = at - daysAgo * DAY - minutes * 60000;
      let last = ts;
      const push = (type, payload) => {
        const gap = Math.max(1, Math.min(60, Math.round((ts - last) / 1000)));
        last = ts;
        out.push({
          child_id: childId,
          ts: toIso(ts),
          event_type: type,
          payload: sanitizePayload(payload),
          session_id: sid,
          duration_sec: gap,
        });
        ts += Math.round(20000 + rnd() * 60000);
      };
      fn(push);
    }

    // Прошлая неделя: спокойные сессии.
    for (let d = 13; d >= 8; d -= 2) {
      session(d, 24, (push) => {
        push('skin_change', { slot: 'avatar', value: 'fox' });
        push('social_interact', { npc_id: 'hedgehog', choice: 'play' });
        push('build_place', { item: 'lantern', x: 4, z: 2 });
        push('build_place', { item: 'bench', x: 6, z: 3 });
        push('task_accept', { task_kind: 'rhythm' });
        push('task_complete', { task_kind: 'rhythm' });
        push('idle_timeout', { object_type: 'lantern', seconds: 3 });
      });
    }

    // Эта неделя: больше стройки, отказы в строительных задачах, снос в конце.
    for (let d = 6; d >= 1; d -= 1) {
      session(d, 18 + Math.round(rnd() * 10), (push) => {
        const n = 2 + Math.floor(rnd() * 3);
        for (let i = 0; i < n; i++) push('build_place', { item: i % 2 ? 'house' : 'tree', x: 8 + i * 3, z: -4 + i });
        push('social_interact', { npc_id: 'frog', choice: 'ask' });
        push('skin_change', { slot: 'wall', value: 'mint' });
        push('task_accept', { task_kind: 'build', wait_sec: 34 });
        push('task_abandon', { task_kind: 'build', wait_sec: 36 });
        push('task_accept', { task_kind: 'rhythm', wait_sec: 6 });
        push('task_complete', { task_kind: 'rhythm' });
        push('idle_timeout', { object_type: 'door', seconds: 2 });
        push('idle_timeout', { object_type: 'lantern', seconds: 4 });
        if (d <= 3) {
          push('build_remove', { item: 'tree' });
          push('build_remove', { item: 'house' });
          push('build_remove', { item: 'bench' });
        }
        push('emotional_expression', { expression: 'joy', trigger: 'task_complete' });
      });
    }
    return mergeEvents([], out, MAX_EVENTS);
  }

  function seedDemo(storage, now) {
    const st = storage || defaultStorage();
    const id = ensureIdentity(st, now).child_id;
    const events = demoEvents(id, now);
    const merged = mergeEvents(readStore(st), events, MAX_EVENTS);
    writeStore(st, merged);
    return events.length;
  }

  return {
    VERSION,
    ANON_KEY,
    LOG_KEY,
    EVENT_TYPES,
    MAX_EVENTS,
    MAX_DURATION_SEC,
    newAnonId,
    newSessionId,
    ensureIdentity,
    createMemoryStorage,
    sanitizePayload,
    validateEvent,
    isValidEvent,
    createLogger,
    readAll,
    clearAll,
    mergeEvents,
    seedDemo,
    demoEvents,
  };
});
