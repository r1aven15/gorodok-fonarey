/**
 * life.js — жизнь городка: население, поведение, разговоры.
 *
 * Здесь нет three.js и DOM: только числа и строки. Поэтому это тестируется
 * в Node (`node --test life.spec.js`) и одинаково работает в браузере.
 *
 * Модель:
 *   • у каждого ребёнка есть характер, настроение и энергия;
 *   • ребёнок выбирает место (костёр, колодец, пруд, фонарь), идёт туда,
 *     стоит, потом идёт дальше — как в настоящем дворе;
 *   • двое стоящих рядом знакомятся и начинают болтать;
 *   • ближе к ночи детей становится меньше, остаются «совы»;
 *   • игрок может подойти и поговорить; дружба запоминается между сессиями.
 */
(function (root, factory) {
  const api = factory();
  if (root) root.LanternLife = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ---------------- случайность ---------------- */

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

  const pick = (rng, arr) => arr[Math.floor(rng() * arr.length) % arr.length];

  /* ---------------- кто живёт в городке ---------------- */

  const NAMES = [
    'Мила', 'Тимур', 'Ася', 'Костя', 'Нина', 'Лёва', 'Даша', 'Марк',
    'Соня', 'Илья', 'Вера', 'Гоша', 'Аля', 'Рома', 'Юля', 'Сева',
    'Феня', 'Дима', 'Лера', 'Тёма',
  ];

  const CRITTER_IDS = ['fox', 'bear', 'rabbit', 'panda', 'penguin', 'owl'];

  const PERSONALITIES = {
    playful: {
      name: 'озорной',
      speed: 1.25,
      chatChance: 0.9,
      replies: [
        'Давай наперегонки до костра!',
        'Я знаю место, где светлячков больше всего!',
        'Догоняй, я первый!',
      ],
    },
    curious: {
      name: 'любопытный',
      speed: 1.0,
      chatChance: 0.8,
      replies: [
        'Я ищу, куда спрятался ёжик.',
        'А ты видел, что в пруду кто-то живёт?',
        'Хочу посчитать все фонари в городке.',
      ],
    },
    shy: {
      name: 'стеснительный',
      speed: 0.85,
      chatChance: 0.45,
      replies: [
        'Я... я просто смотрю на фонари.',
        'Можно я постою рядом?',
        'Тут тихо. Мне нравится.',
      ],
    },
    calm: {
      name: 'спокойный',
      speed: 0.9,
      chatChance: 0.6,
      replies: [
        'Хороший вечер сегодня.',
        'Я люблю сидеть у костра.',
        'Посидим немного?',
      ],
    },
  };

  const PHRASES = {
    greet: ['Привет!', 'О, привет!', 'Здравствуй!', 'Ты тоже гуляешь?', 'Привет-привет!'],
    play: ['Догоняй!', 'Давай в прятки!', 'Кто быстрее до фонтана?', 'Смотри, что я нашёл!'],
    lantern: ['Фонарики красивые, да?', 'Я уже зажёг три!', 'А ты сколько зажёг?', 'Мой фонарь самый яркий.'],
    night: ['Уже поздно, а спать не хочется.', 'Смотри, звёзды!', 'Мама скоро позовёт домой.', 'Костёр тёплый.'],
    shy: ['...привет.', 'Я тебя раньше не видел.', 'Можно с вами?'],
    question: ['А ты откуда?', 'А у тебя есть домашний зверёк?', 'А что ты любишь есть?'],
    answer: ['Здорово!', 'Правда?', 'Ого!', 'И у меня тоже!'],
  };

  /* ---------------- где собираются ---------------- */

  /* Места — открытые площадки. Вес — насколько там людно в этот час. */
  const SPOTS = [
    { id: 'fire',    x: 0,   z: 9,   kind: 'sit',    w: 3.0, hours: [17, 24] },
    { id: 'well',    x: -7,  z: -4,  kind: 'idle',   w: 2.0, hours: [8, 24] },
    { id: 'plaza-n', x: 0,   z: -8,  kind: 'idle',   w: 2.2, hours: [8, 24] },
    { id: 'plaza-e', x: 9,   z: 2,   kind: 'idle',   w: 1.8, hours: [8, 24] },
    { id: 'plaza-w', x: -9,  z: 3,   kind: 'idle',   w: 1.8, hours: [8, 24] },
    { id: 'garden',  x: -26, z: 14,  kind: 'idle',   w: 2.0, hours: [9, 22] },
    { id: 'garden2', x: -22, z: 9,   kind: 'idle',   w: 1.4, hours: [9, 22] },
    { id: 'pond',    x: 27,  z: 15,  kind: 'idle',   w: 2.2, hours: [9, 23] },
    { id: 'pond2',   x: 23,  z: 10,  kind: 'idle',   w: 1.4, hours: [9, 23] },
    { id: 'bench',   x: 14,  z: -6,  kind: 'sit',    w: 1.6, hours: [10, 24] },
    { id: 'hill',    x: -5,  z: -31, kind: 'idle',   w: 1.2, hours: [12, 22] },
    { id: 'bridge',  x: -2,  z: 29,  kind: 'idle',   w: 1.5, hours: [10, 23] },
    { id: 'mill',    x: -46, z: -14, kind: 'idle',   w: 2.0, hours: [10, 23] },
    { id: 'mill2',   x: -42, z: -8,  kind: 'idle',   w: 1.4, hours: [10, 23] },
    { id: 'grove',   x: 36,  z: 40,  kind: 'idle',   w: 2.0, hours: [9, 23] },
    { id: 'grove2',  x: 31,  z: 35,  kind: 'idle',   w: 1.4, hours: [9, 23] },
    { id: 'craft',   x: 31,  z: -18, kind: 'idle',   w: 1.8, hours: [9, 22] },
    { id: 'plaza-nw', x: -18, z: -6, kind: 'idle',   w: 1.3, hours: [8, 24] },
  ];

  const WORLD_R = 62;

  function spotsFor(hour) {
    const h = ((hour % 24) + 24) % 24;
    const out = SPOTS.filter(s => h >= s.hours[0] && h < s.hours[1]);
    return out.length ? out : SPOTS.slice(0, 3);
  }

  function weightedSpot(rng, hour) {
    const list = spotsFor(hour);
    let total = 0;
    for (const s of list) total += s.w;
    let r = rng() * total;
    for (const s of list) {
      r -= s.w;
      if (r <= 0) return s;
    }
    return list[list.length - 1];
  }

  /* Сколько детей гуляет в этот час. Ночью остаются только совы. */
  function crowdSize(hour) {
    const h = ((hour % 24) + 24) % 24;
    if (h >= 22 || h < 7) return 3;
    if (h >= 19) return 12;
    if (h >= 16) return 18;
    if (h >= 12) return 15;
    return 9;
  }

  /* ---------------- население ---------------- */

  function createPopulation(opts) {
    const o = opts || {};
    const seed = o.seed == null ? 20260101 : o.seed;
    const rng = mulberry32(seed);
    const count = o.count || 14;
    const hour = o.hour == null ? 18 : o.hour;
    const known = o.known || {};       // { name: { friendship, lastSeen } }
    const names = NAMES.slice();
    const kids = [];

    for (let i = 0; i < count && names.length; i++) {
      const name = names.splice(Math.floor(rng() * names.length), 1)[0];
      const keys = Object.keys(PERSONALITIES);
      const personality = keys[Math.floor(rng() * keys.length)];
      const spot = weightedSpot(rng, hour);
      const mem = known[name] || null;
      kids.push({
        id: 'kid_' + i,
        name,
        critter: CRITTER_IDS[Math.floor(rng() * CRITTER_IDS.length)],
        personality,
        mood: pick(rng, ['calm', 'happy', 'curious', 'shy', 'tired']),
        energy: 0.5 + rng() * 0.5,
        x: spot.x + (rng() - 0.5) * 4,
        z: spot.z + (rng() - 0.5) * 4,
        tx: spot.x,
        tz: spot.z,
        state: 'idle',
        timer: rng() * 2,
        chatCd: 0,
        facing: rng() * Math.PI * 2,
        speed: PERSONALITIES[personality].speed * (0.85 + rng() * 0.3),
        phase: rng() * 6,
        partner: null,
        say: null,
        friendship: mem ? mem.friendship || 0 : 0,
        met: !!mem,
      });
    }

    return { kids, rng, hour, seed, events: [] };
  }

  /* ---------------- шаг симуляции ---------------- */

  const CHAT_RANGE = 6.5;
  const SEPARATION = 1.15;

  function say(kid, kind, rng, ttl) {
    kid.say = { text: pick(rng, PHRASES[kind] || PHRASES.greet), ttl: ttl || 4, kind };
  }

  function step(pop, dt, ctx) {
    const c = ctx || {};
    const player = c.player || { x: 0, z: 0 };
    const hour = c.hour == null ? pop.hour : c.hour;
    const events = [];
    pop.events.length = 0;

    /* 1. решение: куда идти и чем заняться */
    for (const k of pop.kids) {
      if (k.say) { k.say.ttl -= dt; if (k.say.ttl <= 0) k.say = null; }
      if (k.chatCd > 0) k.chatCd -= dt;

      if (k.state === 'chat') {
        k.timer -= dt;
        if (k.partner) {
          const p = pop.kids.find(o => o.id === k.partner);
          if (p) {
            k.facing = Math.atan2(p.x - k.x, p.z - k.z);
            if (!k.say && pop.rng() < dt * 0.35) say(k, pop.rng() < 0.5 ? 'answer' : 'greet', pop.rng);
          }
        }
        if (k.timer <= 0) {
          /* после разговора — пауза: иначе пара бесконечно болтает на одном месте */
          if (k.partner) {
            const p = pop.kids.find(o => o.id === k.partner);
            if (p && p.partner === k.id) {
              p.partner = null;
              p.state = 'idle';
              p.timer = 0.2 + pop.rng() * 0.6;
              p.chatCd = 10 + pop.rng() * 12;
            }
          }
          k.partner = null;
          k.state = 'idle';
          k.timer = 0.2 + pop.rng() * 0.6;
          k.chatCd = 10 + pop.rng() * 12;
        }
        continue;
      }

      if (k.state === 'idle') {
        k.timer -= dt;
        if (k.timer > 0) continue;
        /* Иногда идём не к месту, а к другому ребёнку: в большом городке
           иначе все расходятся поодиночке и никто ни с кем не знакомится. */
        let tx = null, tz = null;
        if (pop.rng() < 0.45 && pop.kids.length > 1) {
          const idx = Math.floor(pop.rng() * pop.kids.length) % pop.kids.length;
          const other = pop.kids[idx] === k ? pop.kids[(idx + 1) % pop.kids.length] : pop.kids[idx];
          if (other && other !== k) {
            tx = other.x + (pop.rng() - 0.5) * 4;
            tz = other.z + (pop.rng() - 0.5) * 4;
          }
        }
        if (tx == null) {
          /* ищем место подальше: иначе ребёнок топчется у той же лавочки */
          let spot = weightedSpot(pop.rng, hour);
          for (let tries = 0; tries < 4; tries++) {
            if (Math.hypot(spot.x - k.x, spot.z - k.z) > 6) break;
            spot = weightedSpot(pop.rng, hour);
          }
          tx = spot.x + (pop.rng() - 0.5) * 3;
          tz = spot.z + (pop.rng() - 0.5) * 3;
        }
        k.tx = tx;
        k.tz = tz;
        k.state = 'walk';
        continue;
      }

      /* walk */
      const dx = k.tx - k.x, dz = k.tz - k.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.35) {
        k.state = 'idle';
        k.timer = 1.2 + pop.rng() * 4;
        events.push({ type: 'arrive', kid: k.id });
        continue;
      }
      const stepLen = k.speed * dt;
      k.x += dx / d * stepLen;
      k.z += dz / d * stepLen;
      k.facing = Math.atan2(dx, dz);
      k.phase += dt * k.speed * 3.2;
    }

    /* 2. расталкивание, чтобы не стояли друг в друге */
    const kids = pop.kids;
    for (let i = 0; i < kids.length; i++) {
      for (let j = i + 1; j < kids.length; j++) {
        const a = kids[i], b = kids[j];
        let dx = b.x - a.x, dz = b.z - a.z;
        let d2 = dx * dx + dz * dz;
        if (d2 >= SEPARATION * SEPARATION) continue;
        if (d2 < 1e-9) {
          /* ровно совпали — расталкиваем в детерминированном направлении */
          const ang = (i * 2.399963 + j * 0.7) % (Math.PI * 2);
          dx = Math.cos(ang); dz = Math.sin(ang); d2 = 1;
        }
        const d = Math.sqrt(d2) || 0.001;
        const push = (SEPARATION - d) * 0.5;
        dx /= d; dz /= d;
        a.x -= dx * push; a.z -= dz * push;
        b.x += dx * push; b.z += dz * push;
      }
    }

    /* 3. границы мира */
    for (const k of kids) {
      const r = Math.hypot(k.x, k.z);
      if (r > WORLD_R) { k.x *= WORLD_R / r; k.z *= WORLD_R / r; }
    }

    /* 4. «режиссёр общения»: сводим стоящих рядом */
    const idle = kids.filter(k => k.state === 'idle' && !k.partner && !(k.chatCd > 0));
    for (let i = 0; i < idle.length; i++) {
      const a = idle[i];
      if (a.partner) continue;
      for (let j = i + 1; j < idle.length; j++) {
        const b = idle[j];
        if (b.partner) continue;
        const d = Math.hypot(b.x - a.x, b.z - a.z);
        if (d > CHAT_RANGE) continue;
        const chance = (PERSONALITIES[a.personality].chatChance + PERSONALITIES[b.personality].chatChance) / 2;
        if (pop.rng() > chance) continue;
        const dur = 3 + pop.rng() * 4;
        a.state = b.state = 'chat';
        a.partner = b.id; b.partner = a.id;
        a.timer = b.timer = dur;
        a.facing = Math.atan2(b.x - a.x, b.z - a.z);
        b.facing = Math.atan2(a.x - b.x, a.z - b.z);
        say(a, 'greet', pop.rng, dur);
        say(b, 'answer', pop.rng, dur);
        events.push({ type: 'chat', a: a.id, b: b.id });
        break;
      }
    }

    /* 5. приветствие игрока: если подошёл близко — здороваются */
    for (const k of kids) {
      const d = Math.hypot(k.x - player.x, k.z - player.z);
      if (d < 3.2 && !k.say && k.state !== 'chat' && pop.rng() < dt * 1.4) {
        say(k, k.friendship > 0 ? 'greet' : 'shy', pop.rng);
        k.facing = Math.atan2(player.x - k.x, player.z - k.z);
      }
    }

    pop.hour = hour;
    pop.events = events;
    return events;
  }

  /* ---------------- разговор с игроком ---------------- */

  const CHOICES = [
    { id: 'play', label: 'Давай играть' },
    { id: 'ask', label: 'Что ты тут делаешь?' },
    { id: 'bye', label: 'Пока!' },
  ];

  function openDialogue(pop, kidId) {
    const k = pop.kids.find(x => x.id === kidId);
    if (!k) return null;
    let hello;
    if (k.friendship >= 3) hello = 'Ура, ты пришёл! Я тебя ждал.';
    else if (k.friendship > 0) hello = 'О, привет! Снова ты.';
    else hello = pick(pop.rng, ['Привет! Ты новенький?', 'Привет. Я ' + k.name + '.', 'Ой... привет.']);

    k.say = { text: hello, ttl: 5, kind: 'greet' };
    return { kidId: k.id, name: k.name, hello, choices: CHOICES.slice() };
  }

  function answer(pop, kidId, choiceId) {
    const k = pop.kids.find(x => x.id === kidId);
    if (!k) return null;
    const p = PERSONALITIES[k.personality];
    let text, delta = 0;

    if (choiceId === 'play') {
      text = pick(pop.rng, p.replies);
      delta = 1;
    } else if (choiceId === 'ask') {
      text = pick(pop.rng, ['Я гуляю. Тут всегда кто-то есть.', 'Жду, когда зажгут большой фонарь.', 'Смотрю на пруд, там светлячки.']);
      delta = 1;
    } else {
      text = pick(pop.rng, ['Пока!', 'Ещё увидимся!', 'Приходи завтра.']);
      delta = 0;
    }

    k.friendship = Math.min(9, k.friendship + delta);
    k.met = true;
    k.say = { text, ttl: 4.5, kind: choiceId };
    if (delta > 0) {
      k.state = 'idle';
      k.timer = Math.max(k.timer, 2);
    }
    return { kidId: k.id, name: k.name, text, friendship: k.friendship, delta };
  }

  /* ---------------- сохранение памяти ---------------- */

  function memory(pop) {
    const out = {};
    for (const k of pop.kids) {
      if (!k.met && k.friendship === 0) continue;
      out[k.name] = { friendship: k.friendship, lastSeen: Date.now() };
    }
    return out;
  }

  function friendCount(pop) {
    return pop.kids.filter(k => k.met).length;
  }

  return {
    createPopulation,
    step,
    openDialogue,
    answer,
    memory,
    friendCount,
    crowdSize,
    spotsFor,
    weightedSpot,
    pickPhrase: (rng, kind) => pick(rng, PHRASES[kind] || PHRASES.greet),
    mulberry32,
    NAMES,
    PHRASES,
    PERSONALITIES,
    SPOTS,
    CHOICES,
    WORLD_R,
    CHAT_RANGE,
    SEPARATION,
  };
});
