import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BUILDING_ARCHETYPES, getBuildingSlotCoordinate } from '../data/defaults';
import type { BuildingConfig, GameConfig, GamePhase, PlayerState } from '../types/aes';

export interface WorldCallbacks {
  onNearbyBuilding: (building: BuildingConfig | null) => void;
  onNearDock: (near: boolean) => void;
  onLocalMove: (pos: {
    x: number;
    y: number;
    z: number;
    ry: number;
    moving: boolean;
    jumping: boolean;
    sprinting: boolean;
  }) => void;
}

export interface JoystickInput {
  x: number; // -1..1
  y: number; // -1..1 (positive = forward)
}

interface TrafficCar {
  mesh: THREE.Group;
  axis: 'x' | 'z';
  dir: 1 | -1;
  speed: number;
  limit: number;
}

interface DroneActor {
  mesh: THREE.Group;
  cx: number;
  cz: number;
  radius: number;
  height: number;
  speed: number;
  phase: number;
}

interface RemoteAvatarEntry {
  group: THREE.Group;
  parts: AvatarParts;
  targetPos: THREE.Vector3;
  targetRy: number;
  lastStyleKey: string;
  labelCanvas: HTMLCanvasElement;
  labelTex: THREE.CanvasTexture;
  lastLabelText: string;
}

interface AvatarParts {
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  bodyGroup: THREE.Group;
  acc: Record<string, THREE.Object3D>;
}

const _tmpVec = new THREE.Vector3();
const _tmpTarget = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function makeAsphaltTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2b3441';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 36 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${v},${v + 4},${v + 10})`;
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  tex.anisotropy = maxAniso;
  return tex;
}

function makeWindowTexture(accentHex: string, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.25;
  ctx.fillRect(0, 0, 256, 256);
  ctx.globalAlpha = 1;
  const cols = 6;
  const rows = 8;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const lit = Math.random() > 0.35;
      const gx = 10 + col * 40;
      const gy = 8 + r * 30;
      ctx.fillStyle = lit ? (Math.random() > 0.65 ? '#fef08a' : '#bae6fd') : '#0f172a';
      ctx.fillRect(gx, gy, 28, 18);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(gx, gy, 28, 4);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeSignTexture(code: string, title: string, accentHex: string, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 140;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 140);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 512, 16);
  ctx.fillRect(0, 124, 512, 16);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 38px Plus Jakarta Sans, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const shortTitle = title.length > 26 ? `${title.slice(0, 24)}…` : title;
  ctx.fillText(code, 256, 46);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 24px Plus Jakarta Sans, system-ui, sans-serif';
  ctx.fillText(shortTitle, 256, 92);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function drawNameBadge(canvas: HTMLCanvasElement, name: string, subtitle?: string, emoji?: string): void {
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const label = emoji ? `${emoji} ${name}` : name;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(12, 16, canvas.width - 24, subtitle ? 86 : 64, 18);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 28px Plus Jakarta Sans, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.slice(0, 20), canvas.width / 2, subtitle ? 44 : 48);
  if (subtitle) {
    ctx.fillStyle = '#fcd34d';
    ctx.font = '600 20px Plus Jakarta Sans, system-ui, sans-serif';
    ctx.fillText(subtitle, canvas.width / 2, 78);
  }
}

