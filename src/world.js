// Построение 3D-мира: стадион, трибуны, обручи, модели игроков и мячей.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { FIELD, HOOP_LAYOUT, HOOP_RADIUS, TEAMS } from './data.js';

const mat = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.05, ...opts });

export function createRenderer(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);
  return renderer;
}

export function buildArena(scene, renderer) {
  scene.fog = new THREE.Fog(0xbfe3f7, 260, 700);

  // Небо: градиентный купол
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(950, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        top: { value: new THREE.Color(0x2c6fcf) },
        horizon: { value: new THREE.Color(0xcfeaff) },
        bottom: { value: new THREE.Color(0xa9c99a) },
      },
      vertexShader: 'varying vec3 vPos; void main(){ vPos = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; varying vec3 vPos; void main(){ float h = vPos.y; vec3 c = h > 0.0 ? mix(horizon, top, pow(h, 0.6)) : mix(horizon, bottom, min(1.0, -h * 4.0)); gl_FragColor = vec4(c, 1.0); }',
    }),
  );
  scene.add(sky);

  // Отражения окружения (PBR-материалы выглядят объёмнее)
  if (renderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.45;
  }

  // Освещение: солнце + небо
  const hemi = new THREE.HemisphereLight(0xdff3ff, 0x3d6b2a, 0.6);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d0, 2.0);
  sun.position.set(90, 160, 60);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.5;
  Object.assign(sun.shadow.camera, { left: -200, right: 200, top: 150, bottom: -150, near: 10, far: 450 });
  scene.add(sun);

  // Земля вокруг стадиона
  const ground = new THREE.Mesh(new THREE.CircleGeometry(900, 64), mat(0x4f8a35));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Поле для квиддича (овал с полосами)
  const pitchGeo = new THREE.PlaneGeometry(FIELD.boundsX * 2, FIELD.boundsZ * 2, 1, 1);
  const pitchCanvas = document.createElement('canvas');
  pitchCanvas.width = 512; pitchCanvas.height = 256;
  const ctx = pitchCanvas.getContext('2d');
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 ? '#3f7f2c' : '#4a9234';
    ctx.fillRect((i * 512) / 16, 0, 512 / 16, 256);
  }
  // Шум травы: мелкие травинки разного оттенка
  for (let i = 0; i < 9000; i++) {
    const g = 90 + Math.floor(Math.random() * 70);
    ctx.fillStyle = `rgba(${40 + Math.random() * 30 | 0},${g},${30 + Math.random() * 20 | 0},0.5)`;
    ctx.fillRect(Math.random() * 512, Math.random() * 256, 1 + Math.random() * 2, 2 + Math.random() * 3);
  }
  const pitchTex = new THREE.CanvasTexture(pitchCanvas);
  pitchTex.colorSpace = THREE.SRGBColorSpace;
  pitchTex.anisotropy = 8;
  const pitch = new THREE.Mesh(pitchGeo, new THREE.MeshStandardMaterial({ map: pitchTex, roughness: 0.9 }));
  pitch.rotation.x = -Math.PI / 2;
  pitch.position.y = 0.02;
  pitch.receiveShadow = true;
  scene.add(pitch);

  // Разметка: центральный круг и линии
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const centerRing = new THREE.Mesh(new THREE.RingGeometry(20, 20.6, 64), lineMat);
  centerRing.rotation.x = -Math.PI / 2;
  centerRing.position.y = 0.05;
  scene.add(centerRing);
  const midLine = new THREE.Mesh(new THREE.PlaneGeometry(0.6, FIELD.boundsZ * 2), lineMat);
  midLine.rotation.x = -Math.PI / 2;
  midLine.position.y = 0.05;
  scene.add(midLine);

  // Границы игрового поля (невидимый барьер, видимый как ограждение)
  const railMat = mat(0xd3a625, { metalness: 0.6, roughness: 0.4 });
  const railGeoX = new THREE.BoxGeometry(FIELD.boundsX * 2, 0.5, 0.5);
  const railGeoZ = new THREE.BoxGeometry(0.5, 0.5, FIELD.boundsZ * 2);
  for (const z of [-FIELD.boundsZ, FIELD.boundsZ]) {
    const r = new THREE.Mesh(railGeoX, railMat); r.position.set(0, 0.3, z); scene.add(r);
  }
  for (const x of [-FIELD.boundsX, FIELD.boundsX]) {
    const r = new THREE.Mesh(railGeoZ, railMat); r.position.set(x, 0.3, 0); scene.add(r);
  }

  // Трибуны вдоль длинных сторон
  const standMat = mat(0x6b5a48);
  const crowdColors = [0xc0392b, 0x2980b9, 0x27ae60, 0xf1c40f, 0x8e44ad, 0xecf0f1, 0x7f0909, 0x1a472a];
  const crowdSeats = [];
  for (const side of [-1, 1]) {
    for (let tier = 0; tier < 6; tier++) {
      const stand = new THREE.Mesh(new THREE.BoxGeometry(300, 3, 8), standMat);
      stand.position.set(0, 3 + tier * 3, side * (FIELD.boundsZ + 10 + tier * 7));
      stand.castShadow = stand.receiveShadow = true;
      scene.add(stand);
      for (let i = 0; i < 90; i++) {
        crowdSeats.push({
          x: (Math.random() - 0.5) * 290,
          y: 4.8 + tier * 3,
          z: side * (FIELD.boundsZ + 10 + tier * 7) + (Math.random() - 0.5) * 6,
        });
      }
    }
  }
  // Трибуны за воротами
  for (const side of [-1, 1]) {
    for (let tier = 0; tier < 4; tier++) {
      const stand = new THREE.Mesh(new THREE.BoxGeometry(8, 3, 150), standMat);
      stand.position.set(side * (FIELD.boundsX + 10 + tier * 7), 3 + tier * 3, 0);
      stand.castShadow = stand.receiveShadow = true;
      scene.add(stand);
      for (let i = 0; i < 60; i++) {
        crowdSeats.push({
          x: side * (FIELD.boundsX + 10 + tier * 7) + (Math.random() - 0.5) * 6,
          y: 4.8 + tier * 3,
          z: (Math.random() - 0.5) * 140,
        });
      }
    }
  }
  // Зрители — цветные головы (InstancedMesh)
  const headGeo = new THREE.SphereGeometry(0.7, 8, 6);
  const crowd = new THREE.InstancedMesh(headGeo, new THREE.MeshStandardMaterial({ roughness: 0.9 }), crowdSeats.length);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  crowdSeats.forEach((s, i) => {
    dummy.position.set(s.x, s.y, s.z);
    dummy.updateMatrix();
    crowd.setMatrixAt(i, dummy.matrix);
    crowd.setColorAt(i, color.setHex(crowdColors[i % crowdColors.length]));
  });
  scene.add(crowd);

  // Башни по углам и вдали — замок Хогвартс
  const stone = mat(0x8c8377);
  const roofMat = mat(0x3b3b5c);
  const towers = [
    [-FIELD.boundsX - 4, -FIELD.boundsZ - 4], [FIELD.boundsX + 4, -FIELD.boundsZ - 4],
    [-FIELD.boundsX - 4, FIELD.boundsZ + 4], [FIELD.boundsX + 4, FIELD.boundsZ + 4],
  ];
  for (const [x, z] of towers) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(4, 5, 34, 12), stone);
    t.position.set(x, 17, z); t.castShadow = true; scene.add(t);
    const r = new THREE.Mesh(new THREE.ConeGeometry(5.5, 11, 12), roofMat);
    r.position.set(x, 39.5, z); scene.add(r);
  }
  const castle = new THREE.Group();
  const castleBody = new THREE.Mesh(new THREE.BoxGeometry(90, 60, 40), stone);
  castleBody.position.y = 30; castle.add(castleBody);
  for (const [dx, h] of [[-36, 90], [-10, 110], [18, 130], [40, 85]]) {
    const tw = new THREE.Mesh(new THREE.CylinderGeometry(6, 7, h, 10), stone);
    tw.position.set(dx, h / 2, -4); castle.add(tw);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(7.5, 22, 10), roofMat);
    cone.position.set(dx, h + 11, -4); castle.add(cone);
  }
  castle.position.set(0, 0, -330);
  scene.add(castle);

  // Облака
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
  for (let i = 0; i < 18; i++) {
    const c = new THREE.Group();
    for (let j = 0; j < 4; j++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(6 + Math.random() * 5, 8, 6), cloudMat);
      s.position.set(j * 7 - 10, Math.random() * 3, Math.random() * 4);
      c.add(s);
    }
    c.position.set((Math.random() - 0.5) * 700, 110 + Math.random() * 60, (Math.random() - 0.5) * 700);
    scene.add(c);
  }

  // Обручи (ворота)
  const hoops = [];
  for (const team of Object.values(TEAMS)) {
    // Обручи защищает team, стоят на x = team.goalX
    const hoopGroup = new THREE.Group();
    const pillarMat = mat(0x6e6e6e, { metalness: 0.5 });
    for (const h of HOOP_LAYOUT) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, h.y, 8), pillarMat);
      pillar.position.set(team.goalX, h.y / 2, h.z);
      pillar.castShadow = true;
      hoopGroup.add(pillar);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(HOOP_RADIUS, 0.35, 12, 32),
        mat(team.secondary, { metalness: 0.7, roughness: 0.3, emissive: team.primary, emissiveIntensity: 0.2 }),
      );
      ring.rotation.y = Math.PI / 2;
      ring.position.set(team.goalX, h.y, h.z);
      ring.castShadow = true;
      hoopGroup.add(ring);
    }
    scene.add(hoopGroup);
    hoops.push(...HOOP_LAYOUT.map(h => ({ x: team.goalX, y: h.y, z: h.z, owner: team.id })));
  }
  return { hoops };
}

