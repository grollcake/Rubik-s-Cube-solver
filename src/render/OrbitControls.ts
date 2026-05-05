import * as THREE from 'three';

/**
 * Minimal orbit controls (pointer + touch) for spinning the camera around origin.
 * Kept self-contained to avoid pulling Three's `examples` chunk over the wire.
 */
export class OrbitControls {
  private radius: number;
  private theta: number; // around Y (azimuth)
  private phi: number;   // from +Y down (polar)
  private dragging = false;
  private lastX = 0;
  private lastY = 0;
  private activePointer: number | null = null;

  enabled = true;
  minPhi = 0.18;
  maxPhi = Math.PI - 0.18;

  private camera: THREE.PerspectiveCamera;
  private dom: HTMLElement;

  constructor(camera: THREE.PerspectiveCamera, dom: HTMLElement) {
    this.camera = camera;
    this.dom = dom;
    const offset = camera.position.clone();
    this.radius = offset.length();
    this.theta = Math.atan2(offset.x, offset.z);
    this.phi = Math.acos(offset.y / this.radius);

    dom.addEventListener('pointerdown', this.onDown);
    dom.addEventListener('pointermove', this.onMove);
    dom.addEventListener('pointerup', this.onUp);
    dom.addEventListener('pointercancel', this.onUp);
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Caller can hijack a pointerdown (e.g. face-drag) to suppress orbiting. */
  beginExternalDrag() {
    this.dragging = false;
    this.activePointer = null;
  }

  private onDown = (e: PointerEvent) => {
    if (!this.enabled) return;
    this.dragging = true;
    this.activePointer = e.pointerId;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.dom.setPointerCapture(e.pointerId);
  };

  private onMove = (e: PointerEvent) => {
    if (!this.dragging || e.pointerId !== this.activePointer) return;
    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.lastY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;

    const k = 0.0075;
    this.theta -= dx * k;
    this.phi -= dy * k;
    this.phi = Math.max(this.minPhi, Math.min(this.maxPhi, this.phi));
    this.apply();
  };

  private onUp = (e: PointerEvent) => {
    if (e.pointerId !== this.activePointer) return;
    this.dragging = false;
    this.activePointer = null;
    try { this.dom.releasePointerCapture(e.pointerId); } catch {}
  };

  private apply() {
    const s = Math.sin(this.phi);
    this.camera.position.set(
      this.radius * s * Math.sin(this.theta),
      this.radius * Math.cos(this.phi),
      this.radius * s * Math.cos(this.theta),
    );
    this.camera.lookAt(0, 0, 0);
  }
}
