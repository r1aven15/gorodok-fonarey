'use strict';

/* ============================================================
   Городок Фонарей — прототип
   Один файл, без зависимостей. Данные — только localStorage.
   ============================================================ */

const STORE_KEY = 'lantern.v1';
const AGE_LABEL = { '4-6': '4–6 лет', '7-9': '7–9 лет', '10-12': '10–12 лет', '13+': '13+' };
const TOTAL_LANTERNS = 5;

const freshState = () => ({
  parent: null,
  child: null,
  plainGame: false,
  session: null,
  events: [],
  progress: {
    avatar: null,
    done: [],
    stickers: [],
    choices: [],
    attempts: {},
    house: null,
    quietUses: 0,
    lastWasFail: false,
  },
});

let state = load();
let current = 'welcome';
let actx = null;

/* ---------------- storage ---------------- */

function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return freshState();
    const s = Object.assign(freshState(), JSON.parse(raw));
    s.progress = Object.assign(freshState().progress, s.progress || {});
    return s;
  } catch (e) {
    return freshState();
  }
}

function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {}
}

/* ---------------- utils ---------------- */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 2600);
}

function fmtDate(ts) {
  return new Date(ts).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function plural(n, forms) {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b > 1 && b < 5) return forms[1];
  if (b === 1) return forms[0];
  return forms[2];
}

function fmtDur(ms) {
  const m = Math.round(ms / 60000);
  if (m < 1) return '<1 мин';
  if (m < 60) return m + ' мин';
  return Math.floor(m / 60) + ' ч ' + (m % 60) + ' мин';
}

function blip(freq = 660, vol = 0.07) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator();
    const g = actx.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.value = vol;
    o.connect(g).connect(actx.destination);
    o.start();
    g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + 0.18);
    o.stop(actx.currentTime + 0.2);
  } catch (e) {}
}

function chime() {
  [523, 659, 784].forEach((f, i) => setTimeout(() => blip(f, 0.09), i * 110));
}

/* ---------------- telemetry ---------------- */

function log(event, props = {}) {
  if (state.plainGame) return;
  state.events.push(Object.assign({
    event,
    ts: Date.now(),
    session_id: state.session ? state.session.id : null,
  }, props));
  if (state.events.length > 5000) state.events.splice(0, state.events.length - 5000);
  save();
}

function startSession() {
  if (state.session) return;
  state.session = { id: 's_' + Date.now().toString(36), startedAt: Date.now() };
  save();
  log('session_start');
}

function endSession() {
  if (!state.session) return;
  log('session_end', { duration_ms: Date.now() - state.session.startedAt });
  state.session = null;
  save();
}

/* ---------------- navigation ---------------- */

const SCREENS = ['welcome', 'consent', 'profile', 'code', 'child', 'parent'];

function show(name) {
  if ((name === 'child' || name === 'parent') && !state.child) name = 'welcome';
  if (current === 'child' && name !== 'child') endSession();
  current = name;
  SCREENS.forEach(n => document.getElementById('s-' + n).classList.toggle('active', n === name));
  window.scrollTo(0, 0);
  if (name === 'child') renderChild();
  if (name === 'parent') renderParent();
  if (name === 'code') $('#code-value').textContent = state.child ? state.child.code : '0000';
}

/* ---------------- onboarding ---------------- */

function bindOnboarding() {
  document.addEventListener('click', e => {
    const go = e.target.closest('[data-go]');
    if (go) show(go.dataset.go);
  });

  const boxes = [$('#c1'), $('#c2'), $('#c3')];
  boxes.forEach(b => b.addEventListener('change', () => {
    $('#btn-consent').disabled = !boxes.every(x => x.checked);
  }));

  $('#btn-consent').addEventListener('click', () => {
    state.parent = { consentAt: Date.now() };
    save();
    show('profile');
  });

  let age = null;
  $$('#age-chips .chip').forEach(chip => {
    chip.addEventListener('click', () => {
      age = chip.dataset.age;
      $$('#age-chips .chip').forEach(c => c.classList.toggle('active', c === chip));
      $('#btn-create').disabled = !(age && $('#nick').value.trim());
    });
  });
  $('#nick').addEventListener('input', () => {
    $('#btn-create').disabled = !(age && $('#nick').value.trim());
  });

  $('#btn-create').addEventListener('click', () => {
    state.child = {
      nick: $('#nick').value.trim().slice(0, 16),
      age,
      code: String(Math.floor(1000 + Math.random() * 9000)),
      createdAt: Date.now(),
    };
    save();
    show('code');
  });

  $('#btn-play').addEventListener('click', () => show('child'));
  $('#btn-exit').addEventListener('click', pauseMenu);
  $('#btn-plain').addEventListener('click', () => {
    state.plainGame = !state.plainGame;
    save();
    $('#btn-plain').classList.toggle('on', state.plainGame);
    toast(state.plainGame
      ? 'Режим «просто игра»: действия не сохраняются'
      : 'Снова записываем игровые действия');
  });

  $$('.tab').forEach(tab => tab.addEventListener('click', () => {
    $$('.tab').forEach(t => t.classList.toggle('active', t === tab));
    renderParent(tab.dataset.tab);
  }));

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) endSession();
    else if (current === 'child') startSession();
  });
}