function buildRobotAvatar(colorHex: string): { group: THREE.Group; parts: AvatarParts } {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const primaryMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.35,
    metalness: 0.35,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.4,
    metalness: 0.15,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.25,
    metalness: 0.7,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.9,
    roughness: 0.15,
    metalness: 0.8,
  });

  // Legs
  const legGeo = new THREE.BoxGeometry(0.42, 1.05, 0.46);
  const footGeo = new THREE.BoxGeometry(0.48, 0.22, 0.66);
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.32, 1.05, 0);
  const lLegMesh = new THREE.Mesh(legGeo, whiteMat);
  lLegMesh.position.y = -0.5;
  lLegMesh.castShadow = true;
  const lFoot = new THREE.Mesh(footGeo, darkMat);
  lFoot.position.set(0, -1.0, 0.1);
  leftLeg.add(lLegMesh, lFoot);
  bodyGroup.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.32, 1.05, 0);
  const rLegMesh = new THREE.Mesh(legGeo, whiteMat);
  rLegMesh.position.y = -0.5;
  rLegMesh.castShadow = true;
  const rFoot = new THREE.Mesh(footGeo, darkMat);
  rFoot.position.set(0, -1.0, 0.1);
  rightLeg.add(rLegMesh, rFoot);
  bodyGroup.add(rightLeg);

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.25, 0.76), primaryMat);
  torso.position.y = 1.72;
  torso.castShadow = true;
  bodyGroup.add(torso);

  const chestPanel = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 0.08), whiteMat);
  chestPanel.position.set(0, 1.85, 0.4);
  bodyGroup.add(chestPanel);

  const coreLight = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 0.06, 16),
    visorMat,
  );
  coreLight.rotation.x = Math.PI / 2;
  coreLight.position.set(0, 1.85, 0.44);
  bodyGroup.add(coreLight);

  // Arms
  const armGeo = new THREE.BoxGeometry(0.34, 0.95, 0.34);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.78, 2.18, 0);
  const lArmMesh = new THREE.Mesh(armGeo, whiteMat);
  lArmMesh.position.y = -0.4;
  lArmMesh.castShadow = true;
  leftArm.add(lArmMesh);
  bodyGroup.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.78, 2.18, 0);
  const rArmMesh = new THREE.Mesh(armGeo, whiteMat);
  rArmMesh.position.y = -0.4;
  rArmMesh.castShadow = true;
  rightArm.add(rArmMesh);
  bodyGroup.add(rightArm);

  // Head
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.78, 0.8), whiteMat);
  head.position.y = 2.8;
  head.castShadow = true;
  bodyGroup.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.34, 0.1), visorMat);
  visor.position.set(0, 2.82, 0.4);
  bodyGroup.add(visor);

  const antennaStem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.35, 8), darkMat);
  antennaStem.position.set(0, 3.32, 0);
  bodyGroup.add(antennaStem);
  const antennaTip = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 0.7 }),
  );
  antennaTip.position.set(0, 3.52, 0);
  bodyGroup.add(antennaTip);

  // Accessories
  const acc: Record<string, THREE.Object3D> = {};

  // Baseball cap
  const cap = new THREE.Group();
  const capCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.54, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.7 }),
  );
  capCrown.position.y = 3.16;
  const capBrim = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.08, 0.48),
    new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.7 }),
  );
  capBrim.position.set(0, 3.16, 0.46);
  cap.add(capCrown, capBrim);
  cap.visible = false;
  bodyGroup.add(cap);
  acc.hat_cap = cap;

  // Magic hat
  const magic = new THREE.Group();
  const mBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.08, 18), darkMat);
  mBrim.position.y = 3.2;
  const mTop = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.72, 18), darkMat);
  mTop.position.y = 3.58;
  const mBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.465, 0.47, 0.12, 18),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.4 }),
  );
  mBand.position.y = 3.3;
  magic.add(mBrim, mTop, mBand);
  magic.visible = false;
  bodyGroup.add(magic);
  acc.hat_magic = magic;

  // Crown
  const crown = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.9, roughness: 0.18 });
  const cBase = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.42, 0.22, 16), goldMat);
  cBase.position.y = 3.28;
  crown.add(cBase);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 6), goldMat);
    spike.position.set(Math.cos(a) * 0.36, 3.48, Math.sin(a) * 0.36);
    crown.add(spike);
  }
  crown.visible = false;
  bodyGroup.add(crown);
  acc.crown = crown;

  // Sunglasses
  const glasses = new THREE.Group();
  const gMat = new THREE.MeshStandardMaterial({ color: 0x020617, metalness: 0.85, roughness: 0.1 });
  const lLens = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.08), gMat);
  lLens.position.set(-0.2, 2.84, 0.47);
  const rLens = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.08), gMat);
  rLens.position.set(0.2, 2.84, 0.47);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.08), gMat);
  bridge.position.set(0, 2.85, 0.47);
  glasses.add(lLens, rLens, bridge);
  glasses.visible = false;
  bodyGroup.add(glasses);
  acc.glasses = glasses;

  // Bowtie
  const bowtie = new THREE.Group();
  const bowMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.55 });
  const bL = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.28, 4), bowMat);
  bL.rotation.z = -Math.PI / 2;
  bL.position.set(-0.14, 2.34, 0.45);
  const bR = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.28, 4), bowMat);
  bR.rotation.z = Math.PI / 2;
  bR.position.set(0.14, 2.34, 0.45);
  bowtie.add(bL, bR);
  bowtie.visible = false;
  bodyGroup.add(bowtie);
  acc.bowtie = bowtie;

  // Cape
  const cape = new THREE.Mesh(
    new THREE.BoxGeometry(1.12, 1.55, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.75 }),
  );
  cape.position.set(0, 1.52, -0.48);
  cape.rotation.x = 0.18;
  cape.visible = false;
  bodyGroup.add(cape);
  acc.cape = cape;

  // Backpack
  const backpack = new THREE.Group();
  const packMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.65 });
  const packMain = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.92, 0.42), packMat);
  packMain.position.set(0, 1.82, -0.58);
  const packPocket = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.42, 0.16),
    new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.7 }),
  );
  packPocket.position.set(0, 1.62, -0.82);
  backpack.add(packMain, packPocket);
  backpack.visible = false;
  bodyGroup.add(backpack);
  acc.backpack = backpack;

  // Watch
  const watch = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.14, 0.4),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.6 }),
  );
  watch.position.set(0, -0.7, 0);
  watch.visible = false;
  rightArm.add(watch);
  acc.watch = watch;

  // Jacket
  const jacket = new THREE.Mesh(
    new THREE.BoxGeometry(1.26, 1.1, 0.84),
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.55 }),
  );
  jacket.position.set(0, 1.72, 0);
  jacket.visible = false;
  bodyGroup.add(jacket);
  acc.jacket = jacket;

  // Car
  const car = new THREE.Group();
  const carBody = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 0.72, 4.3),
    new THREE.MeshStandardMaterial({ color: 0xef4444, metalness: 0.5, roughness: 0.25 }),
  );
  carBody.position.y = 0.72;
  carBody.castShadow = true;
  const carCab = new THREE.Mesh(
    new THREE.BoxGeometry(2.05, 0.58, 1.8),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.7, roughness: 0.15 }),
  );
  carCab.position.set(0, 1.25, -0.2);
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.28, 16);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 });
  const wheelPositions: Array<[number, number, number]> = [
    [-1.2, 0.42, 1.3],
    [1.2, 0.42, 1.3],
    [-1.2, 0.42, -1.3],
    [1.2, 0.42, -1.3],
  ];
  wheelPositions.forEach(([x, y, z]) => {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(x, y, z);
    car.add(w);
  });
  const hlMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 1 });
  const hl1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.08), hlMat);
  hl1.position.set(-0.78, 0.76, 2.16);
  const hl2 = hl1.clone();
  hl2.position.x = 0.78;
  car.add(carBody, carCab, hl1, hl2);
  car.visible = false;
  group.add(car);
  acc.car = car;

  // Bus Wisata Kota
  const bus = new THREE.Group();
  const busBody = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 1.8, 7.2),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.35, roughness: 0.35 }),
  );
  busBody.position.y = 1.35;
  busBody.castShadow = true;
  const busStripe = new THREE.Mesh(
    new THREE.BoxGeometry(3.26, 0.32, 7.26),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 }),
  );
  busStripe.position.y = 1.1;
  const busGlass = new THREE.Mesh(
    new THREE.BoxGeometry(3.24, 0.72, 6.2),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.7, roughness: 0.15 }),
  );
  busGlass.position.set(0, 1.75, 0);
  const busRoof = new THREE.Mesh(
    new THREE.BoxGeometry(3.1, 0.16, 6.8),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }),
  );
  busRoof.position.y = 2.34;
  bus.add(busBody, busStripe, busGlass, busRoof);
  [
    [-1.6, 0.48, 2.2],
    [1.6, 0.48, 2.2],
    [-1.6, 0.48, -2.2],
    [1.6, 0.48, -2.2],
  ].forEach(([x, y, z]) => {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(x, y, z);
    bus.add(w);
  });
  bus.visible = false;
  group.add(bus);
  acc.bus = bus;

  // Ground contact shadow
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1.15, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  group.add(shadow);

  return {
    group,
    parts: { leftLeg, rightLeg, leftArm, rightArm, bodyGroup, acc },
  };
}

