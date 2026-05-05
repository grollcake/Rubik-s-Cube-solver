import * as THREE from 'three';

export interface SceneCtx {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  canvas: HTMLCanvasElement;
}

export function createScene(canvas: HTMLCanvasElement): SceneCtx {
  const scene = new THREE.Scene();

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  camera.position.set(5.5, 5, 7);
  camera.lookAt(0, 0, 0);

  // Soft three-point lighting tuned for the matte cubies
  const key = new THREE.DirectionalLight(0xffffff, 1.1);
  key.position.set(6, 8, 5);
  scene.add(key);

  const fill = new THREE.DirectionalLight(0x9bb6ff, 0.35);
  fill.position.set(-6, 2, -4);
  scene.add(fill);

  const rim = new THREE.DirectionalLight(0xc084fc, 0.4);
  rim.position.set(-2, -4, 6);
  scene.add(rim);

  scene.add(new THREE.AmbientLight(0xffffff, 0.35));

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  return { scene, camera, renderer, canvas };
}
