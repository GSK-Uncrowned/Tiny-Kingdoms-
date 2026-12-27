import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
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
  private controls: OrbitControls;
  private isSoftwareGl: boolean;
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
  private cameraTransition = false;
  private desiredCamPos = new THREE.Vector3(0, 36, 40);
  private desiredTarget = new THREE.Vector3(0, 0.5, 0);
  private disposed = false;
  private resizeObserver: ResizeObserver;
  private canvasW = 1280;
  private canvasH = 720;
  private shakeIntensity = 0;
  private readyFired = false;
  private lastCamReportPos = new THREE.Vector3();
  private lastCamReportTarget = new THREE.Vector3();
  private selectedPadPos: { x: number; z: number } | null = null;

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
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const rect = container.getBoundingClientRect();
    this.canvasW = Math.max(300, rect.width || window.innerWidth);
    this.canvasH = Math.max(200, rect.height || window.innerHeight);
    this.renderer.setSize(this.canvasW, this.canvasH);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // Scene & crisp sunlit mountain-valley sky + gentle aerial fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xd1e5f5);
    this.scene.fog = new THREE.Fog(0xd1e5f5, 86, 174);

    // Zero-dependency studio reflections via RoomEnvironment (gives glossy plastic roofs crisp speculars!)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.52;
    pmrem.dispose();

    // Isometric-feel Perspective Camera (aspect-aware FOV for mobile portrait!)
    const aspect = this.canvasW / this.canvasH;
    this.camera = new THREE.PerspectiveCamera(aspect < 0.85 ? 54 : 38, aspect, 0.5, 300);
    this.camera.position.set(34, 44, 52);

    // Touch-friendly Orbit/Pan/Zoom controls clamped inside the mountain-framed valley
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.screenSpacePanning = false;
    this.controls.minDistance = 16;
    this.controls.maxDistance = 104;
    this.controls.minPolarAngle = 0.35;
    this.controls.maxPolarAngle = Math.PI * 0.43;
    this.controls.target.set(0, 0.6, 0);
    this.controls.addEventListener('start', () => {
      this.cameraTransition = false;
      this.lastCamReportPos.copy(this.camera.position);
      this.lastCamReportTarget.copy(this.controls.target);
    });
    this.controls.addEventListener('change', () => {
      if (this.appMode !== 'playing' || !this.sim.isPractice) return;
      const movedCam = this.camera.position.distanceTo(this.lastCamReportPos);
      const movedTarget = this.controls.target.distanceTo(this.lastCamReportTarget);
      if (movedCam > 1.2 || movedTarget > 0.8) {
        this.callbacks.onPracticeAction?.({ type: 'camera_moved' });
      }
    });

    // Warm/cool 3-point sunlit tabletop lighting (calibrated for saturated plastic toys)
    const hemi = new THREE.HemisphereLight(0xeef6ff, 0x8ea466, 0.56);
    hemi.position.set(0, 60, 0);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff1d4, 1.38);
    key.position.set(32, 52, 26);
    key.castShadow = !this.isSoftwareGl;
    key.shadow.mapSize.width = 1024;
    key.shadow.mapSize.height = 1024;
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
    this.lastCamReportPos.copy(this.camera.position);
    this.lastCamReportTarget.copy(this.controls.target);
    this.pushSnapshot();
  }

  startPracticeMatch() {
    this.clearDynamicMeshes();
    this.buildTool = null;
    this.moveBuildingId = null;
    this.selectedPadPos = null;
    this.clearGhostPreview();
    this.callbacks.onBuildToolChange?.(null);
    this.sim.resetPractice();
    this.rebuildDiorama();
    this.syncMeshes();
    this.appMode = 'playing';
    this.focusGameplayCamera(true);
    this.lastCamReportPos.copy(this.camera.position);
    this.lastCamReportTarget.copy(this.controls.target);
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
      // Narrow portrait screens bias toward the Blue corner so the entire Keep & pocket fit cleanly
      const pull = Math.min(1.68, Math.max(1.12, 0.8 / Math.max(0.38, aspect)));
      this.desiredTarget.set(-8.5, 0.4, 8.2);
      this.desiredCamPos.set(-10.5, 62 * pull, 66 * pull);
    } else {
      this.desiredTarget.set(-1.5, 0.4, 4.8);
      this.desiredCamPos.set(-3.5, 56, 68);
    }
    if (immediate) {
      this.camera.position.copy(this.desiredCamPos);
      this.controls.target.copy(this.desiredTarget);
      this.controls.update();
      this.cameraTransition = false;
    } else {
      this.cameraTransition = true;
    }
  }

  focusOverviewCamera() {
    const aspect = this.canvasW / this.canvasH;
    const isPortrait = aspect < 0.85;
    this.cameraTransition = true;
    if (isPortrait) {
      const pull = Math.min(1.58, Math.max(1.0, 0.76 / Math.max(0.38, aspect)));
      this.desiredTarget.set(0, 0.4, 3.0);
      this.desiredCamPos.set(0, 66 * pull, 70 * pull);
    } else {
      this.desiredTarget.set(0, 0.4, 2.2);
      this.desiredCamPos.set(0, 58, 69);
    }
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

  setSimSpeed(speed: number) {
    this.sim.speed = speed;
    this.pushSnapshot();
  }

  setSoundMuted(muted: boolean) {
    toyAudio.setMuted(muted);
    this.pushSnapshot();
  }

  // ===== Pointer & Placement Interaction =====

  private updatePointerNdc(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
  }

  private raycastBoard(activeType: BuildingType | null): THREE.Vector3 | null {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const plane = activeType && BUILDING_DEFS[activeType].placement === 'wall'
      ? this.wallPlane
      : this.groundPlane;
    const hit = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(plane, hit) ? hit : null;
  }

  private onPointerDown = (e: PointerEvent) => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY, time: performance.now() };
    this.isDragging = false;
    this.updatePointerNdc(e);
  };

  private onPointerMove = (e: PointerEvent) => {
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (dx * dx + dy * dy > 36) {
      this.isDragging = true;
    }

    if (this.appMode !== 'playing') {
      this.ghostGroup.visible = false;
      return;
    }

    this.updatePointerNdc(e);
    const activeType = this.getActivePlacementType();
    if (!activeType) {
      this.ghostGroup.visible = false;
      this.hoveredTile = null;
      return;
    }

    const hit = this.raycastBoard(activeType);
    if (!hit) {
      this.ghostGroup.visible = false;
      return;
    }

    const { gx, gz } = worldToGrid(hit.x, hit.z);
    this.hoveredTile = { gx, gz };
    this.updateGhostAt(activeType, gx, gz);
  };

  private onPointerUp = (e: PointerEvent) => {
    if (this.appMode !== 'playing' || this.isDragging) return;
    const elapsed = performance.now() - this.pointerDownPos.time;
    if (elapsed > 450) return;

    this.updatePointerNdc(e);
    const activeType = this.getActivePlacementType();

    if (activeType) {
      const hit = this.raycastBoard(activeType);
      if (!hit) return;
      const { gx, gz } = worldToGrid(hit.x, hit.z);
      this.tryCommitPlacement(activeType, gx, gz);
      return;
    }

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const candidates: THREE.Object3D[] = [];
    for (const [, group] of this.buildingMeshes) {
      candidates.push(group);
    }
    const hits = this.raycaster.intersectObjects(candidates, true);
    if (hits.length > 0) {
      let obj: THREE.Object3D | null = hits[0].object;
      while (obj && obj.userData.buildingId === undefined) {
        obj = obj.parent;
      }
      if (obj && typeof obj.userData.buildingId === 'number') {
        this.sim.selectedBuildingId = obj.userData.buildingId;
        this.pushSnapshot();
        return;
      }
    }

    this.sim.selectedBuildingId = null;
    this.pushSnapshot();
  };

  private onPointerLeave = () => {
    this.hoveredTile = null;
    this.ghostGroup.visible = false;
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    this.callbacks.onToast?.('WebGL context lost — reload to restore 3D view');
  };

  private getActivePlacementType(): BuildingType | null {
    if (this.buildTool) return this.buildTool;
    if (this.moveBuildingId !== null) {
      const b = this.sim.buildings.find((item) => item.id === this.moveBuildingId);
      return b?.type ?? null;
    }
    return null;
  }

  private setGhostPreview(type: BuildingType) {
    this.clearGhostPreview();
    this.ghostType = type;
    const palette = TEAM_PALETTES[this.sim.humanTeam];
    this.ghostPreview = createBuildingMesh(type, 1, palette, this.mats, this.shadowTex);
    this.ghostPreview.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        mesh.material = new THREE.MeshStandardMaterial({
          color: 0x86efac,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
        });
      }
    });
    this.ghostGroup.add(this.ghostPreview);
    if (this.hoveredTile) {
      this.updateGhostAt(type, this.hoveredTile.gx, this.hoveredTile.gz);
    }
  }

  private clearGhostPreview() {
    if (this.ghostPreview) {
      this.ghostGroup.remove(this.ghostPreview);
      this.ghostPreview = null;
    }
    this.ghostType = null;
    this.ghostGroup.visible = false;
  }

  private updateGhostAt(type: BuildingType, gx: number, gz: number) {
    if (gx < 0 || gz < 0 || gx >= GRID_SIZE || gz >= GRID_SIZE) {
      this.ghostGroup.visible = false;
      return;
    }
    const world = gridToWorld(gx, gz);
    const y = groundHeightAt(world.x, world.z) + (BUILDING_DEFS[type].placement === 'wall' ? WALL_MOUNT_HEIGHT : 0);
    this.ghostGroup.position.set(world.x, y, world.z);

    this.ghostValid = canPlaceBuilding(
      this.sim,
      this.sim.humanTeam,
      type,
      gx,
      gz,
      this.moveBuildingId ?? undefined,
    );

    const ringMat = this.ghostRing.material as THREE.MeshBasicMaterial;
    ringMat.color.setHex(this.ghostValid ? 0x22c55e : 0xef4444);

    if (this.ghostPreview) {
      this.ghostPreview.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mat = (child as THREE.Mesh).material as THREE.MeshStandardMaterial;
          mat.color.setHex(this.ghostValid ? 0x86efac : 0xfca5a5);
        }
      });
    }
    this.ghostGroup.visible = true;
  }

  private tryCommitPlacement(type: BuildingType, gx: number, gz: number) {
    if (!canPlaceBuilding(this.sim, this.sim.humanTeam, type, gx, gz, this.moveBuildingId ?? undefined)) {
      this.callbacks.onToast?.('Cannot place here');
      return;
    }

    if (this.moveBuildingId !== null) {
      const moved = this.sim.moveBuilding(this.sim.humanTeam, this.moveBuildingId, gx, gz);
      if (moved.ok) {
        this.sim.selectedBuildingId = this.moveBuildingId;
        this.moveBuildingId = null;
        this.clearGhostPreview();
        this.syncMeshes();
        this.pushSnapshot();
      } else {
        this.callbacks.onToast?.(moved.reason ?? 'Move failed');
      }
      return;
    }

    const res = this.sim.placeBuildingAt(this.sim.humanTeam, type, gx, gz);
    if (res.ok) {
      this.buildTool = null;
      this.clearGhostPreview();
      this.callbacks.onBuildToolChange?.(null);
      if (res.id) this.sim.selectedBuildingId = res.id;
      this.syncMeshes();
      this.callbacks.onPracticeAction?.({ type: 'built' });
      this.pushSnapshot();
    } else {
      this.callbacks.onToast?.(res.reason ?? 'Build failed');
    }
  }

  // ===== Simulation Events & Particles =====

  private handleSimEvent(ev: GameEvent) {
    switch (ev.type) {
      case 'explosion':
        this.spawnBurst(ev.x, ev.y ?? 0.6, ev.z, ev.color ?? 0xf97316, 18, 7.5);
        this.shakeIntensity = Math.max(this.shakeIntensity, ev.intensity ?? 0.45);
        toyAudio.playExplosion?.();
        break;
      case 'hit':
        this.spawnBurst(ev.x, ev.y ?? 0.5, ev.z, ev.color ?? 0xfacc15, 6, 4.2);
        break;
      case 'death':
        this.spawnBurst(ev.x, ev.y ?? 0.4, ev.z, ev.color ?? 0xe2e8f0, 12, 5.5);
        break;
      case 'toast':
        if (ev.message) this.callbacks.onToast?.(ev.message);
        break;
    }
  }

  private spawnBurst(x: number, y: number, z: number, color: number, count: number, speed: number) {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.55;
      const spd = speed * (0.4 + Math.random() * 0.8);

      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = Math.cos(theta) * Math.sin(phi) * spd;
      p.vy = Math.cos(phi) * spd + 1.8;
      p.vz = Math.sin(theta) * Math.sin(phi) * spd;
      p.rx = Math.random() * Math.PI;
      p.ry = Math.random() * Math.PI;
      p.vrx = (Math.random() - 0.5) * 12;
      p.vry = (Math.random() - 0.5) * 12;
      p.size = 0.14 + Math.random() * 0.22;
      p.life = 0;
      p.maxLife = 0.35 + Math.random() * 0.45;
      p.color = color;
    }
  }

  private updateParticles(dt: number) {
    let dirty = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;

      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }

      p.vy -= 16.5 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.05, p.y + p.vy * dt);
      p.z += p.vz * dt;
      p.rx += p.vrx * dt;
      p.ry += p.vry * dt;

      const t = 1 - p.life / p.maxLife;
      const s = p.size * t;
      _vec3.set(p.x, p.y, p.z);
      _euler.set(p.rx, p.ry, 0);
      _quat.setFromEuler(_euler);
      _scale.set(s, s, s);
      _mat4.compose(_vec3, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _color.setHex(p.color));
    }
    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) {
        this.particleMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  // ===== Scene Sync =====

  private clearDynamicMeshes() {
    for (const [, g] of this.buildingMeshes) this.scene.remove(g);
    this.buildingMeshes.clear();

    for (const [, g] of this.unitMeshes) this.scene.remove(g);
    this.unitMeshes.clear();

    for (const [, m] of this.projectileMeshes) this.scene.remove(m);
    this.projectileMeshes.clear();
  }

  private syncMeshes() {
    const aliveBuildings = new Set<number>();
    for (const b of this.sim.buildings) {
      aliveBuildings.add(b.id);
      let group = this.buildingMeshes.get(b.id);
      if (!group || group.userData.type !== b.type || group.userData.level !== b.level) {
        if (group) this.scene.remove(group);
        group = createBuildingMesh(b.type, b.level, TEAM_PALETTES[b.team], this.mats, this.shadowTex);
        group.userData.buildingId = b.id;
        group.userData.type = b.type;
        group.userData.level = b.level;
        this.scene.add(group);
        this.buildingMeshes.set(b.id, group);
      }
      const pos = gridToWorld(b.gx, b.gz);
      const y = groundHeightAt(pos.x, pos.z) + (BUILDING_DEFS[b.type].placement === 'wall' ? WALL_MOUNT_HEIGHT : 0);
      group.position.set(pos.x, y, pos.z);
    }
    for (const [id, group] of this.buildingMeshes) {
      if (!aliveBuildings.has(id)) {
        this.scene.remove(group);
        this.buildingMeshes.delete(id);
      }
    }

    const selected = this.sim.selectedBuildingId
      ? this.sim.buildings.find((b) => b.id === this.sim.selectedBuildingId)
      : null;
    if (selected) {
      const pos = gridToWorld(selected.gx, selected.gz);
      this.selectionRing.position.set(pos.x, groundHeightAt(pos.x, pos.z) + 0.09, pos.z);
      this.selectionRing.visible = true;
    } else {
      this.selectionRing.visible = false;
    }

    const aliveUnits = new Set<number>();
    for (const u of this.sim.units) {
      aliveUnits.add(u.id);
      let group = this.unitMeshes.get(u.id);
      if (!group) {
        group = createUnitMesh(u.type, TEAM_PALETTES[u.team], this.mats, this.shadowTex);
        this.scene.add(group);
        this.unitMeshes.set(u.id, group);
      }
      const y = groundHeightAt(u.x, u.z);
      group.position.set(u.x, y, u.z);
      if (typeof u.yaw === 'number') group.rotation.y = u.yaw;
    }
    for (const [id, group] of this.unitMeshes) {
      if (!aliveUnits.has(id)) {
        this.scene.remove(group);
        this.unitMeshes.delete(id);
      }
    }

    const aliveProjs = new Set<number>();
    for (const p of this.sim.projectiles) {
      aliveProjs.add(p.id);
      let mesh = this.projectileMeshes.get(p.id);
      if (!mesh) {
        const geo = this.projGeos[p.kind] ?? this.projGeos.orb;
        const mat = this.projMats[p.kind] ?? this.projMats.orb;
        mesh = new THREE.Mesh(geo, mat);
        this.scene.add(mesh);
        this.projectileMeshes.set(p.id, mesh);
      }
      mesh.position.set(p.x, p.y, p.z);
      if (p.vx !== undefined && p.vz !== undefined) {
        mesh.rotation.y = Math.atan2(p.vx, p.vz);
      }
    }
    for (const [id, mesh] of this.projectileMeshes) {
      if (!aliveProjs.has(id)) {
        this.scene.remove(mesh);
        this.projectileMeshes.delete(id);
      }
    }
  }

  // ===== Loop, Resize, Snapshot & Cleanup =====

  private handleResize() {
    if (this.disposed) return;
    const rect = this.container.getBoundingClientRect();
    this.canvasW = Math.max(300, rect.width || window.innerWidth);
    this.canvasH = Math.max(200, rect.height || window.innerHeight);
    const aspect = this.canvasW / this.canvasH;
    this.camera.fov = aspect < 0.85 ? 54 : 38;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.canvasW, this.canvasH);
  }

  private pushSnapshot() {
    const snap = this.sim.getSnapshot();
    if (snap.phase === MatchPhase.GameOver && this.appMode === 'playing') {
      this.appMode = 'gameover';
    }
    this.callbacks.onSnapshot(snap);
  }

  private tick = () => {
    if (this.disposed) return;
    this.frameId = requestAnimationFrame(this.tick);

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    if (this.appMode === 'title') {
      this.tourAngle += dt * 0.14;
      const radius = 64;
      this.camera.position.set(
        Math.cos(this.tourAngle) * radius,
        42,
        Math.sin(this.tourAngle) * radius,
      );
      this.controls.target.set(0, 0.5, 0);
    } else if (this.cameraTransition) {
      const lerp = 1 - Math.exp(-7 * dt);
      this.camera.position.lerp(this.desiredCamPos, lerp);
      this.controls.target.lerp(this.desiredTarget, lerp);
      if (this.camera.position.distanceTo(this.desiredCamPos) < 0.15) {
        this.cameraTransition = false;
      }
    }

    if (this.appMode === 'playing') {
      this.sim.step(dt);
      this.syncMeshes();

      this.snapshotAccum += dt;
      if (this.snapshotAccum >= 0.12) {
        this.snapshotAccum = 0;
        this.pushSnapshot();
      }
    }

    this.updateParticles(dt);

    if (this.shakeIntensity > 0.001) {
      _vec3.set(
        (Math.random() - 0.5) * this.shakeIntensity,
        (Math.random() - 0.5) * this.shakeIntensity * 0.5,
        (Math.random() - 0.5) * this.shakeIntensity,
      );
      this.camera.position.add(_vec3);
      this.shakeIntensity *= Math.exp(-10 * dt);
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    if (!this.readyFired) {
      this.readyFired = true;
      this.callbacks.onSceneReady?.();
    }
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    this.resizeObserver.disconnect();

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('pointerleave', this.onPointerLeave);
    dom.removeEventListener('webglcontextlost', this.onContextLost);

    this.controls.dispose();
    this.clearDynamicMeshes();
    this.playMatTex?.dispose();
    this.shadowTex.dispose();
    for (const key of Object.keys(this.curtainTextures) as TeamId[]) {
      this.curtainTextures[key].dispose();
    }
    for (const geo of Object.values(this.projGeos)) geo.dispose();
    for (const mat of Object.values(this.projMats)) mat.dispose();
    this.particleMesh.geometry.dispose();
    (this.particleMesh.material as THREE.Material).dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}