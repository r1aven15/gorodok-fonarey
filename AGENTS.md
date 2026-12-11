# Городок Фонарей — заметки для агентов

## Что это
Детская браузерная игра (PWA) + кабинет взрослого. Ванильный HTML/CSS/JS, без сборки и зависимостей.
Файлы: `index.html`, `styles.css`, `app.js`, `icons.js` (SVG-иконки), `README.md`.

## Как запускать / проверять
- Статика, отдаётся напрямую: `https://work-1-npnqxqehoqetavhr.prod-runtime.all-hands.dev/`.
- После правок CSS/JS **всегда** открывать с новым `?v=N` — кэш агрессивный.
- Проверка синтаксиса: `node --check app.js`.
- Данные хранятся в `localStorage`; демо-набор грузится кнопкой «Демо-данные» в кабинете.

## Структура кода (`app.js`)
- `state` — `parent`, `child`, `plainGame`, `session`, `world` (`day`, `coins`, `sparks`, `house.items`, `house.wall`, `avatar`, `dailyDone`, `questDone`), `events`.
- Экраны: `show(name)` + `#s-*` в `index.html`; детские сцены рисуются в `#stage`.
- Городок: `renderTown()` → `townArt()`, `questCard()`, `actCard()`.
- Сцены-датчики: `actRitual()` (вечерний ритуал, `day_advanced`), `openAct()`, `actHouse()`, `actCollection()`, `actPostcard()`.
- Комната: `roomScene(wall, items, avatarId)`, обёртки `roomArt()`, `renderVisit(snap)`.
- Кабинет: `openCabinet()` (PIN), `renderParent(tab)`, `metrics()`, `weekCompare(ev)`, `weekBlock()`, `buildObservations(m)`.
- Ссылки без сервера: `b64url()`, `makeVisitLink()`, `makeReportLink()`, `readReport()`, `renderReport()`.
- Телеметрия: `log(event, data)` → `state.events`, только поведенческие поля.

## Правила продукта
- Игра не ставит диагнозов; отчёт — «наблюдения», уровни уверенности L1/L2/L3.
- Ничего не отправляется на сервер: всё в браузере, ссылки — это данные в URL.
- Ребёнку — весело: каждый экран должен иметь игровую цель и награду.

## Частые грабли
- Иконки размеруются через `.ic{font-size:...}`, не через фиксированные width/height у svg.
- `avatarIcon()` и `ic()` живут в `icons.js`, а не в `app.js`.
- Текст внутри `.town` центрируется — для отчётов/таблиц добавлять класс `.report`.
- Индексы элементов в браузерных снапшотах меняются после каждого перерендера — перечитывать состояние перед кликом.

## 3D-прототип (`world3d.html`)
- Отдельная страница, three.js r160 лежит в `vendor/three.module.js` (локально, без CDN).
- Читает и пишет тот же `localStorage['lantern.v2']`, что и 2D-игра: прогресс общий.
- Управление: WASD/стрелки (вперёд — от камеры), Shift — бег, мышь — камера, колесо — зум, E/клик по подсказке — действие.
- Стройка (`B` или молоток в HUD): палитра «Домик/Фонарь/Дерево/Скамейка/Забор/Цветы», призрак-превью на сетке 2 м,
  клик/тап — поставить, `R` — повернуть, `Backspace` — убрать последнее, «Снести» — тап по постройке.
- Постройки лежат в `S.world.build = [{t,x,z,r,c?,lit?}]` (лимит 90). Свой фонарь можно зажечь (`E`), он даёт +2.
- «Поделиться» кладёт городок в `#town=<base64>`; при открытии такой ссылки спрашиваем подтверждение и заменяем постройки.
- Телеметрия стройки: `build_mode`, `build_pick`, `build_place`, `build_remove`, `build_lantern_lit`, `build_share`, `town_import`.
- Отладка: `?at=x,z` — телепорт, `?smoke=1` — автосбор первого фонаря.
- Телеметрия 3D: `zone_enter`, `lantern_collect`, `hesitation`, `move_stats`, `door_enter`, `customization_saved`.
- Сцены строятся процедурно в одном файле; стиль — low-poly, ночь, тёплый свет.
