// Игровые сущности: игроки на метлах, квоффл, бладжеры и золотой снитч.
import * as THREE from 'three';
import { FIELD, FORMATION, TEAMS } from './data.js';
import { buildPlayerMesh, buildQuaffle, buildBludger, buildSnitch } from './world.js';

export const GRAVITY = 5;

const clampBounds = (v) => {
  v.x = THREE.MathUtils.clamp(v.x, -FIELD.boundsX, FIELD.boundsX);
  v.z = THREE.MathUtils.clamp(v.z, -FIELD.boundsZ, FIELD.boundsZ);
  v.y = THREE.MathUtils.clamp(v.y, FIELD.minAltitude, FIELD.maxAltitude);
  return v;
};
export { clampBounds };

export class Athlete {
  constructor({ data, teamId, pos, scene }) {
    this.data = data;
    this.id = data.id;
    this.name = data.name;
    this.role = data.role;
    this.captain = !!data.captain;
    this.stats = data.stats;
    this.team = teamId;
    this.pos = pos.clone();
    this.homePos = pos.clone();
    this.vel = new THREE.Vector3();
    this.yaw = TEAMS[teamId].dir > 0 ? 0 : Math.PI;
    this.stun = 0;
    this.batCooldown = 0;
    this.passCooldown = 0;
    this.carryTime = 0;
    this.isUser = false;
    this.ai = true;
    this.mesh = buildPlayerMesh(data, teamId);
    this.mesh.userData.athlete = this;
    scene.add(this.mesh);
    this.mesh.traverse(o => { if (o.isMesh) o.castShadow = true; });
  }

  get maxSpeed() { return 12 + this.stats.speed * 2.4; }
  get agility() { return this.stats.agility; }
  get catchRadius() { return 1.4 + this.stats.catch * 0.08; }

  forward() { return new THREE.Vector3(Math.cos(this.yaw), 0, Math.sin(this.yaw)); }

  // Управление игроком с клавиатуры
  applyInput(inp, dt) {
    // Клавиатура поворачивает плавно, мышь — напрямую (inp.mouseYaw уже в радианах)
    this.yaw += inp.turn * (1.6 + this.agility * 0.22) * dt + (inp.mouseYaw || 0);
    const f = this.forward();
    const boost = inp.boost ? 1.6 : 1;
    const desired = f.multiplyScalar(inp.throttle * this.maxSpeed * boost);
    desired.y = THREE.MathUtils.clamp(inp.vertical + (inp.mouseVertical || 0), -1, 1) * this.maxSpeed * 0.6;
    this.vel.lerp(desired, Math.min(1, dt * (1.5 + this.agility * 0.3)));
  }

  // Движение к цели (для ИИ)
  steerTo(target, dt, factor = 1) {
    const d = new THREE.Vector3().subVectors(target, this.pos);
    const dist = d.length();
    if (dist > 0.01) {
      const speed = Math.min(this.maxSpeed * factor, dist * 2.2);
      d.multiplyScalar(speed / dist);
      this.vel.lerp(d, Math.min(1, dt * (1.2 + this.agility * 0.25)));
      const targetYaw = Math.atan2(d.z, d.x);
      let diff = targetYaw - this.yaw;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.yaw += diff * Math.min(1, dt * 3);
    }
  }

  hover(dt) {
    this.vel.lerp(new THREE.Vector3(), Math.min(1, dt * 1.5));
  }

  update(dt, bounds) {
    if (this.stun > 0) {
      this.stun -= dt;
      this.vel.multiplyScalar(Math.max(0, 1 - dt * 2));
      this.vel.y -= 2 * dt;
      this.yaw += dt * 4;
    }
    if (this.batCooldown > 0) this.batCooldown -= dt;
    if (this.passCooldown > 0) this.passCooldown -= dt;
    this.pos.addScaledVector(this.vel, dt);
    // Мягкая граница: мяч отскакивает от невидимого барьера
    if (Math.abs(this.pos.x) > FIELD.boundsX || Math.abs(this.pos.z) > FIELD.boundsZ || this.pos.y > FIELD.maxAltitude || this.pos.y < FIELD.minAltitude) {
      clampBounds(this.pos);
      this.vel.multiplyScalar(-0.3);
      return true; // выход за пределы
    }
    return false;
  }

  syncMesh(time) {
    const m = this.mesh;
    m.position.copy(this.pos);
    m.position.y += Math.sin(time * 3 + this.homePos.x) * 0.08;
    m.rotation.set(0, -this.yaw, 0);
    if (this.stun > 0) {
      m.rotation.z = Math.sin(time * 14) * 0.5;
    } else {
      m.rotation.z = 0;
    }
    // Лёгкое покачивание метлы и развевающийся шарф
    m.userData.broom.rotation.z = Math.sin(time * 6 + this.homePos.z) * 0.05;
    const sc = m.userData.scarf;
    sc.rotation.z = Math.sin(time * 9 + this.homePos.x) * 0.25 + this.vel.y * -0.02;
    sc.rotation.y = 0.35 + Math.sin(time * 7) * 0.1;
  }
}

export class Quaffle {
  constructor(scene) {
    this.mesh = buildQuaffle();
    scene.add(this.mesh);
    this.pos = new THREE.Vector3(0, 10, 0);
    this.vel = new THREE.Vector3();
    this.prevX = 0;
    this.owner = null;
    this.lastThrower = null;
    this.lastTeam = null;
    this.noCatchUntil = 0;
  }

