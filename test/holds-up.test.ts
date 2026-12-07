import test from 'node:test';
import assert from 'node:assert/strict';
import { LIMIT, add, breakWorker, create, finish, inProgress, restart, take, type Queue } from '../src/scripts/holds-up/queue.ts';

function check(q: Queue) {
  assert.equal(q.made, q.done + q.waiting.length + inProgress(q), 'a job was lost or invented');
  const held = [...q.waiting, ...q.workers.flatMap((w) => (w.job === null ? [] : [w.job]))];
  assert.equal(new Set(held).size, held.length, 'a job is in two places');
  assert.ok(held.length <= LIMIT, 'too many jobs in the system');
}

test('a broken worker gives its job back, and the other worker gets it next', () => {
  const q = create();
  add(q); add(q); add(q);
  const job = take(q, 0);
  take(q, 1);
  assert.equal(breakWorker(q, 0), job);
  assert.equal(q.waiting[0], job);
  finish(q, 1);
  assert.equal(take(q, 1), job);
  check(q);
});

test('with both workers down, jobs wait and requests pause at the limit', () => {
  const q = create();
  breakWorker(q, 0);
  breakWorker(q, 1);
  for (let i = 0; i < 20; i++) add(q);
  assert.equal(q.waiting.length, LIMIT);
  assert.equal(take(q, 0), null);
  restart(q, 0);
  while (take(q, 0) !== null) finish(q, 0);
  assert.equal(q.done, LIMIT);
  check(q);
});

test('no job is lost after any sequence of breaks and restarts', () => {
  let seed = 69;
  const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  const moves = [add, (q: Queue) => take(q, random(2)), (q: Queue) => finish(q, random(2)), (q: Queue) => breakWorker(q, random(2)), (q: Queue) => restart(q, random(2))];
  for (let run = 0; run < 500; run++) {
    const q = create();
    for (let step = 0; step < 200; step++) {
      moves[random(moves.length)](q);
      check(q);
    }
  }
});
