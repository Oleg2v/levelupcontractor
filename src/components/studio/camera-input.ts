/** Use identical mouse, touch and keyboard gestures on the startup poster and live canvas. */
export interface CameraControls {
  rotateBy(theta: number, phi?: number): void;
  zoomBy(factor: number): void;
  resetView(): void;
}
export function bindCameraInput(c: HTMLElement, camera: CameraControls): () => void {
  const pts = new Map<number, { x: number; y: number; startX: number; startY: number; orbit: boolean }>();
  let pinch = 0;
  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, orbit: e.pointerType !== 'touch' });
    pinch = 0;
  };
  const move = (e: PointerEvent) => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch && dist) camera.zoomBy(pinch / dist);
      pinch = dist;
      return;
    }
    // A vertical touch scrolls the page. Once a horizontal swipe owns the gesture,
    // its vertical component can lower the camera to the horizon or return overhead.
    if (!p.orbit) {
      const across = Math.abs(p.x - p.startX);
      if (across < 8 || across <= Math.abs(p.y - p.startY)) return;
      p.orbit = true;
    }
    camera.rotateBy(-dx * .009, -dy * .006);
    if (e.pointerType === 'mouse') c.setPointerCapture?.(e.pointerId);
  };
  const end = (e: PointerEvent) => { pts.delete(e.pointerId); pinch = 0; };
  // Pinch on a trackpad arrives as ctrl+wheel; a plain wheel scrolls the page.
  const wheel = (e: WheelEvent) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    camera.zoomBy(Math.exp(e.deltaY * 0.01));
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') camera.rotateBy(-0.3);
    else if (e.key === 'ArrowRight') camera.rotateBy(0.3);
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') camera.rotateBy(0, e.key === 'ArrowUp' ? .16 : -.16);
    else if (e.key === '+' || e.key === '=') camera.zoomBy(0.85);
    else if (e.key === '-') camera.zoomBy(1.18);
    else if (e.key === '0') camera.resetView();
    else return;
    e.preventDefault();
  };
  c.addEventListener('pointerdown', down);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
  c.addEventListener('wheel', wheel, { passive: false });
  c.addEventListener('keydown', key);
  return () => {
    c.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end);
    c.removeEventListener('wheel', wheel); c.removeEventListener('keydown', key);
  };
}
