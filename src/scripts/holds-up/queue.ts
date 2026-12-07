// A job queue with two workers that can break. No job is ever lost:
//   made = done + waiting + in progress, after any sequence of calls.

export const LIMIT = 6; // jobs in the system before new requests pause

export type Worker = { up: boolean; job: number | null };
export type Queue = { made: number; done: number; waiting: number[]; workers: [Worker, Worker] };

export const create = (): Queue => ({ made: 0, done: 0, waiting: [], workers: [{ up: true, job: null }, { up: true, job: null }] });

export const inProgress = (q: Queue) => q.workers.filter((w) => w.job !== null).length;
export const hasRoom = (q: Queue, onTheWay = 0) => q.waiting.length + inProgress(q) + onTheWay < LIMIT;

/** A request joins the back of the queue. Returns its id, or null while the queue is full. */
export function add(q: Queue): number | null {
  if (!hasRoom(q)) return null;
  q.made += 1;
  q.waiting.push(q.made);
  return q.made;
}

/** A free worker takes the first job that's ready. Returns the job's id, or null. */
export function take(q: Queue, i: number, ready: (job: number) => boolean = () => true): number | null {
  const w = q.workers[i];
  if (!w.up || w.job !== null) return null;
  const at = q.waiting.findIndex(ready);
  if (at < 0) return null;
  [w.job] = q.waiting.splice(at, 1);
  return w.job;
}

export function finish(q: Queue, i: number): number | null {
  const w = q.workers[i];
  const job = w.job;
  if (!w.up || job === null) return null;
  w.job = null;
  q.done += 1;
  return job;
}

/** The worker goes down, and the job it was holding goes back to the front of the queue. Returns that job, or null. */
export function breakWorker(q: Queue, i: number): number | null {
  const w = q.workers[i];
  const job = w.job;
  w.up = false;
  w.job = null;
  if (job !== null) q.waiting.unshift(job);
  return job;
}

export function restart(q: Queue, i: number) {
  q.workers[i].up = true;
}
