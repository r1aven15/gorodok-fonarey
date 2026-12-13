/**
 * social.spec.js — тесты комнаты и присутствия. Один набор для Node и браузера.
 * Запуск: node --test social.test.js
 */
(function (root, factory) {
  const S = root.LanternSocial
    || (typeof module === 'object' && module && module.exports ? require('./social.js') : null);
  const api = factory(S);
  if (root) root.LanternSocialSpec = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (S) {
  'use strict';

  function show(v) { try { return JSON.stringify(v); } catch (e) { return String(v); } }
  function eq(a, b, msg) {
    if (a !== b) throw new Error((msg ? msg + ': ' : '') + 'ожидалось ' + show(b) + ', получено ' + show(a));
  }
  function ok(c, msg) { if (!c) throw new Error(msg || 'условие не выполнено'); }

  /* комната на двоих без сети: сообщения складываем в массив */
  function wire(a, b) {
    a.setTransport(m => b.receive(m, false));
    b.setTransport(m => a.receive(m, false));
  }

  function hub(name, clock) {
    const sent = [];
    const h = S.createHub({ me: { id: name, name, avatar: 'fox' }, now: clock || (() => 1000) });
    h.setTransport(m => sent.push(m));
    h.sent = sent;
    return h;
  }

  function defineTests(t) {
    t('makeRoomCode: 4 символа из разрешённого алфавита', () => {
      const code = S.makeRoomCode(() => 0);
      eq(code.length, 4);
      for (const ch of code) ok(S.ALPHABET.indexOf(ch) >= 0, 'символ вне алфавита: ' + ch);
    });

    t('makeRoomCode: 500 кодов — без похожих букв (O/0, I/1, S/5)', () => {
      const bad = 'O0I1S5B8Z';
      for (let i = 0; i < 500; i++) {
        const code = S.makeRoomCode();
        for (const ch of code) ok(bad.indexOf(ch) < 0, 'плохой символ ' + ch + ' в ' + code);
      }
    });

    t('normalizeRoom: приводит к верхнему регистру и чистит мусор', () => {
      eq(S.normalizeRoom(' ac3d '), 'AC3D');
      eq(S.normalizeRoom('a-c 3d'), 'AC3D');
      eq(S.normalizeRoom('ac3'), null, 'слишком короткий');
      eq(S.normalizeRoom('ac3dx'), null, 'слишком длинный');
      eq(S.normalizeRoom('OOOO'), null, 'запрещённые символы');
      eq(S.normalizeRoom(null), null);
    });

    t('encode/decode: переживает цикл, мусор возвращает null', () => {
      const m = { t: 'pos', id: 'a', x: 1.5, z: -2 };
      eq(S.decode(S.encode(m)).x, 1.5);
      eq(S.decode('не json'), null);
      eq(S.decode('null'), null);
      eq(S.decode('{"t":1}'), null);
      eq(S.decode('x'.repeat(900)), null, 'слишком длинное сообщение');
      eq(S.decode(null), null);
    });

    t('receive: незнакомец становится join, повтор — update', () => {
      const a = hub('a');
      const first = a.receive(S.encode({ t: 'hi', id: 'b', name: 'Тимур', avatar: 'bear' }), false);
      eq(first.type, 'join');
      eq(a.peers.get('b').name, 'Тимур');
      const second = a.receive(S.encode({ t: 'pos', id: 'b', x: 3, z: 4 }), false);
      eq(second.type, 'update');
      eq(a.peers.get('b').x, 3);
    });

    t('receive: свои сообщения и чужие id игнорируются', () => {
      const a = hub('a');
      eq(a.receive(S.encode({ t: 'pos', id: 'a', x: 1, z: 1 }), false), null, 'своё id');
      eq(a.receive(S.encode({ t: 'pos', id: 'c', x: 1, z: 1 }), true), null, 'fromSelf');
      eq(a.peers.size, 0);
    });

    t('receive: bye убирает соседа', () => {
      const a = hub('a');
      a.receive(S.encode({ t: 'hi', id: 'b', name: 'Ася' }), false);
      const r = a.receive(S.encode({ t: 'bye', id: 'b' }), false);
      eq(r.type, 'leave');
      eq(a.peers.size, 0);
    });

    t('receive: реплика живёт 4 секунды', () => {
      let clock = 1000;
      const a = S.createHub({ me: { id: 'a', name: 'a' }, now: () => clock });
      a.receive(S.encode({ t: 'say', id: 'b', text: 'Привет!' }), false);
      eq(a.peers.get('b').say.text, 'Привет!');
      clock = 2000;
      ok(a.peers.get('b').say.until > clock, 'должна быть ещё видна');
      clock = 6000;
      ok(a.peers.get('b').say.until < clock, 'должна погаснуть');
    });

    t('prune: молчащего 8 секунд убираем, активного оставляем', () => {
      let clock = 1000;
      const a = S.createHub({ me: { id: 'a', name: 'a' }, now: () => clock });
      a.receive(S.encode({ t: 'hi', id: 'quiet', name: 'Тихий' }), false);
      clock = 5000;
      a.receive(S.encode({ t: 'pos', id: 'loud', x: 1, z: 1 }), false);
      clock = 12000;
      const gone = a.prune();
      eq(gone.length, 1);
      eq(gone[0], 'quiet');
      ok(a.peers.has('loud'), 'активный должен остаться');
    });

    t('move: не чаще 8 раз в секунду', () => {
      let clock = 0;
      const a = S.createHub({ me: { id: 'a', name: 'a' }, now: () => clock });
      const sent = [];
      a.setTransport(m => sent.push(m));
      let accepted = 0;
      for (let i = 0; i < 40; i++) { clock = i * 25; if (a.move(i, i, 0)) accepted++; }
      ok(accepted <= 9, 'слишком много пакетов: ' + accepted);
      ok(accepted >= 7, 'слишком мало пакетов: ' + accepted);
    });

    t('комната на двоих: оба видят друг друга', () => {
      const a = hub('a'), b = hub('b');
      wire(a, b);
      a.hello(); b.hello();
      ok(a.peers.has('b'), 'a видит b');
      ok(b.peers.has('a'), 'b видит a');
      eq(a.peers.get('b').name, 'b');
    });

    t('комната: позиция доходит и обрезается по точности', () => {
      let clock = 0;
      const a = S.createHub({ me: { id: 'a', name: 'a' }, now: () => clock });
      const b = S.createHub({ me: { id: 'b', name: 'b' }, now: () => clock });
      wire(a, b);
      clock = 1000;
      a.move(12.34567, -7.89123, 1.23456);
      const p = b.peers.get('a');
      ok(p, 'позиция должна дойти');
      eq(p.x, 12.35);
      eq(p.z, -7.89);
    });

    t('уход одного не ломает второго', () => {
      const a = hub('a'), b = hub('b');
      wire(a, b);
      a.hello(); b.hello();
      b.bye();
      eq(a.peers.size, 0);
      eq(b.peers.size, 0);
    });

    t('capabilities: отдаёт только булевы значения', () => {
      const c = S.capabilities();
      Object.keys(c).forEach(k => eq(typeof c[k], 'boolean', k));
      ok('bluetooth' in c, 'статус блютуза должен быть виден честно');
    });


    t('дом: сосед видит этап, координаты и цвет', () => {
      const a = hub('a'), b = hub('b');
      wire(a, b);
      a.home({ x: 3.21, z: -4.5, r: 1.234, stage: 4, color: '#8a6642' });
      const peer = b.peers.get('a');
      ok(peer && peer.home, 'дом должен доехать до соседа');
      eq(peer.home.stage, 4);
      eq(peer.home.x, 3.2);
      eq(peer.home.r, 1.23);
      eq(peer.home.color, '#8a6642');
    });

    t('дом: сосед видит число поставленных блоков', () => {
      const a = hub('a'), b = hub('b');
      wire(a, b);
      a.home({ x: 1, z: 1, parts: [0, 1, 2, 3, 4, 5, 6, 7], stage: 2, color: '#8a6642' });
      eq(b.peers.get('a').home.parts, 8, 'восемь блоков доехали');
      a.home({ x: 1, z: 1, parts: [], stage: 0 });
      eq(b.peers.get('a').home.parts, 0, 'дом без блоков — ноль');
    });

    t('дом: мусор в поле home не ломает соседа', () => {
      const b = hub('b');
      b.receive(S.encode({ t: 'home', id: 'a', home: { x: 'нет', z: null } }), false);
      eq(b.peers.get('a').home, null);
      b.receive(S.encode({ t: 'home', id: 'a', home: { x: 1, z: 2, stage: 99 } }), false);
      eq(b.peers.get('a').home.stage, 9);
      b.receive(S.encode({ t: 'home', id: 'a', home: { x: 1, z: 2, parts: 999 } }), false);
      eq(b.peers.get('a').home.parts, 99);
      b.receive(S.encode({ t: 'home', id: 'a', home: { x: 1, z: 2, parts: 'junk' } }), false);
      eq(b.peers.get('a').home.parts, 0);
    });

    t('дом: уход из комнаты снимает дом вместе с игроком', () => {
      const a = hub('a'), b = hub('b');
      wire(a, b);
      a.home({ x: 1, z: 1, stage: 2 });
      eq(b.peers.size, 1);
      a.bye();
      eq(b.peers.size, 0);
    });

    t('peerjsTransport: без библиотеки Peer честно отдаёт null', () => {
      const saved = globalThis.Peer;
      globalThis.Peer = undefined;
      try {
        eq(S.peerjsTransport('ABCD', { id: 'x' }, () => {}, () => {}), null);
      } finally {
        globalThis.Peer = saved;
      }
    });

    t('capabilities: статус сети — булев', () => {
      eq(typeof S.capabilities().net, 'boolean');
    });

    t('rtcTransport: в среде без WebRTC возвращает null, а не падает', () => {
      const saved = globalThis.RTCPeerConnection;
      globalThis.RTCPeerConnection = undefined;
      try {
        eq(S.rtcTransport(() => {}, () => {}), null);
      } finally {
        globalThis.RTCPeerConnection = saved;
      }
    });
  }

  return { defineTests };
});
