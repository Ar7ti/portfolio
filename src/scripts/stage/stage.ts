/**
 * The stage: one set of cards that starts as a leaning wall behind the title, gathers into a pile as
 * you scroll, and deals itself out so the projects can be leafed through, turned over and opened.
 * The scroll position is the only state of "which project"; drag, keys and ruler all move the scroll.
 */
import {
  Color,
  Group,
  PerspectiveCamera,
  Quaternion,
  Raycaster,
  Scene,
  type Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { Card, deckOf, loadTexture, shadowMaterial } from './cards';
import {
  breathe,
  clamp,
  damp,
  easeInOut,
  indexAt,
  makeTrack,
  ring,
  scrollFor,
  settle,
  smooth,
  wrap,
  type Track,
} from './math';
import { ObjectView } from './object';
import {
  CARD_H,
  CARD_W,
  cardPose,
  COLS,
  delayOf,
  frame,
  gatherPose,
  pose,
  ROWS,
  tileWork,
  type Frame,
  type Moment,
} from './poses';
import type { StageWork } from './types';

const FOV = 28;
const DIST = 5 / Math.tan((FOV * Math.PI) / 360);
const HERO = '#eceef0';
const INK = '#14161a';
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);

interface Tile {
  card: Card;
  col: number;
  row: number;
  /** Index of the project if this tile is the one that stays. */
  keep: number;
  delay: number;
}

const $ = <T extends Element>(root: ParentNode, sel: string): T => {
  const el = root.querySelector<T>(sel);
  if (!el) throw new Error(`stage: ${sel} is missing`);
  return el;
};

