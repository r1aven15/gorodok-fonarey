/**
 * social.js — кто ещё в городке.
 *
 * Транспорт подключается снаружи. Сейчас есть два:
 *   • BroadcastChannel — вкладки одного браузера (работает всегда, без сети);
 *   • WebRTC по коду приглашения — между устройствами (сигналинг вручную).
 *
 * Чего здесь нет и почему:
 *   • «подключение по номеру телефона» требует сервера с SMS-подтверждением.
 *     Статический сайт на GitHub Pages так не умеет — нужен бэкенд;
 *   • Web Bluetooth работает только в Chrome/Edge на Android и требует
 *     физического сопряжения. На iPhone и в Safari его нет вообще.
 * Поэтому код комнаты — единственный путь, который работает везде.
 */
(function (root, factory) {
  const api = factory();
  if (root) root.LanternSocial = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const ALPHABET = 'ACDEFGHJKLMNPQRTUVWXY34679';   // без похожих символов
  const ROOM_LEN = 4;
  const PEER_TTL = 8000;                            // мс без вестей — считаем ушедшим
  const POS_HZ = 8;

  function makeRoomCode(rand) {
    const r = rand || Math.random;
    let out = '';
    for (let i = 0; i < ROOM_LEN; i++) out += ALPHABET[Math.floor(r() * ALPHABET.length)];
    return out;
  }

  function normalizeRoom(code) {
    if (typeof code !== 'string') return null;
    const up = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (up.length !== ROOM_LEN) return null;
    for (const ch of up) if (ALPHABET.indexOf(ch) < 0) return null;
    return up;
  }

  function encode(msg) { return JSON.stringify(msg); }

  function decode(raw) {
    if (typeof raw !== 'string' || raw.length > 600) return null;
    try {
      const m = JSON.parse(raw);
      if (!m || typeof m !== 'object' || typeof m.t !== 'string') return null;
      return m;
    } catch (e) { return null; }
  }

  /* ---------------- состояние комнаты ---------------- */

  function createHub(opts) {
    const o = opts || {};
    const me = o.me || { id: 'me', name: 'Я', avatar: 'fox' };
    const now = o.now || (() => Date.now());
    const peers = new Map();
    let lastPosAt = 0;
    let send = o.send || function () {};
    let closed = false;

    const hub = {
      me,
      peers,
      room: o.room || null,

      setTransport(fn) { send = fn; },

      /* входящее сообщение от кого угодно */
      receive(raw, fromSelf) {
        if (closed) return null;
        const m = decode(raw);
        if (!m || !m.id || m.id === me.id || fromSelf) return null;

        if (m.t === 'bye') { peers.delete(m.id); return { type: 'leave', id: m.id }; }

        const prev = peers.get(m.id);
        const peer = prev || { id: m.id, name: m.name || 'Друг', avatar: m.avatar || 'fox', x: 0, z: 0, ry: 0 };
        if (typeof m.name === 'string' && m.name) peer.name = m.name.slice(0, 12);
        if (typeof m.avatar === 'string' && m.avatar) peer.avatar = m.avatar;
        if (typeof m.x === 'number' && typeof m.z === 'number') { peer.x = m.x; peer.z = m.z; }
        if (typeof m.ry === 'number') peer.ry = m.ry;
        if (m.t === 'home') {
          const h = m.home;
          peer.home = (h && typeof h.x === 'number' && typeof h.z === 'number')
            ? {
                x: Math.round(h.x * 10) / 10,
                z: Math.round(h.z * 10) / 10,
                r: +h.r || 0,
                parts: Math.max(0, Math.min(99, h.parts | 0)),
                stage: Math.max(0, Math.min(9, h.stage | 0)),
                color: String(h.color || ''),
              }
            : null;
        }
        if (typeof m.text === 'string' && m.text) {
          peer.say = { text: m.text.slice(0, 80), until: now() + 4000 };
        }
        peer.lastSeen = now();
        peers.set(m.id, peer);
        return { type: prev ? (m.t === 'hi' ? 'hello' : 'update') : 'join', id: m.id, peer };
      },

      /* убрать тех, кто молчит слишком долго */
      prune(at) {
        const t = at == null ? now() : at;
        const gone = [];
        for (const [id, p] of peers) {
          if (t - p.lastSeen > PEER_TTL) { peers.delete(id); gone.push(id); }
        }
        return gone;
      },

      hello() { send(encode({ t: 'hi', id: me.id, name: me.name, avatar: me.avatar })); },

      bye() {
        closed = true;
        send(encode({ t: 'bye', id: me.id }));
        peers.clear();
      },

      /* позиция — не чаще POS_HZ раз в секунду */
      move(x, z, ry, at) {
        const t = at == null ? now() : at;
        if (t - lastPosAt < 1000 / POS_HZ) return false;
        lastPosAt = t;
        send(encode({ t: 'pos', id: me.id, name: me.name, avatar: me.avatar, x: +x.toFixed(2), z: +z.toFixed(2), ry: +ry.toFixed(2) }));
        return true;
      },

      say(text) {
        if (!text) return;
        send(encode({ t: 'say', id: me.id, name: me.name, avatar: me.avatar, text: String(text).slice(0, 80) }));
      },

      /* свой дом: друзья видят его во дворе */
      home(h) {
        send(encode({
          t: 'home', id: me.id, name: me.name, avatar: me.avatar,
          home: h ? { x: +h.x.toFixed(2), z: +h.z.toFixed(2), r: +(h.r || 0).toFixed(2),
            parts: (h.parts || []).length, stage: h.stage | 0,
            color: String(h.color || '') } : null,
        }));
      },
    };

    return hub;
  }

  /* ---------------- транспорты ---------------- */

  function broadcastTransport(room, onMessage) {
    if (typeof BroadcastChannel !== 'function') return null;
    const ch = new BroadcastChannel('lantern-town-' + room);
    ch.onmessage = ev => onMessage(ev.data);
    return {
      kind: 'tab',
      send: msg => { try { ch.postMessage(msg); } catch (e) {} },
      close: () => { try { ch.close(); } catch (e) {} },
    };
  }

  /* WebRTC без сервера: обмен «предложением» и «ответом» через буфер обмена */
  function rtcTransport(onMessage, onState) {
    if (typeof RTCPeerConnection !== 'function') return null;
    const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    const dc = pc.createDataChannel('town', { ordered: false, maxRetransmits: 0 });
    dc.onmessage = ev => onMessage(ev.data);
    dc.onopen = () => onState && onState('open');
    dc.onclose = () => onState && onState('closed');
    pc.onconnectionstatechange = () => onState && onState(pc.connectionState);

    return {
      kind: 'rtc',
      pc,
      async offer() {
        const o = await pc.createOffer();
        await pc.setLocalDescription(o);
        await waitIce(pc);
        return btoa(JSON.stringify(pc.localDescription));
      },
      async answer(blob) {
        await pc.setRemoteDescription(JSON.parse(atob(blob)));
        const a = await pc.createAnswer();
        await pc.setLocalDescription(a);
        await waitIce(pc);
        return btoa(JSON.stringify(pc.localDescription));
      },
      async accept(blob) {
        await pc.setRemoteDescription(JSON.parse(atob(blob)));
        await waitIce(pc);
      },
      send(msg) { if (dc.readyState === 'open') dc.send(msg); },
      close() { try { dc.close(); pc.close(); } catch (e) {} },
    };
  }

  function waitIce(pc) {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise(resolve => {
      const done = () => { pc.removeEventListener('icegatheringstatechange', check); resolve(); };
      const check = () => { if (pc.iceGatheringState === 'complete') done(); };
      pc.addEventListener('icegatheringstatechange', check);
      setTimeout(done, 2500);
    });
  }

  /* Что браузер умеет — честно, без обещаний */
  /* Сеть между устройствами. Сигналинг — публичный брокер PeerJS (только
     обмен описаниями соединения), сами сообщения идут напрямую P2P по WebRTC.
     Топология «звезда»: первый в комнате — хост, он пересылает чужие сообщения. */
  function peerjsTransport(room, me, onMessage, onState) {
    if (typeof Peer !== 'function') return null;
    const HOST_ID = 'lantern-town-' + room;
    const conns = new Set();
    let peer = null, isHost = false, closed = false, tries = 0;

    const emit = (s, extra) => { if (!closed && onState) onState(s, extra); };

    function relay(raw, except) {
      for (const c of conns) {
        if (c === except || !c.open) continue;
        try { c.send(raw); } catch (e) {}
      }
    }

    function bind(conn) {
      conn.on('open', () => { conns.add(conn); emit('peer', conns.size); });
      conn.on('data', d => {
        const raw = typeof d === 'string' ? d : '';
        if (!raw) return;
        if (isHost) relay(raw, conn);
        onMessage(raw);
      });
      const drop = () => { conns.delete(conn); emit('peer', conns.size); };
      conn.on('close', drop);
      conn.on('error', drop);
    }

    function start(asHost) {
      isHost = asHost;
      peer = new Peer(asHost ? HOST_ID : undefined, { debug: 0 });
      peer.on('open', id => {
        /* соединение могло открыться раньше регистрации — не перетираем «в сети» */
        emit(conns.size ? 'peer' : (asHost ? 'host' : 'guest'), id);
      });
      peer.on('connection', c => bind(c));
      peer.on('error', err => {
        const type = err && err.type;
        if (asHost && type === 'unavailable-id') {
          /* имя хоста занято — значит, кто-то уже в комнате: идём гостем */
          try { peer.destroy(); } catch (e) {}
          conns.clear();
          start(false);
          return;
        }
        if (!asHost && type === 'peer-unavailable' && tries < 8) {
          /* хост ещё не поднялся — пробуем ещё раз */
          tries++;
          setTimeout(() => { if (!closed) { try { peer.destroy(); } catch (e) {} conns.clear(); start(false); } },
            700 + tries * 400);
          return;
        }
        emit('error', type);
      });
      if (!asHost) {
        const c = peer.connect(HOST_ID, { reliable: false });
        bind(c);
      }
    }

    start(true);

    return {
      kind: 'net',
      send(msg) {
        if (closed) return;
        if (isHost) { relay(msg, null); }
        else for (const c of conns) { if (c.open) { try { c.send(msg); } catch (e) {} } }
      },
      get host() { return isHost; },
      get size() { return conns.size; },
      close() {
        closed = true;
        for (const c of conns) { try { c.close(); } catch (e) {} }
        conns.clear();
        try { peer.destroy(); } catch (e) {}
      },
    };
  }

  function capabilities() {
    return {
      tabs: typeof BroadcastChannel === 'function',
      rtc: typeof RTCPeerConnection === 'function',
      bluetooth: typeof navigator !== 'undefined' && !!navigator.bluetooth,
      share: typeof navigator !== 'undefined' && !!navigator.share,
      net: typeof Peer === 'function',
    };
  }

  return {
    makeRoomCode,
    normalizeRoom,
    encode,
    decode,
    createHub,
    broadcastTransport,
    rtcTransport,
    peerjsTransport,
    capabilities,
    ALPHABET,
    ROOM_LEN,
    PEER_TTL,
    POS_HZ,
  };
});
