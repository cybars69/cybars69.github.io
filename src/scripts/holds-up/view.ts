// Draws the queue in queue.ts: one dot per job, moved along the diagram's own arrows.
import { add, breakWorker, create, finish, hasRoom, restart, take } from './queue';

type Point = [number, number];
type Move = { points: Point[]; took: number; lasts: number; then?: () => void };
type Dot = { el: SVGCircleElement; at: Point; move?: Move };

const NAMES = ['A', 'B'];
const EVERY = 1200; // a new request
const WORK = 1500;
const DOWN = 4000; // a broken worker restarts by itself
const HINT = 'go on,\nbreak one';

const slot = (i: number): Point => [140 + i * 24, 163];
const bench = (w: number): Point => [w ? 300 : 100, 287];

export function start(root: HTMLElement) {
  const $ = <T extends Element>(s: string) => root.querySelector<T>(s)!;
  const jobs = $<SVGGElement>('[data-jobs]');
  const done = $<SVGTextElement>('[data-done]');
  const note = $<HTMLElement>('[data-note]');
  const pen = $<SVGGElement>('[data-pen]');
  const say = $<HTMLElement>('[data-say]');
  const pause = $<HTMLButtonElement>('[data-pause]');
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-btn]')];
  const groups = [0, 1].map((i) => $<SVGGElement>(`[data-worker="${i}"]`));
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  const way = (name: string): Point[] => {
    const p = $<SVGPathElement>(`[data-way="${name}"]`);
    const len = p.getTotalLength();
    return Array.from({ length: 9 }, (_, i) => { const { x, y } = p.getPointAtLength((len * i) / 8); return [x, y]; });
  };
  const ways = { in: way('in'), to: [way('to0'), way('to1')], from: [way('from0'), way('from1')] };

  const q = create();
  const dots = new Map<number, Dot>();
  const coming: Dot[] = []; // requests that haven't reached the queue yet
  const leaving = new Set<Dot>(); // finished jobs on their way to done
  const working = [0, 0]; // time left on each worker's job; counts once the dot has arrived
  const down = [0, 0]; // time until each broken worker restarts
  let next = EVERY;
  let hint = 0;
  let counted = 0;

  for (const el of jobs.querySelectorAll('circle')) dots.set(add(q)!, { el, at: [el.cx.baseVal.value, el.cy.baseVal.value] });

  const place = (d: Dot, at: Point) => {
    d.at = at;
    d.el.setAttribute('cx', at[0].toFixed(1));
    d.el.setAttribute('cy', at[1].toFixed(1));
    // inside the filled queue box the dot needs the marker's own ink
    d.el.classList.toggle('moving', at[1] < 109 || at[1] > 187);
  };
  const send = (d: Dot, points: Point[], lasts: number, then?: () => void) => { d.move = { points: [d.at, ...points], took: 0, lasts, then }; };
  const newDot = (at: Point): Dot => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    el.setAttribute('r', '7');
    jobs.append(el);
    const d: Dot = { el, at };
    place(d, at);
    return d;
  };
  const advance = (d: Dot, dt: number) => {
    const m = d.move;
    if (!m) return;
    m.took += dt;
    const t = Math.min(1, m.took / m.lasts) * (m.points.length - 1);
    const i = Math.min(Math.floor(t), m.points.length - 2);
    const [a, b] = [m.points[i], m.points[i + 1]];
    place(d, [a[0] + (b[0] - a[0]) * (t - i), a[1] + (b[1] - a[1]) * (t - i)]);
    if (m.took >= m.lasts) { d.move = undefined; m.then?.(); }
  };
  const write = (text: string, lasts = 0) => {
    note.textContent = text;
    pen.style.visibility = text === HINT ? '' : 'hidden';
    hint = lasts;
  };
  const count = () => { done.textContent = `done ${counted}`; };

  const hand = (w: number) => {
    const job = take(q, w, (j) => !dots.get(j)!.move);
    if (job === null) return;
    working[w] = WORK;
    send(dots.get(job)!, [...ways.to[w], bench(w)], 550);
  };
  const complete = (w: number) => {
    const job = finish(q, w);
    if (job === null) return;
    const d = dots.get(job)!;
    dots.delete(job);
    leaving.add(d);
    send(d, [...ways.from[w], [200, 366]], 550, () => { leaving.delete(d); d.el.remove(); counted += 1; count(); });
  };

  const show = (w: number) => {
    const up = q.workers[w].up;
    groups[w].classList.toggle('down', !up);
    buttons[w].setAttribute('aria-label', `${up ? 'Break' : 'Restart'} worker ${NAMES[w]}`);
  };
  const revive = (w: number) => {
    restart(q, w);
    show(w);
    if (q.workers.every((x) => x.up)) still.matches ? write(HINT) : write(note.textContent!, 2500);
    else write('retried.\nnothing lost.');
  };

  const step = (dt: number) => {
    next -= dt;
    if (next <= 0 && hasRoom(q, coming.length)) {
      next = EVERY;
      const d = newDot([200, 52]);
      coming.push(d);
      send(d, [...ways.in, slot(q.waiting.length)], 500, () => { coming.splice(coming.indexOf(d), 1); dots.set(add(q)!, d); });
    }
    for (const w of [0, 1]) {
      const { up, job } = q.workers[w];
      if (!up && (down[w] -= dt) <= 0) revive(w);
      if (job === null) hand(w);
      else if (!dots.get(job)!.move && (working[w] -= dt) <= 0) complete(w);
    }
    for (const d of [...coming, ...leaving, ...dots.values()]) advance(d, dt);
    q.waiting.forEach((j, i) => {
      const d = dots.get(j)!;
      const [x, y] = slot(i);
      const k = Math.min(1, dt / 90);
      if (!d.move) place(d, [d.at[0] + (x - d.at[0]) * k, d.at[1] + (y - d.at[1]) * k]);
    });
    if (hint > 0 && (hint -= dt) <= 0) write(HINT);
  };

  // Reduced motion: nothing moves by itself. A click changes the numbers and puts each dot straight in its place.
  const settle = () => {
    for (const w of [0, 1]) take(q, w);
    while (dots.size < q.made - q.done) dots.set([...q.waiting, ...q.workers.map((w) => w.job!)].find((j) => j !== null && !dots.has(j))!, newDot(slot(0)));
    q.waiting.forEach((j, i) => place(dots.get(j)!, slot(i)));
    q.workers.forEach(({ job }, w) => job !== null && place(dots.get(job)!, bench(w)));
    count();
  };

  const press = (w: number) => {
    const name = `Worker ${NAMES[w]}`;
    const other = 1 - w;
    if (!q.workers[w].up) {
      revive(w);
      say.textContent = `${name} is back, and taking jobs from the queue.`;
    } else {
      const job = breakWorker(q, w);
      down[w] = DOWN;
      show(w);
      if (job !== null && !still.matches) send(dots.get(job)!, [...[...ways.to[w]].reverse(), slot(0)], 600);
      const both = !q.workers[other].up;
      write(both ? 'waiting,\nnot lost.' : 'retried.\nnothing lost.');
      say.textContent = `${name} is down. ${job === null ? 'It wasn’t holding a job.' : 'Its job went back to the queue.'}${both ? ' Jobs wait there until a worker restarts.' : ''}`;
      if (still.matches && !both) {
        const ended = finish(q, other);
        if (ended !== null) { dots.get(ended)!.el.remove(); dots.delete(ended); counted += 1; add(q); }
      }
      if (still.matches) setTimeout(() => { if (!q.workers[w].up && still.matches) { revive(w); settle(); } }, DOWN);
    }
    if (still.matches) settle();
    else { stopped = false; run(); }
  };

  let stopped = false;
  let seen = false;
  let frame = 0;
  let last = 0;
  const tick = (now: number) => {
    step(Math.min(now - last, 50));
    last = now;
    frame = requestAnimationFrame(tick);
  };
  const run = () => {
    const on = seen && !stopped && !document.hidden && !still.matches;
    pause.textContent = stopped ? 'Play' : 'Pause';
    pause.hidden = still.matches;
    if (on && !frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
    if (!on && frame) { cancelAnimationFrame(frame); frame = 0; }
  };

  buttons.forEach((b, w) => b.addEventListener('click', () => press(w)));
  pause.addEventListener('click', () => { stopped = !stopped; run(); });
  document.addEventListener('visibilitychange', run);
  still.addEventListener('change', () => {
    for (const d of dots.values()) d.move = undefined;
    for (const d of [...coming.splice(0), ...leaving]) d.el.remove();
    leaving.clear();
    counted = q.done;
    run();
    if (still.matches) settle();
  });
  count();
  if (still.matches) settle();
  run();
  // the diagram draws itself first
  setTimeout(() => new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); }).observe(root), 1300);
}