export async function startStage(root: HTMLElement): Promise<() => void> {
  const works = JSON.parse($(root, '[data-works]').textContent ?? '[]') as StageWork[];
  const count = works.length;
  const pin = $<HTMLElement>(root, '[data-pin]');
  const canvas = $<HTMLCanvasElement>(root, 'canvas');
  const hero = $<HTMLElement>(root, '[data-hero]');
  const clear = $<HTMLElement>(root, '[data-clear]');
  const browse = $<HTMLElement>(root, '[data-browse]');
  const range = $<HTMLInputElement>(root, '[data-range]');
  const live = $<HTMLElement>(root, '[data-live]');
  const names = [...root.querySelectorAll<HTMLElement>('[data-name]')];
  const panels = [...root.querySelectorAll<HTMLElement>('[data-panel]')];
  const ticks = [...root.querySelectorAll<HTMLElement>('[data-tick]')];
  const calmQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const stop = new AbortController();
  const on = { signal: stop.signal };

  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setClearColor(0x000000, 0);
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 1, 60);
  camera.position.z = DIST;
  const deck = new Group();
  scene.add(deck);

  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  const decks = await Promise.all(
    works.map(async (w) => deckOf(w, await loadTexture(renderer, w.cover))),
  );

  // One cover at a time goes to the graphics card.
  for (const d of decks) {
    await breathe();
    renderer.initTexture(d.front.uniforms['map']?.value as Texture);
  }
  await breathe();

  /* ------------------------------------------------------------ tiles */

  let f: Frame = frame(innerWidth, innerHeight);
  let track: Track = makeTrack(innerHeight, count);
  const tiles: Tile[] = [];
  const wallShadow = shadowMaterial();
  const frontShadow = shadowMaterial();
  const tmp = pose();
  for (let col = 0; col < COLS; col++) {
    for (let row = 0; row < ROWS; row++) {
      const k = tileWork(col, row, count);
      const work = works[k];
      const look = decks[k];
      if (!work || !look) continue;
      const card = new Card(work, look, wallShadow);
      deck.add(card);
      tiles.push({ card, col, row, keep: -1, delay: 0 });
    }
  }
  const still: Moment = { time: 0, gather: 0, spread: 0, stack: 0, shown: 0, count };
  // The tile nearest to the middle of the screen is the one that stays, for each project.
  const kept: Tile[] = works.map((_, k) => {
    let best: Tile | undefined;
    let near = Infinity;
    for (const t of tiles) {
      if (tileWork(t.col, t.row, count) !== k) continue;
      gatherPose(tmp, frame(1440, 900), still, t.col, t.row, 0, -1);
      const d = Math.hypot(tmp.p.x * 0.7, tmp.p.y);
      if (d < near) [near, best] = [d, t];
    }
    if (!best) throw new Error('stage: a project has no tile on the wall');
    best.keep = k;
    return best;
  });

  /* ------------------------------------------------------------ state */

  let view: ObjectView | null = null;
  let viewSoon: Promise<ObjectView> | null = null;
  let shown = 0; // index on screen (float)
  let nudge = 0; // drag, in cards
  let stackMix = f.tall ? 1 : 0;
  let stackWanted = stackMix;
  let object = 0; // 0 card, 1 object
  let objectWanted = 0;
  let linesOnly = false;
  let drawing = 0;
  let yaw = 0;
  let pitch = 0;
  let yawTo = 0;
  let pitchTo = 0;
  let spin = 0;
  let leaving = -1;
  let leave = 0;
  let reading = 0; // 1 while the back of the card is up: the neighbours leave you alone with it
  let active = -1;
  let drift = 0;
  let gatherShown = 0;
  let spreadShown = 0;
  let dirty = true;
  let visible = true;
  let last = 0;
  let raf = 0;
  let scrolledAt = 0;
  const pointer = new Vector2(0, 0);
  const tilt = new Vector2(0, 0);
  const paperNow = new Color(HERO);
  const paperTo = new Color(HERO);

  const top = () => root.getBoundingClientRect().top + scrollY;
  const scrolled = () => clamp(scrollY - top(), 0, track.length);
  const browsing = () => scrolled() > track.spreadFrom + track.spread * 0.7;

  function goTo(i: number) {
    // The row is a ring: one step before the first project is the last one. The stack is not.
    const k = stackWanted ? clamp(Math.round(i), 0, count - 1) : wrap(Math.round(i), count);
    if (k !== Math.round(i) && !stackWanted) shown += k - Math.round(i);
    scrollTo({ top: top() + scrollFor(track, k), behavior: 'instant' });
    scrolledAt = 0;
    wake();
  }

  function wake() {
    dirty = true;
    if (!raf && visible) {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
  }

  function needView(): Promise<ObjectView> {
    viewSoon ??= ObjectView.create(renderer).then((v) => {
      view = v;
      scene.add(v.plane);
      size();
      return v;
    });
    return viewSoon;
  }

  /* ------------------------------------------------------------ size */

  function size() {
    const w = pin.clientWidth;
    const h = pin.clientHeight;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const before = f.tall;
    f = frame(w, h);
    for (const t of tiles) t.delay = delayOf(f, t.col, t.row);
    if (before !== f.tall) stackWanted = stackMix = f.tall ? 1 : 0;
    track = makeTrack(h, count);
    root.style.height = `${track.length + h}px`;
    const units = (f.tall ? Math.min(6.2, 10 * f.aspect * 1.05) : 6.4) * f.k;
    view?.plane.scale.setScalar(units / 2);
    view?.plane.position.set(0, (f.tall ? 1.3 : 0.5) * f.k, 2);
    view?.resize((units / 10) * h, dpr);
    syncModes();
    wake();
  }

  /* ------------------------------------------------------------ the project in front */

  const label = (i: number) => works[i]?.title ?? '';

  function activate(i: number) {
    if (i === active) return;
    active = i;
    panels.forEach((p, k) => p.toggleAttribute('data-on', k === i));
    range.value = String(i);
    range.setAttribute('aria-valuetext', label(i));
    if (browsing()) live.textContent = `${label(i)}, ${i + 1} of ${count}`;
    yawTo = pitchTo = 0;
    if (Math.abs(yaw) > Math.PI) yaw %= Math.PI * 2;
    // Full-size covers for the project in front and its neighbours.
    for (const k of [i, i + 1, i - 1].map((n) => wrap(n, count))) {
      const w = works[k];
      const d = decks[k];
      if (!w || !d || d.front.userData['large'] || innerWidth * devicePixelRatio < 900) continue;
      d.front.userData['large'] = true;
      void loadTexture(renderer, w.coverLarge).then((t) => {
        const u = d.front.uniforms['map'];
        if (u) u.value = t;
        wake();
      });
    }
    if (objectWanted) openObject();
  }

  function openObject() {
    const w = works[active];
    if (!w) return;
    objectWanted = 1;
    drawing = 0;
    pin.toggleAttribute('data-object', true);
    void needView().then(async (v) => {
      v.lines = v.fill = 0;
      const ok = await v.show(w.object.src);
      if (!ok) return;
      v.paint(w.room, w.dark ? '#ffffff' : INK);
      v.yaw = ((w.object.turn - (calmQuery.matches ? 0 : 50)) * Math.PI) / 180;
      v.pitch = 0.16;
      spin = calmQuery.matches ? 0 : 1.6;
      drawing = 0.0001;
      if (calmQuery.matches) {
        v.lines = 1;
        v.fill = linesOnly ? 0 : 1;
      }
      wake();
    }, closeObject);
    syncModes();
    wake();
  }

  function closeObject() {
    objectWanted = 0;
    pin.toggleAttribute('data-object', false);
    syncModes();
    wake();
  }

  function syncModes() {
    for (const b of root.querySelectorAll<HTMLButtonElement>('[data-mode]')) {
      const m = b.dataset['mode'];
      const pressed =
        m === 'row'
          ? stackWanted === 0
          : m === 'stack'
            ? stackWanted === 1
            : m === 'lines'
              ? linesOnly
              : !linesOnly;
      b.setAttribute('aria-pressed', String(pressed));
    }
    for (const b of root.querySelectorAll<HTMLButtonElement>('[data-act="object"]')) {
      b.setAttribute('aria-pressed', String(objectWanted === 1));
    }
  }

  function turnOver() {
    kept[active]?.card.drawBack();
    yawTo = Math.round(yawTo / Math.PI + 1) * Math.PI;
    wake();
  }

  function open(i: number) {
    const w = works[i];
    if (!w || leaving >= 0) return;
    if (calmQuery.matches) {
      location.href = w.href;
      return;
    }
    leaving = i;
    yawTo = Math.round(yaw / (Math.PI * 2)) * Math.PI * 2;
    pin.toggleAttribute('data-leaving', true);
    setTimeout(() => (location.href = w.href), 520);
    wake();
  }

  /* ------------------------------------------------------------ input */

  const ray = new Raycaster();
  function hit(x: number, y: number): number {
    const r = pin.getBoundingClientRect();
    ray.setFromCamera(
      new Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2),
      camera,
    );
    const got = ray.intersectObjects(
      kept.map((t) => t.card.solid),
      false,
    )[0];
    return got ? kept.findIndex((t) => t.card.solid === got.object) : -1;
  }

  type Grab = 'turn' | 'browse' | 'object';
  let grab: {
    id: number;
    kind: Grab;
    x: number;
    y: number;
    px: number;
    py: number;
    moved: number;
    on: number;
    vx: number;
  } | null = null;

  pin.addEventListener(
    'pointerdown',
    (ev) => {
      if (ev.button !== 0 || !browsing() || leaving >= 0) return;
      if ((ev.target as Element).closest('a, button, input')) return;
      const over = hit(ev.clientX, ev.clientY);
      const kind: Grab = objectWanted
        ? 'object'
        : ev.pointerType === 'mouse' && over === active
          ? 'turn'
          : 'browse';
      grab = {
        id: ev.pointerId,
        kind,
        x: ev.clientX,
        y: ev.clientY,
        px: ev.clientX,
        py: ev.clientY,
        moved: 0,
        on: over,
        vx: 0,
      };
      if (kind === 'turn') kept[active]?.card.drawBack();
      if (ev.pointerType === 'mouse') pin.setPointerCapture(ev.pointerId);
      pin.toggleAttribute('data-grabbing', true);
    },
    on,
  );

  pin.addEventListener(
    'pointermove',
    (ev) => {
      const r = pin.getBoundingClientRect();
      if (ev.pointerType === 'mouse')
        pointer.set((ev.clientX - r.left) / r.width - 0.5, (ev.clientY - r.top) / r.height - 0.5);
      if (!grab || grab.id !== ev.pointerId) {
        if (ev.pointerType === 'mouse' && browsing()) {
          const over = objectWanted ? -2 : hit(ev.clientX, ev.clientY);
          pin.dataset['over'] =
            over === -2 ? 'object' : over === active ? 'card' : over >= 0 ? 'side' : '';
        }
        wake();
        return;
      }
      const dx = ev.clientX - grab.px;
      const dy = ev.clientY - grab.py;
      grab.px = ev.clientX;
      grab.py = ev.clientY;
      grab.moved = Math.max(grab.moved, Math.hypot(ev.clientX - grab.x, ev.clientY - grab.y));
      grab.vx = dx;
      if (grab.kind === 'turn') {
        yaw += dx * 0.0085;
        yawTo = yaw;
        pitch = pitchTo = clamp(pitch + dy * 0.006, -0.9, 0.9);
      } else if (grab.kind === 'object' && view) {
        view.yaw += dx * 0.009;
        view.pitch = clamp(view.pitch + dy * 0.007, -0.6, 1.25);
        spin = 0;
      } else if (grab.moved > 6) {
        nudge = -(ev.clientX - grab.x) / (r.width * (f.tall ? 0.7 : 0.34));
      }
      wake();
    },
    on,
  );

  const release = (ev: PointerEvent) => {
    if (!grab || grab.id !== ev.pointerId) return;
    const g = grab;
    grab = null;
    pin.toggleAttribute('data-grabbing', false);
    const cancelled = ev.type === 'pointercancel';
    if (g.kind === 'turn') {
      // Lands on the nearer side; a flick helps it over.
      yawTo = Math.round((yaw + g.vx * 0.09) / Math.PI) * Math.PI;
      pitchTo = 0;
    }
    if (g.kind === 'browse') {
      const from = indexAt(track, scrolled(), count);
      const step =
        Math.abs(nudge) > 0.16 || Math.abs(g.vx) > 9
          ? Math.sign(nudge) * Math.max(1, Math.round(Math.abs(nudge)))
          : 0;
      nudge = 0;
      if (!cancelled && step) goTo(Math.round(from) + step);
    }
    if (g.moved < 6 && !cancelled) {
      if (g.kind === 'turn') open(active);
      else if (g.kind === 'browse' && g.on >= 0) {
        if (g.on === active) open(active);
        else goTo(g.on);
      }
    }
    wake();
  };
  pin.addEventListener('pointerup', release, on);
  pin.addEventListener('pointercancel', release, on);

  addEventListener(
    'keydown',
    (ev) => {
      if (!browsing() || !visible || ev.altKey || ev.ctrlKey || ev.metaKey) return;
      const el = ev.target as Element;
      if (el !== range && el.closest('input, textarea, select, [contenteditable]')) return;
      const by = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0;
      if (by) {
        ev.preventDefault();
        goTo(active + by);
      } else if (ev.key === 'Escape' && objectWanted) closeObject();
    },
    on,
  );
  range.addEventListener('input', () => goTo(Number(range.value)), on);

  root.addEventListener(
    'click',
    (ev) => {
      const el = (ev.target as Element).closest<HTMLElement>(
        '[data-act], [data-mode], [data-open]',
      );
      if (!el) return;
      if (el.dataset['open'] !== undefined) {
        if (ev.button || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
        ev.preventDefault();
        open(active);
      }
      if (el.dataset['act'] === 'object') {
        if (objectWanted) closeObject();
        else openObject();
      }
      if (el.dataset['act'] === 'turn') turnOver();
      if (el.dataset['act'] === 'prev') goTo(active - 1);
      if (el.dataset['act'] === 'next') goTo(active + 1);
      const m = el.dataset['mode'];
      if (m === 'row' || m === 'stack') stackWanted = m === 'stack' ? 1 : 0;
      if (m === 'lines' || m === 'colour') linesOnly = m === 'lines';
      if (m) syncModes();
      wake();
    },
    on,
  );

  /* ------------------------------------------------------------ frame */

  const a = pose();
  const q = new Quaternion();
  const css = document.documentElement.style;

  function tick(now: number) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const calm = calmQuery.matches;
    const s = scrolled();

    const gTo = clamp(s / track.gather);
    const spTo = clamp((s - track.spreadFrom) / track.spread);
    gatherShown = calm ? gTo : damp(gatherShown, gTo, 9, dt);
    spreadShown = calm ? spTo : damp(spreadShown, spTo, 9, dt);
    // While the page scrolls the cards follow it; when it stops they come to rest on a project.
    const moving = now - scrolledAt < 150;
    const at = indexAt(track, s, count);
    const base = moving ? settle(at) : Math.round(at);
    const target = stackWanted ? clamp(base + nudge, -0.35, count - 0.65) : base + nudge;
    shown = calm ? target : damp(shown, target, grab?.kind === 'browse' ? 22 : 8.5, dt);
    stackMix = calm ? stackWanted : damp(stackMix, stackWanted, 7, dt);
    object = calm ? objectWanted : damp(object, objectWanted, 7, dt);
    const over = Math.abs(Math.round(yawTo / Math.PI)) % 2 === 1 ? 1 : 0;
    reading = calm ? over : damp(reading, over, 6, dt);
    if (leaving >= 0) leave = Math.min(1, leave + dt / 0.5);
    if (!calm && gatherShown < 0.98) drift += dt;

    activate(
      stackWanted
        ? clamp(Math.round(base + nudge), 0, count - 1)
        : wrap(Math.round(base + nudge), count),
    );

    if (!grab || grab.kind !== 'turn') {
      yaw = damp(yaw, yawTo, 7, dt);
      pitch = damp(pitch, pitchTo, 7, dt);
    }
    const free = grab ? 0 : 1;
    tilt.x = damp(tilt.x, calm ? 0 : pointer.x * free, 6, dt);
    tilt.y = damp(tilt.y, calm ? 0 : pointer.y * free, 6, dt);

    /* cards */
    const moment: Moment = {
      time: drift,
      gather: gatherShown,
      spread: spreadShown,
      stack: stackMix,
      shown,
      count,
    };
    // The whole wall leans a little after the pointer.
    deck.position.set(tilt.x * -0.5 * (1 - gatherShown), tilt.y * 0.3 * (1 - gatherShown), 0);
    const spreadNow = easeInOut(spreadShown);
    for (const t of tiles) {
      const i = t.keep;
      if (i < 0) {
        // The copies drop away behind the page.
        t.card.visible = gatherShown < 0.98;
        if (!t.card.visible) continue;
        gatherPose(a, f, moment, t.col, t.row, t.delay, -1);
        t.card.position.copy(a.p);
        t.card.quaternion.copy(a.q);
        t.card.scale.setScalar(Math.max(a.s, 0.0001));
        continue;
      }
      cardPose(a, f, moment, t.col, t.row, t.delay, i);
      const d = stackMix < 0.5 ? ring(i - shown, count) : i - shown;
      const front = clamp(1 - Math.abs(d));
      if (front > 0 && spreadNow > 0) {
        const byY = (yaw + tilt.x * 0.34) * front * spreadNow;
        const byX = (pitch + tilt.y * 0.24) * front * spreadNow;
        q.setFromAxisAngle(Y, byY);
        a.q.multiply(q);
        q.setFromAxisAngle(X, byX);
        a.q.premultiply(q);
        // A turning card needs room behind it: it comes closer by as much as its edge goes back.
        a.p.z +=
          a.s * (Math.abs(Math.sin(byY)) * (CARD_W / 2) + Math.abs(Math.sin(byX)) * (CARD_H / 2));
        a.s *= 1 + 0.14 * reading * front;
      }
      if (reading > 0.001 && front < 0.5) {
        a.p.x += Math.sign(d) * reading * reading * 3;
        a.s *= 1 - smooth(reading);
      }
      if (object > 0.001) {
        // Room for the object: the front card turns to its edge and is gone, the others sink.
        const m = smooth(object);
        if (front > 0.5) {
          q.setFromAxisAngle(Y, (m * Math.PI) / 2);
          a.q.multiply(q);
          a.p.z += Math.sin(m * (Math.PI / 2)) * a.s * (CARD_W / 2);
          a.s *= 1 - 0.35 * m;
        } else a.p.y -= m * m * 11;
      }
      if (leaving === i) {
        const m = easeInOut(leave);
        a.p.lerp(new Vector3(0, 0, 1.5), m);
        a.q.slerp(q.identity(), m);
        a.s += (Math.max((10 * f.aspect) / 4, 10 / 3) * 1.02 - a.s) * m;
      }
      t.card.visible =
        a.s > 0.01 && Math.abs(a.p.x) < 5 * f.aspect + 7 && !(front > 0.5 && object > 0.985);
      t.card.position.copy(a.p);
      t.card.quaternion.copy(a.q);
      t.card.scale.setScalar(Math.max(a.s, 0.0001));
    }
    const st = frontShadow.uniforms['strength'];
    if (st) st.value = 0.3;

    /* object */
    if (view?.ready) {
      if (drawing > 0 && objectWanted) {
        drawing += dt;
        if (!calm) {
          view.lines = smooth((drawing - 0.15) / 1.1);
          const fillTo = linesOnly ? 0 : 1;
          if (drawing > 1.25) view.fill += clamp(fillTo - view.fill, -dt * 1.5, dt * 1.05);
        } else view.fill = linesOnly ? 0 : 1;
      }
      if (!calm && !grab) {
        // A quick turn on arrival, then a slow one until somebody takes hold of it.
        spin = damp(spin, spin > 0 ? 0.28 : 0, 1.6, dt);
        view.yaw += spin * dt;
      }
      view.render(smooth(object * 1.4 - 0.4));
    }

    /* page */
    const w = works[active];
    const inBrowse = spreadShown;
    if (w) {
      paperTo.set(HERO);
      const room = new Color(w.room);
      const pale = new Color(HERO).lerp(room, w.dark ? 0.2 : 0.42);
      paperTo
        .lerp(pale, clamp(inBrowse * 1.6 - 0.6))
        .lerp(room, Math.max(smooth(objectWanted), leaving >= 0 ? 1 : 0));
      paperNow.lerp(paperTo, calm ? 1 : 1 - Math.exp(-6 * dt));
      css.setProperty('--stage-paper', `#${paperNow.getHexString()}`);
      css.setProperty('--stage-ink', objectWanted && w.dark ? '#ffffff' : INK);
    }
    const heroOut = clamp(gatherShown * 2.6);
    hero.style.opacity = clear.style.opacity = String(1 - heroOut);
    hero.style.translate = `0 ${heroOut * -60}px`;
    hero.toggleAttribute('inert', heroOut > 0.6);
    const seen = clamp(inBrowse * 2 - 1);
    browse.style.opacity = String(seen);
    browse.toggleAttribute('inert', seen < 0.5);
    // The card says its own name while it is being read.
    const nameSeen = String(1 - smooth(reading));
    names.forEach((n, i) => {
      n.style.opacity = nameSeen;
      const d = ring(i - shown, count);
      // On the way in only the current name rises; its neighbours wait until it has arrived.
      const near = Math.abs(d) < (inBrowse > 0.98 ? 1.05 : 0.5) && inBrowse > 0.02;
      n.style.visibility = near ? 'visible' : 'hidden';
      if (near) n.style.translate = `0 ${d * 112 + (1 - smooth(inBrowse * 1.4 - 0.4)) * 112}%`;
    });
    const per = (ticks.length - 1) / (count - 1);
    const mark = clamp(wrap(shown + 0.5, count) - 0.5, 0, count - 1) * per;
    ticks.forEach((k, i) => {
      const d = i - mark;
      k.style.scale = `1 ${(0.3 + 0.7 * Math.exp((-d * d) / 7)).toFixed(3)}`;
      k.toggleAttribute('data-now', Math.abs(d) < 0.5);
    });

    renderer.render(scene, camera);
    if (dirty) root.dataset['ready'] = '';
    dirty = false;

    const busy =
      (!calm && gatherShown < 0.98) ||
      grab !== null ||
      moving ||
      leaving >= 0 ||
      Math.abs(gatherShown - gTo) + Math.abs(spreadShown - spTo) > 1e-4 ||
      Math.abs(shown - target) > 1e-4 ||
      Math.abs(stackMix - stackWanted) + Math.abs(object - objectWanted) > 1e-3 ||
      Math.abs(yaw - yawTo) +
        Math.abs(pitch - pitchTo) +
        (reading > 0.002 && reading < 0.998 ? 1 : 0) >
        1e-4 ||
      (!calm && Math.abs(tilt.x - pointer.x) + Math.abs(tilt.y - pointer.y) > 1e-3) ||
      Math.abs(paperNow.r - paperTo.r) +
        Math.abs(paperNow.g - paperTo.g) +
        Math.abs(paperNow.b - paperTo.b) >
        2e-3 ||
      (objectWanted === 1 && !calm);
    if (busy && visible) raf = requestAnimationFrame(tick);
  }

  /* ------------------------------------------------------------ life */

  addEventListener(
    'scroll',
    () => {
      scrolledAt = performance.now();
      wake();
    },
    { ...on, passive: true },
  );
  new ResizeObserver(size).observe(pin);
  const seen = new IntersectionObserver(([en]) => {
    visible = (en?.isIntersecting ?? true) && !document.hidden;
    pin.toggleAttribute('data-away', !(en?.isIntersecting ?? true));
    if (visible) wake();
  });
  seen.observe(root);
  document.addEventListener(
    'visibilitychange',
    () => {
      visible = !document.hidden;
      if (visible) wake();
    },
    on,
  );
  // Coming back with the browser's Back button: the card must not still be flying away.
  addEventListener(
    'pageshow',
    () => {
      leaving = -1;
      leave = 0;
      pin.toggleAttribute('data-leaving', false);
      wake();
    },
    on,
  );
  canvas.addEventListener(
    'webglcontextlost',
    () => document.documentElement.classList.remove('stage-on'),
    on,
  );

  size();
  // Shaders compile now, not on the first scroll.
  await renderer.compileAsync(scene, camera).catch(() => undefined);
  wake();
  return () => stop.abort();
}