function applyEquipped(parts: AvatarParts, equipped: PlayerState['equipped']): void {
  const activeIds = new Set(Object.values(equipped || {}).filter(Boolean) as string[]);
  Object.entries(parts.acc).forEach(([id, obj]) => {
    obj.visible = activeIds.has(id);
  });
  const inVehicle = activeIds.has('car') || activeIds.has('bus');
  parts.bodyGroup.position.y = activeIds.has('bus') ? 1.5 : activeIds.has('car') ? 0.55 : 0;
  parts.bodyGroup.scale.setScalar(inVehicle ? 0.78 : 1);
}

function buildArchetypeBuilding(
  b: BuildingConfig,
  index: number,
  maxAniso: number,
): THREE.Group {
  const group = new THREE.Group();
  const coord = getBuildingSlotCoordinate(index);
  group.position.set(coord.x, 0, coord.z);
  // Face the central avenue (x = 0)
  group.rotation.y = coord.x < 0 ? Math.PI / 2 : -Math.PI / 2;

  const archetype = BUILDING_ARCHETYPES.find((a) => a.style === b.style) || BUILDING_ARCHETYPES[index % BUILDING_ARCHETYPES.length];
  const accentColor = b.color || archetype.color;
  const winTex = makeWindowTexture(accentColor, maxAniso);

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.65,
    metalness: 0.1,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    map: winTex,
    roughness: 0.25,
    metalness: 0.45,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.38,
    metalness: 0.25,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.5,
    metalness: 0.35,
  });

  // Base plaza plinth
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(26, 0.55, 22),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 }),
  );
  plinth.position.y = 0.275;
  plinth.receiveShadow = true;
  group.add(plinth);

  // Height & silhouette per archetype
  let h = 16;
  let w = 18;
  let d = 14;
  switch (b.style) {
    case 'twintower':
      h = 28; w = 7.5; d = 10;
      break;
    case 'office':
    case 'hotel':
    case 'bank':
      h = 24; w = 16; d = 12;
      break;
    case 'stadium':
      h = 10; w = 22; d = 18;
      break;
    case 'cafe':
    case 'supermarket':
    case 'firestation':
      h = 11; w = 18; d = 14;
      break;
    case 'spacelab':
      h = 14; w = 16; d = 14;
      break;
    default:
      h = 15 + (index % 4) * 3;
      break;
  }

  if (b.style === 'twintower') {
    const t1 = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), glassMat);
    t1.position.set(-5.5, h / 2 + 0.5, 0);
    t1.castShadow = true;
    const t2 = t1.clone();
    t2.position.x = 5.5;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(6, 2.2, 4), accentMat);
    bridge.position.set(0, h * 0.58, 0);
    const spire1 = new THREE.Mesh(new THREE.ConeGeometry(1.1, 7, 10), accentMat);
    spire1.position.set(-5.5, h + 4, 0);
    const spire2 = spire1.clone();
    spire2.position.x = 5.5;
    group.add(t1, t2, bridge, spire1, spire2);
  } else if (b.style === 'stadium') {
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(11, 10, h, 24), wallMat);
    bowl.position.y = h / 2 + 0.5;
    bowl.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(9.6, 1.3, 10, 28), accentMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = h + 0.5;
    group.add(bowl, rim);
  } else {
    const main = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      b.style === 'office' || b.style === 'hotel' || b.style === 'tvstation' || b.style === 'skyport'
        ? glassMat
        : wallMat,
    );
    main.position.y = h / 2 + 0.5;
    main.castShadow = true;
    main.receiveShadow = true;
    group.add(main);

    // Front glass fascia strip
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(w - 2.6, h - 4, 0.35), glassMat);
    fascia.position.set(0, h / 2 + 1.4, d / 2 + 0.12);
    group.add(fascia);

    // Accent cornice
    const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(w + 1, 1.1, d + 1), accentMat);
    roofTrim.position.y = h + 0.9;
    group.add(roofTrim);

    // Archetype-specific roof crown
    if (b.style === 'cityhall' || b.style === 'opera' || b.style === 'museum' || b.style === 'university') {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(4.8, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
        accentMat,
      );
      dome.position.y = h + 1.4;
      group.add(dome);
    } else if (b.style === 'hospital') {
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.2, 0.6), new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.4 }));
      crossV.position.set(0, h + 3.2, d / 2 - 1);
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.1, 0.6), crossV.material);
      crossH.position.set(0, h + 3.2, d / 2 - 1);
      group.add(crossV, crossH);
    } else if (b.style === 'spacelab') {
      const rocket = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.6, 8, 12), wallMat);
      rocket.position.set(0, h + 5.2, 0);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.1, 3, 12), accentMat);
      cone.position.set(0, h + 10.6, 0);
      group.add(rocket, cone);
    } else if (b.style === 'tvstation') {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.2, 11, 8), darkMat);
      tower.position.set(0, h + 6.5, 0);
      const dish = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.25, 8, 18), accentMat);
      dish.position.set(0, h + 9, 0);
      group.add(tower, dish);
    } else if (b.style === 'skyport') {
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(5.5, 5.5, 0.4, 24),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 }),
      );
      pad.position.y = h + 1.6;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(3.6, 4.2, 24),
        new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = h + 1.85;
      group.add(pad, ring);
    } else if (b.style === 'cafe') {
      const awning = new THREE.Mesh(new THREE.BoxGeometry(w - 1, 0.6, 4.2), accentMat);
      awning.position.set(0, 4.2, d / 2 + 1.8);
      awning.rotation.x = 0.25;
      group.add(awning);
    } else if (b.style === 'library') {
      for (let c = -3; c <= 3; c += 2) {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 6.5, 12), wallMat);
        pillar.position.set(c * 2.1, 3.6, d / 2 + 1.1);
        group.add(pillar);
      }
    }
  }

  // Entrance door & sign
  const door = new THREE.Mesh(new THREE.BoxGeometry(4.2, 4.1, 0.5), darkMat);
  door.position.set(0, 2.55, d / 2 + 0.3);
  group.add(door);

  const signTex = makeSignTexture(archetype.code, b.name, accentColor, maxAniso);
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(11.6, 3.1, 0.5),
    [
      darkMat,
      darkMat,
      darkMat,
      darkMat,
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.35 }),
      darkMat,
    ],
  );
  signBoard.position.set(0, 6.6, d / 2 + 1.4);
  group.add(signBoard);

  // Interactive ground ring in front of the building entrance
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.6, 3.35, 32),
    new THREE.MeshBasicMaterial({
      color: accentColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(0, 0.12, d / 2 + 6.5);
  group.add(ring);

  // Store world entrance center for proximity detection
  const entranceLocal = new THREE.Vector3(0, 0, d / 2 + 6.5);
  group.userData = { buildingId: b.id, entranceLocal, ring };
  return group;
}

function buildCityTree(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.42, 3.2, 8),
    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 }),
  );
  trunk.position.y = 1.6;
  trunk.castShadow = true;
  const crownMat = new THREE.MeshStandardMaterial({
    color: Math.random() > 0.5 ? 0x16a34a : 0x15803d,
    roughness: 0.82,
  });
  const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(2.1, 0), crownMat);
  c1.position.y = 4.2;
  c1.castShadow = true;
  const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5, 0), crownMat);
  c2.position.set(0.8, 5.2, 0.3);
  g.add(trunk, c1, c2);
  g.scale.setScalar(scale);
  return g;
}

