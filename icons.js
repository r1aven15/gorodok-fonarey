'use strict';

/* Встроенные SVG-иконки: одинаково выглядят на Android, iOS, Windows и Linux,
   не зависят от системного эмодзи-шрифта. */

const ICONS = {
  lantern: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M32 3v5" stroke="#c9a06a" stroke-width="3" stroke-linecap="round"/>
    <rect x="24" y="8" width="16" height="5" rx="2.5" fill="#c9a06a"/>
    <rect x="18" y="14" width="28" height="6" rx="3" fill="#b8863f"/>
    <path d="M17 21h30l-2.6 26.5A7 7 0 0 1 37.4 54H26.6a7 7 0 0 1-7-6.5L17 21Z" fill="#ffc861"/>
    <path d="M17 21h30l-2.6 26.5A7 7 0 0 1 37.4 54H26.6a7 7 0 0 1-7-6.5L17 21Z" fill="#ff9f45" opacity=".35"/>
    <path d="M32 27v20M24 34h16" stroke="#b8791f" stroke-width="2.4" stroke-linecap="round" opacity=".5"/>
    <rect x="24" y="52" width="16" height="6" rx="3" fill="#b8863f"/>
  </svg>`,

  hedgehog: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M6 48 10 31 16 40 21 25 27 36 32 21 37 36 43 25 48 40 54 31 58 48Z" fill="#6b4f35"/>
    <circle cx="32" cy="46" r="16" fill="#7d5c3f"/>
    <circle cx="46" cy="46" r="10" fill="#f0c9a0"/>
    <circle cx="49" cy="44" r="1.8" fill="#2b1d14"/>
    <circle cx="55" cy="47" r="2.4" fill="#2b1d14"/>
    <path d="M42 50c1.5 1.6 3 2.4 4.5 2.4" stroke="#2b1d14" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`,

  frog: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="19" cy="22" r="10" fill="#5fc9a4"/>
    <circle cx="45" cy="22" r="10" fill="#5fc9a4"/>
    <circle cx="19" cy="22" r="5" fill="#fff"/><circle cx="19" cy="23" r="2.4" fill="#173029"/>
    <circle cx="45" cy="22" r="5" fill="#fff"/><circle cx="45" cy="23" r="2.4" fill="#173029"/>
    <ellipse cx="32" cy="40" rx="23" ry="17" fill="#7ee0c0"/>
    <path d="M22 43c2.5 4 6 6 10 6s7.5-2 10-6" stroke="#2f7a63" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="20" cy="46" r="2" fill="#ff9fb5" opacity=".55"/>
    <circle cx="44" cy="46" r="2" fill="#ff9fb5" opacity=".55"/>
  </svg>`,

  spark: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M32 4l6.5 21.5L60 32l-21.5 6.5L32 60l-6.5-21.5L4 32l21.5-6.5z" fill="#ffc861"/>
    <path d="M32 18l3 11 11 3-11 3-3 11-3-11-11-3 11-3z" fill="#fff2cc"/>
  </svg>`,

  house: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M32 8 3 32h58z" fill="#d98b5f"/>
    <rect x="12" y="30" width="40" height="27" rx="3" fill="#f3e2c7"/>
    <rect x="27" y="41" width="11" height="16" rx="2" fill="#b8863f"/>
    <circle cx="38" cy="49" r="1.3" fill="#7a5a2a"/>
    <rect x="16" y="36" width="8" height="8" rx="2" fill="#9fd8f5"/>
    <rect x="40" y="36" width="8" height="8" rx="2" fill="#9fd8f5"/>
  </svg>`,

  moon: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M45 9a25 25 0 1 0 0 46 20 20 0 0 1 0-46z" fill="#ffe9b0"/>
    <circle cx="50" cy="20" r="2" fill="#fff7dd" opacity=".8"/>
    <circle cx="55" cy="34" r="1.4" fill="#fff7dd" opacity=".7"/>
  </svg>`,

  eyeoff: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M6 32s10-13 26-13 26 13 26 13-10 13-26 13S6 32 6 32z" stroke="#eef3ff" stroke-width="3.4" stroke-linejoin="round"/>
    <circle cx="32" cy="32" r="7" stroke="#eef3ff" stroke-width="3.4"/>
    <path d="M10 10l44 44" stroke="#eef3ff" stroke-width="3.4" stroke-linecap="round"/>
  </svg>`,

  check: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M4 12.5l5.2 5.2L20 6.5" stroke="#7ee0c0" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  cross: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M6 6l12 12M18 6L6 18" stroke="#ff8f8f" stroke-width="3" stroke-linecap="round"/>
  </svg>`,

  coin: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="32" cy="32" r="21" fill="#c98a2a"/>
    <circle cx="32" cy="32" r="17" fill="#ffc861"/>
    <path d="M32 20l3.4 8.6L44 32l-8.6 3.4L32 44l-3.4-8.6L20 32l8.6-3.4z" fill="#c98a2a"/>
  </svg>`,

  leaf: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M52 12C34 12 18 20 14 37c-2 8 2 13 8 15 18 6 30-11 30-40z" fill="#5fc9a4"/>
    <path d="M18 48C27 38 35 31 45 25" stroke="#2f7a63" stroke-width="2.6" stroke-linecap="round"/>
  </svg>`,

  lock: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="15" y="29" width="34" height="24" rx="6" fill="#7f8ea6"/>
    <path d="M23 29v-6a9 9 0 0 1 18 0v6" stroke="#7f8ea6" stroke-width="5"/>
    <circle cx="32" cy="40" r="3.4" fill="#0b1220"/>
    <path d="M32 43v5" stroke="#0b1220" stroke-width="3" stroke-linecap="round"/>
  </svg>`,

  cat: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M17 27 13 12l13 8z" fill="#e0a15e"/>
    <path d="M47 27 51 12 38 20z" fill="#e0a15e"/>
    <circle cx="32" cy="36" r="18" fill="#f0b878"/>
    <circle cx="25" cy="34" r="3" fill="#2b1d14"/><circle cx="39" cy="34" r="3" fill="#2b1d14"/>
    <path d="M29 42h6l-3 3z" fill="#d07a7a"/>
    <path d="M18 40h8M18 45h8M38 40h8M38 45h8" stroke="#c98a4a" stroke-width="2" stroke-linecap="round"/>
  </svg>`,

  bridge: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M4 40h56" stroke="#6b7d99" stroke-width="3" stroke-linecap="round"/>
    <rect x="8" y="34" width="10" height="7" rx="3" fill="#b9c4d6"/>
    <rect x="22" y="34" width="10" height="7" rx="3" fill="#b9c4d6"/>
    <rect x="36" y="34" width="10" height="7" rx="3" fill="#b9c4d6"/>
    <rect x="50" y="34" width="8" height="7" rx="3" fill="#b9c4d6"/>
    <path d="M10 30c6-8 14-10 22-8s14 6 22 2" stroke="#7ee0c0" stroke-width="3" stroke-linecap="round" opacity=".7"/>
  </svg>`,

  book: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M8 14h18a6 6 0 0 1 6 6v30a6 6 0 0 0-6-6H8z" fill="#8ea0b8"/>
    <path d="M56 14H38a6 6 0 0 0-6 6v30a6 6 0 0 1 6-6h18z" fill="#b9c4d6"/>
  </svg>`,

  feather: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M50 12C34 14 20 26 18 44l-6 8" stroke="#e6d3b3" stroke-width="3" stroke-linecap="round"/>
    <path d="M50 12c2 14-8 30-24 34-3-12 6-28 24-34Z" fill="#f2e3c9"/>
    <path d="M46 18 24 40M42 24 30 36" stroke="#c9b48f" stroke-width="2" stroke-linecap="round"/>
  </svg>`,

  stone: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M10 40c0-10 8-18 20-18s26 6 26 16-10 14-24 14S10 50 10 40Z" fill="#8fa3bd"/>
    <path d="M18 34c4-6 12-8 18-6" stroke="#c3d2e4" stroke-width="3" stroke-linecap="round" opacity=".7"/>
  </svg>`,

  key: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="20" cy="22" r="10" stroke="#e3b04b" stroke-width="5"/>
    <path d="M27 29l20 20M41 43l6-6M47 49l6-6" stroke="#e3b04b" stroke-width="5" stroke-linecap="round"/>
  </svg>`,

  bell: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M32 10c-9 0-14 7-14 16 0 10-4 12-6 16h40c-2-4-6-6-6-16 0-9-5-16-14-16Z" fill="#e3b04b"/>
    <rect x="26" y="42" width="12" height="6" rx="3" fill="#b8863f"/>
    <circle cx="32" cy="52" r="3.5" fill="#b8863f"/>
    <path d="M32 10V6" stroke="#b8863f" stroke-width="3" stroke-linecap="round"/>
  </svg>`,

  shell: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M32 52C18 52 10 42 10 32 10 20 20 12 32 12s22 8 22 20c0 10-8 20-22 20Z" fill="#f3c9c0"/>
    <path d="M32 50V14M22 48 26 16M42 48 38 16M14 40 20 20M50 40 44 20" stroke="#d99f95" stroke-width="2" stroke-linecap="round"/>
    <path d="M22 52h20" stroke="#d99f95" stroke-width="4" stroke-linecap="round"/>
  </svg>`,

  acorn: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M18 26h28c0 14-6 24-14 24s-14-10-14-24Z" fill="#c98b52"/>
    <path d="M16 26c0-8 7-12 16-12s16 4 16 12z" fill="#7a5334"/>
    <path d="M32 14V7" stroke="#7a5334" stroke-width="3" stroke-linecap="round"/>
  </svg>`,

  marble: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="32" cy="34" r="20" fill="#9fd6ef"/>
    <path d="M18 26c6 6 16 8 26 4" stroke="#e8f7ff" stroke-width="3" stroke-linecap="round" opacity=".85"/>
    <circle cx="25" cy="26" r="4" fill="#fff" opacity=".8"/>
  </svg>`,

  thread: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 46c8-18 18-26 30-30 6-2 10 4 6 8-8 8-18 12-24 22" stroke="#e2607a" stroke-width="4" stroke-linecap="round"/>
    <circle cx="46" cy="46" r="8" stroke="#e2607a" stroke-width="4"/>
  </svg>`,

  button: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="32" cy="32" r="20" fill="#7fa8d9"/>
    <circle cx="32" cy="32" r="14" fill="#9dc0e8"/>
    <circle cx="26" cy="26" r="2.6" fill="#3f5f86"/><circle cx="38" cy="26" r="2.6" fill="#3f5f86"/>
    <circle cx="26" cy="38" r="2.6" fill="#3f5f86"/><circle cx="38" cy="38" r="2.6" fill="#3f5f86"/>
  </svg>`,
};

const AVATAR_THEME = {
  fox:     { bg: '#e8863c', ear: '#c26a26', kind: 'pointy' },
  bear:    { bg: '#a9754f', ear: '#7d5433', kind: 'round' },
  rabbit:  { bg: '#efe6f7', ear: '#e0d0ee', kind: 'long' },
  panda:   { bg: '#f7f7f7', ear: '#2b2b2b', kind: 'round' },
  penguin: { bg: '#5b7c9d', ear: '#456079', kind: 'none' },
  owl:     { bg: '#8b7ad1', ear: '#6a58b0', kind: 'tuft' },
};

function avatarIcon(id) {
  const t = AVATAR_THEME[id];
  if (!t) return ICONS.lantern;

  let ears = '';
  if (t.kind === 'pointy') {
    ears = `<path d="M14 28 9 7l17 11z" fill="${t.bg}"/><path d="M50 28 55 7 38 18z" fill="${t.bg}"/>`;
  } else if (t.kind === 'round') {
    ears = `<circle cx="16" cy="20" r="8.5" fill="${t.ear}"/><circle cx="48" cy="20" r="8.5" fill="${t.ear}"/>`;
  } else if (t.kind === 'long') {
    ears = `<ellipse cx="23" cy="11" rx="5" ry="12" fill="${t.bg}"/><ellipse cx="41" cy="11" rx="5" ry="12" fill="${t.bg}"/>
            <ellipse cx="23" cy="11" rx="2.2" ry="7" fill="#ffb7c9"/><ellipse cx="41" cy="11" rx="2.2" ry="7" fill="#ffb7c9"/>`;
  } else if (t.kind === 'tuft') {
    ears = `<path d="M15 26 12 7l13 9z" fill="${t.ear}"/><path d="M49 26 52 7 39 16z" fill="${t.ear}"/>`;
  }

  const nose = id === 'penguin'
    ? `<path d="M32 38l7 6-7 6-7-6z" fill="#ffb347"/>`
    : `<circle cx="32" cy="43" r="2.6" fill="#3a2a22"/>`;

  const cheeks = (id === 'rabbit' || id === 'panda')
    ? `<circle cx="20" cy="42" r="3" fill="#ffb7c9" opacity=".55"/><circle cx="44" cy="42" r="3" fill="#ffb7c9" opacity=".55"/>`
    : '';

  return `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    ${ears}
    <circle cx="32" cy="36" r="22" fill="${t.bg}"/>
    ${cheeks}
    <circle cx="24" cy="33" r="5.5" fill="#fff"/><circle cx="24" cy="34" r="2.6" fill="#20232b"/>
    <circle cx="40" cy="33" r="5.5" fill="#fff"/><circle cx="40" cy="34" r="2.6" fill="#20232b"/>
    ${nose}
    <path d="M26 47c2 2.6 4 3.8 6 3.8s4-1.2 6-3.8" stroke="#3a2a22" stroke-width="2.2" stroke-linecap="round" opacity=".65"/>
  </svg>`;
}

function ic(name) {
  return `<span class="ic">${ICONS[name] || ''}</span>`;
}

function hydrateIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach(el => {
    el.innerHTML = ICONS[el.dataset.icon] || '';
  });
}
