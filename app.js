'use strict';

/* ============================================================
   Городок Фонарей — v2
   Живой город: прогресс, коллекция, домик, ритуал вечера.
   Данные — только localStorage.
   ============================================================ */

const STORE_KEY = 'lantern.v2';
const AGE_LABEL = { '4-6': '4–6 лет', '7-9': '7–9 лет', '10-12': '10–12 лет', '13+': '13+' };

const SPARKS = [
  { id: 'ember', name: 'Тёплый уголёк', icon: 'lantern', tint: '#ffc861', story: 'Его нашли в старом фонаре. Он до сих пор тёплый.' },
  { id: 'feather', name: 'Пёрышко совы', icon: 'feather', tint: '#e6d3b3', story: 'Сова обронила его, когда летела над крышами.' },
  { id: 'pebble', name: 'Речной камень', icon: 'stone', tint: '#8fa3bd', story: 'Гладкий, будто его долго держали в ладони.' },
  { id: 'leaf', name: 'Лист с дерева', icon: 'leaf', tint: '#7ee0c0', story: 'С него ещё капала утренняя роса.' },
  { id: 'button', name: 'Пуговица', icon: 'button', tint: '#7fa8d9', story: 'От чьей-то куртки. Хозяин так и не нашёлся.' },
  { id: 'bell', name: 'Колокольчик', icon: 'bell', tint: '#e3b04b', story: 'Звенит тихо-тихо, если потрясти.' },
  { id: 'key', name: 'Маленький ключ', icon: 'key', tint: '#e3b04b', story: 'От дверцы, которой нет. Или есть?' },
  { id: 'shell', name: 'Ракушка', icon: 'shell', tint: '#f3c9c0', story: 'Если приложить к уху — слышно пруд.' },
  { id: 'star', name: 'Осколок звезды', icon: 'spark', tint: '#ffd98a', story: 'Упал в сад в ту ночь, когда все спали.' },
  { id: 'thread', name: 'Красная нитка', icon: 'thread', tint: '#e2607a', story: 'Кто-то начал вязать и бросил.' },
  { id: 'marble', name: 'Стеклянный шарик', icon: 'marble', tint: '#9fd6ef', story: 'Внутри будто застыл кусочек неба.' },
  { id: 'acorn', name: 'Жёлудь', icon: 'acorn', tint: '#c98b52', story: 'Из него мог бы вырасти целый дуб.' },
];

const DECOR = [
  { id: 'plant', name: 'Растение', cost: 5, icon: 'leaf' },
  { id: 'lamp', name: 'Ночник', cost: 6, icon: 'lantern' },
  { id: 'picture', name: 'Картина', cost: 9, icon: 'spark' },
  { id: 'shelf', name: 'Полка с книгой', cost: 11, icon: 'book' },
  { id: 'cat', name: 'Котёнок', cost: 14, icon: 'cat' },
];

const WALLS = [
  { id: 'wood', name: 'Дерево', cost: 0, color: '#8a6642' },
  { id: 'mint', name: 'Мята', cost: 4, color: '#3f7a63' },
  { id: 'night', name: 'Ночь', cost: 6, color: '#2b3350' },
  { id: 'berry', name: 'Ягода', cost: 8, color: '#6d3a55' },
];

const ZONES = [
  { id: 'square', name: 'Площадь', day: 1, icon: 'hedgehog' },
  { id: 'garden', name: 'Сад', day: 1, icon: 'spark' },
  { id: 'pond', name: 'Пруд', day: 2, icon: 'frog' },
  { id: 'hill', name: 'Тихий холм', day: 3, icon: 'moon' },
  { id: 'shop', name: 'Мастерская', day: 4, icon: 'house' },
  { id: 'bridge', name: 'Мост', day: 5, icon: 'bridge' },
  { id: 'tower', name: 'Башня', day: 7, icon: 'lantern' },
];

const ACTS = {
  search: { zone: 'square', title: 'Ёжик и шапка', desc: 'Ёжик потерял шапку', icon: 'hedgehog' },
  rhythm: { zone: 'garden', title: 'Огоньки', desc: 'Поймай светлячков', icon: 'spark' },
  bridge: { zone: 'pond', title: 'Мостик', desc: 'Перейди через ручей', icon: 'bridge' },
  quiet: { zone: 'hill', title: 'Уголок покоя', desc: 'Посидеть и подышать', icon: 'moon' },
};

const AVATARS = [
  { id: 'fox', name: 'Лисёнок' },
  { id: 'bear', name: 'Медвежонок' },
  { id: 'rabbit', name: 'Зайка' },
  { id: 'panda', name: 'Панда' },
  { id: 'penguin', name: 'Пингвин' },
  { id: 'owl', name: 'Сова' },
];

const freshWorld = () => ({
  avatar: null,
  day: 1,
  coins: 0,
  sparks: [],
  house: { wall: 'wood', items: [] },
  wallsOwned: ['wood'],
  dailyDone: [],
  sparkToday: false,
  lastWasFail: false,
  recap: null,
  questDone: false,
  sparkPity: 0,
  lossStreak: 0,
  streak: 0,
  best: { rhythm: 0, bridge: 0 },
  tier: { rhythm: 1, bridge: 1 },
  npc: { hedgehog: 0, frog: 0 },
  lastVisit: null,
  guests: 0,
  totalEvents: 0,
});

const freshState = () => ({
  parent: null,
  child: null,
  plainGame: false,
  session: null,
  events: [],
  world: freshWorld(),
});

let state = load();
let current = 'welcome';
let actx = null;

/* Канонический журнал поведения: отдельный ключ, анонимный child_id,
   payload проходит allowlist-очистку в behavior.js. */
const BLog = window.LanternBehavior
  ? LanternBehavior.createLogger({ storage: localStorage })
  : null;

function blog(type, payload) {
  if (!BLog || state.plainGame || !insightAllowed()) return;
  BLog.emit(type, payload);
}

function consentRecord() {
  if (!state.parent) return null;
  if (!state.parent.consent && state.parent.consentAt) {
    state.parent.consent = LanternPrivacy.createConsent({
      now: state.parent.consentAt,
      guardian: true,
      insightAllowed: true,
      modelTrainingAllowed: false,
    });
    save();
  }
  return state.parent.consent || null;
}

function saveConsent(consent) {
  state.parent = state.parent || {};
  state.parent.consent = consent;
  save();
}

function behaviorEvents() {
  return window.LanternBehavior ? LanternBehavior.readAll(localStorage) : [];
}

function insightAllowed() {
  const c = consentRecord();
  return !!c && LanternPrivacy.validateConsent(c, { requireInsight: true }).ok;
}

/** Родительская сводка и файл психолога за текущую ISO-неделю. */
function weeklyReport() {
  if (!insightAllowed()) return null;
  const events = behaviorEvents();
  const period = LanternInsight.periodOf(Date.now());
  const prevPeriod = LanternInsight.previousPeriod(period);
  const cur = events.filter(e => LanternInsight.periodOf(e.ts) === period);
  if (!cur.length) return null;
  const prev = events.filter(e => LanternInsight.periodOf(e.ts) === prevPeriod);
  const agg = LanternInsight.aggregate(events, { period: period });
  const prevAgg = prev.length ? LanternInsight.aggregate(events, { period: prevPeriod }) : null;
  const curWithPrev = Object.assign({}, agg, { _prev: prevAgg });
  const parent = LanternInsight.buildParentSummary(curWithPrev);
  const specialist = LanternInsight.buildSpecialistFile(parent, curWithPrev, prevAgg);
  return {
    period: period,
    previousPeriod: prevPeriod,
    parent: parent,
    specialist: specialist,
    violations: LanternInsight.complianceScan(specialist),
    events: cur,
  };
}

/* ---------------- storage ---------------- */

function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return freshState();
    const s = Object.assign(freshState(), JSON.parse(raw));
    const fw = freshWorld();
    s.world = Object.assign(fw, s.world || {});
    s.world.house = Object.assign(fw.house, s.world.house || {});
    s.world.best = Object.assign(fw.best, s.world.best || {});
    s.world.tier = Object.assign(fw.tier, s.world.tier || {});
    s.world.npc = Object.assign(fw.npc, s.world.npc || {});
    if (!Array.isArray(s.world.wallsOwned) || !s.world.wallsOwned.length) s.world.wallsOwned = ['wood'];
    return s;
  } catch (e) {
    return freshState();
  }
}

function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {}
}

/* Телеметрия пишется на каждое действие, а save() сериализует весь state
   (до 8000 событий — около 3 мс). Поэтому события сохраняем отложенно:
   пачка на 400 мс, плюс принудительный сброс при уходе со страницы.
   Важные изменения игры (монеты, покупки) по-прежнему пишутся сразу save(). */
let _saveTimer = null;

function saveSoon() {
  if (_saveTimer) return;
  _saveTimer = setTimeout(() => { _saveTimer = null; save(); }, 400);
}

function flushSave() {
  if (!_saveTimer) return;
  clearTimeout(_saveTimer);
  _saveTimer = null;
  save();
}

window.addEventListener('pagehide', flushSave);
document.addEventListener('visibilitychange', () => { if (document.hidden) flushSave(); });

/* ---------------- utils ---------------- */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 2200);
}

function plural(n, forms) {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b > 1 && b < 5) return forms[1];
  if (b === 1) return forms[0];
  return forms[2];
}

