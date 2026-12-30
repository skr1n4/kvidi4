// Обучение: пошаговые уроки по правилам квиддича из фильмов.
// Каждый урок настраивает сцену (setup) и проверяет выполнение (update).
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

export const LESSONS = [
  {
    id: 'flight',
    title: 'Урок 1. Полёт на метле',
    text: 'Пролетите через все голубые кольца. W/S — вперёд и назад, A/D — поворот, Пробел и Ctrl — вверх и вниз, Shift — рывок.',
    setup(g) {
      g.spawnUser('potter', V(-40, 12, 0));
      const pts = [V(-20, 10, -8), V(0, 14, 10), V(20, 8, 0), V(40, 16, -14), V(60, 12, 10), V(80, 20, 0)];
      pts.forEach(p => g.addCheckpoint(p));
    },
    update(g) {
      const total = g.checkpoints.length;
      const passed = g.checkpoints.filter(c => c.passed).length;
      return { done: passed === total, progress: `Кольца: ${passed} / ${total}` };
    },
  },
  {
    id: 'catch',
    title: 'Урок 2. Ловля квоффла',
    text: 'Квоффл — красный мяч охотников. Подлетите к нему близко, и он будет пойман автоматически. Ловить можно и на лету, и у земли.',
    setup(g) {
      g.spawnUser('angelina', V(-30, 12, 0));
      g.quaffle.reset(V(20, 12, 0), V(-3, 0, 0));
      g.quaffleSpawn = V(20, 12, 0);
    },
    update(g) {
      const q = g.quaffle;
      if (!q.owner && (q.pos.y < 2 || q.pos.distanceTo(g.user.pos) > 60)) {
        q.reset(g.quaffleSpawn.clone(), V(-3, 0, 0));
      }
      return { done: q.owner === g.user, progress: q.owner === g.user ? 'Квоффл пойман!' : 'Подлетите к квоффлу' };
    },
  },
  {
    id: 'shoot',
    title: 'Урок 3. Бросок в обруч',
    text: 'Вы — охотница с квоффлом. Наведите метлу на центральный обруч соперника и нажмите F. Каждый обруч, пройденный мячом, — 10 очков.',
    setup(g) {
      g.spawnUser('angelina', V(60, 12, 0));
      g.quaffle.reset(V(60, 12, 0));
      g.setOwner(g.user);
      g.scoreAtStart = g.score.gryffindor;
      g.looseTimer = 0;
    },
    update(g, dt) {
      if (g.score.gryffindor > g.scoreAtStart) return { done: true, progress: 'Гол! +10 очков' };
      if (!g.quaffle.owner) {
        g.looseTimer += dt;
        if (g.looseTimer > 2.5) {
          // Возвращаем мяч для повторной попытки
          g.user.pos.set(60, 12, 0);
          g.user.vel.set(0, 0, 0);
          g.user.yaw = 0;
          g.quaffle.reset(V(60, 12, 0));
          g.setOwner(g.user);
          g.looseTimer = 0;
        }
      } else g.looseTimer = 0;
      return { progress: 'Нажмите F, чтобы бросить квоффл в обруч соперника' };
    },
  },
  {
    id: 'pass',
    title: 'Урок 4. Пас охотнику',
    text: 'Передача мяча спасает от перехвата. Охотница Алисия Спиннет стоит впереди. Нажмите E, чтобы передать ей квоффл.',
    setup(g) {
      g.spawnUser('angelina', V(0, 12, 0));
      g.spawnDummy('alicia', 'gryffindor', V(30, 12, 6));
      g.quaffle.reset(V(0, 12, 0));
      g.setOwner(g.user);
    },
    update(g) {
      const mate = g.athletes.find(a => a.id === 'alicia');
      const done = g.quaffle.owner === mate;
      return { done, progress: done ? 'Пас принят!' : 'Нажмите E, чтобы передать мяч' };
    },
  },
  {
    id: 'bludger',
    title: 'Урок 5. Удар бладжера',
    text: 'Вы — загонщик Фред Уизли. Подлетите к бладжеру (чёрный мяч) и нажмите R, чтобы отбить его в соперника.',
    setup(g) {
      g.spawnUser('fred', V(0, 10, 0));
      g.spawnDummy('sl_chaser1', 'slytherin', V(50, 10, 0));
      g.addBludger(V(7, 10, 0));
    },
    update(g) {
      const h = g.lastHit;
      const done = !!h && h.by === g.user && h.target.id === 'sl_chaser1';
      return { done, progress: done ? 'Бладжер попал в цель!' : 'Подлетите к бладжеру и нажмите R' };
    },
  },
  {
    id: 'snitch',
    title: 'Урок 6. Ловля снитча',
    text: 'Вы — ловец Гарри Поттер. Золотой снитч убегает от ловца. Догоните его и поймайте: это 150 очков и конец матча.',
    setup(g) {
      g.spawnUser('potter', V(0, 14, 0));
      g.snitch.pos.set(35, 12, 10);
      g.snitch.active = true;
    },
    update(g) {
      return { done: !!g.lastSnitchCatch, progress: g.lastSnitchCatch ? 'Снитч пойман!' : 'Догоните снитч (▼ — где он)' };
    },
  },
];
