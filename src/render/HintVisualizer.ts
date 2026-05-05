import * as THREE from 'three';
import type { CubeMeshHandle } from './CubeMesh';
import type { Move, Face } from '../cube/moves';

const ACCENT_HEX = 0xc084fc;

interface FaceFrame {
  center: THREE.Vector3; // arrow plane center, just outside the face
  right: THREE.Vector3;  // local +x direction in world
  up: THREE.Vector3;     // local +y direction in world
  normal: THREE.Vector3; // outward face normal
}

// Right-handed face-local 2D frame for each face. CW-from-outside corresponds
// to angle decreasing in this frame, matching Singmaster move semantics.
const FACE_FRAMES: Record<Face, FaceFrame> = {
  R: {
    center: new THREE.Vector3(1.7, 0, 0),
    right: new THREE.Vector3(0, 0, -1),
    up: new THREE.Vector3(0, 1, 0),
    normal: new THREE.Vector3(1, 0, 0),
  },
  L: {
    center: new THREE.Vector3(-1.7, 0, 0),
    right: new THREE.Vector3(0, 0, 1),
    up: new THREE.Vector3(0, 1, 0),
    normal: new THREE.Vector3(-1, 0, 0),
  },
  U: {
    center: new THREE.Vector3(0, 1.7, 0),
    right: new THREE.Vector3(1, 0, 0),
    up: new THREE.Vector3(0, 0, -1),
    normal: new THREE.Vector3(0, 1, 0),
  },
  D: {
    center: new THREE.Vector3(0, -1.7, 0),
    right: new THREE.Vector3(1, 0, 0),
    up: new THREE.Vector3(0, 0, 1),
    normal: new THREE.Vector3(0, -1, 0),
  },
  F: {
    center: new THREE.Vector3(0, 0, 1.7),
    right: new THREE.Vector3(1, 0, 0),
    up: new THREE.Vector3(0, 1, 0),
    normal: new THREE.Vector3(0, 0, 1),
  },
  B: {
    center: new THREE.Vector3(0, 0, -1.7),
    right: new THREE.Vector3(-1, 0, 0),
    up: new THREE.Vector3(0, 1, 0),
    normal: new THREE.Vector3(0, 0, -1),
  },
};

export class HintVisualizer {
  private parent: THREE.Object3D;
  private cube: CubeMeshHandle;
  private arrowGroup = new THREE.Group();
  private highlighted: THREE.Mesh[] = [];
  private startTime = 0;
  private readonly duration = 700;
  private active = false;

  constructor(parent: THREE.Object3D, cube: CubeMeshHandle) {
    this.parent = parent;
    this.cube = cube;
    this.parent.add(this.arrowGroup);
  }

  show(move: Move): void {
    this.clear();
    this.buildArrow(move);
    this.applyHighlight(move.face);
    this.startTime = performance.now();
    this.active = true;
  }

  update(): void {
    if (!this.active) return;
    const t = (performance.now() - this.startTime) / this.duration;
    if (t >= 1) {
      this.clear();
      return;
    }
    const k = Math.sin(Math.PI * t); // 0 → 1 → 0
    for (const m of this.highlighted) {
      const mat = m.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = k * 0.6;
    }
    this.arrowGroup.scale.setScalar(0.85 + k * 0.15);
  }

  clear(): void {
    for (const m of this.highlighted) {
      const mat = m.material as THREE.MeshStandardMaterial;
      mat.emissive.setHex(0);
      mat.emissiveIntensity = 0;
    }
    this.highlighted.length = 0;
    while (this.arrowGroup.children.length > 0) {
      const child = this.arrowGroup.children[0] as THREE.Mesh;
      this.arrowGroup.remove(child);
      child.geometry?.dispose();
    }
    this.arrowGroup.scale.setScalar(1);
    this.active = false;
  }

  private buildArrow(move: Move): void {
    const frame = FACE_FRAMES[move.face];
    // Singmaster: turn=1 is CW from outside → angle decreases in our frame.
    const dir = move.turn === -1 ? 1 : -1;
    const sweep = move.turn === 2 ? Math.PI : Math.PI / 2;
    const r = 0.85;
    const startAngle = Math.PI / 2;
    const endAngle = startAngle + dir * sweep;

    const segments = 40;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= segments; i++) {
      const a = startAngle + (endAngle - startAngle) * (i / segments);
      const p = frame.center.clone()
        .addScaledVector(frame.right, r * Math.cos(a))
        .addScaledVector(frame.up, r * Math.sin(a));
      pts.push(p);
    }

    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, 64, 0.045, 10, false);
    const mat = new THREE.MeshBasicMaterial({ color: ACCENT_HEX });
    this.arrowGroup.add(new THREE.Mesh(tubeGeo, mat));

    // Arrowhead at the end of the arc, oriented along the tangent.
    const tangent = curve.getTangent(1).normalize();
    const headGeo = new THREE.ConeGeometry(0.13, 0.28, 14);
    const head = new THREE.Mesh(headGeo, mat);
    head.position.copy(pts[pts.length - 1]);
    head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
    this.arrowGroup.add(head);
  }

  private applyHighlight(face: Face): void {
    const targetNormal = FACE_FRAMES[face].normal;
    const tmpQuat = new THREE.Quaternion();
    const tmpNormal = new THREE.Vector3();
    for (const c of this.cube.cubies) {
      for (const ch of c.group.children) {
        const sticker = ch as THREE.Mesh;
        if (!sticker.userData?.face) continue;
        sticker.getWorldQuaternion(tmpQuat);
        tmpNormal.set(0, 0, 1).applyQuaternion(tmpQuat);
        if (tmpNormal.dot(targetNormal) > 0.9) {
          const mat = sticker.material as THREE.MeshStandardMaterial;
          mat.emissive.setHex(ACCENT_HEX);
          mat.emissiveIntensity = 0;
          this.highlighted.push(sticker);
        }
      }
    }
  }
}