/* ---------------- child: screens ---------------- */

function renderChild() {
  startSession();
  $('#btn-plain').classList.toggle('on', state.plainGame);
  $('#progress-pill').textContent = 'Фонари ' + state.progress.done.length + '/' + TOTAL_LANTERNS;
  if (!state.progress.avatar) return renderAvatarPick();
  if (state.progress.done.length >= TOTAL_LANTERNS) return renderCelebration();
  renderTown();
}

function renderAvatarPick() {
  const stage = $('#stage');
  const avatars = [
    { id: 'fox', name: 'Лисёнок' },
    { id: 'bear', name: 'Медвежонок' },
    { id: 'rabbit', name: 'Зайка' },
    { id: 'panda', name: 'Панда' },
    { id: 'penguin', name: 'Пингвин' },
    { id: 'owl', name: 'Сова' },
  ];
  const t0 = performance.now();
  log('scene_enter', { content_id: 'avatar_select' });

  stage.innerHTML = `
    <div class="town">
      <h2 class="town-title">Кто пойдёт зажигать фонари?</h2>
      <p class="muted">Выбери героя</p>
      <div class="town-grid">
        ${avatars.map(a => `
          <button class="zone" data-av="${a.id}" style="align-items:center;text-align:center">
            <span class="zone-icon" style="font-size:46px">${avatarIcon(a.id)}</span>
            <span class="zone-title">${a.name}</span>
          </button>`).join('')}
      </div>
    </div>`;

  $$('[data-av]', stage).forEach(btn => btn.onclick = () => {
    const chosen = avatars.find(a => a.id === btn.dataset.av);
    const latency = Math.round(performance.now() - t0);
    state.progress.avatar = chosen.id;
    save();
    log('choice_made', { content_id: 'avatar', choice_id: chosen.id, latency_ms: latency });
    blip(700);
    renderChild();
  });
}

function renderTown() {
  const stage = $('#stage');
  const done = state.progress.done;
  stage.innerHTML = `
    <div class="town">
      <h2 class="town-title">Зажги фонари в городке</h2>
      <p class="muted">${TOTAL_LANTERNS - done.length === 1 ? 'Остался последний фонарь' : 'Осталось фонарей: ' + (TOTAL_LANTERNS - done.length)}</p>
      <div class="town-grid">
        ${ACTIVITIES.map(a => `
          <button class="zone ${done.includes(a.id) ? 'done' : ''}" data-act="${a.id}" ${done.includes(a.id) ? 'disabled' : ''}>
            <span class="zone-icon">${ic(done.includes(a.id) ? 'lantern' : a.icon)}</span>
            <span class="zone-zone">${a.zone}</span>
            <span class="zone-title">${a.title}</span>
            <span class="zone-desc">${done.includes(a.id) ? 'Фонарь горит' : a.desc}</span>
          </button>`).join('')}
      </div>
    </div>`;
  $$('.zone[data-act]', stage).forEach(b => b.onclick = () => openActivity(b.dataset.act));
}

const ACTIVITIES = [
  { id: 'hedgehog', icon: 'hedgehog', zone: 'Площадь', title: 'Ёжик и шапка', desc: 'Ёжик потерял шапку' },
  { id: 'frog', icon: 'frog', zone: 'Пруд', title: 'Тёмный пруд', desc: 'Лягушка просит свет' },
  { id: 'rhythm', icon: 'spark', zone: 'Сад', title: 'Огоньки', desc: 'Зажги светлячков' },
  { id: 'house', icon: 'house', zone: 'Мастерская', title: 'Свой домик', desc: 'Собери домик' },
  { id: 'quiet', icon: 'moon', zone: 'Тихий холм', title: 'Уголок покоя', desc: 'Почистить фонарь' },
];

function openActivity(id) {
  log('scene_enter', { content_id: id });
  if (id === 'hedgehog') return actHedgehog();
  if (id === 'frog') return actFrog();
  if (id === 'rhythm') return actRhythm();
  if (id === 'house') return actHouse();
  if (id === 'quiet') return actQuiet();
}

function pauseMenu() {
  const stage = $('#stage');
  stage.innerHTML = `
    <div class="scene">
      <div class="scene-art">${ic('moon')}</div>
      <h2>Пауза</h2>
      <p class="muted">Фонарики ждут тебя.</p>
      <div class="stack">
        <button class="btn btn-primary" id="resume">Продолжить</button>
        <button class="btn btn-ghost" id="to-parent">Кабинет родителя</button>
      </div>
    </div>`;
  $('#resume', stage).onclick = renderChild;
  $('#to-parent', stage).onclick = () => show('parent');
}

/* ---------------- activities ---------------- */

