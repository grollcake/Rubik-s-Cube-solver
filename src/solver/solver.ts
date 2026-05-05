import * as THREE from 'three';
import Cube from 'cubejs';
import type { Cubie } from '../render/CubeMesh';
import type { Move, Face, Turn } from '../cube/moves';

let initialized = false;
let initPromise: Promise<void> | null = null;

/**
 * Build the lookup tables. CPU-heavy (~1–2s the first time) and synchronous,
 * so callers usually await this once at startup off the main render path.
 */
export function initSolverAsync(): Promise<void> {
  if (initialized) return Promise.resolve();
  if (initPromise) return initPromise;
  initPromise = new Promise<void>((resolve) => {
    setTimeout(() => {
      Cube.initSolver();
      initialized = true;
      resolve();
    }, 0);
  });
  return initPromise;
}

export function isSolverReady(): boolean {
  return initialized;
}

const FACE_OFFSET: Record<Face, number> = {
  U: 0, R: 9, F: 18, D: 27, L: 36, B: 45,
};

// Map a sticker's lattice coord (rounded world position) to its 0-8 index
// within the named face, in cubejs / Kociemba's row-major convention.
function faceletIndex(face: Face, x: number, y: number, z: number): number {
  switch (face) {
    case 'U': return (z + 1) * 3 + (x + 1);
    case 'D': return (1 - z) * 3 + (x + 1);
    case 'F': return (1 - y) * 3 + (x + 1);
    case 'B': return (1 - y) * 3 + (1 - x);
    case 'L': return (1 - y) * 3 + (z + 1);
    case 'R': return (1 - y) * 3 + (1 - z);
  }
}

/**
 * Serialize the cube's current sticker layout to a 54-char facelet string
 * in cubejs order (U R F D L B), each face row-major.
 */
export function readFacelets(cubies: Cubie[]): string {
  const out = new Array<string>(54).fill('?');
  const tmpPos = new THREE.Vector3();
  const tmpNormal = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  for (const c of cubies) {
    for (const ch of c.group.children) {
      const sticker = ch as THREE.Mesh;
      const colorFace = sticker.userData?.face as Face | undefined;
      if (!colorFace) continue;
      sticker.getWorldPosition(tmpPos);
      sticker.getWorldQuaternion(tmpQuat);
      tmpNormal.set(0, 0, 1).applyQuaternion(tmpQuat);
      const ax = Math.abs(tmpNormal.x);
      const ay = Math.abs(tmpNormal.y);
      const az = Math.abs(tmpNormal.z);
      let onFace: Face;
      if (ax >= ay && ax >= az) onFace = tmpNormal.x > 0 ? 'R' : 'L';
      else if (ay >= az) onFace = tmpNormal.y > 0 ? 'U' : 'D';
      else onFace = tmpNormal.z > 0 ? 'F' : 'B';
      const x = Math.round(tmpPos.x);
      const y = Math.round(tmpPos.y);
      const z = Math.round(tmpPos.z);
      out[FACE_OFFSET[onFace] + faceletIndex(onFace, x, y, z)] = colorFace;
    }
  }
  return out.join('');
}

export function parseMove(token: string): Move {
  const face = token[0] as Face;
  let turn: Turn = 1;
  if (token.length > 1) {
    if (token[1] === "'") turn = -1;
    else if (token[1] === '2') turn = 2;
  }
  return { face, turn };
}

/** Returns the full Kociemba 2-phase solution for the current cube state. */
export function solve(cubies: Cubie[]): Move[] {
  if (!initialized) {
    throw new Error('Solver not initialized — await initSolverAsync() first');
  }
  const facelets = readFacelets(cubies);
  const cube = Cube.fromString(facelets);
  const solution = cube.solve();
  if (!solution) return [];
  return solution.split(/\s+/).filter(Boolean).map(parseMove);
}
