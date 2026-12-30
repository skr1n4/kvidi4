// Интерфейс: главное меню, выбор игрока, уроки, правила, состав, пауза и итог матча.
import { Game } from './game.js';
import { LESSONS } from './training.js';
import { CONTROLS, ROLES, ROSTERS, TEAMS, SCORING } from './data.js';

const app = document.getElementById('app');
const overlay = document.getElementById('overlay');
const LS_KEY = 'kvidi4.completedLessons';
let completed = new Set(JSON.parse(localStorage.getItem(LS_KEY) || '[]'));
let game = null;
let lessonIndex = -1;

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function show(html, onMount) {
  overlay.innerHTML = `<div class="panel">${html}</div>`;
  overlay.classList.add('show');
  overlay.querySelectorAll('[data-go]').forEach(b => b.onclick = () => navigate(b.dataset.go));
  overlay.querySelectorAll('[data-act]').forEach(b => b.onclick = () => action(b.dataset.act, b.dataset));
  if (onMount) onMount();
}

function hide() { overlay.classList.remove('show'); overlay.innerHTML = ''; }

function navigate(page) {
  switch (page) {
    case 'menu': return showMenu();
    case 'match-setup': return showMatchSetup();
    case 'lessons': return showLessons();
    case 'roster': return showRoster();
    case 'rules': return showRules();
  }
}

function action(act, data) {
  switch (act) {
    case 'start-match': return startGame({ mode: 'match', controlledId: data.player || 'potter' });
    case 'start-lesson': return startLesson(Number(data.index));
    case 'resume': game.togglePause(); return;
    case 'restart':
      if (lessonIndex >= 0) return startLesson(lessonIndex);
      return startGame({ mode: 'match', controlledId: game.controlledId });
    case 'next-lesson': {
      const next = lessonIndex + 1;
      if (next < LESSONS.length) return startLesson(next);
      return navigate('lessons');
    }
    case 'quit': return quitToMenu();
  }
}

function showMenu() {
  show(`
    <h1>⚡ Квиддич</h1>
    <p class="subtitle">3D-игра по мотивам фильмов о Гарри Поттере</p>
    <div class="menu">
      <button data-go="match-setup">Начать матч</button>
      <button data-go="lessons">Обучение</button>
      <button data-go="roster">Игроки и роли</button>
      <button data-go="rules">Правила</button>
    </div>
    <p class="muted">Управление: W/S, A/D, Пробел/Ctrl, Shift · E пас · F бросок · R бита · Tab смена игрока · Esc пауза</p>
  `);
}

function showMatchSetup() {
  const options = ROSTERS.gryffindor.map(p =>
    `<label class="choice"><input type="radio" name="player" value="${p.id}" ${p.id === 'potter' ? 'checked' : ''}/>
      <span><b>${esc(p.name)}</b> — ${ROLES[p.role].name}${p.captain ? ' (капитан)' : ''}</span></label>`).join('');
  show(`
    <h2>Матч: ${TEAMS.gryffindor.name} против ${TEAMS.slytherin.name}</h2>
    <p>Выберите игрока, которым будете управлять. Остальные ведут себя по ИИ. Переключение — Tab.</p>
    <div class="choices">${options}</div>
    <div class="row">
      <button data-go="menu" class="ghost">Назад</button>
      <button data-act="start-match">Старт!</button>
    </div>
  `, () => {
    overlay.querySelector('[data-act="start-match"]').onclick = () => {
      const sel = overlay.querySelector('input[name="player"]:checked');
      action('start-match', { player: sel ? sel.value : 'potter' });
    };
  });
}

function showLessons() {
  const items = LESSONS.map((l, i) => `
    <li>
      <button data-act="start-lesson" data-index="${i}" class="lesson ${completed.has(l.id) ? 'done' : ''}">
        <span>${completed.has(l.id) ? '✔' : '○'}</span> ${esc(l.title)}
      </button>
      <div class="muted small">${esc(l.text)}</div>
    </li>`).join('');
  show(`
    <h2>Обучение</h2>
    <p>Шесть уроков — от полёта до ловли снитча. Пройдите их по порядку.</p>
    <ul class="lessons">${items}</ul>
    <div class="row"><button data-go="menu" class="ghost">Назад</button></div>
  `);
}

function showRoster() {
  const cards = (teamId) => ROSTERS[teamId].map(p => `
    <div class="card" style="--team:#${TEAMS[teamId].primary.toString(16).padStart(6, '0')}">
      <div class="card-head"><b>${esc(p.name)}</b><span>${ROLES[p.role].name}${p.captain ? ' · капитан' : ''}</span></div>
      <p class="small">${esc(p.desc)}</p>
      ${Object.entries({ 'Скорость': p.stats.speed, 'Манёвр': p.stats.agility, 'Сила': p.stats.power, 'Точность': p.stats.aim, 'Ловкость': p.stats.catch })
        .map(([n, v]) => `<div class="bar"><span>${n}</span><i style="width:${v * 10}%"></i><em>${v}</em></div>`).join('')}
    </div>`).join('');
  const roles = Object.values(ROLES).map(r => `<li><b>${r.name}.</b> ${esc(r.desc)}</li>`).join('');
  show(`
    <h2>Игроки и роли</h2>
    <div class="cols">
      <div><h3>${TEAMS.gryffindor.name}</h3><div class="cards">${cards('gryffindor')}</div></div>
      <div><h3>${TEAMS.slytherin.name}</h3><div class="cards">${cards('slytherin')}</div></div>
    </div>
    <h3>Роли</h3><ul class="roles">${roles}</ul>
    <div class="row"><button data-go="menu" class="ghost">Назад</button></div>
  `);
}