// Линия (ручка, рука) между двумя точками
function limb(p1, p2, radius, material) {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.85, len, 8), material);
  m.position.copy(p1).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  m.castShadow = true;
  return m;
}

// Модель игрока на метле (локальная ось +X — направление полёта)
export function buildPlayerMesh(data, teamId) {
  const team = TEAMS[teamId];
  const g = new THREE.Group();
  const robe = mat(team.primary, { roughness: 0.85 });
  const trim = mat(team.secondary, { metalness: 0.5, roughness: 0.35 });
  const skin = mat(team.skin, { roughness: 0.6 });
  const hairM = mat(data.hair, { roughness: 0.55 });
  const wood = mat(0x7a4f2a, { roughness: 0.8 });
  const straw = mat(0xcaa86a, { roughness: 1 });
  const eye = mat(0x1a1a1a, { roughness: 0.3 });

  // Мантия: токарное тело с расширяющимся подолом
  const robeProfile = [
    new THREE.Vector2(0.0, 1.5), new THREE.Vector2(0.26, 1.5), new THREE.Vector2(0.33, 1.15),
    new THREE.Vector2(0.36, 0.75), new THREE.Vector2(0.46, 0.2), new THREE.Vector2(0.56, -0.3),
    new THREE.Vector2(0.0, -0.3),
  ];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(robeProfile, 24), robe);
  torso.castShadow = true;
  g.add(torso);

  // Пояс и воротник
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.035, 8, 28), trim);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.72;
  g.add(belt);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.05, 8, 20), trim);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.5;
  g.add(collar);

  // Голова: лицо с глазами (смотрят в сторону полёта, +X)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 20, 16), skin);
  head.position.set(0.02, 1.78, 0);
  head.castShadow = true;
  g.add(head);
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), eye);
    e.position.set(0.22, 1.82, s * 0.09);
    g.add(e);
  }
  // Волосы: купол и пряди сзади
  const hairTop = new THREE.Mesh(new THREE.SphereGeometry(0.29, 20, 14, 0, Math.PI * 2, 0, Math.PI / 1.75), hairM);
  hairTop.position.set(0.0, 1.84, 0);
  hairTop.rotation.x = -0.15;
  g.add(hairTop);
  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), hairM);
  hairBack.scale.set(1.1, 1.0, 1.1);
  hairBack.position.set(-0.12, 1.7, 0);
  g.add(hairBack);

  // Руки от плеч к рукояти метлы
  const shoulderMat = robe;
  for (const s of [-1, 1]) {
    const shoulder = new THREE.Vector3(0.05, 1.3, s * 0.36);
    const hand = new THREE.Vector3(0.62, -0.45, s * 0.12);
    g.add(limb(shoulder, hand, 0.075, shoulderMat));
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), skin);
    h.position.copy(hand);
    g.add(h);
  }

  // Метла: рукоять, вязка и пучок прутьев сзади
  const broom = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 3.6, 8), wood);
  handle.rotation.z = Math.PI / 2;
  handle.position.x = -0.4;
  handle.castShadow = true;
  broom.add(handle);
  const binding = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 8, 16), trim);
  binding.rotation.y = Math.PI / 2;
  binding.position.x = -2.1;
  broom.add(binding);
  const bristles = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.015, 1.5, 5), straw);
    twig.rotation.z = Math.PI / 2;
    twig.rotation.y = 0;
    twig.position.set(-2.95, Math.sin(a) * 0.14, Math.cos(a) * 0.14);
    twig.rotation.x = Math.atan2(Math.cos(a) * 0.14, 0.5) * 0.9;
    bristles.add(twig);
  }
  broom.add(bristles);
  broom.position.set(0, -0.5, 0);
  g.add(broom);

  // Шарф команды, развевается на ветру
  const scarf = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 0.2), trim);
  scarf.geometry.translate(-0.65, 0, 0);
  scarf.position.set(-0.1, 1.45, 0);
  g.add(scarf);

  g.userData.broom = broom;
  g.userData.head = head;
  g.userData.scarf = scarf;
  return g;
}

