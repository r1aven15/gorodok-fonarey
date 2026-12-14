# Городок Фонарей — заметки для агентов

## Что это
Детская браузерная игра (PWA) + кабинет взрослого. Ванильный HTML/CSS/JS, без сборки и зависимостей.
Файлы: `index.html`, `styles.css`, `app.js`, `icons.js` (SVG-иконки), `core.js` (чистое ядро), `core.spec.js` (тесты), `core.test.js` (адаптер), `tests.html`, `README.md`.

`core.js` — функции без DOM и three.js (аналитика, экономика, сложность, коллизии).
Грузится первым `<script>` и доступен как `window.LanternCore`; в Node подключается через `require`.
Всё, что можно посчитать без браузера, живёт там — иначе это нельзя покрыть тестами.

## Как запускать / проверять
- Статика, отдаётся напрямую: `https://work-1-npnqxqehoqetavhr.prod-runtime.all-hands.dev/`.
- После правок CSS/JS **всегда** открывать с новым `?v=N` — кэш агрессивный.
- Проверка синтаксиса: `node --check app.js`.
- Тесты: `node --test core.test.js life.test.js social.test.js build.test.js` (встроенный раннер Node, без зависимостей).
- Те же наборы в браузере: открыть `tests.html` (или `/tests.html` на локальном сервере).
- Новый тест добавляется один раз — в соответствующем `*.spec.js`, через `t('имя', () => {...})`.
  Дублировать в двух файлах не нужно: `*.test.js` — тонкий адаптер под `node:test`.
- Данные хранятся в `localStorage`; демо-набор грузится кнопкой «Демо-данные» в кабинете.

## Структура кода (`app.js`)
- `state` — `parent`, `child`, `plainGame`, `session`, `world` (`day`, `coins`, `sparks`, `house.items`, `house.wall`, `avatar`, `dailyDone`, `questDone`, `sparkPity`, `lossStreak`, `streak`), `events`.
- Экраны: `show(name)` + `#s-*` в `index.html`; детские сцены рисуются в `#stage`.
- Городок: `renderTown()` → `townArt()`, `questCard()`, `actCard()`.
- Сцены-датчики: `actRitual()` (вечерний ритуал, `day_advanced`), `openAct()`, `actHouse()`, `actCollection()`, `actPostcard()`.
- Комната: `roomScene(wall, items, avatarId)`, обёртки `roomArt()`, `renderVisit(snap)`.
- Кабинет: `openCabinet()` (PIN), `renderParent(tab)`, `metrics()` → `LanternCore.computeMetrics()` (один проход по событиям), `weekBlock()`, `buildObservations(m)`.
- Ссылки без сервера: `b64url()`, `makeVisitLink()`, `makeReportLink()`, `readReport()`, `renderReport()`.
- Телеметрия: `log(event, data)` → `state.events`, только поведенческие поля.
  `log()` пишет отложенно (`saveSoon`, пачка 400 мс + сброс на `pagehide`), потому что
  `save()` сериализует весь state. Игровое состояние (монеты, покупки) — по-прежнему сразу `save()`.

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
- Коллизии — через `LanternCore.ObstacleGrid`: список препятствий пересобирается только при
  постановке/сносе (`obstaclesDirty`), а не каждый кадр. Не вызывай `Math.hypot` в цикле кадра:
  сравнивай квадраты расстояний.
- Отладка: `?at=x,z` — телепорт, `?smoke=1` — автосбор первого фонаря,
  `?room=CODE` — войти в комнату друзей, `?talk=1` — сразу открыть разговор с ближайшим ребёнком.
- Телеметрия 3D: `zone_enter`, `lantern_collect`, `hesitation`, `move_stats`, `door_enter`, `customization_saved`.
- Сцены строятся процедурно в одном файле; стиль — low-poly, ночь, тёплый свет.

## Жизнь городка (`life.js`)
- Чистая симуляция без three.js и DOM: числа и строки, поэтому гоняется в Node.
  Рендер (`world3d.html`) только читает состояние и двигает меши — не наоборот.
