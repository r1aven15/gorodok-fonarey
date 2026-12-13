/**
 * life.spec.js — тесты жизни городка. Один набор для Node и браузера.
 * Запуск: node --test life.test.js
 */
(function (root, factory) {
  const Life = root.LanternLife
    || (typeof module === 'object' && module && module.exports ? require('./life.js') : null);
  const api = factory(Life);
  if (root) root.LanternLifeSpec = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Life) {
  'use strict';

  function show(v) { try { return JSON.stringify(v); } catch (e) { return String(v); } }
  function eq(a, b, msg) {
    if (a !== b) throw new Error((msg ? msg + ': ' : '') + 'ожидалось ' + show(b) + ', получено ' + show(a));
  }
  function ok(c, msg) { if (!c) throw new Error(msg || 'условие не выполнено'); }
  function near(a, b, eps, msg) {
    if (Math.abs(a - b) > (eps || 1e-6)) throw new Error((msg || '') + ': ' + a + ' != ' + b);
  }

  function run(pop, seconds, ctx) {
    const dt = 1 / 30;
    const n = Math.round(seconds / dt);
    for (let i = 0; i < n; i++) Life.step(pop, dt, ctx || { hour: 19, player: { x: 0, z: 0 } });
    return pop;
  }

  function defineTests(t) {
    /* --- детерминизм --- */
    t('createPopulation: одинаковый seed → одинаковый городок', () => {
      const a = Life.createPopulation({ seed: 42 });
      const b = Life.createPopulation({ seed: 42 });
      eq(a.kids.length, b.kids.length);
      for (let i = 0; i < a.kids.length; i++) {
        eq(a.kids[i].name, b.kids[i].name, 'имя #' + i);
        eq(a.kids[i].critter, b.kids[i].critter, 'зверёк #' + i);
        near(a.kids[i].x, b.kids[i].x, 1e-9, 'x #' + i);
        near(a.kids[i].z, b.kids[i].z, 1e-9, 'z #' + i);
      }
    });

    t('createPopulation: разные seed → разные городки', () => {
      const a = Life.createPopulation({ seed: 1 });
      const b = Life.createPopulation({ seed: 2 });
      const namesA = a.kids.map(k => k.name).join();
      const namesB = b.kids.map(k => k.name).join();
      ok(namesA !== namesB, 'наборы имён не должны совпадать');
    });

    t('createPopulation: имена не повторяются, все в пределах мира', () => {
      const p = Life.createPopulation({ seed: 7, count: 14 });
      const uniq = new Set(p.kids.map(k => k.name));
      eq(uniq.size, p.kids.length, 'дубли имён');
      for (const k of p.kids) {
        ok(Math.hypot(k.x, k.z) <= Life.WORLD_R, 'ребёнок вне мира: ' + k.name);
      }
    });

    /* --- движение --- */
    t('step: дети реально ходят, а не стоят на месте', () => {
      const p = Life.createPopulation({ seed: 5 });
      const before = p.kids.map(k => [k.x, k.z]);
      run(p, 12, { hour: 19, player: { x: 0, z: 0 } });
      let moved = 0;
      p.kids.forEach((k, i) => {
        if (Math.hypot(k.x - before[i][0], k.z - before[i][1]) > 1) moved++;
      });
      ok(moved >= p.kids.length / 2, 'сдвинулись только ' + moved + ' из ' + p.kids.length);
    });

    t('step: idle → walk по истечении таймера', () => {
      const p = Life.createPopulation({ seed: 9 });
      const k = p.kids[0];
      k.state = 'idle'; k.timer = 0;
      Life.step(p, 0.1, { hour: 19, player: { x: 99, z: 99 } });
      eq(k.state, 'walk');
      ok(Math.hypot(k.tx - k.x, k.tz - k.z) > 0.1, 'должна быть цель');
    });

    t('step: дошёл до цели → idle и таймер ожидания', () => {
      const p = Life.createPopulation({ seed: 9 });
      const k = p.kids[0];
      k.state = 'walk'; k.tx = k.x + 0.1; k.tz = k.z;
      Life.step(p, 0.5, { hour: 19, player: { x: 99, z: 99 } });
      eq(k.state, 'idle');
      ok(k.timer > 1, 'должен ждать на месте');
    });

    /* --- физика толпы --- */
    t('step: дети не слипаются в одну точку', () => {
      const p = Life.createPopulation({ seed: 11 });
      /* ставим всех в одну точку — расталкивание обязано развести */
      p.kids.forEach(k => { k.x = 0; k.z = 0; k.state = 'idle'; k.timer = 99; });
      for (let i = 0; i < 30; i++) Life.step(p, 0.05, { hour: 19, player: { x: 99, z: 99 } });
      for (let i = 0; i < p.kids.length; i++) {
        for (let j = i + 1; j < p.kids.length; j++) {
          const d = Math.hypot(p.kids[i].x - p.kids[j].x, p.kids[i].z - p.kids[j].z);
          ok(d > 0.01, 'двое в одной точке: ' + d);
        }
      }
    });

    t('step: за 3 минуты никто не выходит за границу мира', () => {
      const p = Life.createPopulation({ seed: 13 });
      run(p, 180, { hour: 20, player: { x: 0, z: 0 } });
      for (const k of p.kids) {
        ok(Math.hypot(k.x, k.z) <= Life.WORLD_R + 1e-6, 'вышел за границу: ' + k.name);
      }
    });

    /* --- общение --- */
    t('step: двое рядом начинают разговор, партнёр взаимный', () => {
      const p = Life.createPopulation({ seed: 3, count: 2 });
      const [a, b] = p.kids;
      a.x = 0; a.z = 0; b.x = 1; b.z = 0;
      a.state = b.state = 'idle';
      a.timer = b.timer = 3;
      p.rng = () => 0;           // всегда соглашаются и выбирают первую фразу
      Life.step(p, 0.05, { hour: 19, player: { x: 99, z: 99 } });
      eq(a.state, 'chat');
      eq(b.state, 'chat');
      eq(a.partner, b.id);
      eq(b.partner, a.id);
      ok(a.say && a.say.text, 'должна быть реплика');
    });

    t('step: разговор заканчивается и партнёр отпускается', () => {
      const p = Life.createPopulation({ seed: 3, count: 2 });
      const [a, b] = p.kids;
      a.x = 0; a.z = 0; b.x = 1; b.z = 0;
      a.state = b.state = 'idle'; a.timer = b.timer = 3;
      p.rng = () => 0;
      Life.step(p, 0.05, { hour: 19, player: { x: 99, z: 99 } });
      p.rng = () => 0.999;       // больше не знакомятся — проверяем именно завершение
      for (let i = 0; i < 400; i++) Life.step(p, 1 / 30, { hour: 19, player: { x: 99, z: 99 } });
      eq(a.partner, null);
      eq(b.partner, null);
      ok(a.state !== 'chat' && b.state !== 'chat', 'разговор должен закончиться');
    });

    t('step: дети здороваются, когда игрок подходит близко', () => {
      const p = Life.createPopulation({ seed: 4, count: 3 });
      const k = p.kids[0];
      k.x = 0; k.z = 0; k.state = 'idle'; k.timer = 99; k.say = null;
      p.rng = () => 0;
      for (let i = 0; i < 60; i++) Life.step(p, 1 / 30, { hour: 19, player: { x: 1, z: 0 } });
      ok(k.say && k.say.text, 'ребёнок должен отреагировать на игрока');
    });

    /* --- реплики --- */
    t('реплики всегда берутся из банка фраз', () => {
      const p = Life.createPopulation({ seed: 8 });
      const all = new Set();
      Object.values(Life.PHRASES).forEach(list => list.forEach(x => all.add(x)));
      const seen = new Set();
      for (let i = 0; i < 60 * 60; i++) {
        Life.step(p, 1 / 60, { hour: 19, player: { x: 0, z: 0 } });
        for (const k of p.kids) {
          if (!k.say) continue;
          ok(all.has(k.say.text), 'фраза не из банка: ' + k.say.text);
          seen.add(k.say.text);
        }
      }
      ok(seen.size > 0, 'за минуту никто ничего не сказал');
    });

    t('большой городок: дети всё равно находят друг друга', () => {
      const p = Life.createPopulation({ seed: 11, count: 18, hour: 17 });
      let chats = 0;
      for (let i = 0; i < 120 * 60; i++) {
        Life.step(p, 1 / 60, { hour: 17, player: { x: 0, z: 0 } });
        chats += p.events.filter(e => e.type === 'chat').length;
      }
      ok(chats >= 5, 'за две минуты должно быть несколько разговоров, а было ' + chats);
    });

    t('pickPhrase: неизвестный тип не падает', () => {
      const rng = Life.mulberry32(1);
      ok(typeof Life.pickPhrase(rng, 'nonsense') === 'string');
    });

    /* --- расписание --- */
    t('crowdSize: ночью детей меньше, чем вечером', () => {
      ok(Life.crowdSize(23) < Life.crowdSize(20), 'ночь 23 vs вечер 20');
      ok(Life.crowdSize(3) < Life.crowdSize(17), 'ночь 3 vs день 17');
      ok(Life.crowdSize(23) <= 4, 'ночью на улице почти никого: ' + Life.crowdSize(23));
      ok(Life.crowdSize(17) >= 12, 'днём городок полный: ' + Life.crowdSize(17));
    });

    t('spotsFor: костёр доступен вечером и недоступен утром', () => {
      const evening = Life.spotsFor(20).map(s => s.id);
      const morning = Life.spotsFor(10).map(s => s.id);
      ok(evening.indexOf('fire') >= 0, 'вечером костёр должен быть');
      ok(morning.indexOf('fire') < 0, 'утром костра быть не должно');
      ok(Life.spotsFor(10).length > 0, 'список мест не должен быть пустым');
    });

    /* --- разговор с игроком --- */
    t('openDialogue: приветствие зависит от дружбы', () => {
      const p = Life.createPopulation({ seed: 6, count: 1 });
      const k = p.kids[0];
      k.friendship = 0;
      const cold = Life.openDialogue(p, k.id);
      k.friendship = 4;
      const warm = Life.openDialogue(p, k.id);
      ok(cold.hello !== warm.hello, 'приветствия должны отличаться');
      ok(/Ура/.test(warm.hello), 'другу — тёплое приветствие');
      eq(cold.choices.length, 3);
    });

    t('answer: «давай играть» повышает дружбу, «пока» — нет', () => {
      const p = Life.createPopulation({ seed: 6, count: 1 });
      const k = p.kids[0];
      k.friendship = 0;
      const r1 = Life.answer(p, k.id, 'play');
      eq(r1.delta, 1);
      eq(k.friendship, 1);
      Life.answer(p, k.id, 'bye');
      eq(k.friendship, 1, 'прощание не меняет дружбу');
      ok(k.met, 'после разговора ребёнок знаком');
    });

    t('answer: дружба не превышает 9', () => {
      const p = Life.createPopulation({ seed: 6, count: 1 });
      const k = p.kids[0];
      k.friendship = 9;
      Life.answer(p, k.id, 'play');
      eq(k.friendship, 9);
    });

    t('answer: неизвестный ребёнок → null, без исключения', () => {
      const p = Life.createPopulation({ seed: 6, count: 1 });
      eq(Life.answer(p, 'nobody', 'play'), null);
      eq(Life.openDialogue(p, 'nobody'), null);
    });

    /* --- память --- */
    t('memory: запоминает только знакомых, friendCount считает их', () => {
      const p = Life.createPopulation({ seed: 12, count: 4 });
      p.kids[0].met = true; p.kids[0].friendship = 2;
      p.kids[1].met = false; p.kids[1].friendship = 0;
      p.kids[2].met = true; p.kids[2].friendship = 0;
      const m = Life.memory(p);
      eq(Object.keys(m).length, 2);
      eq(m[p.kids[0].name].friendship, 2);
      eq(Life.friendCount(p), 2);
    });

    t('память переживает перезапуск: знакомый приходит с прежней дружбой', () => {
      const first = Life.createPopulation({ seed: 15, count: 3 });
      const name = first.kids[0].name;
      first.kids[0].met = true;
      first.kids[0].friendship = 5;
      const mem = Life.memory(first);

      const second = Life.createPopulation({ seed: 15, count: 3, known: mem });
      const same = second.kids.find(k => k.name === name);
      ok(same, 'тот же ребёнок должен быть в новом городке');
      eq(same.friendship, 5);
      eq(same.met, true);
    });

    /* --- производительность --- */
    t('производительность: 14 детей × 600 шагов укладываются в бюджет кадра', () => {
      const p = Life.createPopulation({ seed: 21, count: 14 });
      const t0 = Date.now();
      run(p, 20, { hour: 19, player: { x: 0, z: 0 } });
      const ms = Date.now() - t0;
      ok(ms < 400, 'слишком долго: ' + ms + ' мс на 600 шагов');
    });
  }

  return { defineTests };
});