// След из искр позади летящего игрока
export function createTrail(scene, color) {
  const N = 220;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 3);
  const life = new Float32Array(N);
  const vel = new Float32Array(N * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat2 = new THREE.PointsMaterial({ color, size: 0.22, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending });
  const points = new THREE.Points(geo, mat2);
  points.frustumCulled = false;
  scene.add(points);
  let idx = 0;
  return {
    update(dt, origin, dir, speedFactor) {
      // Испускаем новые частицы пропорционально скорости
      const emit = Math.floor(speedFactor * 260 * dt) + (speedFactor > 0.2 ? 1 : 0);
      for (let i = 0; i < emit; i++) {
        const k = idx; idx = (idx + 1) % N;
        pos[k * 3] = origin.x - dir.x * 2.8 + (Math.random() - 0.5) * 0.6;
        pos[k * 3 + 1] = origin.y + (Math.random() - 0.5) * 0.6;
        pos[k * 3 + 2] = origin.z - dir.z * 2.8 + (Math.random() - 0.5) * 0.6;
        vel[k * 3] = (Math.random() - 0.5) * 0.4;
        vel[k * 3 + 1] = Math.random() * 0.3;
        vel[k * 3 + 2] = (Math.random() - 0.5) * 0.4;
        life[k] = 0.5 + Math.random() * 0.4;
      }
      for (let k = 0; k < N; k++) {
        if (life[k] <= 0) { pos[k * 3 + 1] = -999; continue; }
        life[k] -= dt;
        pos[k * 3] += vel[k * 3] * dt;
        pos[k * 3 + 1] += vel[k * 3 + 1] * dt;
        pos[k * 3 + 2] += vel[k * 3 + 2] * dt;
      }
      geo.attributes.position.needsUpdate = true;
      mat2.opacity = 0.4 + 0.4 * speedFactor;
    },
  };
}