function dayKey(ts) {
  const d = new Date(ts);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function fmtDur(ms) {
  const m = Math.round(ms / 60000);
  if (m < 1) return 'меньше минуты';
  if (m < 60) return m + ' мин';
  return Math.floor(m / 60) + ' ч ' + (m % 60) + ' мин';
}

function median(arr) {
  if (!arr.length) return 0;
  const s = arr.slice().sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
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
  if (state.plainGame || !insightAllowed()) return;
  state.events.push(Object.assign({
    event,
    ts: Date.now(),
    session_id: state.session ? state.session.id : null,
  }, props));
  if (state.events.length > 8000) state.events.splice(0, state.events.length - 8000);
  saveSoon();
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

const SCREENS = ['welcome', 'consent', 'profile', 'code', 'child', 'parent', 'visit'];

function show(name) {
  if ((name === 'child' || name === 'parent') && !state.child) name = 'welcome';
  if (current === 'child' && name !== 'child') endSession();
  current = name;
  SCREENS.forEach(n => document.getElementById('s-' + n).classList.toggle('active', n === name));
  window.scrollTo(0, 0);
  if (name === 'child') renderChild();
  if (name === 'parent') renderParent('overview');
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
    const trainBox = $('#c4');
    state.parent = {
      consentAt: Date.now(),
      consent: LanternPrivacy.createConsent({
        now: Date.now(),
        guardian: true,
        insightAllowed: true,
        modelTrainingAllowed: !!(trainBox && trainBox.checked),
      }),
    };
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
    if (window.LanternBehavior) LanternBehavior.ensureIdentity(localStorage, Date.now());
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

/* ---------------- child: город ---------------- */

function renderChild() {
  startSession();
  updateTopbar();
  const firstTime = state.child && !state.child.noticeSeenAt;
  if (!state.world.avatar) renderAvatarPick();
  else { dailyCatchUp(); renderTown(); }
  if (firstTime) showChildNotice();
}

/** Детское уведомление: что записывается, а что нет. */
function showChildNotice() {
  const el = $('#child-notice');
  if (!el) return;
  el.hidden = false;
  const ok = $('#child-notice-ok');
  if (ok) ok.onclick = () => {
    el.hidden = true;
    if (state.child && !state.child.noticeSeenAt) {
      state.child.noticeSeenAt = Date.now();
      save();
    }
  };
}

function dailyCatchUp() {
  const w = state.world;
  const today = dayKey(Date.now());
  if (!w.lastVisit) { w.lastVisit = today; save(); return; }
  if (w.lastVisit === today) return;
  const diff = Math.round((new Date(today) - new Date(w.lastVisit)) / 86400000);
  const days = Math.max(1, Math.min(7, diff));
  const coins = LanternCore.catchUpCoins(days);
  w.coins += coins;
  const lines = ['Пока тебя не было, фонарики накопили ' + coins + ' ' + plural(coins, ['огонёк', 'огонька', 'огоньков']) + '.'];
  if (w.house.items.includes('plant')) lines.push('Растение в домике подросло.');
  if (w.house.items.includes('cat')) lines.push('Котёнок всё это время ждал тебя у двери.');
  w.recap = lines;
  w.lastVisit = today;
  log('return_after_gap', { days_away: days, coins });
  save();
}

function updateTopbar() {
  const w = state.world;
  $('#pill-day').textContent = 'День ' + w.day;
  $('#pill-coins').innerHTML = ic('coin') + ' ' + w.coins;
  $('#pill-sparks').innerHTML = ic('spark') + ' ' + w.sparks.length + '/' + SPARKS.length;
}

function houseStage(w) {
  const n = w.house.items.length;
  if (n >= 4) return 4;
  if (n >= 3) return 3;
  if (n >= 1) return 2;
  return 1;
}

function townArt(w) {
  const wall = (WALLS.find(x => x.id === w.house.wall) || WALLS[0]).color;
  const lit = Math.min(6, w.day);
  const hasPlant = w.house.items.includes('plant');
  const hasCat = w.house.items.includes('cat');
  const stage = houseStage(w);
  let posts = '';
  for (let i = 0; i < 6; i++) {
    const on = i < lit;
    posts += '<g transform="translate(' + (206 + i * 18) + ',92)">'
      + '<rect x="-1.5" y="0" width="3" height="20" rx="1.5" fill="#3d4a63"/>'
      + '<circle cx="0" cy="-3" r="6" fill="' + (on ? '#ffc861' : '#26304a') + '"/>'
      + (on ? '<circle cx="0" cy="-3" r="12" fill="#ffc861" opacity=".16"/>' : '')
      + '</g>';
  }
  return '<svg class="town-art" viewBox="0 0 320 140" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">'
    + '<rect width="320" height="140" rx="14" fill="#111a2c"/>'
    + '<circle cx="288" cy="24" r="11" fill="#ffe9b0" opacity=".85"/>'
    + '<circle cx="283" cy="21" r="10" fill="#111a2c"/>'
    + '<path d="M0 118c46-8 72 4 116-1s86 5 128-1 56 3 76-2v26H0z" fill="#0e1728"/>'
    + '<g transform="translate(34,34)">'
    + '<path d="M-6 24 46-4l52 28z" fill="#7a4b2e"/>'
    + '<rect x="4" y="24" width="84" height="58" rx="5" fill="' + wall + '"/>'
    + '<rect x="4" y="24" width="84" height="58" rx="5" fill="#000" opacity=".1"/>'
    + '<rect x="18" y="40" width="24" height="20" rx="3" fill="#ffd98a"/>'
    + '<path d="M30 40v20M18 50h24" stroke="' + wall + '" stroke-width="2" opacity=".65"/>'
    + '<rect x="56" y="46" width="18" height="36" rx="3" fill="#4a2f1d"/>'
    + '<circle cx="69" cy="64" r="1.8" fill="#ffc861"/>'
    + (stage >= 2 ? '<rect x="4" y="18" width="84" height="7" rx="3" fill="#5b3a24"/>' : '')
    + (stage >= 3 ? '<path d="M46 0v-12" stroke="#5b3a24" stroke-width="4"/><circle cx="46" cy="-14" r="3.5" fill="#ffc861"/>' : '')
    + (stage >= 4 ? '<rect x="86" y="46" width="14" height="36" rx="3" fill="#63402a"/>' : '')
    + (hasPlant ? '<g transform="translate(14,62)"><path d="M0 20c5-9 7-14 7-19" stroke="#2f7a63" stroke-width="2.4" fill="none"/><circle cx="1" cy="5" r="5" fill="#5fc9a4"/><circle cx="8" cy="1" r="4" fill="#7ee0c0"/></g>' : '')
    + (hasCat ? '<g transform="translate(72,76)"><path d="M-6 0 -8-8 -1-4z" fill="#e0a15e"/><path d="M6 0 8-8 1-4z" fill="#e0a15e"/><circle cx="0" cy="0" r="7" fill="#f0b878"/><circle cx="-2.5" cy="-1" r="1.2" fill="#2b1d14"/><circle cx="2.5" cy="-1" r="1.2" fill="#2b1d14"/></g>' : '')
    + '</g>' + posts + '</svg>';
}

function availableActs() {
  const day = state.world.day;
  return Object.keys(ACTS).filter(id => {
    const z = ZONES.find(x => x.id === ACTS[id].zone);
    return z && z.day <= day;
  });
}

function eventsOfDay() {
  const pool = availableActs();
  const start = (state.world.day - 1) % pool.length;
  const out = [];
  for (let i = 0; i < Math.min(3, pool.length); i++) out.push(pool[(start + i) % pool.length]);
  return out;
}

const ZONE_ACCENT = { garden: '#ffc861', pond: '#6fa8e0', square: '#7ee0c0', hill: '#a99bf0' };

function actCard(id) {
  const a = ACTS[id];
  const z = ZONES.find(x => x.id === a.zone);
  const done = state.world.dailyDone.includes(id);
  const tier = state.world.tier[id] || 1;
  return '<button class="zone ' + (done ? 'done' : '') + '" data-act="' + id + '" style="--accent:' + (ZONE_ACCENT[a.zone] || '#ffc861') + '">'
    + '<span class="zone-art"><span class="zone-icon">' + ic(a.icon) + '</span></span>'
    + '<span class="zone-zone">' + z.name + '</span>'
    + '<span class="zone-title">' + a.title + '</span>'
    + '<span class="zone-desc">' + (done ? 'Сделано сегодня' : a.desc) + '</span>'
    + (tier > 1 ? '<span class="badge">уровень ' + tier + '</span>' : '')
    + '</button>';
}

function lockedCard(z) {
  return '<div class="zone locked">'
    + '<span class="zone-icon">' + ic('lock') + '</span>'
    + '<span class="zone-zone">' + z.name + '</span>'
    + '<span class="zone-title">Закрыто</span>'
    + '<span class="zone-desc">Откроется на ' + z.day + '-й день</span>'
    + '</div>';
}

const QUEST_NEED = 2;

function questCard(w) {
  const done = Math.min(QUEST_NEED, w.dailyDone.length);
  const pct = Math.round(done / QUEST_NEED * 100);
  const ready = done >= QUEST_NEED && !w.questDone;
  return '<div class="quest ' + (w.questDone ? 'is-done' : ready ? 'is-ready' : '') + '">'
    + '<div class="quest-row"><b>' + (w.questDone ? 'Задание дня выполнено' : 'Задание дня') + '</b>'
    + '<span class="tiny">' + (w.questDone ? 'спасибо!' : done + ' из ' + QUEST_NEED) + '</span></div>'
    + '<div class="quest-bar"><i style="width:' + (w.questDone ? 100 : pct) + '%"></i></div>'
    + (ready ? '<button class="btn btn-primary btn-mini" id="quest-claim">Забрать ' + ic('coin') + ' +5</button>' : '')
    + '</div>';
}

function renderTown() {
  const w = state.world;
  updateTopbar();
  const stage = $('#stage');
  const nextLocked = ZONES.filter(z => z.day > w.day).sort((a, b) => a.day - b.day)[0];
  stage.innerHTML = '<div class="town">'
    + (w.recap ? '<div class="recap"><div>' + w.recap.map(l => '<p>' + l + '</p>').join('') + '</div><button class="btn btn-mini" id="recap-ok">Хорошо</button></div>' : '')
    + '<div class="hello"><div class="hello-avatar">' + avatarIcon(w.avatar) + '</div>'
    + '<div><h2>Привет, ' + esc(state.child.nick || 'друг') + '!</h2>'
    + '<p class="muted">День ' + w.day + ' · горит фонарей: ' + Math.min(6, w.day) + '</p></div></div>'
    + '<div class="town-scene">' + townArt(w) + '<i class="fly f1"></i><i class="fly f2"></i><i class="fly f3"></i></div>'
    + questCard(w)
    + '<h3 class="sec-title">Сегодня в городке</h3>'
    + '<div class="town-grid">' + eventsOfDay().map(actCard).join('') + (nextLocked ? lockedCard(nextLocked) : '') + '</div>'
    + '<div class="town-actions">'
    + '<button class="btn btn-ghost" data-open="house">' + ic('house') + ' Домик</button>'
    + '<button class="btn btn-ghost" data-open="collection">' + ic('book') + ' Коллекция</button>'
    + '<button class="btn btn-ghost" data-open="postcard">' + ic('spark') + ' Открытка</button>'
    + '</div>'
    + '<button class="btn btn-primary btn-wide" data-open="ritual">' + ic('lantern') + ' Зажечь большой фонарь</button>'
    + '</div>';

  $$('[data-act]', stage).forEach(b => b.onclick = () => openAct(b.dataset.act));
  $$('[data-open]', stage).forEach(b => b.onclick = () => {
    const k = b.dataset.open;
    if (k === 'house') return actHouse();
    if (k === 'collection') return actCollection();
    if (k === 'ritual') return actRitual();
    if (k === 'postcard') return actPostcard();
  });
  const ok = $('#recap-ok', stage);
  if (ok) ok.onclick = () => { state.world.recap = null; save(); renderTown(); };
  const claim = $('#quest-claim', stage);
  if (claim) claim.onclick = () => {
    const w2 = state.world;
    if (w2.questDone) return;
    w2.questDone = true;
    w2.coins += 5;
    log('quest_claimed', { content_id: 'daily_quest', coins: 5 });
    save(); chime(); toast('Задание дня: +5 огоньков'); renderTown();
  };
}

function actRitual() {
  const stage = $('#stage');
  const w = state.world;
  const t0 = performance.now();
  const need = 3;
  let taps = 0;
  log('scene_enter', { content_id: 'ritual' });

  const paint = () => {
    const glow = taps / need;
    stage.innerHTML = '<div class="scene">'
      + '<div class="scene-art ritual-art" style="--glow:' + glow.toFixed(2) + '">' + ic('lantern') + '</div>'
      + '<h2>Большой фонарь</h2>'
      + '<p class="muted">' + (taps === 0
          ? 'Коснись фонаря три раза — и в городке наступит новый день.'
          : taps < need ? 'Ещё ' + (need - taps) + ' ' + plural(need - taps, ['касание', 'касания', 'касаний']) + '…'
          : 'Фонарь зажёгся!') + '</p>'
      + '<div class="ritual-dots">' + Array.from({ length: need }, (_, i) =>
          '<i class="' + (i < taps ? 'on' : '') + '"></i>').join('') + '</div>'
      + '<button class="btn btn-primary btn-wide" id="tap">' + (taps === 0 ? 'Коснуться фонаря' : 'Ещё раз') + '</button>'
      + '<button class="btn btn-ghost btn-wide" data-back>← В городок</button></div>';

    $('#tap', stage).onclick = () => {
      taps += 1;
      if (taps < need) { chime(); paint(); return; }
      finish();
    };
    $('[data-back]', stage).onclick = () => renderTown();
  };

  const finish = () => {
    const from = w.day;
    w.day += 1;
    w.dailyDone = [];
    w.sparkToday = false;
    w.questDone = false;
    w.lastVisit = dayKey(Date.now());
    w.streak = LanternCore.maxStreak(state.events);
    const streakBonus = LanternCore.streakBonus(w.streak);
    const bonus = 2 + Math.min(3, w.day) + streakBonus;
    w.coins += bonus;
    const opened = ZONES.find(z => z.day === w.day);
    log('day_advanced', {
      content_id: 'ritual', from, to: w.day, taps: need,
      duration_ms: Math.round(performance.now() - t0),
    });
    save();
    chime();
    updateTopbar();

    stage.innerHTML = '<div class="scene">'
      + '<div class="scene-art glow">' + ic('lantern') + '</div>'
      + '<h2>День ' + w.day + '</h2>'
      + '<p class="muted">Фонариков горит: ' + Math.min(6, w.day) + '</p>'
      + '<p class="reward-line">' + ic('coin') + ' +' + bonus + '</p>'
      + (streakBonus ? '<p class="tiny">Бонус за серию: ' + w.streak + ' '
          + plural(w.streak, ['день', 'дня', 'дней']) + ' подряд — +' + streakBonus + '</p>' : '')
      + (opened ? '<div class="spark-card"><div class="spark-ico">' + ic('spark') + '</div>'
          + '<div><b>Открылось новое место</b><p class="tiny">' + opened.name + ' — загляни туда завтра</p></div></div>' : '')
      + '<button class="btn btn-primary btn-wide" id="go">В городок</button></div>';
    $('#go', stage).onclick = () => renderTown();
  };

  paint();
}

function renderAvatarPick() {
  const stage = $('#stage');
  const t0 = performance.now();
  log('scene_enter', { content_id: 'avatar_select' });
  stage.innerHTML = '<div class="town"><h2 class="town-title">Кто пойдёт зажигать фонари?</h2>'
    + '<p class="muted">Выбери героя — его домик появится в городке</p><div class="town-grid">'
    + AVATARS.map(a => '<button class="zone" data-av="' + a.id + '" style="align-items:center;text-align:center">'
      + '<span class="zone-icon" style="font-size:46px">' + avatarIcon(a.id) + '</span>'
      + '<span class="zone-title">' + a.name + '</span></button>').join('')
    + '</div></div>';
  $$('[data-av]', stage).forEach(btn => btn.onclick = () => {
    const latency = Math.round(performance.now() - t0);
    state.world.avatar = btn.dataset.av;
    save();
    log('choice_made', { content_id: 'avatar', choice_id: btn.dataset.av, latency_ms: latency });
    blog('skin_change', { slot: 'avatar', value: btn.dataset.av });
    blip(700);
    renderTown();
  });
}

function openAct(id) {
  log('scene_enter', { content_id: id });
  blog('task_accept', { task_kind: id });
  if (id === 'search') return actSearch();
  if (id === 'rhythm') return actRhythm();
  if (id === 'bridge') return actBridge();
  if (id === 'quiet') return actQuiet();
}

/* ---------------- награды ---------------- */

function maybeSpark() {
  const w = state.world;
  if (w.sparks.length >= SPARKS.length) return null;
  const chance = w.sparkToday ? LanternCore.SPARK_CHANCE : 1;
  const roll = LanternCore.rollSpark(Math.random, w.sparkPity || 0, chance);
  w.sparkPity = roll.pity;
  if (!roll.hit) return null;
  const left = SPARKS.filter(s => !w.sparks.includes(s.id));
  if (!left.length) return null;
  const pick = left[Math.floor(Math.random() * left.length)];
  w.sparks.push(pick.id);
  w.sparkToday = true;
  log('spark_found', { content_id: pick.id });
  return pick;
}

function completeAct(id, win) {
  const w = state.world;
  const first = !w.dailyDone.includes(id);
  if (first) w.dailyDone.push(id);
  const coins = LanternCore.actCoins(first, win);
  w.coins += coins;
  w.totalEvents += 1;
  log('reward', { content_id: id, coins, first_today: first });
  const spark = maybeSpark();
  save();
  return { coins, spark };
}

function showResult(title, text, opts) {
  opts = opts || {};
  const stage = $('#stage');
  stage.innerHTML = '<div class="scene">'
    + '<div class="scene-art">' + ic(opts.icon || 'spark') + '</div>'
    + '<h2>' + title + '</h2>'
    + '<p class="muted">' + text + '</p>'
    + (opts.coins ? '<p class="reward-line">' + ic('coin') + ' +' + opts.coins + '</p>' : '')
    + (opts.spark ? '<div class="spark-card"><div class="spark-ico">' + ic('spark') + '</div>'
        + '<div><b>Новая искра: ' + opts.spark.name + '</b><p class="tiny">' + opts.spark.story + '</p></div></div>' : '')
    + '<button class="btn btn-primary btn-wide" id="res-ok">Дальше</button>'
    + '</div>';
  chime();
  updateTopbar();
  $('#res-ok', stage).onclick = () => renderTown();
}

/* ---------------- мини-игра: огоньки ---------------- */

const RHYTHM_TIERS = [
  { need: 4, total: 6, ms: 2400 },
  { need: 5, total: 6, ms: 1900 },
  { need: 6, total: 7, ms: 1500 },
];

function actRhythm() {
  const w = state.world;
  const tier = w.tier.rhythm || 1;
  const cfg = RHYTHM_TIERS[tier - 1];
  const stage = $('#stage');
  const t0 = performance.now();
  let round = 0, hits = 0, misses = 0, premature = 0, active = -1, timer = null, done = false;

  log('minigame_attempt', { content_id: 'rhythm', attempt_no: tier, tier });

  function draw() {
    stage.innerHTML = '<div class="scene">'
      + '<h2>Зажги огоньки</h2>'
      + '<p class="muted">Нажимай на фонарик, когда он загорится</p>'
      + '<div class="lamps">' + Array.from({ length: cfg.total }, (_, i) =>
          '<button class="lamp" data-k="' + i + '">' + ic('lantern') + '</button>').join('') + '</div>'
      + '<p class="score">' + hits + ' / ' + cfg.need + '</p>'
      + '<button class="btn btn-ghost" id="rh-exit">Выйти</button></div>';
    $$('.lamp', stage).forEach(b => b.onclick = () => tap(Number(b.dataset.k)));
    $('#rh-exit', stage).onclick = () => { done = true; clearTimeout(timer); finish(false); };
  }

  function nextRound() {
    if (done) return;
    if (round >= cfg.total) return finish(hits >= cfg.need);
    round++;
    active = Math.floor(Math.random() * cfg.total);
    const el = $('.lamp[data-k="' + active + '"]', stage);
    if (el) el.classList.add('on');
    blip(880, 0.05);
    timer = setTimeout(() => {
      if (done) return;
      if (el) el.classList.remove('on');
      misses++;
      nextRound();
    }, cfg.ms);
  }

  function tap(k) {
    if (done) return;
    if (k === active) {
      hits++;
      const el = $('.lamp[data-k="' + k + '"]', stage);
      if (el) { el.classList.remove('on'); el.classList.add('hit'); }
      blip(1040, 0.08);
      clearTimeout(timer);
      const sc = $('.score', stage);
      if (sc) sc.textContent = hits + ' / ' + cfg.need;
      setTimeout(nextRound, 260);
    } else {
      premature++;
      blip(220, 0.05);
    }
  }

  function finish(win) {
    if (done && win === undefined) return;
    done = true;
    clearTimeout(timer);
    log('minigame_result', {
      content_id: 'rhythm', attempt_no: tier, tier, outcome: win ? 'win' : 'lose',
      hits, misses, premature, duration_ms: Math.round(performance.now() - t0),
    });
    if (win) {
      blog('task_complete', { task_kind: 'rhythm' });
      blog('emotional_expression', { expression: 'joy', trigger: 'task_complete' });
      w.lastWasFail = false;
      w.lossStreak = 0;
      const up = LanternCore.nextTier(tier, { win: true, confident: hits >= cfg.need + 1, max: 3 });
      if (up !== tier) { w.tier.rhythm = up; log('tier_up', { content_id: 'rhythm', tier: up }); }
      const r = completeAct('rhythm', true);
      return showResult('Огоньки горят!', 'Ты поймал ' + hits + ' ' + plural(hits, ['огонёк', 'огонька', 'огоньков']) + '.', { coins: r.coins, spark: r.spark });
    }
    w.lastWasFail = true;
    blog('emotional_expression', { expression: 'disappointment', trigger: 'task_fail' });
    /* Две неудачи подряд — мягко спускаем сложность, чтобы не застрять. */
    w.lossStreak = (w.lossStreak || 0) + 1;
    const down = LanternCore.nextTier(tier, { win: false, lossStreak: w.lossStreak, max: 3 });
    if (down !== tier) {
      w.tier.rhythm = down;
      log('tier_down', { content_id: 'rhythm', tier: down, loss_streak: w.lossStreak });
    }
    stage.innerHTML = '<div class="scene">'
      + '<div class="scene-art">' + ic('moon') + '</div>'
      + '<h2>Ой! Огоньки разлетелись</h2>'
      + '<p class="muted">Бывает. Попробуем ещё раз?</p>'
      + '<button class="btn btn-primary btn-wide" id="again">Ещё раз</button>'
      + '<button class="btn btn-ghost btn-wide" id="later">Позже</button></div>';
    $('#again', stage).onclick = () => { log('retry', { content_id: 'rhythm' }); actRhythm(); };
    $('#later', stage).onclick = () => {
      log('quit_after_fail', { content_id: 'rhythm' });
      blog('task_abandon', { task_kind: 'rhythm', wait_sec: Math.round((performance.now() - t0) / 1000) });
      renderTown();
    };
  }

  draw();
  setTimeout(nextRound, 600);
}

/* ---------------- мини-игра: мостик ---------------- */

const BRIDGE_TIERS = [
  { cols: 5, stones: 6, blocked: [] },
  { cols: 6, stones: 7, blocked: [[2, 1]] },
  { cols: 7, stones: 9, blocked: [[2, 1], [4, 1]] },
];

function actBridge() {
  const w = state.world;
  const tier = w.tier.bridge || 1;
  const cfg = BRIDGE_TIERS[tier - 1];
  const rows = 3;
  const start = { r: 1, c: 0 };
  const end = { r: 1, c: cfg.cols - 1 };
  const blocked = new Set(cfg.blocked.map(b => b[0] + ',' + b[1]));
  const placed = new Set();
  const stage = $('#stage');
  const t0 = performance.now();
  let attempts = 0;

  log('minigame_attempt', { content_id: 'bridge', attempt_no: tier, tier });

  const key = (r, c) => r + ',' + c;

  function connected() {
    const seen = new Set([key(start.r, start.c)]);
    const q = [[start.r, start.c]];
    while (q.length) {
      const cur = q.shift();
      const r = cur[0], c = cur[1];
      if (r === end.r && c === end.c) return true;
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (let i = 0; i < dirs.length; i++) {
        const nr = r + dirs[i][0], nc = c + dirs[i][1], k = key(nr, nc);
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cfg.cols) continue;
        if (seen.has(k)) continue;
        const walkable = (nr === start.r && nc === start.c) || (nr === end.r && nc === end.c) || placed.has(k);
        if (!walkable || blocked.has(k)) continue;
        seen.add(k);
        q.push([nr, nc]);
      }
    }
    return false;
  }

  function draw(msg) {
    let grid = '';
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cfg.cols; c++) {
        const k = key(r, c);
        const isStart = r === start.r && c === start.c;
        const isEnd = r === end.r && c === end.c;
        const cls = isStart ? 'bank' : isEnd ? 'home' : blocked.has(k) ? 'rock' : placed.has(k) ? 'stone' : 'water';
        grid += '<button class="cell ' + cls + '" data-r="' + r + '" data-c="' + c + '">'
          + (isEnd ? ic('house') : '') + '</button>';
      }
    }
    stage.innerHTML = '<div class="scene scene-wide">'
      + '<h2>Мостик через ручей</h2>'
      + '<p class="muted">Поставь камешки так, чтобы перейти на другой берег</p>'
      + '<div class="river" style="--cols:' + cfg.cols + '">' + grid + '</div>'
      + '<p class="score">Камешков осталось: ' + (cfg.stones - placed.size) + '</p>'
      + (msg ? '<p class="hint">' + msg + '</p>' : '')
      + '<button class="btn btn-primary btn-wide" id="br-check">Проверить</button>'
      + '<button class="btn btn-ghost btn-wide" id="br-exit">Выйти</button></div>';

    $$('.cell', stage).forEach(b => b.onclick = () => {
      const r = Number(b.dataset.r), c = Number(b.dataset.c), k = key(r, c);
      if (blocked.has(k) || (r === start.r && c === start.c) || (r === end.r && c === end.c)) return;
      if (placed.has(k)) placed.delete(k);
      else if (placed.size < cfg.stones) placed.add(k);
      else return toast('Камешки закончились — убери лишний');
      blip(placed.has(k) ? 520 : 380, 0.05);
      draw('');
    });
    $('#br-check', stage).onclick = check;
    $('#br-exit', stage).onclick = () => {
      log('exit_scene', { content_id: 'bridge' });
      blog('task_abandon', { task_kind: 'bridge', wait_sec: Math.round((performance.now() - t0) / 1000) });
      renderTown();
    };
  }

  function check() {
    attempts++;
    if (connected()) {
      blog('task_complete', { task_kind: 'bridge' });
      blog('emotional_expression', { expression: 'joy', trigger: 'task_complete' });
      w.lastWasFail = false;
      log('minigame_result', {
        content_id: 'bridge', attempt_no: tier, tier, outcome: 'win',
        attempts, stones_used: placed.size, duration_ms: Math.round(performance.now() - t0),
      });
      w.lossStreak = 0;
      const up = LanternCore.nextTier(tier, { win: true, confident: attempts <= 1, max: 3 });
      if (up !== tier) { w.tier.bridge = up; log('tier_up', { content_id: 'bridge', tier: up }); }
      const r = completeAct('bridge', true);
      return showResult('Перешёл через ручей!', 'Мостик получился крепкий.', { coins: r.coins, spark: r.spark, icon: 'bridge' });
    }
    w.lastWasFail = true;
    log('bridge_check', { content_id: 'bridge', attempts, stones_used: placed.size, connected: false });
    const hint = attempts === 1 ? 'Пока не сходится. Попробуй другой путь.' : 'Подсказка: путь не обязательно прямой.';
    draw(hint);
  }

  draw('');
}

