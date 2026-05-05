import * as THREE from 'three';

// Standard Rubik's color scheme (matte, slightly desaturated for sleekness)
export const COLORS = {
  U: 0xf5f5f5, // white
  D: 0xffd23a, // yellow
  F: 0x14c46a, // green
  B: 0x1f6dff, // blue
  R: 0xe53935, // red
  L: 0xff8a1f, // orange
  inner: 0x0a0a0f,
} as const;

export type FaceKey = 'U' | 'D' | 'F' | 'B' | 'R' | 'L';

const CUBIE = 0.96; // size of each cubie (gap = 0.04)
const STICKER = 0.88; // sticker plane size
const STICKER_OFFSET = CUBIE / 2 + 0.005;

function makeCubieMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: COLORS.inner,
    roughness: 0.55,
    metalness: 0.05,
  });
}

function makeStickerMaterial(color: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.45,
    metalness: 0.0,
  });
}

interface FaceDef {
  key: FaceKey;
  axis: 'x' | 'y' | 'z';
  sign: 1 | -1;
  rot: [number, number, number]; // euler XYZ for the sticker plane
}

const FACES: FaceDef[] = [
  { key: 'R', axis: 'x', sign: 1,  rot: [0, Math.PI / 2, 0] },
  { key: 'L', axis: 'x', sign: -1, rot: [0, -Math.PI / 2, 0] },
  { key: 'U', axis: 'y', sign: 1,  rot: [-Math.PI / 2, 0, 0] },
  { key: 'D', axis: 'y', sign: -1, rot: [Math.PI / 2, 0, 0] },
  { key: 'F', axis: 'z', sign: 1,  rot: [0, 0, 0] },
  { key: 'B', axis: 'z', sign: -1, rot: [0, Math.PI, 0] },
];

export interface Cubie {
  group: THREE.Group;
  // logical lattice position (-1, 0, 1) — updated after rotations
  pos: { x: number; y: number; z: number };
  // original lattice position at construction; used for solved-state checks and reset
  initialPos: { x: number; y: number; z: number };
}

export interface CubeMeshHandle {
  root: THREE.Group;
  cubies: Cubie[];
}

/**
 * Build a 3x3 cube of 27 cubies with colored stickers on outer faces.
 */
export function buildCubeMesh(): CubeMeshHandle {
  const root = new THREE.Group();
  const cubies: Cubie[] = [];

  // rounded box geometry would be nicer; keep BoxGeometry for now and lean on
  // sticker offset + dark interior to hint at bevels
  const boxGeo = new THREE.BoxGeometry(CUBIE, CUBIE, CUBIE);
  const stickerGeo = new THREE.PlaneGeometry(STICKER, STICKER);

  for (let x = -1; x <= 1; x++) {
    for (let y = -1; y <= 1; y++) {
      for (let z = -1; z <= 1; z++) {
        const group = new THREE.Group();
        group.position.set(x, y, z);

        const body = new THREE.Mesh(boxGeo, makeCubieMaterial());
        group.add(body);

        for (const f of FACES) {
          const coord = f.axis === 'x' ? x : f.axis === 'y' ? y : z;
          if (coord !== f.sign) continue; // only outer faces get stickers

          const sticker = new THREE.Mesh(stickerGeo, makeStickerMaterial(COLORS[f.key]));
          sticker.rotation.set(...f.rot);
          if (f.axis === 'x') sticker.position.x = f.sign * STICKER_OFFSET;
          if (f.axis === 'y') sticker.position.y = f.sign * STICKER_OFFSET;
          if (f.axis === 'z') sticker.position.z = f.sign * STICKER_OFFSET;
          sticker.userData.face = f.key;
          group.add(sticker);
        }

        root.add(group);
        cubies.push({
          group,
          pos: { x, y, z },
          initialPos: { x, y, z },
        });
      }
    }
  }

  return { root, cubies };
}

/** Snap a cubie back to its original lattice position with identity rotation. */
export function resetCubie(c: Cubie): void {
  c.pos.x = c.initialPos.x;
  c.pos.y = c.initialPos.y;
  c.pos.z = c.initialPos.z;
  c.group.position.set(c.initialPos.x, c.initialPos.y, c.initialPos.z);
  c.group.quaternion.identity();
}
