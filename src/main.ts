import './style.css';
import { createScene } from './render/Scene';
import { buildCubeMesh, resetCubie } from './render/CubeMesh';
import { OrbitControls } from './render/OrbitControls';
import { Animator } from './render/Animator';
import { FaceDragControls } from './render/FaceDragControls';
import { HintVisualizer } from './render/HintVisualizer';
import { isSolved } from './cube/CubeState';
import { scrambleSequence } from './cube/scramble';
import type { Face, Move, Turn } from './cube/moves';
import { Hud } from './ui/Hud';
import { bindPanel } from './ui/Panel';
import { initSolverAsync, solve } from './solver/solver';

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const { scene, camera, renderer } = createScene(canvas);

const cube = buildCubeMesh();
scene.add(cube.root);

const orbit = new OrbitControls(camera, canvas);
const animator = new Animator(cube.root, cube.cubies);
const dragControls = new FaceDragControls(cube, camera, orbit, animator, canvas);
const hintVisualizer = new HintVisualizer(scene, cube);
const hud = new Hud();

let scrambleRemaining = 0;
let cachedSolution: Move[] = [];

function movesEqual(a: Move, b: Move): boolean {
  return a.face === b.face && a.turn === b.turn;
}

function onUserMoveCommitted(): void {
  hud.incMove();
  hud.startTimer();
  if (isSolved(cube.cubies)) {
    hud.stopTimer();
    hud.setStatus('SOLVED');
  } else {
    hud.setStatus('SCRAMBLED');
  }
}

function onMoveCommitted(move: Move): void {
  if (scrambleRemaining > 0) {
    scrambleRemaining--;
    if (scrambleRemaining === 0) {
      hud.setStatus('SCRAMBLED');
    }
    cachedSolution = [];
    return;
  }
  // Keep the cached solution in sync: a committed move that matches the next
  // cached move just advances the cursor; anything else invalidates the cache.
  if (cachedSolution.length > 0 && movesEqual(move, cachedSolution[0])) {
    cachedSolution.shift();
  } else {
    cachedSolution = [];
  }
  onUserMoveCommitted();
}

animator.onCommit = onMoveCommitted;
dragControls.onCommit = onMoveCommitted;

const FACE_KEYS: Record<string, Face> = {
  u: 'U', d: 'D', l: 'L', r: 'R', f: 'F', b: 'B',
};

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const face = FACE_KEYS[e.key.toLowerCase()];
  if (!face) return;
  e.preventDefault();
  const turn: Turn = e.altKey ? 2 : e.shiftKey ? -1 : 1;
  const move: Move = { face, turn };
  animator.enqueue(move);
});

function doScramble(): void {
  resetCube();
  const seq = scrambleSequence(25);
  scrambleRemaining = seq.length;
  hud.setStatus('SCRAMBLING');
  for (const m of seq) animator.enqueue(m);
}

function resetCube(): void {
  animator.cancel();
  dragControls.cancel();
  hintVisualizer.clear();
  for (const c of cube.cubies) resetCubie(c);
  scrambleRemaining = 0;
  cachedSolution = [];
  hud.reset();
}

let hintInFlight = false;

function doHint(): void {
  if (hintInFlight) return;
  if (animator.busy) return;
  if (isSolved(cube.cubies)) return;
  if (cachedSolution.length === 0) {
    cachedSolution = solve(cube.cubies);
  }
  if (cachedSolution.length === 0) return;
  const move = cachedSolution[0];
  hintInFlight = true;
  hintVisualizer.show(move);
  // Brief preview before committing the move so the user can see which face
  // and direction is suggested. Visualizer fades on its own timeline.
  setTimeout(() => {
    animator.enqueue(move);
    hintInFlight = false;
  }, 350);
}

const panel = bindPanel({
  onScramble: doScramble,
  onReset: resetCube,
  onHint: doHint,
});

initSolverAsync().then(() => panel.setHintEnabled(true));

let lastT = performance.now();
function frame(t: number) {
  const dt = t - lastT;
  lastT = t;
  animator.update(dt);
  dragControls.update(dt);
  hintVisualizer.update();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