function showRules() {
  show(`
    <h2>Правила квиддича (как в фильме)</h2>
    <ol class="rules">
      <li>В команде 7 игроков: 3 охотника, 2 загонщика, вратарь и ловец. Капитан — Оливер Вуд у Гриффиндора.</li>
      <li><b>Квоффл</b> (красный мяч). Охотники бросают его в три обруча соперника. Каждый забитый квоффл — <b>${SCORING.quaffle} очков</b>.</li>
      <li><b>Бладжеры</b> (два чёрных мяча) носятся по полю. Загонщики отбивают их в игроков соперника. Оглушённый игрок роняет квоффл.</li>
      <li><b>Вратарь</b> защищает три обруча своих ворот и ловит броски соперника.</li>
      <li><b>Золотой снитч</b> — ловит ловец. Поимка приносит <b>${SCORING.snitch} очков</b> и завершает матч.</li>
      <li>Матч не ограничен по времени: он заканчивается поимкой снитча. Побеждает команда с большим счётом.</li>
      <li><b>Мадам Хуч</b> (судья) свистком начинает матч и назначает фолы — например, за выход игрока за пределы поля.</li>
      <li><b>Ли Джордан</b> комментирует матч и озвучивает ключевые моменты.</li>
    </ol>
    <h3>Управление</h3>
    <table class="controls">${CONTROLS.map(([k, v]) => `<tr><td><kbd>${esc(k)}</kbd></td><td>${esc(v)}</td></tr>`).join('')}</table>
    <div class="row"><button data-go="menu" class="ghost">Назад</button></div>
  `);
}

function startGame(opts) {
  quitGame();
  lessonIndex = -1;
  hide();
  game = new Game(app, {
    ...opts,
    onEvent: (type, data) => onGameEvent(type, data),
    onEnd: (result) => setTimeout(() => showEnd(result), 2500),
  });
}

function startLesson(index) {
  quitGame();
  lessonIndex = index;
  const lesson = LESSONS[index];
  hide();
  game = new Game(app, {
    mode: 'training',
    lesson,
    controlledId: 'potter',
    onEvent: (type, data) => {
      if (type === 'lesson-done') {
        completed.add(lesson.id);
        localStorage.setItem(LS_KEY, JSON.stringify([...completed]));
        setTimeout(() => showLessonDone(), 1200);
      }
      onGameEvent(type, data);
    },
  });
  game.setLesson(lesson.title, lesson.text, '');
}

function onGameEvent(type, data) {
  if (type === 'pause') {
    if (data.paused) showPause(); else hide();
  }
}

function showPause() {
  show(`
    <h2>Пауза</h2>
    <div class="menu">
      <button data-act="resume">Продолжить</button>
      <button data-act="restart">${lessonIndex >= 0 ? 'Урок заново' : 'Новый матч'}</button>
      <button data-act="quit" class="ghost">В главное меню</button>
    </div>
    <h3>Управление</h3>
    <table class="controls">${CONTROLS.map(([k, v]) => `<tr><td><kbd>${esc(k)}</kbd></td><td>${esc(v)}</td></tr>`).join('')}</table>
  `);
}

function showLessonDone() {
  const last = lessonIndex === LESSONS.length - 1;
  show(`
    <h2>Урок пройден ✔</h2>
    <p>${esc(LESSONS[lessonIndex].title)}</p>
    <div class="menu">
      <button data-act="next-lesson">${last ? 'К списку уроков' : 'Следующий урок'}</button>
      <button data-act="restart" class="ghost">Повторить урок</button>
      <button data-act="quit" class="ghost">В главное меню</button>
    </div>
  `);
  if (lessonIndex === LESSONS.length - 1) {
    overlay.querySelector('[data-act="next-lesson"]').onclick = () => { quitGame(); hide(); showLessons(); };
  }
}

function showEnd(result) {
  const g = result.score.gryffindor, s = result.score.slytherin;
  const winner = TEAMS[result.winner].name;
  show(`
    <h2>Матч окончен!</h2>
    <p class="score">${TEAMS.gryffindor.name} <b>${g}</b> : <b>${s}</b> ${TEAMS.slytherin.name}</p>
    <p>Снитч поймал <b>${esc(result.catcher)}</b>. Победа: <b>${winner}</b>!</p>
    <div class="menu">
      <button data-act="restart">Сыграть ещё раз</button>
      <button data-act="quit" class="ghost">В главное меню</button>
    </div>
  `);
}

function quitGame() {
  if (game) { game.dispose(); game = null; }
}

function quitToMenu() {
  quitGame();
  lessonIndex = -1;
  showMenu();
}

showMenu();