/* ---------------- мини-игра: ёжик и шапка ---------------- */

function actSearch() {
  const stage = $('#stage');
  const t0 = performance.now();
  const spots = [
    { id: 'bench', name: 'Скамейка', icon: 'house', miss: 'Под скамейкой только сухие листья.' },
    { id: 'bush', name: 'Кусты', icon: 'leaf', miss: 'В кустах кто-то шуршит, но шапки нет.' },
    { id: 'well', name: 'Колодец', icon: 'moon', miss: 'В колодце темно и тихо. Только капли.' },
  ];
  const hatAt = spots[Math.floor(Math.random() * spots.length)].id;
  const order = [];

  function draw(msg) {
    stage.innerHTML = '<div class="scene">'
      + '<div class="scene-art">' + ic('hedgehog') + '</div>'
      + '<h2>Ёжик потерял шапку</h2>'
      + '<p class="muted">Он сидит на скамейке и вздыхает. Где поищем?</p>'
      + (msg ? '<p class="hint">' + msg + '</p>' : '')
      + '<div class="spots">' + spots.map(s =>
          '<button class="spot" data-spot="' + s.id + '">' + ic(s.icon) + '<span>' + s.name + '</span></button>').join('') + '</div>'
      + '<button class="btn btn-ghost btn-wide" id="sr-exit">Уйти по делам</button></div>';

    $$('[data-spot]', stage).forEach(b => b.onclick = () => pick(b.dataset.spot));
    $('#sr-exit', stage).onclick = () => {
      log('choice_made', { content_id: 'search', choice_id: 'leave', latency_ms: Math.round(performance.now() - t0), searched: order.length });
      log('quit_after_fail', { content_id: 'search' });
      blog('task_abandon', { task_kind: 'search', wait_sec: Math.round((performance.now() - t0) / 1000) });
      renderTown();
    };
  }

  function pick(id) {
    if (!order.includes(id)) order.push(id);
    log('search_click', { content_id: 'search', spot: id, order: order.length });
    blip(500, 0.05);
    if (id === hatAt) return found();
    draw(spots.find(s => s.id === id).miss);
  }

  function found() {
    const tFound = Math.round(performance.now() - t0);
    log('hat_found', { content_id: 'search', searched: order.length, duration_ms: tFound });
    stage.innerHTML = '<div class="scene">'
      + '<div class="scene-art">' + ic('spark') + '</div>'
      + '<h2>Вот она!</h2>'
      + '<p class="muted">Шапка нашлась. Ёжик смотрит на тебя и ждёт.</p>'
      + '<div class="choices">'
      + '<button class="choice" data-ch="give">Отдать ёжику</button>'
      + '<button class="choice" data-ch="keep">Примерить самому</button>'
      + '<button class="choice" data-ch="leave">Положить на скамейку</button>'
      + '</div></div>';
    const tChoice = performance.now();
    $$('[data-ch]', stage).forEach(b => b.onclick = () => {
      const ch = b.dataset.ch;
      log('choice_made', { content_id: 'search', choice_id: ch, latency_ms: Math.round(performance.now() - tChoice), searched: order.length });
      if (ch === 'give') state.world.npc.hedgehog = Math.min(3, state.world.npc.hedgehog + 1);
      blog('task_complete', { task_kind: 'search' });
      blog('emotional_expression', { expression: 'joy', trigger: 'task_complete' });
      const r = completeAct('search', true);
      const text = ch === 'give'
        ? 'Ёжик натянул шапку и сразу повеселел. Он проводил тебя до площади.'
        : ch === 'keep'
          ? 'Шапка оказалась тёплой. Ёжик вздохнул, но не обиделся — он умеет ждать.'
          : 'Ты положил шапку на видное место. Ёжик найдёт её сам, когда захочет.';
      showResult('Шапка нашлась', text, { coins: r.coins, spark: r.spark, icon: 'hedgehog' });
    });
  }

  draw('');
}

