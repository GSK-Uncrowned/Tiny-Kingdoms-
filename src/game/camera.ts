import * as THREE from 'three';

export interface CameraLimits {
  minDistance: number;
  maxDistance: number;
  minPolarAngle: number;
  maxPolarAngle: number;
  targetBoundX: number;
  targetBoundZ: number;
  maxHorizRadius: number;
  isSoftwareGl: boolean;
}

export interface CameraPose {
  targetX: number;
  targetY: number;
  targetZ: number;
  theta: number; // azimuth around +Y (radians)
  phi: number; // polar from +Y (radians)
  radius: number;
}

export interface CameraVelocities {
  panX: number;
  panZ: number;
  theta: number;
  phi: number;
  zoom: number;
}

export interface CameraFrameInput {
  panX: number;
  panZ: number;
  dTheta: number;
  dPhi: number;
  dZoom: number; // additive radius delta
  dragging: boolean;
}

const PAN_FRICTION = 7.5;
const ORBIT_FRICTION = 8.2;
const ZOOM_FRICTION = 10.5;
const VELOCITY_EPS = 0.015;
const ANGULAR_EPS = 0.002;
const ZOOM_EPS = 0.015;

/**
 * Pure frame-rate-independent camera kinematics step.
 * Works identically at 30Hz, 60Hz, 90Hz, 120Hz, or jittery variable frame times.
 * Enforces valley bounds and mountain-clearance polar limits WITHOUT oscillating.
 */
