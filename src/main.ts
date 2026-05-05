import './style.css';
import { createScene } from './render/Scene';
import { buildCubeMesh } from './render/CubeMesh';
import { OrbitControls } from './render/OrbitControls';
import { Animator } from './render/Animator';
import { FaceDragControls } from './render/FaceDragControls';
import type { Face, Move, Turn } from './cube/moves';

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const { scene, camera, renderer } = createScene(canvas);

const cube = buildCubeMesh();
scene.add(cube.root);

const orbit = new OrbitControls(camera, canvas);
const animator = new Animator(cube.root, cube.cubies);
const dragControls = new FaceDragControls(cube, camera, orbit, animator, canvas);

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

let lastT = performance.now();
function frame(t: number) {
  const dt = t - lastT;
  lastT = t;
  animator.update(dt);
  dragControls.update(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
