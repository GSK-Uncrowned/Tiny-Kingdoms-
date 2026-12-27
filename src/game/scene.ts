import * as THREE from 'three';
import { TabletopCameraController } from './camera';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BUILDING_DEFS,
  BuildingType,
  CORNER_ZONES,
  GRID_SIZE,
  GameEvent,
  HILL_HEIGHT,
  MatchPhase,
  MatchSnapshot,
  TEAM_PALETTES,
  TILE_SIZE,
  TeamId,
} from './types';
import {
  WALL_MOUNT_HEIGHT,
  canPlaceBuilding,
  getActiveTeams,
  getBasePads,
  gridToWorld,
  groundHeightAt,
  worldToGrid,
} from './rules';
import { PracticeAction } from './practice';
import { ToyBoxSimulation } from './simulation';
import {
  createContactShadowTexture,
  createCurtainTexture,
  createPlayMatTexture,
} from './textures';
import {
  DioramaHandles,
  ToyMaterials,
  createBuildingMesh,
  createToyBoxDiorama,
  createToyMaterials,
  createUnitMesh,
} from './models';
import { toyAudio } from './audio';

export type AppScreenMode = 'title' | 'playing' | 'paused' | 'gameover';

export interface SceneCallbacks {
  onSnapshot: (snap: MatchSnapshot) => void;
  onPopupOverlay?: (items: Array<{ id: number; x: number; y: number; text: string; color: string; opacity: number }>) => void;
  onToast?: (msg: string) => void;
  onBuildToolChange?: (type: BuildingType | null) => void;
  onSceneReady?: () => void;
  onPracticeAction?: (action: PracticeAction) => void;
}

const _vec3 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _parentQuat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

const MAX_PARTICLES = 180;

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  vrx: number;
  vry: number;
  size: number;
  life: number;
  maxLife: number;
  color: number;
}

export class ToyBoxSceneController {
  private container: HTMLElement;
  private callbacks: SceneCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private cameraRig: TabletopCameraController;
  private isSoftwareGl: boolean;
  private isTouchOrSmall: boolean;
  private sim: ToyBoxSimulation;

  private mats: ToyMaterials;
  private diorama: DioramaHandles | null = null;
  private buildingMeshes = new Map<number, THREE.Group>();
  private unitMeshes = new Map<number, THREE.Group>();
  private projectileMeshes = new Map<number, THREE.Mesh>();