export function stepCameraState(
  pose: CameraPose,
  vel: CameraVelocities,
  input: CameraFrameInput,
  dt: number,
  limits: CameraLimits,
): boolean {
  const safeDt = Math.max(0.001, Math.min(dt, 0.05));
  const prevTargetX = pose.targetX;
  const prevTargetZ = pose.targetZ;
  const prevTheta = pose.theta;
  const prevPhi = pose.phi;
  const prevRadius = pose.radius;

  // Apply direct 1:1 pending input accumulated since last rAF (never mutating per raw pointermove!)
  if (input.panX !== 0 || input.panZ !== 0) {
    pose.targetX += input.panX;
    pose.targetZ += input.panZ;
  }
  if (input.dTheta !== 0 || input.dPhi !== 0) {
    pose.theta += input.dTheta;
    pose.phi += input.dPhi;
  }
  if (input.dZoom !== 0) {
    pose.radius += input.dZoom;
  }

  // Smooth exponential coasting (only when not actively dragging, or disabled on software WebGL)
  if (!limits.isSoftwareGl) {
    const panDecay = Math.exp(-PAN_FRICTION * safeDt);
    const orbitDecay = Math.exp(-ORBIT_FRICTION * safeDt);
    const zoomDecay = Math.exp(-ZOOM_FRICTION * safeDt);

    if (!input.dragging) {
      if (vel.panX !== 0 || vel.panZ !== 0) {
        // Exact analytical integral of v0 * exp(-k * t) over [0, dt] -> identical distance at any FPS!
        const panStep = (1 - panDecay) / PAN_FRICTION;
        pose.targetX += vel.panX * panStep;
        pose.targetZ += vel.panZ * panStep;
        vel.panX *= panDecay;
        vel.panZ *= panDecay;
        if (Math.hypot(vel.panX, vel.panZ) < VELOCITY_EPS) {
          vel.panX = 0;
          vel.panZ = 0;
        }
      }

      if (vel.theta !== 0 || vel.phi !== 0) {
        const orbitStep = (1 - orbitDecay) / ORBIT_FRICTION;
        pose.theta += vel.theta * orbitStep;
        pose.phi += vel.phi * orbitStep;
        vel.theta *= orbitDecay;
        vel.phi *= orbitDecay;
        if (Math.abs(vel.theta) < ANGULAR_EPS) vel.theta = 0;
        if (Math.abs(vel.phi) < ANGULAR_EPS) vel.phi = 0;
      }
    }

    // Zoom inertia runs smoothly for both wheel notches and pinch releases
    if (vel.zoom !== 0) {
      const zoomStep = (1 - zoomDecay) / ZOOM_FRICTION;
      pose.radius += vel.zoom * zoomStep;
      vel.zoom *= zoomDecay;
      if (Math.abs(vel.zoom) < ZOOM_EPS) vel.zoom = 0;
    }
  } else {
    vel.panX = 0;
    vel.panZ = 0;
    vel.theta = 0;
    vel.phi = 0;
    vel.zoom = 0;
  }

  // Clamp valley target & zero ONLY the outward velocity component so edges feel soft, never stuttery
  if (pose.targetX > limits.targetBoundX) {
    pose.targetX = limits.targetBoundX;
    if (vel.panX > 0) vel.panX = 0;
  } else if (pose.targetX < -limits.targetBoundX) {
    pose.targetX = -limits.targetBoundX;
    if (vel.panX < 0) vel.panX = 0;
  }

  if (pose.targetZ > limits.targetBoundZ) {
    pose.targetZ = limits.targetBoundZ;
    if (vel.panZ > 0) vel.panZ = 0;
  } else if (pose.targetZ < -limits.targetBoundZ) {
    pose.targetZ = -limits.targetBoundZ;
    if (vel.panZ < 0) vel.panZ = 0;
  }

  // Clamp zoom radius & stop outward zoom momentum cleanly at the limits
  if (pose.radius < limits.minDistance) {
    pose.radius = limits.minDistance;
    if (vel.zoom < 0) vel.zoom = 0;
  } else if (pose.radius > limits.maxDistance) {
    pose.radius = limits.maxDistance;
    if (vel.zoom > 0) vel.zoom = 0;
  }

  // Clamp polar angle inside safe overhead band
  if (pose.phi < limits.minPolarAngle) {
    pose.phi = limits.minPolarAngle;
    if (vel.phi < 0) vel.phi = 0;
  } else if (pose.phi > limits.maxPolarAngle) {
    pose.phi = limits.maxPolarAngle;
    if (vel.phi > 0) vel.phi = 0;
  }

  // Enforce mountain-bowl clearance right in spherical space (zero position snapping fight!)
  const sinP = Math.sin(pose.phi);
  const cosP = Math.cos(pose.phi);
  const camX = pose.targetX + pose.radius * sinP * Math.sin(pose.theta);
  const camZ = pose.targetZ + pose.radius * sinP * Math.cos(pose.theta);
  const horiz = Math.hypot(camX, camZ);
  const minClearY = horiz > 26 ? Math.max(12, (horiz - 22) * 0.72) : 10;
  const minRelY = minClearY - pose.targetY;
  if (pose.radius * cosP < minRelY && pose.radius > 0.001) {
    const safeCos = Math.max(0.05, Math.min(1, minRelY / pose.radius));
    const maxSafePhi = Math.max(limits.minPolarAngle, Math.acos(safeCos));
    if (pose.phi > maxSafePhi) {
      pose.phi = maxSafePhi;
      if (vel.phi > 0) vel.phi = 0;
    }
  }

  // If camera still extends past outer ridge ring horizontally, gently cap radius (never fighting target!)
  const adjSinP = Math.sin(pose.phi);
  const adjX = pose.targetX + pose.radius * adjSinP * Math.sin(pose.theta);
  const adjZ = pose.targetZ + pose.radius * adjSinP * Math.cos(pose.theta);
  const adjHoriz = Math.hypot(adjX, adjZ);
  if (adjHoriz > limits.maxHorizRadius && adjHoriz > 0.001) {
    const excess = adjHoriz - limits.maxHorizRadius;
    pose.radius = Math.max(limits.minDistance, pose.radius - excess);
  }

  return (
    Math.abs(pose.targetX - prevTargetX) > 1e-5 ||
    Math.abs(pose.targetZ - prevTargetZ) > 1e-5 ||
    Math.abs(pose.theta - prevTheta) > 1e-5 ||
    Math.abs(pose.phi - prevPhi) > 1e-5 ||
    Math.abs(pose.radius - prevRadius) > 1e-5
  );
}

interface VelocitySample {
  time: number;
  panX: number;
  panZ: number;
  theta: number;
  phi: number;
}

