import type { Move, Face, Turn } from './moves';

const FACES: Face[] = ['U', 'D', 'L', 'R', 'F', 'B'];
const TURNS: Turn[] = [1, -1, 2];

export function scrambleSequence(length = 25): Move[] {
  const moves: Move[] = [];
  let prevFace: Face | null = null;
  while (moves.length < length) {
    const face = FACES[Math.floor(Math.random() * FACES.length)];
    if (face === prevFace) continue;
    const turn = TURNS[Math.floor(Math.random() * TURNS.length)];
    moves.push({ face, turn });
    prevFace = face;
  }
  return moves;
}
