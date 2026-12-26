import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { MiniGameKind } from '../types/aes';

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

function buildRacer(kind: MiniGameKind, color: number): THREE.Group {
  const g = new THREE.Group();
  const mainMat = new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.4 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.65 });
  const lightMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });

  if (kind === 'run') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 0.55), mainMat);
    body.position.y = 1.45;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.62, 0.62), lightMat);
    head.position.y = 2.35;
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.22, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.9 }),
    );
    visor.position.set(0, 2.35, 0.32);
    const lLeg = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.9, 0.35), lightMat);
    lLeg.position.set(-0.24, 0.48, 0);
    lLeg.name = 'lLeg';
    const rLeg = lLeg.clone();
    rLeg.position.x = 0.24;
    rLeg.name = 'rLeg';
    g.add(body, head, visor, lLeg, rLeg);
  } else if (kind === 'car') {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.65, 4.4), mainMat);
    chassis.position.y = 0.6;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.52, 1.9), darkMat);
    cabin.position.set(0, 1.1, -0.2);
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 0.5), darkMat);
    spoiler.position.set(0, 1.25, -2.05);
    const wGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.3, 12);
    [
      [-1.08, 0.38, 1.3],
      [1.08, 0.38, 1.3],
      [-1.08, 0.38, -1.3],
      [1.08, 0.38, -1.3],
    ].forEach(([x, y, z]) => {
      const w = new THREE.Mesh(wGeo, darkMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(x, y, z);
      g.add(w);
    });
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.35, 1.4, 8),
      new THREE.MeshBasicMaterial({ color: 0xf97316 }),
    );
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(0, 0.6, -2.8);
    flame.name = 'boost';
    flame.visible = false;
    g.add(chassis, cabin, spoiler, flame);
  } else {
    const fuselage = new THREE.Mesh(new THREE.ConeGeometry(0.68, 4.4, 12), mainMat);
    fuselage.rotation.x = Math.PI / 2;
    fuselage.position.y = 0.6;
    const wings = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.16, 1.35), lightMat);
    wings.position.set(0, 0.58, 0.1);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 0.8), darkMat);
    tail.position.set(0, 0.72, -1.65);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.15, 0.9), mainMat);
    fin.position.set(0, 1.25, -1.65);
    const canopy = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.7, roughness: 0.15 }),
    );
    canopy.scale.set(0.85, 0.7, 1.6);
    canopy.position.set(0, 0.96, 0.55);
    const boost = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 1.8, 8),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    );
    boost.rotation.x = -Math.PI / 2;
    boost.position.set(0, 0.6, -2.7);
    boost.name = 'boost';
    boost.visible = false;
    g.add(fuselage, wings, tail, fin, canopy, boost);
  }
  return g;
}