/* ---------------- мини-игра: уголок покоя ---------------- */

function actQuiet() {
  const stage = $('#stage');
  const t0 = performance.now();
  const afterFail = !!state.world.lastWasFail;
  let breath = 0;
  let holdTimer = null;
  let holding = false;
  let pct = 0;
  const need = 3;

  log('quiet_corner_enter', { after_fail: afterFail });

  function draw() {
    stage.innerHTML = '<div class="scene">'
      + '<div class="scene-art">' + ic('moon') + '</div>'
      + '<h2>Уголок покоя</h2>'
      + '<p class="muted">Подержи кнопку и подыши. ' + breath + ' из ' + need + '</p>'
      + '<button class="breath" id="breath"><span id="breath-fill"></span><span class="breath-txt">Держи</span></button>'
      + '<button class="btn btn-ghost btn-wide" id="q-exit">Хватит</button></div>';

    const btn = $('#breath', stage);
    const fill = $('#breath-fill', stage);
    btn.addEventListener('pointerdown', e => { e.preventDefault(); start(); });
    btn.addEventListener('pointerup', stop);
    btn.addEventListener('pointerleave', stop);
    btn.addEventListener('pointercancel', stop);
    $('#q-exit', stage).onclick = () => {
      log('quiet_corner_exit', { after_fail: afterFail, breaths: breath });
      renderTown();
    };
    if (fill) fill.style.height = pct + '%';
  }

  function start() {
    if (holding) return;
    holding = true;
    const t0h = performance.now();
    holdTimer = setInterval(() => {
      pct = Math.min(100, ((performance.now() - t0h) / 3000) * 100);
      const fill = $('#breath-fill');
      if (fill) fill.style.height = pct + '%';
      if (pct >= 100) {
        clearInterval(holdTimer);
        holding = false;
        breath++;
        blip(520, 0.05);
        if (breath >= need) return done();
        pct = 0;
        draw();
      }
    }, 60);
  }

  function stop() {
    holding = false;
    clearInterval(holdTimer);
  }

  function done() {
    log('quiet_corner_done', { after_fail: afterFail, duration_ms: Math.round(performance.now() - t0) });
    const r = completeAct('quiet', true);
    showResult('Стало тише', 'Ты подышал, и фонарь снова горит ровно.', { coins: r.coins, spark: r.spark, icon: 'moon' });
  }

  draw();
}