  private playMatTex: THREE.CanvasTexture | null = null;
  private shadowTex: THREE.CanvasTexture;
  private curtainTextures: Record<TeamId, THREE.CanvasTexture>;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private wallPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -WALL_MOUNT_HEIGHT);
  private pointerDownPos = { x: 0, y: 0, time: 0 };
  private isDragging = false;

  // Placement ghost & selection ring
  private ghostGroup = new THREE.Group();
  private ghostRing: THREE.Mesh;
  private ghostPreview: THREE.Group | null = null;
  private ghostType: BuildingType | null = null;
  private ghostValid = false;
  private hoveredTile: { gx: number; gz: number } | null = null;
  private selectionRing: THREE.Mesh;

  // Particle pool (InstancedMesh zero-GC)
  private particles: Particle[] = [];
  private particleMesh: THREE.InstancedMesh;
  private particleCursor = 0;

  // Runtime state
  private appMode: AppScreenMode = 'title';
  private buildTool: BuildingType | null = null;
  private moveBuildingId: number | null = null;
  private frameId = 0;
  private lastFrameTime = 0;
  private snapshotAccum = 0;
  private tourAngle = 0.65;
  private desiredCamPos = new THREE.Vector3(0, 36, 40);
  private desiredTarget = new THREE.Vector3(0, 0.5, 0);
  private disposed = false;
  private resizeObserver: ResizeObserver;
  private canvasW = 1280;
  private canvasH = 720;
  private shakeIntensity = 0;
  private readyFired = false;
  private lastPopupsEmpty = true;
  private selectedPadPos: { x: number; z: number } | null = null;
  private shakeOffset = new THREE.Vector3();
  private shadowFrameCounter = 0;
  private popupLayerEl: HTMLDivElement;
  private popupNodes = new Map<number, HTMLDivElement>();

  // Shared projectile geometries & mats
  private projGeos: Record<string, THREE.BufferGeometry>;
  private projMats: Record<string, THREE.Material>;

  constructor(container: HTMLElement, callbacks: SceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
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
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    this.isTouchOrSmall =
      (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) ||
      Math.min(window.innerWidth, window.innerHeight) < 900;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, this.isTouchOrSmall ? 1.25 : 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // Update shadow map explicitly on scene changes & throttled War ticks (zero wasted redraws while panning!)
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;

    const rect = container.getBoundingClientRect();
    this.canvasW = Math.max(300, rect.width || window.innerWidth);
    this.canvasH = Math.max(200, rect.height || window.innerHeight);
    this.renderer.setSize(this.canvasW, this.canvasH);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // Lightweight pooled DOM layer for world-space +gold/CROWN badges (zero 60Hz React re-renders!)
    this.popupLayerEl = document.createElement('div');
    this.popupLayerEl.style.position = 'absolute';
    this.popupLayerEl.style.inset = '0';
    this.popupLayerEl.style.pointerEvents = 'none';
    this.popupLayerEl.style.overflow = 'hidden';
    this.popupLayerEl.style.zIndex = '5';
    container.appendChild(this.popupLayerEl);

    // Scene & crisp sunlit mountain-valley sky + gentle aerial fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xd1e5f5);
    this.scene.fog = new THREE.Fog(0xd1e5f5, 76, 152);

    // Zero-dependency studio reflections via RoomEnvironment (gives glossy plastic roofs crisp speculars!)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.52;
    pmrem.dispose();

    // Isometric-feel Perspective Camera (aspect-aware FOV for mobile portrait!)
    const aspect = this.canvasW / this.canvasH;
    this.camera = new THREE.PerspectiveCamera(aspect < 0.85 ? 56 : 38, aspect, 0.5, 280);
    this.camera.position.set(28, 38, 38);

    // Dedicated frame-rate-independent tabletop camera (replaces OrbitControls' per-touchmove double damping!)
    this.cameraRig = new TabletopCameraController(this.camera, this.renderer.domElement, {
      minDistance: 16,
      maxDistance: aspect < 0.85 ? 80 : 68,
      minPolarAngle: 0.28,
      maxPolarAngle: Math.PI * 0.34,
      targetBoundX: 17,
      targetBoundZ: 17,
      maxHorizRadius: aspect < 0.85 ? 72 : 64,
      isSoftwareGl: this.isSoftwareGl,
      onUserMove: () => {
        if (this.appMode === 'playing' && this.sim.isPractice) {
          this.callbacks.onPracticeAction?.({ type: 'camera_moved' });
        }
      },
    });

    // Warm/cool 3-point sunlit tabletop lighting (calibrated for saturated plastic toys)
    const hemi = new THREE.HemisphereLight(0xeef6ff, 0x8ea466, 0.56);
    hemi.position.set(0, 60, 0);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff1d4, 1.38);
    key.position.set(32, 52, 26);
    key.castShadow = !this.isSoftwareGl;
    const shadowRes = this.isTouchOrSmall ? 512 : 1024;
    key.shadow.mapSize.width = shadowRes;
    key.shadow.mapSize.height = shadowRes;
    const d = 36;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.camera.near = 10;
    key.shadow.camera.far = 135;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.03;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0xbad8ff, 0.44);
    rim.position.set(-34, 26, -32);
    this.scene.add(rim);

    // Procedural textures & materials
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.shadowTex = createContactShadowTexture();
    this.curtainTextures = {
      [TeamId.Blue]: createCurtainTexture(TeamId.Blue, maxAniso),
      [TeamId.Red]: createCurtainTexture(TeamId.Red, maxAniso),
      [TeamId.Yellow]: createCurtainTexture(TeamId.Yellow, maxAniso),
      [TeamId.Green]: createCurtainTexture(TeamId.Green, maxAniso),
    };
    this.mats = createToyMaterials(this.shadowTex);

    // Shared projectile resources
    this.projGeos = {
      arrow: new THREE.CylinderGeometry(0.04, 0.04, 0.72, 5),
      bolt: new THREE.CylinderGeometry(0.06, 0.06, 0.95, 6),
      cannonball: new THREE.SphereGeometry(0.24, 10, 8),
      boulder: new THREE.DodecahedronGeometry(0.32, 0),
      orb: new THREE.SphereGeometry(0.24, 10, 8),
      golden_strike: new THREE.OctahedronGeometry(0.68, 1),
    };
    this.projGeos.arrow.rotateX(Math.PI / 2);
    this.projGeos.bolt.rotateX(Math.PI / 2);
    this.projMats = {
      arrow: new THREE.MeshStandardMaterial({ color: 0x5c3d24, roughness: 0.7 }),
      bolt: new THREE.MeshStandardMaterial({ color: 0xf4c430, metalness: 0.85, roughness: 0.25 }),
      cannonball: new THREE.MeshStandardMaterial({ color: 0x2b303a, metalness: 0.75, roughness: 0.35 }),
      boulder: new THREE.MeshStandardMaterial({ color: 0x9b9282, roughness: 0.88 }),
      orb: new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0x9333ea, emissiveIntensity: 1.2, roughness: 0.2 }),
      golden_strike: new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 2.0,
        metalness: 0.85,
        roughness: 0.12,
      }),
    };

    // Placement ghost indicator
    this.ghostRing = new THREE.Mesh(
      new THREE.PlaneGeometry(TILE_SIZE * 0.96, TILE_SIZE * 0.96),
      new THREE.MeshBasicMaterial({
        color: 0x22c55e,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.ghostRing.rotation.x = -Math.PI / 2;
    this.ghostRing.position.y = 0.06;
    this.ghostGroup.add(this.ghostRing);
    this.ghostGroup.visible = false;
    this.scene.add(this.ghostGroup);

    // Selection ring around clicked building
    this.selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(TILE_SIZE * 0.48, TILE_SIZE * 0.62, 24),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.92 }),
    );
    this.selectionRing.rotation.x = -Math.PI / 2;
    this.selectionRing.position.y = 0.08;
    this.selectionRing.visible = false;
    this.scene.add(this.selectionRing);

    // Zero-GC InstancedMesh debris/particles pool
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        vrx: 0,
        vry: 0,
        size: 0.2,
        life: 0,
        maxLife: 1,
        color: 0xffffff,
      });
    }
    this.particleMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.05 }),
      MAX_PARTICLES,
    );
    this.particleMesh.frustumCulled = false;
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      _mat4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _color.setHex(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.particleMesh);

    // Initialize simulation
    this.sim = new ToyBoxSimulation(4, { onEvent: (ev) => this.handleSimEvent(ev) });
    this.rebuildDiorama();
    this.syncMeshes();

    // Pointer listeners on canvas
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('pointerleave', this.onPointerLeave);
    dom.addEventListener('webglcontextlost', this.onContextLost);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastFrameTime = performance.now();
    this.pushSnapshot();
    this.tick();
  }

  private rebuildDiorama() {
    if (this.diorama) {
      this.scene.remove(this.diorama.group);
      this.diorama.dispose();
    }
    if (this.playMatTex) {
      this.playMatTex.dispose();
    }
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const activeTeams = getActiveTeams(this.sim.playerCount);
    this.playMatTex = createPlayMatTexture(maxAniso, activeTeams);
    this.diorama = createToyBoxDiorama(
      this.playMatTex,
      this.curtainTextures,
      this.mats,
      activeTeams,
    );
    this.scene.add(this.diorama.group);
    if (this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  // ===== Public Control API called by React =====

  setMode(mode: AppScreenMode) {
    this.appMode = mode;
    if (mode === 'playing') {
      this.focusGameplayCamera(true);
    }
    this.pushSnapshot();
  }

  startNewMatch(playerCount: number) {
    this.clearDynamicMeshes();
    this.buildTool = null;
    this.moveBuildingId = null;
    this.clearGhostPreview();
    this.callbacks.onBuildToolChange?.(null);
    this.sim.reset(playerCount);
    this.selectedPadPos = null;
    this.rebuildDiorama();
    this.syncMeshes();
    this.appMode = 'playing';
    this.focusGameplayCamera(true);
    this.pushSnapshot();
  }

  startPracticeMatch() {
    this.clearDynamicMeshes();
    this.buildTool = null;
    this.moveBuildingId = null;
    this.selectedPadPos = null;
    this.cameraRig.resetUserMoveFlag();
    this.clearGhostPreview();
    this.callbacks.onBuildToolChange?.(null);
    this.sim.resetPractice();
    this.rebuildDiorama();
    this.syncMeshes();
    this.appMode = 'playing';
    this.focusGameplayCamera(true);
    this.pushSnapshot();
  }

  previewSuddenDeath() {
    this.sim.previewSuddenDeathStrike();
    this.callbacks.onPracticeAction?.({ type: 'sudden_death_previewed' });
    this.syncMeshes();
    this.pushSnapshot();
  }

  focusGameplayCamera(immediate = false) {
    const aspect = this.canvasW / this.canvasH;
    const isPortrait = aspect < 0.85;
    if (isPortrait) {
      // Narrow portrait screens frame the whole Blue fortress (Keep, pads & Gate) cleanly above the Armory tray
      const pull = THREE.MathUtils.clamp(0.62 / Math.max(0.4, aspect), 1.0, 1.24);
      this.desiredTarget.set(-13.5, 0.4, 15.0);
      this.desiredCamPos.set(-16.5, 41 * pull, 38 * pull);
    } else {
      this.desiredTarget.set(-11.5, 0.4, 12.0);
      this.desiredCamPos.set(-14.5, 40, 41);
    }
    if (immediate) {
      this.cameraRig.setPoseImmediate(this.desiredCamPos, this.desiredTarget);
    } else {
      this.cameraRig.transitionTo(this.desiredCamPos, this.desiredTarget);
    }
  }

  focusOverviewCamera() {
    const aspect = this.canvasW / this.canvasH;
    const isPortrait = aspect < 0.85;
    if (isPortrait) {
      const pull = THREE.MathUtils.clamp(0.62 / Math.max(0.4, aspect), 1.0, 1.26);
      this.desiredTarget.set(0, 0.4, 1.5);
      this.desiredCamPos.set(0, 50 * pull, 40 * pull);
    } else {
      this.desiredTarget.set(0, 0.4, 1.2);
      this.desiredCamPos.set(0, 46, 42);
    }
    this.cameraRig.transitionTo(this.desiredCamPos, this.desiredTarget);
  }

  setBuildTool(type: BuildingType | null) {
    this.buildTool = type;
    this.moveBuildingId = null;
    if (type) {
      this.sim.selectedBuildingId = null;
      this.setGhostPreview(type);
    } else {
      this.clearGhostPreview();
    }
    this.callbacks.onBuildToolChange?.(type);
    this.pushSnapshot();
  }

  autoBuild(type: BuildingType): { ok: boolean; reason?: string } {
    const res = this.sim.placeBuildingAuto(this.sim.humanTeam, type);
    if (res.ok) {
      this.buildTool = null;
      this.moveBuildingId = null;
      this.selectedPadPos = null;
      this.clearGhostPreview();
      this.callbacks.onBuildToolChange?.(null);
      if (res.id) this.sim.selectedBuildingId = res.id;
      this.syncMeshes();
      this.callbacks.onPracticeAction?.({ type: 'built' });
      this.pushSnapshot();
    } else {
      this.callbacks.onToast?.(res.reason ?? 'No open slot');
    }
    return res;
  }

  startMoveSelected() {
    if (!this.sim.selectedBuildingId) return;
    const b = this.sim.buildings.find((item) => item.id === this.sim.selectedBuildingId);
    if (!b || b.team !== this.sim.humanTeam || b.preBuilt || b.type === 'keep' || this.sim.phase !== MatchPhase.Prep) return;
    this.moveBuildingId = b.id;
    this.buildTool = null;
    this.callbacks.onBuildToolChange?.(null);
    this.setGhostPreview(b.type);
    const kind = BUILDING_DEFS[b.type].placement;
    this.callbacks.onToast?.(
      kind === 'wall' ? 'Tap a front wall slot to move' : kind === 'trap' ? 'Tap a gate trap slot to move' : 'Tap an open pad to move',
    );
  }

  refundSelected() {
    if (!this.sim.selectedBuildingId) return;
    this.sim.refundBuilding(this.sim.humanTeam, this.sim.selectedBuildingId);
    this.moveBuildingId = null;
    this.clearGhostPreview();
    this.syncMeshes();
    this.pushSnapshot();
  }

  upgradeSelected() {
    if (!this.sim.selectedBuildingId) return;
    const target = this.sim.buildings.find((b) => b.id === this.sim.selectedBuildingId);
    const res = this.sim.upgradeBuilding(this.sim.humanTeam, this.sim.selectedBuildingId);
    if (res.ok) {
      this.syncMeshes();
      this.callbacks.onPracticeAction?.({
        type: 'upgraded',
        isKeep: target?.type === 'keep',
        newLevel: target?.level,
      });
      this.pushSnapshot();
    } else if (res.reason) {
      this.callbacks.onToast?.(res.reason);
    }
  }

  summonBoss() {
    const res = this.sim.summonBoss(this.sim.humanTeam);
    if (res.ok) {
      this.syncMeshes();
      this.callbacks.onPracticeAction?.({ type: 'boss_summoned' });
      this.pushSnapshot();
    } else if (res.reason) {
      this.callbacks.onToast?.(res.reason);
    }
  }

  clearSelection() {
    this.sim.selectedBuildingId = null;
    this.selectedPadPos = null;
    this.buildTool = null;
    this.moveBuildingId = null;
    this.clearGhostPreview();
    this.callbacks.onBuildToolChange?.(null);
    this.pushSnapshot();
  }

  readyUp() {
    this.buildTool = null;
    this.moveBuildingId = null;
    this.clearGhostPreview();
    this.callbacks.onBuildToolChange?.(null);
    this.sim.readyUp();
    this.focusOverviewCamera();
    this.pushSnapshot();
  }

  setStance(stance: ToyBoxSimulation['players'][TeamId]['stance'], attackTarget?: TeamId) {
    this.sim.setStance(this.sim.humanTeam, stance, attackTarget);
    this.callbacks.onPracticeAction?.({ type: 'stance_changed', stance });
    this.pushSnapshot();
  }

  toggleGate(open?: boolean) {
    this.sim.toggleGate(this.sim.humanTeam, open);
    this.callbacks.onPracticeAction?.({ type: 'gate_toggled', open: this.sim.players[this.sim.humanTeam].gateOpen });
    this.pushSnapshot();
  }

  setTimeScale(scale: 1 | 2) {
    this.sim.setTimeScale(scale);
    this.pushSnapshot();
  }

  setPaused(paused: boolean) {
    this.sim.setPaused(paused);
    this.appMode = paused ? 'paused' : this.sim.phase === MatchPhase.Ended ? 'gameover' : 'playing';
    this.pushSnapshot();
  }

  // ===== Ghost Preview =====

  private setGhostPreview(type: BuildingType) {
    this.clearGhostPreview();
    this.ghostType = type;
    this.ghostPreview = createBuildingMesh(type, this.sim.humanTeam, this.mats);
    this.ghostPreview.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.castShadow = false;
        m.receiveShadow = false;
        const orig = m.material;
        if (orig instanceof THREE.MeshStandardMaterial) {
          const clone = orig.clone();
          clone.transparent = true;
          clone.opacity = 0.65;
          m.material = clone;
        }
      }
    });
    this.ghostGroup.add(this.ghostPreview);
  }

  private clearGhostPreview() {
    if (this.ghostPreview) {
      this.ghostGroup.remove(this.ghostPreview);
      this.ghostPreview = null;
    }
    this.ghostType = null;
    this.ghostGroup.visible = false;
  }

  // ===== Events & Particle Pool =====

  private handleSimEvent(ev: GameEvent) {
    if (this.appMode === 'playing') {
      toyAudio.play(ev.type);
    }

    if (ev.x !== undefined && ev.z !== undefined) {
      const y = ev.y ?? 0.6;
      if (ev.type === 'crumble') {
        const count = Math.round(14 * (ev.intensity ?? 1));
        this.spawnBurst(ev.x, y, ev.z, count, ev.color ?? 0xede5d4, 5.2, 0.28);
        this.spawnBurst(ev.x, y, ev.z, 6, 0xbcb29f, 3.8, 0.34);
      } else if (ev.type === 'explosion') {
        this.spawnBurst(ev.x, y, ev.z, 18, ev.color ?? 0xf97316, 6.2, 0.26);
        this.spawnBurst(ev.x, y, ev.z, 8, 0xfde047, 4.5, 0.2);
      } else if (ev.type === 'place') {
        this.spawnBurst(ev.x, y, ev.z, 7, ev.color ?? 0x60a5fa, 2.8, 0.14);
      } else if (ev.type === 'refund') {
        this.spawnBurst(ev.x, y, ev.z, 10, 0xfde047, 3.6, 0.16);
      } else if (ev.type === 'crown') {
        this.spawnBurst(ev.x, y, ev.z, 22, 0xfacc15, 5.8, 0.2);
      } else if (ev.type === 'upgrade') {
        this.spawnBurst(ev.x, y + 0.9, ev.z, 18, ev.color ?? 0xfde047, 4.6, 0.22);
        this.spawnBurst(ev.x, y + 0.4, ev.z, 10, 0xffffff, 3.2, 0.16);
      } else if (ev.type === 'boss_drop') {
        this.spawnBurst(ev.x, 0.3, ev.z, 30, 0xfacc15, 8.2, 0.34);
        this.spawnBurst(ev.x, 0.3, ev.z, 18, 0xfef08a, 6.2, 0.26);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.65);
      } else if (ev.type === 'golden_strike') {
        this.spawnBurst(ev.x, y + 0.5, ev.z, 36, 0xf59e0b, 9.5, 0.38);
        this.spawnBurst(ev.x, y + 0.8, ev.z, 20, 0xfef08a, 7.2, 0.28);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.85);
      }
    }
    if (ev.type === 'sudden_death') {
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.45);
      this.pushSnapshot();
    }

    if (ev.type === 'victory' || ev.type === 'defeat') {
      this.appMode = 'gameover';
      this.pushSnapshot();
    } else if (ev.type === 'eliminate') {
      this.pushSnapshot();
    }
  }

  private spawnBurst(x: number, y: number, z: number, count: number, color: number, speed: number, size: number) {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.7);
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.6;
      p.y = y + Math.random() * 0.4;
      p.z = z + (Math.random() - 0.5) * 0.6;
      p.vx = Math.cos(angle) * spd;
      p.vy = 2.8 + Math.random() * speed * 0.9;
      p.vz = Math.sin(angle) * spd;
      p.rx = Math.random() * Math.PI;
      p.ry = Math.random() * Math.PI;
      p.vrx = (Math.random() - 0.5) * 10;
      p.vry = (Math.random() - 0.5) * 10;
      p.size = size * (0.65 + Math.random() * 0.7);
      p.life = 0;
      p.maxLife = 0.55 + Math.random() * 0.45;
      p.color = color;
    }
  }

  private updateParticles(dt: number) {
    let changed = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      changed = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.vy -= 14.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.08) {
        p.y = 0.08;
        p.vy *= -0.35;
        p.vx *= 0.65;
        p.vz *= 0.65;
      }
      p.rx += p.vrx * dt;
      p.ry += p.vry * dt;
      const s = p.size * (1 - p.life / p.maxLife);
      _vec3.set(p.x, p.y, p.z);
      _euler.set(p.rx, p.ry, 0);
      _quat.setFromEuler(_euler);
      _scale.set(s, s, s);
      _mat4.compose(_vec3, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _color.setHex(p.color));
    }
    if (changed) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  // ===== Input & Raycasting =====

  private updatePointerNdc(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private getGroundTile(e: PointerEvent, elevateToWall = false): { gx: number; gz: number; x: number; z: number } | null {
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const plane = elevateToWall ? this.wallPlane : this.groundPlane;
    if (!this.raycaster.ray.intersectPlane(plane, _vec3)) return null;
    const { gx, gz } = worldToGrid(_vec3.x, _vec3.z);
    if (gx < 0 || gz < 0 || gx >= GRID_SIZE || gz >= GRID_SIZE) return null;
    return { gx, gz, x: _vec3.x, z: _vec3.z };
  }

  private onPointerDown = (e: PointerEvent) => {
    toyAudio.unlock();
    this.pointerDownPos = { x: e.clientX, y: e.clientY, time: performance.now() };
    this.isDragging = false;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y) > 8) {
      this.isDragging = true;
    }
    if (this.appMode !== 'playing' || (!this.buildTool && !this.moveBuildingId)) {
      this.ghostGroup.visible = false;
      return;
    }
    if (!this.ghostType) {
      this.ghostGroup.visible = false;
      return;
    }
    const isWallMount = BUILDING_DEFS[this.ghostType].placement === 'wall';
    const tile = this.getGroundTile(e, isWallMount);
    if (!tile) {
      this.ghostGroup.visible = false;
      return;
    }
    this.hoveredTile = { gx: tile.gx, gz: tile.gz };
    const w = gridToWorld(tile.gx, tile.gz, BUILDING_DEFS[this.ghostType].footprint);
    this.ghostGroup.position.set(w.x, isWallMount ? WALL_MOUNT_HEIGHT : 0, w.z);
    const goldForCheck = this.moveBuildingId !== null ? 99999 : this.sim.players[this.sim.humanTeam].gold;
    const check = canPlaceBuilding(
      this.sim.humanTeam,
      this.ghostType,
      tile.gx,
      tile.gz,
      goldForCheck,
      this.sim.buildings,
      this.moveBuildingId ?? undefined,
    );
    this.ghostValid = check.ok;
    const ringMat = this.ghostRing.material as THREE.MeshBasicMaterial;
    ringMat.color.setHex(check.ok ? 0x22c55e : 0xef4444);
    this.ghostGroup.visible = true;
  };

  private onPointerUp = (e: PointerEvent) => {
    if (this.appMode !== 'playing') return;
    if (this.isDragging) return;
    if (performance.now() - this.pointerDownPos.time > 450) return;

    const isWallBuild =
      (this.buildTool !== null && BUILDING_DEFS[this.buildTool].placement === 'wall') ||
      (this.ghostType !== null && BUILDING_DEFS[this.ghostType].placement === 'wall' && this.moveBuildingId !== null);
    const tile = this.getGroundTile(e, isWallBuild);
    if (!tile) return;

    // 1. Move mode (Prep Phase only)
    if (this.moveBuildingId !== null) {
      const res = this.sim.moveBuilding(this.sim.humanTeam, this.moveBuildingId, tile.gx, tile.gz);
      if (res.ok) {
        this.moveBuildingId = null;
        this.clearGhostPreview();
        this.syncMeshes();
        this.pushSnapshot();
      } else {
        this.callbacks.onToast?.(res.reason ?? 'Cannot move there');
      }
      return;
    }

    // 2. Build placement mode
    if (this.buildTool !== null) {
      const res = this.sim.placeBuilding(this.sim.humanTeam, this.buildTool, tile.gx, tile.gz);
      if (res.ok) {
        if (res.id) this.sim.selectedBuildingId = res.id;
        this.selectedPadPos = null;
        this.syncMeshes();
        this.callbacks.onPracticeAction?.({ type: 'built' });
        if (this.sim.players[this.sim.humanTeam].gold < BUILDING_DEFS[this.buildTool].cost) {
          this.buildTool = null;
          this.clearGhostPreview();
          this.callbacks.onBuildToolChange?.(null);
        }
        this.pushSnapshot();
      } else {
        this.callbacks.onToast?.(res.reason ?? 'Cannot place here');
      }
      return;
    }

    // 3. Select existing building (prioritize wall-mounted turrets over the wall underneath!)
    const wallTile = this.getGroundTile(e, true);
    let clicked = wallTile
      ? this.sim.buildings.find(
          (b) => b.gx === wallTile.gx && b.gz === wallTile.gz && BUILDING_DEFS[b.type].placement === 'wall',
        )
      : undefined;
    if (!clicked) {
      const matches = this.sim.buildings.filter((b) => {
        const fp = BUILDING_DEFS[b.type].footprint;
        return tile.gx >= b.gx && tile.gx < b.gx + fp && tile.gz >= b.gz && tile.gz < b.gz + fp;
      });
      clicked = matches.find((b) => BUILDING_DEFS[b.type].placement === 'wall') ?? matches[0];
    }
    if (clicked && (clicked.team === this.sim.humanTeam || this.sim.phase === MatchPhase.War)) {
      this.sim.selectedBuildingId = clicked.id;
      this.selectedPadPos = null;
    } else {
      this.sim.selectedBuildingId = null;
      // Check if player tapped an empty Town Pad inside their base!
      const pads = getBasePads(this.sim.humanTeam);
      const tappedPad = pads.find((p) => p.gx === tile.gx && p.gz === tile.gz);
      if (tappedPad) {
        const w = gridToWorld(tappedPad.gx, tappedPad.gz, 1);
        this.selectedPadPos = { x: w.x, z: w.z };
        this.callbacks.onPracticeAction?.({ type: 'pad_selected' });
        this.callbacks.onToast?.('Town Pad selected — pick a building below!');
      } else {
        this.selectedPadPos = null;
      }
    }
    this.pushSnapshot();
  };

  private onPointerLeave = () => {
    this.ghostGroup.visible = false;
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private handleResize() {
    if (this.disposed) return;
    const prevPortrait = this.canvasW / this.canvasH < 0.85;
    const rect = this.container.getBoundingClientRect();
    this.canvasW = Math.max(200, rect.width || window.innerWidth);
    this.canvasH = Math.max(200, rect.height || window.innerHeight);
    const aspect = this.canvasW / this.canvasH;
    const nowPortrait = aspect < 0.85;
    this.camera.aspect = aspect;
    this.camera.fov = nowPortrait ? 56 : 38;
    this.cameraRig.setLimits({
      maxDistance: nowPortrait ? 80 : 68,
      maxHorizRadius: nowPortrait ? 72 : 64,
    });
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.canvasW, this.canvasH);
    if (nowPortrait !== prevPortrait && this.appMode === 'playing') {
      this.focusGameplayCamera(true);
    } else {
      this.cameraRig.update(1 / 60);
    }
    this.renderer.render(this.scene, this.camera);
  }

  // ===== Sync Simulation <-> Three.js Meshes =====

  private clearDynamicMeshes() {
    for (const m of this.buildingMeshes.values()) this.scene.remove(m);
    this.buildingMeshes.clear();
    for (const m of this.unitMeshes.values()) this.scene.remove(m);
    this.unitMeshes.clear();
    for (const m of this.projectileMeshes.values()) this.scene.remove(m);
    this.projectileMeshes.clear();
  }

  private syncMeshes() {
    const aliveB = new Set<number>();
    let buildingsChanged = false;
    for (const b of this.sim.buildings) {
      aliveB.add(b.id);
      let mesh = this.buildingMeshes.get(b.id);
      if (!mesh) {
        mesh = createBuildingMesh(b.type, b.team, this.mats);
        this.scene.add(mesh);
        this.buildingMeshes.set(b.id, mesh);
        buildingsChanged = true;
      }
      const targetY = b.mountedOnWall ? WALL_MOUNT_HEIGHT : 0;
      if (mesh.position.x !== b.x || mesh.position.y !== targetY || mesh.position.z !== b.z) {
        mesh.position.set(b.x, targetY, b.z);
        buildingsChanged = true;
      }
      const zone = CORNER_ZONES[b.team];
      if (b.type === 'gate' || b.type === 'keep') {
        mesh.rotation.y = Math.atan2(zone.dirToCenterX, zone.dirToCenterZ);
      } else if (b.type === 'wall') {
        // Align continuous stone wall flush along its edge with outward-facing team shield
        const vLocal = zone.dirToCenterZ > 0 ? b.gz : GRID_SIZE - 1 - b.gz;
        if (vLocal === 9) {
          mesh.rotation.y = zone.dirToCenterZ > 0 ? 0 : Math.PI;
        } else {
          mesh.rotation.y = zone.dirToCenterX > 0 ? Math.PI / 2 : -Math.PI / 2;
        }
      }
    }
    for (const [id, mesh] of this.buildingMeshes.entries()) {
      if (!aliveB.has(id)) {
        this.scene.remove(mesh);
        this.buildingMeshes.delete(id);
        buildingsChanged = true;
      }
    }
    // Refresh shadow map immediately whenever any building is placed, moved, or destroyed
    if (this.renderer.shadowMap.enabled && buildingsChanged) {
      this.renderer.shadowMap.needsUpdate = true;
    }

    const aliveU = new Set<number>();
    for (const u of this.sim.units) {
      if (u.dead) continue;
      aliveU.add(u.id);
      let mesh = this.unitMeshes.get(u.id);
      if (!mesh) {
        mesh = createUnitMesh(u.type, u.team, this.mats);
        this.scene.add(mesh);
        this.unitMeshes.set(u.id, mesh);
      }
      mesh.position.set(u.x, groundHeightAt(u.x, u.z), u.z);
    }
    for (const [id, mesh] of this.unitMeshes.entries()) {
      if (!aliveU.has(id)) {
        this.scene.remove(mesh);
        this.unitMeshes.delete(id);
      }
    }

    const aliveP = new Set<number>();
    for (const p of this.sim.projectiles) {
      aliveP.add(p.id);
      let mesh = this.projectileMeshes.get(p.id);
      if (!mesh) {
        mesh = new THREE.Mesh(this.projGeos[p.kind], this.projMats[p.kind]);
        mesh.castShadow = !this.isSoftwareGl;
        this.scene.add(mesh);
        this.projectileMeshes.set(p.id, mesh);
      }
      mesh.position.set(p.x, p.y, p.z);
      if (p.kind === 'arrow' || p.kind === 'bolt') {
        mesh.lookAt(p.targetX, p.targetY, p.targetZ);
      } else if (p.kind === 'golden_strike') {
        mesh.rotation.x += 0.2;
        mesh.rotation.y += 0.25;
        const pulse = 1 + Math.sin(performance.now() * 0.025) * 0.22;
        mesh.scale.setScalar(pulse);
      } else {
        mesh.rotation.x += 0.14;
        mesh.rotation.z += 0.11;
      }
    }
    for (const [id, mesh] of this.projectileMeshes.entries()) {
      if (!aliveP.has(id)) {
        this.scene.remove(mesh);
        this.projectileMeshes.delete(id);
      }
    }
  }

  private animateVisuals(dt: number, elapsedSec: number) {
    // 1. Crown monument & Prep curtains
    if (this.diorama) {
      this.diorama.crownGroup.rotation.y += dt * 1.15;
      this.diorama.crownGroup.position.y = HILL_HEIGHT + 1.55 + Math.sin(elapsedSec * 2.4) * 0.24;

      const crownMat = this.diorama.crownRing.material as THREE.MeshBasicMaterial;
      if (this.sim.crownHolder) {
        crownMat.color.setHex(TEAM_PALETTES[this.sim.crownHolder].primaryHex);
      } else {
        crownMat.color.setHex(0xfacc15);
      }

      // Highlight open snap slots matching active build/move tool for human player
      const activeTool =
        this.buildTool ??
        (this.moveBuildingId !== null
          ? this.sim.buildings.find((item) => item.id === this.moveBuildingId)?.type ?? null
          : null);
      const activePlacement = activeTool ? BUILDING_DEFS[activeTool].placement : null;
      const pulse = 0.55 + Math.sin(elapsedSec * 6.5) * 0.35;

      const human = this.sim.humanTeam;
      for (const sm of this.diorama.padMarkers[human]) {
        const occupied = this.sim.buildings.some(
          (b) => b.gx === sm.gx && b.gz === sm.gz && BUILDING_DEFS[b.type].placement === 'pad',
        );
        const m = sm.mesh.material as THREE.MeshBasicMaterial;
        if (activePlacement === 'pad' && !occupied && this.appMode === 'playing') {
          m.color.setHex(0x22c55e);
          m.opacity = 0.5 + pulse * 0.45;
          sm.mesh.visible = true;
        } else {
          m.color.setHex(TEAM_PALETTES[human].primaryHex);
          m.opacity = occupied ? 0.0 : 0.45;
          sm.mesh.visible = !occupied;
        }
      }
      for (const sm of this.diorama.wallMarkers[human]) {
        const occupied = this.sim.buildings.some(
          (b) => b.gx === sm.gx && b.gz === sm.gz && BUILDING_DEFS[b.type].placement === 'wall',
        );
        const m = sm.mesh.material as THREE.MeshBasicMaterial;
        if (activePlacement === 'wall' && !occupied && this.appMode === 'playing') {
          m.color.setHex(0x22c55e);
          m.opacity = 0.45 + pulse * 0.5;
          sm.mesh.visible = true;
        } else if (!occupied && this.appMode === 'playing' && this.sim.phase === MatchPhase.Prep) {
          m.color.setHex(0xfacc15);
          m.opacity = 0.42;
          sm.mesh.visible = true;
        } else {
          sm.mesh.visible = false;
        }
      }
      for (const sm of this.diorama.trapMarkers[human]) {
        const occupied = this.sim.buildings.some((b) => b.gx === sm.gx && b.gz === sm.gz && b.type === 'spike');
        const m = sm.mesh.material as THREE.MeshBasicMaterial;
        sm.mesh.visible = activePlacement === 'trap' && !occupied && this.appMode === 'playing';
        if (sm.mesh.visible) {
          m.opacity = 0.45 + pulse * 0.45;
        }
      }

      // Opaque striped cardboard curtains hide enemy corners in Prep and lift smoothly in War!
      const drop = this.sim.curtainProgress;
      for (const team of Object.values(TeamId)) {
        const c = this.diorama.curtains[team];
        const isEnemyActive = team !== this.sim.humanTeam && this.sim.activeTeams.includes(team);
        if (!isEnemyActive) {
          c.visible = false;
          continue;
        }
        c.visible = this.appMode !== 'title' && drop < 0.98;
        c.position.y = 4.1 + drop * 11.0;
        c.scale.set(1 - drop * 0.1, Math.max(0.05, 1 - drop * 0.85), 1 - drop * 0.1);
        (c.material as THREE.MeshStandardMaterial).opacity = Math.max(0, 1 - drop * 1.15);
      }
    }

    // 2. Buildings animation (gate raise/lower, turret aim, catapult throw, bounce, hit wobble, HP bar)
    for (const b of this.sim.buildings) {
      const mesh = this.buildingMeshes.get(b.id);
      if (!mesh) continue;

      const bounce = b.buildBounce > 0 ? Math.sin(b.buildBounce * Math.PI) * 0.18 : 0;
      const wob = b.wobble > 0 ? Math.sin(elapsedSec * 45) * 0.09 * b.wobble : 0;
      mesh.scale.set(1 + bounce * 0.6, 1 + bounce, 1 + bounce * 0.6);
      mesh.rotation.z = wob;

      // Animated wide double swinging castle doors (swing outward cleanly against pillars when open!)
      const doorL = mesh.userData.doorL as THREE.Group | undefined;
      const doorR = mesh.userData.doorR as THREE.Group | undefined;
      if (doorL && doorR) {
        const isOpen = this.sim.players[b.team].gateOpen;
        const targetL = isOpen ? -Math.PI * 0.52 : 0;
        const targetR = isOpen ? Math.PI * 0.52 : 0;
        doorL.rotation.y = THREE.MathUtils.damp(doorL.rotation.y, targetL, 9, dt);
        doorR.rotation.y = THREE.MathUtils.damp(doorR.rotation.y, targetR, 9, dt);
      }

      // Rotating turrets (cannon, ballista, wall_archer, catapult)
      const turret = mesh.userData.turret as THREE.Group | undefined;
      if (turret) {
        turret.rotation.y = b.aimAngle;
        if (b.fireRecoil > 0) {
          turret.position.z = -Math.cos(b.aimAngle) * b.fireRecoil * 0.16;
          turret.position.x = -Math.sin(b.aimAngle) * b.fireRecoil * 0.16;
        } else {
          turret.position.z = 0;
          turret.position.x = 0;
        }
      }

      const arm = mesh.userData.arm as THREE.Group | undefined;
      if (arm) {
        arm.rotation.x = b.fireRecoil > 0 ? -b.fireRecoil * 1.15 : 0;
      }

      const crystal = mesh.userData.crystal as THREE.Mesh | undefined;
      if (crystal) {
        crystal.rotation.y += dt * 1.8;
        crystal.position.y = 3.95 + Math.sin(elapsedSec * 3.1 + b.id) * 0.12;
      }

      const flag = mesh.userData.flag as THREE.Group | undefined;
      if (flag && flag.userData.cloth) {
        (flag.userData.cloth as THREE.Mesh).rotation.y = Math.sin(elapsedSec * 4.5 + b.id) * 0.16;
      }

      const trimLv2 = mesh.userData.trimLv2 as THREE.Group | undefined;
      const trimLv3 = mesh.userData.trimLv3 as THREE.Group | undefined;
      if (trimLv2) trimLv2.visible = b.level >= 2;
      if (trimLv3) trimLv3.visible = b.level >= 3;

      // HP bar visibility & fill (camera-facing despite rotated parent mesh!)
      const hpGroup = mesh.userData.hpGroup as THREE.Group | undefined;
      const hpFill = mesh.userData.hpFill as THREE.Mesh | undefined;
      if (hpGroup && hpFill) {
        const show = b.hp < b.maxHp || this.sim.selectedBuildingId === b.id;
        hpGroup.visible = show;
        if (show) {
          mesh.getWorldQuaternion(_parentQuat);
          hpGroup.quaternion.copy(_parentQuat).invert().multiply(this.camera.quaternion);
          const ratio = Math.max(0.01, b.hp / b.maxHp);
          hpFill.scale.x = ratio;
          (hpFill.material as THREE.MeshBasicMaterial).color.setHex(
            ratio > 0.55 ? 0x22c55e : ratio > 0.25 ? 0xfacc15 : 0xef4444,
          );
        }
      }
    }

    // 3. Selection ring position (elevates smoothly onto wall top for turrets, or highlights tapped Town Pad)
    if (this.sim.selectedBuildingId !== null && this.appMode === 'playing') {
      const sb = this.sim.buildings.find((item) => item.id === this.sim.selectedBuildingId);
      if (sb) {
        this.selectionRing.visible = true;
        const fp = BUILDING_DEFS[sb.type].footprint;
        this.selectionRing.scale.setScalar(fp === 2 ? 1.95 : 1.0);
        this.selectionRing.position.set(sb.x, sb.mountedOnWall ? WALL_MOUNT_HEIGHT + 0.08 : 0.08, sb.z);
      } else {
        this.selectionRing.visible = false;
      }
    } else if (this.selectedPadPos && this.appMode === 'playing') {
      this.selectionRing.visible = true;
      this.selectionRing.scale.setScalar(0.95);
      this.selectionRing.position.set(this.selectedPadPos.x, 0.08, this.selectedPadPos.z);
    } else {
      this.selectionRing.visible = false;
    }

    // 4. Units animation (walk bobbing, weapon swing, wobble, KO pop/topple)
    for (const u of this.sim.units) {
      if (u.dead) continue;
      const mesh = this.unitMeshes.get(u.id);
      if (!mesh) continue;
      const body = mesh.userData.body as THREE.Group;

      mesh.rotation.y = u.facing;
      if (u.koTimer > 0) {
        const kt = 1 - u.koTimer / 0.38;
        body.rotation.x = kt * 1.45;
        body.position.y = Math.sin(kt * Math.PI) * 0.45;
        mesh.scale.setScalar(Math.max(0.05, 1 - kt * 0.85));
        continue;
      }

      // Sky-drop entrance animation for Golden Titan boss!
      if (u.dropTimer && u.dropTimer > 0) {
        const t = Math.min(1, u.dropTimer / 0.65);
        body.position.y = t * t * 12.5;
        body.rotation.z = Math.sin(elapsedSec * 20) * 0.08 * t;
        mesh.scale.set(1 - t * 0.12, 1 + t * 0.16, 1 - t * 0.12);
      } else {
        const speed = Math.hypot(u.vx, u.vz);
        const bob = speed > 0.2 ? Math.abs(Math.sin(u.walkPhase)) * 0.18 : Math.sin(elapsedSec * 3.0 + u.id) * 0.035;
        const tilt = speed > 0.2 ? Math.sin(u.walkPhase) * 0.12 : 0;
        body.position.y = bob;
        body.rotation.z = tilt + (u.wobble > 0 ? Math.sin(elapsedSec * 45) * 0.22 * u.wobble : 0);
        if (u.type === 'golem') {
          mesh.scale.setScalar(1.0);
        } else {
          mesh.scale.setScalar(1.22);
        }
      }

      const core = mesh.userData.core as THREE.Mesh | undefined;
      if (core) {
        core.rotation.y += dt * 2.6;
        core.rotation.x += dt * 1.4;
      }

      const weapon = mesh.userData.weapon as THREE.Object3D | undefined;
      if (weapon) {
        const swing = u.attackAnim > 0 ? Math.sin(u.attackAnim * Math.PI) : 0;
        weapon.rotation.x = u.type === 'golem' ? -0.35 + swing * 1.65 : 0.4 + swing * 1.35;
      }

      const hpGroup = mesh.userData.hpGroup as THREE.Group | undefined;
      const hpFill = mesh.userData.hpFill as THREE.Mesh | undefined;
      if (hpGroup && hpFill) {
        const show = u.hp < u.maxHp || u.type === 'golem';
        hpGroup.visible = show;
        if (show) {
          mesh.getWorldQuaternion(_parentQuat);
          hpGroup.quaternion.copy(_parentQuat).invert().multiply(this.camera.quaternion);
          const ratio = Math.max(0.01, u.hp / u.maxHp);
          hpFill.scale.x = ratio;
          (hpFill.material as THREE.MeshBasicMaterial).color.setHex(
            ratio > 0.55 ? 0x22c55e : ratio > 0.25 ? 0xfacc15 : 0xef4444,
          );
        }
      }
    }
  }

  private projectPopups() {
    if (this.sim.popups.length === 0 || this.appMode !== 'playing') {
      if (!this.lastPopupsEmpty) {
        this.lastPopupsEmpty = true;
        for (const el of this.popupNodes.values()) el.remove();
        this.popupNodes.clear();
      }
      return;
    }

    const alive = new Set<number>();
    for (const pop of this.sim.popups) {
      _vec3.set(pop.x, pop.y, pop.z).project(this.camera);
      if (_vec3.z < -1 || _vec3.z > 1) continue;
      alive.add(pop.id);
      let el = this.popupNodes.get(pop.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'absolute font-display font-bold text-sm sm:text-base whitespace-nowrap toy-text-outline-sm will-change-transform';
        el.style.left = '0';
        el.style.top = '0';
        el.style.color = pop.color;
        this.popupLayerEl.appendChild(el);
        this.popupNodes.set(pop.id, el);
      }
      if (el.textContent !== pop.text) el.textContent = pop.text;
      const x = ((_vec3.x + 1) / 2) * this.canvasW;
      const y = (-(_vec3.y - 1) / 2) * this.canvasH;
      const opacity = Math.max(0, 1 - Math.pow(pop.age / pop.maxAge, 1.8));
      el.style.opacity = opacity.toFixed(2);
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    }

    for (const [id, el] of this.popupNodes.entries()) {
      if (!alive.has(id)) {
        el.remove();
        this.popupNodes.delete(id);
      }
    }
    this.lastPopupsEmpty = this.popupNodes.size === 0;
  }

  private pushSnapshot() {
    this.callbacks.onSnapshot(this.sim.getSnapshot());
  }

  // ===== Main Loop (with software-WebGL afterDraw pacing) =====

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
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
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.min((now - this.lastFrameTime) / 1000, 0.05);
    this.lastFrameTime = now;
    const elapsedSec = now / 1000;

    if (this.appMode === 'title') {
      // Slow scenic mountain-valley diorama turntable pan framed cleanly inside the mountain bowl
      this.tourAngle += rawDt * 0.13;
      const isPortrait = this.canvasW / this.canvasH < 0.85;
      const radius = isPortrait ? 58 : 50;
      this.desiredCamPos.set(
        Math.sin(this.tourAngle) * radius,
        isPortrait ? 48 : 37,
        Math.cos(this.tourAngle) * radius,
      );
      this.desiredTarget.set(0, 1.0, 1.6);
      this.cameraRig.setPoseImmediate(this.desiredCamPos, this.desiredTarget);
    } else {
      // Exactly ONE frame-rate-independent camera update per animation frame!
      this.cameraRig.update(rawDt);

      // Advance simulation in active match
      if (this.appMode === 'playing' || this.appMode === 'gameover') {
        this.sim.step(rawDt);
        this.syncMeshes();
        // Throttle shadow map redraws strictly to active War combat (zero shadow cost while panning in Prep!)
        if (this.renderer.shadowMap.enabled && this.sim.phase === MatchPhase.War) {
          this.shadowFrameCounter += 1;
          const every = this.isTouchOrSmall ? 3 : 2;
          if (this.shadowFrameCounter >= every) {
            this.shadowFrameCounter = 0;
            this.renderer.shadowMap.needsUpdate = true;
          }
        }
      }
    }

    // Decaying trauma shake applied only for rendering so camera inertia never drifts or brakes
    const trauma = this.sim.shakeTrauma;
    this.shakeIntensity = Math.max(0, this.shakeIntensity - rawDt * 2.1);
    const shake = Math.max(trauma * trauma * 0.55, this.shakeIntensity * 0.72);
    if (shake > 0.005) {
      this.shakeOffset.set((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, 0);
      this.camera.position.add(this.shakeOffset);
    } else {
      this.shakeOffset.set(0, 0, 0);
    }

    this.animateVisuals(rawDt, elapsedSec);
    this.updateParticles(rawDt);
    this.projectPopups();

    this.renderer.render(this.scene, this.camera);
    if (this.shakeOffset.lengthSq() > 0) {
      this.camera.position.sub(this.shakeOffset);
    }
    if (!this.readyFired) {
      this.readyFired = true;
      this.callbacks.onSceneReady?.();
    }

    // Throttled HUD updates (~8Hz)
    this.snapshotAccum += rawDt;
    if (this.snapshotAccum >= 0.12 && this.appMode === 'playing') {
      this.snapshotAccum = 0;
      this.pushSnapshot();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('pointerleave', this.onPointerLeave);
    dom.removeEventListener('webglcontextlost', this.onContextLost);
    this.cameraRig.dispose();
    this.diorama?.dispose();
    this.playMatTex?.dispose();
    this.shadowTex.dispose();
    this.renderer.dispose();
    if (this.popupLayerEl.parentNode) this.popupLayerEl.parentNode.removeChild(this.popupLayerEl);
    if (dom.parentNode) dom.parentNode.removeChild(dom);
  }
}