function actHedgehog() {
  const stage = $('#stage');
  const t0 = performance.now();
  stage.innerHTML = `
    <div class="scene">
      <div class="scene-art">${ic('hedgehog')}</div>
      <h2>Ёжик потерял шапку</h2>
      <p class="muted">Он сидит на скамейке и вздыхает. Что сделаешь?</p>
      <div class="choices">
        <button class="choice" data-choice="help_self">Поискать вместе с ёжиком</button>
        <button class="choice" data-choice="call_friend">Позвать белку на помощь</button>
        <button class="choice" data-choice="wait">Подождать — может, найдётся</button>
        <button class="choice" data-choice="leave">Пойти дальше по делам</button>
      </div>
      <button class="btn btn-ghost small" data-back>&larr; Назад</button>
    </div>`;

  const endings = {
    help_self: 'Вы нашли шапку под скамейкой. Ёжик счастлив!',
    call_friend: 'Белка нашла шапку на дереве. Вместе — быстрее!',
    wait: 'Ёжик посидел и сам заметил шапку у себя за спиной.',
    leave: 'Ёжик нашёл шапку сам. Он помахал тебе лапкой.',
  };

  $$('.choice', stage).forEach(b => b.onclick = () => {
    recordChoice('hedgehog', b.dataset.choice, t0);
    finishActivity('hedgehog', endings[b.dataset.choice]);
  });
  $('[data-back]', stage).onclick = () => { log('quit', { content_id: 'hedgehog' }); renderTown(); };
}

function actFrog() {
  const stage = $('#stage');
  const t0 = performance.now();
  stage.innerHTML = `
    <div class="scene">
      <div class="scene-art">${ic('frog')}</div>
      <h2>В пруду у лягушки темно</h2>
      <p class="muted">Лягушка просит: «Поделись со мной светом, пожалуйста».</p>
      <div class="choices">
        <button class="choice" data-choice="share">Поделиться светом</button>
        <button class="choice" data-choice="together">Предложить зажечь вместе</button>
        <button class="choice" data-choice="refuse">Оставить свет себе</button>
      </div>
      <button class="btn btn-ghost small" data-back>&larr; Назад</button>
    </div>`;

  const endings = {
    share: 'Лягушка засветилась от радости. В пруду стало тепло.',
    together: 'Вы зажгли фонарь вдвоём. Лягушка говорит: «Так веселее!»',
    refuse: 'Лягушка кивнула и ушла. У неё осталась маленькая искорка.',
  };

  $$('.choice', stage).forEach(b => b.onclick = () => {
    recordChoice('frog', b.dataset.choice, t0);
    finishActivity('frog', endings[b.dataset.choice]);
  });
  $('[data-back]', stage).onclick = () => { log('quit', { content_id: 'frog' }); renderTown(); };
}

function actRhythm() {
  const stage = $('#stage');
  stage.innerHTML = `
    <div class="scene">
      <div class="scene-art">${ic('spark')}</div>
      <h2>Светлячки в саду</h2>
      <p class="muted">Они загораются по одному. Нажимай на того, кто светится.</p>
      <button class="btn btn-primary" id="start">Готов!</button>
      <br><br>
      <button class="btn btn-ghost small" data-back>&larr; Назад</button>
    </div>`;
  $('#start', stage).onclick = () => miniGame('rhythm');
  $('[data-back]', stage).onclick = () => { log('quit', { content_id: 'rhythm' }); renderTown(); };
}

function actHouse() {
  const stage = $('#stage');
  const t0 = performance.now();
  log('scene_enter', { content_id: 'house' });
  const groups = [
    { key: 'wall', title: 'Обои', opts: [['light', 'Светлые'], ['dark', 'Тёмные'], ['paper', 'В цветочек']] },
    { key: 'window', title: 'Окно', opts: [['round', 'Круглое'], ['wide', 'Большое'], ['none', 'Без окна']] },
    { key: 'plant', title: 'Растение', opts: [['flower', 'Цветок'], ['cactus', 'Кактус'], ['tree', 'Дерево']] },
  ];
  const picked = {};

  function render() {
    stage.innerHTML = `
      <div class="scene">
        <div class="scene-art">${ic('house')}</div>
        <h2>Свой домик</h2>
        <p class="muted">Собери домик, в котором тебе будет уютно.</p>
        ${groups.map(g => `
          <div class="field" style="text-align:left">
            <span>${g.title}</span>
            <div class="chips">
              ${g.opts.map(([id, label]) => `
                <button class="chip ${picked[g.key] === id ? 'active' : ''}" data-g="${g.key}" data-o="${id}">${label}</button>`).join('')}
            </div>
          </div>`).join('')}
        <button class="btn btn-primary" id="done" ${Object.keys(picked).length < 3 ? 'disabled' : ''}>Готово</button>
        <br><br>
        <button class="btn btn-ghost small" data-back>&larr; Назад</button>
      </div>`;

    $$('.chip[data-g]', stage).forEach(c => c.onclick = () => {
      picked[c.dataset.g] = c.dataset.o;
      log('choice_made', { content_id: 'house_' + c.dataset.g, choice_id: c.dataset.o, latency_ms: Math.round(performance.now() - t0) });
      render();
    });
    $('#done', stage).onclick = () => {
      state.progress.house = { wall: picked.wall, window: picked.window, plant: picked.plant };
      save();
      log('customization_saved', { content_id: 'house', wall: picked.wall, window: picked.window, plant: picked.plant });
      blip(700);
      completeActivity('house');
    };
    $('[data-back]', stage).onclick = () => { log('quit', { content_id: 'house' }); renderTown(); };
  }
  render();
}