  reset(pos = new THREE.Vector3(0, 10, 0), vel = new THREE.Vector3()) {
    this.owner = null;
    this.pos.copy(pos);
    this.vel.copy(vel);
    this.prevX = pos.x;
    this.lastThrower = null;
    this.lastTeam = null;
  }

  update(dt) {
    if (this.owner) {
      const f = this.owner.forward();
      this.pos.copy(this.owner.pos).addScaledVector(f, 1.4);
      this.pos.y += 0.1;
      this.vel.set(0, 0, 0);
    } else {
      this.vel.y -= GRAVITY * dt;
      this.vel.multiplyScalar(1 - 0.12 * dt);
      this.prevX = this.pos.x;
      this.pos.addScaledVector(this.vel, dt);
      if (this.pos.y < 0.8) {
        this.pos.y = 0.8;
        this.vel.y = -this.vel.y * 0.45;
        this.vel.x *= 0.7;
        this.vel.z *= 0.7;
      }
    }
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.x += dt * 4;
  }
}

export class Bludger {
  constructor(scene, pos) {
    this.mesh = buildBludger();
    scene.add(this.mesh);
    this.pos = pos.clone();
    this.vel = new THREE.Vector3(0, 0, 0);
    this.target = null;
    this.retarget = 0;
    this.cooldown = 0;     // после удара не бьёт сразу же
    this.batTimer = 0;     // время, в течение которого бладжер несётся после удара
    this.lastBatBy = null;
    this.cruise = 14;
    this.active = true;
  }

  update(dt, athletes) {
    if (!this.active) { this.mesh.visible = false; return; }
    this.mesh.visible = true;
    this.cooldown -= dt;
    this.retarget -= dt;
    if (this.batTimer > 0) {
      this.batTimer -= dt;
    } else if (this.retarget <= 0 || !this.target || this.target.stun > 0) {
      this.retarget = 3 + Math.random() * 2;
      this.target = this.nearestTarget(athletes);
    }
    if (this.batTimer <= 0 && this.target) {
      const d = new THREE.Vector3().subVectors(this.target.pos, this.pos);
      const dist = d.length();
      const desired = d.multiplyScalar(this.cruise / Math.max(dist, 0.001));
      this.vel.lerp(desired, Math.min(1, dt * 1.1));
    }
    this.pos.addScaledVector(this.vel, dt);
    // Отскок от границ арены
    if (Math.abs(this.pos.x) > FIELD.boundsX) { this.pos.x = Math.sign(this.pos.x) * FIELD.boundsX; this.vel.x *= -1; }
    if (Math.abs(this.pos.z) > FIELD.boundsZ) { this.pos.z = Math.sign(this.pos.z) * FIELD.boundsZ; this.vel.z *= -1; }
    this.pos.y = THREE.MathUtils.clamp(this.pos.y, 1.5, FIELD.maxAltitude);
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y += dt * 3;
  }

  nearestTarget(athletes) {
    let best = null, bd = Infinity;
    for (const a of athletes) {
      if (a.stun > 0) continue;
      const d = a.pos.distanceToSquared(this.pos);
      if (d < bd) { bd = d; best = a; }
    }
    return best;
  }

  bat(dir, speed, by) {
    this.vel.copy(dir).multiplyScalar(speed);
    this.batTimer = 1.4;
    this.lastBatBy = by;
  }
}

export class Snitch {
  constructor(scene, pos) {
    this.mesh = buildSnitch();
    scene.add(this.mesh);
    this.pos = pos.clone();
    this.vel = new THREE.Vector3();
    this.target = pos.clone();
    this.wanderTimer = 0;
    this.active = false;
    this.t = 0;
  }

  update(dt, seekers) {
    this.t += dt;
    this.mesh.visible = this.active;
    if (!this.active) return;
    // Убегает от ближайшего ловца, иначе — хаотично летает
    let threat = null, td = 22 * 22;
    for (const s of seekers) {
      const d = s.pos.distanceToSquared(this.pos);
      if (d < td) { td = d; threat = s; }
    }
    this.wanderTimer -= dt;
    if (threat) {
      const away = new THREE.Vector3().subVectors(this.pos, threat.pos).normalize().multiplyScalar(20);
      this.target.copy(this.pos).add(away);
      this.wanderTimer = 0.6;
    } else if (this.wanderTimer <= 0) {
      this.wanderTimer = 2 + Math.random() * 2;
      this.target.set(
        (Math.random() - 0.5) * 200,
        6 + Math.random() * 26,
        (Math.random() - 0.5) * 100,
      );
    }
    const d = new THREE.Vector3().subVectors(this.target, this.pos);
    const dist = d.length();
    const speed = threat ? 26 : 16;
    const desired = dist > 0.1 ? d.multiplyScalar(Math.min(speed, dist * 1.5) / dist) : new THREE.Vector3();
    this.vel.lerp(desired, Math.min(1, dt * 2));
    this.pos.addScaledVector(this.vel, dt);
    this.pos.x = THREE.MathUtils.clamp(this.pos.x, -FIELD.boundsX + 5, FIELD.boundsX - 5);
    this.pos.z = THREE.MathUtils.clamp(this.pos.z, -FIELD.boundsZ + 5, FIELD.boundsZ - 5);
    this.pos.y = THREE.MathUtils.clamp(this.pos.y, 3, FIELD.maxAltitude - 4);
    this.mesh.position.copy(this.pos);
    this.mesh.position.y += Math.sin(this.t * 4) * 0.3;
    const flap = Math.sin(this.t * 30) * 0.8;
    this.mesh.userData.wings.forEach((w, i) => { w.rotation.z = flap * (i ? 1 : -1); });
  }
}

export { FORMATION };
