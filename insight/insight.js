/**
 * insight.js — конвейер Agent-Insight.
 *
 * Вход: только агрегированные обезличенные события схемы behavior.js.
 * Выход: 1) резюме для родительского кабинета — частоты и тренды;
 *        2) файл для психолога — те же частоты + observation_flags + дисклеймер.
 *
 * Никаких клинических ярлыков, причинных выводов, баллов и уровней риска.
 * Всё это проверяется линтером complianceScan() перед выдачей.
 */
(function (root, factory) {
  const Behavior = root && root.LanternBehavior
    || (typeof require === 'function' ? require('../behavior.js') : null);
  const Privacy = root && root.LanternPrivacy
    || (typeof require === 'function' ? require('../privacy.js') : null);
  const api = factory(Behavior, Privacy);
  if (root) root.LanternInsight = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Behavior, Privacy) {
  'use strict';

function plural(n, forms) {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b === 1) return forms[0];
  if (b >= 2 && b <= 4) return forms[1];
  return forms[2];
}

  const DISCLAIMER = 'Настоящее резюме основано на игровом поведении, не является клинической оценкой и не заменяет профессиональную диагностику';

  const CHECKLIST = [
    {
      id: 'deid',
      text: 'Данные детей деидентифицированы? Настоящие имена никогда не попадали в конвейер Insight?',
      gate: true,
    },
    {
      id: 'parent',
      text: 'В родительском кабинете только описание поведения, без клинических выводов?',
      gate: true,
    },
    {
      id: 'disclaimer',
      text: 'В файле для психолога есть дисклеймер?',
      gate: true,
    },
    {
      id: 'consent',
      text: 'Есть явное согласие родителей (письменное/электронное) на сбор данных поведения?',
      gate: true,
    },
    {
      id: 'delete',
      text: 'Предусмотрен интерфейс «удалить все данные одним нажатием»?',
      gate: false,
    },
    {
      id: 'child_notice',
      text: 'Детям (на понятном им языке) сообщено, какие действия записываются?',
      gate: false,
    },
  ];

  const PARENT_KEYS = ['child_id', 'period', 'activity_summary', 'trend_notes', 'suggested_conversation_starters'];
  const SPECIALIST_KEYS = PARENT_KEYS.concat(['observation_flags', 'disclaimer']);
  const SUMMARY_KEYS = [
    'total_play_minutes', 'build_events', 'build_remove_events',
    'task_complete_rate', 'skin_changes', 'social_interactions',
  ];

  const KIND_LABELS = {
    build: 'строительных',
    search: 'поисковых',
    rhythm: '«ритм»',
    bridge: '«мостик»',
    quiet: '«уголок покоя»',
    daily_quest: '«задание дня»',
  };

  const EXPRESSION_LABELS = { joy: '«радость»', disappointment: '«огорчение»', calm: '«спокойствие»' };

  /* ---------------- ISO-неделя ---------------- */

  function toDate(v) {
    if (v instanceof Date) return v;
    return new Date(v);
  }

  function isoWeek(date) {
    const d = toDate(date);
    if (!Number.isFinite(d.getTime())) return '';
    const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    const day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day);
    const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    const week = Math.ceil(((t - yearStart) / 86400000 + 1) / 7);
    return t.getUTCFullYear() + '-W' + String(week).padStart(2, '0');
  }

  function periodOf(v) {
    return isoWeek(v);
  }

  function parsePeriod(period) {
    const m = /^(\d{4})-W(\d{2})$/.exec(String(period || ''));
    if (!m) return null;
    const year = Number(m[1]);
    const week = Number(m[2]);
    if (week < 1 || week > 53) return null;
    const jan4 = new Date(Date.UTC(year, 0, 4));
    const day = jan4.getUTCDay() || 7;
    const monday = new Date(jan4.getTime());
    monday.setUTCDate(jan4.getUTCDate() - day + 1 + (week - 1) * 7);
    return monday;
  }

  function previousPeriod(period) {
    const monday = parsePeriod(period);
    if (!monday) return '';
    return isoWeek(new Date(monday.getTime() - 7 * 86400000));
  }

  function periodBounds(period) {
    const monday = parsePeriod(period);
    if (!monday) return null;
    return {
      from: monday.toISOString(),
      to: new Date(monday.getTime() + 7 * 86400000 - 1).toISOString(),
    };
  }

  /* ---------------- агрегация ---------------- */

  function round1(x) {
    return Math.round(x * 10) / 10;
  }

  function round2(x) {
    return Math.round(x * 100) / 100;
  }

  function aggregate(events, opts) {
    const o = opts || {};
    const period = o.period;
    const maxGap = o.maxGapSec || 120;
    const list = (events || []).filter(e => periodOf(e.ts) === period);

    const sessions = new Map();
    const byKind = {};
    const expressions = {};
    let playSec = 0;
    let build = 0, remove = 0, accepts = 0, completes = 0, abandons = 0;
    let skin = 0, social = 0, idle = 0, emotional = 0;

    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      const t = new Date(e.ts).getTime();
      if (!Number.isFinite(t)) continue;
      playSec += Math.min(e.duration_sec || 0, maxGap);

      let s = sessions.get(e.session_id);
      if (!s) { s = { first: t, last: t, removes: [] }; sessions.set(e.session_id, s); }
      if (t < s.first) s.first = t;
      if (t > s.last) s.last = t;

      switch (e.event_type) {
        case 'build_place': build++; break;
        case 'build_remove': remove++; s.removes.push(t); break;
        case 'task_accept': accepts++; break;
        case 'task_complete': completes++; break;
        case 'task_abandon': {
          abandons++;
          const kind = String(e.payload.task_kind || 'other');
          const rec = byKind[kind] || (byKind[kind] = { count: 0, wait_over_30: 0 });
          rec.count++;
          if (typeof e.payload.wait_sec === 'number' && e.payload.wait_sec > 30) rec.wait_over_30++;
          break;
        }
        case 'skin_change': skin++; break;
        case 'social_interact': social++; break;
        case 'idle_timeout': idle++; break;
        case 'emotional_expression': {
          emotional++;
          const key = String(e.payload.expression || 'other');
          expressions[key] = (expressions[key] || 0) + 1;
          break;
        }
      }
    }

    let removesTotal = 0;
    let removesEnd = 0;
    sessions.forEach(s => {
      const span = s.last - s.first;
      if (span < 60000 || !s.removes.length) return;
      const cutoff = s.first + span * 0.75;
      removesTotal += s.removes.length;
      for (let i = 0; i < s.removes.length; i++) if (s.removes[i] >= cutoff) removesEnd++;
    });

    const sessionCount = sessions.size;
    const rate = accepts > 0 ? round2(Math.min(1, completes / accepts)) : null;
    const abandonRate = accepts > 0 ? round2(Math.min(1, abandons / accepts)) : null;

    return {
      child_id: list.length ? list[0].child_id : '',
      period: period,
      events: list.length,
      sessions: sessionCount,
      total_play_seconds: playSec,
      total_play_minutes: Math.round(playSec / 60),
      avg_session_minutes: sessionCount ? Math.round(playSec / sessionCount / 60) : 0,
      build_events: build,
      build_remove_events: remove,
      task_accepts: accepts,
      task_completes: completes,
      task_abandons: abandons,
      task_complete_rate: rate,
      task_abandon_rate: abandonRate,
      skin_changes: skin,
      social_interactions: social,
      idle_timeouts: idle,
      emotional_expressions: emotional,
      abandons_by_kind: byKind,
      expressions: expressions,
      removes_total: removesTotal,
      removes_end_of_session: removesEnd,
      idle_per_hour: playSec > 0 ? round1(idle / (playSec / 3600)) : 0,
    };
  }

  /* ---------------- формулировки ---------------- */

  function pct(cur, prev) {
    if (!prev) return null;
    return Math.round((cur - prev) / prev * 100);
  }

  function trendNotes(cur, prev) {
    if (!cur.events) return ['За неделю не зафиксировано игровых событий.'];
    const notes = [];
    const base = prev && (prev.sessions >= 2 || prev.events >= 10);

    if (!base) {
      notes.push('Пока недостаточно данных прошлой недели для сравнения: '
        + cur.events + ' ' + plural(cur.events, ['игровое событие', 'игровых события', 'игровых событий'])
        + ' за ' + cur.sessions + ' ' + plural(cur.sessions, ['сессию', 'сессии', 'сессий']) + '.');
      notes.push('Время в игре: ' + cur.total_play_minutes + ' мин; строительных действий: '
        + cur.build_events + '; удалений построек: ' + cur.build_remove_events + '.');
      return notes;
    }

    const playDiff = cur.total_play_minutes - prev.total_play_minutes;
    if (playDiff === 0) {
      notes.push('Время в игре не изменилось: ' + cur.total_play_minutes + ' мин (прошлая неделя: '
        + prev.total_play_minutes + ' мин).');
    } else {
      notes.push('Время в игре ' + (playDiff > 0 ? 'выросло на ' : 'снизилось на ') + Math.abs(playDiff)
        + ' мин к прошлой неделе (' + cur.total_play_minutes + ' против ' + prev.total_play_minutes + ').');
    }

    const b = pct(cur.build_events, prev.build_events);
    if (b === null) {
      notes.push('Строительных действий: ' + cur.build_events + ' (на прошлой неделе — 0).');
    } else if (b === 0) {
      notes.push('Строительная активность не изменилась: ' + cur.build_events + ' действий (прошлая неделя: '
        + prev.build_events + ').');
    } else {
      notes.push('Строительная активность ' + (b > 0 ? 'выросла на ' : 'снизилась на ') + Math.abs(b)
        + '% к прошлой неделе (' + cur.build_events + ' против ' + prev.build_events + ').');
    }

    if (cur.task_accepts > 0 && prev.task_accepts > 0) {
      const curP = Math.round(cur.task_abandon_rate * 100);
      const prevP = Math.round(prev.task_abandon_rate * 100);
      if (curP === prevP) notes.push('Доля брошенных заданий не изменилась: ' + curP + '%.');
      else notes.push('Доля брошенных заданий ' + (curP > prevP ? 'выросла' : 'снизилась')
        + ' с ' + prevP + '% до ' + curP + '%.');
    }

    if (cur.sessions > 0 && prev.sessions > 0) {
      const d = cur.avg_session_minutes - prev.avg_session_minutes;
      if (d === 0) notes.push('Средняя длительность сессии не изменилась: ' + cur.avg_session_minutes + ' мин.');
      else notes.push('Средняя длительность сессии ' + (d > 0 ? 'выросла на ' : 'снизилась на ') + Math.abs(d)
        + ' мин (' + cur.avg_session_minutes + ' против ' + prev.avg_session_minutes + ').');
    }

    const so = pct(cur.social_interactions, prev.social_interactions);
    if (so !== null && so !== 0) {
      notes.push('Социальных взаимодействий стало ' + (so > 0 ? 'больше на ' : 'меньше на ') + Math.abs(so)
        + '% к прошлой неделе (' + cur.social_interactions + ' против ' + prev.social_interactions + ').');
    } else if (cur.skin_changes !== prev.skin_changes) {
      notes.push('Смен внешнего вида: ' + cur.skin_changes + ' (прошлая неделя: ' + prev.skin_changes + ').');
    }

    if (notes.length < 5 && cur.build_remove_events !== prev.build_remove_events) {
      notes.push('Удалений построек: ' + cur.build_remove_events + ' (прошлая неделя: '
        + prev.build_remove_events + ').');
    }
    return notes.slice(0, 5);
  }

  function starterList(cur) {
    if (!cur.events) return ['Хочешь снова заглянуть в городок на этой неделе?'];
    const out = [];
    if (cur.build_events > 0) out.push('Что самое классное ты построил на этой неделе?');
    if (cur.task_abandons > 0) out.push('Было задание, которое показалось слишком сложным и не хотелось доделывать?');
    if (cur.social_interactions > 0) out.push('С кем в городке было интереснее всего на этой неделе?');
    if (cur.skin_changes > 0) out.push('Ты что-то менял в герое или в домике? Расскажи.');
    if (!out.length) out.push('Что тебе больше всего понравилось в городке на этой неделе?');
    return out.slice(0, 4);
  }

  function observationFlags(cur, prev) {
    const flags = [];

    const kinds = Object.keys(cur.abandons_by_kind)
      .map(k => Object.assign({ kind: k }, cur.abandons_by_kind[k]))
      .sort((a, b) => b.count - a.count);
    if (kinds.length && cur.task_abandons >= 3) {
      const top = kinds[0];
      if (top.count / cur.task_abandons >= 0.6) {
        const label = KIND_LABELS[top.kind] || '«' + top.kind + '»';
        let text = 'Отказ от заданий концентрируется в ' + label + ' задачах';
        if (top.wait_over_30 >= 3) text += ' с ожиданием более 30 секунд';
        text += ' (' + top.count + ' из ' + cur.task_abandons + ' отказов).';
        flags.push(text);
      }
    }

    if (cur.removes_total >= 2 && cur.removes_end_of_session / cur.removes_total >= 0.6) {
      flags.push('События build_remove заметно растут в конце сессии: '
        + cur.removes_end_of_session + ' из ' + cur.removes_total + ' удалений — в последней четверти сессии.');
    }

    if (prev && prev.idle_per_hour > 0 && cur.idle_per_hour > 0) {
      const ratio = cur.idle_per_hour / prev.idle_per_hour;
      if (ratio >= 1.5) {
        flags.push('Частота idle_timeout выросла в ' + String(round1(ratio)).replace('.', ',')
          + ' раза к базовой линии (' + cur.idle_timeouts + ' событий за неделю).');
      }
    } else if ((!prev || prev.idle_timeouts === 0) && cur.idle_timeouts > 0) {
      flags.push('События idle_timeout появились: ' + cur.idle_timeouts
        + ' за неделю; в прошлом периоде их не было.');
    }

    if (prev && cur.task_complete_rate != null && prev.task_complete_rate != null) {
      const d = Math.round((cur.task_complete_rate - prev.task_complete_rate) * 100);
      if (Math.abs(d) >= 10) {
        flags.push('Доля завершённых заданий: ' + Math.round(cur.task_complete_rate * 100)
          + '% (прошлая неделя: ' + Math.round(prev.task_complete_rate * 100) + '%).');
      }
    }

    if (cur.emotional_expressions > 0) {
      const parts = Object.keys(cur.expressions)
        .sort((a, b) => cur.expressions[b] - cur.expressions[a])
        .map(k => (EXPRESSION_LABELS[k] || '«' + k + '»') + ' — ' + cur.expressions[k]);
      flags.push('В игре зафиксировано ' + cur.emotional_expressions
        + ' выражений аватара (анимация): ' + parts.join(', ') + '.');
    }

    if (!flags.length) flags.push('Заметных изменений в описательных показателях не зафиксировано.');
    return flags.slice(0, 5);
  }

  /* ---------------- формы вывода ---------------- */

  function buildParentSummary(cur) {
    return {
      child_id: cur.child_id,
      period: cur.period,
      activity_summary: {
        total_play_minutes: cur.total_play_minutes,
        build_events: cur.build_events,
        build_remove_events: cur.build_remove_events,
        task_complete_rate: cur.task_complete_rate,
        skin_changes: cur.skin_changes,
        social_interactions: cur.social_interactions,
      },
      trend_notes: trendNotes(cur, cur._prev || null),
      suggested_conversation_starters: starterList(cur),
    };
  }

  function buildSpecialistFile(parent, cur, prev) {
    return {
      child_id: parent.child_id,
      period: parent.period,
      activity_summary: parent.activity_summary,
      trend_notes: parent.trend_notes,
      suggested_conversation_starters: parent.suggested_conversation_starters,
      observation_flags: observationFlags(cur, prev),
      disclaimer: DISCLAIMER,
    };
  }

  /* ---------------- линтер ---------------- */

  const NARRATIVE_RULES = [
    { id: 'clinical_ru', re: /тревож|депресс|гиперактив|агресс|аутизм|аутист|расстройств|невроз|фоби|психоз|шизофрен|сдвг|зпр|задержк\w* развития|травм|суицид|самоповреж|диагноз|синдром|отклонени|патолог|психопат|замкнут|застенчив|нормальн|ненормальн|проблемн|склонн/gi },
    { id: 'clinical_en', re: /\b(adhd|autism|autistic|anxiety|depress\w*|hyperactiv\w*|aggress\w*|disorder|syndrome|trauma|suicid\w*|asd)\b/gi },
    { id: 'causal', re: /потому что|из-за|вследствие|свидетельств|указыва\w* на|говорит о|означает|причин|поэтому|следовательно|приводит к|вызван|объясня\w*|это значит/gi },
    { id: 'risk_score', re: /уровень риска|риск\w*|прогноз\w*|скоринг|\bбалл\w*|\bscore\b|\brating\b/gi },
    { id: 'dsm_icd', re: /\bDSM(?:-[0-9A-Za-z]+)?\b|\bICD(?:-[0-9]+)?\b|МКБ(?:-[0-9]+)?|\bF\d{2}(?:\.\d+)?\b/g },
    { id: 'identity', re: /\b(?:имя|фио|nickname|nick|e-?mail|телефон|адрес|школа|фото|голос|аудио|паспорт)\b/gi },
    { id: 'contact', re: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|(?:\+?\d[\s()-]*){9,}/gi },
  ];

  const IDENTITY_KEYS = new Set([
    'name', 'nick', 'nickname', 'fio', 'имя', 'фио', 'face', 'photo', 'avatar_photo',
    'audio', 'voice', 'phone', 'email', 'address', 'school', 'birth', 'birthday',
    'geo', 'gps', 'location', 'ip', 'token', 'pin',
  ]);

  function walkStrings(value, path, out) {
    if (typeof value === 'string') { out.push({ path: path, text: value }); return; }
    if (Array.isArray(value)) {
      for (let i = 0; i < value.length; i++) walkStrings(value[i], path + '[' + i + ']', out);
      return;
    }
    if (value && typeof value === 'object') {
      const keys = Object.keys(value);
      for (let i = 0; i < keys.length; i++) {
        walkStrings(value[keys[i]], path ? path + '.' + keys[i] : keys[i], out);
      }
    }
  }

  function complianceScan(value, opts) {
    const o = opts || {};
    const skip = new Set(o.skipKeys || ['disclaimer', 'child_id', 'period', 'meta']);
    const violations = [];
    const strings = [];
    (function walk(v, path) {
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        const keys = Object.keys(v);
        for (let i = 0; i < keys.length; i++) {
          const k = keys[i];
          if (IDENTITY_KEYS.has(k.toLowerCase())) {
            violations.push({ rule: 'identity_key', field: path ? path + '.' + k : k, match: k });
          }
          if (skip.has(k)) continue;
          walk(v[k], path ? path + '.' + k : k);
        }
        return;
      }
      walkStrings(v, path, strings);
    })(value, '');

    for (let i = 0; i < strings.length; i++) {
      const item = strings[i];
      for (let r = 0; r < NARRATIVE_RULES.length; r++) {
        const rule = NARRATIVE_RULES[r];
        rule.re.lastIndex = 0;
        const m = rule.re.exec(item.text);
        if (m) violations.push({ rule: rule.id, field: item.path, match: m[0] });
      }
    }
    return violations;
  }

  function assertCompliant(value, label) {
    const v = complianceScan(value);
    if (v.length) {
      const e = new Error((label || 'report') + ': запрещённые формулировки: '
        + v.slice(0, 5).map(x => x.rule + ' («' + x.match + '» в ' + x.field + ')').join('; '));
      e.code = 'COMPLIANCE_VIOLATION';
      e.violations = v;
      throw e;
    }
  }

  /* ---------------- проверки формы ---------------- */

  function sameKeys(obj, want) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
    return Object.keys(obj).sort().join(',') === want.slice().sort().join(',');
  }

  function validateCore(p) {
    const errors = [];
    if (!p) return ['parent_missing'];
    if (!/^anon_[0-9a-f]{8,32}$/.test(String(p.child_id || ''))) errors.push('parent_child_id');
    if (!/^\d{4}-W\d{2}$/.test(String(p.period || ''))) errors.push('parent_period');
    if (!sameKeys(p.activity_summary, SUMMARY_KEYS)) errors.push('summary_keys');
    if (p.activity_summary) {
      const s = p.activity_summary;
      SUMMARY_KEYS.forEach(k => {
        if (k === 'task_complete_rate') {
          if (!(s[k] === null || (typeof s[k] === 'number' && s[k] >= 0 && s[k] <= 1))) errors.push('summary_' + k);
        } else if (!Number.isInteger(s[k]) || s[k] < 0) {
          errors.push('summary_' + k);
        }
      });
    }
    if (!Array.isArray(p.trend_notes) || !p.trend_notes.every(x => typeof x === 'string')) errors.push('trend_notes');
    if (!Array.isArray(p.suggested_conversation_starters)
      || !p.suggested_conversation_starters.every(x => typeof x === 'string')) {
      errors.push('starters');
    }
    return errors;
  }

  function validateParentShape(p) {
    const errors = validateCore(p);
    if (!sameKeys(p, PARENT_KEYS)) errors.push('parent_keys');
    return errors;
  }

  function validateSpecialistShape(s) {
    const errors = validateCore(s);
    if (!sameKeys(s, SPECIALIST_KEYS)) errors.push('specialist_keys');
    if (!s) return errors;
    if (!Array.isArray(s.observation_flags) || !s.observation_flags.every(x => typeof x === 'string')) {
      errors.push('observation_flags');
    }
    if (s.disclaimer !== DISCLAIMER) errors.push('disclaimer');
    return errors;
  }

  /* ---------------- чек-лист ---------------- */

  function checkProductMarkers(files) {
    const f = files || {};
    const appJs = String(f.appJs || '');
    const indexHtml = String(f.indexHtml || '');
    const world3d = String(f.world3dHtml || '');
    return {
      delete_all: appJs.indexOf('purgeAll(') !== -1,
      child_notice: appJs.indexOf('child-notice') !== -1 || indexHtml.indexOf('child-notice') !== -1,
      consent_ui: appJs.indexOf('createConsent(') !== -1 && indexHtml.indexOf('id="c4"') !== -1,
      training_gate: String(f.privacyJs || '').indexOf('TRAINING_CONSENT_REQUIRED') !== -1,
      world3d_hooks: world3d.indexOf('LanternBehavior') !== -1,
    };
  }

  function checklistStatuses(input) {
    const i = input || {};
    const product = i.product || null;
    const status = (id, ok, detail) => {
      const item = CHECKLIST.filter(x => x.id === id)[0];
      return { id: id, text: item.text, gate: item.gate, status: ok ? 'PASS' : 'FAIL', detail: detail || '' };
    };
    const deid = i.deid || { ok: false, detail: '' };
    const parent = i.parentCheck || { ok: false, detail: '' };
    const disc = i.disclaimerOk || { ok: false, detail: '' };
    const consent = i.consentCheck || { ok: false, detail: '' };
    return [
      status('deid', deid.ok, deid.detail),
      status('parent', parent.ok, parent.detail),
      status('disclaimer', disc.ok, disc.detail),
      status('consent', consent.ok, consent.detail),
      status('delete', product ? !!product.delete_all : false,
        product ? '' : 'проверяется по файлам приложения'),
      status('child_notice', product ? !!product.child_notice : false,
        product ? '' : 'проверяется по файлам приложения'),
    ];
  }

  function formatChecklist(statuses) {
    const line = '════════════════════════════════════════════════════════════';
    const out = [line, ' ЭТИКА И СООТВЕТСТВИЕ — AGENT-INSIGHT · чек-лист перед запуском', line];
    (statuses || []).forEach((s, n) => {
      const mark = s.status === 'PASS' ? '[PASS]' : s.status === 'WARN' ? '[WARN]' : '[FAIL]';
      out.push(' ' + mark + ' ' + (n + 1) + '. ' + s.text);
      if (s.detail) out.push('        ↳ ' + s.detail);
    });
    out.push('────────────────────────────────────────────────────────────');
    return out.join('\n');
  }

  function complianceError(message, statuses) {
    const e = new Error(message);
    e.code = 'INSIGHT_BLOCKED';
    e.statuses = statuses;
    return e;
  }

  /* ---------------- главный запуск ---------------- */

  function run(opts) {
    const o = opts || {};
    const now = o.now == null ? Date.now() : o.now;
    const events = Array.isArray(o.events) ? o.events : [];
    const prevEvents = Array.isArray(o.prevEvents) ? o.prevEvents : [];

    const consentCheck = Privacy
      ? Privacy.validateConsent(o.consent, { requireInsight: true })
      : { ok: false, errors: ['privacy_module_missing'] };

    const bad = [];
    for (let i = 0; i < events.length; i++) {
      const v = Behavior.validateEvent(events[i]);
      if (!v.ok) bad.push({ index: i, errors: v.errors });
    }
    const ids = Array.from(new Set(events.map(e => e.child_id)));
    const deidOk = bad.length === 0 && ids.length === 1 && /^anon_[0-9a-f]{8,32}$/.test(ids[0] || '');

    const period = o.period || periodOf(events.length ? events[events.length - 1].ts : now);
    const prevPeriod = previousPeriod(period);

    if (!consentCheck.ok) {
      const statuses = checklistStatuses({
        deid: { ok: deidOk, detail: deidOk ? '' : 'события не прошли проверку обезличивания' },
        parent: { ok: false, detail: 'запуск остановлен до генерации' },
        disclaimerOk: { ok: false, detail: 'запуск остановлен до генерации' },
        consentCheck: { ok: false, detail: consentCheck.errors.join(', ') },
        product: o.product,
      });
      throw complianceError('Нет действующего согласия опекуна на сбор данных поведения', statuses);
    }

    if (!deidOk) {
      const statuses = checklistStatuses({
        deid: {
          ok: false,
          detail: bad.length ? ('событий с ошибками: ' + bad.length + ' (' + bad[0].errors.join(',') + ')')
            : 'в наборе не один анонимный child_id',
        },
        parent: { ok: false, detail: 'запуск остановлен' },
        disclaimerOk: { ok: false, detail: 'запуск остановлен' },
        consentCheck: { ok: true, detail: 'согласие опекуна подтверждено' },
        product: o.product,
      });
      throw complianceError('Данные не деидентифицированы: конвейер Insight остановлен', statuses);
    }

    const cur = aggregate(events, { period: period });
    const prev = prevEvents.length ? aggregate(prevEvents, { period: prevPeriod }) : null;
    cur._prev = prev;

    const parent = buildParentSummary(cur);
    const specialist = buildSpecialistFile(parent, cur, prev);

    const parentErrors = validateParentShape(parent);
    const specErrors = validateSpecialistShape(specialist);
    const parentViolations = complianceScan(parent);
    const specViolations = complianceScan(specialist);

    const parentOk = parentErrors.length === 0 && parentViolations.length === 0;
    const disclaimerOk = specialist.disclaimer === DISCLAIMER && specErrors.length === 0;
    const specOk = specViolations.length === 0 && specErrors.length === 0;

    const statuses = checklistStatuses({
      deid: { ok: true, detail: 'все события схемы, child_id анонимный' },
      parentCheck: {
        ok: parentOk,
        detail: parentOk ? 'только частоты и тренды' : (parentErrors.concat(parentViolations.map(v => v.rule)).join(', ')),
      },
      disclaimerOk: { ok: disclaimerOk, detail: disclaimerOk ? 'дисклеймер дословно' : specErrors.join(', ') },
      consentCheck: { ok: true, detail: 'согласие опекуна подтверждено' },
      product: o.product,
    });

    if (!parentOk) {
      throw complianceError('Родительский отчёт не прошёл проверку: ' + parentErrors.concat(
        parentViolations.map(v => v.rule + ':' + v.match)).join(', '), statuses);
    }
    if (!specOk) {
      throw complianceError('Файл для психолога не прошёл проверку: '
        + specViolations.map(v => v.rule + ':' + v.match).join(', '), statuses);
    }

    return {
      checklist: statuses,
      parent: parent,
      specialist: specialist,
      aggregates: { current: cur, previous: prev },
      compliance: { ok: true, violations: [] },
      period: period,
      previous_period: prevPeriod,
    };
  }

  return {
    DISCLAIMER,
    CHECKLIST,
    PARENT_KEYS,
    SPECIALIST_KEYS,
    SUMMARY_KEYS,
    KIND_LABELS,
    isoWeek,
    periodOf,
    parsePeriod,
    previousPeriod,
    periodBounds,
    aggregate,
    trendNotes,
    observationFlags,
    starterList,
    buildParentSummary,
    buildSpecialistFile,
    complianceScan,
    assertCompliant,
    validateParentShape,
    validateSpecialistShape,
    checkProductMarkers,
    checklistStatuses,
    formatChecklist,
    run,
  };
});