- 14 детей, у каждого имя, зверёк, характер (`playful/curious/shy/calm`), настроение и энергия.
- Поведение: `idle → walk → idle`, плюс `chat`. Места (`SPOTS`) имеют вес и часы доступности:
  костёр живёт вечером, сад — днём.
- «Режиссёр общения» сводит стоящих рядом (радиус `CHAT_RANGE`) с вероятностью из характера.
  После разговора — `chatCd` 10–22 с, иначе пара болтает бесконечно на одном месте.
- Расталкивание: `SEPARATION` 1.15 м; при точном совпадении координат — детерминированное направление.
- При выборе цели ищем место дальше 6 м (4 попытки), иначе дети топчутся у одной лавки.
- `crowdSize(hour)` задаёт, сколько детей на улице: ночью двое, вечером девять. Час идёт 1 час = 90 с.
- Разговор с игроком: `openDialogue` / `answer('play'|'ask'|'bye')`, дружба 0–9,
  память в `S.world.kids[name] = { friendship, lastSeen }`, слияние при сохранении.
- Детерминизм: `mulberry32(seed)`; сид берётся из `S.child.createdAt`. В тестах RNG подменяется.

## Комната друзей (`social.js`)
- `createHub` — чистый протокол присутствия (`hi/pos/say/bye`), транспорт снаружи.
- `broadcastTransport` — `BroadcastChannel`, вкладки одного браузера. Работает без сети и серверов.
- `rtcTransport` — WebRTC с ручным обменом offer/answer (без сигнального сервера).
- `POS_HZ = 8`, `PEER_TTL = 8000` мс. Фоновая вкладка не рисует кадры, поэтому в `joinRoom`
  висит `setInterval(2500)` с `hello()` — иначе соседи «пропадают» через 8 секунд.
- `MY_ID` генерируется на загрузку страницы: две вкладки — два игрока. Не переносить в
  `localStorage`, иначе вкладки сливаются в одного.
- `peerjsTransport` — настоящая сеть между устройствами: сигналинг через публичный брокер
  PeerJS (`vendor/peerjs.min.js`, локальная копия), данные — P2P по WebRTC.
  Топология «звезда»: `lantern-town-<КОД>` занимает хост, гость при `peer-unavailable`
  ретраит с задержкой; если id занят (`unavailable-id`) — сам становится гостем.
  Хост релеит чужие сообщения (`relay`), поэтому 3+ игроков видят друг друга.
- `joinRoom` держит список транспортов (`transports`) и шлёт в каждый: вкладки работают
  всегда, сеть — если браузер умеет. Состояние комнаты (`netState`) показывается в листе друзей.
- Дом игрока едет соседям отдельным сообщением `home` (`hub.home(...)`), в сердцебиении
  раз в 2.5 с; `receive` валидирует поле и обрезает `stage` до 0..9.
- Честные ограничения (показываются в UI): Bluetooth — только Chrome/Android и требует сопряжения;
  вход по номеру телефона требует сервера с SMS — на GitHub Pages невозможен.

## Ресурсы и дом (`build.js`)
- Чистая логика: `RESOURCES` (дерево/камень/кристалл), `gather`, `spend`, `canAfford`, `missing`,
  `normalizeInventory`. Инвентарь — обычный объект `{ wood, stone, crystal }` в `S.world.res`.
- Дом — `S.world.home = { x, z, r, stage, color }`, стадия 0..6 (`STAGES`).
  `build(home, inv)` возвращает `{ home, inv, built }` или `null`; вход не мутируется.
- Стоимость растёт по этапам; `stageInfo` отдаёт `{ name, next, done }` для UI.
- В `world3d.html` узлы ресурсов (`resNodes`) восстанавливаются через 20–42 с, дом ставится
  призраком (`state.homePlacing`), со 2-й стадии становится препятствием в `obstacleGrid`.
- Тесты: `build.spec.js` (общий набор) + `build.test.js` (адаптер `node --test`), 14 кейсов.