export interface TabletopCameraOptions {
  minDistance: number;
  maxDistance: number;
  minPolarAngle: number;
  maxPolarAngle: number;
  targetBoundX: number;
  targetBoundZ: number;
  maxHorizRadius: number;
  isSoftwareGl: boolean;
  onUserMove?: () => void;
}

/**
 * Silky-smooth mobile & desktop tabletop camera controller.
 * - Accumulates raw pointer/touch/wheel deltas without EVER calling lookAt/render in input handlers.
 * - Runs exactly ONE frame-rate-independent update(dt) per animation frame.
 * - Smoothly averages the last ~60ms of touch velocity for jitter-free coasting after finger lift.
 * - Gestures:
 *   - 1-finger touch / left-drag: ground-locked pan
 *   - 2-finger touch: pinch zoom + twist orbit + pan
 *   - Right-drag / Middle-drag / Shift+left-drag: orbit
 *   - Mouse wheel: smooth zoom
 */
export class TabletopCameraController {
  private camera: THREE.PerspectiveCamera;
  private dom: HTMLElement;
  private limits: CameraLimits;
  private onUserMove?: () => void;

  public pose: CameraPose = {
    targetX: 0,
    targetY: 0.4,
    targetZ: 0,
    theta: 0,
    phi: 0.78,
    radius: 52,
  };
  private vel: CameraVelocities = { panX: 0, panZ: 0, theta: 0, phi: 0, zoom: 0 };

  // Smooth transition target (for Prep/War/Reset camera glides)
  private transitioning = false;
  private goalPose: CameraPose = { ...this.pose };

  // Pending deltas accumulated between rAF frames
  private pendingPanX = 0;
  private pendingPanZ = 0;
  private pendingTheta = 0;
  private pendingPhi = 0;
  private pendingZoom = 0;

  // Pointer tracking
  private pointers = new Map<number, { x: number; y: number }>();
  private primaryMode: 'none' | 'pan' | 'orbit' = 'none';
  private dragDistPx = 0;
  private userReportedMove = false;
  private lastPinchDist = 0;
  private lastPinchAngle = 0;
  private lastMidX = 0;
  private lastMidY = 0;
  private samples: VelocitySample[] = [];
  private disposed = false;

  // Reusable scratch values
  private _targetVec = new THREE.Vector3();

  constructor(camera: THREE.PerspectiveCamera, dom: HTMLElement, opts: TabletopCameraOptions) {
    this.camera = camera;
    this.dom = dom;
    this.onUserMove = opts.onUserMove;
    this.limits = {
      minDistance: opts.minDistance,
      maxDistance: opts.maxDistance,
      minPolarAngle: opts.minPolarAngle,
      maxPolarAngle: opts.maxPolarAngle,
      targetBoundX: opts.targetBoundX,
      targetBoundZ: opts.targetBoundZ,
      maxHorizRadius: opts.maxHorizRadius,
      isSoftwareGl: opts.isSoftwareGl,
    };

    dom.addEventListener('pointerdown', this.onPointerDown, { passive: true });
    window.addEventListener('pointermove', this.onPointerMove, { passive: true });
    window.addEventListener('pointerup', this.onPointerUp, { passive: true });
    window.addEventListener('pointercancel', this.onPointerUp, { passive: true });
    dom.addEventListener('wheel', this.onWheel, { passive: false });
    dom.addEventListener('contextmenu', this.onContextMenu);
  }

  resetUserMoveFlag() {
    this.userReportedMove = false;
  }

  setLimits(patch: Partial<CameraLimits>) {
    Object.assign(this.limits, patch);
  }

  setPoseImmediate(camPos: THREE.Vector3, target: THREE.Vector3) {
    this.transitioning = false;
    this.vel.panX = 0;
    this.vel.panZ = 0;
    this.vel.theta = 0;
    this.vel.phi = 0;
    this.vel.zoom = 0;
    this.pendingPanX = 0;
    this.pendingPanZ = 0;
    this.pendingTheta = 0;
    this.pendingPhi = 0;
    this.pendingZoom = 0;
    this.cartesianToPose(camPos, target, this.pose);
    // Apply bounds cleanly once
    stepCameraState(
      this.pose,
      this.vel,
      { panX: 0, panZ: 0, dTheta: 0, dPhi: 0, dZoom: 0, dragging: false },
      1 / 60,
      this.limits,
    );
    this.applyPoseToCamera();
  }

