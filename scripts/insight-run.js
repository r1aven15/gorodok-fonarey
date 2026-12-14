#!/usr/bin/env node
/**
 * insight-run.js — недельный запуск Agent-Insight.
 *
 * Первое, что печатается в каждом запуске, — чек-лист этики с его статусами.
 * Без действующего согласия опекуна или при неанонимных событиях запуск
 * останавливается с кодом 2 и ничего не пишет в отчёты.
 *
 * Примеры:
 *   node scripts/insight-run.js --demo --consent examples/consent.json --out reports
 *   node scripts/insight-run.js --input data/week.json --prev data/prev.json --consent data/consent.json
 */
'use strict';

const fs = require('fs');
const path = require('path');
const Behavior = require('../behavior.js');
const Privacy = require('../privacy.js');
const Insight = require('../insight/insight.js');

const ROOT = path.join(__dirname, '..');

function opt(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  if (i === -1) return fallback;
  const v = process.argv[i + 1];
  return v && v.indexOf('--') !== 0 ? v : true;
}

function flag(name) {
  return process.argv.indexOf('--' + name) !== -1;
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function readText(file) {
  try { return fs.readFileSync(file, 'utf8'); } catch (e) { return ''; }
}

function productMarkers() {
  return Insight.checkProductMarkers({
    appJs: readText(path.join(ROOT, 'app.js')),
    indexHtml: readText(path.join(ROOT, 'index.html')),
    world3dHtml: readText(path.join(ROOT, 'world3d.html')),
    privacyJs: readText(path.join(ROOT, 'privacy.js')),
  });
}

function loadDataset(file, label) {
  const raw = readJson(file);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(label + ': ожидался объект { child_id, period, events }');
  }
  const allowed = ['child_id', 'period', 'events'];
  const extra = Object.keys(raw).filter(k => allowed.indexOf(k) < 0);
  if (extra.length) {
    throw new Error(label + ': лишние поля входа (' + extra.join(', ')
      + '). В конвейер допускаются только обезличенные события.');
  }
  if (!Array.isArray(raw.events) || !raw.events.length) {
    throw new Error(label + ': нужен непустой массив events');
  }
  const events = raw.events.slice().sort((a, b) => String(a.ts).localeCompare(String(b.ts)));
  const ids = Array.from(new Set(events.map(e => e.child_id)));
  if (raw.child_id && ids.some(id => id !== raw.child_id)) {
    throw new Error(label + ': child_id набора не совпадает с child_id событий');
  }
  if (ids.length !== 1) throw new Error(label + ': в наборе должен быть один child_id');
  const period = raw.period || Insight.periodOf(events[events.length - 1].ts);
  return { child_id: ids[0], period: period, events: events };
}

function demoDataset(now) {
  const events = Behavior.demoEvents(Behavior.newAnonId(), now);
  const period = Insight.periodOf(events[events.length - 1].ts);
  const prevPeriod = Insight.previousPeriod(period);
  return {
    current: { child_id: events[0].child_id, period: period, events: events.filter(e => Insight.periodOf(e.ts) === period) },
    previous: { child_id: events[0].child_id, period: prevPeriod, events: events.filter(e => Insight.periodOf(e.ts) === prevPeriod) },
  };
}

function blocked(err) {
  const statuses = err.statuses || Insight.checklistStatuses({
    deid: { ok: false, detail: 'вход не прочитан' },
    parentCheck: { ok: false, detail: 'запуск не состоялся' },
    disclaimerOk: { ok: false, detail: 'запуск не состоялся' },
    consentCheck: { ok: false, detail: 'согласие не проверено' },
    product: productMarkers(),
  });
  console.log(Insight.formatChecklist(statuses));
  console.error('\n[СТОП] ' + err.message);
  process.exit(2);
}

