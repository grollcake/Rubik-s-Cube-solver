import * as THREE from 'three';
import type { Cubie } from './CubeMesh';
import type { Move, Axis } from '../cube/moves';
import { moveRotation } from '../cube/moves';
import { applyMoveLogical, cubiesInLayer } from '../cube/CubeState';

const TURN_MS = 200;
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

interface Tween {
  pivot: THREE.Group;
  layer: Cubie[];
  axis: Axis;
  angle: number;
  move: Move;
  elapsed: number;
}

export class Animator {
  private root: THREE.Group;
  private cubies: Cubie[];
  private queue: Move[] = [];
  private active: Tween | null = null;
  onCommit?: (move: Move) => void;

  constructor(root: THREE.Group, cubies: Cubie[]) {
    this.root = root;
    this.cubies = cubies;
  }

  enqueue(move: Move): void {
    this.queue.push(move);
  }

  get busy(): boolean {
    return this.active !== null || this.queue.length > 0;
  }

  /** Drop pending moves and abort any in-flight tween. Caller is expected
   *  to reset cubie transforms afterwards (e.g. via resetCubie). */
  cancel(): void {
    this.queue.length = 0;
    if (this.active) {
      for (const c of this.active.layer) this.root.attach(c.group);
      this.root.remove(this.active.pivot);
      this.active = null;
    }
  }

  update(dtMs: number): void {
    if (!this.active) {
      const next = this.queue.shift();
      if (!next) return;
      this.start(next);
    }
    if (!this.active) return;

    this.active.elapsed += dtMs;
    const t = Math.min(this.active.elapsed / TURN_MS, 1);
    const a = this.active.angle * easeOutCubic(t);
    const { pivot, axis } = this.active;
    if (axis === 'x') pivot.rotation.x = a;
    else if (axis === 'y') pivot.rotation.y = a;
    else pivot.rotation.z = a;

    if (t >= 1) this.finish();
  }

  private start(move: Move): void {
    const layer = cubiesInLayer(this.cubies, move);
    const { axis, angle } = moveRotation(move);
    const pivot = new THREE.Group();
    this.root.add(pivot);
    for (const c of layer) pivot.attach(c.group);
    this.active = { pivot, layer, axis, angle, move, elapsed: 0 };
  }

  private finish(): void {
    if (!this.active) return;
    const { pivot, layer, move } = this.active;
    for (const c of layer) this.root.attach(c.group);
    this.root.remove(pivot);
    applyMoveLogical(layer, move);
    for (const c of layer) {
      c.group.position.set(c.pos.x, c.pos.y, c.pos.z);
    }
    this.active = null;
    this.onCommit?.(move);
  }
}