function buildTrafficCar(colorHex: number): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.8, 4.4),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.3, metalness: 0.45 }),
  );
  body.position.y = 0.72;
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(1.85, 0.65, 2.1),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.7 }),
  );
  cabin.position.set(0, 1.35, -0.15);
  const wGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.25, 12);
  const wMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
  [
    [-1.1, 0.38, 1.25],
    [1.1, 0.38, 1.25],
    [-1.1, 0.38, -1.25],
    [1.1, 0.38, -1.25],
  ].forEach(([x, y, z]) => {
    const w = new THREE.Mesh(wGeo, wMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(x, y, z);
    g.add(w);
  });
  g.add(body, cabin);
  return g;
}

function buildVictoryIsland(): { group: THREE.Group; beam: THREE.Object3D } {
  const island = new THREE.Group();
  island.position.set(0, 0, 165);

  const sand = new THREE.Mesh(
    new THREE.CylinderGeometry(38, 45, 2.4, 32),
    new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.92 }),
  );
  sand.position.y = -0.2;
  island.add(sand);

  const grass = new THREE.Mesh(
    new THREE.CylinderGeometry(28, 34, 2.6, 28),
    new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.85 }),
  );
  grass.position.y = 1.6;
  island.add(grass);

  // Gazebo
  const gazebo = new THREE.Group();
  gazebo.position.set(-10, 2.9, 2);
  const gFloor = new THREE.Mesh(
    new THREE.CylinderGeometry(5, 5.2, 0.5, 8),
    new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 }),
  );
  gazebo.add(gFloor);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const p = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 4.6, 8),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 }),
    );
    p.position.set(Math.cos(a) * 4.2, 2.4, Math.sin(a) * 4.2);
    gazebo.add(p);
  }
  const gRoof = new THREE.Mesh(
    new THREE.ConeGeometry(5.9, 2.8, 8),
    new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.65 }),
  );
  gRoof.position.y = 6;
  gazebo.add(gRoof);
  island.add(gazebo);

  // Lighthouse (Mercusuar)
  const lh = new THREE.Group();
  lh.position.set(14, 2.9, -4);
  const lhTower = new THREE.Mesh(
    new THREE.CylinderGeometry(1.9, 3.1, 18, 16),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }),
  );
  lhTower.position.y = 9;
  const lhStripe = new THREE.Mesh(
    new THREE.CylinderGeometry(2.35, 2.65, 4, 16),
    new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.5 }),
  );
  lhStripe.position.y = 10;
  const lhTop = new THREE.Mesh(
    new THREE.CylinderGeometry(2.3, 2.1, 2.2, 16),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.9 }),
  );
  lhTop.position.y = 19;
  const lhCap = new THREE.Mesh(
    new THREE.ConeGeometry(2.6, 2.8, 16),
    new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.45 }),
  );
  lhCap.position.y = 21.4;
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(6, 40, 14, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }),
  );
  beam.rotation.z = -Math.PI / 2;
  beam.position.set(20, 19, 0);
  const beamPivot = new THREE.Group();
  beamPivot.add(beam);
  lh.add(lhTower, lhStripe, lhTop, lhCap, beamPivot);
  island.add(lh);

  // Victory Arch
  const archMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.7, roughness: 0.25 });
  const arch = new THREE.Mesh(new THREE.TorusGeometry(8.5, 0.9, 12, 32, Math.PI), archMat);
  arch.position.set(0, 2.9, -20);
  island.add(arch);

  // Campfire
  const fire = new THREE.Mesh(
    new THREE.ConeGeometry(1.1, 2.2, 8),
    new THREE.MeshBasicMaterial({ color: 0xf97316 }),
  );
  fire.position.set(0, 4.1, 8);
  island.add(fire);

  // Island palms/trees
  [
    [-20, 2.9, -12],
    [22, 2.9, 8],
    [-16, 2.9, 18],
    [12, 2.9, 18],
    [-2, 2.9, -6],
  ].forEach(([x, y, z]) => {
    const t = buildCityTree(1.2);
    t.position.set(x, y, z);
    island.add(t);
  });

  return { group: island, beam: beamPivot };
}