function actQuiet() {
  const stage = $('#stage');
  const t0 = performance.now();
  const afterFail = !!state.progress.lastWasFail;
  log('quiet_corner_enter', { after_fail: afterFail });
  stage.innerHTML = `
    <div class="scene">
      <div class="scene-art">${ic('moon')}</div>
      <h2>Уголок покоя</h2>
      <p class="muted">Подержи фонарь, пока он не засветится.</p>
      <button class="hold" id="hold">
        <span class="hold-fill" id="fill"></span>
        <span class="hold-label">${ic('lantern')}</span>
      </button>
      <p class="tiny">Можно отпустить в любой момент</p>
      <button class="btn btn-ghost small" data-back>&larr; Назад</button>
    </div>`;

  const hold = $('#hold', stage);
  const fill = $('#fill', stage);
  let pct = 0, timer = null, done = false;

  function stop(complete) {
    clearInterval(timer);
    timer = null;
    if (complete && !done) {
      done = true;
      hold.classList.add('done');
      const dur = Math.round(performance.now() - t0);
      state.progress.quietUses = (state.progress.quietUses || 0) + 1;
      save();
      log('quiet_corner_done', { duration_ms: dur, after_fail: afterFail });
      chime();
      setTimeout(() => completeActivity('quiet'), 450);
    }
  }

  function begin(e) {
    e.preventDefault();
    if (timer || done) return;
    timer = setInterval(() => {
      pct = Math.min(100, pct + 2.5);
      fill.style.height = pct + '%';
      if (pct >= 100) stop(true);
    }, 50);
  }

  hold.addEventListener('pointerdown', begin);
  hold.addEventListener('pointerup', () => stop(false));
  hold.addEventListener('pointerleave', () => stop(false));
  hold.addEventListener('pointercancel', () => stop(false));

  $('[data-back]', stage).onclick = () => { stop(false); log('quit', { content_id: 'quiet' }); renderTown(); };
}

function recordChoice(contentId, choiceId, t0) {
  const latency = Math.round(performance.now() - t0);
  state.progress.choices.push({ content_id: contentId, choice_id: choiceId, latency_ms: latency, at: Date.now() });
  save();
  log('choice_made', { content_id: contentId, choice_id: choiceId, latency_ms: latency });
  blip(620);
}

function finishActivity(id, text) {
  const stage = $('#stage');
  stage.innerHTML = `
    <div class="scene">
      <div class="scene-art">${ic('spark')}</div>
      <p class="ending">${text}</p>
      <button class="btn btn-primary" id="to-lantern">Зажечь фонарь</button>
    </div>`;
  $('#to-lantern', stage).onclick = () => miniGame(id);
}

/* ---------------- mini-game ---------------- */

function miniGame(id) {
  const stage = $('#stage');
  const attempt = (state.progress.attempts[id] || 0) + 1;
  state.progress.attempts[id] = attempt;
  save();
  log('minigame_attempt', { content_id: id, attempt_no: attempt });

  const total = 6, need = 4, windowMs = 2200;
  let hits = 0, misses = 0, premature = 0, round = 0, activeIdx = -1;
  let timers = [];
  const clearAll = () => { timers.forEach(clearTimeout); timers = []; };

  stage.innerHTML = `
    <div class="scene game">
      <h2>Зажги огоньки</h2>
      <p class="game-hint">Нажимай на фонарик, когда он загорится</p>
      <div class="lantern-row" id="row">
        ${Array.from({ length: total }, (_, k) => `<button class="lantern" data-k="${k}">${ic('lantern')}</button>`).join('')}
      </div>
      <div class="game-score"><b id="hits">0</b> / ${need}</div>
      <button class="btn btn-ghost small" id="g-quit">Выйти</button>
    </div>`;

  const lights = $$('.lantern', stage);

  lights.forEach(btn => btn.onclick = () => {
    const k = Number(btn.dataset.k);
    if (k === activeIdx) {
      hits++;
      activeIdx = -1;
      btn.classList.remove('lit');
      btn.classList.add('hit');
      $('#hits', stage).textContent = hits;
      blip(760, 0.08);
      nextRound();
    } else {
      premature++;
      btn.classList.add('shake');
      setTimeout(() => btn.classList.remove('shake'), 380);
      blip(170, 0.05);
    }
  });

  function nextRound() {
    clearAll();
    if (round >= total) return finish();
    round++;
    const idx = Math.floor(Math.random() * total);
    activeIdx = idx;
    lights[idx].classList.add('lit');
    blip(900, 0.05);
    timers.push(setTimeout(() => {
      if (activeIdx === idx) {
        activeIdx = -1;
        misses++;
        lights[idx].classList.remove('lit');
        lights[idx].classList.add('away');
        setTimeout(() => lights[idx].classList.remove('away'), 450);
      }
      nextRound();
    }, windowMs));
  }

  function finish() {
    clearAll();
    const win = hits >= need;
    log('minigame_result', {
      content_id: id, attempt_no: attempt, outcome: win ? 'win' : 'lose',
      hits, misses, premature,
    });
    if (win) {
      state.progress.lastWasFail = false;
      save();
      completeActivity(id);
    } else {
      state.progress.lastWasFail = true;
      save();
      stage.innerHTML = `
        <div class="scene">
          <div class="scene-art">${ic('moon')}</div>
          <h2>Ой! Огоньки разлетелись</h2>
          <p class="muted">Бывает. Попробуем ещё раз?</p>
          <div class="stack">
            <button class="btn btn-primary" id="retry">Ещё раз</button>
            <button class="btn btn-ghost" id="later">Позже</button>
          </div>
        </div>`;
      $('#retry', stage).onclick = () => { log('retry', { content_id: id }); miniGame(id); };
      $('#later', stage).onclick = () => { log('quit_after_fail', { content_id: id }); renderTown(); };
    }
  }

  $('#g-quit', stage).onclick = () => { clearAll(); log('quit', { content_id: id }); renderTown(); };
  nextRound();
}