  transitionTo(camPos: THREE.Vector3, target: THREE.Vector3) {
    this.vel.panX = 0;
    this.vel.panZ = 0;
    this.vel.theta = 0;
    this.vel.phi = 0;
    this.vel.zoom = 0;
    this.cartesianToPose(camPos, target, this.goalPose);
    this.transitioning = true;
  }

  update(dt: number) {
    const safeDt = Math.max(0.001, Math.min(dt, 0.05));

    if (this.transitioning) {
      const alpha = 1 - Math.exp(-6.2 * safeDt);
      this.pose.targetX = THREE.MathUtils.lerp(this.pose.targetX, this.goalPose.targetX, alpha);
      this.pose.targetY = THREE.MathUtils.lerp(this.pose.targetY, this.goalPose.targetY, alpha);
      this.pose.targetZ = THREE.MathUtils.lerp(this.pose.targetZ, this.goalPose.targetZ, alpha);
      this.pose.radius = THREE.MathUtils.lerp(this.pose.radius, this.goalPose.radius, alpha);
      this.pose.phi = THREE.MathUtils.lerp(this.pose.phi, this.goalPose.phi, alpha);

      // Shortest angular interpolation for azimuth
      let dTheta = this.goalPose.theta - this.pose.theta;
      while (dTheta > Math.PI) dTheta -= Math.PI * 2;
      while (dTheta < -Math.PI) dTheta += Math.PI * 2;
      this.pose.theta += dTheta * alpha;

      const dist =
        Math.hypot(this.pose.targetX - this.goalPose.targetX, this.pose.targetZ - this.goalPose.targetZ) +
        Math.abs(this.pose.radius - this.goalPose.radius) +
        Math.abs(dTheta) * 10 +
        Math.abs(this.pose.phi - this.goalPose.phi) * 10;
      if (dist < 0.08) {
        this.pose = { ...this.goalPose };
        this.transitioning = false;
      }
    }

    const input: CameraFrameInput = {
      panX: this.pendingPanX,
      panZ: this.pendingPanZ,
      dTheta: this.pendingTheta,
      dPhi: this.pendingPhi,
      dZoom: this.pendingZoom,
      dragging: this.pointers.size > 0,
    };
    this.pendingPanX = 0;
    this.pendingPanZ = 0;
    this.pendingTheta = 0;
    this.pendingPhi = 0;
    this.pendingZoom = 0;

    stepCameraState(this.pose, this.vel, input, safeDt, this.limits);
    this.applyPoseToCamera();
  }

  private cartesianToPose(camPos: THREE.Vector3, target: THREE.Vector3, out: CameraPose) {
    out.targetX = target.x;
    out.targetY = target.y;
    out.targetZ = target.z;
    const dx = camPos.x - target.x;
    const dy = camPos.y - target.y;
    const dz = camPos.z - target.z;
    const radius = Math.max(0.001, Math.hypot(dx, dy, dz));
    out.radius = THREE.MathUtils.clamp(radius, this.limits.minDistance, this.limits.maxDistance);
    out.phi = THREE.MathUtils.clamp(
      Math.acos(THREE.MathUtils.clamp(dy / radius, -1, 1)),
      this.limits.minPolarAngle,
      this.limits.maxPolarAngle,
    );
    out.theta = Math.atan2(dx, dz);
  }

  private applyPoseToCamera() {
    const sinP = Math.sin(this.pose.phi);
    const cosP = Math.cos(this.pose.phi);
    this.camera.position.set(
      this.pose.targetX + this.pose.radius * sinP * Math.sin(this.pose.theta),
      this.pose.targetY + this.pose.radius * cosP,
      this.pose.targetZ + this.pose.radius * sinP * Math.cos(this.pose.theta),
    );
    this._targetVec.set(this.pose.targetX, this.pose.targetY, this.pose.targetZ);
    this.camera.lookAt(this._targetVec);
  }