function main() {
  const now = opt('now') ? Date.parse(opt('now')) : Date.now();
  const outDir = path.resolve(opt('out', path.join(ROOT, 'reports')));
  const consentPath = opt('consent');
  const product = productMarkers();

  if (!consentPath) {
    blocked(new Error('Нужен файл согласия опекуна: --consent examples/consent.json'));
  }

  let consent;
  try {
    consent = readJson(consentPath);
  } catch (e) {
    blocked(new Error('Не удалось прочитать согласие: ' + e.message));
  }

  let current, previous;
  try {
    if (flag('demo')) {
      const demo = demoDataset(now);
      current = demo.current;
      previous = demo.previous;
    } else {
      const input = opt('input');
      if (!input) throw new Error('Нужен --input data/week.json или --demo');
      current = loadDataset(input, 'вход');
      const prevPath = opt('prev');
      if (prevPath) previous = loadDataset(prevPath, 'прошлая неделя');
    }
  } catch (e) {
    blocked(e);
  }

  let result;
  try {
    result = Insight.run({
      events: current.events,
      prevEvents: previous ? previous.events : [],
      period: current.period,
      now: now,
      consent: consent,
      product: product,
    });
  } catch (e) {
    blocked(e);
  }

  console.log(Insight.formatChecklist(result.checklist));
  console.log('');
  console.log('Период: ' + result.period + ' (прошлая: ' + result.previous_period + ')');
  console.log('Событий: ' + current.events.length
    + (previous ? ' · прошлая неделя: ' + previous.events.length : ' · прошлой недели нет'));
  console.log('Согласие: подтверждено; обучение моделей: '
    + (Privacy.trainingAllowed(consent) ? 'разрешено (отзываемое)' : 'не разрешено'));

  const dir = path.join(outDir, result.period);
  fs.mkdirSync(dir, { recursive: true });
  const parentPath = path.join(dir, 'parent_summary.json');
  const specialistPath = path.join(dir, 'specialist.json');
  const manifestPath = path.join(dir, 'run_manifest.json');

  fs.writeFileSync(parentPath, JSON.stringify(result.parent, null, 2) + '\n');
  fs.writeFileSync(specialistPath, JSON.stringify(result.specialist, null, 2) + '\n');

  const manifest = {
    generated_at: new Date(now).toISOString(),
    period: result.period,
    previous_period: result.previous_period,
    inputs: {
      child_id: result.parent.child_id,
      events: current.events.length,
      previous_events: previous ? previous.events.length : 0,
      sessions: result.aggregates.current.sessions,
    },
    outputs: {
      parent_summary: path.relative(ROOT, parentPath),
      specialist: path.relative(ROOT, specialistPath),
    },
    checklist: result.checklist,
    compliance: result.compliance,
    product_markers: product,
    usage: { model_training: false, note: 'Insight-отчёты не используются для обучения моделей' },
  };
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');

  console.log('Отчёты:');
  console.log('  ' + path.relative(ROOT, parentPath));
  console.log('  ' + path.relative(ROOT, specialistPath));
  console.log('  ' + path.relative(ROOT, manifestPath));

  if (flag('training-export')) {
    try {
      const dataset = {
        child_id: result.parent.child_id,
        period: result.period,
        activity_summary: result.parent.activity_summary,
        trend_notes: result.parent.trend_notes,
      };
      const out = Privacy.buildTrainingExport(dataset, consent, now);
      const p = path.join(dir, 'training_export.json');
      fs.writeFileSync(p, JSON.stringify(out, null, 2) + '\n');
      console.log('  ' + path.relative(ROOT, p) + ' (обучение разрешено отдельным согласием)');
    } catch (e) {
      console.error('\n[СТОП] ' + e.message + ' (' + e.code + ')');
      process.exit(3);
    }
  }

  if (flag('json')) {
    console.log('\n--- parent_summary.json ---');
    console.log(JSON.stringify(result.parent, null, 2));
    console.log('\n--- specialist.json ---');
    console.log(JSON.stringify(result.specialist, null, 2));
  }
}

main();
