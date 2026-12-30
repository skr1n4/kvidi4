// Построение 3D-мира: стадион, трибуны, обручи, модели игроков и мячей.
import * as THREE from 'three';
import { FIELD, HOOP_LAYOUT, HOOP_RADIUS, TEAMS } from './data.js';

const mat = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.05, ...opts });

export function createRenderer(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  container.appendChild(renderer.domElement);
  return renderer;
}

export function buildArena(scene) {
  scene.background = new THREE.Color(0x9fd3f2);
  scene.fog = new THREE.Fog(0x9fd3f2, 260, 620);

  // Освещение: солнце + небо
  const hemi = new THREE.HemisphereLight(0xdff3ff, 0x3d6b2a, 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d0, 1.6);
  sun.position.set(90, 160, 60);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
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
  const pitchTex = new THREE.CanvasTexture(pitchCanvas);
  pitchTex.colorSpace = THREE.SRGBColorSpace;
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

// Модель игрока на метле (локальная ось +X — направление полёта)
export function buildPlayerMesh(data, teamId) {
  const team = TEAMS[teamId];
  const g = new THREE.Group();
  const robe = mat(team.primary);
  const trim = mat(team.secondary, { metalness: 0.4 });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.55, 1.3, 12), robe);
  body.castShadow = true;
  body.position.y = 0.4;
  g.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 12), mat(team.skin));
  head.position.y = 1.4;
  head.castShadow = true;
  g.add(head);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.33, 14, 10, 0, Math.PI * 2, 0, Math.PI / 1.8), mat(data.hair));
  hair.position.y = 1.45;
  g.add(hair);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.05, 6, 16), trim);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.0;
  g.add(collar);

  // Руки, вытянутые к метле
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.0, 6), robe);
    arm.position.set(0.25, 0.7, s * 0.45);
    arm.rotation.x = s * 0.5;
    arm.rotation.z = -0.9;
    arm.castShadow = true;
    g.add(arm);
  }

  // Метла: древко вдоль +X, пучок веток сзади
  const broomGroup = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.2, 6), mat(0x6b4423));
  handle.rotation.z = Math.PI / 2;
  broomGroup.add(handle);
  const bristles = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.1, 8), mat(0xc9a86a));
  bristles.rotation.z = -Math.PI / 2;
  bristles.position.x = -1.9;
  broomGroup.add(bristles);
  broomGroup.position.set(-0.1, -0.2, 0);
  broomGroup.rotation.x = 0;
  g.add(broomGroup);

  // Шарф команды
  const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.25, 0.9), trim);
  scarf.position.set(-0.45, 0.8, 0);
  g.add(scarf);

  g.userData.broom = broomGroup;
  g.userData.head = head;
  return g;
}

export function buildQuaffle() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.7, 16, 12), new THREE.MeshStandardMaterial({ color: 0xb3261e, roughness: 0.35, metalness: 0.1 }));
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