  private screenDeltaToGroundPan(dxPx: number, dyPx: number): [number, number] {
    const h = Math.max(200, this.dom.clientHeight || window.innerHeight);
    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    // Exact ground-plane scale factor so terrain sticks 1:1 beneath the player's finger!
    const worldPerPx = (2 * this.pose.radius * Math.tan(fovRad * 0.5)) / h;
    const forwardTiltScale = 1 / Math.max(0.32, Math.cos(this.pose.phi));
    const rightScale = worldPerPx;
    const fwdScale = worldPerPx * Math.min(2.1, forwardTiltScale * 0.85);

    const cosT = Math.cos(this.pose.theta);
    const sinT = Math.sin(this.pose.theta);
    // Right axis in XZ plane = (cosT, -sinT); Forward (toward top of screen) = (-sinT, -cosT)
    const worldDx = -dxPx * rightScale * cosT - dyPx * fwdScale * sinT;
    const worldDz = dxPx * rightScale * sinT - dyPx * fwdScale * cosT;
    return [worldDx, worldDz];
  }

  private recordSample(panX: number, panZ: number, theta: number, phi: number) {
    const now = performance.now();
    this.samples.push({ time: now, panX, panZ, theta, phi });
    const cutoff = now - 85;
    while (this.samples.length > 1 && this.samples[0].time < cutoff) {
      this.samples.shift();
    }
  }

  private launchVelocityFromSamples() {
    if (this.samples.length < 2) {
      this.samples.length = 0;
      return;
    }
    const now = performance.now();
    const recent = this.samples.filter((s) => now - s.time <= 95);
    this.samples.length = 0;
    if (recent.length === 0) return;

    const firstTime = recent[0].time;
    const elapsedSec = Math.max(0.016, (now - firstTime) / 1000);
    let sumPanX = 0;
    let sumPanZ = 0;
    let sumTheta = 0;
    let sumPhi = 0;
    for (const s of recent) {
      sumPanX += s.panX;
      sumPanZ += s.panZ;
      sumTheta += s.theta;
      sumPhi += s.phi;
    }

    // Clamp max fling speeds so energetic swipes feel crisp and controllable
    const maxPanSpeed = 75;
    const vx = sumPanX / elapsedSec;
    const vz = sumPanZ / elapsedSec;
    const panSpd = Math.hypot(vx, vz);
    if (panSpd > maxPanSpeed) {
      const s = maxPanSpeed / panSpd;
      this.vel.panX = vx * s;
      this.vel.panZ = vz * s;
    } else if (panSpd > 0.6) {
      this.vel.panX = vx;
      this.vel.panZ = vz;
    }

    const vTheta = THREE.MathUtils.clamp(sumTheta / elapsedSec, -4.5, 4.5);
    const vPhi = THREE.MathUtils.clamp(sumPhi / elapsedSec, -2.5, 2.5);
    if (Math.abs(vTheta) > 0.08) this.vel.theta = vTheta;
    if (Math.abs(vPhi) > 0.08) this.vel.phi = vPhi;
  }

