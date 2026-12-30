// Искусственный интеллект игроков, которыми управляет компьютер.
// Роли ведут себя как в фильме: охотники атакуют и передают мяч,
// вратарь защищает обручи, загонщики отбивают бладжеры, ловец гонится за снитчем.
import * as THREE from 'three';
import { FIELD, FORMATION, TEAMS } from './data.js';

// Мировая позиция из формации (формация задана относительно направления атаки)
function formationPos(teamId, f) {
  const team = TEAMS[teamId];
  return new THREE.Vector3(team.dir * f.x, f.y, f.z);
}

export function homeFor(a, index) {
  const team = TEAMS[a.team];
  switch (a.role) {
    case 'keeper': return new THREE.Vector3(team.goalX + team.dir * 5, 8, 0);
    case 'chaser': return formationPos(a.team, FORMATION.chaser[index % 3]);
    case 'beater': return formationPos(a.team, FORMATION.beater[index % 2]);
    case 'seeker': return formationPos(a.team, FORMATION.seeker);
    default: return a.homePos.clone();
  }
}

export function runAI(g, a, dt) {
  if (a.stun > 0) return;
  const team = TEAMS[a.team];
  const q = g.quaffle;
  const owner = q.owner;
  const ownHas = owner && owner.team === a.team;
  const oppHas = owner && owner.team !== a.team;
  const attackGoal = new THREE.Vector3(-team.goalX, 12, 0);

  switch (a.role) {
    case 'keeper': {
      if (ownHas && owner === a) {
        const mate = g.bestPassTarget(a);
        if (mate) g.pass(a, mate);
        else a.steerTo(a.homePos, dt, 0.6);
        break;
      }
      // Следим за квоффлом, который летит в наши ворота
      const front = new THREE.Vector3(team.goalX + team.dir * 4, THREE.MathUtils.clamp(q.pos.y, 3, 16), THREE.MathUtils.clamp(q.pos.z, -9, 9));
      if (!owner || oppHas) a.steerTo(front, dt, 0.9);
      else a.steerTo(a.homePos, dt, 0.5);
      break;
    }
    case 'chaser': {
      const idx = g.athletes.filter(x => x.team === a.team && x.role === 'chaser').indexOf(a);
      const home = homeFor(a, idx);
      if (owner === a) {
        a.carryTime += dt;
        const dist = a.pos.distanceTo(attackGoal);
        if (dist < 58 && a.carryTime > 1.0) { g.shoot(a); a.carryTime = 0; break; }
        if (a.carryTime > 2.2 && a.passCooldown <= 0) {
          const mate = g.bestPassTarget(a);
          if (mate) { g.pass(a, mate); a.carryTime = 0; break; }
        }
        // Ведём мяч к обручам соперника
        const side = new THREE.Vector3(-team.goalX, 12, Math.sin(a.carryTime + idx) * 14);
        a.steerTo(side, dt, 0.85);
      } else if (ownHas) {
        // Поддержка: открываемся для паса
        const target = home.clone();
        target.z = THREE.MathUtils.lerp(home.z, owner.pos.z + (idx - 1) * 10, 0.5);
        target.x = THREE.MathUtils.lerp(home.x, owner.pos.x + team.dir * 14, 0.5);
        a.steerTo(target, dt, 0.8);
      } else {
        // Ловим свободный мяч, если мы ближе других
        const nearestChaser = g.nearestTeammate(a, q.pos, 'chaser');
        if (!owner && nearestChaser === a) {
          a.steerTo(q.pos, dt, 1);
        } else if (oppHas) {
          // Перехват: идём к владельцу мяча
          if (idx === 0) a.steerTo(owner.pos, dt, 0.9);
          else a.steerTo(new THREE.Vector3(home.x * 0.6, home.y, home.z), dt, 0.8);
        } else {
          a.steerTo(home, dt, 0.7);
        }
      }
      break;
    }
    case 'beater': {
      const bl = g.nearestBludger(a);
      const idx = g.athletes.filter(x => x.team === a.team && x.role === 'beater').indexOf(a);
      if (bl && bl.bludger.pos.distanceTo(a.pos) < 14) {
        // Заходим сзади бладжера и бьём в сторону врага
        const b = bl.bludger.pos;
        const side = new THREE.Vector3().subVectors(b, a.pos).setLength(3).add(b);
        a.steerTo(side, dt, 1);
        if (a.pos.distanceTo(b) < 6 && a.batCooldown <= 0) g.swingBat(a);
      } else {
        const home = homeFor(a, idx);
        a.steerTo(home, dt, 0.6);
      }
      break;
    }
    case 'seeker': {
      if (g.snitch.active) a.steerTo(g.snitch.pos, dt, 1);
      else a.steerTo(a.homePos, dt, 0.5);
      break;
    }
    default:
      a.hover(dt);
  }
  // Лишнее: держим вне карты
  if (Math.abs(a.pos.x) > FIELD.boundsX - 2) a.vel.x *= 0.5;
}