export class AesRaceEngine {
  private container: HTMLElement;
  private kind: MiniGameKind;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private racers: THREE.Group[] = [];
  private boostTimer = 0;
  private progressList = [0, 0, 0, 0]; // lane 0 = player, 1..3 = bots
  private trackLength = 220;
  private frameId = 0;
  private destroyed = false;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, kind: MiniGameKind) {
    this.container = container;
    this.kind = kind;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.renderer.setSize(w, h);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const bgHex = kind === 'run' ? 0x0284c7 : kind === 'car' ? 0x0f172a : 0x38bdf8;
    this.scene.background = new THREE.Color(bgHex);
    this.scene.fog = new THREE.FogExp2(bgHex, kind === 'car' ? 0.0045 : 0.003);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.5, 500);

    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 1.0);
    const dir = new THREE.DirectionalLight(0xfff7ed, 1.7);
    dir.position.set(28, 45, 22);
    this.scene.add(hemi, dir);

    this.buildEnvironment();

    const colors = [0x38bdf8, 0xf59e0b, 0x22c55e, 0xf43f5e];
    const laneXs = [-6, -2, 2, 6];
    for (let i = 0; i < 4; i++) {
      const r = buildRacer(kind, colors[i]);
      r.position.set(laneXs[i], kind === 'plane' ? 12 : 0, 0);
      this.racers.push(r);
      this.scene.add(r);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
    this.tick();
  }

  private buildEnvironment(): void {
    if (this.kind === 'run') {
      const track = new THREE.Mesh(
        new THREE.PlaneGeometry(20, this.trackLength + 60),
        new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.85 }),
      );
      track.rotation.x = -Math.PI / 2;
      track.position.z = this.trackLength / 2;
      this.scene.add(track);

      const turf = new THREE.Mesh(
        new THREE.PlaneGeometry(180, this.trackLength + 120),
        new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.92 }),
      );
      turf.rotation.x = -Math.PI / 2;
      turf.position.set(0, -0.05, this.trackLength / 2);
      this.scene.add(turf);

      // Lane lines
      const lineMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
      [-8, -4, 0, 4, 8].forEach((x) => {
        const line = new THREE.Mesh(new THREE.PlaneGeometry(0.18, this.trackLength + 20), lineMat);
        line.rotation.x = -Math.PI / 2;
        line.position.set(x, 0.03, this.trackLength / 2);
        this.scene.add(line);
      });
    } else if (this.kind === 'car') {
      const road = new THREE.Mesh(
        new THREE.PlaneGeometry(22, this.trackLength + 80),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 }),
      );
      road.rotation.x = -Math.PI / 2;
      road.position.z = this.trackLength / 2;
      this.scene.add(road);

      // Glowing curbs
      for (let z = 0; z < this.trackLength + 30; z += 10) {
        const curbMat = new THREE.MeshBasicMaterial({ color: (z / 10) % 2 === 0 ? 0xef4444 : 0xf8fafc });
        [-11.2, 11.2].forEach((x) => {
          const c = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.35, 9), curbMat);
          c.position.set(x, 0.15, z);
          this.scene.add(c);
        });
        if (z % 30 === 0) {
          const gantry = new THREE.Mesh(
            new THREE.BoxGeometry(24, 0.5, 0.5),
            new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
          );
          gantry.position.set(0, 8.5, z);
          this.scene.add(gantry);
        }
      }
    } else {
      // Sky corridor with rings and clouds
      const ringMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.75, roughness: 0.25 });
      for (let z = 30; z <= this.trackLength; z += 36) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(9.5, 0.55, 10, 28), ringMat);
        ring.position.set(0, 12.5, z);
        this.scene.add(ring);
      }
      const cloudMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.95 });
      for (let i = 0; i < 24; i++) {
        const c = new THREE.Mesh(new THREE.SphereGeometry(4 + (i % 4), 10, 8), cloudMat);
        c.position.set((i % 2 === 0 ? -1 : 1) * (18 + (i % 5) * 6), 4 + (i % 6) * 4, i * 11);
        this.scene.add(c);
      }
    }

    // Finish Arch
    const archMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.65, roughness: 0.25 });
    const arch = new THREE.Mesh(new THREE.TorusGeometry(11, 0.9, 10, 28, Math.PI), archMat);
    arch.position.set(0, this.kind === 'plane' ? 12 : 0, this.trackLength);
    this.scene.add(arch);
  }

  setProgress(playerPct: number, botPcts: [number, number, number]): void {
    this.progressList[0] = Math.min(100, Math.max(0, playerPct));
    this.progressList[1] = Math.min(100, Math.max(0, botPcts[0]));
    this.progressList[2] = Math.min(100, Math.max(0, botPcts[1]));
    this.progressList[3] = Math.min(100, Math.max(0, botPcts[2]));
  }

  triggerBoost(): void {
    this.boostTimer = 1.25;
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
    if (this.boostTimer > 0) this.boostTimer -= dt;

    this.racers.forEach((r, i) => {
      const targetZ = (this.progressList[i] / 100) * this.trackLength;
      r.position.z = THREE.MathUtils.damp(r.position.z, targetZ, 4.5, dt);

      if (this.kind === 'run') {
        const lLeg = r.getObjectByName('lLeg');
        const rLeg = r.getObjectByName('rLeg');
        const swing = Math.sin(this.elapsed * 14 + i) * 0.65;
        if (lLeg) lLeg.rotation.x = swing;
        if (rLeg) rLeg.rotation.x = -swing;
      } else if (this.kind === 'plane') {
        r.position.y = 12 + Math.sin(this.elapsed * 2.4 + i) * 0.85;
        r.rotation.z = Math.sin(this.elapsed * 1.8 + i) * 0.14;
      }

      const boostMesh = r.getObjectByName('boost');
      if (boostMesh) {
        boostMesh.visible = i === 0 && this.boostTimer > 0;
      }
    });

    const p = this.racers[0];
    const targetFov = this.boostTimer > 0 ? 74 : 62;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
    this.camera.updateProjectionMatrix();

    const camY = this.kind === 'plane' ? p.position.y + 4.5 : 7.5;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, p.position.x * 0.5, 5, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, camY, 5, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, p.position.z - 15, 6, dt);
    this.camera.lookAt(0, this.kind === 'plane' ? p.position.y : 2, p.position.z + 20);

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
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