export function buildQuaffle() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.7, 24, 16), new THREE.MeshStandardMaterial({ color: 0xb3261e, roughness: 0.25, metalness: 0.1, emissive: 0x400000, emissiveIntensity: 0.4 }));
  m.castShadow = true;
  return m;
}

export function buildBludger() {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.9, 16, 12), new THREE.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 0.5, metalness: 0.3 }));
  core.castShadow = true;
  g.add(core);
  const spikeMat = new THREE.MeshStandardMaterial({ color: 0x555555, metalness: 0.6, roughness: 0.4 });
  for (let i = 0; i < 10; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.7, 6), spikeMat);
    const v = new THREE.Vector3().randomDirection();
    spike.position.copy(v).multiplyScalar(0.95);
    spike.lookAt(v.clone().multiplyScalar(3));
    spike.rotateX(Math.PI / 2);
    g.add(spike);
  }
  return g;
}

export function buildSnitch() {
  const g = new THREE.Group();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 12), new THREE.MeshStandardMaterial({ color: 0xffd45a, metalness: 0.9, roughness: 0.2, emissive: 0x665000, emissiveIntensity: 0.4 }));
  g.add(ball);
  const wingMat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, side: THREE.DoubleSide });
  const wings = [];
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.5), wingMat);
    w.position.set(0, 0.2, s * 0.35);
    g.add(w);
    wings.push(w);
  }
  g.userData.wings = wings;
  return g;
}

export function buildCheckpoint(color = 0x44e0ff) {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(3, 0.18, 8, 32),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 }),
  );
  ring.rotation.y = Math.PI / 2;
  return ring;
}