  private onPointerDown = (e: PointerEvent) => {
    if (this.disposed) return;
    // Stop active momentum or transition the instant the user touches down
    this.transitioning = false;
    this.vel.panX = 0;
    this.vel.panZ = 0;
    this.vel.theta = 0;
    this.vel.phi = 0;
    this.vel.zoom = 0;
    this.samples.length = 0;

    if (this.pointers.size === 0) {
      this.dragDistPx = 0;
      if (e.pointerType === 'touch') {
        this.primaryMode = 'pan';
      } else if (e.button === 2 || e.button === 1 || e.shiftKey) {
        this.primaryMode = 'orbit';
      } else {
        this.primaryMode = 'pan';
      }
    }

    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (this.pointers.size === 2) {
      const [a, b] = Array.from(this.pointers.values());
      this.lastPinchDist = Math.hypot(b.x - a.x, b.y - a.y);
      this.lastPinchAngle = Math.atan2(b.y - a.y, b.x - a.x);
      this.lastMidX = (a.x + b.x) * 0.5;
      this.lastMidY = (a.y + b.y) * 0.5;
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.disposed || !this.pointers.has(e.pointerId)) return;
    const prev = this.pointers.get(e.pointerId)!;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    prev.x = e.clientX;
    prev.y = e.clientY;

    if (this.pointers.size === 1) {
      this.dragDistPx += Math.hypot(dx, dy);
      if (this.dragDistPx > 10 && !this.userReportedMove) {
        this.userReportedMove = true;
        this.onUserMove?.();
      }

      if (this.primaryMode === 'pan') {
        const [wx, wz] = this.screenDeltaToGroundPan(dx, dy);
        this.pendingPanX += wx;
        this.pendingPanZ += wz;
        this.recordSample(wx, wz, 0, 0);
      } else if (this.primaryMode === 'orbit') {
        const h = Math.max(240, this.dom.clientHeight || window.innerHeight);
        const dTheta = -(dx / h) * Math.PI * 1.45;
        const dPhi = -(dy / h) * Math.PI * 1.05;
        this.pendingTheta += dTheta;
        this.pendingPhi += dPhi;
        this.recordSample(0, 0, dTheta, dPhi);
      }
      return;
    }

    if (this.pointers.size >= 2) {
      const [a, b] = Array.from(this.pointers.values());
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      const midX = (a.x + b.x) * 0.5;
      const midY = (a.y + b.y) * 0.5;

      // Two-finger pan
      const [wx, wz] = this.screenDeltaToGroundPan(midX - this.lastMidX, midY - this.lastMidY);
      this.pendingPanX += wx;
      this.pendingPanZ += wz;

      // Pinch zoom (proportional to current distance for natural feel)
      if (this.lastPinchDist > 8 && dist > 8) {
        const scaleRatio = this.lastPinchDist / dist;
        const dRadius = this.pose.radius * (scaleRatio - 1);
        this.pendingZoom += THREE.MathUtils.clamp(dRadius, -12, 12);
      }

      // Two-finger twist orbit (smooth with tiny dead-zone so straight pinch never drifts)
      let dAngle = angle - this.lastPinchAngle;
      while (dAngle > Math.PI) dAngle -= Math.PI * 2;
      while (dAngle < -Math.PI) dAngle += Math.PI * 2;
      if (Math.abs(dAngle) > 0.0025) {
        this.pendingTheta += dAngle * 1.1;
      }

      if (!this.userReportedMove) {
        this.userReportedMove = true;
        this.onUserMove?.();
      }

      this.lastPinchDist = dist;
      this.lastPinchAngle = angle;
      this.lastMidX = midX;
      this.lastMidY = midY;
      this.recordSample(wx, wz, Math.abs(dAngle) > 0.0025 ? dAngle * 1.1 : 0, 0);
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.delete(e.pointerId);

    if (this.pointers.size === 1) {
      // Smoothly re-anchor single finger after lifting second finger (zero camera jump!)
      this.samples.length = 0;
      this.primaryMode = 'pan';
      return;
    }

    if (this.pointers.size === 0) {
      // Only launch fling inertia if user genuinely dragged (ignore quick taps!)
      if (this.dragDistPx > 8 && !this.limits.isSoftwareGl) {
        this.launchVelocityFromSamples();
      } else {
        this.samples.length = 0;
      }
      this.primaryMode = 'none';
    }
  };

  private onWheel = (e: WheelEvent) => {
    if (this.disposed) return;
    e.preventDefault();
    this.transitioning = false;
    if (!this.userReportedMove) {
      this.userReportedMove = true;
      this.onUserMove?.();
    }
    // Smooth velocity-based wheel zoom (feels like a trackpad even on notched mouse wheels)
    const dir = Math.sign(e.deltaY);
    const mag = Math.min(Math.abs(e.deltaY), 160) / 100;
    const impulse = dir * mag * this.pose.radius * 1.4;
    if (this.limits.isSoftwareGl) {
      this.pendingZoom += impulse * 0.14;
    } else {
      this.vel.zoom = THREE.MathUtils.clamp(this.vel.zoom + impulse, -95, 95);
    }
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  dispose() {
    this.disposed = true;
    this.dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    this.dom.removeEventListener('wheel', this.onWheel);
    this.dom.removeEventListener('contextmenu', this.onContextMenu);
    this.pointers.clear();
  }
}
