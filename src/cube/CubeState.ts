import * as THREE from 'three';
import type { Cubie } from '../render/CubeMesh';
import type { Move } from './moves';
import { faceLayer, moveRotation } from './moves';

const SOLVED_QUAT_EPS = 1e-3;
const _idQuat = new THREE.Quaternion();

function isCenter(c: Cubie): boolean {
  let n = 0;
  if (c.initialPos.x !== 0) n++;
  if (c.initialPos.y !== 0) n++;
  if (c.initialPos.z !== 0) n++;
  return n === 1;
}

export function isSolved(cubies: Cubie[]): boolean {
  for (const c of cubies) {
    if (
      c.pos.x !== c.initialPos.x ||
      c.pos.y !== c.initialPos.y ||
      c.pos.z !== c.initialPos.z
    ) return false;
    // Center cubies can have any 90°-multiple rotation around their face axis
    // without changing visible colors — ignore their orientation here.
    if (isCenter(c)) continue;
    if (c.group.quaternion.angleTo(_idQuat) > SOLVED_QUAT_EPS) return false;
  }
  return true;
}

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
