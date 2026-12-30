// Ядро игры: матч по правилам квиддича из фильмов, физика, управление, камера, HUD.
import * as THREE from 'three';
import { FIELD, FORMATION, HOOP_RADIUS, ROLES, ROSTERS, SCORING, TEAMS } from './data.js';
import { buildArena, buildCheckpoint, createRenderer, createTrail } from './world.js';
import { Athlete, Quaffle, Bludger, Snitch, GRAVITY } from './entities.js';
import { runAI, homeFor } from './ai.js';
import { whistle, thud } from './audio.js';

// Комментарии Ли Джордана
const COMMENTARY = {
  start: 'Ли Джордан: Мадам Хуч выпускает мячи! Матч начинается!',
  goal: (team) => `Ли Джордан: Десять очков для ${team}! Какой бросок!`,
  snitch: (name, team) => `Ли Джордан: Снитч пойман! ${name} из команды ${team} завершает матч!`,
  hit: (name) => `Ли Джордан: Бладжер попадает в ${name}! Это было больно!`,
  bat: (name) => `Ли Джордан: ${name} отбивает бладжер! Это по-близнечески!`,
  catch: (name) => `Ли Джордан: ${name} перехватывает квоффл!`,
  idle: [
    'Ли Джордан: Охотники летают над полем, как молнии!',
    'Ли Джордан: Гарри Поттер ищет снитч... и пока ничего!',
    'Ли Джордан: Оливер Вуд держит оборону, не пропуская ни одного квоффла!',
    'Ли Джордан: Фред и Джордж Уизли ведут себя как настоящие загонщики!',
  ],
  foul: 'Мадам Хуч: Фол! Игрок вышел за пределы поля!',
  out: 'Мадам Хуч: Квоффл вне поля! Владение переходит команде соперника.',
};

const tmp = new THREE.Vector3();

export class Game {
  constructor(container, opts = {}) {
    this.container = container;
    this.mode = opts.mode || 'match';
    this.lesson = opts.lesson || null;
    this.onEvent = opts.onEvent || (() => {});
    this.onEnd = opts.onEnd || (() => {});
    this.controlledId = opts.controlledId || 'potter';
    this.controlledTeam = opts.controlledTeam || 'gryffindor';

    this.renderer = createRenderer(container);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, container.clientWidth / container.clientHeight, 0.1, 1500);
    this.arena = buildArena(this.scene, this.renderer);
    this.trail = null;
    this.hoops = this.arena.hoops;

    this.athletes = [];
    this.quaffle = new Quaffle(this.scene);
    this.bludgers = [];
    this.snitch = new Snitch(this.scene, new THREE.Vector3(0, 12, 0));
    this.checkpoints = [];
    this.score = { gryffindor: 0, slytherin: 0 };
    this.user = null;
    this.lastHit = null;

    this.time = 0;
    this.kickoff = 0;
    this.started = false;
    this.paused = false;
    this.ended = false;
    this.disposed = false;
    this.commentaryTimer = 12;
    this.keys = new Set();
    this.camPos = new THREE.Vector3(0, 12, -30);
    this.camLook = new THREE.Vector3();

    this.buildHud();
    this.bindInput();
    this.bindMouse();
    this.onResize = () => this.resize();
    window.addEventListener('resize', this.onResize);

    if (this.mode === 'match') this.setupMatch();
    else this.setupTraining();