/* ---------------- rewards ---------------- */

function completeActivity(id) {
  if (!state.progress.done.includes(id)) {
    state.progress.done.push(id);
    state.progress.stickers.push(id);
  }
  save();
  log('lantern_lit', { content_id: id, total: state.progress.done.length });
  $('#progress-pill').textContent = 'Фонари ' + state.progress.done.length + '/' + TOTAL_LANTERNS;
  chime();

  const stage = $('#stage');
  const last = state.progress.done.length >= TOTAL_LANTERNS;
  stage.innerHTML = `
    <div class="scene reward">
      <div class="reward-big">${ic('lantern')}</div>
      <h2>Фонарь горит!</h2>
      <p class="muted">${state.progress.done.length} из ${TOTAL_LANTERNS}</p>
      <button class="btn btn-primary" id="next">${last ? 'Смотреть городок' : 'Дальше'}</button>
    </div>`;
  $('#next', stage).onclick = () => { $('#progress-pill').textContent = 'Фонари ' + state.progress.done.length + '/' + TOTAL_LANTERNS; last ? renderCelebration() : renderTown(); };
}

function renderCelebration() {
  const stage = $('#stage');
  chime();
  setTimeout(chime, 400);
  stage.innerHTML = `
    <div class="town">
      <h2 class="town-title">Городок светится!</h2>
      <p class="muted">Ты зажёг все пять фонарей.</p>
      <div class="scene" style="margin:18px auto 0">
        <div class="sticker-row">${state.progress.stickers.map(s => `<span class="ic">${ICONS[s] || ''}</span>`).join('')}</div>
        <div class="stack">
          <button class="btn btn-primary" id="again">Играть снова</button>
          <button class="btn btn-ghost" id="to-parent">Кабинет родителя</button>
        </div>
      </div>
    </div>`;
  $('#again', stage).onclick = () => {
    state.progress.done = [];
    state.progress.stickers = [];
    state.progress.attempts = {};
    save();
    log('game_restart');
    renderChild();
  };
  $('#to-parent', stage).onclick = () => show('parent');
}

/* ---------------- parent report ---------------- */

function metrics() {
  const ev = state.events;
  const ends = ev.filter(e => e.event === 'session_end');
  const choices = ev.filter(e => e.event === 'choice_made' && e.content_id !== 'avatar');
  const lats = choices.map(c => c.latency_ms).filter(n => typeof n === 'number').sort((a, b) => a - b);
  const results = ev.filter(e => e.event === 'minigame_result');
  const quits = ev.filter(e => e.event === 'quit_after_fail');
  const retries = ev.filter(e => e.event === 'retry');
  const quiet = ev.filter(e => e.event === 'quiet_corner_enter');
  const avoidIds = ['wait', 'leave', 'refuse'];
  const avoid = choices.filter(c => avoidIds.includes(c.choice_id)).length;

  return {
    sessions: ends.length,
    totalMs: ends.reduce((s, e) => s + (e.duration_ms || 0), 0),
    lanterns: ev.filter(e => e.event === 'lantern_lit').length,
    days: new Set(ev.filter(e => e.ts).map(e => new Date(e.ts).toDateString())).size,
    choices: choices.length,
    avoid,
    avoidRate: choices.length ? avoid / choices.length : 0,
    medianLatency: lats.length ? lats[Math.floor(lats.length / 2)] : null,
    losses: results.filter(r => r.outcome === 'lose').length,
    wins: results.filter(r => r.outcome === 'win').length,
    quitAfterFail: quits.length,
    retries: retries.length,
    quiet: quiet.length,
    quietAfterFail: quiet.filter(q => q.after_fail).length,
    darkHouse: !!(state.progress.house && state.progress.house.wall === 'dark'),
  };
}