export class AesWorldEngine {
  private container: HTMLElement;
  private callbacks: WorldCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private maxAniso: number;
  private frameId = 0;
  private destroyed = false;
  private clock = new THREE.Clock();
  private elapsed = 0;

  private buildingsGroup = new THREE.Group();
  private buildingMeshes: Array<{ cfg: BuildingConfig; group: THREE.Group; worldEntrance: THREE.Vector3 }> = [];
  private trafficCars: TrafficCar[] = [];
  private drones: DroneActor[] = [];
  private boats: THREE.Group[] = [];
  private lighthouseBeam: THREE.Object3D | null = null;
  private oceanMesh!: THREE.Mesh;

  private localAvatar: { group: THREE.Group; parts: AvatarParts };
  private localStyleKey = '';
  private remoteAvatars = new Map<string, RemoteAvatarEntry>();

  private keys = new Set<string>();
  private joystick: JoystickInput = { x: 0, y: 0 };
  private camYawOffset = 0;
  private camPitchOffset = 0;
  private dragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private playerPos = new THREE.Vector3(0, 0, 22);
  private playerVelY = 0;
  private playerRy = Math.PI;
  private jumping = false;
  private walkPhase = 0;
  private lastSendAt = 0;
  private lastNearbyId: string | null = null;
  private lastNearDock = false;

