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