function buildObservations(m) {
  const out = [];
  const lvl = m.sessions >= 3
    ? { cls: '', label: 'гипотеза' }
    : { cls: 'l1', label: 'паттерн' };

  if (m.choices >= 3 && m.avoidRate >= 0.45) {
    out.push({
      title: 'Чаще выбирает подождать или уйти',
      text: `В ${m.avoid} из ${m.choices} развилок ребёнок выбрал не действовать сразу, а понаблюдать, подождать или уйти. Это не «плохо»: так тоже справляются — особенно когда ситуация новая.`,
      ask: '«Бывает, что сначала хочется посмотреть, а потом сделать? Что помогает решиться?»',
    });
  } else if (m.choices >= 3 && m.avoidRate <= 0.15) {
    out.push({
      title: 'Сразу берётся за дело',
      text: `Почти во всех развилках (${m.choices - m.avoid} из ${m.choices}) ребёнок выбирал действовать сам или звать на помощь.`,
      ask: '«Ты обычно сначала делаешь, а потом думаешь? Или наоборот?»',
    });
  }

  if (m.medianLatency != null && m.medianLatency < 2000) {
    out.push({
      title: 'Решает быстро',
      text: `Обычно выбор занимает около ${(m.medianLatency / 1000).toFixed(1)} с. Это может быть уверенность, а может — желание поскорее пройти дальше.`,
      ask: '«Тебе легко выбирать? Или иногда хочется, чтобы выбрал кто-то другой?»',
    });
  } else if (m.medianLatency != null && m.medianLatency > 7000) {
    out.push({
      title: 'Долго думает перед выбором',
      text: `Обычно на выбор уходит около ${Math.round(m.medianLatency / 1000)} с. Это может быть вдумчивость, а может — осторожность или страх ошибиться.`,
      ask: '«О чём ты думаешь, когда выбираешь? Бывает, что боишься выбрать не так?»',
    });
  }

  if (m.quitAfterFail >= 2) {
    out.push({
      title: 'После неудачи чаще выходит',
      text: `После проигрыша ребёнок ${m.quitAfterFail} ${plural(m.quitAfterFail, ['раз', 'раза', 'раз'])} выбрал «позже» вместо «ещё раз». Это может быть усталость или скука, а может — способ не расстраиваться.`,
      ask: '«Когда что-то не получается, что хочется сделать?»',
    });
  } else if (m.retries >= 1) {
    out.push({
      title: 'Возвращается к сложному',
      text: `После проигрыша ребёнок нажимал «ещё раз»: ${m.retries} ${plural(m.retries, ['раз', 'раза', 'раз'])}. Это хороший знак: неудача не отбивает желание пробовать.`,
      ask: '«Что тебе помогло попробовать снова?»',
    });
  }

  if (m.quiet >= 2) {
    out.push({
      title: 'Сам приходит в уголок покоя',
      text: `Ребёнок заходил в «уголок покоя» ${m.quiet} ${plural(m.quiet, ['раз', 'раза', 'раз'])}${m.quietAfterFail ? `, в том числе после неудачи — ${m.quietAfterFail}` : ''}. Это может говорить о том, что он умеет сам себя притормозить.`,
      ask: '«Что ты делаешь, когда хочется передохнуть?»',
    });
  }

  if (m.darkHouse) {
    out.push({
      title: 'Выбирает тёмные, закрытые варианты в домике',
      text: 'В мастерской ребёнок выбрал тёмные обои и закрытые окна. Это может быть просто вкус или настроение момента — смотрим, меняется ли выбор со временем.',
      ask: '«Расскажи про свой домик. Почему такие обои?»',
    });
  }

  return out.map(o => Object.assign(o, { level: lvl }));
}

