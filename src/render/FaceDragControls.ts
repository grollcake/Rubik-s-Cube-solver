import * as THREE from 'three';
import type { CubeMeshHandle, Cubie } from './CubeMesh';
import type { OrbitControls } from './OrbitControls';
import type { Animator } from './Animator';
import type { Face, Turn, Axis, Move } from '../cube/moves';
import { applyMoveLogical } from '../cube/CubeState';

const ENGAGE_THRESHOLD_PX = 6;
const SETTLE_MS = 220;
// easeOutBack — slight overshoot for an elastic feel
const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

const FACE_NORMAL: Record<Face, THREE.Vector3> = {
  R: new THREE.Vector3(1, 0, 0),
  L: new THREE.Vector3(-1, 0, 0),
  U: new THREE.Vector3(0, 1, 0),
  D: new THREE.Vector3(0, -1, 0),
  F: new THREE.Vector3(0, 0, 1),
  B: new THREE.Vector3(0, 0, -1),
};

const FACE_FROM_AXIS_LAYER: Record<Axis, { '1': Face; '-1': Face }> = {
  x: { '1': 'R', '-1': 'L' },
  y: { '1': 'U', '-1': 'D' },
  z: { '1': 'F', '-1': 'B' },
};

interface Pending {
  pointerId: number;
  startX: number;
  startY: number;
  hitFace: Face;
  hitWorldPoint: THREE.Vector3;
  cubieLatticePos: { x: number; y: number; z: number };
}

interface LiveDrag {
  pointerId: number;
  axis: Axis;
  layerValue: 1 | -1;
  pivot: THREE.Group;
  layer: Cubie[];
  startX: number;
  startY: number;
  // unit screen-space vector pointing in the +rotation direction at the click point
  screenDir: THREE.Vector2;
  pxPerRad: number;
  angle: number; // current pivot rotation around axis
}

interface Settle {
  axis: Axis;
  layerValue: 1 | -1;
  pivot: THREE.Group;
  layer: Cubie[];
  fromAngle: number;
  toAngle: number; // 0, +π/2, or -π/2
  elapsed: number;
}

export class FaceDragControls {
  private cube: CubeMeshHandle;
  private camera: THREE.PerspectiveCamera;
  private orbit: OrbitControls;
  private animator: Animator;
  private canvas: HTMLCanvasElement;
  private raycaster = new THREE.Raycaster();
  private pending: Pending | null = null;
  private live: LiveDrag | null = null;
  private settle: Settle | null = null;
  onCommit?: (move: Move) => void;