  private mode: 'landing' | 'teacher' | 'student' = 'landing';
  private phase: GamePhase = 'waiting';
  private localBoatProgress = 0;
  private followPlayerId: string | null = null;
  private gameConfig: GameConfig | null = null;
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, callbacks: WorldCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.renderer.setSize(w, h);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0ea5e9);
    this.scene.fog = new THREE.FogExp2(0x7dd3fc, 0.0022);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(58, w / h, 0.5, 900);
    this.camera.position.set(0, 42, 74);

    // Studio warm/cool outdoor rig
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x334155, 0.9);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff7ed, 1.85);
    sun.position.set(85, 130, 75);
    if (!this.isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.left = -160;
      sun.shadow.camera.right = 160;
      sun.shadow.camera.top = 160;
      sun.shadow.camera.bottom = -220;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.02;
    }
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0x38bdf8, 0.5);
    rim.position.set(-70, 50, -90);
    this.scene.add(rim);

    this.buildStaticWorld();
    this.scene.add(this.buildingsGroup);

    this.localAvatar = buildRobotAvatar('#38bdf8');
    this.localAvatar.group.position.copy(this.playerPos);
    this.scene.add(this.localAvatar.group);

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.tick();
  }

  private buildStaticWorld(): void {
    // Extended ground city plateau
    const cityFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(520, 420),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.92 }),
    );
    cityFloor.rotation.x = -Math.PI / 2;
    cityFloor.position.set(0, -0.08, -145);
    cityFloor.receiveShadow = true;
    this.scene.add(cityFloor);

    // Grass outer park border
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.92 });
    const parkLeft = new THREE.Mesh(new THREE.PlaneGeometry(160, 420), grassMat);
    parkLeft.rotation.x = -Math.PI / 2;
    parkLeft.position.set(-220, -0.05, -145);
    const parkRight = parkLeft.clone();
    parkRight.position.x = 220;
    this.scene.add(parkLeft, parkRight);

    // Central avenue asphalt
    const asphaltTex = makeAsphaltTexture(this.maxAniso);
    const mainRoad = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 380),
      new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.88 }),
    );
    mainRoad.rotation.x = -Math.PI / 2;
    mainRoad.position.set(0, 0.02, -135);
    mainRoad.receiveShadow = true;
    this.scene.add(mainRoad);

    // Cross streets
    [-24, -84, -144, -204].forEach((z) => {
      const cross = new THREE.Mesh(
        new THREE.PlaneGeometry(340, 16),
        new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.88 }),
      );
      cross.rotation.x = -Math.PI / 2;
      cross.position.set(0, 0.025, z);
      this.scene.add(cross);
    });

    // Dashed yellow road centerline
    const dashMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    for (let z = 30; z > -310; z -= 10) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 4.5), dashMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(0, 0.04, z);
      this.scene.add(dash);
    }

    // Halte bus kota near spawn
    const halte = new THREE.Group();
    halte.position.set(-16, 0, 26);
    const hRoof = new THREE.Mesh(
      new THREE.BoxGeometry(6.5, 0.35, 3.2),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 }),
    );
    hRoof.position.y = 3.8;
    const hBack = new THREE.Mesh(
      new THREE.BoxGeometry(6.2, 3.5, 0.25),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }),
    );
    hBack.position.set(0, 1.9, -1.4);
    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.35, 0.8),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.6 }),
    );
    bench.position.set(0, 0.9, -0.7);
    halte.add(hRoof, hBack, bench);
    this.scene.add(halte);

    // Street trees along avenue
    for (let z = 24; z > -240; z -= 26) {
      [-15, 15].forEach((x) => {
        const t = buildCityTree(0.85 + Math.random() * 0.35);
        t.position.set(x, 0, z);
        this.scene.add(t);
      });
    }

    // Ocean expanse (south side, z > 48)
    const ocean = new THREE.Mesh(
      new THREE.PlaneGeometry(780, 420, 24, 16),
      new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        roughness: 0.2,
        metalness: 0.25,
      }),
    );
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.set(0, -1.2, 245);
    this.oceanMesh = ocean;
    this.scene.add(ocean);

    // Wooden pier / dermaga
    const dock = new THREE.Mesh(
      new THREE.BoxGeometry(36, 1.2, 22),
      new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.86 }),
    );
    dock.position.set(0, -0.1, 56);
    dock.receiveShadow = true;
    this.scene.add(dock);

    // Dock arch marker
    const dockSignMat = makeSignTexture('DERMAGA', 'Balap Perahu -> Pulau Victory', '#f59e0b', this.maxAniso);
    const dockBoard = new THREE.Mesh(
      new THREE.BoxGeometry(15, 3.2, 0.6),
      [
        new THREE.MeshStandardMaterial({ color: 0x78350f }),
        new THREE.MeshStandardMaterial({ color: 0x78350f }),
        new THREE.MeshStandardMaterial({ color: 0x78350f }),
        new THREE.MeshStandardMaterial({ color: 0x78350f }),
        new THREE.MeshStandardMaterial({ map: dockSignMat }),
        new THREE.MeshStandardMaterial({ map: dockSignMat }),
      ],
    );
    dockBoard.position.set(0, 6.2, 49);
    this.scene.add(dockBoard);
    [-6.8, 6.8].forEach((x) => {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.35, 6.6, 8),
        new THREE.MeshStandardMaterial({ color: 0x78350f }),
      );
      post.position.set(x, 3.1, 49);
      this.scene.add(post);
    });

    // Racing boats lined up at dock
    const boatColors = [0xef4444, 0x38bdf8, 0x22c55e, 0xf59e0b, 0xa855f7];
    for (let i = 0; i < 5; i++) {
      const boat = new THREE.Group();
      const hull = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 1.1, 6.6),
        new THREE.MeshStandardMaterial({ color: boatColors[i], roughness: 0.4, metalness: 0.2 }),
      );
      hull.position.y = 0.2;
      const bow = new THREE.Mesh(
        new THREE.ConeGeometry(2.2, 2.8, 4),
        new THREE.MeshStandardMaterial({ color: boatColors[i], roughness: 0.4 }),
      );
      bow.rotation.x = Math.PI / 2;
      bow.rotation.y = Math.PI / 4;
      bow.position.set(0, 0.2, 4.4);
      const sail = new THREE.Mesh(
        new THREE.ConeGeometry(1.8, 4.2, 3),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 }),
      );
      sail.position.set(0, 2.8, -0.4);
      boat.add(hull, bow, sail);
      boat.position.set(-14 + i * 7, -0.4, 72);
      this.boats.push(boat);
      this.scene.add(boat);
    }

    // Victory Island
    const { group: island, beam } = buildVictoryIsland();
    this.lighthouseBeam = beam;
    this.scene.add(island);

    // Soft clouds
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.95 });
    for (let i = 0; i < 14; i++) {
      const c = new THREE.Group();
      const s = 4 + Math.random() * 4;
      const p1 = new THREE.Mesh(new THREE.SphereGeometry(s, 10, 8), cloudMat);
      const p2 = new THREE.Mesh(new THREE.SphereGeometry(s * 0.75, 10, 8), cloudMat);
      p2.position.set(s * 0.85, -0.6, 0);
      const p3 = new THREE.Mesh(new THREE.SphereGeometry(s * 0.7, 10, 8), cloudMat);
      p3.position.set(-s * 0.8, -0.5, 0.5);
      c.add(p1, p2, p3);
      c.position.set((Math.random() - 0.5) * 320, 62 + Math.random() * 24, -180 + Math.random() * 340);
      this.scene.add(c);
    }

    // Ambient traffic cars
    const carColors = [0xef4444, 0xf59e0b, 0x38bdf8, 0x22c55e, 0xf43f5e, 0x6366f1];
    for (let i = 0; i < 6; i++) {
      const mesh = buildTrafficCar(carColors[i % carColors.length]);
      const isZ = i < 4;
      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      if (isZ) {
        mesh.position.set(dir === 1 ? -5.5 : 5.5, 0, -240 + i * 70);
        mesh.rotation.y = dir === 1 ? 0 : Math.PI;
      } else {
        mesh.position.set((i === 4 ? -120 : 120), 0, dir === 1 ? -84 + 3.5 : -24 - 3.5);
        mesh.rotation.y = dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      }
      this.scene.add(mesh);
      this.trafficCars.push({
        mesh,
        axis: isZ ? 'z' : 'x',
        dir,
        speed: 14 + Math.random() * 8,
        limit: isZ ? 240 : 150,
      });
    }

    // Ambient patrol drones
    for (let i = 0; i < 3; i++) {
      const d = new THREE.Group();
      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.1, 0),
        new THREE.MeshStandardMaterial({ color: 0x0ea5e9, metalness: 0.7, roughness: 0.25 }),
      );
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.6, 0.14, 8, 18),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 0.5 }),
      );
      ring.rotation.x = Math.PI / 2;
      d.add(core, ring);
      this.scene.add(d);
      this.drones.push({
        mesh: d,
        cx: 0,
        cz: -30 - i * 65,
        radius: 36 + i * 8,
        height: 28 + i * 5,
        speed: 0.35 + i * 0.1,
        phase: i * 2.1,
      });
    }
  }

  setConfig(cfg: GameConfig): void {
    const key = cfg.buildings.map((b) => `${b.id}:${b.style}:${b.name}:${b.color}`).join('|');
    if (this.gameConfig && this.buildingMeshes.length === cfg.buildings.length) {
      const prevKey = this.gameConfig.buildings.map((b) => `${b.id}:${b.style}:${b.name}:${b.color}`).join('|');
      if (prevKey === key) {
        this.gameConfig = cfg;
        return;
      }
    }
    this.gameConfig = cfg;

    // Clear previous buildings
    while (this.buildingsGroup.children.length > 0) {
      this.buildingsGroup.remove(this.buildingsGroup.children[0]);
    }
    this.buildingMeshes = [];

    cfg.buildings.forEach((b, idx) => {
      const group = buildArchetypeBuilding(b, idx, this.maxAniso);
      this.buildingsGroup.add(group);
      group.updateMatrixWorld(true);
      const entranceLocal = (group.userData.entranceLocal as THREE.Vector3).clone();
      entranceLocal.applyMatrix4(group.matrixWorld);
      this.buildingMeshes.push({ cfg: b, group, worldEntrance: entranceLocal });
    });
  }

  setMode(mode: 'landing' | 'teacher' | 'student'): void {
    this.mode = mode;
    this.localAvatar.group.visible = mode === 'student';
  }

  setPhase(phase: GamePhase): void {
    this.phase = phase;
  }

  setFollowPlayer(playerId: string | null): void {
    this.followPlayerId = playerId;
  }

  setJoystick(input: JoystickInput): void {
    this.joystick = input;
  }

  triggerJump(): void {
    if (this.mode !== 'student' || this.jumping) return;
    this.playerVelY = 12.5;
    this.jumping = true;
  }

  teleportToDock(): void {
    this.playerPos.set(0, 0, 50);
    this.playerRy = 0;
  }

  teleportToSpawn(): void {
    this.playerPos.set(0, 0, 22);
    this.playerRy = Math.PI;
  }

  updateLocalAppearance(player: PlayerState | null): void {
    if (!player) return;
    const eqKey = `${player.color}|${JSON.stringify(player.equipped || {})}`;
    if (eqKey === this.localStyleKey) return;
    this.localStyleKey = eqKey;
    applyEquipped(this.localAvatar.parts, player.equipped);
    this.localBoatProgress = player.boatProgress;
  }

  setLocalBoatProgress(progress: number): void {
    this.localBoatProgress = progress;
  }

  syncRemotePlayers(players: PlayerState[], localId: string | null): void {
    const alive = new Set<string>();
    players.forEach((p) => {
      if (p.id === localId) return;
      alive.add(p.id);
      let entry = this.remoteAvatars.get(p.id);
      if (!entry) {
        const built = buildRobotAvatar(p.color || '#34d399');
        const labelCanvas = document.createElement('canvas');
        labelCanvas.width = 384;
        labelCanvas.height = 112;
        const labelTex = new THREE.CanvasTexture(labelCanvas);
        labelTex.colorSpace = THREE.SRGBColorSpace;
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex, transparent: true }));
        sprite.scale.set(5.2, 1.5, 1);
        sprite.position.set(0, 4.7, 0);
        built.group.add(sprite);
        built.group.position.set(p.x, p.y, p.z);
        this.scene.add(built.group);
        entry = {
          group: built.group,
          parts: built.parts,
          targetPos: new THREE.Vector3(p.x, p.y, p.z),
          targetRy: p.ry,
          lastStyleKey: '',
          labelCanvas,
          labelTex,
          lastLabelText: '',
        };
        this.remoteAvatars.set(p.id, entry);
      }
      entry.targetPos.set(p.x, p.y, p.z);
      entry.targetRy = p.ry;
      const styleKey = JSON.stringify(p.equipped || {});
      if (styleKey !== entry.lastStyleKey) {
        entry.lastStyleKey = styleKey;
        applyEquipped(entry.parts, p.equipped);
      }
      const recentEmoji = p.lastEmoji && p.lastEmojiAt && Date.now() - p.lastEmojiAt < 4500 ? p.lastEmoji : undefined;
      const labelText = `${p.name}|${p.score}|${recentEmoji || ''}`;
      if (labelText !== entry.lastLabelText) {
        entry.lastLabelText = labelText;
        drawNameBadge(entry.labelCanvas, p.name, `${p.score} pts · ${p.coins} koin`, recentEmoji);
        entry.labelTex.needsUpdate = true;
      }
    });

    for (const [id, entry] of this.remoteAvatars.entries()) {
      if (!alive.has(id)) {
        this.scene.remove(entry.group);
        entry.labelTex.dispose();
        this.remoteAvatars.delete(id);
      }
    }
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const code = e.code;
    this.keys.add(code);
    if (code === 'Space' && this.mode === 'student') {
      this.triggerJump();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    this.dragging = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.dragging) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.camYawOffset -= dx * 0.0055;
    this.camPitchOffset = THREE.MathUtils.clamp(this.camPitchOffset + dy * 0.004, -0.35, 0.75);
  };

  private onPointerUp = () => {
    this.dragging = false;
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
  }

  private handleResize(): void {
    if (this.destroyed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.destroyed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.destroyed) return;
    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsed += dt;

    // Animate traffic
    this.trafficCars.forEach((tc) => {
      if (tc.axis === 'z') {
        tc.mesh.position.z += tc.dir * tc.speed * dt;
        if (tc.dir === 1 && tc.mesh.position.z > 40) tc.mesh.position.z = -tc.limit;
        if (tc.dir === -1 && tc.mesh.position.z < -tc.limit) tc.mesh.position.z = 40;
      } else {
        tc.mesh.position.x += tc.dir * tc.speed * dt;
        if (tc.dir === 1 && tc.mesh.position.x > tc.limit) tc.mesh.position.x = -tc.limit;
        if (tc.dir === -1 && tc.mesh.position.x < -tc.limit) tc.mesh.position.x = tc.limit;
      }
    });

    // Animate drones
    this.drones.forEach((d) => {
      const a = this.elapsed * d.speed + d.phase;
      d.mesh.position.set(
        d.cx + Math.cos(a) * d.radius,
        d.height + Math.sin(this.elapsed * 2 + d.phase) * 1.4,
        d.cz + Math.sin(a) * d.radius * 0.65,
      );
      d.mesh.rotation.y = -a;
    });

    // Animate lighthouse beam & ocean bobbing
    if (this.lighthouseBeam) {
      this.lighthouseBeam.rotation.y = this.elapsed * 0.8;
    }
    this.oceanMesh.position.y = -1.2 + Math.sin(this.elapsed * 1.2) * 0.16;

    // Boats bobbing or racing
    this.boats.forEach((b, i) => {
      const isPlayerBoat = i === 2;
      const targetZ =
        this.phase === 'racing' && isPlayerBoat
          ? 72 + (this.localBoatProgress / 100) * 66
          : this.phase === 'racing'
            ? 72 + Math.min(0.85, (this.elapsed % 45) / 50) * (42 + (i % 3) * 10)
            : 72;
      b.position.z = THREE.MathUtils.damp(b.position.z, targetZ, 3, dt);
      b.position.y = -0.35 + Math.sin(this.elapsed * 2.2 + i) * 0.14;
      b.rotation.z = Math.sin(this.elapsed * 1.8 + i) * 0.04;
    });

    // Student avatar movement & physics
    if (this.mode === 'student') {
      let inputX = this.joystick.x;
      let inputY = this.joystick.y;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputX -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputX += 1;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputY += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputY -= 1;
      const sprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

      const len = Math.hypot(inputX, inputY);
      const moving = len > 0.08 && this.phase !== 'racing';
      if (moving) {
        inputX /= Math.max(1, len);
        inputY /= Math.max(1, len);
        const hasCar = this.localAvatar.parts.acc.car?.visible || this.localAvatar.parts.acc.bus?.visible;
        const speed = (hasCar ? 30 : 18) * (sprinting ? 1.45 : 1);
        const sinY = Math.sin(this.camYawOffset);
        const cosY = Math.cos(this.camYawOffset);
        const moveX = inputX * cosY - inputY * sinY;
        const moveZ = -inputY * cosY - inputX * sinY;
        this.playerPos.x = THREE.MathUtils.clamp(this.playerPos.x + moveX * speed * dt, -165, 165);
        this.playerPos.z = THREE.MathUtils.clamp(this.playerPos.z + moveZ * speed * dt, -260, 62);
        this.playerRy = Math.atan2(moveX, moveZ);
        this.walkPhase += dt * (sprinting ? 16 : 11);
      } else {
        this.walkPhase = THREE.MathUtils.damp(this.walkPhase, 0, 8, dt);
      }

      if (this.jumping || this.playerPos.y > 0) {
        this.playerPos.y += this.playerVelY * dt;
        this.playerVelY -= 29 * dt;
        if (this.playerPos.y <= 0) {
          this.playerPos.y = 0;
          this.playerVelY = 0;
          this.jumping = false;
        }
      }

      // Apply pose
      this.localAvatar.group.position.copy(this.playerPos);
      this.localAvatar.group.rotation.y = this.playerRy;
      const swing = moving ? Math.sin(this.walkPhase) * 0.65 : 0;
      this.localAvatar.parts.leftLeg.rotation.x = swing;
      this.localAvatar.parts.rightLeg.rotation.x = -swing;
      this.localAvatar.parts.leftArm.rotation.x = -swing * 0.8;
      this.localAvatar.parts.rightArm.rotation.x = swing * 0.8;

      // Building entrance proximity check
      let bestBuilding: BuildingConfig | null = null;
      let bestDist = 14.5;
      for (const bm of this.buildingMeshes) {
        const d = this.playerPos.distanceTo(bm.worldEntrance);
        if (d < bestDist) {
          bestDist = d;
          bestBuilding = bm.cfg;
        }
        const ring = bm.group.userData.ring as THREE.Mesh;
        if (ring) {
          const s = 1 + Math.sin(this.elapsed * 3.2) * 0.06;
          ring.scale.set(s, s, 1);
        }
      }
      if ((bestBuilding?.id ?? null) !== this.lastNearbyId) {
        this.lastNearbyId = bestBuilding?.id ?? null;
        this.callbacks.onNearbyBuilding(bestBuilding);
      }

      const nearDock = this.playerPos.z > 42 && Math.abs(this.playerPos.x) < 22;
      if (nearDock !== this.lastNearDock) {
        this.lastNearDock = nearDock;
        this.callbacks.onNearDock(nearDock);
      }

      // Broadcast position throttled
      if (this.elapsed - this.lastSendAt > 0.14) {
        this.lastSendAt = this.elapsed;
        this.callbacks.onLocalMove({
          x: this.playerPos.x,
          y: this.playerPos.y,
          z: this.playerPos.z,
          ry: this.playerRy,
          moving,
          jumping: this.jumping,
          sprinting,
        });
      }

      // Smooth chase camera
      if (this.phase === 'racing') {
        const boat = this.boats[2];
        _tmpVec.set(boat.position.x + 12, 11, boat.position.z - 16);
        _tmpTarget.set(boat.position.x, 2, boat.position.z + 18);
      } else {
        const dist = 16;
        const camY = 8.5 + this.camPitchOffset * 12;
        _tmpVec.set(
          this.playerPos.x + Math.sin(this.camYawOffset) * dist,
          this.playerPos.y + camY,
          this.playerPos.z + Math.cos(this.camYawOffset) * dist,
        );
        _tmpTarget.set(this.playerPos.x, this.playerPos.y + 2.4, this.playerPos.z);
      }
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _tmpVec.x, 6, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _tmpVec.y, 6, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _tmpVec.z, 6, dt);
      this.camera.lookAt(_tmpTarget);
    } else if (this.mode === 'teacher' && this.followPlayerId && this.remoteAvatars.has(this.followPlayerId)) {
      const target = this.remoteAvatars.get(this.followPlayerId)!;
      _tmpVec.set(target.group.position.x + 10, target.group.position.y + 9, target.group.position.z + 14);
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _tmpVec.x, 5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _tmpVec.y, 5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _tmpVec.z, 5, dt);
      this.camera.lookAt(target.group.position.x, target.group.position.y + 2.5, target.group.position.z);
    } else {
      // Majestic cinematic orbit over the Metropolis & Victory Island
      const orbitA = this.elapsed * 0.14 + this.camYawOffset;
      _tmpVec.set(Math.sin(orbitA) * 92, 52 + this.camPitchOffset * 20, -32 + Math.cos(orbitA) * 112);
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _tmpVec.x, 3, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _tmpVec.y, 3, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _tmpVec.z, 3, dt);
      this.camera.lookAt(0, 8, -32);
    }

    // Smooth remote avatars
    this.remoteAvatars.forEach((entry) => {
      entry.group.position.x = THREE.MathUtils.damp(entry.group.position.x, entry.targetPos.x, 9, dt);
      entry.group.position.y = THREE.MathUtils.damp(entry.group.position.y, entry.targetPos.y, 9, dt);
      entry.group.position.z = THREE.MathUtils.damp(entry.group.position.z, entry.targetPos.z, 9, dt);
      entry.group.rotation.y = entry.targetRy;
    });

    this.renderer.render(this.scene, this.camera);
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  dispose(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.remoteAvatars.forEach((e) => e.labelTex.dispose());
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