/* ---------------- домик ---------------- */

const ROOM_SLOTS = {
  plant: 'floor-l',
  cat: 'floor-c',
  lamp: 'floor-r',
  picture: 'wall-l',
  shelf: 'wall-r',
};

function roomArt(w, wall) {
  return roomScene(wall, w.house.items, w.avatar);
}

function roomScene(wall, items, avatarId) {
  const slot = { 'wall-l': '', 'wall-r': '', 'floor-l': '', 'floor-c': '', 'floor-r': '' };
  (items || []).forEach(id => {
    const d = DECOR.find(x => x.id === id);
    const k = ROOM_SLOTS[id];
    if (!d || !k) return;
    slot[k] = '<span class="room-item' + (id === 'lamp' ? ' glowing' : '') + '">' + ic(d.icon) + '</span>';
  });
  return '<div class="room" style="--wall:' + wall + '">'
    + '<div class="room-wall">'
    + '<div class="room-window"><i class="moon"></i><i class="st s1"></i><i class="st s2"></i><i class="st s3"></i></div>'
    + '<div class="slot wall-l">' + slot['wall-l'] + '</div>'
    + '<div class="slot wall-r">' + slot['wall-r'] + '</div>'
    + '</div>'
    + '<div class="room-floor">'
    + '<div class="rug"></div>'
    + '<div class="slot floor-l">' + slot['floor-l'] + '</div>'
    + '<div class="slot floor-c">' + slot['floor-c'] + '</div>'
    + '<div class="slot floor-r">' + slot['floor-r'] + '</div>'
    + '<div class="room-ava">' + avatarIcon(avatarId) + '</div>'
    + '</div>'
    + '</div>';
}

function actHouse() {
  const w = state.world;
  const stage = $('#stage');
  log('scene_enter', { content_id: 'house' });

  function paint() {
    const wall = (WALLS.find(x => x.id === w.house.wall) || WALLS[0]).color;
    stage.innerHTML = '<div class="town">'
      + '<h2 class="town-title">Твой домик</h2>'
      + roomArt(w, wall)
      + '<h3 class="sec-title">Обои</h3>'
      + '<div class="chips">' + WALLS.map(x => {
          const owned = x.cost === 0 || w.wallsOwned.includes(x.id);
          return '<button class="chip ' + (w.house.wall === x.id ? 'active' : '') + '" data-wall="' + x.id + '">'
            + x.name + (owned ? '' : ' · ' + x.cost + ' ' + ic('coin')) + '</button>';
        }).join('') + '</div>'
      + '<h3 class="sec-title">Вещи</h3>'
      + '<div class="shop">' + DECOR.map(d => {
          const owned = w.house.items.includes(d.id);
          return '<button class="shop-item ' + (owned ? 'owned' : '') + '" data-buy="' + d.id + '" ' + (owned ? 'disabled' : '') + '>'
            + '<span class="shop-ico">' + ic(d.icon) + '</span>'
            + '<span class="shop-name">' + d.name + '</span>'
            + '<span class="shop-cost">' + (owned ? 'есть' : d.cost + ' ' + ic('coin')) + '</span>'
            + '</button>';
        }).join('') + '</div>'
      + '<button class="btn btn-ghost btn-wide" data-back>← В городок</button>'
      + '</div>';

    $$('[data-wall]', stage).forEach(b => b.onclick = () => {
      const x = WALLS.find(v => v.id === b.dataset.wall);
      const owned = x.cost === 0 || w.wallsOwned.includes(x.id);
      if (!owned) {
        if (w.coins < x.cost) return toast('Не хватает огоньков');
        w.coins -= x.cost;
        w.wallsOwned.push(x.id);
        log('item_bought', { content_id: 'wall:' + x.id, cost: x.cost });
      }
      w.house.wall = x.id;
      log('customization_saved', { content_id: 'house', wall: x.id });
      save(); blip(620);
      paint();
    });

    $$('[data-buy]', stage).forEach(b => b.onclick = () => {
      const d = DECOR.find(v => v.id === b.dataset.buy);
      if (w.house.items.includes(d.id)) return;
      if (w.coins < d.cost) return toast('Не хватает огоньков — поиграй ещё');
      w.coins -= d.cost;
      w.house.items.push(d.id);
      log('item_bought', { content_id: d.id, cost: d.cost });
      save(); chime();
      paint();
      updateTopbar();
    });

    const back = $('[data-back]', stage);
    if (back) back.onclick = () => renderTown();
    updateTopbar();
  }

  paint();
}

/* ---------------- коллекция ---------------- */

function actCollection() {
  const w = state.world;
  const stage = $('#stage');
  log('scene_enter', { content_id: 'collection' });
  stage.innerHTML = '<div class="town">'
    + '<h2 class="town-title">Коллекция искр</h2>'
    + '<p class="muted">' + w.sparks.length + ' из ' + SPARKS.length + ' · искры находятся в делах городка</p>'
    + '<div class="spark-grid">' + SPARKS.map(sp => {
        const has = w.sparks.includes(sp.id);
        return '<button class="spark-item ' + (has ? 'found' : 'locked') + '" data-spark="' + sp.id + '"'
          + (has ? ' style="--tint:' + sp.tint + '"' : '') + '>'
          + '<span class="spark-ico">' + (has ? ic(sp.icon) : ic('lock')) + '</span>'
          + '<span class="spark-name">' + (has ? sp.name : '???') + '</span></button>';
      }).join('') + '</div>'
    + '<div id="spark-story" class="spark-story"></div>'
    + '<button class="btn btn-ghost btn-wide" data-back>← В городок</button></div>';

  $$('[data-spark]', stage).forEach(b => b.onclick = () => {
    const sp = SPARKS.find(x => x.id === b.dataset.spark);
    const has = w.sparks.includes(sp.id);
    const box = $('#spark-story', stage);
    box.style.setProperty('--tint', has ? sp.tint : 'rgba(255,255,255,.15)');
    box.innerHTML = has
      ? '<div class="story-ico">' + ic(sp.icon) + '</div><div><b>' + sp.name + '</b><p class="tiny">' + sp.story + '</p></div>'
      : '<div class="story-ico">' + ic('lock') + '</div><div><b>Ещё не найдена</b><p class="tiny">Загляни в дела городка — искры прячутся там.</p></div>';
    if (has) blip(700);
  });
  $('[data-back]', stage).onclick = () => renderTown();
}

function actPostcard() {
  const link = makeVisitLink();
  log('postcard_created', { content_id: 'postcard' });
  const stage = $('#stage');
  stage.innerHTML = '<div class="scene">'
    + '<div class="scene-art">' + ic('spark') + '</div>'
    + '<h2>Открытка другу</h2>'
    + '<p class="muted">Отправь ссылку — друг увидит твой городок и заберёт светлячка.</p>'
    + '<input class="link-box" id="link-box" readonly value="' + link + '">'
    + '<button class="btn btn-primary btn-wide" id="copy">Скопировать ссылку</button>'
    + '<button class="btn btn-ghost btn-wide" data-back>← В городок</button></div>';
  $('#copy', stage).onclick = async () => {
    const box = $('#link-box', stage);
    box.select();
    try { await navigator.clipboard.writeText(link); toast('Ссылка скопирована'); }
    catch (e) { document.execCommand('copy'); toast('Ссылка скопирована'); }
  };
  $('[data-back]', stage).onclick = () => renderTown();
}