    this.clock = new THREE.Clock();
    this.trail = createTrail(this.scene, TEAMS[this.controlledTeam].secondary);
    this.frame = this.frame.bind(this);
    requestAnimationFrame(this.frame);
  }

  // ---------- Создание матча и тренировки ----------

  createAthlete(data, teamId, pos, { ai = true, user = false } = {}) {
    const a = new Athlete({ data, teamId, pos, scene: this.scene });
    a.homePos = pos.clone();
    a.ai = ai && !user;
    a.isUser = user;
    a.foulCd = 0;
    this.athletes.push(a);
    if (user) this.user = a;
    return a;
  }

  setupMatch() {
    for (const teamId of ['gryffindor', 'slytherin']) {
      const roster = ROSTERS[teamId];
      for (const data of roster) {
        const idxInRole = roster.filter(r => r.role === data.role).indexOf(data);
        const userFlag = teamId === this.controlledTeam && data.id === this.controlledId;
        const a = new Athlete({ data, teamId, pos: new THREE.Vector3(), scene: this.scene });
        a.homePos = homeFor(a, idxInRole);
        a.pos.copy(a.homePos);
        a.ai = !userFlag;
        a.isUser = userFlag;
        a.foulCd = 0;
        this.athletes.push(a);
        if (userFlag) this.user = a;
      }
    }
    // Два бладжера, как в фильме
    this.bludgers.push(new Bludger(this.scene, new THREE.Vector3(0, 12, 18)));
    this.bludgers.push(new Bludger(this.scene, new THREE.Vector3(0, 10, -18)));
    this.quaffle.reset(new THREE.Vector3(0, 1, 0));
    this.kickoff = 4; // обратный отсчёт до свистка мадам Хуч
    this.emit('info', { text: 'Мадам Хуч: Игроки на метлы! Три… два… один…' });
  }

  setupTraining() {
    this.started = true;
    this.quaffle.reset(new THREE.Vector3(0, 6, 0));
    if (this.lesson) this.lesson.setup(this);
  }

  // Вспомогательные методы для уроков
  findRoster(id) {
    for (const t of Object.values(ROSTERS)) {
      const r = t.find(x => x.id === id);
      if (r) return r;
    }
    throw new Error('Нет игрока ' + id);
  }

  spawnUser(id, pos) {
    const data = this.findRoster(id);
    const teamId = ROSTERS.gryffindor.includes(data) ? 'gryffindor' : 'slytherin';
    return this.createAthlete(data, teamId, pos, { user: true });
  }

  spawnDummy(id, teamId, pos) {
    const data = this.findRoster(id);
    return this.createAthlete(data, teamId, pos, { ai: false });
  }

  addBludger(pos, vel = new THREE.Vector3()) {
    const b = new Bludger(this.scene, pos);
    b.vel.copy(vel);
    b.cruise = 0;
    this.bludgers.push(b);
    return b;
  }

  addCheckpoint(pos, color) {
    const m = buildCheckpoint(color);
    m.position.copy(pos);
    this.scene.add(m);
    const cp = { pos: pos.clone(), mesh: m, passed: false };
    this.checkpoints.push(cp);
    return cp;
  }

  // ---------- Игровой цикл ----------

  frame() {
    if (this.disposed) return;
    requestAnimationFrame(this.frame);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    if (!this.paused && !this.ended) this.update(dt);
    this.updateCamera(dt);
    this.updateHud();
    this.renderer.render(this.scene, this.camera);
  }

  update(dt) {
    this.time += dt;

    if (this.kickoff > 0) {
      this.kickoff -= dt;
      if (this.kickoff <= 0) this.startMatch();
    }

    // Игроки
    for (const a of this.athletes) {
      a.foulCd -= dt;
      if (a.isUser) {
        if (a.stun > 0) a.hover(dt); else a.applyInput(this.readInput(), dt);
      } else if (a.ai && this.started && this.kickoff <= 0) {
        runAI(this, a, dt);
      } else {
        a.hover(dt);
      }
      if (a.update(dt)) this.foul(a);
    }

    this.updateQuaffle(dt);
    this.updateBludgers(dt);
    this.updateSnitch(dt);
    this.updateCheckpoints();
    this.updateTrail(dt);

    // Комментарий
    if (this.mode === 'match' && this.started) {
      this.commentaryTimer -= dt;
      if (this.commentaryTimer <= 0) {
        this.commentaryTimer = 14 + Math.random() * 6;
        const lines = COMMENTARY.idle;
        this.emit('commentary', { text: lines[Math.floor(Math.random() * lines.length)] });
      }
    }

    for (const a of this.athletes) a.syncMesh(this.time);
    if (this.lesson && this.lesson.update && !this.lessonDone) {
      const r = this.lesson.update(this, dt) || {};
      if (r.progress !== undefined) this.setProgress(r.progress);
      if (r.done) {
        this.lessonDone = true;
        this.setProgress('Урок пройден ✔');
        whistle();
        this.emit('lesson-done', { text: 'Урок пройден!' });
      }
    }
  }

  startMatch() {
    this.started = true;
    this.quaffle.reset(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 16, 0));
    this.snitch.active = true;
    this.snitch.pos.set(0, 14, 0);
    this.bludgers.forEach((b, i) => { b.vel.set(i ? -6 : 6, 0, 0); b.cruise = 14; });
    whistle();
    this.emit('start', { text: COMMENTARY.start });
  }

  readInput() {
    const k = this.keys;
    const throttle = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    const turn = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const vertical = (k.has('Space') ? 1 : 0) - (k.has('ControlLeft') || k.has('ControlRight') || k.has('KeyC') ? 1 : 0);
    const boost = k.has('ShiftLeft') || k.has('ShiftRight');
    // Мышь: движение по горизонтали — поворот, по вертикали — подъём/спуск
    const m = this.mouse;
    const mouseYaw = m.locked ? m.dx * 0.0045 : 0;
    const mouseVertical = m.locked ? THREE.MathUtils.clamp(-m.dy * 0.04, -1, 1) : 0;
    m.dx = 0;
    m.dy = 0;
    return { throttle, turn, vertical, boost, mouseYaw, mouseVertical };
  }

  // ---------- Квоффл ----------

  updateQuaffle(dt) {
    const q = this.quaffle;
    if (this.kickoff > 0 && this.mode === 'match' && !q.owner) {
      q.mesh.position.copy(q.pos);
      return;
    }
    q.update(dt);
    if (q.owner) {
      if (q.owner.stun > 0) { q.owner = null; q.vel.set(0, 2, 0); }
      return;
    }
    // Ловля: любой игрок, оказавшийся рядом с мячом
    for (const a of this.athletes) {
      if (a.stun > 0) continue;
      if (q.lastThrower === a && this.time < q.noCatchUntil) continue;
      if (a.pos.distanceTo(q.pos) < a.catchRadius) {
        this.setOwner(a);
        break;
      }
    }
    if (q.owner) return;

    // Выход за пределы поля
    if (Math.abs(q.pos.x) > FIELD.boundsX || Math.abs(q.pos.z) > FIELD.boundsZ || q.pos.y > FIELD.maxAltitude) {
      this.quaffleOut();
      return;
    }

    // Гол: квоффл пролетел сквозь обруч
    for (const h of this.hoops) {
      if ((q.prevX - h.x) * (q.pos.x - h.x) < 0) {
        const dy = q.pos.y - h.y, dz = q.pos.z - h.z;
        if (Math.hypot(dy, dz) < HOOP_RADIUS - 0.2) {
          this.goal(h);
          return;
        }
      }
    }
  }

  setOwner(a) {
    const q = this.quaffle;
    q.owner = a;
    q.lastTeam = a.team;
    q.vel.set(0, 0, 0);
    a.carryTime = 0;
    this.emit('catch', { athlete: a });
  }

  quaffleOut() {
    const q = this.quaffle;
    const last = q.lastTeam;
    const other = last === 'gryffindor' ? 'slytherin' : 'gryffindor';
    const chasers = this.athletes.filter(a => a.team === other && a.role === 'chaser' && a.stun <= 0);
    let best = null, bd = Infinity;
    for (const c of chasers) {
      const d = c.pos.distanceTo(q.pos);
      if (d < bd) { bd = d; best = c; }
    }
    this.emit('foul', { text: COMMENTARY.out });
    thud();
    if (best) {
      q.pos.set(THREE.MathUtils.clamp(q.pos.x, -60, 60), 6, THREE.MathUtils.clamp(q.pos.z, -20, 20));
      this.setOwner(best);
    } else {
      q.reset(new THREE.Vector3(0, 8, 0), new THREE.Vector3(0, 10, 0));
    }
    q.lastThrower = null;
  }

  // Гол засчитывается команде, которая не защищала эти обручи
  goal(hoop) {
    const scorer = hoop.owner === 'gryffindor' ? 'slytherin' : 'gryffindor';
    this.score[scorer] += SCORING.quaffle;
    whistle();
    this.emit('goal', { team: scorer, points: SCORING.quaffle, text: COMMENTARY.goal(TEAMS[scorer].name) });
    // Перезапуск: охотник команды, которую забили, получает квоффл в центре
    const conceding = hoop.owner;
    const chasers = this.athletes.filter(a => a.team === conceding && a.role === 'chaser' && a.stun <= 0);
    const q = this.quaffle;
    if (chasers.length) {
      q.reset(new THREE.Vector3(0, 3, 0));
      this.setOwner(chasers[0]);
    } else {
      q.reset(new THREE.Vector3(0, 6, 0), new THREE.Vector3(0, 10, 0));
    }
    q.lastThrower = null;
    this.lastGoalAt = this.time;
  }

  // ---------- Действия игроков ----------

  // Бросок в обруч соперника
  shoot(a) {
    if (this.quaffle.owner !== a) return false;
    const enemies = this.hoops.filter(h => h.owner !== a.team);
    const fwd = a.forward();
    let best = null, bs = -Infinity;
    for (const h of enemies) {
      const d = new THREE.Vector3(h.x, h.y, h.z).sub(a.pos);
      const dist = d.length();
      const score = -dist * 0.05 + d.normalize().dot(fwd) * 2;
      if (score > bs) { bs = score; best = h; }
    }
    if (!best) return false;
    const target = new THREE.Vector3(best.x, best.y, best.z);
    this.launch(a, target, 24 + a.stats.power * 1.7, a.stats.aim, 0.5);
    this.emit('shot', { athlete: a, text: null });
    return true;
  }

  // Пас охотнику или любому союзнику
  pass(a, mate) {
    if (this.quaffle.owner !== a || !mate) return false;
    const aim = mate.pos.clone().addScaledVector(mate.vel, 0.4);
    this.launch(a, aim, 20 + a.stats.aim * 0.8, a.stats.aim, 0.35);
    a.passCooldown = 0.8;
    this.emit('pass', { athlete: a, mate, text: null });
    return true;
  }

  // Общий бросок/пас с компенсацией гравитации и разбросом по точности
  launch(a, target, speed, aimStat, noCatch) {
    const q = this.quaffle;
    const d = target.clone().sub(q.pos);
    const dist = d.length();
    const t = dist / speed;
    const v = d.divideScalar(t);
    v.y += 0.5 * GRAVITY * t;
    const spread = (1 - aimStat / 10) * 0.08;
    v.x += (Math.random() - 0.5) * spread * speed;
    v.y += (Math.random() - 0.5) * spread * speed;
    v.z += (Math.random() - 0.5) * spread * speed;
    q.owner = null;
    q.pos.copy(a.pos).addScaledVector(a.forward(), 1.6);
    q.vel.copy(v);
    q.lastThrower = a;
    q.lastTeam = a.team;
    q.noCatchUntil = this.time + noCatch;
    a.carryTime = 0;
  }

  bestPassTarget(a) {
    const team = TEAMS[a.team];
    const mates = this.athletes.filter(m => m.team === a.team && m !== a && m.stun <= 0 && m.role !== 'keeper');
    const opps = this.athletes.filter(m => m.team !== a.team && m.stun <= 0);
    let best = null, bs = -Infinity;
    for (const m of mates) {
      const d = m.pos.distanceTo(a.pos);
      if (d > 70) continue;
      let open = Infinity;
      for (const o of opps) open = Math.min(open, o.pos.distanceTo(m.pos));
      if (open < 6) continue;
      const forward = (m.pos.x - a.pos.x) * team.dir;
      const score = (m.role === 'chaser' ? 20 : 0) + Math.min(open, 20) + forward * 0.3 - d * 0.1;
      if (score > bs) { bs = score; best = m; }
    }
    return best;
  }

  // Пас игроку (клавиша E): ближайший союзник в направлении взгляда
  userPassTarget(a) {
    const fwd = a.forward();
    let best = null, bd = Infinity;
    for (const m of this.athletes) {
      if (m.team !== a.team || m === a || m.stun > 0) continue;
      const d = new THREE.Vector3().subVectors(m.pos, a.pos);
      const dist = d.length();
      if (dist > 80) continue;
      if (d.normalize().dot(fwd) < 0.55) continue;
      if (dist < bd) { bd = dist; best = m; }
    }
    return best || this.bestPassTarget(a) || this.nearestMate(a);
  }

  nearestMate(a) {
    let best = null, bd = Infinity;
    for (const m of this.athletes) {
      if (m.team !== a.team || m === a) continue;
      const d = m.pos.distanceTo(a.pos);
      if (d < bd) { bd = d; best = m; }
    }
    return best;
  }

  nearestTeammate(a, pos, role) {
    let best = null, bd = Infinity;
    for (const m of this.athletes) {
      if (m.team !== a.team || m.role !== role || m.stun > 0) continue;
      const d = m.pos.distanceTo(pos);
      if (d < bd) { bd = d; best = m; }
    }
    return best;
  }

  nearestBludger(a) {
    let best = null, bd = Infinity;
    for (const b of this.bludgers) {
      if (!b.active) continue;
      const d = b.pos.distanceTo(a.pos);
      if (d < bd) { bd = d; best = b; }
    }
    return best ? { bludger: best, dist: bd } : null;
  }

  // Удар битой загонщика по бладжеру
  swingBat(a) {
    if (a.batCooldown > 0 || a.stun > 0) return false;
    let bl = null, bd = Infinity;
    for (const b of this.bludgers) {
      const d = b.pos.distanceTo(a.pos);
      if (d < 8 && d < bd) { bd = d; bl = b; }
    }
    if (!bl) return false;
    const enemies = this.athletes.filter(o => o.team !== a.team && o.stun <= 0);
    let target = null, td = Infinity;
    for (const o of enemies) {
      const d = o.pos.distanceTo(bl.pos);
      if (d < td) { td = d; target = o; }
    }
    const dir = target
      ? new THREE.Vector3().subVectors(target.pos, bl.pos).normalize()
      : a.forward();
    bl.bat(dir, 24 + a.stats.power * 1.8, a);
    bl.cooldown = 0.4;
    a.batCooldown = 0.9;
    this.emit('bat', { athlete: a, text: COMMENTARY.bat(a.name) });
    return true;
  }

  // ---------- Бладжеры ----------

  updateBludgers(dt) {
    for (const b of this.bludgers) {
      b.update(dt, this.athletes);
      if (b.cooldown > 0) continue;
      for (const a of this.athletes) {
        if (a.stun > 0) continue;
        // Батер не должен сразу же сбить себя
        if (a === b.lastBatBy && b.batTimer > 1.0) continue;
        if (a.pos.distanceTo(b.pos) < 2.1) {
          this.hit(a, b);
          break;
        }
      }
    }
  }

  hit(a, b) {
    a.stun = 2.4;
    if (this.quaffle.owner === a) {
      this.quaffle.owner = null;
      this.quaffle.vel.set((Math.random() - 0.5) * 8, 6, (Math.random() - 0.5) * 8);
      this.quaffle.pos.copy(a.pos);
      this.quaffle.lastThrower = null;
    }
    b.cooldown = 0.8;
    b.batTimer = 0;
    b.retarget = 0;
    thud();
    this.lastHit = { target: a, by: b.lastBatBy, time: this.time };
    this.emit('hit', { athlete: a, text: COMMENTARY.hit(a.name) });
  }

  // ---------- Снитч ----------

  updateSnitch(dt) {
    const seekers = this.athletes.filter(a => a.role === 'seeker');
    this.snitch.update(dt, seekers);
    if (!this.snitch.active) return;
    for (const s of seekers) {
      if (s.stun > 0) continue;
      if (s.pos.distanceTo(this.snitch.pos) < 2.4) {
        this.catchSnitch(s);
        return;
      }
    }
  }

  catchSnitch(a) {
    if (this.mode === 'training') {
      this.lastSnitchCatch = { athlete: a, time: this.time };
      this.snitch.active = false;
      this.emit('snitch', { athlete: a, text: null });
      return;
    }
    this.score[a.team] += SCORING.snitch;
    this.ended = true;
    whistle();
    const teamName = TEAMS[a.team].name;
    this.emit('snitch', { athlete: a, text: COMMENTARY.snitch(a.name, teamName) });
    this.onEnd({ winner: a.team, catcher: a.name, score: { ...this.score } });
  }

  // ---------- Фолы и тренировка ----------

  foul(a) {
    if (a.foulCd > 0) return;
    a.foulCd = 3;
    whistle();
    this.emit('foul', { athlete: a, text: `${COMMENTARY.foul} (${a.name})` });
    if (this.quaffle.owner === a) { this.quaffle.owner = null; this.quaffle.vel.set(0, 6, 0); }
  }

  updateCheckpoints() {
    if (!this.checkpoints.length || !this.user) return;
    let changed = false;
    for (const cp of this.checkpoints) {
      if (cp.passed) continue;
      if (this.user.pos.distanceTo(cp.pos) < 3.6) {
        cp.passed = true;
        cp.mesh.material.color.set(0x66ff66);
        changed = true;
      }
    }
    if (changed) this.emit('checkpoint', { passed: this.checkpoints.filter(c => c.passed).length, total: this.checkpoints.length });
  }

  // ---------- Управление, камера, пауза ----------

  bindInput() {
    this.onKeyDown = (e) => {
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (!e.repeat) this.togglePause();
        return;
      }
      if (this.paused || this.ended) return;
      if (!e.repeat) {
        if (e.code === 'KeyE') this.actPass();
        if (e.code === 'KeyF') this.actShoot();
        if (e.code === 'KeyR') this.actBat();
        if (e.code === 'Tab') this.switchUser();
      }
      this.keys.add(e.code);
    };
    this.onKeyUp = (e) => this.keys.delete(e.code);
    this.onBlur = () => this.keys.clear();
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  // Действия игрока (общие для клавиатуры и мыши)
  actPass() {
    const u = this.user;
    if (!u || this.quaffle.owner !== u) return;
    const mate = this.userPassTarget(u);
    if (mate) this.pass(u, mate);
  }

  actShoot() {
    const u = this.user;
    if (u && this.quaffle.owner === u) this.shoot(u);
  }

  actBat() {
    const u = this.user;
    if (u && u.role === 'beater') this.swingBat(u);
  }

  // Мышь: захват курсора кликом, поворот и подъём — движением мыши,
  // ЛКМ — бросок / удар биты, ПКМ — пас
  bindMouse() {
    const canvas = this.renderer.domElement;
    this.mouse = { dx: 0, dy: 0, locked: false };
    this.onCanvasClick = () => {
      if (!this.paused && !this.ended && canvas.requestPointerLock) canvas.requestPointerLock();
    };
    this.onLockChange = () => {
      this.mouse.locked = document.pointerLockElement === canvas;
      if (!this.mouse.locked) this.mouse.dx = this.mouse.dy = 0;
    };
    this.onMouseMove = (e) => {
      if (!this.mouse.locked || this.paused || this.ended) return;
      this.mouse.dx += e.movementX;
      this.mouse.dy += e.movementY;
    };
    this.onMouseDown = (e) => {
      if (!this.mouse.locked || this.paused || this.ended) return;
      if (e.button === 0) { this.actShoot(); this.actBat(); }
      if (e.button === 2) this.actPass();
    };
    this.onContext = (e) => e.preventDefault();
    canvas.addEventListener('click', this.onCanvasClick);
    canvas.addEventListener('mousedown', this.onMouseDown);
    canvas.addEventListener('contextmenu', this.onContext);
    document.addEventListener('pointerlockchange', this.onLockChange);
    document.addEventListener('mousemove', this.onMouseMove);
  }

  // След за летящим игроком (для управляемого игрока)
  updateTrail(dt) {
    const u = this.user;
    if (!u || !this.trail) return;
    const speed = u.vel.length() / u.maxSpeed;
    this.trail.update(dt, u.pos, u.forward(), Math.min(1, speed));
  }

  switchUser() {
    if (this.mode !== 'match' || !this.user) return;
    const team = this.athletes.filter(a => a.team === this.user.team);
    const i = team.indexOf(this.user);
    const next = team[(i + 1) % team.length];
    this.user.isUser = false;
    this.user.ai = true;
    this.user = next;
    next.isUser = true;
    next.ai = false;
    this.emit('switch', { athlete: next, text: null });
  }

  togglePause() {
    if (this.ended) return;
    this.paused = !this.paused;
    this.keys.clear();
    this.emit('pause', { paused: this.paused });
  }

  updateCamera(dt) {
    const u = this.user;
    if (!u) {
      this.camera.position.set(0, 60, 120);
      this.camera.lookAt(0, 0, 0);
      return;
    }
    const f = u.forward();
    const desired = u.pos.clone().addScaledVector(f, -13).add(new THREE.Vector3(0, 5, 0));
    if (u.stun > 0) desired.add(new THREE.Vector3((Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8, 0));
    this.camPos.lerp(desired, Math.min(1, dt * 6));
    this.camera.position.copy(this.camPos);
    this.camLook.lerp(u.pos.clone().addScaledVector(f, 8).add(new THREE.Vector3(0, 1.5, 0)), Math.min(1, dt * 8));
    this.camera.lookAt(this.camLook);
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ---------- HUD ----------

  buildHud() {
    const hud = document.createElement('div');
    hud.className = 'hud';
    hud.innerHTML = `
      <div class="scoreboard">
        <div class="team team-g"><span>Гриффиндор</span><b data-score="gryffindor">0</b></div>
        <div class="timer" data-timer>${this.mode === 'training' ? 'Обучение' : 'Матч'}</div>
        <div class="team team-s"><b data-score="slytherin">0</b><span>Слизерин</span></div>
      </div>
      <div class="player-card" data-card></div>
      <div class="ball-state" data-ball></div>
      <div class="messages" data-messages></div>
      <div class="snitch-marker" data-snitch hidden>▼ СНИТЧ</div>
      <div class="lesson-panel" data-lesson hidden></div>
      <div class="hint">Клик — захват мыши: движение мыши — поворот и подъём/спуск · ЛКМ бросок/бита · ПКМ пас · WASD тоже работает · Esc пауза</div>
    `;
    this.container.appendChild(hud);
    this.hud = {
      root: hud,
      scoreG: hud.querySelector('[data-score="gryffindor"]'),
      scoreS: hud.querySelector('[data-score="slytherin"]'),
      card: hud.querySelector('[data-card]'),
      ball: hud.querySelector('[data-ball]'),
      messages: hud.querySelector('[data-messages]'),
      snitch: hud.querySelector('[data-snitch]'),
      lesson: hud.querySelector('[data-lesson]'),
    };
    this.lastCard = null;
  }

  setLesson(title, text, progress = '') {
    const el = this.hud.lesson;
    el.hidden = false;
    el.innerHTML = `<h3>${title}</h3><p>${text}</p><div class="progress" data-progress>${progress}</div>`;
    this.hud.progress = el.querySelector('[data-progress]');
  }

  setProgress(text) {
    if (this.hud.progress) this.hud.progress.textContent = text;
  }

  message(text, cls = '') {
    if (!text) return;
    const div = document.createElement('div');
    div.className = 'msg ' + cls;
    div.textContent = text;
    this.hud.messages.appendChild(div);
    while (this.hud.messages.children.length > 5) this.hud.messages.firstChild.remove();
    setTimeout(() => div.remove(), 5000);
  }

  updateHud() {
    const h = this.hud;
    h.scoreG.textContent = this.score.gryffindor;
    h.scoreS.textContent = this.score.slytherin;

    const u = this.user;
    const key = u ? u.id : '';
    if (u && key !== this.lastCard) {
      this.lastCard = key;
      const role = ROLES[u.role];
      const stats = u.stats;
      const bars = Object.entries({ 'Скорость': stats.speed, 'Манёвр': stats.agility, 'Сила': stats.power, 'Точность': stats.aim, 'Ловкость': stats.catch })
        .map(([n, v]) => `<div class="bar"><span>${n}</span><i style="width:${v * 10}%"></i><em>${v}</em></div>`).join('');
      h.card.innerHTML = `<div class="name">${u.name}${u.captain ? ' · капитан' : ''}</div><div class="role">${role.name} · ${TEAMS[u.team].name}</div>${bars}`;
    }
    if (u) {
      const holding = this.quaffle.owner === u ? 'Квоффл у вас' : (this.quaffle.owner ? (this.quaffle.owner.team === u.team ? 'Квоффл у команды' : 'Квоффл у соперника') : 'Квоффл свободен');
      h.ball.textContent = holding + (u.stun > 0 ? ' · оглушены!' : '');
    }

    // Маркер снитча, если он за пределами экрана
    if (this.snitch.active && !this.ended) {
      const p = tmp.copy(this.snitch.pos).project(this.camera);
      const onScreen = p.z < 1 && Math.abs(p.x) < 0.9 && Math.abs(p.y) < 0.9;
      h.snitch.hidden = onScreen;
      if (!onScreen) {
        const ang = Math.atan2(p.y, p.x);
        const ex = Math.cos(ang) * 0.42, ey = Math.sin(ang) * 0.42;
        const sx = (ex + 1) / 2 * this.container.clientWidth;
        const sy = (1 - ey) / 2 * this.container.clientHeight;
        h.snitch.style.left = sx + 'px';
        h.snitch.style.top = sy + 'px';
      }
    } else {
      h.snitch.hidden = true;
    }
  }

  // Публикуем события для интерфейса (и для обучения)
  emit(type, data = {}) {
    if (data.text) {
      const cls = type === 'goal' || type === 'snitch' ? 'good' : (type === 'foul' || type === 'hit' ? 'bad' : '');
      this.message(data.text, cls);
    }
    this.onEvent(type, data);
  }

  dispose() {
    this.disposed = true;
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('click', this.onCanvasClick);
    canvas.removeEventListener('mousedown', this.onMouseDown);
    canvas.removeEventListener('contextmenu', this.onContext);
    document.removeEventListener('pointerlockchange', this.onLockChange);
    document.removeEventListener('mousemove', this.onMouseMove);
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.hud.root.remove();
  }
}