## 3D-городок (`world3d.html` + `life.js` + `build.js`)
- `build.js` — чистые правила: сырьё (`wood`/`stone`/`crystal`) → материалы на верстаке
  (`RECIPES`: `plank`/`block`/`glass`) → дом из блоков (`PARTS`, 31 штука, `GROUPS` — этапы).
  Блок ставится по одному: `placePart(home, inv)` берёт ровно один материал вида блока,
  `nextPart(home)` — что встанет следующим. `craft`, `craftable`, `planFor` — без three.js
  и DOM, покрыты `build.spec.js`.
- Дом в сохранении — это `{x,z,r,color,parts:[индексы блоков],stage}`; `stage` считается
  из `parts` (`homeStage`). Старые сохранения с одним `stage` конвертирует `normalizeHome`.
- В мире верстак стоит в мастерской: `BENCH = {x:34, z:-13.5}`; подойти → «Мастерить».
  Тот же лист открывается кнопкой в листе «Мой дом».
- Мир: `WORLD_R = 62` (и в `world3d.html`, и в `life.js`), `BUILD_R = 58`.
  При изменении радиуса правь оба файла и `PlaneGeometry`/туман/тень-камеру.
- Препятствия: деревья (`treeSpots`), фонари, дома, верстак, мельница, камень в роще —
  всё попадает в `rebuildObstacles()`. Новый объект в мире = строка в этом списке и в `EXCLUDE`.
- Свой фонарь из стройки: в `spawnBuild` поле `build` — это **объект** постройки
  (`{t,x,z,r,lit}`), а не `true`. `collect()` пишет `l.build.lit = true`, это сохраняется.
- QA-параметры: `?res=N`, `?mat=N`, `?home=x,z`, `?parts=N`, `?lantern=x,z`, `?at=x,z`, `?act=1`, `?talk=1`.

## Журнал поведения и Insight (`behavior.js`, `privacy.js`, `insight/`)
- `behavior.js` — единственный писатель канонического журнала в ключ `lantern.behavior`.
  `createLogger({storage})` → `emit(type, payload)`; `child_id` анонимный (`lantern.anon`),
  `payload` чистится по allowlist и отбрасывает PII-ключи и значения (email/телефон/URL).
- `privacy.js` — согласие опекуна (`createConsent`, `validateConsent`), отдельное
  отзываемое согласие на обучение (`grantTraining` / `revokeTraining`), отзыв
  и возврат наблюдений (`revokeInsight` / `grantInsight`), `purgeAll(storage)`
  для кнопки «удалить всё».
- Сбор данных включён только при действующем согласии: `log()` в `app.js` и
  `world3d.html` и `blog()` проверяют `insightAllowed()`. Отзыв согласия
  останавливает и старый журнал, и канонический `lantern.behavior`.
- `insight/insight.js` — `periodOf` / `previousPeriod` / `periodBounds`, `aggregate`,
  `buildParentSummary`, `buildSpecialistFile`, `complianceScan`, `run`, чек-лист.
  Родительский формат не содержит клинических выводов; файл психолога обязан
  содержать дословный `disclaimer`.
- `app.js`: `weeklyReport()` строит отчёты только при действующем согласии
  (`validateConsent(..., { requireInsight: true })`). Кабинет: вкладки «Обзор»,
  «Наблюдения», «Специалисту». Ссылка `?report=` несёт только обезличенную сводку.
- `world3d.html` пишет те же события через `blog()`: `build_place`, `build_remove`,
  `social_interact`, `skin_change`, `idle_timeout`, `task_accept`, `task_complete`,
  `emotional_expression`.
- `scripts/insight-run.js` печатает чек-лист этики в шапке и падает с кодом 2,
  если не выполнены блокирующие пункты (деидентификация, согласие, дисклеймер).
- `spawnpoint/compiler.js` — детерминированный компилятор blueprint; проверяет
  коллизии, границы, достижимость задач и полноту `log_map`. Запуск:
  `node scripts/spawnpoint-build.js spawnpoint/blueprints/gorodok.pack.json`.
- Тесты: `privacy.spec.js` (согласие/отзыв/удаление), `npm test` (все модули) или `tests.html` (браузер; spawnpoint — только Node).