function b64url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach(b => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function makeVisitLink() {
  const w = state.world;
  const snap = {
    n: state.child ? state.child.nick : 'друг',
    d: w.day, s: w.sparks.length,
    h: { wall: w.house.wall }, i: w.house.items, a: w.avatar,
  };
  return location.origin + location.pathname + '?visit=' + b64url(JSON.stringify(snap));
}

function makeReportLink() {
  const rep = weeklyReport();
  if (!rep) return null;
  const snap = Object.assign({ k: 'spec' }, rep.specialist);
  return location.origin + location.pathname + '?report=' + b64url(JSON.stringify(snap));
}

function readReport() {
  const raw = new URLSearchParams(location.search).get('report');
  if (!raw) return null;
  try {
    const b64 = raw.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64);
    const bytes = Uint8Array.from(bin, ch => ch.charCodeAt(0));
    const snap = JSON.parse(new TextDecoder().decode(bytes));
    return snap && snap.k === 'spec' ? snap : null;
  } catch (e) { return null; }
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

function summaryRows(a) {
  return [
    ['Время в игре', a.total_play_minutes + ' мин'],
    ['Строительных действий', a.build_events],
    ['Удалений построек', a.build_remove_events],
    ['Доля завершённых заданий', a.task_complete_rate == null ? '—' : Math.round(a.task_complete_rate * 100) + '%'],
    ['Смен внешнего вида', a.skin_changes],
    ['Социальных взаимодействий', a.social_interactions],
  ].map(r => proRow(r[0], r[1])).join('');
}

function notesList(items) {
  return '<ul class="notes">' + (items || []).map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>';
}

function renderReport(snap) {
  const el = $('#visit-stage');
  const blocked = !snap.disclaimer || LanternInsight.complianceScan(snap).length;
  if (blocked) {
    el.innerHTML = '<div class="town report"><div class="empty">Файл не прошёл проверку этики: '
      + 'в нём нет дисклеймера или есть запрещённые формулировки. Покажите его разработчику.</div></div>';
    return;
  }
  const a = snap.activity_summary || {};
  el.innerHTML = '<div class="town report">'
    + '<h2 class="town-title">Обезличенные наблюдения</h2>'
    + '<p class="muted">' + esc(snap.child_id) + ' · ' + esc(snap.period) + '</p>'
    + '<p class="tiny">В файле нет имени, контактов и сырых событий. Это описание игровых действий, а не оценка ребёнка.</p>'
    + '<h3 class="sec-title">Частоты за неделю</h3>'
    + '<div class="table-wrap"><table class="table">' + summaryRows(a) + '</table></div>'
    + '<h3 class="sec-title">Тренды</h3>'
    + notesList(snap.trend_notes)
    + '<h3 class="sec-title">Описание поведенческих паттернов</h3>'
    + notesList(snap.observation_flags)
    + '<div class="disclaimer"><b>Дисклеймер.</b> ' + esc(snap.disclaimer) + '.</div>'
    + '<p class="tiny">Сырые обезличенные события не входят в ссылку. Их смотрит только специалист '
    + 'в отдельной среде, и такой доступ должен журналироваться.</p>'
    + '</div>';
}

function readVisit() {
  const m = new URLSearchParams(location.search).get('visit');
  if (!m) return null;
  try {
    const b64 = m.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64);
    const bytes = Uint8Array.from(bin, ch => ch.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch (e) { return null; }
}

function renderVisit(snap) {
  const wall = (WALLS.find(x => x.id === (snap.h && snap.h.wall)) || WALLS[0]).color;
  const el = $('#visit-stage');
  el.innerHTML = '<div class="town">'
    + '<h2 class="town-title">В гостях у ' + esc(snap.n || 'друга') + '</h2>'
    + '<p class="muted">День ' + snap.d + ' · искр собрано: ' + snap.s + '</p>'
    + roomScene(wall, snap.i || [], snap.a)
    + '<div class="spark-card"><div class="spark-ico">' + ic('spark') + '</div>'
    + '<div><b>Тебе оставили светлячка</b><p class="tiny">Забери его в свой городок.</p></div></div>'
    + '<button class="btn btn-primary btn-wide" id="take">Забрать светлячка</button>'
    + '<button class="btn btn-ghost btn-wide" id="skip">На главную</button></div>';

  $('#skip', el).onclick = () => { location.href = location.pathname; };

  $('#take', el).onclick = () => {
    state.world.coins += 3;
    state.world.guests += 1;
    const sp = maybeSpark();
    log('postcard_received', { content_id: 'visit', spark: sp ? sp.id : null });
    save();
    el.innerHTML = '<div class="scene">'
      + '<div class="scene-art glow">' + ic('spark') + '</div>'
      + '<h2>Светлячок твой</h2>'
      + '<p class="muted">Он прилетел из чужого городка.</p>'
      + '<p class="reward-line">' + ic('coin') + ' +3</p>'
      + (sp ? '<div class="spark-card"><div class="spark-ico">' + ic('spark') + '</div><div><b>' + sp.name + '</b><p class="tiny">' + sp.story + '</p></div></div>' : '')
      + '<button class="btn btn-primary btn-wide" id="go">В свой городок</button></div>';
    chime();
    $('#go', el).onclick = () => { location.href = location.pathname; };
  };
}

/* ---------------- пауза ---------------- */

function pauseMenu() {
  const stage = $('#stage');
  stage.innerHTML = '<div class="scene">'
    + '<div class="scene-art">' + ic('moon') + '</div>'
    + '<h2>Пауза</h2>'
    + '<p class="muted">Фонарики ждут тебя.</p>'
    + '<button class="btn btn-primary btn-wide" id="p-cont">Продолжить</button>'
    + '<button class="btn btn-ghost btn-wide" id="p-notice">Что игра запоминает</button>'
    + '<button class="btn btn-ghost btn-wide" id="p-parent">Кабинет родителя</button></div>';
  $('#p-cont', stage).onclick = () => renderTown();
  $('#p-notice', stage).onclick = () => showChildNotice();
  $('#p-parent', stage).onclick = () => openCabinet();
}

function openCabinet() {
  const stage = $('#stage');
  const setup = !(state.parent && state.parent.pin);
  stage.innerHTML = '<div class="scene">'
    + '<div class="scene-art">' + ic('lock') + '</div>'
    + '<h2>' + (setup ? 'Код взрослого' : 'Кабинет под кодом') + '</h2>'
    + '<p class="muted">' + (setup
        ? 'Придумайте четыре цифры — код откроет кабинет только вам. Ребёнок сможет играть без него.'
        : 'Введите четыре цифры, чтобы открыть кабинет.') + '</p>'
    + '<input class="pin-input" id="pin" type="password" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="••••">'
    + '<button class="btn btn-primary btn-wide" id="pin-ok">' + (setup ? 'Сохранить код' : 'Открыть') + '</button>'
    + '<button class="btn btn-ghost btn-wide" id="pin-back">Назад в игру</button>'
    + '<p class="tiny">Код хранится только на этом устройстве. Восстановить его нельзя.</p></div>';

  const input = $('#pin', stage);
  input.focus();
  const submit = () => {
    const val = input.value.trim();
    if (!/^\d{4}$/.test(val)) { toast('Нужны четыре цифры'); input.value = ''; return; }
    if (setup) {
      state.parent = state.parent || {};
      state.parent.pin = val;
      save();
      show('parent');
      return;
    }
    if (val !== state.parent.pin) { toast('Код не подходит'); input.value = ''; return; }
    show('parent');
  };
  $('#pin-ok', stage).onclick = submit;
  input.onkeydown = e => { if (e.key === 'Enter') submit(); };
  $('#pin-back', stage).onclick = () => renderTown();
}

/* ============================================================
   Кабинет взрослого
   ============================================================ */

function maxStreak(ev) {
  return LanternCore.maxStreak(ev);
}

function metrics() {
  return LanternCore.computeMetrics(state.events, state.world);
}

function weekCompare(ev) {
  return LanternCore.computeMetrics(ev, state.world).week;
}

function switchTab(name) {
  $$('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === name));
}

function weekInsightBlock() {
  if (!insightAllowed()) {
    return '<div class="empty">Наблюдения отключены: нет действующего согласия опекуна.</div>';
  }
  const rep = weeklyReport();
  if (!rep) {
    return '<div class="empty">Пока нет данных наблюдений за эту неделю.<br>'
      + 'Игра начнёт записывать ключевые действия: постройки, задания, общение.</div>';
  }
  if (rep.violations.length) {
    return '<div class="empty">Сводка заблокирована проверкой этики. Покажите её разработчику.</div>';
  }
  return notesList(rep.parent.trend_notes);
}

function renderWeek(body) {
  if (!insightAllowed()) {
    body.innerHTML = '<div class="wrap"><h3 class="sec-title">Наблюдения недели</h3>'
      + weekInsightBlock() + '</div>';
    return;
  }
  const rep = weeklyReport();
  if (!rep) {
    body.innerHTML = '<div class="wrap"><h3 class="sec-title">Наблюдения недели</h3>'
      + weekInsightBlock() + '</div>';
    return;
  }
  if (rep.violations.length) {
    body.innerHTML = '<div class="wrap"><div class="empty">Сводка заблокирована проверкой этики: '
      + 'в тексте есть запрещённые формулировки.</div></div>';
    return;
  }
  const a = rep.parent.activity_summary;
  body.innerHTML = '<div class="wrap">'
    + '<h3 class="sec-title">Неделя ' + rep.period + '</h3>'
    + '<p class="muted">Только частоты и тренды. Без оценок и выводов о ребёнке.</p>'
    + '<div class="table-wrap"><table class="table">' + summaryRows(a) + '</table></div>'
    + '<h3 class="sec-title">Что изменилось</h3>'
    + notesList(rep.parent.trend_notes)
    + '<h3 class="sec-title">О чём можно спросить</h3>'
    + notesList(rep.parent.suggested_conversation_starters)
    + '<p class="tiny">Это описание игровых действий. Оно не является клинической оценкой '
    + 'и не заменяет профессиональную диагностику.</p>'
    + '<div class="row-actions">'
    + '<button class="btn btn-mini" id="week-spec">Файл для психолога</button>'
    + '<button class="btn btn-mini" id="week-pro">Специалисту</button>'
    + '</div></div>';
  $('#week-spec').onclick = () => downloadSpecialist(rep);
  $('#week-pro').onclick = () => { switchTab('pro'); renderPro($('#parent-body'), metrics()); };
}

function renderParent(tab) {
  tab = tab || 'overview';
  const m = metrics();
  const body = $('#parent-body');
  if (tab === 'week') return renderWeek(body);
  if (tab === 'pro') return renderPro(body, m);

  const w = state.world;

  body.innerHTML = '<div class="wrap">'
    + '<div class="child-head">'
    + '<div class="child-ava">' + avatarIcon(w.avatar || 'fox') + '</div>'
    + '<div><h2>' + esc(state.child && state.child.nick ? state.child.nick : 'Ребёнок') + '</h2>'
    + '<p class="muted">' + AGE_LABEL[state.child ? state.child.age : '7-9'] + ' · код ' + (state.child ? state.child.code : '----')
    + ' · «просто игра»: ' + (state.plainGame ? 'вкл' : 'выкл') + '</p></div></div>'

    + '<div class="stats">'
    + '<div class="stat"><b>' + m.day + '</b><span>день городка</span></div>'
    + '<div class="stat"><b>' + m.days + '</b><span>' + plural(m.days, ['день с игрой', 'дня с игрой', 'дней с игрой']) + '</span></div>'
    + '<div class="stat"><b>' + fmtDur(m.totalMs) + '</b><span>всего в игре</span></div>'
    + '<div class="stat"><b>' + m.sparks + '/' + SPARKS.length + '</b><span>искр собрано</span></div>'
    + '</div>'

    + '<h3 class="sec-title">Как играет</h3>'
    + '<div class="facts">'
    + fact('Сессий', m.sessions)
    + fact('Средняя сессия', m.sessions ? fmtDur(m.totalMs / m.sessions) : '—')
    + fact('Возвратов после паузы', m.returns)
    + fact('Вечерних ритуалов', m.rituals)
    + fact('Разных мест', m.variety)
    + fact('Игр пройдено', m.wins + ' из ' + m.games)
    + '</div>'

    + weekBlock(m.week)
    + '<h3 class="sec-title">Наблюдения недели</h3>'
    + weekInsightBlock()
    + '<div class="row-actions"><button class="btn btn-mini" id="btn-week">Открыть неделю</button></div>'

    + '<h3 class="sec-title">Что смотреть дальше</h3>'
    + '<div class="note">Важнее не «норма», а изменение во времени. Сравнивайте эту неделю с прошлой, а не ребёнка с другими детьми. Если что-то держится дольше двух недель и мешает спать, есть, играть — стоит поговорить со специалистом.</div>'

    + '<div class="row-actions">'
    + '<button class="btn btn-mini" id="btn-demo">Демо-данные</button>'
    + '<button class="btn btn-mini" id="btn-export">Файл для психолога</button>'
    + '<button class="btn btn-mini" id="btn-del">Удалить данные</button>'
    + '</div>'
    + '<p class="tiny">Это не диагноз и не медицинское изделие. Игра даёт материал для разговора, а не заключение.</p>'
    + '</div>';

  $('#btn-demo').onclick = loadDemo;
  $('#btn-export').onclick = exportData;
  $('#btn-del').onclick = deleteData;
  $('#btn-week').onclick = () => { switchTab('week'); renderWeek($('#parent-body')); };
}

function weekBlock(week) {
  const p = week.prev, c = week.cur;
  const empty = !p.days && !p.sessions && !c.days && !c.sessions;
  const rows = [
    ['Дней с игрой', p.days, c.days, ''],
    ['Сессий', p.sessions, c.sessions, ''],
    ['Время в игре', fmtDur(p.ms), fmtDur(c.ms), ''],
    ['Побед в делах', p.wins, c.wins, 'good'],
    ['Повторов после неудачи', p.retries, c.retries, 'good'],
    ['Выходов после неудачи', p.quitAfterFail, c.quitAfterFail, 'watch'],
  ];
  const body = rows.map(r => {
    const delta = (typeof r[1] === 'number' && typeof r[2] === 'number') ? r[2] - r[1] : null;
    const mark = delta === null || delta === 0 ? ''
      : '<span class="delta ' + (delta > 0 ? 'up' : 'down') + '">' + (delta > 0 ? '▲' : '▼') + Math.abs(delta) + '</span>';
    return '<tr><td>' + r[0] + '</td><td class="num">' + r[1] + '</td><td class="num">' + r[2] + mark + '</td></tr>';
  }).join('');
  return '<h3 class="sec-title">Динамика: эта неделя и прошлая</h3>'
    + (empty
      ? '<div class="empty">Сравнивать пока нечего: нужны данные за две недели.<br>Это нормально в начале — игра специально не спешит с выводами.</div>'
      : '<div class="table-wrap"><table class="table week"><thead><tr><th></th><th>прошлая</th><th>эта</th></tr></thead><tbody>'
        + body + '</tbody></table></div>'
        + '<p class="tiny">Сравнение только с прошлой неделей этого же ребёнка — не с другими детьми.</p>');
}

function fact(label, value) {
  return '<div class="fact"><span>' + label + '</span><b>' + value + '</b></div>';
}

function ethicsChecklistBlock() {
  const events = behaviorEvents();
  const consent = consentRecord();
  const rep = weeklyReport();
  const deidOk = events.every(e => LanternBehavior.isValidEvent(e));
  const consentOk = !!consent && LanternPrivacy.validateConsent(consent, { requireInsight: true }).ok;
  const discOk = !!(rep && rep.specialist && rep.specialist.disclaimer === LanternInsight.DISCLAIMER);
  const parentOk = !!(rep && rep.violations.length === 0);
  const statuses = LanternInsight.checklistStatuses({
    deid: { ok: deidOk, detail: deidOk ? '' : 'есть события вне схемы' },
    parentCheck: { ok: parentOk, detail: parentOk ? '' : 'нет отчёта или есть запрещённые формулировки' },
    disclaimerOk: { ok: discOk, detail: discOk ? '' : 'дисклеймер не сформирован' },
    consentCheck: { ok: consentOk, detail: consentOk ? '' : 'согласие не действует' },
    product: { delete_all: true, child_notice: true },
  });
  return '<h3 class="sec-title">Чек-лист этики</h3><ul class="notes">'
    + statuses.map(x => '<li>' + (x.status === 'PASS' ? '✓ ' : '✕ ') + esc(x.text) + '</li>').join('')
    + '</ul>';
}

function consentStatusBlock() {
  const c = consentRecord();
  const v = c ? LanternPrivacy.validateConsent(c, { requireInsight: true }) : { ok: false };
  return '<h3 class="sec-title">Согласие на наблюдения</h3>'
    + '<div class="note">' + (v.ok
      ? 'Действует. Можно отозвать — тогда новые отчёты строиться не будут.'
      : 'Не действует: наблюдения не строятся.') + '</div>'
    + '<div class="row-actions">' + (v.ok
      ? '<button class="btn btn-mini" id="btn-revoke">Отозвать согласие на наблюдения</button>'
      : '<button class="btn btn-mini" id="btn-regrant">Вернуть согласие на наблюдения</button>')
    + '</div>';
}

function trainingConsentBlock() {
  const c = consentRecord();
  const on = !!(c && c.model_training && c.model_training.allowed && !c.model_training.revoked_at);
  return '<h3 class="sec-title">Согласие на обучение моделей</h3>'
    + '<div class="note">Отдельное, необязательное и отзываемое. Без него обезличенные агрегаты '
    + 'не выгружаются для обучения моделей.</div>'
    + '<label class="consent"><input type="checkbox" id="train-opt" ' + (on ? 'checked' : '')
    + '> Разрешаю использовать обезличенные агрегаты для обучения моделей</label>';
}

function renderPro(body, m) {
  const rep = weeklyReport();
  const flags = rep && !rep.violations.length
    ? '<h3 class="sec-title">Описание поведенческих паттернов</h3>'
      + notesList(rep.specialist.observation_flags)
      + '<div class="disclaimer"><b>Дисклеймер.</b> ' + rep.specialist.disclaimer + '.</div>'
    : '<h3 class="sec-title">Описание поведенческих паттернов</h3>'
      + '<div class="empty">' + (insightAllowed()
        ? 'Пока нет недельных данных. Игра начнёт записывать ключевые действия.'
        : 'Наблюдения отключены: нет действующего согласия опекуна.') + '</div>';

  body.innerHTML = '<div class="wrap">'
    + '<h3 class="sec-title">Индикаторы (частоты)</h3>'
    + '<div class="table-wrap"><table class="table">'
    + proRow('Сессий завершено', m.sessions)
    + proRow('Суммарное время', fmtDur(m.totalMs))
    + proRow('Дней с игрой / серия', m.days + ' / ' + m.streak)
    + proRow('Развилок пройдено', m.choices)
    + proRow('Доля «подождать / уйти / отказаться»', m.choices ? Math.round(100 * m.waits / m.choices) + '%' : '—')
    + proRow('Медиана латентности выбора', m.medLat ? m.medLat + ' мс' : '—')
    + proRow('Мини-игр: побед / поражений', m.wins + ' / ' + m.loses)
    + proRow('Повторов после проигрыша', m.retries)
    + proRow('Выходов сразу после проигрыша', m.quitAfterFail)
    + proRow('Заходов в «уголок покоя»', m.quiet + (m.quietAfterFail ? ' (после неудачи: ' + m.quietAfterFail + ')' : ''))
    + proRow('Вечерних ритуалов', m.rituals)
    + proRow('Разных сцен', m.variety)
    + '</table></div>'
    + flags
    + ethicsChecklistBlock()
    + consentStatusBlock()
    + trainingConsentBlock()
    + '<div class="row-actions">'
    + '<button class="btn btn-mini" id="btn-report">Ссылка для специалиста</button>'
    + '<button class="btn btn-mini" id="btn-spec-file">Файл для психолога</button>'
    + '<button class="btn btn-mini" id="btn-events">Обезличенные события</button>'
    + '<button class="btn btn-mini" id="btn-consent-file">Файл согласия</button>'
    + '<button class="btn btn-mini" id="btn-del-pro">Удалить все данные</button>'
    + '</div>'
    + '<div id="report-box"></div>'
    + '<p class="tiny">Ссылка и файл содержат только обезличенную сводку и дисклеймер. '
    + 'Сырые события выгружаются отдельным файлом: специалист открывает его в отдельной среде, '
    + 'и такой доступ должен журналироваться.</p>'
    + '</div>';

  const revoke = $('#btn-revoke');
  if (revoke) revoke.onclick = () => {
    if (!confirm('Отозвать согласие на наблюдения? Новые отчёты строиться не будут.')) return;
    const c = consentRecord();
    if (!c) return;
    saveConsent(LanternPrivacy.revokeInsight(c, Date.now()));
    toast('Согласие на наблюдения отозвано');
    renderPro($('#parent-body'), metrics());
  };

  const regrant = $('#btn-regrant');
  if (regrant) regrant.onclick = () => {
    const c = consentRecord();
    saveConsent(LanternPrivacy.grantInsight(c, Date.now()));
    toast('Согласие на наблюдения снова действует');
    renderPro($('#parent-body'), metrics());
  };

  const train = $('#train-opt');
  if (train) train.onchange = () => {
    const base = consentRecord();
    if (!base) {
      train.checked = false;
      toast('Сначала подтвердите согласие на экране «Что игра запоминает»');
      return;
    }
    saveConsent(train.checked
      ? LanternPrivacy.grantTraining(base, Date.now())
      : LanternPrivacy.revokeTraining(base, Date.now()));
    toast(train.checked ? 'Согласие на обучение выдано (можно отозвать)' : 'Согласие на обучение отозвано');
  };

  $('#btn-spec-file').onclick = () => downloadSpecialist(rep);
  $('#btn-events').onclick = exportEvents;
  $('#btn-consent-file').onclick = downloadConsent;
  $('#btn-del-pro').onclick = deleteData;
  $('#btn-report').onclick = () => {
    const link = makeReportLink();
    if (!link) { toast('Пока нет данных наблюдений'); return; }
    const box = $('#report-box');
    box.innerHTML = '<input class="link-box" readonly value="' + link + '">';
    const input = box.querySelector('input');
    input.select();
    navigator.clipboard.writeText(link).then(
      () => toast('Ссылка скопирована'),
      () => { try { document.execCommand('copy'); toast('Ссылка скопирована'); } catch (e) { toast('Скопируйте ссылку вручную'); } }
    );
    log('report_shared', { content_id: 'specialist_link' });
  };
}

function proRow(k, v) {
  return '<tr><td>' + k + '</td><td class="num">' + v + '</td></tr>';
}

function downloadJson(name, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
}

function downloadSpecialist(rep) {
  const r = rep || weeklyReport();
  if (!r) { toast('Пока нет данных наблюдений'); return; }
  if (r.violations.length) { toast('Отчёт заблокирован проверкой этики'); return; }
  downloadJson('gorodok-specialist-' + r.period + '.json', r.specialist);
  toast('Файл для психолога скачан');
}

function exportData() {
  downloadSpecialist();
}

function exportEvents() {
  const events = behaviorEvents();
  if (!events.length) { toast('Пока нет обезличенных событий'); return; }
  if (!confirm('Сырые обезличенные события — только для специалиста в отдельной среде. '
    + 'Открытие должно журналироваться. Продолжить?')) return;
  const period = LanternInsight.periodOf(events[events.length - 1].ts);
  downloadJson('gorodok-events-' + period + '.json', {
    usage: {
      purpose: 'manual_review',
      audit_required: true,
      note: 'Открывать только в отдельной среде; каждое открытие должно журналироваться',
    },
    child_id: events[0].child_id,
    period: period,
    events: events,
  });
  toast('Обезличенные события скачаны');
}

function downloadConsent() {
  const c = consentRecord();
  if (!c) { toast('Сначала подтвердите согласие на экране «Что игра запоминает»'); return; }
  downloadJson('gorodok-consent.json', c);
  toast('Файл согласия скачан');
}

function deleteData() {
  if (!confirm('Удалить все данные игры, журнал поведения, анонимный идентификатор и согласие? Это необратимо.')) return;
  flushSave(); // иначе отложенная запись вернёт пустой профиль обратно в localStorage
  if (BLog) BLog.clear();
  const removed = window.LanternPrivacy ? LanternPrivacy.purgeAll(localStorage) : [];
  state = freshState();
  toast('Удалено записей: ' + removed.length + '. Страница перезагрузится.');
  setTimeout(() => location.reload(), 500);
}

function loadDemo() {
  const D = 86400000, now = Date.now();
  const ev = [];
  [['garden', 6, 400000], ['pond', 5, 260000], ['square', 4, 300000],
   ['house', 4, 200000], ['collection', 2, 240000], ['quiet', 1, 160000]]
    .forEach(([id, d, ms]) => ev.push({ event: 'scene_enter', ts: now - d * D - ms, session_id: 's_demo', content_id: id }));
  const sess = (dayOffset, duration, fn) => {
    const sid = 's_demo_' + dayOffset;
    ev.push({ event: 'session_start', ts: now - dayOffset * D - duration, session_id: sid });
    fn(sid);
    ev.push({ event: 'session_end', ts: now - dayOffset * D, session_id: sid, duration_ms: duration });
  };
  const ch = (ts, content, choice, latency) => ev.push({ event: 'choice_made', ts, session_id: 's_demo', content_id: content, choice_id: choice, latency_ms: latency });

  sess(6, 380000, sid => {
    ch(now - 6 * D - 350000, 'search', 'give', 3200);
    ev.push({ event: 'minigame_result', ts: now - 6 * D - 300000, session_id: sid, content_id: 'rhythm', attempt_no: 1, outcome: 'win', hits: 5, misses: 1, premature: 0 });
    ev.push({ event: 'spark_found', ts: now - 6 * D - 299000, session_id: sid, content_id: 'ember' });
    ev.push({ event: 'day_advanced', ts: now - 6 * D - 200000, session_id: sid, from: 1, to: 2 });
  });
  sess(5, 300000, sid => {
    ch(now - 5 * D - 250000, 'search', 'wait', 9800);
    ev.push({ event: 'minigame_result', ts: now - 5 * D - 200000, session_id: sid, content_id: 'bridge', attempt_no: 1, outcome: 'lose', attempts: 3, stones_used: 6 });
    ev.push({ event: 'quit_after_fail', ts: now - 5 * D - 190000, session_id: sid, content_id: 'bridge' });
    ev.push({ event: 'quiet_corner_enter', ts: now - 5 * D - 150000, session_id: sid, after_fail: true });
    ev.push({ event: 'quiet_corner_done', ts: now - 5 * D - 144000, session_id: sid, after_fail: true, duration_ms: 6000 });
    ev.push({ event: 'day_advanced', ts: now - 5 * D - 60000, session_id: sid, from: 2, to: 3 });
  });
  sess(4, 250000, sid => {
    ch(now - 4 * D - 200000, 'search', 'leave', 8000);
    ev.push({ event: 'minigame_result', ts: now - 4 * D - 160000, session_id: sid, content_id: 'rhythm', attempt_no: 1, outcome: 'lose', hits: 3, misses: 3, premature: 2 });
    ev.push({ event: 'retry', ts: now - 4 * D - 155000, session_id: sid, content_id: 'rhythm' });
    ev.push({ event: 'minigame_result', ts: now - 4 * D - 100000, session_id: sid, content_id: 'rhythm', attempt_no: 2, outcome: 'win', hits: 4, misses: 2, premature: 1 });
    ev.push({ event: 'item_bought', ts: now - 4 * D - 90000, session_id: sid, content_id: 'plant', cost: 5 });
    ev.push({ event: 'day_advanced', ts: now - 4 * D - 40000, session_id: sid, from: 3, to: 4 });
  });
  sess(2, 210000, sid => {
    ch(now - 2 * D - 180000, 'search', 'give', 5400);
    ev.push({ event: 'minigame_result', ts: now - 2 * D - 120000, session_id: sid, content_id: 'bridge', attempt_no: 1, outcome: 'win', attempts: 1, stones_used: 3 });
    ev.push({ event: 'spark_found', ts: now - 2 * D - 119000, session_id: sid, content_id: 'pebble' });
    ev.push({ event: 'item_bought', ts: now - 2 * D - 80000, session_id: sid, content_id: 'lamp', cost: 6 });
    ev.push({ event: 'day_advanced', ts: now - 2 * D - 30000, session_id: sid, from: 4, to: 5 });
  });
  sess(1, 180000, sid => {
    ch(now - 1 * D - 150000, 'search', 'keep', 2100);
    ev.push({ event: 'minigame_result', ts: now - 1 * D - 100000, session_id: sid, content_id: 'quiet', attempt_no: 1, outcome: 'win' });
    ev.push({ event: 'return_after_gap', ts: now - 1 * D - 175000, session_id: sid, days_away: 1, coins: 1 });
  });

  // первые дни демо сдвигаем на прошлую неделю, чтобы было с чем сравнивать
  ev.forEach(e => { if (e.ts < now - 4 * D && e.ts > now - 7 * D) e.ts -= 7 * D; });
  ev.sort((a, b) => a.ts - b.ts);
  state.events = ev;
  state.world = Object.assign(freshWorld(), {
    avatar: state.world.avatar || 'fox',
    build: state.world.build || [],
    day: 6,
    coins: 18,
    sparks: ['ember', 'pebble', 'leaf', 'bell', 'star'],
    house: { wall: 'mint', items: ['plant', 'lamp'] },
    wallsOwned: ['wood', 'mint'],
    best: { rhythm: 5, bridge: 1 },
    tier: { rhythm: 2, bridge: 2 },
    npc: { hedgehog: 2, frog: 1 },
    lastVisit: dayKey(now),
    sparkToday: true,
  });
  if (window.LanternBehavior) LanternBehavior.seedDemo(localStorage, now);
  save();
  renderParent('overview');
  toast('Демо-данные загружены');
}

/* ---------------- init ---------------- */

hydrateIcons();
bindOnboarding();

const reportSnap = readReport();
const visitSnap = readVisit();
if (reportSnap) {
  show('visit');
  renderReport(reportSnap);
} else if (visitSnap) {
  show('visit');
  renderVisit(visitSnap);
} else if (state.child) {
  show('child');
} else {
  show('welcome');
}