function renderParent(tab = 'overview') {
  const body = $('#parent-body');
  const m = metrics();
  const obs = buildObservations(m);

  if (tab === 'pro') return renderPro(body, m);

  const plain = state.plainGame;
  body.innerHTML = `
    <div class="parent-head">
      <div class="avatar-big">${avatarArt()}</div>
      <div>
        <h2>${state.child.nick}</h2>
        <div class="meta">${AGE_LABEL[state.child.age]} · код ${state.child.code} · «просто игра»: ${plain ? 'вкл' : 'выкл'}</div>
      </div>
    </div>

    <div class="stats">
      <div class="stat"><b>${m.sessions}</b><span>${plural(m.sessions, ['игровая сессия', 'игровые сессии', 'игровых сессий'])}</span></div>
      <div class="stat"><b>${m.sessions ? fmtDur(m.totalMs) : '—'}</b><span>всего в игре</span></div>
      <div class="stat"><b>${m.lanterns}</b><span>фонарей зажжено</span></div>
      <div class="stat"><b>${m.days}</b><span>дней с игрой</span></div>
    </div>

    <div class="section-title">Что заметно</div>
    ${m.choices < 3
      ? `<div class="empty">Пока мало данных.<br>Нужно хотя бы 3 развилки и 2–3 сессии, чтобы говорить о чём-то, кроме одного эпизода.<br><br>Это сделано специально: игра не делает выводов по одному нажатию.</div>`
      : obs.map(o => `
        <div class="obs">
          <h3>${o.title} <span class="obs-level ${o.level.cls}">${o.level.label}</span></h3>
          <p>${o.text}</p>
          <div class="ask"><b>Спросить у ребёнка:</b> ${o.ask}</div>
        </div>`).join('')}

    ${obs.length ? `
      <div class="section-title">Что смотреть дальше</div>
      <div class="obs" style="border-left-color:var(--mint)">
        <p style="margin:0">Важнее не «норма», а изменение во времени. Сравнивайте эту неделю с прошлой, а не ребёнка с другими детьми. Если что-то держится дольше двух недель и мешает спать, есть, играть — стоит поговорить со специалистом.</p>
      </div>` : ''}

    <div class="actions">
      <button class="btn btn-ghost" id="btn-demo">Демо-данные</button>
      <button class="btn btn-ghost" id="btn-export">Экспорт JSON</button>
      <button class="btn btn-ghost" id="btn-delete">Удалить данные</button>
    </div>
    <p class="tiny">Это не диагноз и не медицинское изделие. Игра даёт материал для разговора, а не заключение.</p>`;

  $('#btn-demo', body).onclick = () => { loadDemo(); renderParent('overview'); toast('Загружены демо-данные для проверки отчёта'); };
  $('#btn-export', body).onclick = exportData;
  $('#btn-delete', body).onclick = deleteData;
}

function avatarArt() {
  return `<span class="ic">${avatarIcon(state.progress.avatar || '')}</span>`;
}

