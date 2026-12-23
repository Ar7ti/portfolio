/** The object on a project page: same drawing as on the stage, on its own small canvas. */
import { OrthographicCamera, Scene, WebGLRenderer } from 'three';
import { breathe, clamp, damp, smooth } from './math';
import { ObjectView } from './object';

export async function startViewer(root: HTMLElement): Promise<void> {
  const canvas = root.querySelector('canvas');
  const { src, room, ink, turn } = root.dataset;
  if (!canvas || !src || !room || !ink) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: false });
  renderer.setClearColor(0x000000, 0);
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 10);
  camera.position.z = 5;
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  await breathe();
  const view = await ObjectView.create(renderer);
  scene.add(view.plane);
  view.paint(room, ink);

  let linesOnly = false;
  let time = 0;
  let spin = calm.matches ? 0 : 1.4;
  let visible = true;
  let raf = 0;
  let last = 0;
  let held: { id: number; x: number; y: number } | null = null;

  const wake = () => {
    if (raf || !visible) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  };

  function tick(now: number) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += dt;
    const fillTo = linesOnly ? 0 : 1;
    if (calm.matches) {
      view.lines = 1;
      view.fill = fillTo;
    } else {
      view.lines = smooth(time / 1.1);
      if (time > 1.1) view.fill += clamp(fillTo - view.fill, -dt * 1.5, dt * 1.05);
      if (!held) {
        spin = damp(spin, spin > 0 ? 0.28 : 0, 1.6, dt);
        view.yaw += spin * dt;
      }
    }
    view.render(1);
    renderer.render(scene, camera);
    root.dataset['ready'] = '';
    if (!calm.matches && visible) raf = requestAnimationFrame(tick);
  }

  const size = () => {
    const side = Math.max(1, Math.min(canvas.clientWidth, canvas.clientHeight));
    const dpr = Math.min(devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(side, side, false);
    view.resize(side, dpr);
    wake();
  };

  canvas.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    held = { id: ev.pointerId, x: ev.clientX, y: ev.clientY };
    canvas.setPointerCapture(ev.pointerId);
  });
  canvas.addEventListener('pointermove', (ev) => {
    if (held?.id !== ev.pointerId) return;
    view.yaw += (ev.clientX - held.x) * 0.009;
    if (ev.pointerType === 'mouse')
      view.pitch = clamp(view.pitch + (ev.clientY - held.y) * 0.007, -0.6, 1.25);
    held = { id: ev.pointerId, x: ev.clientX, y: ev.clientY };
    spin = 0;
    wake();
  });
  const drop = () => (held = null);
  canvas.addEventListener('pointerup', drop);
  canvas.addEventListener('pointercancel', drop);
  canvas.addEventListener('keydown', (ev) => {
    const by = { ArrowLeft: -0.25, ArrowRight: 0.25 }[ev.key];
    if (by === undefined) return;
    ev.preventDefault();
    view.yaw += by;
    spin = 0;
    wake();
  });
  for (const b of root.querySelectorAll<HTMLButtonElement>('[data-mode]')) {
    b.addEventListener('click', () => {
      linesOnly = b.dataset['mode'] === 'lines';
      for (const o of root.querySelectorAll('[data-mode]'))
        o.setAttribute('aria-pressed', String(o === b));
      wake();
    });
  }

  await view.show(src);
  view.yaw = ((Number(turn) - (calm.matches ? 0 : 50)) * Math.PI) / 180;
  new ResizeObserver(size).observe(canvas);
  new IntersectionObserver(([en]) => {
    visible = en?.isIntersecting ?? true;
    wake();
  }).observe(canvas);
  size();
}
