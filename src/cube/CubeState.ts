import * as THREE from 'three';
import type { Cubie } from '../render/CubeMesh';
import type { Move } from './moves';
import { faceLayer, moveRotation } from './moves';

export function cubiesInLayer(cubies: Cubie[], move: Move): Cubie[] {
  const { axis, value } = faceLayer(move.face);
  return cubies.filter((c) => c.pos[axis] === value);
}

// Update each cubie's logical lattice position to integers after a move.
// Visual transform (group.position / group.quaternion) is the Animator's job.
export function applyMoveLogical(layer: Cubie[], move: Move): void {
  const { axis, angle } = moveRotation(move);
  const axisV = new THREE.Vector3(
    axis === 'x' ? 1 : 0,
    axis === 'y' ? 1 : 0,
    axis === 'z' ? 1 : 0,
  );
  const q = new THREE.Quaternion().setFromAxisAngle(axisV, angle);
  const v = new THREE.Vector3();
  for (const c of layer) {
    v.set(c.pos.x, c.pos.y, c.pos.z).applyQuaternion(q);
    c.pos.x = Math.round(v.x);
    c.pos.y = Math.round(v.y);
    c.pos.z = Math.round(v.z);
  }
}