function renderPro(body, m) {
  const rows = [
    ['Сессий завершено', m.sessions],
    ['Суммарное время', m.sessions ? fmtDur(m.totalMs) : '—'],
    ['Развилок пройдено', m.choices],
    ['Доля «подождать / уйти / отказать»', m.choices ? Math.round(m.avoidRate * 100) + '%' : '—'],
    ['Медиана латентности выбора', m.medianLatency != null ? m.medianLatency + ' мс' : '—'],
    ['Мини-игр: побед / поражений', m.wins + ' / ' + m.losses],
    ['Повторов после проигрыша', m.retries],
    ['Выходов сразу после проигрыша', m.quitAfterFail],
    ['Заходов в «уголок покоя»', m.quiet + (m.quietAfterFail ? ` (после неудачи: ${m.quietAfterFail})` : '')],
    ['Тёмная палитра в домике', m.darkHouse ? 'да' : 'нет'],
  ];

  const evs = state.events.slice(-80).reverse();
  body.innerHTML = `
    <div class="section-title" style="margin-top:6px">Индикаторы (сырые значения)</div>
    <div class="table-wrap" style="margin-bottom:22px">
      ${rows.map(([k, v]) => `<div class="metric-row"><span>${k}</span><b>${v}</b></div>`).join('')}
    </div>
    <div class="section-title">Последние события</div>
    ${evs.length ? `
      <div class="table-wrap">
        <table class="events">
          <thead><tr><th>Время</th><th>Событие</th><th>Данные</th></tr></thead>
          <tbody>
            ${evs.map(e => {
              const props = Object.assign({}, e);
              delete props.event; delete props.ts; delete props.session_id;
              const keys = Object.keys(props);
              return `<tr>
                <td style="white-space:nowrap">${fmtDate(e.ts)}</td>
                <td style="white-space:nowrap">${e.event}</td>
                <td class="mono">${keys.length ? keys.map(k => k + '=' + props[k]).join(' · ') : '—'}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>` : `<div class="empty">Событий пока нет. Сыграйте сессию или загрузите демо-данные в разделе «Обзор».</div>`}
    <p class="tiny">Уровни уверенности: L0 — один эпизод (в отчёт не идёт), L1 — повторяется не меньше 3 сессий, L2 — паттерн + отличие от собственной динамики ребёнка. Красный флаг — всегда «поговорите со специалистом», никогда «у ребёнка X».</p>`;
}

/* ---------------- data actions ---------------- */

function exportData() {
  const payload = {
    exported_at: new Date().toISOString(),
    child: state.child,
    progress: state.progress,
    events: state.events,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'lantern-export.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function deleteData() {
  if (!confirm('Удалить все данные ребёнка и профиль? Это необратимо.')) return;
  localStorage.removeItem(STORE_KEY);
  location.reload();
}

/* ---------------- demo data ---------------- */

function loadDemo() {
  const now = Date.now();
  const D = 86400000;
  const ev = [];
  const add = (ago, event, props) => ev.push(Object.assign({ event, ts: now - ago }, props || {}));
  const ch = (ago, content, choice, lat) => add(ago, 'choice_made', { content_id: content, choice_id: choice, latency_ms: lat });

  const s1 = 'demo_s1', s2 = 'demo_s2', s3 = 'demo_s3', s4 = 'demo_s4';
  const sess = (id, agoStart, dur, body) => {
    ev.push({ event: 'session_start', ts: now - agoStart, session_id: id });
    body(id);
    ev.push({ event: 'session_end', ts: now - agoStart + dur, session_id: id, duration_ms: dur });
  };

  sess(s1, 7 * D, 380000, sid => {
    ch(7 * D - 20000, 'hedgehog', 'help_self', 3200);
    ev.push({ event: 'minigame_attempt', ts: now - 7 * D + 60000, session_id: sid, content_id: 'hedgehog', attempt_no: 1 });
    ev.push({ event: 'minigame_result', ts: now - 7 * D + 90000, session_id: sid, content_id: 'hedgehog', attempt_no: 1, outcome: 'win', hits: 5, misses: 1, premature: 0 });
    ev.push({ event: 'lantern_lit', ts: now - 7 * D + 92000, session_id: sid, content_id: 'hedgehog', total: 1 });
    ch(7 * D - 260000, 'frog', 'share', 2100);
    ev.push({ event: 'minigame_result', ts: now - 7 * D + 300000, session_id: sid, content_id: 'frog', attempt_no: 1, outcome: 'win', hits: 6, misses: 0, premature: 1 });
    ev.push({ event: 'lantern_lit', ts: now - 7 * D + 302000, session_id: sid, content_id: 'frog', total: 2 });
  });

  sess(s2, 5 * D, 300000, sid => {
    ch(5 * D - 25000, 'hedgehog', 'call_friend', 5400);
    ev.push({ event: 'minigame_result', ts: now - 5 * D + 90000, session_id: sid, content_id: 'hedgehog', attempt_no: 1, outcome: 'lose', hits: 3, misses: 3, premature: 2 });
    ev.push({ event: 'quit_after_fail', ts: now - 5 * D + 95000, session_id: sid, content_id: 'hedgehog' });
    ch(5 * D - 200000, 'frog', 'refuse', 9800);
    ev.push({ event: 'minigame_result', ts: now - 5 * D + 260000, session_id: sid, content_id: 'frog', attempt_no: 1, outcome: 'lose', hits: 2, misses: 4, premature: 3 });
    ev.push({ event: 'quit_after_fail', ts: now - 5 * D + 265000, session_id: sid, content_id: 'frog' });
  });

  sess(s3, 3 * D, 250000, sid => {
    ch(3 * D - 30000, 'hedgehog', 'wait', 12400);
    ev.push({ event: 'minigame_result', ts: now - 3 * D + 80000, session_id: sid, content_id: 'hedgehog', attempt_no: 1, outcome: 'lose', hits: 3, misses: 3, premature: 0 });
    ev.push({ event: 'retry', ts: now - 3 * D + 86000, session_id: sid, content_id: 'hedgehog' });
    ev.push({ event: 'minigame_result', ts: now - 3 * D + 140000, session_id: sid, content_id: 'hedgehog', attempt_no: 2, outcome: 'win', hits: 4, misses: 2, premature: 1 });
    ev.push({ event: 'lantern_lit', ts: now - 3 * D + 142000, session_id: sid, content_id: 'hedgehog', total: 3 });
    ev.push({ event: 'quiet_corner_enter', ts: now - 3 * D + 180000, session_id: sid, after_fail: true });
    ev.push({ event: 'quiet_corner_done', ts: now - 3 * D + 186000, session_id: sid, duration_ms: 6000, after_fail: true });
    ev.push({ event: 'lantern_lit', ts: now - 3 * D + 187000, session_id: sid, content_id: 'quiet', total: 4 });
    ch(3 * D - 240000, 'frog', 'wait', 9100);
  });

  sess(s4, 1 * D, 180000, sid => {
    ch(1 * D - 15000, 'hedgehog', 'leave', 8000);
    ev.push({ event: 'minigame_result', ts: now - 1 * D + 70000, session_id: sid, content_id: 'hedgehog', attempt_no: 1, outcome: 'lose', hits: 3, misses: 3, premature: 2 });
    ev.push({ event: 'quit_after_fail', ts: now - 1 * D + 74000, session_id: sid, content_id: 'hedgehog' });
    ev.push({ event: 'quiet_corner_enter', ts: now - 1 * D + 120000, session_id: sid, after_fail: true });
    ev.push({ event: 'quiet_corner_done', ts: now - 1 * D + 128000, session_id: sid, duration_ms: 8000, after_fail: true });
    ev.push({ event: 'customization_saved', ts: now - 1 * D + 150000, session_id: sid, content_id: 'house', wall: 'dark', window: 'none', plant: 'cactus' });
  });

  ev.sort((a, b) => a.ts - b.ts);
  state.events = ev;
  state.progress.house = { wall: 'dark', window: 'none', plant: 'cactus' };
  state.progress.avatar = state.progress.avatar || 'fox';
  state.progress.done = ['hedgehog', 'frog', 'quiet'];
  state.progress.stickers = ['hedgehog', 'frog', 'quiet'];
  state.progress.quietUses = 2;
  save();
}

/* ---------------- init ---------------- */

hydrateIcons();
bindOnboarding();
show('welcome');
