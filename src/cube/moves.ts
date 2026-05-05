export type Face = 'U' | 'D' | 'F' | 'B' | 'R' | 'L';
export type Turn = 1 | -1 | 2;
export type Axis = 'x' | 'y' | 'z';

export interface Move {
  face: Face;
  turn: Turn;
}

const FACE_AXIS: Record<Face, { axis: Axis; sign: 1 | -1 }> = {
  R: { axis: 'x', sign: 1 },
  L: { axis: 'x', sign: -1 },
  U: { axis: 'y', sign: 1 },
  D: { axis: 'y', sign: -1 },
  F: { axis: 'z', sign: 1 },
  B: { axis: 'z', sign: -1 },
};

export function faceLayer(face: Face): { axis: Axis; value: 1 | -1 } {
  const { axis, sign } = FACE_AXIS[face];
  return { axis, value: sign };
}

// Rotation around the face's axis. CW when viewed from outside the face means
// negative angle along the axis from the +axis direction (right-hand rule).
export function moveRotation(move: Move): { axis: Axis; angle: number } {
  const { axis, sign } = FACE_AXIS[move.face];
  if (move.turn === 2) return { axis, angle: Math.PI };
  return { axis, angle: -sign * move.turn * (Math.PI / 2) };
}

export function moveLabel(move: Move): string {
  const suffix = move.turn === 2 ? '2' : move.turn === -1 ? "'" : '';
  return `${move.face}${suffix}`;
}