  constructor(
    cube: CubeMeshHandle,
    camera: THREE.PerspectiveCamera,
    orbit: OrbitControls,
    animator: Animator,
    canvas: HTMLCanvasElement,
  ) {
    this.cube = cube;
    this.camera = camera;
    this.orbit = orbit;
    this.animator = animator;
    this.canvas = canvas;
    canvas.addEventListener('pointerdown', this.onDown, true);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onUp);
  }

  get busy(): boolean {
    return this.live !== null || this.settle !== null;
  }

  private toNDC(e: PointerEvent): THREE.Vector2 {
    const r = this.canvas.getBoundingClientRect();
    return new THREE.Vector2(
      ((e.clientX - r.left) / r.width) * 2 - 1,
      -((e.clientY - r.top) / r.height) * 2 + 1,
    );
  }

  private collectCubeMeshes(): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    for (const c of this.cube.cubies) {
      for (const ch of c.group.children) {
        if ((ch as THREE.Mesh).isMesh) out.push(ch as THREE.Mesh);
      }
    }
    return out;
  }

  private onDown = (e: PointerEvent) => {
    if (this.animator.busy || this.busy) return;
    this.raycaster.setFromCamera(this.toNDC(e), this.camera);
    // First check if the pointer is on the cube at all (sticker OR body).
    // If it's anywhere on the cube, suppress OrbitControls so camera doesn't
    // rotate from in-cube drags.
    const cubeHits = this.raycaster.intersectObjects(this.collectCubeMeshes(), false);
    if (cubeHits.length === 0) return; // empty space — let OrbitControls handle it
    this.orbit.beginExternalDrag();
    e.stopImmediatePropagation();

    // Pick the nearest sticker hit to drive face dragging.
    const stickerHit = cubeHits.find((h) => (h.object as THREE.Mesh).userData?.face);
    if (!stickerHit) {
      // Hit only a body/bevel — block orbit but don't start a face drag.
      try { this.canvas.setPointerCapture(e.pointerId); } catch {}
      return;
    }
    const hit = stickerHit;
    const sticker = hit.object as THREE.Mesh;
    const cubie = this.cube.cubies.find((c) => c.group === sticker.parent);
    if (!cubie) return;

    const worldNormal = new THREE.Vector3(0, 0, 1).applyQuaternion(
      sticker.getWorldQuaternion(new THREE.Quaternion()),
    );
    const nx = Math.abs(worldNormal.x);
    const ny = Math.abs(worldNormal.y);
    const nz = Math.abs(worldNormal.z);
    let face: Face;
    if (nx >= ny && nx >= nz) face = worldNormal.x >= 0 ? 'R' : 'L';
    else if (ny >= nz) face = worldNormal.y >= 0 ? 'U' : 'D';
    else face = worldNormal.z >= 0 ? 'F' : 'B';

    this.pending = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      hitFace: face,
      hitWorldPoint: hit.point.clone(),
      cubieLatticePos: { ...cubie.pos },
    };
    try { this.canvas.setPointerCapture(e.pointerId); } catch {}
  };

  private onMove = (e: PointerEvent) => {
    if (this.live && e.pointerId === this.live.pointerId) {
      const dx = e.clientX - this.live.startX;
      const dy = e.clientY - this.live.startY;
      // screen-y grows downward; flip to match math convention
      const screenDelta = new THREE.Vector2(dx, -dy);
      const along = screenDelta.dot(this.live.screenDir);
      this.live.angle = along / this.live.pxPerRad;
      this.applyPivotRotation(this.live.pivot, this.live.axis, this.live.angle);
      return;
    }
    if (!this.pending || e.pointerId !== this.pending.pointerId) return;
    const dx = e.clientX - this.pending.startX;
    const dy = e.clientY - this.pending.startY;
    if (Math.hypot(dx, dy) < ENGAGE_THRESHOLD_PX) return;

    this.engage(dx, dy);
  };

  private engage(dx: number, dy: number) {
    const p = this.pending!;
    // Decide rotation axis: face normal × in-plane swipe (in world via camera basis).
    const right = new THREE.Vector3();
    const up = new THREE.Vector3();
    const fwd = new THREE.Vector3();
    this.camera.matrixWorld.extractBasis(right, up, fwd);
    const swipe = right.clone().multiplyScalar(dx).add(up.clone().multiplyScalar(-dy));
    const n = FACE_NORMAL[p.hitFace];
    const proj = swipe.clone().sub(n.clone().multiplyScalar(swipe.dot(n)));
    if (proj.lengthSq() < 1e-6) return;

    const r = new THREE.Vector3().crossVectors(n, proj);
    const ax = Math.abs(r.x), ay = Math.abs(r.y), az = Math.abs(r.z);
    let axis: Axis;
    if (ax >= ay && ax >= az) axis = 'x';
    else if (ay >= az) axis = 'y';
    else axis = 'z';

    const layerValueRaw = p.cubieLatticePos[axis];
    if (layerValueRaw !== 1 && layerValueRaw !== -1) {
      // middle slice — abandon this drag
      this.pending = null;
      return;
    }
    const layerValue = layerValueRaw as 1 | -1;

    // Collect cubies in the layer (lattice space).
    const layer = this.cube.cubies.filter((c) => c.pos[axis] === layerValue);

    const pivot = new THREE.Group();
    this.cube.root.add(pivot);
    for (const c of layer) pivot.attach(c.group);

    // Compute screen-space direction for +1 rad rotation around +axis at the click point.
    const axisV = new THREE.Vector3(
      axis === 'x' ? 1 : 0,
      axis === 'y' ? 1 : 0,
      axis === 'z' ? 1 : 0,
    );
    const tangentWorld = new THREE.Vector3().crossVectors(axisV, p.hitWorldPoint);
    const screenDirV3 = this.worldVecToScreenPx(tangentWorld, p.hitWorldPoint);
    const pxPerRad = Math.max(screenDirV3.length(), 40); // clamp to keep sensitivity sane
    const screenDir = screenDirV3.lengthSq() > 1e-6
      ? screenDirV3.clone().normalize()
      : new THREE.Vector2(1, 0);

    this.live = {
      pointerId: p.pointerId,
      axis,
      layerValue,
      pivot,
      layer,
      startX: p.startX,
      startY: p.startY,
      screenDir,
      pxPerRad,
      angle: 0,
    };
    this.pending = null;

    // Apply initial rotation from current dx,dy
    const screenDelta = new THREE.Vector2(dx, -dy);
    this.live.angle = screenDelta.dot(this.live.screenDir) / this.live.pxPerRad;
    this.applyPivotRotation(this.live.pivot, this.live.axis, this.live.angle);
  }

  // Convert a world-space velocity vector at a world-space point into a screen-pixel delta.
  private worldVecToScreenPx(v: THREE.Vector3, atPoint: THREE.Vector3): THREE.Vector2 {
    const p0 = atPoint.clone();
    const p1 = atPoint.clone().add(v);
    const s0 = this.worldToScreenPx(p0);
    const s1 = this.worldToScreenPx(p1);
    return new THREE.Vector2(s1.x - s0.x, s1.y - s0.y);
  }

  private worldToScreenPx(p: THREE.Vector3): THREE.Vector2 {
    const ndc = p.clone().project(this.camera);
    const r = this.canvas.getBoundingClientRect();
    // y flipped to match math convention (up = +)
    return new THREE.Vector2(
      (ndc.x * 0.5) * r.width,
      (ndc.y * 0.5) * r.height,
    );
  }

  private applyPivotRotation(pivot: THREE.Group, axis: Axis, angle: number) {
    if (axis === 'x') pivot.rotation.set(angle, 0, 0);
    else if (axis === 'y') pivot.rotation.set(0, angle, 0);
    else pivot.rotation.set(0, 0, angle);
  }

  private onUp = (e: PointerEvent) => {
    try { this.canvas.releasePointerCapture(e.pointerId); } catch {}

    if (this.pending && e.pointerId === this.pending.pointerId) {
      this.pending = null;
      return;
    }
    if (!this.live || e.pointerId !== this.live.pointerId) return;

    const live = this.live;
    this.live = null;

    // Snap target: nearest of {-π/2, 0, +π/2}. Threshold at π/8 (≈22.5°)
    // — a quarter of a full turn, so a short flick commits.
    const HALF = Math.PI / 2;
    const COMMIT = Math.PI / 8;
    let toAngle: number;
    if (live.angle > COMMIT) toAngle = HALF;
    else if (live.angle < -COMMIT) toAngle = -HALF;
    else toAngle = 0;
    // Clamp from-angle to a sensible range so a wild drag doesn't trail forever.
    const fromAngle = THREE.MathUtils.clamp(live.angle, -Math.PI, Math.PI);

    this.settle = {
      axis: live.axis,
      layerValue: live.layerValue,
      pivot: live.pivot,
      layer: live.layer,
      fromAngle,
      toAngle,
      elapsed: 0,
    };
  };

  update(dtMs: number): void {
    if (!this.settle) return;
    this.settle.elapsed += dtMs;
    const t = Math.min(this.settle.elapsed / SETTLE_MS, 1);
    const k = easeOutBack(t);
    const a = this.settle.fromAngle + (this.settle.toAngle - this.settle.fromAngle) * k;
    this.applyPivotRotation(this.settle.pivot, this.settle.axis, a);
    if (t >= 1) this.finishSettle();
  }

  private finishSettle() {
    if (!this.settle) return;
    const { pivot, layer, axis, layerValue, toAngle } = this.settle;
    // Re-parent cubies back to root preserving final transform
    for (const c of layer) this.cube.root.attach(c.group);
    this.cube.root.remove(pivot);

    let committed: Move | null = null;
    if (toAngle !== 0) {
      const finalSign = toAngle > 0 ? 1 : -1;
      const face = FACE_FROM_AXIS_LAYER[axis][String(layerValue) as '1' | '-1'];
      // moveRotation gives angle = -sign * turn * π/2 (sign = layerValue).
      // Solve for turn given desired pivot angle around +axis.
      const turn = (-finalSign * layerValue) as Turn;
      const move: Move = { face, turn };
      applyMoveLogical(layer, move);
      for (const c of layer) {
        c.group.position.set(c.pos.x, c.pos.y, c.pos.z);
      }
      committed = move;
    } else {
      // Reverted — snap positions back to lattice to clear float drift.
      // Do NOT reset rotation: cubies may have accumulated rotation from prior
      // moves, and pivot ended at angle 0 so attach() already restored the
      // correct world rotation.
      for (const c of layer) {
        c.group.position.set(c.pos.x, c.pos.y, c.pos.z);
      }
    }
    this.settle = null;
    if (committed) this.onCommit?.(committed);
  }

  /** Abort any in-flight drag/settle. Caller is responsible for resetting
   *  cubie transforms afterwards (e.g. via resetCubie). */
  cancel(): void {
    this.pending = null;
    if (this.live) {
      for (const c of this.live.layer) this.cube.root.attach(c.group);
      this.cube.root.remove(this.live.pivot);
      this.live = null;
    }
    if (this.settle) {
      for (const c of this.settle.layer) this.cube.root.attach(c.group);
      this.cube.root.remove(this.settle.pivot);
      this.settle = null;
    }
  }
}
