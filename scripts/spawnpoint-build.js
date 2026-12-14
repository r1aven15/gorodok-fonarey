#!/usr/bin/env node
/**
 * spawnpoint-build.js — собрать пак из JSON-графа и прогнать headless-плейтест.
 *
 *   node scripts/spawnpoint-build.js spawnpoint/blueprints/gorodok.pack.json
 *
 * Код возврата 1, если плейтест нашёл коллизии, выход за границы, недостижимые
 * задания или неполный журнал поведения.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const SpawnPoint = require('../spawnpoint/compiler.js');

const ROOT = path.join(__dirname, '..');

function opt(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  if (i === -1) return fallback;
  const v = process.argv[i + 1];
  return v && v.indexOf('--') !== 0 ? v : true;
}

function slug(id) {
  return String(id || 'pack').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
}

function main() {
  const argv = process.argv.slice(2);
  let positional = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out') { i++; continue; }
    if (argv[i].indexOf('--') === 0) continue;
    positional = argv[i];
    break;
  }
  const input = path.resolve(positional || path.join(ROOT, 'spawnpoint/blueprints/gorodok.pack.json'));
  const outDir = path.resolve(opt('out', path.join(ROOT, 'spawnpoint/out')));

  let bp;
  try {
    bp = JSON.parse(fs.readFileSync(input, 'utf8'));
  } catch (e) {
    console.error('[СТОП] Не удалось прочитать blueprint: ' + e.message);
    process.exit(2);
  }

  const { pack, report } = SpawnPoint.compile(bp);
  console.log(JSON.stringify(report, null, 2));

  fs.mkdirSync(outDir, { recursive: true });
  const base = slug(bp.id || path.basename(input, '.json'));
  const reportPath = path.join(outDir, base + '.report.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');

  if (pack) {
    const packPath = path.join(outDir, base + '.pack.json');
    fs.writeFileSync(packPath, JSON.stringify(pack, null, 2) + '\n');
    console.log('\nПак: ' + path.relative(ROOT, packPath));
  }
  console.log('Отчёт: ' + path.relative(ROOT, reportPath));

  if (!report.ok) {
    console.error('\n[ПЛЕЙТЕСТ НЕ ПРОЙДЕН]');
    process.exit(1);
  }
  console.log('\n[ПЛЕЙТЕСТ ПРОЙДЕН]');
}

main();
